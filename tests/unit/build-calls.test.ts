import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import type { Environment } from '../../src/main/env/types';
import { createBuildCalls, type BuildCallsDeps } from '../../src/main/workflow/build-calls';
import type { JobRunner } from '../../src/main/workflow/job-runner';
import { approvalOf, hashSpec, writeSpecState } from '../../src/main/workflow/spec-lock';
import type { RuleLogger } from '../../src/main/policy/rule-event';
import type { HumanActionSender } from '../../src/main/human/channel';
import type { Provider } from '../../src/agent/provider/types';
import { BUILD_REASONS } from '../../src/shared/build-run';
import type { SessionStore } from '../../src/main/sessions/store';
import type { ActivityRecord } from '../../src/shared/build-activity';
import type { RouteResult } from '../../src/main/models/routing';
import { CHAT_RUN_REASONS } from '../../src/shared/chat-run';

// The Workspace build's calls (p6-build-start, D59): the sender and the exact request, each refusal in its order, the
// start in the background with its receipt and its event lines, the pause and the paused choices, and the build state.
// The jobs run through a stub runner, so no model is reached; the controller and the ledger are real files in a temp
// folder.

const FEATURE = 'p6-demo';
const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const SESSION = '5a6b7c8d-1234-4abc-8def-0123456789ab';
const SPEC =
  '---\nstatus: draft\nticket: T-1\n---\n\n# Spec\n\n## Goals\n\n- **G1:** x\n\n## Acceptance criteria\n\n- **AC1:** y\n';
const TRUSTED: HumanActionSender = { senderId: 1, frameUrl: 'app://main' };

/** A resolver that gives each job the model its name maps to, or the no-model refusal for a null model (G5). */
function resolverOf(
  models: {
    writer?: { provider: Provider; model: string };
    reviewer?: { provider: Provider; model: string };
  } | null,
): BuildCallsDeps['resolve'] {
  return async (_project, job): Promise<RouteResult> => {
    const chosen = models === null ? undefined : models[job === 'reviewer' ? 'reviewer' : 'writer'];
    if (chosen === undefined) return { ok: false, reason: CHAT_RUN_REASONS.noModel };
    return {
      ok: true,
      provider: chosen.provider,
      model: chosen.model,
      providerId: null,
      source: 'dev',
    };
  };
}

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-build-calls-'));
});

afterEach(async () => {
  // Every test that starts a build waits for its outcome first (outcomesLogged); the retries cover a slow file system.
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

async function lockFeature(): Promise<void> {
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

const folderPath = (file: string) => join(root, 'docs', 'specs', FEATURE, file);

/** A runner that waits for `gate` and then fails the job, so the build ends failed. */
function failingRunner(gate: Promise<void> = Promise.resolve()): JobRunner {
  return async () => {
    await gate;
    return { ok: false, reason: 'stub job failure', kind: 'stub', streamed: '', usage: null };
  };
}

interface Harness {
  calls: ReturnType<typeof createBuildCalls>;
  events: string[];
  receipts: string[];
  changed: ReturnType<typeof vi.fn>;
  activity: ReturnType<typeof fakeActivity>;
  log: {
    info: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
  };
}

/** A fake activity store: the records it reads, and the writes it is given. */
function fakeActivity(records: ActivityRecord[] = []) {
  return {
    record: vi.fn<(project: string, feature: string, record: ActivityRecord) => void>(),
    read: vi.fn(async () => ({ records, skipped: 0 })),
    clear: vi.fn(async () => undefined),
  };
}

/** The calls with fake project and session dependencies and the given runner. */
function harnessWith(
  overrides: Partial<BuildCallsDeps> = {},
  runner: JobRunner = failingRunner(),
): Harness {
  const events: string[] = [];
  const receipts: string[] = [];
  const log = { info: vi.fn(), error: vi.fn(), warn: vi.fn() };
  const changed = vi.fn();
  const activity = fakeActivity();
  const sessions = {
    findByFeature: vi.fn(() => ({ id: SESSION }) as never),
    event: vi.fn(async (_project: string, _session: string, line: { event: string }) => {
      events.push(line.event);
      return { ok: true as const };
    }),
    receipt: vi.fn(async (_project: string, _session: string, line: { receipt: string }) => {
      receipts.push(line.receipt);
      return { ok: true as const };
    }),
  };
  const calls = createBuildCalls({
    isTrustedSender: () => true,
    stateOf: () => 'connected',
    environmentOf: () => localEnvironment(),
    rootOf: () => root,
    roundLimitOf: () => undefined,
    resolve: resolverOf({
      writer: { provider: {} as Provider, model: 'dev-model' },
      reviewer: { provider: {} as Provider, model: 'dev-model' },
    }),
    approvalOf: (env, folder, feature) => approvalOf(env, folder, feature),
    interruptedOf: async () => false,
    ticketSourceOf: () => ({ read: async () => ({ ok: false, reason: 'none' }) }) as never,
    sessions: sessions as unknown as Pick<SessionStore, 'findByFeature' | 'event' | 'receipt'>,
    activity,
    log: log as unknown as RuleLogger,
    changed,
    now: () => new Date('2026-12-06T10:00:00.000Z'),
    createRunner: async () => runner,
    ...overrides,
  });
  return { calls, events, receipts, changed, log, activity };
}

const START = { project: PROJECT, feature: FEATURE };

/** The outcome lines `build: <kind>` the calls log once a background build returns (not started, pause or changes). */
const OUTCOME_LOG = /^build: (?!started$|pause requested$|changes requested$)/;

/**
 * Waits until `count` background builds have returned their outcome. The controller writes its files before it returns,
 * so after this nothing more is written into the temp folder. A fixed number of timer turns is not enough on a loaded
 * CI runner, where the folder was removed under a build still writing (ENOTEMPTY).
 */
async function outcomesLogged(info: ReturnType<typeof vi.fn>, count = 1): Promise<void> {
  await vi.waitFor(
    () => {
      const lines = info.mock.calls.filter(
        ([line]) => typeof line === 'string' && OUTCOME_LOG.test(line),
      );
      expect(lines.length).toBeGreaterThanOrEqual(count);
    },
    { timeout: 20_000, interval: 25 },
  );
}

/** Lets the background build finish: the outcome is awaited by a few microtask turns. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

describe('the build start call (D59)', () => {
  it('refuses a sender that is not the app window, and a request with an extra key', async () => {
    await lockFeature();
    const untrusted = harnessWith({ isTrustedSender: () => false });
    expect(await untrusted.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: BUILD_REASONS.request,
    });
    const harness = harnessWith();
    expect(await harness.calls.start(TRUSTED, { ...START, extra: 1 })).toEqual({
      ok: false,
      reason: BUILD_REASONS.request,
    });
    expect(harness.calls.controllerOf(PROJECT, FEATURE)).toBeUndefined();
  });

  it('refuses in order: unknown project, unreachable, no model, a live build, then a spec not approved', async () => {
    const unknown = harnessWith({ stateOf: () => null });
    expect(await unknown.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: BUILD_REASONS.noProject,
    });
    const unreachable = harnessWith({ stateOf: () => 'unreachable' });
    expect(await unreachable.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: BUILD_REASONS.unreachable,
    });
    const noModel = harnessWith({ resolve: resolverOf(null) });
    expect(await noModel.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: BUILD_REASONS.noModel,
    });
    const notApproved = harnessWith();
    expect(await notApproved.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: 'the spec is not approved',
    });
  });

  it('refuses a second start while a build is live for the feature', async () => {
    await lockFeature();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const harness = harnessWith({}, failingRunner(gate));
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    expect(await harness.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: BUILD_REASONS.running,
    });
    release();
    // Wait until the background build has finished writing, so the temp folder is not removed under it (a load race).
    await outcomesLogged(harness.log.info);
    await vi.waitFor(() => expect(harness.events).toEqual(['build-failed']), { timeout: 10_000 });
  }, 30_000);

  it('starts in the background, saves the started-build receipt, and returns at once', async () => {
    await lockFeature();
    const harness = harnessWith();
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    expect(harness.receipts).toEqual(['started-build']);
    expect(harness.changed).toHaveBeenCalledWith(PROJECT, FEATURE);
    expect(harness.calls.controllerOf(PROJECT, FEATURE)).toBeDefined();
    await outcomesLogged(harness.log.info);
    // The stub job fails, so the build ends failed. A failed build passes through build-done (END_BUILD), but it saves
    // only the build-failed line, never build-finished, and the outcome is logged once (D60, row 5 fix).
    await vi.waitFor(() => expect(harness.events).toEqual(['build-failed']), {
      timeout: 10_000,
    });
    await settle();
    expect(harness.events).toEqual(['build-failed']);
    expect(harness.log.info).toHaveBeenCalledWith('build: failed');
    expect(existsSync(folderPath('SUMMARY.md'))).toBe(true);
  }, 30_000);

  it('saves the build-interrupted line before the receipt when the ledger was interrupted', async () => {
    await lockFeature();
    const harness = harnessWith({ interruptedOf: async () => true });
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    expect(harness.events[0]).toBe('build-interrupted');
    expect(harness.receipts).toEqual(['started-build']);
    await outcomesLogged(harness.log.info);
  }, 30_000);

  it('gives no receipt or line when the feature has no linked session', async () => {
    await lockFeature();
    const sessions = { findByFeature: () => null, event: vi.fn(), receipt: vi.fn() };
    const info = vi.fn();
    const unlinked = createBuildCalls({
      isTrustedSender: () => true,
      stateOf: () => 'connected',
      environmentOf: () => localEnvironment(),
      rootOf: () => root,
      roundLimitOf: () => undefined,
      resolve: resolverOf({
        writer: { provider: {} as Provider, model: 'dev-model' },
        reviewer: { provider: {} as Provider, model: 'dev-model' },
      }),
      approvalOf: async () => 'approved',
      interruptedOf: async () => true,
      ticketSourceOf: () => ({ read: async () => ({ ok: false, reason: 'none' }) }) as never,
      sessions: sessions as unknown as Pick<SessionStore, 'findByFeature' | 'event' | 'receipt'>,
      activity: fakeActivity(),
      log: { info, error: vi.fn(), warn: vi.fn() } as unknown as RuleLogger,
      changed: vi.fn(),
      now: () => new Date(),
      createRunner: async () => failingRunner(),
    });
    expect(await unlinked.start(TRUSTED, START)).toEqual({ ok: true });
    await outcomesLogged(info);
    await settle();
    expect(sessions.event).not.toHaveBeenCalled();
    expect(sessions.receipt).not.toHaveBeenCalled();
  }, 30_000);
});

describe('the ask-for-changes call (D60)', () => {
  const CHANGE = { ...START, items: ['Fix the label', '  Add a test  '] };
  const OTHER: HumanActionSender = { senderId: 9, frameUrl: 'https://example.invalid/' };

  it('refuses a sender that is not the app window, and a request with a wrong shape', async () => {
    const untrusted = harnessWith({ isTrustedSender: () => false });
    expect(await untrusted.calls.changes(OTHER, CHANGE)).toEqual({
      ok: false,
      reason: BUILD_REASONS.request,
    });
    const harness = harnessWith();
    for (const items of [[], ['   '], ['x'.repeat(501)], Array(21).fill('x'), 'one']) {
      expect(await harness.calls.changes(TRUSTED, { ...START, items })).toEqual({
        ok: false,
        reason: BUILD_REASONS.request,
      });
    }
  });

  it('refuses with noLive when no build of the feature came from this session', async () => {
    const harness = harnessWith();
    expect(await harness.calls.changes(TRUSTED, CHANGE)).toEqual({
      ok: false,
      reason: BUILD_REASONS.noLive,
    });
  });

  it('refuses with notDone while the build runs, and runs the change round once it is done', async () => {
    await lockFeature();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const harness = harnessWith({}, failingRunner(gate));
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    expect(await harness.calls.changes(TRUSTED, CHANGE)).toEqual({
      ok: false,
      reason: BUILD_REASONS.notDone,
    });
    release();
    // Wait for the first build's outcome and its line, not a fixed number of timer turns (a load race on CI).
    await outcomesLogged(harness.log.info);
    await vi.waitFor(() => expect(harness.events).toEqual(['build-failed']), { timeout: 10_000 });
    // The failed build still ends at build-done, so the change round is accepted and runs in the background. The round
    // fails too, so each failure saves one build-failed line and no build-finished line (row 5 fix).
    expect(await harness.calls.changes(TRUSTED, CHANGE)).toEqual({ ok: true });
    await outcomesLogged(harness.log.info, 2);
    await vi.waitFor(
      () => expect(harness.events.filter((event) => event === 'build-failed')).toHaveLength(2),
      { timeout: 10_000 },
    );
    expect(harness.events.filter((event) => event === 'build-finished')).toHaveLength(0);
    expect(harness.log.info).toHaveBeenCalledWith('build: changes requested');
    expect(harness.receipts).toEqual(['started-build']);
  }, 45_000);
});

describe('the pause and the paused choices (D59)', () => {
  it('refuses a pause and a choice when no build is running for the feature', async () => {
    const harness = harnessWith();
    expect(await harness.calls.pause(TRUSTED, START)).toEqual({
      ok: false,
      reason: BUILD_REASONS.notRunning,
    });
    expect(await harness.calls.resume(TRUSTED, { ...START, choice: 'continue' })).toEqual({
      ok: false,
      reason: BUILD_REASONS.notRunning,
    });
  });

  it('pauses a live build once, refuses a second request, and refuses a choice that is not paused', async () => {
    await lockFeature();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const harness = harnessWith({}, failingRunner(gate));
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    expect(await harness.calls.pause(TRUSTED, START)).toEqual({ ok: true });
    expect(await harness.calls.pause(TRUSTED, START)).toEqual({
      ok: false,
      reason: 'A pause is already requested',
    });
    expect(harness.calls.state(TRUSTED, START)).toMatchObject({
      live: true,
      pauseRequested: true,
    });
    expect(await harness.calls.resume(TRUSTED, { ...START, choice: 'stop' })).toEqual({
      ok: false,
      reason: BUILD_REASONS.notPaused,
    });
    release();
    await outcomesLogged(harness.log.info);
  }, 30_000);

  it('refuses a choice that is not one of the three', async () => {
    const harness = harnessWith();
    expect(await harness.calls.resume(TRUSTED, { ...START, choice: 'later' })).toEqual({
      ok: false,
      reason: BUILD_REASONS.request,
    });
  });
});

describe('the build state call (D59)', () => {
  it('gives the fixed state of a feature with no controller', () => {
    const harness = harnessWith();
    expect(harness.calls.state(TRUSTED, START)).toEqual({
      live: false,
      hasController: false,
      pausedBy: null,
      revisionsLeft: 2,
      pauseRequested: false,
      revisionBase: null,
    });
  });

  it('gives no approved copy (D63) to a feature with no controller, even for a wrong-shape request', () => {
    const harness = harnessWith();
    expect(harness.calls.state(TRUSTED, START).revisionBase).toBeNull();
    expect(
      harness.calls.state(TRUSTED, { project: PROJECT, feature: FEATURE, x: 1 }).revisionBase,
    ).toBeNull();
  });

  it('gives the same state to an untrusted sender, and to a request with a wrong shape', () => {
    const harness = harnessWith({ isTrustedSender: () => false });
    expect(harness.calls.state(TRUSTED, START).live).toBe(false);
    expect(harnessWith().calls.state(TRUSTED, { project: PROJECT }).live).toBe(false);
  });

  it('does nothing on an approval for a feature that is not waiting for a revision', () => {
    const harness = harnessWith();
    expect(() => harness.calls.resumeAfterApproval(PROJECT, FEATURE)).not.toThrow();
  });
});

const TASKS_V1 = '# Tasks\n\n- [x] **T1 — first**\n';
const NEEDS_REPORT = `## Implementation report
- Tasks completed: none   - Tasks not completed: T2 (spec gap)
- Changes file: docs/specs/${FEATURE}/changes.md; rows: 0 (created 0, edited 0, deleted 0, moved 0)
- Checks run: none
- Deviations or concerns: NEEDS-SPEC-CHANGE in T2: "the gate allows two files" is unclear.
`;

/** A runner whose writer always reports the spec gap, so the build pauses on a spec problem at its first step. */
function gapRunner(): JobRunner {
  return (async () => ({
    ok: true,
    text: NEEDS_REPORT,
    streamed: '',
    messages: [],
    usage: null,
    stopped: 'answered',
  })) as unknown as JobRunner;
}

describe('the approved copy on the state call (D63)', () => {
  it('gives the copy only while a revision waits, and clears it when the approval runs', async () => {
    await lockFeature();
    await writeFile(folderPath('tasks.md'), TASKS_V1);
    const harness = harnessWith({}, gapRunner());
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    // A live controller that is paused, not waiting for a revision: no copy.
    await vi.waitFor(
      () => expect(harness.calls.state(TRUSTED, START).pausedBy).toBe('spec problem'),
      { timeout: 10_000 },
    );
    expect(harness.calls.state(TRUSTED, START).revisionBase).toBeNull();

    // The node reads paused a moment before the controller finishes its ledger write; the choice waits for that write.
    expect(await harness.calls.resume(TRUSTED, { ...START, choice: 'revise' })).toEqual({
      ok: true,
    });
    expect(harness.calls.state(TRUSTED, START)).toMatchObject({
      revisionBase: { spec: SPEC, tasks: TASKS_V1 },
    });

    // The approval runs the revision: the copy is cleared, and the writer pauses again on the same gap.
    harness.calls.resumeAfterApproval(PROJECT, FEATURE);
    await vi.waitFor(
      () => expect(harness.calls.state(TRUSTED, START).pausedBy).toBe('spec problem'),
      { timeout: 10_000 },
    );
    expect(harness.calls.state(TRUSTED, START).revisionBase).toBeNull();
  }, 30_000);
});

describe('the build activity call and the start clear (p7-activity-log, D62)', () => {
  it('refuses an untrusted sender and a request with an extra key with no records', async () => {
    const untrusted = harnessWith({ isTrustedSender: () => false });
    expect(await untrusted.calls.activity(TRUSTED, START)).toEqual([]);
    const harness = harnessWith();
    expect(await harness.calls.activity(TRUSTED, { ...START, extra: true })).toEqual([]);
    expect(harness.activity.read).not.toHaveBeenCalled();
  });

  it('gives an unknown project an empty list, and reads nothing', async () => {
    const harness = harnessWith({ stateOf: () => null });
    expect(await harness.calls.activity(TRUSTED, START)).toEqual([]);
    expect(harness.activity.read).not.toHaveBeenCalled();
  });

  it('gives the records of the feature, oldest first, from the store', async () => {
    const records: ActivityRecord[] = [
      {
        kind: 'app',
        at: '2026-12-06T10:00:00.000Z',
        job: null,
        event: { kind: 'build-started' },
      },
    ];
    const harness = harnessWith();
    harness.activity.read.mockResolvedValueOnce({ records, skipped: 0 });
    expect(await harness.calls.activity(TRUSTED, START)).toEqual(records);
    expect(harness.activity.read).toHaveBeenCalledWith(PROJECT, FEATURE);
  });

  it('gives an empty list when the read fails, and logs it', async () => {
    const harness = harnessWith();
    harness.activity.read.mockRejectedValueOnce(new Error('disk'));
    expect(await harness.calls.activity(TRUSTED, START)).toEqual([]);
    expect(harness.log.error).toHaveBeenCalledWith('build: the activity log could not be read');
  });

  it('clears the log at Start build, and gives the runner and the controller the feature recorder', async () => {
    await lockFeature();
    let runnerOptions: { activity?: unknown } | undefined;
    const harness = harnessWith({
      createRunner: async (options) => {
        runnerOptions = options;
        return failingRunner();
      },
    });
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    await outcomesLogged(harness.log.info);
    expect(harness.activity.clear).toHaveBeenCalledWith(PROJECT, FEATURE);
    expect(runnerOptions?.activity).toBeDefined();
    // The controller's app events reach the store: the build starts, and it fails with the stub runner.
    const appEvents = harness.activity.record.mock.calls
      .map(([, , record]) => record)
      .filter((record) => record.kind === 'app')
      .map((record) => (record.kind === 'app' ? record.event.kind : ''));
    expect(appEvents[0]).toBe('build-started');
    expect(appEvents.at(-1)).toBe('build-failed');
  });
});

describe('the build uses routing (G5, AC5)', () => {
  /** A resolver that refuses one job with the reason and gives the other the dev model. */
  function refusing(job: 'writer' | 'reviewer', reason: string): BuildCallsDeps['resolve'] {
    return async (_project, asked): Promise<RouteResult> =>
      asked === job
        ? { ok: false, reason }
        : {
            ok: true,
            provider: {} as Provider,
            model: 'dev-model',
            providerId: null,
            source: 'dev',
          };
  }

  it('either refusal refuses the start with its reason, and nothing starts', async () => {
    await lockFeature();
    const createRunner = vi.fn(async () => failingRunner());
    const writerOff = harnessWith({
      createRunner,
      resolve: refusing('writer', 'the writer refusal'),
    });
    expect(await writerOff.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: 'the writer refusal',
    });
    const reviewerOff = harnessWith({
      createRunner,
      resolve: refusing('reviewer', 'the reviewer refusal'),
    });
    expect(await reviewerOff.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: 'the reviewer refusal',
    });
    expect(createRunner).not.toHaveBeenCalled();
    expect(writerOff.changed).not.toHaveBeenCalled();
    expect(reviewerOff.changed).not.toHaveBeenCalled();
  });

  it('the writer and the reviewer run on their own models, and the ledger names both', async () => {
    await lockFeature();
    // The runner gets the job's switch wrapper (failover.ts), which sends each request to its own model's adapter.
    const reached: string[] = [];
    const adapterOf = (name: string): Provider =>
      ({
        listModels: async () => [],
        stream: (request: { model: string }) => {
          reached.push(`${name}:${request.model}`);
          return (async function* () {
            yield { type: 'done', stopReason: 'end' } as const;
          })();
        },
      }) as unknown as Provider;
    const seen: Array<{ provider: Provider; model: string }> = [];
    const harness = harnessWith({
      resolve: resolverOf({
        writer: { provider: adapterOf('writer'), model: 'write-m' },
        reviewer: { provider: adapterOf('reviewer'), model: 'review-m' },
      }),
      createRunner: async (options) => {
        seen.push({ provider: options.provider, model: options.model });
        return failingRunner();
      },
    });
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    await outcomesLogged(harness.log.info);
    expect(seen.map((one) => one.model)).toEqual(['write-m', 'review-m']);
    for (const one of seen) {
      for await (const _event of one.provider.stream({
        model: 'ignored',
        messages: [],
        tools: [],
      })) {
        void _event;
      }
    }
    expect(reached).toEqual(['writer:write-m', 'reviewer:review-m']);
    const folder = join(root, 'docs', 'specs', FEATURE);
    const names = await readdir(folder);
    const texts = await Promise.all(names.map((name) => readFile(join(folder, name), 'utf8')));
    expect(texts.join('\n')).toContain('Models: writer write-m, reviewer review-m');
  });
});

// -- a choice made while the build is still saving (p9-fix-pause-race) --------------------------------------------
//
// The controller moves to its new node (paused, spec-changed, build-done) before it has written its files, and refuses
// every call until the write ends. These tests hold the write of build-ledger.md open through the environment, so the
// gap is hit every time: no timing and no retries.

const IMPL_OK = `## Implementation report
- Tasks completed: T1   - Tasks not completed: none
- Changes file: docs/specs/${FEATURE}/changes.md; rows: 1 (created 1, edited 0, deleted 0, moved 0)
- Checks run: pnpm test -> pass
- Deviations or concerns: none
`;
const REVIEW_PASS = (n: number | string): string => `## Review round ${n}
Verdict: PASS
Summary: The work matches the spec.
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

function deferred<T = void>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** A write held open: the environment to give the build, a promise that the write was reached, and how it ends. */
interface Hold {
  env: Environment;
  reached: Promise<void>;
  release: () => void;
  fail: () => void;
}

/** The temporary file writeAtomic writes first: `.build-ledger.md.<random>.tmp`, beside the ledger. */
const LEDGER_TEMP = /[\\/]\.build-ledger\.md\.[0-9a-f]+\.tmp$/;

/**
 * An environment that holds the first write of build-ledger.md whose text matches every pattern. writeAtomic
 * (spec-lock.ts) writes a temporary file and renames it, so the temporary file's write is the one held: until it ends,
 * the controller's own write has not ended.
 */
function holdLedgerWrite(...patterns: RegExp[]): Hold {
  return holdFileWrite(LEDGER_TEMP, patterns);
}

/** The temporary file writeAtomic writes first for SUMMARY.md: `.SUMMARY.md.<random>.tmp`. */
const SUMMARY_TEMP = /[\\/]\.SUMMARY\.md\.[0-9a-f]+\.tmp$/;

/** The same hold for the first write of SUMMARY.md whose text matches every pattern (p9-fix-approve-start-race). */
function holdSummaryWrite(...patterns: RegExp[]): Hold {
  return holdFileWrite(SUMMARY_TEMP, patterns);
}

function holdFileWrite(tempFile: RegExp, patterns: RegExp[]): Hold {
  const local = localEnvironment();
  const reached = deferred();
  const verdict = deferred<'release' | 'fail'>();
  let armed = true;
  const files: Environment['files'] = {
    ...local.files,
    writeFile: async (path, data, options) => {
      if (armed && tempFile.test(path)) {
        const text = typeof data === 'string' ? data : data.toString('utf8');
        if (patterns.every((pattern) => pattern.test(text))) {
          armed = false;
          reached.resolve();
          if ((await verdict.promise) === 'fail') {
            throw Object.assign(new Error('the disk failed'), { code: 'EIO' });
          }
        }
      }
      return local.files.writeFile(path, data, options);
    },
  };
  return {
    env: { ...local, files },
    reached: reached.promise,
    release: () => verdict.resolve('release'),
    fail: () => verdict.resolve('fail'),
  };
}

const USER_PAUSE = [/^# Build ledger: p6-demo$/m, /^paused by: you$/m];
const SPEC_PAUSE = [/^# Build ledger: p6-demo$/m, /^paused by: spec problem$/m];
const BUILD_FINISHED = [/^# Build ledger: p6-demo$/m, /^state: done$/m];
const REVISED = [/^# Build ledger: p6-demo$/m, /^resume on approve: yes$/m];

/** A runner that answers each job with the next reply, and fails the job when the replies are used up. */
function scripted(
  replies: string[],
  options: { firstGate?: Promise<void>; onCall?: () => void } = {},
) {
  const jobs: string[] = [];
  const runner = (async (request: { job: string }) => {
    const index = jobs.length;
    jobs.push(request.job);
    options.onCall?.();
    if (index === 0 && options.firstGate !== undefined) await options.firstGate;
    const text = replies[index];
    if (text === undefined) {
      return { ok: false, reason: 'the script ended', kind: 'stub', streamed: '', usage: null };
    }
    return { ok: true, text, streamed: '', messages: [], usage: null, stopped: 'answered' };
  }) as unknown as JobRunner;
  return { runner, jobs };
}

/** Follows a promise without waiting for it, so a test can say whether it has returned. */
function watching<T>(promise: Promise<T>): { settled: boolean; value: T | undefined } {
  const state: { settled: boolean; value: T | undefined } = { settled: false, value: undefined };
  void promise.then((value) => {
    state.settled = true;
    state.value = value;
  });
  return state;
}

const CHOOSE = (choice: string, project: string = PROJECT) => ({
  project,
  feature: FEATURE,
  choice,
});
const CHANGE_ITEMS = { ...START, items: ['rename the helper'] };

/** A text of the feature's documents. */
const docText = (file: string) => readFile(folderPath(file), 'utf8');

/** The harness of one feature whose environment holds one ledger write (nothing is held when no patterns are given). */
async function setUp(
  replies: string[],
  hold: Hold,
  options: { firstGate?: Promise<void>; onCall?: () => void } = {},
) {
  await lockFeature();
  await writeFile(folderPath('tasks.md'), TASKS_V1);
  const script = scripted(replies, options);
  const harness = harnessWith({ environmentOf: () => hold.env }, script.runner);
  return { harness, hold, jobs: script.jobs };
}

/**
 * Starts a build whose first ledger write matching `patterns` is held, and returns when that write is reached. With
 * `pause`, a user pause is asked for during the first step, so the held write is the pause's.
 */
async function startUntilHeld(
  replies: string[],
  patterns: RegExp[],
  options: { pause?: boolean; onCall?: () => void } = {},
) {
  const hold = holdLedgerWrite(...patterns);
  const gate = deferred();
  const made = await setUp(replies, hold, {
    firstGate: options.pause === true ? gate.promise : undefined,
    onCall: options.onCall,
  });
  expect(await made.harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
  if (options.pause === true) {
    await vi.waitFor(() => expect(made.jobs).toHaveLength(1), { timeout: 10_000 });
    expect(await made.harness.calls.pause(TRUSTED, START)).toEqual({ ok: true });
    gate.resolve();
  }
  await hold.reached;
  return made;
}

/** True once the promise has returned, after a few timer turns (a check that it has NOT returned yet). */
async function returnedYet(state: { settled: boolean }): Promise<boolean> {
  await settle();
  return state.settled;
}

describe('a choice made while the build is still saving (p9-fix-pause-race)', () => {
  it('AC1: Continue at a user pause waits for the held write, then the build runs to its end', async () => {
    const { harness, hold, jobs } = await startUntilHeld([IMPL_OK, REVIEW_PASS(1)], USER_PAUSE, {
      pause: true,
    });
    try {
      expect(harness.calls.state(TRUSTED, START)).toMatchObject({ pausedBy: 'you' });
      const choice = watching(harness.calls.resume(TRUSTED, CHOOSE('continue')));
      expect(await returnedYet(choice)).toBe(false);
      expect(jobs).toHaveLength(1);
      hold.release();
      await vi.waitFor(() => expect(choice.settled).toBe(true), { timeout: 10_000 });
      expect(choice.value).toEqual({ ok: true });
      await outcomesLogged(harness.log.info, 2);
      expect(harness.log.info).toHaveBeenCalledWith('build: done');
      expect(jobs).toEqual(['writer', 'reviewer']);
      expect(await docText('SUMMARY.md')).toContain('Outcome: Clean');
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC1: Stop at a user pause waits for the held write, then ends the build as stopped by the user', async () => {
    const { harness, hold, jobs } = await startUntilHeld([IMPL_OK, REVIEW_PASS(1)], USER_PAUSE, {
      pause: true,
    });
    try {
      const choice = watching(harness.calls.resume(TRUSTED, CHOOSE('stop')));
      expect(await returnedYet(choice)).toBe(false);
      hold.release();
      await vi.waitFor(() => expect(choice.settled).toBe(true), { timeout: 10_000 });
      expect(choice.value).toEqual({ ok: true });
      await outcomesLogged(harness.log.info, 2);
      expect(jobs).toEqual(['writer']);
      expect(await docText('SUMMARY.md')).toContain('Outcome: Stopped by the user');
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC2: Revise at a spec-problem pause waits, then gives the approved copy', async () => {
    const { harness, hold } = await startUntilHeld([NEEDS_REPORT], SPEC_PAUSE);
    try {
      const choice = watching(harness.calls.resume(TRUSTED, CHOOSE('revise')));
      expect(await returnedYet(choice)).toBe(false);
      hold.release();
      await vi.waitFor(() => expect(choice.settled).toBe(true), { timeout: 10_000 });
      expect(choice.value).toEqual({ ok: true });
      expect(harness.calls.state(TRUSTED, START)).toMatchObject({
        revisionBase: { spec: SPEC, tasks: TASKS_V1 },
      });
      await outcomesLogged(harness.log.info, 1);
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC2: Continue at a spec-problem pause waits, then the build runs on', async () => {
    const { harness, hold, jobs } = await startUntilHeld(
      [NEEDS_REPORT, IMPL_OK, REVIEW_PASS(1)],
      SPEC_PAUSE,
    );
    try {
      const choice = watching(harness.calls.resume(TRUSTED, CHOOSE('continue')));
      expect(await returnedYet(choice)).toBe(false);
      expect(jobs).toHaveLength(1);
      hold.release();
      await vi.waitFor(() => expect(choice.settled).toBe(true), { timeout: 10_000 });
      expect(choice.value).toEqual({ ok: true });
      await outcomesLogged(harness.log.info, 2);
      expect(jobs).toEqual(['writer', 'writer', 'reviewer']);
      expect(harness.log.info).toHaveBeenCalledWith('build: done');
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC2: Stop at a spec-problem pause waits, then ends the build as stopped by the user', async () => {
    const { harness, hold, jobs } = await startUntilHeld([NEEDS_REPORT], SPEC_PAUSE);
    try {
      const choice = watching(harness.calls.resume(TRUSTED, CHOOSE('stop')));
      expect(await returnedYet(choice)).toBe(false);
      hold.release();
      await vi.waitFor(() => expect(choice.settled).toBe(true), { timeout: 10_000 });
      expect(choice.value).toEqual({ ok: true });
      await outcomesLogged(harness.log.info, 2);
      expect(jobs).toHaveLength(1);
      expect(await docText('SUMMARY.md')).toContain('Outcome: Stopped by the user');
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC3: Ask for changes after a finished build waits, saves build-finished first, then runs the round', async () => {
    const eventsAtCall: string[][] = [];
    const ref: { harness: Harness | null } = { harness: null };
    const made = await startUntilHeld(
      [IMPL_OK, REVIEW_PASS(1), CHANGE_ANALYSIS, REVIEW_PASS('U1')],
      BUILD_FINISHED,
      { onCall: () => eventsAtCall.push([...(ref.harness?.events ?? [])]) },
    );
    const { harness, hold, jobs } = made;
    ref.harness = harness;
    try {
      const choice = watching(harness.calls.changes(TRUSTED, CHANGE_ITEMS));
      expect(await returnedYet(choice)).toBe(false);
      expect(jobs).toHaveLength(2);
      hold.release();
      await vi.waitFor(() => expect(choice.settled).toBe(true), { timeout: 10_000 });
      expect(choice.value).toEqual({ ok: true });
      await outcomesLogged(harness.log.info, 2);
      await vi.waitFor(() => expect(harness.events).toEqual(['build-finished', 'build-finished']), {
        timeout: 10_000,
      });
      expect(jobs).toHaveLength(4);
      // The round's first job started after the first build's line was saved.
      expect(eventsAtCall[2]).toEqual(['build-finished']);
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC4: the restart after an approval waits for the held write of Revise, then restarts the build', async () => {
    const hold = holdLedgerWrite(...REVISED);
    const { harness, jobs } = await setUp([NEEDS_REPORT, NEEDS_REPORT], hold);
    try {
      expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
      // The start's outcome is logged after the pause's write has ended, so the choice below is not in that gap.
      await outcomesLogged(harness.log.info, 1);
      const revise = watching(harness.calls.resume(TRUSTED, CHOOSE('revise')));
      await hold.reached;
      expect(harness.calls.controllerOf(PROJECT, FEATURE)?.awaitingRevision()).toBe(true);
      harness.calls.resumeAfterApproval(PROJECT, FEATURE);
      await settle();
      expect(jobs).toHaveLength(1);
      hold.release();
      await vi.waitFor(() => expect(revise.settled).toBe(true), { timeout: 10_000 });
      expect(revise.value).toEqual({ ok: true });
      await vi.waitFor(() => expect(jobs).toHaveLength(2), { timeout: 10_000 });
      await outcomesLogged(harness.log.info, 2);
      expect(harness.calls.state(TRUSTED, START)).toMatchObject({ pausedBy: 'spec problem' });
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC5: Continue then Stop in one gap: the first runs, the second is refused as not paused', async () => {
    const { harness, hold, jobs } = await startUntilHeld([IMPL_OK, REVIEW_PASS(1)], USER_PAUSE, {
      pause: true,
    });
    try {
      const first = harness.calls.resume(TRUSTED, CHOOSE('continue'));
      const second = harness.calls.resume(TRUSTED, CHOOSE('stop'));
      hold.release();
      expect(await first).toEqual({ ok: true });
      expect(await second).toEqual({ ok: false, reason: BUILD_REASONS.notPaused });
      await outcomesLogged(harness.log.info, 2);
      expect(jobs).toEqual(['writer', 'reviewer']);
      expect(await docText('SUMMARY.md')).toContain('Outcome: Clean');
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC5: Ask for changes twice in one gap: the first runs, the second is refused as not done', async () => {
    const { harness, hold, jobs } = await startUntilHeld(
      [IMPL_OK, REVIEW_PASS(1), CHANGE_ANALYSIS, REVIEW_PASS('U1')],
      BUILD_FINISHED,
    );
    try {
      const first = harness.calls.changes(TRUSTED, CHANGE_ITEMS);
      const second = harness.calls.changes(TRUSTED, CHANGE_ITEMS);
      hold.release();
      expect(await first).toEqual({ ok: true });
      expect(await second).toEqual({ ok: false, reason: BUILD_REASONS.notDone });
      await outcomesLogged(harness.log.info, 2);
      expect(jobs).toHaveLength(4);
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC6: a choice made while a writer step runs is refused at once', async () => {
    const gate = deferred();
    const none = holdLedgerWrite(/^never matches$/m);
    const { harness, jobs } = await setUp([IMPL_OK, REVIEW_PASS(1)], none, {
      firstGate: gate.promise,
    });
    try {
      expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
      await vi.waitFor(() => expect(jobs).toHaveLength(1), { timeout: 10_000 });
      expect(await harness.calls.resume(TRUSTED, CHOOSE('continue'))).toEqual({
        ok: false,
        reason: BUILD_REASONS.notPaused,
      });
      expect(await harness.calls.changes(TRUSTED, CHANGE_ITEMS)).toEqual({
        ok: false,
        reason: BUILD_REASONS.notDone,
      });
    } finally {
      gate.resolve();
    }
    await outcomesLogged(harness.log.info, 1);
  }, 30_000);

  it('AC6: the pause, state and activity calls answer while a write is held', async () => {
    const { harness, hold } = await startUntilHeld([IMPL_OK, REVIEW_PASS(1)], USER_PAUSE, {
      pause: true,
    });
    try {
      expect((await harness.calls.pause(TRUSTED, START)).ok).toBe(false);
      expect(harness.calls.state(TRUSTED, START)).toMatchObject({ pausedBy: 'you' });
      expect(await harness.calls.activity(TRUSTED, START)).toEqual([]);
    } finally {
      hold.release();
    }
    await outcomesLogged(harness.log.info, 1);
  }, 30_000);

  it('AC6: a held write of one feature does not delay a choice of another', async () => {
    // The approval lock is one file per project folder, so the other build is another project id over the same folder.
    // Only the first ledger write that matches is held, which is the first build's.
    const other = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    const { harness, hold } = await startUntilHeld([NEEDS_REPORT, NEEDS_REPORT], SPEC_PAUSE);
    try {
      // The other build pauses on its own spec problem; its write is not held, and its start's outcome is the first one logged.
      expect(await harness.calls.start(TRUSTED, { project: other, feature: FEATURE })).toEqual({
        ok: true,
      });
      await outcomesLogged(harness.log.info, 1);
      expect(await harness.calls.resume(TRUSTED, CHOOSE('stop', other))).toEqual({ ok: true });
      await outcomesLogged(harness.log.info, 2);
    } finally {
      hold.release();
    }
    await outcomesLogged(harness.log.info, 3);
  }, 30_000);

  it('AC7: a held write that fails does not leave a choice waiting for ever', async () => {
    const { harness, hold } = await startUntilHeld([IMPL_OK, REVIEW_PASS(1)], USER_PAUSE, {
      pause: true,
    });
    try {
      const choice = watching(harness.calls.resume(TRUSTED, CHOOSE('continue')));
      expect(await returnedYet(choice)).toBe(false);
      hold.fail();
      await vi.waitFor(() => expect(choice.settled).toBe(true), { timeout: 10_000 });
      expect(typeof choice.value?.ok).toBe('boolean');
      await outcomesLogged(harness.log.info, 2);
    } finally {
      hold.release();
    }
  }, 30_000);
});

// -- Approve result, Mark as done and Start build wait their turn (p9-fix-approve-start-race) -----------------------

/** Runs a first build to its end, with its build-finished line saved and nothing in flight, over the given hold. */
async function startAndFinish(
  replies: string[],
  hold: Hold,
  overrides: Partial<BuildCallsDeps> = {},
) {
  await lockFeature();
  await writeFile(folderPath('tasks.md'), TASKS_V1);
  const script = scripted(replies);
  const harness = harnessWith({ environmentOf: () => hold.env, ...overrides }, script.runner);
  expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
  await outcomesLogged(harness.log.info, 1);
  await vi.waitFor(() => expect(harness.events).toEqual(['build-finished']), { timeout: 10_000 });
  await settle();
  return { harness, jobs: script.jobs };
}

const NEVER = /^never matches$/m;
const FULL_REPLIES = [IMPL_OK, REVIEW_PASS(1), CHANGE_ANALYSIS, REVIEW_PASS('U1')];

describe('a ship step waits its turn (p9-fix-approve-start-race)', () => {
  it('AC1: a ship step waits for the held SUMMARY.md write of a change round, then reads the new report', async () => {
    const hold = holdSummaryWrite(/change rounds: 1/);
    const { harness } = await startAndFinish(FULL_REPLIES, hold);
    try {
      expect(await harness.calls.changes(TRUSTED, CHANGE_ITEMS)).toEqual({ ok: true });
      await hold.reached;
      // The node reads build-done, but the round's report is not written yet.
      expect(harness.calls.controllerOf(PROJECT, FEATURE)?.node()).toBe('build-done');
      const seen: string[] = [];
      const step = watching(
        harness.calls.shipStep(PROJECT, FEATURE, async () => {
          seen.push(await docText('SUMMARY.md'));
          return 'ran';
        }),
      );
      expect(await returnedYet(step)).toBe(false);
      expect(seen).toEqual([]);
      hold.release();
      await vi.waitFor(() => expect(step.settled).toBe(true), { timeout: 10_000 });
      expect(step.value).toBe('ran');
      expect(seen[0]).toContain('change rounds: 1');
      await outcomesLogged(harness.log.info, 2);
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC1: a second ship step (Mark as done) waits for the same held write', async () => {
    const hold = holdSummaryWrite(/change rounds: 1/);
    const { harness } = await startAndFinish(FULL_REPLIES, hold);
    try {
      expect(await harness.calls.changes(TRUSTED, CHANGE_ITEMS)).toEqual({ ok: true });
      await hold.reached;
      const ran = vi.fn(async () => 'done');
      const step = watching(harness.calls.shipStep(PROJECT, FEATURE, ran));
      expect(await returnedYet(step)).toBe(false);
      expect(ran).not.toHaveBeenCalled();
      hold.release();
      await vi.waitFor(() => expect(step.settled).toBe(true), { timeout: 10_000 });
      expect(ran).toHaveBeenCalledTimes(1);
      await outcomesLogged(harness.log.info, 2);
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC5: two ship steps of one feature run one after the other, also after a throw', async () => {
    await lockFeature();
    const harness = harnessWith();
    const gate = deferred();
    const order: string[] = [];
    const first = harness.calls
      .shipStep(PROJECT, FEATURE, async () => {
        order.push('first start');
        await gate.promise;
        order.push('first end');
        throw new Error('the step failed');
      })
      .then(
        () => 'resolved',
        (error: unknown) => (error instanceof Error ? error.message : 'other'),
      );
    const second = harness.calls.shipStep(PROJECT, FEATURE, async () => {
      order.push('second start');
      return 'second result';
    });
    await settle();
    expect(order).toEqual(['first start']);
    gate.resolve();
    expect(await first).toBe('the step failed');
    expect(await second).toBe('second result');
    expect(order).toEqual(['first start', 'first end', 'second start']);
  }, 30_000);

  it('AC5: Ask for changes waits for a held ship step, then runs', async () => {
    const { harness, jobs } = await startAndFinish(FULL_REPLIES, holdLedgerWrite(NEVER));
    const gate = deferred();
    const step = harness.calls.shipStep(PROJECT, FEATURE, () => gate.promise);
    const choice = watching(harness.calls.changes(TRUSTED, CHANGE_ITEMS));
    try {
      expect(await returnedYet(choice)).toBe(false);
      expect(jobs).toHaveLength(2);
      gate.resolve();
      await step;
      await vi.waitFor(() => expect(choice.settled).toBe(true), { timeout: 10_000 });
      expect(choice.value).toEqual({ ok: true });
      await outcomesLogged(harness.log.info, 2);
      expect(jobs).toHaveLength(4);
    } finally {
      gate.resolve();
    }
  }, 30_000);

  it('AC5: Start build waits for a held ship step, then starts', async () => {
    const { harness } = await startAndFinish(FULL_REPLIES, holdLedgerWrite(NEVER));
    const gate = deferred();
    const step = harness.calls.shipStep(PROJECT, FEATURE, () => gate.promise);
    const clearsBefore = harness.activity.clear.mock.calls.length;
    const start = watching(harness.calls.start(TRUSTED, START));
    try {
      expect(await returnedYet(start)).toBe(false);
      expect(harness.activity.clear.mock.calls.length).toBe(clearsBefore);
      expect(harness.calls.controllerOf(PROJECT, FEATURE)?.node()).toBe('build-done');
      gate.resolve();
      await step;
      await vi.waitFor(() => expect(start.settled).toBe(true), { timeout: 10_000 });
      expect(start.value).toEqual({ ok: true });
      expect(harness.activity.clear.mock.calls.length).toBe(clearsBefore + 1);
      await outcomesLogged(harness.log.info, 2);
    } finally {
      gate.resolve();
    }
  }, 30_000);

  it('AC5: Ask for changes and Start build run after a ship step that threw', async () => {
    const { harness } = await startAndFinish(FULL_REPLIES, holdLedgerWrite(NEVER));
    await expect(
      harness.calls.shipStep(PROJECT, FEATURE, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await harness.calls.changes(TRUSTED, CHANGE_ITEMS)).toEqual({ ok: true });
    await outcomesLogged(harness.log.info, 2);
    await settle();
    await expect(harness.calls.shipStep(PROJECT, FEATURE, async () => 'refused')).resolves.toBe(
      'refused',
    );
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    await outcomesLogged(harness.log.info, 3);
  }, 30_000);

  it('AC6: a ship step runs at once while a writer step runs', async () => {
    const gate = deferred();
    const none = holdLedgerWrite(NEVER);
    const { harness, jobs } = await setUp([IMPL_OK, REVIEW_PASS(1)], none, {
      firstGate: gate.promise,
    });
    try {
      expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
      await vi.waitFor(() => expect(jobs).toHaveLength(1), { timeout: 10_000 });
      await expect(
        harness.calls.shipStep(PROJECT, FEATURE, async () => 'ran at once'),
      ).resolves.toBe('ran at once');
    } finally {
      gate.resolve();
    }
    await outcomesLogged(harness.log.info, 1);
  }, 30_000);

  it('AC6: a held write of one feature does not delay a ship step of another', async () => {
    const other = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    const { harness, hold } = await startUntilHeld([IMPL_OK, REVIEW_PASS(1)], BUILD_FINISHED);
    try {
      await expect(harness.calls.shipStep(other, FEATURE, async () => 'other ran')).resolves.toBe(
        'other ran',
      );
      const own = watching(harness.calls.shipStep(PROJECT, FEATURE, async () => 'own ran'));
      expect(await returnedYet(own)).toBe(false);
    } finally {
      hold.release();
    }
    await outcomesLogged(harness.log.info, 1);
  }, 30_000);
});

describe('Start build takes the feature place (p9-fix-approve-start-race)', () => {
  it('AC2: Start build waits for the held write of a finished build, then starts', async () => {
    const summaryAtClear: boolean[] = [];
    const activity = fakeActivity();
    activity.clear.mockImplementation(async () => {
      summaryAtClear.push(existsSync(folderPath('SUMMARY.md')));
    });
    await lockFeature();
    await writeFile(folderPath('tasks.md'), TASKS_V1);
    const hold = holdLedgerWrite(...BUILD_FINISHED);
    const script = scripted([IMPL_OK, REVIEW_PASS(1)]);
    const harness = harnessWith({ environmentOf: () => hold.env, activity }, script.runner);
    try {
      expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
      await hold.reached;
      const first = harness.calls.controllerOf(PROJECT, FEATURE);
      const second = watching(harness.calls.start(TRUSTED, START));
      expect(await returnedYet(second)).toBe(false);
      expect(summaryAtClear).toEqual([false]);
      expect(harness.calls.controllerOf(PROJECT, FEATURE)).toBe(first);
      hold.release();
      await vi.waitFor(() => expect(second.settled).toBe(true), { timeout: 10_000 });
      expect(second.value).toEqual({ ok: true });
      // The first build's files were complete when the second start cleared the log.
      expect(summaryAtClear).toEqual([false, true]);
      expect(harness.calls.controllerOf(PROJECT, FEATURE)).not.toBe(first);
      await outcomesLogged(harness.log.info, 2);
    } finally {
      hold.release();
    }
  }, 30_000);

  it('AC3: two starts made together give one start and one refusal as running', async () => {
    await lockFeature();
    await writeFile(folderPath('tasks.md'), TASKS_V1);
    const gate = deferred();
    const script = scripted([IMPL_OK, REVIEW_PASS(1)], { firstGate: gate.promise });
    const createRunner = vi.fn(async () => script.runner);
    const record = vi.fn();
    const newBuildId = vi.fn(() => 'build-1');
    const harness = harnessWith({ createRunner, usage: { record }, newBuildId }, script.runner);
    try {
      const results = await Promise.all([
        harness.calls.start(TRUSTED, START),
        harness.calls.start(TRUSTED, START),
      ]);
      expect(results).toContainEqual({ ok: true });
      expect(results).toContainEqual({ ok: false, reason: BUILD_REASONS.running });
      // One build: two runners (writer, reviewer), one id, one build record, one receipt, one clear.
      expect(createRunner).toHaveBeenCalledTimes(2);
      expect(newBuildId).toHaveBeenCalledTimes(1);
      expect(record.mock.calls.filter(([entry]) => entry.kind === 'build')).toHaveLength(1);
      expect(harness.receipts).toEqual(['started-build']);
      expect(harness.activity.clear).toHaveBeenCalledTimes(1);
    } finally {
      gate.resolve();
    }
    await outcomesLogged(harness.log.info, 1);
  }, 30_000);

  it('AC3: two starts waiting on one ship step give one start and one refusal as running', async () => {
    const { harness } = await startAndFinish(FULL_REPLIES, holdLedgerWrite(NEVER));
    const gate = deferred();
    const step = harness.calls.shipStep(PROJECT, FEATURE, () => gate.promise);
    const starts = Promise.all([
      harness.calls.start(TRUSTED, START),
      harness.calls.start(TRUSTED, START),
    ]);
    await settle();
    gate.resolve();
    await step;
    const results = await starts;
    expect(results).toContainEqual({ ok: true });
    expect(results).toContainEqual({ ok: false, reason: BUILD_REASONS.running });
    await outcomesLogged(harness.log.info, 2);
  }, 30_000);

  it('AC4: a start that throws gives the place back, and the next start works', async () => {
    await lockFeature();
    let first = true;
    const harness = harnessWith({
      interruptedOf: async () => {
        if (first) {
          first = false;
          throw new Error('the ledger could not be read');
        }
        return false;
      },
    });
    expect(await harness.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: BUILD_REASONS.unexpected,
    });
    expect(harness.calls.controllerOf(PROJECT, FEATURE)).toBeUndefined();
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    await outcomesLogged(harness.log.info, 1);
  }, 30_000);

  it('AC4: a start the controller refuses gives the place back, and the next start works', async () => {
    const harness = harnessWith();
    expect(await harness.calls.start(TRUSTED, START)).toEqual({
      ok: false,
      reason: 'the spec is not approved',
    });
    await lockFeature();
    expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
    await outcomesLogged(harness.log.info, 1);
  }, 30_000);

  it('AC6: Start build while a step runs is refused at once, as running', async () => {
    await lockFeature();
    const gate = deferred();
    const harness = harnessWith({}, failingRunner(gate.promise));
    try {
      expect(await harness.calls.start(TRUSTED, START)).toEqual({ ok: true });
      expect(await harness.calls.start(TRUSTED, START)).toEqual({
        ok: false,
        reason: BUILD_REASONS.running,
      });
    } finally {
      gate.resolve();
    }
    await outcomesLogged(harness.log.info, 1);
  }, 30_000);
});
