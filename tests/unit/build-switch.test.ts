import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import { createBuildCalls, type BuildCallsDeps } from '../../src/main/workflow/build-calls';
import { createInProcessJobRunner } from '../../src/main/workflow/job-runner';
import { approvalOf, hashSpec, writeSpecState } from '../../src/main/workflow/spec-lock';
import { DEFAULT_POLICY_CONTEXT } from '../../src/main/policy/context';
import { createHealth } from '../../src/main/models/health';
import type { RouteResult } from '../../src/main/models/routing';
import type { HumanActionSender } from '../../src/main/human/channel';
import type { RuleLogger } from '../../src/main/policy/rule-event';
import type { SessionStore } from '../../src/main/sessions/store';
import { lineOf, type ActivityRecord } from '../../src/shared/build-activity';
import { parseLedger } from '../../src/shared/spec-docs';
import { createScriptedProvider, type ScriptedTurn } from '../support/scripted-provider';

// A whole build in which the writer's main model fails part way (p8-backup-switch-over, G2, G5, AC9): the writer's first
// reply works, its fix round fails twice on the main model, the build finishes on the backup, the activity log has the
// line, the ledger names the backup in use, and the reviewer stays on its own main model. The jobs run through the real
// job runner and the real switch over scripted adapters, so nothing reaches a network.

const FEATURE = 'p8-switch';
const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const SESSION = '5a6b7c8d-1234-4abc-8def-0123456789ab';
const SPEC =
  '---\nstatus: draft\nticket: T-1\n---\n\n# Spec\n\n## Goals\n\n- **G1:** x\n\n## Acceptance criteria\n\n- **AC1:** y\n';
const TRUSTED: HumanActionSender = { senderId: 1, frameUrl: 'app://main' };

const IMPL_OK = `## Implementation report
- Tasks completed: T1   - Tasks not completed: none
- Changes file: docs/specs/${FEATURE}/changes.md; rows: 1 (created 1, edited 0, deleted 0, moved 0)
- Checks run: pnpm test -> pass
- Deviations or concerns: none
`;

const ANALYSIS_1 = `## Findings analysis (round 1)
| Finding | Decision | Reasoning (evidence) | Action taken |
| --- | --- | --- | --- |
| R1-1 | ACCEPT | confirmed by reading the code | fixed |
Changes file: docs/specs/${FEATURE}/changes.md; rows added or updated this round: 1
Checks run: pnpm test -> pass
`;

const REVIEW_ISSUES_1 = `## Review round 1
Verdict: ISSUES
Summary: One defect.
### Findings
- id: R1-1
  severity: major
  location: src/a.ts:1
  problem: wrong value
  evidence: a.ts line 1
  suggested fix: use the right value
`;

const REVIEW_PASS_2 = `## Review round 2
Verdict: PASS
Summary: The work matches the spec.
### Findings
None.
`;

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-build-switch-'));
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
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

function build(options: {
  writerMain: ScriptedTurn[];
  writerBackup: ScriptedTurn[] | null;
  reviewerMain: ScriptedTurn[];
  reviewerBackup?: ScriptedTurn[];
  /** D76: the reviewer is routed to the writer's model and provider, each job keeps its own backup. */
  sameModel?: boolean;
}) {
  const writerMain = createScriptedProvider({ writer: options.writerMain });
  const writerBackup = createScriptedProvider({ writer: options.writerBackup ?? [] });
  const reviewerMain = createScriptedProvider({ reviewer: options.reviewerMain });
  const reviewerBackup = createScriptedProvider({ reviewer: options.reviewerBackup ?? [] });
  const records: ActivityRecord[] = [];
  const runners: { model: string }[] = [];
  const health = createHealth();
  const log = { info: vi.fn(), error: vi.fn(), warn: vi.fn() };
  const resolve: BuildCallsDeps['resolve'] = async (_project, job): Promise<RouteResult> =>
    job === 'reviewer'
      ? {
          ok: true,
          provider: reviewerMain,
          model: options.sameModel === true ? 'write-main' : 'review-main',
          providerId: options.sameModel === true ? 'prov-write' : 'prov-review',
          source: 'defaults',
          backup: {
            provider: reviewerBackup,
            model: 'review-bak',
            providerId: 'prov-review-bak',
            blocked: () => 0,
          },
        }
      : {
          ok: true,
          provider: writerMain,
          model: 'write-main',
          providerId: 'prov-write',
          source: 'defaults',
          backup:
            options.writerBackup === null
              ? null
              : {
                  provider: writerBackup,
                  model: 'write-bak',
                  providerId: 'prov-write-bak',
                  blocked: () => 0,
                },
        };
  const waits: number[] = [];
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
      findByFeature: () => ({ id: SESSION }) as never,
      event: async () => ({ ok: true as const }),
      receipt: async () => ({ ok: true as const }),
    } as unknown as Pick<SessionStore, 'findByFeature' | 'event' | 'receipt'>,
    activity: {
      record: (_project: string, _feature: string, record: ActivityRecord) => {
        records.push(record);
      },
      read: async () => ({ records, skipped: 0 }),
      clear: async () => undefined,
    },
    log: log as unknown as RuleLogger,
    changed: () => undefined,
    now: () => new Date('2026-12-06T10:00:00.000Z'),
    health,
    wait: async (ms) => {
      waits.push(ms);
    },
    createRunner: async (runnerOptions) => {
      runners.push({ model: runnerOptions.model });
      return createInProcessJobRunner({
        env: runnerOptions.env,
        root: runnerOptions.root,
        provider: runnerOptions.provider,
        model: runnerOptions.model,
        contextNow: () => ({ ...DEFAULT_POLICY_CONTEXT, feature: FEATURE, spec: 'approved' }),
        toolRunner: async () => ({ ok: true as const, output: 'ok' }),
        activity: runnerOptions.activity,
      });
    },
  });
  return { calls, records, health, log, waits, runners, writerMain, writerBackup, reviewerMain };
}

async function finished(info: ReturnType<typeof vi.fn>): Promise<void> {
  await vi.waitFor(
    () => {
      const lines = info.mock.calls.filter(
        ([line]) => typeof line === 'string' && /^build: (done|failed)/.test(line),
      );
      expect(lines.length).toBeGreaterThanOrEqual(1);
    },
    { timeout: 20_000, interval: 25 },
  );
}

const ledgerOf = async () =>
  parseLedger(await readFile(join(root, 'docs', 'specs', FEATURE, 'build-ledger.md'), 'utf8'));

describe('a build whose writer switches to its backup (AC9)', () => {
  it('finishes on the backup, logs the line, and names the backup in the ledger and the report', async () => {
    const h = build({
      writerMain: [{ text: IMPL_OK }, { error: 'server' }, { error: 'server' }],
      writerBackup: [{ text: ANALYSIS_1 }],
      reviewerMain: [{ text: REVIEW_ISSUES_1 }, { text: REVIEW_PASS_2 }],
    });
    expect(await h.calls.start(TRUSTED, { project: PROJECT, feature: FEATURE })).toEqual({
      ok: true,
    });
    await finished(h.log.info);
    expect(h.log.info).toHaveBeenCalledWith('build: done');

    // The writer's fix round failed twice on the main model, after one wait of 2 seconds, and ran on the backup.
    expect(h.waits).toEqual([2000]);
    expect(h.writerMain.requests).toHaveLength(3);
    expect(h.writerBackup.requests).toHaveLength(1);
    // The backup got the writer's own history to continue.
    expect(JSON.stringify(h.writerBackup.requests[0]?.messages)).toContain('Implementation report');
    // The reviewer stayed on its own main model for both rounds.
    expect(h.reviewerMain.requests).toHaveLength(2);

    // The activity log has the line, once.
    const lines = h.records.flatMap((record) =>
      record.kind === 'app' && record.event.kind === 'model-switched' ? [lineOf(record).text] : [],
    );
    expect(lines).toEqual([
      'writer switched to the backup model write-bak: write-main had a server error',
    ]);

    // The ledger and the report name the model in use; the reviewer is plain.
    const ledger = await ledgerOf();
    expect(ledger.models).toEqual({
      writer: 'write-bak (backup for write-main)',
      reviewer: 'review-main',
    });
    const summary = await readFile(join(root, 'docs', 'specs', FEATURE, 'SUMMARY.md'), 'utf8');
    expect(summary).toContain(
      'Models: writer write-bak (backup for write-main), reviewer review-main',
    );

    // The main provider is offline: it failed twice with a server error.
    expect(h.health.offline()).toEqual(['prov-write']);
  });

  it('stays on the backup for the rest of the build: a later round never tries the main model', async () => {
    const analysis2 = ANALYSIS_1.replaceAll('round 1', 'round 2').replace('R1-1', 'R2-1');
    const issues2 = REVIEW_ISSUES_1.replaceAll('round 1', 'round 2').replace('R1-1', 'R2-1');
    const pass3 = REVIEW_PASS_2.replace('round 2', 'round 3');
    const h = build({
      writerMain: [{ text: IMPL_OK }, { error: 'server' }, { error: 'server' }],
      writerBackup: [{ text: ANALYSIS_1 }, { text: analysis2 }],
      reviewerMain: [{ text: REVIEW_ISSUES_1 }, { text: issues2 }, { text: pass3 }],
    });
    await h.calls.start(TRUSTED, { project: PROJECT, feature: FEATURE });
    await finished(h.log.info);
    expect(h.log.info).toHaveBeenCalledWith('build: done');
    expect(h.writerMain.requests).toHaveLength(3);
    expect(h.writerBackup.requests).toHaveLength(2);
    // One switch, one wait, one line in the log.
    expect(h.waits).toEqual([2000]);
    expect(
      h.records.filter((r) => r.kind === 'app' && r.event.kind === 'model-switched'),
    ).toHaveLength(1);
    expect((await ledgerOf()).models.writer).toBe('write-bak (backup for write-main)');
  });

  it('a build with no backup keeps the main model in the ledger and fails as it does today', async () => {
    const h = build({
      writerMain: [{ error: 'network' }, { error: 'network' }],
      writerBackup: null,
      reviewerMain: [],
    });
    await h.calls.start(TRUSTED, { project: PROJECT, feature: FEATURE });
    await finished(h.log.info);
    expect(h.log.info).toHaveBeenCalledWith('build: failed');
    expect((await ledgerOf()).models.writer).toBe('write-main');
    expect(
      h.records.some((record) => record.kind === 'app' && record.event.kind === 'model-switched'),
    ).toBe(false);
  });
});

describe('a build with one model in both jobs (D76, AC8)', () => {
  it('makes two runners, moves only the writer to its backup, and the ledger names the model for both jobs', async () => {
    const h = build({
      sameModel: true,
      writerMain: [{ text: IMPL_OK }, { error: 'server' }, { error: 'server' }],
      writerBackup: [{ text: ANALYSIS_1 }],
      reviewerMain: [{ text: REVIEW_ISSUES_1 }, { text: REVIEW_PASS_2 }],
    });
    expect(await h.calls.start(TRUSTED, { project: PROJECT, feature: FEATURE })).toEqual({
      ok: true,
    });
    await finished(h.log.info);
    expect(h.log.info).toHaveBeenCalledWith('build: done');

    // Two runners, one per job, each on the shared model.
    expect(h.runners).toEqual([{ model: 'write-main' }, { model: 'write-main' }]);

    // The writer switched to its own backup after two server errors; the reviewer's switch is its own and never moved.
    expect(h.waits).toEqual([2000]);
    expect(h.writerMain.requests).toHaveLength(3);
    expect(h.writerBackup.requests).toHaveLength(1);
    expect(h.reviewerMain.requests).toHaveLength(2);

    // The activity log has one switch line, for the writer only.
    const lines = h.records.flatMap((record) =>
      record.kind === 'app' && record.event.kind === 'model-switched' ? [lineOf(record).text] : [],
    );
    expect(lines).toEqual([
      'writer switched to the backup model write-bak: write-main had a server error',
    ]);

    // The ledger names the writer's backup in use, and the reviewer's shared model as it is.
    const ledger = await ledgerOf();
    expect(ledger.models).toEqual({
      writer: 'write-bak (backup for write-main)',
      reviewer: 'write-main',
    });
  });
});
