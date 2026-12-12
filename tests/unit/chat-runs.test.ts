import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createChatRuns,
  type ChatModelResolver,
  type ChatRuns,
  type ChatRunsOptions,
} from '../../src/main/chat/runs';
import type { Provider } from '../../src/agent/provider/types';
import { localEnvironment } from '../../src/main/env';
import type { RuleLogger } from '../../src/main/policy/rule-event';
import { createSessionStore, type SessionStore } from '../../src/main/sessions/store';
import {
  CHAT_RUN_REASONS,
  CHAT_RUN_TEXTS,
  CLAIM_REASON,
  type ChatRunEvent,
} from '../../src/shared/chat-run';
import { CHAT_REASONS, planApprovedPrompt, specRevisePrompt } from '../../src/shared/chat-sessions';
import type { Environment } from '../../src/main/env/types';
import { PLAN_APPROVE_REASONS } from '../../src/main/workflow/plan-approve';
import { createScriptedProvider, type ScriptedTurn } from '../support/scripted-provider';

// The planner chat runs (p5-planner-chat, D52, Design §5 and §9): a scripted provider, a temp app-data folder for the
// real session store, and a temp project folder read by the real environment. No network model is used.

const PROJECT = '11111111-2222-4333-8444-555555555555';

/** A resolver that gives the planner the model, or the no-model refusal (routing's shape, G5). */
function resolverOf(model: { provider: Provider; model: string } | null): ChatModelResolver {
  return async () =>
    model === null
      ? { ok: false, reason: CHAT_RUN_REASONS.noModel }
      : { ok: true, provider: model.provider, model: model.model, providerId: null, source: 'dev' };
}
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
    resolve: resolverOf(withModel ? { provider, model: 'fake' } : null),
    store,
    environmentOf: () => localEnvironment(),
    rootOf: () => projectRoot,
    logRule,
    push: (event) => pushes.push(event),
    ids: () => randomUUID(),
    now: () => Date.now(),
    // The one retry after a failure waits 2 seconds (p8-backup-switch-over, G2); the tests do not sleep.
    wait: async () => undefined,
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
    expect(await made.runs.start(PROJECT, session)).toEqual({ ok: true });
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
    await made.runs.start(PROJECT, session);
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
    expect(await made.runs.start(PROJECT, session)).toEqual({ ok: true });
    expect(await made.runs.start(PROJECT, session)).toEqual({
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
    await made.runs.start(PROJECT, session);
    await until(() => textOf(made, session) === 'Part');
    expect(made.runs.state(PROJECT, session)).toEqual({
      running: true,
      steps: [],
      run: expect.any(String),
      text: 'Part',
    });
    made.runs.stop(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
  });

  it('refuses a start with noModel when there is no model, and writes no reply', async () => {
    const made = await harness({}, {}, false);
    const session = await newChat(made.store);
    expect(await made.runs.start(PROJECT, session)).toEqual({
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
    await made.runs.start(PROJECT, session);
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
    await made.runs.start(PROJECT, session);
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
    await made.runs.start(PROJECT, session);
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
      // A network, server or rate-limit failure is tried once more before it ends the run (G2): the script fails twice.
      const retried = kind === 'network' || kind === 'server' || kind === 'rate-limit';
      const failure: ScriptedTurn = { error: kind, status: 500 };
      const made = await harness({ planner: retried ? [failure, failure] : [failure] });
      const session = await newChat(made.store);
      await made.runs.start(PROJECT, session);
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
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      text: CHAT_RUN_TEXTS.errors['turn-limit'],
      status: 'error',
    });
  });

  it('a failed run drops the text it streamed', async () => {
    const broken: ScriptedTurn = { text: 'half a reply ', error: 'server', status: 500 };
    const made = await harness({ planner: [broken, broken] });
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      text: CHAT_RUN_TEXTS.errors.server,
      status: 'error',
    });
  });
});

describe('read_ticket in the planner chat uses the project source (D54)', () => {
  it('reads #7 through the project source and frames its metadata for the model', async () => {
    const asked: string[] = [];
    const made = await harness(
      {
        planner: [
          { toolCalls: [{ name: 'read_ticket', args: { id: '#7' } }] },
          { text: 'Summarised.' },
        ],
      },
      {
        ticketSourceOf: (projectId) => {
          expect(projectId).toBe(PROJECT);
          return {
            read: async (id) => {
              asked.push(id);
              return {
                ok: true,
                title: 'Fix it',
                body: 'Details of the fix',
                state: 'open',
                labels: ['bug'],
                url: 'https://github.com/acme/widgets/issues/7',
              };
            },
          };
        },
      },
    );
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(asked).toEqual(['#7']);
    const sent = JSON.stringify(made.provider.requests);
    expect(sent).toContain('Title: Fix it');
    expect(sent).toContain('State: open');
    expect(sent).toContain('URL: https://github.com/acme/widgets/issues/7');
    expect(sent).toContain('Details of the fix');
  });

  it('answers that no tracker is configured when the chat has no source', async () => {
    const made = await harness({
      planner: [{ toolCalls: [{ name: 'read_ticket', args: { id: '#7' } }] }, { text: 'Noted.' }],
    });
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(JSON.stringify(made.provider.requests)).toContain('no tracker is configured');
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
    await made.runs.start(PROJECT, session);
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
    await made.runs.start(PROJECT, sent.session.id);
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
    await made.runs.start(PROJECT, session);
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
    await made.runs.start(PROJECT, session);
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
    await made.runs.start(PROJECT, first);
    await made.runs.start(PROJECT, second);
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
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const toolMessage = made.provider.requests[1]?.messages.at(-1) as { content: string };
    expect(toolMessage.content).toBe(`tool error: ${CHAT_REASONS.save}`);
    await expect(
      fs.access(join(projectRoot, 'docs', 'specs', 'fresh', 'PLAN.md')),
    ).rejects.toThrow();
  });
});

const ASK_ARGS = {
  kind: 'choice',
  question: 'Which path?',
  options: ['Plain', 'Detailed'],
  recommended: 1,
  index: 1,
  total: 2,
};

/** The last saved message of a session. */
function lastReplyOf(store: SessionStore, session: string) {
  const messages = messagesOf(store, session);
  return messages[messages.length - 1];
}

describe('the planner chat blocks: steps, questions and answers (p5-chat-blocks, D53)', () => {
  it('saves the steps of a reply, with a refused call marked, and pushes a step event for each', async () => {
    const made = await harness({
      planner: [
        {
          toolCalls: [
            { name: 'read_file', args: { path: 'docs/a.md' } },
            { name: 'write_file', args: { path: 'src/nope.ts', content: 'x' } },
          ],
        },
        { text: 'Done.' },
      ],
    });
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(made.pushes.filter((event) => event.kind === 'step')).toHaveLength(2);
    expect(lastReplyOf(made.store, session)).toMatchObject({
      role: 'assistant',
      text: 'Done.',
      steps: [
        { text: 'Read docs/a.md', ok: true },
        { text: "Couldn't write src/nope.ts", ok: false },
      ],
    });
  });

  it('caps the saved steps at 30, then one +<n> more step', async () => {
    // One reply with 33 calls: the planner's turn cap is 16, so the calls go in one reply.
    const reads = Array.from({ length: 33 }, (_, at) => ({
      name: 'read_file',
      args: { path: `f${at}.md` },
    }));
    const made = await harness({ planner: [{ toolCalls: reads }, { text: 'Done.' }] });
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const steps = lastReplyOf(made.store, session)?.steps ?? [];
    expect(steps).toHaveLength(31);
    expect(steps[30]).toEqual({ text: '+3 more', ok: true });
  });

  it('a reply that asks is saved with its card and text, and the card is the open one', async () => {
    const made = await harness({
      planner: [{ text: 'Let me ask.', toolCalls: [{ name: 'ask_user', args: ASK_ARGS }] }],
    });
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const reply = lastReplyOf(made.store, session);
    expect(reply).toMatchObject({ role: 'assistant', text: 'Let me ask.' });
    expect(reply).not.toHaveProperty('status');
    expect(reply?.ask).toMatchObject({
      kind: 'choice',
      question: 'Which path?',
      recommended: 1,
      index: 1,
      total: 2,
    });
    const view = made.store.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.openCard).toBe(reply?.ask?.id);
  });

  it('a click answer starts the next run with the answer prompt, and the history carries the card', async () => {
    const made = await harness({
      planner: [
        { text: 'Which?', toolCalls: [{ name: 'ask_user', args: ASK_ARGS }] },
        { text: 'Plain it is.' },
      ],
    });
    const session = await newChat(made.store, 'Plan it.');
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const card = lastReplyOf(made.store, session)?.ask?.id ?? '';
    expect(await made.runs.answer(PROJECT, session, card, 0)).toEqual({ ok: true });
    await until(() => !made.runs.isRunning(PROJECT, session));
    const second = made.provider.requests[1]?.messages ?? [];
    expect(second[1]).toEqual({
      role: 'assistant',
      text: 'Which?\n\nQuestion: Which path?\n1. Plain\n2. Detailed (recommended)',
      toolCalls: [],
    });
    expect(second[second.length - 1]).toEqual({
      role: 'user',
      text: 'Answer to "Which path?": Plain',
    });
    expect(lastReplyOf(made.store, session)).toMatchObject({ text: 'Plain it is.' });
  });

  it('refuses an answer for a card that is not open or a bad choice, with no write', async () => {
    const made = await harness({
      planner: [{ text: 'Which?', toolCalls: [{ name: 'ask_user', args: ASK_ARGS }] }],
    });
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const card = lastReplyOf(made.store, session)?.ask?.id ?? '';
    const before = messagesOf(made.store, session).length;
    expect(await made.runs.answer(PROJECT, session, 'not-the-card', 0)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.notOpen,
    });
    expect(await made.runs.answer(PROJECT, session, card, 5)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.badChoice,
    });
    expect(messagesOf(made.store, session).length).toBe(before);
  });

  it('refuses an answer with no model, before any write', async () => {
    const none = await harness({}, {}, false);
    const session = await newChat(none.store);
    expect(await none.runs.answer(PROJECT, session, 'any', 0)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.noModel,
    });
  });

  it('a typed answer to the open card starts a run with the typed text as its prompt', async () => {
    const made = await harness({
      planner: [
        { text: 'Which?', toolCalls: [{ name: 'ask_user', args: ASK_ARGS }] },
        { text: 'Noted.' },
      ],
    });
    const session = await newChat(made.store, 'Plan it.');
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const view = made.store.read(PROJECT, session);
    if (!('summary' in view) || view.openCard === null) throw new Error('expected an open card');
    await made.store.send(
      { project: PROJECT, target: { kind: 'session', session }, text: 'My own way.' },
      true,
      view.openCard,
    );
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const second = made.provider.requests[1]?.messages ?? [];
    expect(second[second.length - 1]).toEqual({ role: 'user', text: 'My own way.' });
    expect(lastReplyOf(made.store, session)).toMatchObject({ text: 'Noted.' });
  });

  it('a claim that links a chat writes the feature-started event after the link line', async () => {
    const made = await harness({
      planner: [
        {
          toolCalls: [
            { name: 'write_file', args: { path: 'docs/specs/p5-demo/PLAN.md', content: '# Plan' } },
          ],
        },
        { text: 'Planned.' },
      ],
    });
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const view = made.store.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.summary.feature).toBe('p5-demo');
    // The event follows the claim and comes before the reply that the run saves last.
    const at = view.items.findIndex((item) => item.kind === 'event');
    expect(view.items[at]).toMatchObject({
      kind: 'event',
      event: 'feature-started',
      feature: 'p5-demo',
    });
    expect(view.items[view.items.length - 1]).toMatchObject({
      kind: 'message',
      message: { role: 'assistant', text: 'Planned.' },
    });
    expect(at).toBeLessThan(view.items.length - 1);
  });
});

describe('an unknown or unreachable project', () => {
  it('saves the unreachable text when the project has no environment', async () => {
    const made = await harness({ planner: [{ text: 'never' }] }, { environmentOf: () => null });
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      text: CHAT_RUN_TEXTS.errors.unreachable,
      status: 'error',
    });
  });
});

describe('receipts in the planner history (p6-next-bar, D58)', () => {
  it('maps an approved-plan receipt to the plan prompt and skips an approved-spec receipt', async () => {
    const made = await harness({ planner: [{ text: 'Done.' }] });
    const session = await newChat(made.store, 'First.');
    expect(
      await made.store.receipt(PROJECT, session, {
        receipt: 'approved-plan',
        feature: 'p6-next-bar',
      }),
    ).toEqual({ ok: true });
    expect(
      await made.store.receipt(PROJECT, session, {
        receipt: 'approved-spec',
        feature: 'p6-next-bar',
      }),
    ).toEqual({ ok: true });
    await made.store.send(
      { project: PROJECT, target: { kind: 'session', session }, text: 'Third.' },
      true,
    );
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const first = made.provider.requests[0]?.messages ?? [];
    expect(first).toEqual([
      { role: 'user', text: 'First.' },
      { role: 'user', text: planApprovedPrompt('p6-next-bar') },
      { role: 'user', text: 'Third.' },
    ]);
  });
});

// Approve plan in the runs (p6-next-bar, D58, Design §4): each refusal leaves the plan and the session unchanged; the
// success writes the plan, saves the receipt and starts the planner with the plan prompt; a failed receipt after the
// write leaves the plan approved and starts nothing.
describe('Approve plan (D58)', () => {
  const FEATURE = 'p6-next-bar';
  const PLAN = '# Plan\nStatus: draft\n\nSteps.\n';

  function planFile(): string {
    return join(projectRoot, 'docs', 'specs', FEATURE, 'PLAN.md');
  }

  async function writeFeaturePlan(text = PLAN): Promise<void> {
    await fs.mkdir(join(projectRoot, 'docs', 'specs', FEATURE), { recursive: true });
    await fs.writeFile(planFile(), text);
  }

  async function planText(): Promise<string> {
    return fs.readFile(planFile(), 'utf8');
  }

  /** A chat with its first message, linked to the feature. */
  async function linkedChat(made: Harness, feature = FEATURE): Promise<string> {
    const session = await newChat(made.store, 'Plan the next bar.');
    expect(await made.store.link(PROJECT, session, feature)).toEqual({ ok: true });
    return session;
  }

  /** The session's saved view, as JSON, so a refused call can be shown to change nothing. */
  function snapshot(made: Harness, session: string): string {
    return JSON.stringify(made.store.read(PROJECT, session));
  }

  /** The local environment with every write refused: the failed-write case. */
  function failingWrites(): Environment {
    const env = localEnvironment();
    const refuse = async (): Promise<void> => {
      throw new Error('the disk refused the write');
    };
    return { ...env, files: { ...env.files, writeFile: refuse, rename: refuse } };
  }

  it('refuses with no model, and writes nothing', async () => {
    const made = await harness({ planner: [{ text: 'never' }] }, {}, false);
    await writeFeaturePlan();
    const session = await linkedChat(made);
    const before = snapshot(made, session);
    expect(await made.runs.approvePlan(PROJECT, session, FEATURE)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.noModel,
    });
    expect(await planText()).toBe(PLAN);
    expect(snapshot(made, session)).toBe(before);
  });

  it('refuses while the session has a run, and writes nothing', async () => {
    const made = await harness({ planner: [{ text: 'partial ', hold: true }] });
    await writeFeaturePlan();
    const session = await linkedChat(made);
    await made.runs.start(PROJECT, session);
    await until(() => textOf(made, session) === 'partial ');
    expect(await made.runs.approvePlan(PROJECT, session, FEATURE)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.running,
    });
    expect(await planText()).toBe(PLAN);
    made.runs.stop(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
  });

  it('refuses an unreachable or unknown project, and writes nothing', async () => {
    const made = await harness({ planner: [{ text: 'never' }] }, { environmentOf: () => null });
    await writeFeaturePlan();
    const session = await linkedChat(made);
    const before = snapshot(made, session);
    expect(await made.runs.approvePlan(PROJECT, session, FEATURE)).toEqual({
      ok: false,
      reason: CHAT_REASONS.unreachable,
    });
    expect(await planText()).toBe(PLAN);
    expect(snapshot(made, session)).toBe(before);
  });

  it('refuses an unknown session, or one not linked to the feature, and writes nothing', async () => {
    const made = await harness({ planner: [{ text: 'never' }] });
    await writeFeaturePlan();
    const unlinked = await newChat(made.store, 'Unlinked.');
    expect(await made.runs.approvePlan(PROJECT, unlinked, FEATURE)).toEqual({
      ok: false,
      reason: CHAT_REASONS.noSession,
    });
    const other = await linkedChat(made, 'p6-other');
    expect(await made.runs.approvePlan(PROJECT, other, FEATURE)).toEqual({
      ok: false,
      reason: CHAT_REASONS.noSession,
    });
    expect(await made.runs.approvePlan(PROJECT, randomUUID(), FEATURE)).toEqual({
      ok: false,
      reason: CHAT_REASONS.noSession,
    });
    expect(await planText()).toBe(PLAN);
    expect(made.provider.requests).toHaveLength(0);
  });

  it('refuses a failed plan write, with the session and the planner unchanged', async () => {
    const made = await harness(
      { planner: [{ text: 'never' }] },
      { environmentOf: () => failingWrites() },
    );
    await writeFeaturePlan();
    const session = await linkedChat(made);
    const before = snapshot(made, session);
    expect(await made.runs.approvePlan(PROJECT, session, FEATURE)).toEqual({
      ok: false,
      reason: PLAN_APPROVE_REASONS.write,
    });
    expect(await planText()).toBe(PLAN);
    expect(snapshot(made, session)).toBe(before);
    expect(made.provider.requests).toHaveLength(0);
  });

  it('writes the plan, saves the receipt and starts the planner with the plan prompt', async () => {
    const made = await harness({ planner: [{ text: 'Spec next.' }] });
    await writeFeaturePlan();
    const session = await linkedChat(made);
    expect(await made.runs.approvePlan(PROJECT, session, FEATURE)).toEqual({ ok: true });
    expect(await planText()).toBe('# Plan\nStatus: approved\n\nSteps.\n');
    await until(() => !made.runs.isRunning(PROJECT, session));
    const view = made.store.read(PROJECT, session);
    if (!('summary' in view)) throw new Error('expected a view');
    const kinds = view.items.map((item) =>
      item.kind === 'receipt' ? `receipt:${item.receipt}` : item.kind,
    );
    expect(kinds).toEqual(['message', 'receipt:approved-plan', 'message']);
    expect(made.provider.requests[0]?.messages.at(-1)).toEqual({
      role: 'user',
      text: planApprovedPrompt(FEATURE),
    });
    expect(made.rule).toContain('plan approve: approved');
  });

  it('leaves the plan approved and starts nothing when the receipt cannot be saved', async () => {
    const real = createSessionStore({
      rootDir: appData,
      newId: () => randomUUID(),
      now: () => Date.now(),
      logger: { info: () => undefined, error: () => undefined },
    });
    await real.load();
    const failing: SessionStore = {
      ...real,
      receipt: async () => ({ ok: false, reason: CHAT_REASONS.save }),
    };
    const runs = createChatRuns({
      resolve: resolverOf({
        provider: createScriptedProvider({ planner: [{ text: 'never' }] }),
        model: 'fake',
      }),
      store: failing,
      environmentOf: () => localEnvironment(),
      rootOf: () => projectRoot,
      logRule: { info: () => undefined, error: () => undefined, warn: () => undefined },
      push: () => undefined,
      ids: () => randomUUID(),
      now: () => Date.now(),
    });
    await writeFeaturePlan();
    const session = await real.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'Plan it.' },
      true,
    );
    if (!session.ok) throw new Error(session.reason);
    await real.link(PROJECT, session.session.id, FEATURE);
    expect(await runs.approvePlan(PROJECT, session.session.id, FEATURE)).toEqual({
      ok: false,
      reason: PLAN_APPROVE_REASONS.notStarted,
    });
    expect(await planText()).toBe('# Plan\nStatus: approved\n\nSteps.\n');
    expect(runs.isRunning(PROJECT, session.session.id)).toBe(false);
  });
});

// Revise in the runs (p6-build-start, D59): the planner starts in the linked session with the revise prompt, after the
// refusals in their order; a refusal starts nothing and saves no line.
describe('Revise (D59)', () => {
  const FEATURE = 'p6-build-start';
  const PROBLEM = 'the limit is\n3 or 4';

  /** A chat linked to a feature of its own: each harness shares the app data, so each link needs its own slug. */
  async function linkedChat(made: Harness, feature: string): Promise<string> {
    const session = await newChat(made.store, 'Build the feature.');
    expect(await made.store.link(PROJECT, session, feature)).toEqual({ ok: true });
    return session;
  }

  it('refuses with no model, while a run goes on, for an unknown project, or an unlinked session', async () => {
    const none = await harness({ planner: [{ text: 'never' }] }, {}, false);
    const noModelSession = await linkedChat(none, 'p6-build-none');
    expect(await none.runs.revise(PROJECT, noModelSession, 'p6-build-none', PROBLEM)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.noModel,
    });

    const made = await harness({ planner: [{ text: 'partial ', hold: true }] });
    const session = await linkedChat(made, 'p6-build-run');
    await made.runs.start(PROJECT, session);
    await until(() => textOf(made, session) === 'partial ');
    expect(await made.runs.revise(PROJECT, session, 'p6-build-run', PROBLEM)).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.running,
    });
    made.runs.stop(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));

    const unknown = await harness({ planner: [{ text: 'never' }] }, { environmentOf: () => null });
    const unknownSession = await linkedChat(unknown, 'p6-build-unknown');
    expect(await unknown.runs.revise(PROJECT, unknownSession, 'p6-build-unknown', PROBLEM)).toEqual(
      { ok: false, reason: CHAT_REASONS.unreachable },
    );

    const plain = await harness({ planner: [{ text: 'never' }] });
    const unlinked = await newChat(plain.store, 'Unlinked.');
    expect(await plain.runs.revise(PROJECT, unlinked, FEATURE, PROBLEM)).toEqual({
      ok: false,
      reason: CHAT_REASONS.noSession,
    });
    expect(plain.provider.requests).toHaveLength(0);
  });

  it('starts the planner with the revise prompt, and saves no line', async () => {
    const made = await harness({ planner: [{ text: 'Settle the limit first.' }] });
    const session = await linkedChat(made, FEATURE);
    expect(await made.runs.revise(PROJECT, session, FEATURE, PROBLEM)).toEqual({ ok: true });
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(made.provider.requests[0]?.messages.at(-1)).toEqual({
      role: 'user',
      text: specRevisePrompt(FEATURE, PROBLEM),
    });
    const view = made.store.read(PROJECT, session);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.items.map((item) => item.kind)).toEqual(['message', 'message']);
    expect(made.rule).toContain('spec revise: started');
  });
});

describe('a reply that switches to the backup model (p8-backup-switch-over, G2, G5)', () => {
  const failure: ScriptedTurn = { error: 'network' };

  it('switches for one reply only, saves the switch with it, and the next reply tries the main first', async () => {
    const main = createScriptedProvider({
      planner: [failure, failure, { text: 'From the main again.' }],
    });
    const backup = createScriptedProvider({ planner: [{ text: 'From the backup.' }] });
    const made = await harness(
      {},
      {
        resolve: async () => ({
          ok: true,
          provider: main,
          model: 'main-m',
          providerId: 'prov-main',
          source: 'defaults',
          backup: {
            provider: backup,
            model: 'bak-m',
            providerId: 'prov-bak',
            blocked: () => 0,
          },
        }),
      },
    );
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const first = messagesOf(made.store, session)[1];
    expect(first).toMatchObject({
      text: 'From the backup.',
      switched: { main: 'main-m', backup: 'bak-m', cause: 'network' },
    });
    expect(made.pushes.map((event) => event.kind)).toEqual(['start', 'switched', 'text', 'end']);
    expect(made.pushes[1]).toMatchObject({
      kind: 'switched',
      switched: { main: 'main-m', backup: 'bak-m', cause: 'network' },
    });

    // The next reply starts on the main model again and has no switch.
    await made.store.send(
      { project: PROJECT, target: { kind: 'session', session }, text: 'And again.' },
      true,
    );
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    const second = messagesOf(made.store, session)[3];
    expect(second).toMatchObject({ text: 'From the main again.' });
    expect(second).not.toHaveProperty('switched');
  });

  it('shows the switch in the live state, and a failed backup ends the reply with its error text', async () => {
    const main = createScriptedProvider({ planner: [{ error: 'auth' }] });
    const backup = createScriptedProvider({ planner: [{ text: 'Half ', hold: true }] });
    const made = await harness(
      {},
      {
        resolve: async () => ({
          ok: true,
          provider: main,
          model: 'main-m',
          providerId: 'prov-main',
          source: 'defaults',
          backup: {
            provider: backup,
            model: 'bak-m',
            providerId: 'prov-bak',
            blocked: () => 0,
          },
        }),
      },
    );
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => textOf(made, session) === 'Half ');
    const state = made.runs.state(PROJECT, session);
    expect(state).toMatchObject({
      running: true,
      switched: { main: 'main-m', backup: 'bak-m', cause: 'auth' },
    });
    made.runs.stop(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      status: 'stopped',
      switched: { cause: 'auth' },
    });
  });

  it('records the offline provider after the retry fails, and clears it when a request works', async () => {
    const changes: string[] = [];
    const offline = new Set<string>();
    const health = {
      markOffline: (id: string) => {
        offline.add(id);
        changes.push(`offline:${id}`);
      },
      clear: (id: string) => {
        if (offline.delete(id)) changes.push(`clear:${id}`);
      },
    };
    const main = createScriptedProvider({ planner: [failure, failure, { text: 'Back.' }] });
    const made = await harness(
      {},
      {
        health,
        resolve: async () => ({
          ok: true,
          provider: main,
          model: 'main-m',
          providerId: 'prov-main',
          source: 'defaults',
        }),
      },
    );
    const session = await newChat(made.store);
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(messagesOf(made.store, session)[1]).toMatchObject({
      status: 'error',
      text: CHAT_RUN_TEXTS.errors.network,
    });
    expect(offline.has('prov-main')).toBe(true);
    await made.store.send(
      { project: PROJECT, target: { kind: 'session', session }, text: 'Try again.' },
      true,
    );
    await made.runs.start(PROJECT, session);
    await until(() => !made.runs.isRunning(PROJECT, session));
    expect(offline.has('prov-main')).toBe(false);
    expect(changes).toEqual(['offline:prov-main', 'clear:prov-main']);
  });
});
