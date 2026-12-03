import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createChatRuns, type ChatRuns, type ChatRunsOptions } from '../../src/main/chat/runs';
import { localEnvironment } from '../../src/main/env';
import type { RuleLogger } from '../../src/main/policy/rule-event';
import { createSessionStore, type SessionStore } from '../../src/main/sessions/store';
import {
  CHAT_RUN_REASONS,
  CHAT_RUN_TEXTS,
  CLAIM_REASON,
  type ChatRunEvent,
} from '../../src/shared/chat-run';
import { CHAT_REASONS } from '../../src/shared/chat-sessions';
import { createScriptedProvider, type ScriptedTurn } from '../support/scripted-provider';

// The planner chat runs (p5-planner-chat, D52, Design §5 and §9): a scripted provider, a temp app-data folder for the
// real session store, and a temp project folder read by the real environment. No network model is used.

const PROJECT = '11111111-2222-4333-8444-555555555555';
const KEY = 'SENTINEL-KEY-do-not-leak-7731';

let appData: string;
let projectRoot: string;

beforeEach(async () => {
  appData = await fs.mkdtemp(join(tmpdir(), 'sdd-chat-app-'));
  projectRoot = await fs.mkdtemp(join(tmpdir(), 'sdd-chat-project-'));
  await fs.mkdir(join(projectRoot, 'docs', 'specs'), { recursive: true });
  await fs.mkdir(join(projectRoot, 'src'), { recursive: true });
});

afterEach(async () => {
  await fs.rm(appData, { recursive: true, force: true });
  await fs.rm(projectRoot, { recursive: true, force: true });
});

interface Harness {
  store: SessionStore;
  runs: ChatRuns;
  pushes: ChatRunEvent[];
  rule: string[];
}

async function harness(
  script: Partial<Record<'planner', ScriptedTurn[]>>,
  options: Partial<ChatRunsOptions> = {},
  withModel = true,
): Promise<Harness & { provider: ReturnType<typeof createScriptedProvider> }> {
  const store = createSessionStore({
    rootDir: appData,
    newId: () => randomUUID(),
    now: () => Date.now(),
    logger: { info: () => undefined, error: () => undefined },
  });
  await store.load();
  const provider = createScriptedProvider(script);
  const pushes: ChatRunEvent[] = [];
  const rule: string[] = [];
  const logRule: RuleLogger = {
    info: (message) => rule.push(message),
    error: (message) => rule.push(message),
    warn: (message) => rule.push(message),
  };
  const runs = createChatRuns({
    model: withModel ? { provider, model: 'fake' } : null,
    store,
    environmentOf: () => localEnvironment(),
    rootOf: () => projectRoot,
    logRule,
    push: (event) => pushes.push(event),
    ids: () => randomUUID(),
    now: () => Date.now(),
    ...options,
  });
  return { store, runs, pushes, rule, provider };
}

/** A new chat-only session with one user message. Returns its id. */
async function newChat(store: SessionStore, text = 'Plan a login page.'): Promise<string> {
  const sent = await store.send({ project: PROJECT, target: { kind: 'new' }, text }, true);
  if (!sent.ok) throw new Error(`send refused: ${sent.reason}`);
  return sent.session.id;
}

/** Waits until a condition holds, or fails after the limit. */
async function until(check: () => boolean, limitMs = 2000): Promise<void> {
  const end = Date.now() + limitMs;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** The live text of a session's run, or an empty string when it has none. */
function textOf(made: Harness, session: string): string {
  const state = made.runs.state(PROJECT, session);
  return state.running ? state.text : '';
}

/** The messages a session has saved, in order. */
function messagesOf(store: SessionStore, session: string) {
  const view = store.read(PROJECT, session);
  if (!('summary' in view)) throw new Error(view.reason);
  return view.messages;
}

describe('a planner run: answered, streamed and saved once', () => {
  it('saves the answered reply with its tokens, and pushes start, text and end in order', async () => {
    const made = await harness({
      planner: [{ text: 'Hello there.', usage: { inputTokens: 10, outputTokens: 5 } }],
    });
    const session = await newChat(made.store);
    expect(made.runs.start(PROJECT, session)).toEqual({ ok: true });
    await until(() => !made.runs.isRunning(PROJECT, session));
    const reply = messagesOf(made.store, session)[1];
    expect(reply).toMatchObject({ role: 'assistant', text: 'Hello there.', tokens: 15 });
    expect(reply).not.toHaveProperty('status');
    expect(made.pushes.map((event) => event.kind)).toEqual(['start', 'text', 'end']);
    expect(made.pushes[1]).toMatchObject({ kind: 'text', text: 'Hello there.', session });
  });

  it('sends the last 50 messages before the new one as history, and the new text as the prompt', async () => {
    const made = await harness({ planner: [{ text: 'Done.' }] });
    const session = await newChat(made.store, 'First.');
    await made.store.appendAssistant(PROJECT, session, { text: 'Second reply.' });
    await made.store.send(
      { project: PROJECT, target: { kind: 'session', session }, text: 'Third.' },
      true,
    );
    made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const first = made.provider.requests[0]?.messages ?? [];
    expect(first).toEqual([
      { role: 'user', text: 'First.' },
      { role: 'assistant', text: 'Second reply.', toolCalls: [] },
      { role: 'user', text: 'Third.' },
    ]);
  });

  it('refuses a second start while the session has a run', async () => {
    const made = await harness({ planner: [{ text: 'Wait.', hold: true }] });
    const session = await newChat(made.store);
    expect(made.runs.start(PROJECT, session)).toEqual({ ok: true });
    expect(made.runs.start(PROJECT, session)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.running,
    });
    made.runs.stop(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
  });

  it('gives the live state of the run: the text so far, and none when idle', async () => {
    const made = await harness({ planner: [{ text: 'Part', hold: true }] });
    const session = await newChat(made.store);
    expect(made.runs.state(PROJECT, session)).toEqual({ running: false });
    made.runs.start(PROJECT, session);
    await until(() => textOf(made, session) === 'Part');
    expect(made.runs.state(PROJECT, session)).toEqual({
      running: true,
      run: expect.any(String),
      text: 'Part',
    });
    made.runs.stop(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
  });

  it('refuses a start with noModel when there is no model, and writes no reply', async () => {
    const made = await harness({}, {}, false);
    const session = await newChat(made.store);
    expect(made.runs.start(PROJECT, session)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.noModel,
    });
    expect(messagesOf(made.store, session)).toHaveLength(1);
    expect(made.pushes).toEqual([]);
  });
});

describe('Stop and abort', () => {
  it('ends within 2 seconds with the text so far, saved as stopped', async () => {
    const made = await harness({ planner: [{ text: 'partial ', hold: true }] });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    await until(() => textOf(made, session) === 'partial ');
    const began = Date.now();
    expect(made.runs.stop(PROJECT, session)).toEqual({ ok: true });
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(Date.now() - began).toBeLessThan(2000);
    // The store trims a reply's text, so the saved text has no trailing space.
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      role: 'assistant',
      text: 'partial',
      status: 'stopped',
    });
    expect(messagesOf(made.store, session)[1]).not.toHaveProperty('tokens');
    expect(made.pushes.at(-1)).toMatchObject({ kind: 'end' });
  });

  it('saves the stopped text when Stop comes before any text', async () => {
    const made = await harness({ planner: [{ hold: true }] });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    expect(made.runs.stop(PROJECT, session)).toEqual({ ok: true });
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      text: CHAT_RUN_TEXTS.stoppedEmpty,
      status: 'stopped',
    });
  });

  it('refuses Stop with notRunning when the session has no run', async () => {
    const made = await harness({});
    const session = await newChat(made.store);
    expect(made.runs.stop(PROJECT, session)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.notRunning,
    });
  });

  it('saves the unreachable text when the project is aborted', async () => {
    const made = await harness({ planner: [{ text: 'x', hold: true }] });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    await until(() => textOf(made, session) === 'x');
    made.runs.abortProject(PROJECT);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      text: CHAT_RUN_TEXTS.errors.unreachable,
      status: 'error',
    });
  });
});

describe('errors end a run with a fixed text, and no key shows anywhere', () => {
  const kinds = ['auth', 'rate-limit', 'server', 'network', 'bad-request', 'unknown'] as const;
  for (const kind of kinds) {
    it(`a ${kind} error saves its fixed text as an error reply`, async () => {
      const made = await harness({ planner: [{ error: kind, status: 500 }] });
      const session = await newChat(made.store);
      made.runs.start(PROJECT, session);
      await until(() => !made.runs.isRunning(PROJECT, session));
      expect(messagesOf(made.store, session)[1]).toMatchObject({
        text: CHAT_RUN_TEXTS.errors[kind],
        status: 'error',
      });
      expect(JSON.stringify(made.pushes)).not.toContain(KEY);
      expect(made.rule.join('\n')).not.toContain(KEY);
      expect(JSON.stringify(messagesOf(made.store, session))).not.toContain(KEY);
    });
  }

  it('a run that uses its turn limit saves the turn-limit text, and drops the streamed text', async () => {
    const reads: ScriptedTurn[] = Array.from({ length: 16 }, () => ({
      text: 'still reading ',
      toolCalls: [{ name: 'read_file', args: { path: 'README.md' } }],
    }));
    const made = await harness({ planner: reads });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      text: CHAT_RUN_TEXTS.errors['turn-limit'],
      status: 'error',
    });
  });

  it('a failed run drops the text it streamed', async () => {
    const made = await harness({
      planner: [{ text: 'half a reply ', error: 'server', status: 500 }],
    });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      text: CHAT_RUN_TEXTS.errors.server,
      status: 'error',
    });
  });
});

describe('the gate on every planner call (AC3)', () => {
  it('refuses a write to src/x.ts with no feature open, logs a rule event, and writes nothing', async () => {
    const made = await harness({
      planner: [
        { toolCalls: [{ name: 'write_file', args: { path: 'src/x.ts', content: 'x' } }] },
        { text: 'Sorry.' },
      ],
    });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(made.rule.some((line) => line.includes('no feature is open'))).toBe(true);
    await expect(fs.access(join(projectRoot, 'src', 'x.ts'))).rejects.toThrow();
    const toolMessage = made.provider.requests[1]?.messages.at(-1);
    expect(toolMessage).toMatchObject({ role: 'tool' });
    expect(String((toolMessage as { content: string }).content)).toMatch(
      /^tool error: not allowed/,
    );
  });

  it("refuses a write to another feature's SPECS.md, and logs it", async () => {
    const made = await harness({
      planner: [
        {
          toolCalls: [
            { name: 'write_file', args: { path: 'docs/specs/beta/SPECS.md', content: 'x' } },
          ],
        },
        { text: 'Sorry.' },
      ],
    });
    const sent = await made.store.send(
      { project: PROJECT, target: { kind: 'feature', feature: 'alpha' }, text: 'Plan alpha.' },
      true,
    );
    if (!sent.ok) throw new Error('send refused');
    made.runs.start(PROJECT, sent.session.id);
    await until(() => !made.runs.isRunning(PROJECT, sent.session.id));
    await expect(fs.access(join(projectRoot, 'docs', 'specs', 'beta'))).rejects.toThrow();
    expect(made.rule.some((line) => line.includes('not allowed'))).toBe(true);
    const toolMessage = made.provider.requests[1]?.messages.at(-1) as { content: string };
    expect(toolMessage.content).toMatch(/^tool error: not allowed/);
  });
});

describe('the claim of a new feature folder (AC7)', () => {
  it('links a chat-only session to a new slug on its first planning write, then allows the write', async () => {
    const made = await harness({
      planner: [
        {
          toolCalls: [
            {
              name: 'write_file',
              args: { path: 'docs/specs/demo-feature/PLAN.md', content: '# Plan' },
            },
          ],
        },
        { text: 'Planned.' },
      ],
    });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(
      await fs.readFile(join(projectRoot, 'docs', 'specs', 'demo-feature', 'PLAN.md'), 'utf8'),
    ).toBe('# Plan');
    expect(made.store.listForProject(PROJECT)[0]?.feature).toBe('demo-feature');
    expect(made.store.findByFeature(PROJECT, 'demo-feature')?.id).toBe(session);
    const toolMessage = made.provider.requests[1]?.messages.at(-1) as { content: string };
    expect(toolMessage.content).not.toMatch(/^tool error/);
  });

  it('refuses a claim of a folder that already exists, and leaves the session chat-only', async () => {
    await fs.mkdir(join(projectRoot, 'docs', 'specs', 'exists'), { recursive: true });
    const made = await harness({
      planner: [
        {
          toolCalls: [
            { name: 'write_file', args: { path: 'docs/specs/exists/PLAN.md', content: 'x' } },
          ],
        },
        { text: 'Okay.' },
      ],
    });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const toolMessage = made.provider.requests[1]?.messages.at(-1) as { content: string };
    expect(toolMessage.content).toBe(`tool error: ${CLAIM_REASON}`);
    expect(made.store.listForProject(PROJECT)[0]?.feature).toBeNull();
    await expect(
      fs.access(join(projectRoot, 'docs', 'specs', 'exists', 'PLAN.md')),
    ).rejects.toThrow();
  });

  it('lets only one of two sessions claim the same slug', async () => {
    const write = {
      toolCalls: [{ name: 'write_file', args: { path: 'docs/specs/same/PLAN.md', content: 'x' } }],
    };
    const made = await harness({ planner: [write, write, { text: 'a' }, { text: 'b' }] });
    const first = await newChat(made.store, 'First chat.');
    const second = await newChat(made.store, 'Second chat.');
    made.runs.start(PROJECT, first);
    made.runs.start(PROJECT, second);
    await until(
      () => !made.runs.isRunning(PROJECT, first) && !made.runs.isRunning(PROJECT, second),
    );
    const linked = made.store
      .listForProject(PROJECT)
      .filter((summary) => summary.feature === 'same');
    expect(linked).toHaveLength(1);
  });

  it('a claim of a slug is refused with the save text when the store cannot link', async () => {
    const made = await harness({
      planner: [
        {
          toolCalls: [
            { name: 'write_file', args: { path: 'docs/specs/fresh/PLAN.md', content: 'x' } },
          ],
        },
        { text: 'Okay.' },
      ],
    });
    const session = await newChat(made.store);
    made.store.link = async () => ({ ok: false, reason: CHAT_REASONS.save });
    made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const toolMessage = made.provider.requests[1]?.messages.at(-1) as { content: string };
    expect(toolMessage.content).toBe(`tool error: ${CHAT_REASONS.save}`);
    await expect(
      fs.access(join(projectRoot, 'docs', 'specs', 'fresh', 'PLAN.md')),
    ).rejects.toThrow();
  });
});

describe('an unknown or unreachable project', () => {
  it('saves the unreachable text when the project has no environment', async () => {
    const made = await harness({ planner: [{ text: 'never' }] }, { environmentOf: () => null });
    const session = await newChat(made.store);
    made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      text: CHAT_RUN_TEXTS.errors.unreachable,
      status: 'error',
    });
  });
});
