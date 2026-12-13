import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOpenAIProvider } from '../../src/agent/provider/openai';
import type { Provider } from '../../src/agent/provider/types';
import { createChatRuns, type ChatRuns } from '../../src/main/chat/runs';
import { localEnvironment } from '../../src/main/env';
import type { HumanActionSender } from '../../src/main/human/channel';
import type { RouteResult } from '../../src/main/models/routing';
import { DEFAULT_POLICY_CONTEXT } from '../../src/main/policy/context';
import type { RuleLogger } from '../../src/main/policy/rule-event';
import { createSessionStore, type SessionStore } from '../../src/main/sessions/store';
import { createUsageStore, type UsageStore } from '../../src/main/usage/store';
import { createBuildCalls, type BuildCallsDeps } from '../../src/main/workflow/build-calls';
import { createInProcessJobRunner } from '../../src/main/workflow/job-runner';
import { approvalOf, hashSpec, writeSpecState } from '../../src/main/workflow/spec-lock';
import {
  buildTotal,
  groupTotals,
  tokensOf,
  totalOf,
  type RequestRecord,
  type StepRecord,
  type UsageRecord,
} from '../../src/shared/usage';
import { createScriptedProvider, type ScriptedTurn } from '../support/scripted-provider';

// The chat and the build record their usage (p9-usage-tracking, T5, AC5, AC8, AC10): the real runs, the real switch-over,
// the real meter and the real usage store over a temp folder, with scripted adapters. Nothing reaches a network.

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const FEATURE = 'p9-wiring';
const TRUSTED: HumanActionSender = { senderId: 1, frameUrl: 'app://main' };
const CLOCK_START = Date.UTC(2026, 11, 13, 12, 0, 0);

const SPEC =
  '---\nstatus: draft\nticket: T-1\n---\n\n# Spec\n\n## Goals\n\n- **G1:** x\n\n## Acceptance criteria\n\n- **AC1:** y\n';

const IMPL_OK = `## Implementation report
- Tasks completed: T1   - Tasks not completed: none
- Changes file: docs/specs/${FEATURE}/changes.md; rows: 1 (created 1, edited 0, deleted 0, moved 0)
- Checks run: pnpm test -> pass
- Deviations or concerns: none
`;

const reviewPass = (
  n: number | string,
  summary = 'The work matches the spec.',
): string => `## Review round ${n}
Verdict: PASS
Summary: ${summary}
### Findings
None.
`;

const CHANGE_ANALYSIS = `## Findings analysis (round U1)
| Finding | Decision | Reasoning (evidence) | Action taken |
| --- | --- | --- | --- |
| U1-1 | ACCEPT | a clear request | renamed the helper |
Changes file: docs/specs/${FEATURE}/changes.md; rows added or updated this round: 1
Checks run: pnpm test -> pass
`;

let appData: string;
let root: string;
let store: UsageStore;

beforeEach(async () => {
  appData = await mkdtemp(join(tmpdir(), 'sdd-usage-app-'));
  root = await mkdtemp(join(tmpdir(), 'sdd-usage-root-'));
  await mkdir(join(root, 'docs', 'specs'), { recursive: true });
  store = createUsageStore({
    rootDir: appData,
    logger: { info: () => undefined, error: () => undefined },
    now: () => CLOCK_START,
  });
});

afterEach(async () => {
  await rm(appData, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const requestsOf = (records: UsageRecord[]): RequestRecord[] =>
  records.filter((r): r is RequestRecord => r.kind === 'request');
const stepsOf = (records: UsageRecord[]): StepRecord[] =>
  records.filter((r): r is StepRecord => r.kind === 'step');

// ---------------------------------------------------------------------------------------------
// The chat
// ---------------------------------------------------------------------------------------------

interface ChatHarness {
  sessions: SessionStore;
  runs: ChatRuns;
}

async function chatHarness(
  route: (provider: Provider) => RouteResult,
  provider: Provider,
): Promise<ChatHarness> {
  const sessions = createSessionStore({
    rootDir: appData,
    newId: () => randomUUID(),
    now: () => Date.now(),
    logger: { info: () => undefined, error: () => undefined },
  });
  await sessions.load();
  const logRule: RuleLogger = {
    info: () => undefined,
    error: () => undefined,
    warn: () => undefined,
  };
  const runs = createChatRuns({
    resolve: async () => route(provider),
    store: sessions,
    environmentOf: () => localEnvironment(),
    rootOf: () => root,
    logRule,
    push: () => undefined,
    ids: () => randomUUID(),
    now: () => Date.now(),
    wait: async () => undefined,
    usage: store,
  });
  return { sessions, runs };
}

async function newChat(sessions: SessionStore, text: string): Promise<string> {
  const sent = await sessions.send({ project: PROJECT, target: { kind: 'new' }, text }, true);
  if (!sent.ok) throw new Error(`send refused: ${sent.reason}`);
  return sent.session.id;
}

async function idle(runs: ChatRuns, session: string): Promise<void> {
  await vi.waitFor(() => expect(runs.isRunning(PROJECT, session)).toBe(false), { timeout: 5000 });
}

const hosted =
  (model: string, kind: 'hosted' | 'server' | 'private-server') =>
  (provider: Provider): RouteResult => ({
    ok: true,
    provider,
    model,
    providerId: 'prov-1',
    providerKind: kind,
    source: 'defaults',
    backup: null,
  });

describe('the planner chat records its requests (AC5)', () => {
  it('makes one record per request that reported counts, with the session and the model, and saves the cost with the reply', async () => {
    const provider = createScriptedProvider({
      planner: [
        {
          text: 'Let me look.',
          toolCalls: [{ name: 'list_files', args: { path: '.' } }],
          usage: { inputTokens: 1_000_000, outputTokens: 0 },
        },
        { text: 'Done.', usage: { inputTokens: 500_000, outputTokens: 100_000 } },
      ],
    });
    const h = await chatHarness(hosted('gpt-4o', 'hosted'), provider);
    const session = await newChat(h.sessions, 'Plan a login page.');
    expect(await h.runs.start(PROJECT, session)).toEqual({ ok: true });
    await idle(h.runs, session);

    const { records } = await store.read();
    const made = requestsOf(records);
    expect(made).toHaveLength(provider.requests.length);
    expect(
      made.map((r) => [
        r.project,
        r.session,
        r.job,
        r.model,
        r.providerId,
        r.providerKind,
        r.build,
      ]),
    ).toEqual(made.map(() => [PROJECT, session, 'planner', 'gpt-4o', 'prov-1', 'hosted', null]));
    // gpt-4o: $2.50 input, $10 output per million tokens.
    expect(made.map((r) => r.cost)).toEqual([2_500_000_000, 1_250_000_000 + 1_000_000_000]);

    const view = h.sessions.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.messages[1]).toMatchObject({
      tokens: 1_600_000,
      cost: 2_500_000_000 + 2_250_000_000,
      unpriced: 0,
    });
  });

  it('keeps tokens only, with their unpriced count, for a private server, and records the tokens', async () => {
    const provider = createScriptedProvider({
      planner: [{ text: 'Hi.', usage: { inputTokens: 100, outputTokens: 20 } }],
    });
    const h = await chatHarness(hosted('gpt-4o', 'private-server'), provider);
    const session = await newChat(h.sessions, 'Hello');
    await h.runs.start(PROJECT, session);
    await idle(h.runs, session);
    const made = requestsOf((await store.read()).records);
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ providerKind: 'private-server', cost: null, inputTokens: 100 });
    const view = h.sessions.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.messages[1]).toMatchObject({ tokens: 120, unpriced: 120 });
    expect(view.messages[1]).not.toHaveProperty('cost');
  });

  it('records the tokens of a reply that was stopped, and saves no figure with it', async () => {
    const provider = createScriptedProvider({
      planner: [{ text: 'Part', hold: true, usage: { inputTokens: 50, outputTokens: 1 } }],
    });
    const h = await chatHarness(hosted('gpt-4o', 'hosted'), provider);
    const session = await newChat(h.sessions, 'Hello');
    await h.runs.start(PROJECT, session);
    await vi.waitFor(() => expect(provider.requests).toHaveLength(1));
    h.runs.stop(PROJECT, session);
    await idle(h.runs, session);
    const view = h.sessions.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.messages[1]).toMatchObject({ status: 'stopped' });
    expect(view.messages[1]).not.toHaveProperty('tokens');
    expect(view.messages[1]).not.toHaveProperty('cost');
  });
});

// ---------------------------------------------------------------------------------------------
// The build
// ---------------------------------------------------------------------------------------------

async function lockSpec(): Promise<void> {
  const path = join(root, 'docs', 'specs', FEATURE, 'SPECS.md');
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, SPEC);
  const hash = await hashSpec(localEnvironment(), root, FEATURE);
  if (hash === null) throw new Error('the test spec could not be hashed');
  const written = await writeSpecState(localEnvironment(), root, {
    version: 1,
    feature: FEATURE,
    sha256: hash,
    approvedAt: '2026-12-06T10:00:00.000Z',
    editing: false,
  });
  expect(written.ok).toBe(true);
}

interface BuildHarness {
  calls: ReturnType<typeof createBuildCalls>;
  writer: ReturnType<typeof createScriptedProvider>;
  reviewer: ReturnType<typeof createScriptedProvider>;
  log: { info: ReturnType<typeof vi.fn> };
  clock: { now: number };
}

function buildHarness(script: {
  writer: ScriptedTurn[];
  reviewer: ScriptedTurn[];
  /** Run at each request, with the harness's calls: lets a test pause and move the clock. */
  onRequest?: (job: 'writer' | 'reviewer', index: number, h: BuildHarness) => void;
  /** Milliseconds the clock moves at each request. */
  stepMs?: number;
}): BuildHarness {
  const writer = createScriptedProvider({ writer: script.writer });
  const reviewer = createScriptedProvider({ reviewer: script.reviewer });
  const clock = { now: CLOCK_START };
  const log = { info: vi.fn(), error: vi.fn(), warn: vi.fn() };
  const timed = (job: 'writer' | 'reviewer', inner: Provider): Provider => {
    let index = 0;
    return {
      listModels: (signal) => inner.listModels(signal),
      stream(request, signal) {
        clock.now += script.stepMs ?? 0;
        script.onRequest?.(job, index++, h);
        return inner.stream(request, signal);
      },
    };
  };
  const resolve: BuildCallsDeps['resolve'] = async (_project, job): Promise<RouteResult> =>
    job === 'reviewer'
      ? {
          ok: true,
          provider: timed('reviewer', reviewer),
          model: 'claude-sonnet-4-5',
          providerId: 'prov-review',
          providerKind: 'hosted',
          source: 'defaults',
          backup: null,
        }
      : {
          ok: true,
          provider: timed('writer', writer),
          model: 'local-llama',
          providerId: 'prov-write',
          providerKind: 'server',
          source: 'defaults',
          backup: null,
        };
  const calls = createBuildCalls({
    isTrustedSender: () => true,
    stateOf: () => 'connected',
    environmentOf: () => localEnvironment(),
    rootOf: () => root,
    roundLimitOf: () => undefined,
    resolve,
    approvalOf: (env, folder, feature) => approvalOf(env, folder, feature),
    interruptedOf: async () => false,
    ticketSourceOf: () => ({ read: async () => ({ ok: false, reason: 'none' }) }) as never,
    sessions: {
      findByFeature: () => null,
      event: async () => ({ ok: true as const }),
      receipt: async () => ({ ok: true as const }),
    } as unknown as Pick<SessionStore, 'findByFeature' | 'event' | 'receipt'>,
    activity: {
      record: () => undefined,
      read: async () => ({ records: [], skipped: 0 }),
      clear: async () => undefined,
    },
    usage: store,
    log: log as unknown as RuleLogger,
    changed: () => undefined,
    now: () => new Date(clock.now),
    wait: async () => undefined,
    createRunner: async (runnerOptions) =>
      createInProcessJobRunner({
        env: runnerOptions.env,
        root: runnerOptions.root,
        provider: runnerOptions.provider,
        model: runnerOptions.model,
        contextNow: () => ({ ...DEFAULT_POLICY_CONTEXT, feature: FEATURE, spec: 'approved' }),
        toolRunner: async () => ({ ok: true as const, output: 'ok' }),
        activity: runnerOptions.activity,
      }),
  });
  const h: BuildHarness = { calls, writer, reviewer, log, clock };
  return h;
}

async function finished(h: BuildHarness, count = 1): Promise<void> {
  await vi.waitFor(
    () => {
      const lines = h.log.info.mock.calls.filter(
        ([line]) => typeof line === 'string' && /^build: (done|failed)/.test(line),
      );
      expect(lines.length).toBeGreaterThanOrEqual(count);
    },
    { timeout: 20_000, interval: 25 },
  );
}

const START = { project: PROJECT, feature: FEATURE };
const usage = (inputTokens: number, outputTokens: number) => ({ inputTokens, outputTokens });

describe('a whole build with a change round records every request (AC5)', () => {
  it('makes one request record per request the providers received, one step record per run, and one build record', async () => {
    await lockSpec();
    const h = buildHarness({
      writer: [
        { text: IMPL_OK, usage: usage(1000, 200) },
        { text: CHANGE_ANALYSIS, usage: usage(2000, 300) },
      ],
      reviewer: [
        { text: reviewPass(1), usage: usage(3000, 100) },
        { text: reviewPass('U1'), usage: usage(4000, 150) },
      ],
      stepMs: 10_000,
    });
    expect(await h.calls.start(TRUSTED, START)).toEqual({ ok: true });
    await finished(h);
    expect(await h.calls.changes(TRUSTED, { ...START, items: ['rename the helper'] })).toEqual({
      ok: true,
    });
    await finished(h, 2);

    const { records } = await store.read();
    const made = requestsOf(records);
    expect(made).toHaveLength(h.writer.requests.length + h.reviewer.requests.length);
    expect(made.filter((r) => r.job === 'writer')).toHaveLength(h.writer.requests.length);
    expect(made.filter((r) => r.job === 'reviewer')).toHaveLength(h.reviewer.requests.length);
    for (const record of made) {
      expect(record.project).toBe(PROJECT);
      expect(record.feature).toBe(FEATURE);
      expect(record.session).toBeNull();
    }
    expect(
      made.filter((r) => r.job === 'writer').map((r) => [r.model, r.providerKind, r.cost]),
    ).toEqual([
      ['local-llama', 'server', null],
      ['local-llama', 'server', null],
    ]);
    expect(made.filter((r) => r.job === 'reviewer').map((r) => [r.model, r.providerKind])).toEqual([
      ['claude-sonnet-4-5', 'hosted'],
      ['claude-sonnet-4-5', 'hosted'],
    ]);
    // claude-sonnet-4-5: $3 input, $15 output per million tokens.
    expect(made.filter((r) => r.job === 'reviewer').map((r) => r.cost)).toEqual([
      3000 * 3 * 1000 + 100 * 15 * 1000,
      4000 * 3 * 1000 + 150 * 15 * 1000,
    ]);

    // One build id for the whole build, change round included.
    const builds = records.filter((r) => r.kind === 'build');
    expect(builds).toHaveLength(1);
    const buildId = builds[0]?.kind === 'build' ? builds[0].build : '';
    expect(buildId).not.toBe('');
    expect([...made, ...stepsOf(records)].every((r) => r.build === buildId)).toBe(true);

    // A step record for each of the four runs, each 10 s long (one request each).
    expect(stepsOf(records).map((s) => [s.job, s.ms])).toEqual([
      ['writer', 10_000],
      ['reviewer', 10_000],
      ['writer', 10_000],
      ['reviewer', 10_000],
    ]);
    const total = buildTotal(records, PROJECT, FEATURE);
    expect(total).toMatchObject({ workMs: 40_000 });
    expect(total?.tokens).toBe(
      tokensOf({
        inputTokens: 1000 + 2000 + 3000 + 4000,
        outputTokens: 750,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      }),
    );
    expect(total?.unpricedTokens).toBe(1200 + 2300);
    expect(groupTotals(records, 'job').map((g) => g.key)).toEqual(['reviewer', 'writer']);
  }, 60_000);

  it("gives a second Start build a new id and keeps the first build's records", async () => {
    await lockSpec();
    const h = buildHarness({
      writer: [{ text: IMPL_OK, usage: usage(10, 1) }],
      reviewer: [{ text: reviewPass(1), usage: usage(10, 1) }],
    });
    await h.calls.start(TRUSTED, START);
    await finished(h);
    const first = (await store.read()).records;
    const second = buildHarness({
      writer: [{ text: IMPL_OK, usage: usage(10, 1) }],
      reviewer: [{ text: reviewPass(1), usage: usage(10, 1) }],
    });
    await second.calls.start(TRUSTED, START);
    await finished(second);
    const all = (await store.read()).records;
    const ids = all.flatMap((r) => (r.kind === 'build' ? [r.build] : []));
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(all.slice(0, first.length)).toEqual(first);
    // The build total is the second build's alone.
    expect(buildTotal(all, PROJECT, FEATURE)?.tokens).toBe(22);
    expect(totalOf(all.filter((r) => r.feature === FEATURE)).tokens).toBe(44);
  }, 60_000);
});

describe('the time of a build is the time of its steps (AC8)', () => {
  it('leaves out a pause, and still reads after a restart', async () => {
    await lockSpec();
    let paused = false;
    const h = buildHarness({
      writer: [{ text: IMPL_OK, usage: usage(10, 1) }],
      reviewer: [{ text: reviewPass(1), usage: usage(10, 1) }],
      stepMs: 40_000,
      onRequest: (job, _index, harness) => {
        // Pause during the writer's step: it takes effect after the step.
        if (job === 'writer' && !paused) {
          paused = true;
          void harness.calls.pause(TRUSTED, START);
        }
      },
    });
    await h.calls.start(TRUSTED, START);
    await vi.waitFor(() => expect(h.calls.state(TRUSTED, START).pausedBy).toBe('you'), {
      timeout: 20_000,
      interval: 25,
    });
    // An hour passes while the build is paused: it is in no step.
    h.clock.now += 3_600_000;
    expect(await h.calls.resume(TRUSTED, { ...START, choice: 'continue' })).toEqual({ ok: true });
    await finished(h);

    const { records } = await store.read();
    expect(stepsOf(records).map((s) => s.ms)).toEqual([40_000, 40_000]);
    expect(buildTotal(records, PROJECT, FEATURE)?.workMs).toBe(80_000);

    // After a restart (a new store over the same folder) the build still shows its time and cost.
    const restarted = createUsageStore({
      rootDir: appData,
      logger: { info: () => undefined, error: () => undefined },
      now: () => CLOCK_START,
    });
    const again = buildTotal((await restarted.read()).records, PROJECT, FEATURE);
    expect(again?.workMs).toBe(80_000);
    expect(again?.tokens).toBe(22);
  }, 60_000);
});

// ---------------------------------------------------------------------------------------------
// What is never stored
// ---------------------------------------------------------------------------------------------

describe('the usage files hold none of the words around a request (AC10)', () => {
  const PROMPT_WORD = 'PROMPTMARKERzx41';
  const REPLY_WORD = 'REPLYMARKERzx42';
  const KEY_WORD = 'KEYMARKERzx43';
  const ADDRESS_WORD = 'addressmarkerzx44';
  const HEADER_WORD = 'HEADERMARKERzx45';

  async function everyUsageFile(): Promise<string> {
    const dir = join(appData, 'usage');
    const names = await readdir(dir);
    expect(names.length).toBeGreaterThan(0);
    return (await Promise.all(names.map((name) => readFile(join(dir, name), 'utf8')))).join('\n');
  }

  it('a chat over the real adapter', async () => {
    const seen: { url: string; auth: string | null; header: string | null }[] = [];
    const fetchImpl = async (input: string | URL, init?: RequestInit): Promise<Response> => {
      const headers = new Headers(init?.headers);
      seen.push({
        url: String(input),
        auth: headers.get('authorization'),
        header: headers.get('x-marker'),
      });
      const chunks = [
        {
          id: 'c',
          choices: [
            { index: 0, delta: { content: `Answer ${REPLY_WORD}` }, finish_reason: 'stop' },
          ],
        },
        {
          id: 'c',
          choices: [],
          usage: { prompt_tokens: 40, completion_tokens: 8, total_tokens: 48 },
        },
      ];
      const body = [...chunks.map((c) => `data: ${JSON.stringify(c)}`), 'data: [DONE]', ''].join(
        '\n\n',
      );
      return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    };
    const adapter = createOpenAIProvider({
      baseURL: `http://${ADDRESS_WORD}.test`,
      key: KEY_WORD,
      headers: { 'X-Marker': HEADER_WORD },
      maxRetries: 0,
      fetch: fetchImpl as typeof globalThis.fetch,
    });
    const h = await chatHarness(hosted('gpt-4o', 'server'), adapter);
    const session = await newChat(h.sessions, `Please plan ${PROMPT_WORD}`);
    await h.runs.start(PROJECT, session);
    await idle(h.runs, session);
    await store.flush();

    // The request really carried the markers; the records do not.
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toContain(ADDRESS_WORD);
    expect(seen[0]?.auth).toContain(KEY_WORD);
    expect(seen[0]?.header).toBe(HEADER_WORD);
    const text = await everyUsageFile();
    expect(text).toContain('"inputTokens":40');
    for (const word of [PROMPT_WORD, REPLY_WORD, KEY_WORD, ADDRESS_WORD, HEADER_WORD]) {
      expect(text).not.toContain(word);
    }
  });

  it('a build', async () => {
    await lockSpec();
    const h = buildHarness({
      writer: [
        { text: IMPL_OK, usage: usage(10, 1) },
        {
          text: CHANGE_ANALYSIS.replace('renamed the helper', `renamed ${REPLY_WORD}`),
          usage: usage(10, 1),
        },
      ],
      reviewer: [
        { text: reviewPass(1, `Fine ${REPLY_WORD}`), usage: usage(10, 1) },
        { text: reviewPass('U1', `Fine ${REPLY_WORD}`), usage: usage(10, 1) },
      ],
    });
    await h.calls.start(TRUSTED, START);
    await finished(h);
    await h.calls.changes(TRUSTED, { ...START, items: [`rename the helper ${PROMPT_WORD}`] });
    await finished(h, 2);
    await store.flush();
    // The prompt of the change round did reach the writer, and the files do not hold it.
    expect(JSON.stringify(h.writer.requests)).toContain(PROMPT_WORD);
    const text = await everyUsageFile();
    for (const word of [PROMPT_WORD, REPLY_WORD]) {
      expect(text).not.toContain(word);
    }
  }, 60_000);
});
