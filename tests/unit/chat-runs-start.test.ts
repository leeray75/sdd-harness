import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createChatRuns, type ChatModelResolver, type ChatRuns } from '../../src/main/chat/runs';
import type { Provider } from '../../src/agent/provider/types';
import { CHAT_RUN_REASONS } from '../../src/shared/chat-run';
import { localEnvironment } from '../../src/main/env';
import type { RuleLogger } from '../../src/main/policy/rule-event';
import { createSessionStore, type SessionStore } from '../../src/main/sessions/store';
import { CHAT_REASONS, carryHistoryText } from '../../src/shared/chat-sessions';
import { START_REASONS, startPromptOf, type StartRequest } from '../../src/shared/start-flow';
import { createScriptedProvider, type ScriptedTurn } from '../support/scripted-provider';

// The start call of the New feature screen (p5-new-feature-flow, D55, Design §4): the refusals before any write, the
// file check, the run with the start prompt, the history of a later send, and the one log line per call.

const PROJECT = '11111111-2222-4333-8444-555555555555';

/** A resolver that gives the planner the model, or the no-model refusal (routing's shape, G5). */
function resolverOf(model: { provider: Provider; model: string } | null): ChatModelResolver {
  return async () =>
    model === null
      ? { ok: false, reason: CHAT_RUN_REASONS.noModel }
      : { ok: true, provider: model.provider, model: model.model, providerId: null, source: 'dev' };
}

let appData: string;
let projectRoot: string;

beforeEach(async () => {
  appData = await fs.mkdtemp(join(tmpdir(), 'sdd-start-app-'));
  projectRoot = await fs.mkdtemp(join(tmpdir(), 'sdd-start-project-'));
  await fs.mkdir(join(projectRoot, 'docs'), { recursive: true });
  await fs.writeFile(join(projectRoot, 'docs', 'idea.md'), '# Idea\n', 'utf8');
});

afterEach(async () => {
  await fs.rm(appData, { recursive: true, force: true });
  await fs.rm(projectRoot, { recursive: true, force: true });
});

interface Made {
  store: SessionStore;
  runs: ChatRuns;
  rule: string[];
  provider: ReturnType<typeof createScriptedProvider>;
}

function harness(script: Partial<Record<'planner', ScriptedTurn[]>>, withModel = true): Made {
  const store = createSessionStore({
    rootDir: appData,
    newId: () => randomUUID(),
    now: () => Date.now(),
    logger: { info: () => undefined, error: () => undefined },
  });
  const provider = createScriptedProvider(script);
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
    push: () => undefined,
    ids: () => randomUUID(),
    now: () => Date.now(),
  });
  return { store, runs, rule, provider };
}

async function until(check: () => boolean, limitMs = 2000): Promise<void> {
  const end = Date.now() + limitMs;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

async function sessionCount(store: SessionStore): Promise<number> {
  return store.listForProject(PROJECT).length;
}

const TICKET: StartRequest = { project: PROJECT, way: 'ticket', ticket: 7, title: 'Fix login' };
const FILE: StartRequest = { project: PROJECT, way: 'file', path: 'docs/idea.md' };
const PASTE: StartRequest = { project: PROJECT, way: 'paste', text: 'The spec' };

describe('startFrom refusals', () => {
  it('refuses with no model, and writes nothing', async () => {
    const made = harness({}, false);
    const result = await made.runs.startFrom(TICKET, true);
    expect(result).toEqual({ ok: false, reason: START_REASONS.noModel });
    expect(await sessionCount(made.store)).toBe(0);
  });

  it('refuses an unreachable project, and writes nothing', async () => {
    const made = harness({});
    const result = await made.runs.startFrom(PASTE, false);
    expect(result).toEqual({ ok: false, reason: CHAT_REASONS.unreachable });
    expect(await sessionCount(made.store)).toBe(0);
  });

  it('refuses a file that is missing, a folder, or not under the project, before any write', async () => {
    const made = harness({});
    await fs.mkdir(join(projectRoot, 'docs', 'folder.md'));
    for (const path of ['docs/missing.md', 'docs/folder.md']) {
      const result = await made.runs.startFrom({ ...FILE, path }, true);
      expect(result).toEqual({ ok: false, reason: START_REASONS.fileMissing });
    }
    expect(await sessionCount(made.store)).toBe(0);
    expect(made.rule).toContain('chat start file: refused (fileMissing)');
  });
});

describe('startFrom accepted', () => {
  it('a ticket start runs the planner with the exact ticket prompt, as the task of an empty history', async () => {
    const made = harness({ planner: [{ text: 'I read the issue.' }] });
    const result = await made.runs.startFrom(TICKET, true);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    expect(result.session.feature).toBeNull();
    expect(result.session.title).toBe('#7 Fix login');
    await until(() => !made.runs.isRunning(PROJECT, result.session.id));
    expect(made.provider.requests[0]?.messages).toEqual([
      {
        role: 'user',
        text: startPromptOf({ kind: 'start', way: 'ticket', ticket: 7, title: 'Fix login', at: 0 }),
      },
    ]);
    const view = made.store.read(PROJECT, result.session.id);
    if (!('items' in view)) throw new Error('the session should be read');
    expect(view.items[0]).toMatchObject({ kind: 'start', line: { way: 'ticket', ticket: 7 } });
    expect(view.messages.map((message) => message.role)).toEqual(['assistant']);
    expect(made.rule).toContain('chat start ticket: accepted');
  });

  it('a start with a carry writes the carry line first, and the planner gets the framed summary as its first user turn', async () => {
    const made = harness({ planner: [{ text: 'I read the issue.' }] });
    const carry = { from: 'p6-demo', summary: 'p6-demo shipped.', at: 0 };
    const result = await made.runs.startFrom(TICKET, true, carry);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    await until(() => !made.runs.isRunning(PROJECT, result.session.id));
    expect(made.provider.requests[0]?.messages).toEqual([
      { role: 'user', text: carryHistoryText('p6-demo', 'p6-demo shipped.') },
      {
        role: 'user',
        text: startPromptOf({ kind: 'start', way: 'ticket', ticket: 7, title: 'Fix login', at: 0 }),
      },
    ]);
    const view = made.store.read(PROJECT, result.session.id);
    if (!('items' in view)) throw new Error('the session should be read');
    expect(view.items[0]).toEqual({
      kind: 'carry',
      from: 'p6-demo',
      summary: 'p6-demo shipped.',
      at: 0,
    });
    expect(view.items[1]).toMatchObject({ kind: 'start', line: { way: 'ticket', ticket: 7 } });
  });

  it('a file start checks the file and gives the file prompt', async () => {
    const made = harness({ planner: [{ text: 'Checked.' }] });
    const result = await made.runs.startFrom(FILE, true);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    await until(() => !made.runs.isRunning(PROJECT, result.session.id));
    expect(result.session.title).toBe('docs/idea.md');
    expect(made.provider.requests[0]?.messages[0]).toEqual({
      role: 'user',
      text: 'Import the spec in docs/idea.md. Read it with read_file, check it for gaps only, and ask about each gap with choices.',
    });
  });

  it('a paste start writes the bubble, and a later send has the start prompt once and no paste copy', async () => {
    const made = harness({
      planner: [{ text: 'Gap one?' }, { text: 'Thanks.' }],
    });
    const result = await made.runs.startFrom(PASTE, true);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    await until(() => !made.runs.isRunning(PROJECT, result.session.id));
    await made.store.send(
      { project: PROJECT, target: { kind: 'session', session: result.session.id }, text: 'Next.' },
      true,
    );
    expect(await made.runs.start(PROJECT, result.session.id)).toEqual({ ok: true });
    await until(() => !made.runs.isRunning(PROJECT, result.session.id));
    const later = made.provider.requests[1]?.messages ?? [];
    expect(later).toEqual([
      {
        role: 'user',
        text: 'Import the spec below. Check it for gaps only, and ask about each gap with choices.\n\nThe spec',
      },
      { role: 'assistant', text: 'Gap one?', toolCalls: [] },
      { role: 'user', text: 'Next.' },
    ]);
  });

  it('logs one line per call with no text, path or title', async () => {
    const made = harness({ planner: [{ text: 'Done.' }] });
    await made.runs.startFrom(PASTE, true);
    const line = made.rule.find((entry) => entry.startsWith('chat start paste'));
    expect(line).toBe('chat start paste: accepted');
    expect(made.rule.join('\n')).not.toContain('The spec');
  });
});
