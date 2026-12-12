// The planner chat's starts use routing (p8-routing-and-self-hosted-only, G5, AC5). Each start asks the resolver for the
// planner. A refusal (no model, can't be reached, self-hosted only) returns its fixed text and writes nothing: no
// message reply, no session, no run. A rules change between two starts changes the second start's result.

import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChatRuns, type ChatModelResolver } from '../../src/main/chat/runs';
import { localEnvironment } from '../../src/main/env';
import { createSessionStore, type SessionStore } from '../../src/main/sessions/store';
import { CHAT_RUN_REASONS } from '../../src/shared/chat-run';
import { START_REASONS } from '../../src/shared/start-flow';
import { SELF_HOSTED_REFUSAL, UNREACHABLE_MODEL_REFUSAL } from '../../src/shared/self-hosted-only';
import { createScriptedProvider } from '../support/scripted-provider';

const PROJECT = '11111111-2222-4333-8444-555555555555';

let appData: string;
let projectRoot: string;

beforeEach(async () => {
  appData = await fs.mkdtemp(join(tmpdir(), 'chat-routing-data-'));
  projectRoot = await fs.mkdtemp(join(tmpdir(), 'chat-routing-root-'));
});

afterEach(async () => {
  await fs.rm(appData, { recursive: true, force: true });
  await fs.rm(projectRoot, { recursive: true, force: true });
});

async function until(check: () => boolean, limitMs = 2000): Promise<void> {
  const end = Date.now() + limitMs;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** A resolver whose answer the test changes: a model, or a refusal with its fixed text. */
function switchable(initial: { refuse: string | null }) {
  const state = { refuse: initial.refuse };
  const provider = createScriptedProvider({ planner: [{ text: 'Hello back.' }] });
  const resolve = vi.fn<ChatModelResolver>(async () =>
    state.refuse === null
      ? { ok: true, provider, model: 'planner-model', providerId: 'p1', source: 'defaults' }
      : { ok: false, reason: state.refuse },
  );
  return { state, provider, resolve };
}

async function harnessWith(resolve: ChatModelResolver) {
  const store: SessionStore = createSessionStore({
    rootDir: appData,
    newId: () => randomUUID(),
    now: () => Date.now(),
    logger: { info: () => undefined, error: () => undefined },
  });
  await store.load();
  const runs = createChatRuns({
    resolve,
    store,
    environmentOf: () => localEnvironment(),
    rootOf: () => projectRoot,
    logRule: { info: () => undefined, error: () => undefined, warn: () => undefined },
    push: () => undefined,
    ids: () => randomUUID(),
    now: () => Date.now(),
  });
  return { store, runs };
}

/** Saves one user message in a new chat, so there is a last message to start from. */
async function newChat(store: SessionStore): Promise<string> {
  const sent = await store.send(
    { project: PROJECT, target: { kind: 'new' }, text: 'Plan it.' },
    true,
  );
  if (!sent.ok) throw new Error(sent.reason);
  return sent.session.id;
}

/** The number of items a session holds, or -1 when it cannot be read. */
function itemsOf(store: SessionStore, session: string): number {
  const view = store.read(PROJECT, session);
  return 'items' in view ? view.items.length : -1;
}

describe('planner starts use routing (G5, AC5)', () => {
  it('asks the resolver for the planner at each start', async () => {
    const made = switchable({ refuse: null });
    const { store, runs } = await harnessWith(made.resolve);
    const session = await newChat(store);
    expect(await runs.start(PROJECT, session)).toEqual({ ok: true });
    expect(made.resolve).toHaveBeenCalledWith(PROJECT, 'planner');
    await until(() => !runs.isRunning(PROJECT, session));
  });

  it.each([
    ['no model', CHAT_RUN_REASONS.noModel],
    ['can not be reached', UNREACHABLE_MODEL_REFUSAL],
    ['self-hosted only', SELF_HOSTED_REFUSAL],
  ])(
    'a refused start (%s) returns its text, writes nothing and runs nothing',
    async (_name, reason) => {
      const made = switchable({ refuse: reason });
      const { store, runs } = await harnessWith(made.resolve);
      const session = await newChat(store);
      const before = itemsOf(store, session);
      expect(await runs.start(PROJECT, session)).toEqual({ ok: false, reason });
      expect(await runs.preflight(PROJECT)).toEqual({ ok: false, reason });
      expect(itemsOf(store, session)).toBe(before);
      expect(runs.isRunning(PROJECT, session)).toBe(false);
    },
  );

  it('a refused new feature start writes no session', async () => {
    const made = switchable({ refuse: CHAT_RUN_REASONS.noModel });
    const { store, runs } = await harnessWith(made.resolve);
    const result = await runs.startFrom({ project: PROJECT, way: 'paste', text: 'The spec' }, true);
    expect(result).toEqual({ ok: false, reason: START_REASONS.noModel });
    expect(store.listForProject(PROJECT)).toHaveLength(0);
  });

  it('a rules change between two starts changes the second start', async () => {
    const made = switchable({ refuse: null });
    const { store, runs } = await harnessWith(made.resolve);
    const session = await newChat(store);
    expect(await runs.start(PROJECT, session)).toEqual({ ok: true });
    await until(() => !runs.isRunning(PROJECT, session));
    made.state.refuse = SELF_HOSTED_REFUSAL;
    expect(await runs.start(PROJECT, session)).toEqual({ ok: false, reason: SELF_HOSTED_REFUSAL });
  });
});
