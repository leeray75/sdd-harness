import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import { createInProcessJobRunner, type JobRunner } from '../../src/main/workflow/job-runner';
import {
  createBuildController,
  roundLimit,
  type BuildController,
} from '../../src/main/workflow/build-loop';
import { hashSpec, writeSpecState } from '../../src/main/workflow/spec-lock';
import { DEFAULT_POLICY_CONTEXT, type PolicyContext } from '../../src/main/policy/context';
import type { ToolRunner } from '../../src/main/agent/router';
import { detectFolder, type DetectInput } from '../../src/shared/spec-detect';
import { parseLedger } from '../../src/shared/spec-docs';
import { specProblemDetailOf } from '../../src/shared/build-run';
import {
  createScriptedProvider,
  type ScriptedRequest,
  type ScriptedTurn,
} from '../support/scripted-provider';
import type { Provider, ProviderRequest, StreamEvent } from '../../src/agent/provider/types';
import type { AppEvent } from '../../src/shared/build-activity';

const FEATURE = 'p9-demo';
const SPEC_V1 =
  '---\nstatus: draft\nticket: T-12\n---\n\n# Spec\n\n## Goals\n\n- **G1:** x\n\n## Acceptance criteria\n\n- **AC1:** y\n';
const SPEC_V2 = `${SPEC_V1}\n- **AC2:** z\n`;

// -- report texts the scripted jobs return -------------------------------------------------------

const IMPL_OK = `## Implementation report
- Tasks completed: T1   - Tasks not completed: none
- Changes file: docs/specs/${FEATURE}/changes.md; rows: 1 (created 1, edited 0, deleted 0, moved 0)
- Checks run: pnpm test -> pass
- Deviations or concerns: none
`;

const IMPL_NEEDS = `## Implementation report
- Tasks completed: none   - Tasks not completed: T2 (spec gap)
- Changes file: docs/specs/${FEATURE}/changes.md; rows: 0 (created 0, edited 0, deleted 0, moved 0)
- Checks run: none
- Deviations or concerns: NEEDS-SPEC-CHANGE in T2: "the gate allows two files" is unclear.
`;

/** A Mode 2 analysis for one finding of review round n. */
function fixAnalysis(n: number, id = `R${n}-1`, decision = 'ACCEPT'): string {
  return `## Findings analysis (round ${n})
| Finding | Decision | Reasoning (evidence) | Action taken |
| --- | --- | --- | --- |
| ${id} | ${decision} | confirmed by reading the code | fixed |
Changes file: docs/specs/${FEATURE}/changes.md; rows added or updated this round: 1
Checks run: pnpm test -> pass
`;
}

const REVIEW_PASS = (n: number | string): string => `## Review round ${n}
Verdict: PASS
Summary: The work matches the spec.
### Findings
None.
`;

const REVIEW_ISSUES = (n: number): string => `## Review round ${n}
Verdict: ISSUES
Summary: One defect.
### Findings
- id: R${n}-1
  severity: major
  location: src/a.ts:1
  problem: wrong value
  evidence: a.ts line 1
  suggested fix: use the right value
`;

/** A review with one defect and one spec-change finding. The defect is R<n>-1. */
const REVIEW_SPEC = (n: number): string => `## Review round ${n}
Verdict: ISSUES
Summary: One spec problem and one defect.
### Findings
- id: R${n}-1
  severity: minor
  location: src/a.ts:2
  problem: small issue
  evidence: a.ts line 2
  suggested fix: tidy the name
- id: R${n}-2
  type: spec-change
  severity: major
  location: docs/specs/${FEATURE}/SPECS.md:5
  spec line: "the limit is 3 or 4"
  problem: contradictory
  evidence: SPECS.md line 5
  suggested fix: name one value
`;

/** A review with one spec-change finding and nothing for the writer to fix. */
const REVIEW_SPEC_ONLY = (n: number): string => `## Review round ${n}
Verdict: ISSUES
Summary: Only a spec problem.
### Findings
- id: R${n}-1
  type: spec-change
  severity: major
  location: docs/specs/${FEATURE}/SPECS.md:5
  spec line: "the limit is 3 or 4"
  problem: contradictory
  evidence: SPECS.md line 5
  suggested fix: name one value
`;

const CHANGE_ANALYSIS = `## Findings analysis (round U1)
| Finding | Decision | Reasoning (evidence) | Action taken |
| --- | --- | --- | --- |
| U1-1 | ACCEPT | a clear request | renamed the helper |
Changes file: docs/specs/${FEATURE}/changes.md; rows added or updated this round: 1
Checks run: pnpm test -> pass
`;

const BAD = 'Done, with no report at all.';

// The one fixed restatement text (build-loop.ts sends this exact string).
const RESTATE_TEXT =
  'Your last answer did not follow the required report format. Restate it exactly in that format.';

/** The text of a source file in this repo, read by its path from the test file. */
function sourceText(relative: string): string {
  return readFileSync(fileURLToPath(new URL(`../../${relative}`, import.meta.url)), 'utf8');
}

// -- temp repo and helpers -------------------------------------------------------------------------

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-build-loop-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function lockFeature(text: string): Promise<void> {
  const path = join(root, 'docs', 'specs', FEATURE, 'SPECS.md');
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
  const hash = await hashSpec(localEnvironment(), root, FEATURE);
  if (hash === null) throw new Error('the test spec could not be hashed');
  const written = await writeSpecState(localEnvironment(), root, {
    version: 1,
    feature: FEATURE,
    sha256: hash,
    approvedAt: '2026-11-23T10:00:00.000Z',
    editing: false,
  });
  expect(written.ok).toBe(true);
}

const folderPath = (file: string) => join(root, 'docs', 'specs', FEATURE, file);

function readDoc(file: string): string {
  return readFileSync(folderPath(file), 'utf8');
}

/** The workflow node and round that the detector reads from the files on disk right now. */
function detectFromDisk(): { node: string; round: number | null } {
  const ledgerText = existsSync(folderPath('build-ledger.md')) ? readDoc('build-ledger.md') : null;
  const ledger = parseLedger(ledgerText);
  const input: DetectInput = {
    approval: 'approved',
    files: {
      plan: true,
      specs: true,
      summary: existsSync(folderPath('SUMMARY.md')),
    },
    planStatus: 'approved',
    ledgerState: ledger.state,
    currentRound: ledger.currentRound,
    phase: ledger.phase,
  };
  const found = detectFolder(input);
  return { node: found.node, round: found.round };
}

const noTool: ToolRunner = async () => ({ ok: true, output: '' });

const CONTEXT: PolicyContext = { ...DEFAULT_POLICY_CONTEXT, feature: FEATURE, spec: 'approved' };

async function makeController(
  script: { writer: ScriptedTurn[]; reviewer: ScriptedTurn[] },
  options: {
    roundLimit?: unknown;
    runner?: JobRunner;
    wrap?: (p: Provider) => Provider;
    onChange?: () => void;
    beforeJob?: (job: string) => void;
    onActivity?: (event: AppEvent) => void;
  } = {},
): Promise<{
  controller: BuildController;
  requests: ScriptedRequest[];
  provider: Provider;
}> {
  const scripted = createScriptedProvider(script);
  const provider = options.wrap ? options.wrap(scripted) : scripted;
  const base =
    options.runner ??
    createInProcessJobRunner({
      env: localEnvironment(),
      root,
      provider,
      model: 'test-model',
      contextNow: () => CONTEXT,
      toolRunner: noTool,
    });
  const runner: JobRunner = options.beforeJob
    ? async (request) => {
        options.beforeJob?.(request.job);
        return base(request);
      }
    : base;
  const created = await createBuildController({
    env: localEnvironment(),
    root,
    feature: FEATURE,
    runner,
    roundLimit: options.roundLimit,
    models: { writer: 'writer-model', reviewer: 'reviewer-model' },
    now: () => new Date('2026-11-23T10:00:00.000Z'),
    onChange: options.onChange,
    onActivity: options.onActivity,
  });
  if (!created.ok) throw new Error(created.reason);
  return { controller: created.controller, requests: scripted.requests, provider };
}

/** The last user text a job was sent: its task, or the restatement. */
function lastUserText(request: ScriptedRequest | undefined): string {
  const users = (request?.messages ?? []).filter((message) => message.role === 'user');
  return users.at(-1)?.text ?? '';
}

const writerRequests = (requests: ScriptedRequest[]) => requests.filter((r) => r.job === 'writer');
const reviewerRequests = (requests: ScriptedRequest[]) =>
  requests.filter((r) => r.job === 'reviewer');

// -- tests -----------------------------------------------------------------------------------------

describe('roundLimit (AC2)', () => {
  it('gives 3 for undefined and the value for 1, 2 or 3', () => {
    expect(roundLimit(undefined)).toEqual({ ok: true, limit: 3 });
    for (const value of [1, 2, 3]) {
      expect(roundLimit(value)).toEqual({ ok: true, limit: value });
    }
  });

  it('refuses 0, 4, 2.5, a string and null with the fixed reason', () => {
    for (const value of [0, 4, 2.5, '3', null]) {
      expect(roundLimit(value)).toEqual({
        ok: false,
        reason: 'the round limit must be 1, 2 or 3',
      });
    }
  });

  it('refuses a build with a bad limit, runs nothing and writes no file', async () => {
    await lockFeature(SPEC_V1);
    const created = await createBuildController({
      env: localEnvironment(),
      root,
      feature: FEATURE,
      runner: vi.fn<JobRunner>(),
      roundLimit: 4,
      models: { writer: 'w', reviewer: 'r' },
      now: () => new Date(),
    });
    expect(created).toEqual({ ok: false, reason: 'the round limit must be 1, 2 or 3' });
    expect(existsSync(folderPath('build-ledger.md'))).toBe(false);
    expect(existsSync(folderPath('SUMMARY.md'))).toBe(false);
  });

  it('refuses a feature that is not approved, and a bad slug', async () => {
    const runner = vi.fn<JobRunner>();
    const deps = {
      env: localEnvironment(),
      root,
      runner,
      models: { writer: 'w', reviewer: 'r' },
      now: () => new Date(),
    };
    expect(await createBuildController({ ...deps, feature: 'Bad Slug' })).toEqual({
      ok: false,
      reason: 'the feature is not a valid slug',
    });
    expect(await createBuildController({ ...deps, feature: 'missing-one' })).toEqual({
      ok: false,
      reason: 'the spec is not approved',
    });
    expect(runner).not.toHaveBeenCalled();
  });

  it('builds with limit 1 and stops after one ISSUES review', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController(
      { writer: [{ text: IMPL_OK }], reviewer: [{ text: REVIEW_ISSUES(1) }] },
      { roundLimit: 1 },
    );
    const outcome = await controller.start();
    expect(outcome).toEqual({ kind: 'done', outcome: 'Open issues remain' });
    expect(reviewerRequests(requests)).toHaveLength(1);
    expect(writerRequests(requests)).toHaveLength(1);
  });
});

describe('rounds (AC1)', () => {
  it('ends Clean after one round when the first review passes', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    expect(controller.node()).toBe('spec-approved');
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(controller.node()).toBe('build-done');
    expect(writerRequests(requests)).toHaveLength(1);
    expect(reviewerRequests(requests)).toHaveLength(1);
    const summary = readDoc('SUMMARY.md');
    expect(summary).toContain('Outcome: Clean');
    expect(summary).toContain('Review rounds: 1, change rounds: 0');
  });

  it('runs a Mode 2 fix with every finding unedited, then a clean second round', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: IMPL_OK }, { text: fixAnalysis(1) }],
      reviewer: [{ text: REVIEW_ISSUES(1) }, { text: REVIEW_PASS(2) }],
    });
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });
    const fix = lastUserText(writerRequests(requests)[1]);
    expect(fix).toContain('- id: R1-1');
    expect(fix).toContain('  problem: wrong value');
    expect(fix).toContain('  suggested fix: use the right value');
    // Each job keeps its own conversation: the second review sees the first review's reply.
    const secondReview = reviewerRequests(requests)[1];
    expect(
      secondReview?.messages.some(
        (m) => m.role === 'assistant' && m.text.includes('Review round 1'),
      ),
    ).toBe(true);
    // The writer's second request sees its own first reply.
    expect(writerRequests(requests)[1]?.messages.some((m) => m.role === 'assistant')).toBe(true);
    expect(readDoc('SUMMARY.md')).toContain('Review rounds: 2, change rounds: 0');
  });

  it('ends Open issues remain at round 3, with no fourth review', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: IMPL_OK }, { text: fixAnalysis(1) }, { text: fixAnalysis(2) }],
      reviewer: [
        { text: REVIEW_ISSUES(1) },
        { text: REVIEW_ISSUES(2) },
        { text: REVIEW_ISSUES(3) },
      ],
    });
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Open issues remain' });
    expect(reviewerRequests(requests)).toHaveLength(3);
    const summary = readDoc('SUMMARY.md');
    expect(summary).toContain('Outcome: Open issues remain');
    expect(summary).toContain('R3-1: wrong value');
  });
});

describe('the documents at each step (AC5)', () => {
  it('detects implementing and reviewing with the current round, and done at the end', async () => {
    await lockFeature(SPEC_V1);
    const seen: { node: string; round: number | null }[] = [];
    const { controller } = await makeController(
      {
        writer: [{ text: IMPL_OK }, { text: fixAnalysis(1) }],
        reviewer: [{ text: REVIEW_ISSUES(1) }, { text: REVIEW_PASS(2) }],
      },
      {
        wrap: (inner) => ({
          listModels: () => inner.listModels(),
          stream(request: ProviderRequest): AsyncIterable<StreamEvent> {
            seen.push(detectFromDisk());
            return inner.stream(request);
          },
        }),
      },
    );
    await controller.start();
    expect(seen).toEqual([
      { node: 'implementing', round: 0 },
      { node: 'reviewing', round: 1 },
      { node: 'implementing', round: 1 },
      { node: 'reviewing', round: 2 },
    ]);
    expect(detectFromDisk()).toEqual({ node: 'build-done', round: null });
  });

  it('round-trips the ledger through parseLedger after a finished build', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    await controller.start();
    const ledger = parseLedger(readDoc('build-ledger.md'));
    expect(ledger).toMatchObject({
      present: true,
      state: 'done',
      revision: 1,
      resumeOnApprove: false,
      currentRound: 1,
      problems: [],
    });
    const summary = readDoc('SUMMARY.md');
    for (const heading of [
      '## What was built',
      '## Files changed',
      '## Acceptance criteria',
      '## Needs a runtime check',
      '## Review ledger',
      '## Spec revisions',
      '## Rejected findings',
      '## Open issues',
      '## Git state',
      '## Next steps',
    ]) {
      expect(summary).toContain(heading);
    }
  });
});

describe("pauses and the person's choice (AC3)", () => {
  it('pauses on a writer NEEDS-SPEC-CHANGE, and resumes by continuing the same step', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: IMPL_NEEDS }, { text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    const paused = await controller.start();
    expect(paused).toMatchObject({ kind: 'paused', problem: { step: 'writer, Mode 1' } });
    expect(controller.node()).toBe('paused');
    expect(parseLedger(readDoc('build-ledger.md'))).toMatchObject({
      state: 'paused-for-revision',
      resumeOnApprove: false,
    });
    expect(detectFromDisk().node).toBe('paused');
    expect(readDoc('build-ledger.md')).toContain('## Spec problems');
    expect(readDoc('build-ledger.md')).toContain('"the gate allows two files" is unclear');

    expect(await controller.resume('continue')).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(readDoc('build-ledger.md')).toContain('user chose: continue');
    // The writer's step was sent again, as Mode 1.
    expect(lastUserText(writerRequests(requests)[1])).toContain('Implement the open tasks');
  });

  it('pauses on a reviewer spec-change, carries the other findings, and continues to a fix', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: IMPL_OK }, { text: fixAnalysis(1, 'R1-1') }],
      reviewer: [{ text: REVIEW_SPEC(1) }, { text: REVIEW_PASS(2) }],
    });
    const paused = await controller.start();
    expect(paused).toMatchObject({ kind: 'paused', problem: { step: 'reviewer, round 1' } });
    const ledger = readDoc('build-ledger.md');
    expect(ledger).toContain('## Carried findings');
    expect(ledger).toContain('- R1-1 (minor, src/a.ts:2): small issue');
    expect(ledger).not.toContain('- R1-2 (');
    expect(controller.node()).toBe('paused');

    expect(await controller.resume('continue')).toEqual({ kind: 'done', outcome: 'Clean' });
    // The carried finding went to the writer in Mode 2, and the counter was not reset.
    expect(lastUserText(writerRequests(requests)[1])).toContain('- id: R1-1');
    expect(readDoc('SUMMARY.md')).toContain('Review rounds: 2, change rounds: 0');
  });

  it('records a reviewer spec-change as the spec problem fields, and writes them as sub-lines (D63)', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_OK }, { text: fixAnalysis(1, 'R1-1') }],
      reviewer: [{ text: REVIEW_SPEC(1) }, { text: REVIEW_PASS(2) }],
    });
    await controller.start();
    const ledger = readDoc('build-ledger.md');
    expect(ledger).toContain('  spec text: "the limit is 3 or 4"');
    expect(ledger).toContain('  conflicts with: "SPECS.md line 5"');
    expect(ledger).toContain('  suggestion: "name one value"');
    expect(specProblemDetailOf(ledger)).toMatchObject({
      specText: 'the limit is 3 or 4',
      source: 'SPECS.md line 5',
      suggestion: 'name one value',
    });
  });

  it("reads a writer's NEEDS-SPEC-CHANGE line tolerantly, and leaves the fields it cannot read empty (D63)", async () => {
    await lockFeature(SPEC_V1);
    const conflict = IMPL_NEEDS.replace(
      'NEEDS-SPEC-CHANGE in T2: "the gate allows two files" is unclear.',
      'NEEDS-SPEC-CHANGE in T2: "the gate allows two files" conflicts with src/gate.ts rule: "max one file". Candidates: allow one file; allow two files.',
    );
    const { controller } = await makeController({ writer: [{ text: conflict }], reviewer: [] });
    expect(await controller.start()).toMatchObject({ kind: 'paused' });
    const ledger = readDoc('build-ledger.md');
    expect(specProblemDetailOf(ledger)).toMatchObject({
      specText: 'the gate allows two files',
      source: 'src/gate.ts rule',
      suggestion: 'allow one file; allow two files.',
    });
  });

  it('writes no sub-lines for a writer line that names none of the three fields', async () => {
    await lockFeature(SPEC_V1);
    const bare = IMPL_NEEDS.replace(
      'NEEDS-SPEC-CHANGE in T2: "the gate allows two files" is unclear.',
      'NEEDS-SPEC-CHANGE in T2: the gate is unclear.',
    );
    const { controller } = await makeController({ writer: [{ text: bare }], reviewer: [] });
    await controller.start();
    const ledger = readDoc('build-ledger.md');
    expect(ledger).not.toContain('  spec text:');
    expect(ledger).not.toContain('  conflicts with:');
    expect(ledger).not.toContain('  suggestion:');
    expect(specProblemDetailOf(ledger)).toEqual({
      problem: expect.stringContaining('NEEDS-SPEC-CHANGE in T2'),
      step: 'writer, Mode 1',
      specText: '',
      source: '',
      suggestion: '',
    });
  });

  it('does not reset the counter on continue: three reviews still end the build', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: IMPL_OK }, { text: fixAnalysis(1) }, { text: fixAnalysis(2, 'R2-1') }],
      reviewer: [{ text: REVIEW_ISSUES(1) }, { text: REVIEW_SPEC(2) }, { text: REVIEW_ISSUES(3) }],
    });
    expect(await controller.start()).toMatchObject({ kind: 'paused' });
    expect(await controller.resume('continue')).toEqual({
      kind: 'done',
      outcome: 'Open issues remain',
    });
    expect(reviewerRequests(requests)).toHaveLength(3);
  });

  it("stops on the user's choice: done, Stopped by the user, and the problem under Open issues", async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({ writer: [{ text: IMPL_NEEDS }], reviewer: [] });
    await controller.start();
    expect(await controller.resume('stop')).toEqual({
      kind: 'done',
      outcome: 'Stopped by the user',
    });
    expect(controller.node()).toBe('build-done');
    const summary = readDoc('SUMMARY.md');
    expect(summary).toContain('Outcome: Stopped by the user');
    expect(summary).toContain(
      '## Open issues\n\n- Deviations or concerns: NEEDS-SPEC-CHANGE in T2',
    );
    expect(readDoc('build-ledger.md')).toContain('stopped by the user');
  });

  it('revises: spec-changed, resume on approve, then approved() runs Mode 3 with the carried findings', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: IMPL_OK }, { text: `${fixAnalysis(1, 'R1-1')}\n${IMPL_OK}` }],
      reviewer: [{ text: REVIEW_SPEC(1) }, { text: REVIEW_PASS(1) }],
    });
    await controller.start();
    expect(await controller.resume('revise')).toEqual({ kind: 'awaiting-approval' });
    expect(controller.node()).toBe('spec-changed');
    const ledger = parseLedger(readDoc('build-ledger.md'));
    expect(ledger).toMatchObject({ resumeOnApprove: true, revision: 2 });
    // The spec was edited but not approved again yet, so approved() is refused.
    await writeFile(folderPath('SPECS.md'), SPEC_V2);
    expect(await controller.approved()).toEqual({
      kind: 'refused',
      reason: 'the spec is not approved',
    });

    await lockFeature(SPEC_V2);
    expect(await controller.approved()).toEqual({ kind: 'done', outcome: 'Clean' });
    const mode3 = lastUserText(writerRequests(requests)[1]);
    expect(mode3).toContain('approved again');
    expect(mode3).toContain('- id: R1-1');
    expect(readDoc('build-ledger.md')).toContain('## Implementation, revision 2 (Mode 3)');
  });

  it('copies SPECS.md and tasks.md at Revise, holds the copy only while the revision waits, and clears it on approval (D63)', async () => {
    await lockFeature(SPEC_V1);
    const tasksV1 = '# Tasks\n\n- [x] **T1 — first**\n';
    await writeFile(folderPath('tasks.md'), tasksV1);
    const events: AppEvent[] = [];
    const { controller } = await makeController(
      {
        writer: [{ text: IMPL_OK }, { text: `${fixAnalysis(1, 'R1-1')}\n${IMPL_OK}` }],
        reviewer: [{ text: REVIEW_SPEC(1) }, { text: REVIEW_PASS(1) }],
      },
      { onActivity: (event) => events.push(event) },
    );
    await controller.start();
    expect(controller.revisionBase()).toBeNull();

    await controller.resume('revise');
    expect(controller.revisionBase()).toEqual({ spec: SPEC_V1, tasks: tasksV1 });
    // The human-only edit changes the file; the copy keeps the approved text.
    await writeFile(folderPath('SPECS.md'), SPEC_V2);
    expect(controller.revisionBase()).toEqual({ spec: SPEC_V1, tasks: tasksV1 });
    expect(events).not.toContainEqual({ kind: 'revision-base-missing' });

    await lockFeature(SPEC_V2);
    expect(await controller.approved()).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(controller.revisionBase()).toBeNull();
  });

  it('still revises when the approved copy cannot be read: the base is null and the log gets one line', async () => {
    await lockFeature(SPEC_V1);
    // No tasks.md: the copy of that file fails, so the base is null.
    const events: AppEvent[] = [];
    const { controller } = await makeController(
      {
        writer: [{ text: IMPL_OK }],
        reviewer: [{ text: REVIEW_SPEC(1) }],
      },
      { onActivity: (event) => events.push(event) },
    );
    await controller.start();
    expect(await controller.resume('revise')).toEqual({ kind: 'awaiting-approval' });
    expect(controller.node()).toBe('spec-changed');
    expect(controller.revisionBase()).toBeNull();
    expect(events.filter((event) => event.kind === 'revision-base-missing')).toHaveLength(1);
    expect(JSON.stringify(events)).not.toContain(SPEC_V1.slice(0, 20));
  });

  it('allows two revisions, and a spec problem in Mode 3 can pause again', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_NEEDS }, { text: IMPL_NEEDS }, { text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    expect(await controller.start()).toMatchObject({ kind: 'paused' });
    expect(await controller.resume('revise')).toEqual({ kind: 'awaiting-approval' });
    await lockFeature(SPEC_V2);
    expect(await controller.approved()).toMatchObject({ kind: 'paused' });
    expect(parseLedger(readDoc('build-ledger.md')).revision).toBe(2);
    expect(await controller.resume('revise')).toEqual({ kind: 'awaiting-approval' });
    await lockFeature(`${SPEC_V2}\n- **AC3:** w\n`);
    expect(await controller.approved()).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(parseLedger(readDoc('build-ledger.md')).revision).toBe(3);
  });

  it('a continue with nothing left to run ends with END_BUILD from paused, and no IMPLEMENTED', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: IMPL_OK }],
      reviewer: [{ text: REVIEW_SPEC_ONLY(1) }],
    });
    expect(await controller.start()).toMatchObject({ kind: 'paused' });
    expect(await controller.resume('continue')).toEqual({
      kind: 'done',
      outcome: 'Open issues remain',
    });
    expect(controller.node()).toBe('build-done');
    expect(writerRequests(requests)).toHaveLength(1);
    expect(reviewerRequests(requests)).toHaveLength(1);
    const summary = readDoc('SUMMARY.md');
    expect(summary).toContain('Outcome: Open issues remain');
    expect(summary).toContain('user chose: continue');
    expect(summary).toContain('R1-1: contradictory');
    expect(parseLedger(readDoc('build-ledger.md')).state).toBe('done');
  });

  it('a continued review pause at the limit ends with the open issues and no fourth review', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController(
      { writer: [{ text: IMPL_OK }], reviewer: [{ text: REVIEW_SPEC(1) }] },
      { roundLimit: 1 },
    );
    expect(await controller.start()).toMatchObject({ kind: 'paused' });
    expect(await controller.resume('continue')).toEqual({
      kind: 'done',
      outcome: 'Open issues remain',
    });
    expect(controller.node()).toBe('build-done');
    expect(reviewerRequests(requests)).toHaveLength(1);
    expect(writerRequests(requests)).toHaveLength(1);
    expect(readDoc('SUMMARY.md')).toContain('R1-1: small issue');
  });

  it('refuses resume while not paused, approved() without a revise, and an unknown choice', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_NEEDS }],
      reviewer: [],
    });
    expect(await controller.resume('continue')).toEqual({
      kind: 'refused',
      reason: 'the build is not paused',
    });
    expect(await controller.approved()).toEqual({
      kind: 'refused',
      reason: 'the spec is not waiting for a revision approval',
    });
    await controller.start();
    expect(await controller.resume('later')).toEqual({
      kind: 'refused',
      reason: 'the choice must be continue, revise or stop',
    });
    expect(controller.node()).toBe('paused');
    expect(await controller.approved()).toEqual({
      kind: 'refused',
      reason: 'the spec is not waiting for a revision approval',
    });
  });
});

/**
 * Runs a build whose first call of `job` asks for a user pause (D59), from inside the job. The
 * trail is the node after each change, with repeats removed; `answers` holds the two pause calls.
 */
async function buildPausingOn(
  job: 'writer' | 'reviewer',
  script: { writer: ScriptedTurn[]; reviewer: ScriptedTurn[] },
) {
  await lockFeature(SPEC_V1);
  const trail: string[] = [];
  const answers: unknown[] = [];
  const holder: { controller?: BuildController } = {};
  let asked = false;
  const { controller, requests } = await makeController(script, {
    onChange: () => {
      const node = holder.controller?.node();
      if (node !== undefined && trail.at(-1) !== node) trail.push(node);
    },
    beforeJob: (name) => {
      if (name !== job || asked) return;
      asked = true;
      answers.push(holder.controller?.pause());
      answers.push(holder.controller?.pause());
    },
  });
  holder.controller = controller;
  return { controller, requests, trail, answers };
}

const CLEAN_AFTER_FIX = {
  writer: [{ text: IMPL_OK }, { text: fixAnalysis(1) }],
  reviewer: [{ text: REVIEW_ISSUES(1) }, { text: REVIEW_PASS(2) }],
};

describe('a user pause and the build controls (D59)', () => {
  it('pauses after the writer step, and continue runs the review and ends Clean', async () => {
    const { controller, requests, trail, answers } = await buildPausingOn(
      'writer',
      CLEAN_AFTER_FIX,
    );
    expect(await controller.start()).toEqual({ kind: 'paused', problem: null });
    expect(answers[0]).toEqual({ ok: true });
    expect(answers[1]).toEqual({ ok: false, reason: 'A pause is already requested' });
    expect(controller.node()).toBe('paused');
    expect(controller.pausedBy()).toBe('you');
    expect(controller.pause()).toEqual({ ok: false, reason: 'No build step is running' });
    const ledger = parseLedger(readDoc('build-ledger.md'));
    expect(ledger).toMatchObject({ state: 'paused-for-revision', pausedBy: 'you', problems: [] });
    expect(detectFromDisk().node).toBe('paused');

    expect(await controller.resume('continue')).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(controller.pausedBy()).toBeNull();
    expect(trail).toEqual([
      'implementing',
      'reviewing',
      'paused',
      'implementing',
      'reviewing',
      'implementing',
      'reviewing',
      'build-done',
    ]);
    expect(writerRequests(requests)).toHaveLength(2);
    expect(reviewerRequests(requests)).toHaveLength(2);
    expect(readDoc('SUMMARY.md')).toContain('Outcome: Clean');
  });

  it('pauses after the review step, keeps the decision, and continue resumes at it', async () => {
    const { controller, requests, trail } = await buildPausingOn('reviewer', CLEAN_AFTER_FIX);
    expect(await controller.start()).toEqual({ kind: 'paused', problem: null });
    expect(parseLedger(readDoc('build-ledger.md')).rounds).toEqual([
      { revision: 1, round: 1, verdict: 'ISSUES' },
    ]);
    expect(await controller.resume('continue')).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(writerRequests(requests)).toHaveLength(2);
    expect(reviewerRequests(requests)).toHaveLength(2);
    expect(trail).toEqual([
      'implementing',
      'reviewing',
      'paused',
      'implementing',
      'reviewing',
      'implementing',
      'reviewing',
      'build-done',
    ]);
  });

  it('pauses then stops: done as Stopped by the user, with no open issue for a user pause', async () => {
    const { controller } = await buildPausingOn('reviewer', CLEAN_AFTER_FIX);
    await controller.start();
    expect(await controller.resume('stop')).toEqual({
      kind: 'done',
      outcome: 'Stopped by the user',
    });
    expect(controller.node()).toBe('build-done');
    const summary = readDoc('SUMMARY.md');
    expect(summary).toContain('Outcome: Stopped by the user');
    expect(summary).toContain('## Open issues\n\nnone');
    expect(parseLedger(readDoc('build-ledger.md'))).toMatchObject({
      state: 'done',
      pausedBy: '',
    });
  });

  it('refuses revise at a user pause, and leaves the build paused', async () => {
    const { controller } = await buildPausingOn('writer', CLEAN_AFTER_FIX);
    await controller.start();
    expect(await controller.resume('revise')).toEqual({
      kind: 'refused',
      reason: 'There is no spec problem to revise',
    });
    expect(controller.node()).toBe('paused');
    expect(controller.revisionsLeft()).toBe(2);
  });

  it('refuses a pause when idle, and reports the state through isLive', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    expect(controller.pause()).toEqual({ ok: false, reason: 'No build step is running' });
    expect(controller.isLive()).toBe(true);
    expect(controller.awaitingRevision()).toBe(false);
    await controller.start();
    expect(controller.isLive()).toBe(false);
  });

  it('caps the revisions at two: the third revise is refused with the fixed text', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_NEEDS }, { text: IMPL_NEEDS }, { text: IMPL_NEEDS }],
      reviewer: [],
    });
    expect(await controller.start()).toMatchObject({ kind: 'paused' });
    expect(controller.pausedBy()).toBe('spec problem');
    expect(controller.revisionsLeft()).toBe(2);
    expect(await controller.resume('revise')).toEqual({ kind: 'awaiting-approval' });
    expect(controller.revisionsLeft()).toBe(1);
    await lockFeature(SPEC_V2);
    expect(await controller.approved()).toMatchObject({ kind: 'paused' });
    expect(await controller.resume('revise')).toEqual({ kind: 'awaiting-approval' });
    expect(controller.revisionsLeft()).toBe(0);
    await lockFeature(SPEC_V2);
    expect(await controller.approved()).toMatchObject({ kind: 'paused' });
    expect(await controller.resume('revise')).toEqual({
      kind: 'refused',
      reason: 'The spec has been revised twice, which is the limit',
    });
    expect(await controller.resume('stop')).toEqual({
      kind: 'done',
      outcome: 'Stopped by the user',
    });
    expect(controller.pausedBy()).toBeNull();
  });

  it('accepts requestEdit while a revision is awaited, without a new node change', async () => {
    await lockFeature(SPEC_V1);
    let changes = 0;
    const { controller } = await makeController(
      { writer: [{ text: IMPL_NEEDS }], reviewer: [] },
      { onChange: () => (changes += 1) },
    );
    await controller.start();
    expect(await controller.resume('revise')).toEqual({ kind: 'awaiting-approval' });
    expect(controller.awaitingRevision()).toBe(true);
    const before = changes;
    expect(controller.requestEdit()).toEqual({ ok: true });
    expect(controller.node()).toBe('spec-changed');
    expect(changes).toBe(before);
  });

  it('calls onChange at each ledger write and after the summary, and after each node change', async () => {
    await lockFeature(SPEC_V1);
    const summaryOnDisk: boolean[] = [];
    const { controller } = await makeController(
      { writer: [{ text: IMPL_OK }], reviewer: [{ text: REVIEW_PASS(1) }] },
      { onChange: () => summaryOnDisk.push(existsSync(folderPath('SUMMARY.md'))) },
    );
    await controller.start();
    expect(summaryOnDisk.length).toBeGreaterThan(3);
    expect(summaryOnDisk[0]).toBe(false);
    expect(summaryOnDisk.at(-1)).toBe(true);
  });
});

describe('change rounds (AC4)', () => {
  it('sends the items to the same writer and reviewer, without touching the round counter', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [
        { text: IMPL_OK },
        { text: fixAnalysis(1) },
        { text: fixAnalysis(2) },
        { text: CHANGE_ANALYSIS },
      ],
      reviewer: [
        { text: REVIEW_ISSUES(1) },
        { text: REVIEW_ISSUES(2) },
        { text: REVIEW_PASS(3) },
        { text: REVIEW_PASS('U1') },
      ],
    });
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(await controller.requestChanges(['rename the helper'])).toEqual({
      kind: 'done',
      outcome: 'Clean',
    });
    expect(controller.node()).toBe('build-done');
    const change = lastUserText(writerRequests(requests)[3]);
    expect(change).toContain('- id: U1-1');
    expect(change).toContain('  problem: rename the helper');
    // The change round's label U1 is the round in both prompts (revision 1).
    expect(change).toContain('round U1');
    expect(lastUserText(reviewerRequests(requests)[3])).toContain('Review round U1');
    expect(writerRequests(requests)[3]?.messages.length).toBeGreaterThan(2);
    expect(reviewerRequests(requests)).toHaveLength(4);
    const ledger = readDoc('build-ledger.md');
    expect(ledger).toContain('## User-requested change round U1 (PASS)');
    expect(readDoc('SUMMARY.md')).toContain('Review rounds: 3, change rounds: 1');
  });

  it('ends with the issues listed under Open issues when the change review finds issues', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_OK }, { text: CHANGE_ANALYSIS }],
      reviewer: [{ text: REVIEW_PASS(1) }, { text: REVIEW_ISSUES(4) }],
    });
    await controller.start();
    expect(await controller.requestChanges(['rename the helper'])).toEqual({
      kind: 'done',
      outcome: 'Open issues remain',
    });
    expect(readDoc('SUMMARY.md')).toContain('R4-1: wrong value');
  });

  it('refuses an empty or non-string list, and a request before the build is done', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    expect(await controller.requestChanges([])).toEqual({
      kind: 'refused',
      reason: 'the build is not done',
    });
    await controller.start();
    expect(await controller.requestChanges([])).toEqual({
      kind: 'refused',
      reason: 'the change request must be a non-empty list of text',
    });
    expect(await controller.requestChanges(['ok', 3])).toEqual({
      kind: 'refused',
      reason: 'the change request must be a non-empty list of text',
    });
    expect(controller.node()).toBe('build-done');
  });
});

describe('unreadable reports and provider failures (restate once)', () => {
  it('restates a bad writer report once, and continues when the restatement is good', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [{ text: BAD }, { text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(lastUserText(writerRequests(requests)[1])).toBe(RESTATE_TEXT);
  });

  it('ends failed when the restatement is bad too, with the reason under Open issues', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: BAD }, { text: BAD }],
      reviewer: [],
    });
    const outcome = await controller.start();
    expect(outcome.kind).toBe('failed');
    // END_BUILD ends the build from implementing, so the node agrees with the files (revision 1).
    expect(controller.node()).toBe('build-done');
    const summary = readDoc('SUMMARY.md');
    expect(summary).toContain('Outcome: Open issues remain');
    expect(summary).toContain('the report has no Implementation report heading');
    expect(parseLedger(readDoc('build-ledger.md')).state).toBe('done');
  });

  it('ends failed on a bad review, and REVIEW_PASSED is the event that closes it', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_OK }],
      reviewer: [{ text: 'no review here' }, { text: 'still none' }],
    });
    expect(await controller.start()).toMatchObject({ kind: 'failed' });
    expect(controller.node()).toBe('build-done');
    expect(readDoc('SUMMARY.md')).toContain('Outcome: Open issues remain');
  });

  it('ends failed when a job run returns ok false, with its reason', async () => {
    await lockFeature(SPEC_V1);
    const runner: JobRunner = async () => ({
      ok: false,
      reason: 'the writer did not finish within its turn limit',
      kind: 'turn-limit',
      streamed: '',
      usage: null,
    });
    const { controller } = await makeController({ writer: [], reviewer: [] }, { runner });
    expect(await controller.start()).toEqual({
      kind: 'failed',
      reason: 'the writer did not finish within its turn limit',
    });
  });

  it('turns a provider error into a failed build, not a throw', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({ writer: [], reviewer: [] });
    expect(await controller.start()).toMatchObject({ kind: 'failed' });
  });
});

describe('illegal calls and concurrency (AC6)', () => {
  it('refuses an illegal event and changes nothing', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({ writer: [], reviewer: [] });
    const before = readdirSync(join(root, 'docs', 'specs', FEATURE)).sort();
    expect(await controller.resume('continue')).toMatchObject({ kind: 'refused' });
    expect(await controller.requestChanges(['x'])).toMatchObject({ kind: 'refused' });
    expect(controller.node()).toBe('spec-approved');
    expect(readdirSync(join(root, 'docs', 'specs', FEATURE)).sort()).toEqual(before);
  });

  it('refuses a call made while a step runs', async () => {
    await lockFeature(SPEC_V1);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const runner: JobRunner = async () => {
      await gate;
      return {
        ok: true,
        text: IMPL_OK,
        streamed: IMPL_OK,
        messages: [],
        usage: { perTurn: [], total: null },
        stopped: 'answered',
      };
    };
    const { controller } = await makeController({ writer: [], reviewer: [] }, { runner });
    const first = controller.start();
    expect(controller.requestEdit()).toEqual({
      ok: false,
      reason: 'a build step is already running',
    });
    expect(await controller.start()).toEqual({
      kind: 'refused',
      reason: 'a build step is already running',
    });
    release();
    await first;
  });

  it('requestEdit moves spec-approved to spec-changed, and is refused once the build runs', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [{ text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    expect(controller.requestEdit()).toEqual({ ok: true });
    expect(controller.node()).toBe('spec-changed');
    expect(await controller.start()).toEqual({
      kind: 'refused',
      reason: 'START_BUILD is not a legal event from spec-changed',
    });

    const second = await makeController({
      writer: [{ text: IMPL_OK }],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    await second.controller.start();
    expect(second.controller.requestEdit()).toEqual({
      ok: false,
      reason: 'the spec can be edited only before the build starts',
    });
  });
});

describe('the build activity of the controller (p7-activity-log, G1)', () => {
  /** The app events in order, and the sink that collects them. */
  function collect(): { events: AppEvent[]; onActivity: (event: AppEvent) => void } {
    const events: AppEvent[] = [];
    return { events, onActivity: (event) => events.push(event) };
  }

  it('a clean build: started, the implementation, the review round, its verdict, then done clean', async () => {
    await lockFeature(SPEC_V1);
    const { events, onActivity } = collect();
    const { controller } = await makeController(
      { writer: [{ text: IMPL_OK }], reviewer: [{ text: REVIEW_PASS(1) }] },
      { onActivity },
    );
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(events).toEqual([
      { kind: 'build-started' },
      { kind: 'implementation-started', mode: 1 },
      { kind: 'review-round-started', round: 1 },
      { kind: 'round-verdict', round: 1, passed: true, issues: 0 },
      { kind: 'build-done', clean: true },
    ]);
  });

  it('a build with a fix round: the issues of round 1, the fixes, round 2, then done clean', async () => {
    await lockFeature(SPEC_V1);
    const { events, onActivity } = collect();
    const { controller } = await makeController(CLEAN_AFTER_FIX, { onActivity });
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(events).toEqual([
      { kind: 'build-started' },
      { kind: 'implementation-started', mode: 1 },
      { kind: 'review-round-started', round: 1 },
      { kind: 'round-verdict', round: 1, passed: false, issues: 1 },
      { kind: 'implementation-started', mode: 2 },
      { kind: 'review-round-started', round: 2 },
      { kind: 'round-verdict', round: 2, passed: true, issues: 0 },
      { kind: 'build-done', clean: true },
    ]);
  });

  it('a round limit: the limit is reached with issues left, then done with open issues', async () => {
    await lockFeature(SPEC_V1);
    const { events, onActivity } = collect();
    const { controller } = await makeController(
      { writer: [{ text: IMPL_OK }], reviewer: [{ text: REVIEW_ISSUES(1) }] },
      { roundLimit: 1, onActivity },
    );
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Open issues remain' });
    expect(events.slice(-3)).toEqual([
      { kind: 'round-verdict', round: 1, passed: false, issues: 1 },
      { kind: 'round-limit-reached', round: 1 },
      { kind: 'build-done', clean: false },
    ]);
  });

  it('a user pause, then continue: paused by you, resumed, and the review runs', async () => {
    await lockFeature(SPEC_V1);
    const { events, onActivity } = collect();
    const holder: { controller?: BuildController } = {};
    let asked = false;
    const { controller } = await makeController(
      { writer: [{ text: IMPL_OK }], reviewer: [{ text: REVIEW_PASS(1) }] },
      {
        onActivity,
        beforeJob: (name) => {
          if (name !== 'writer' || asked) return;
          asked = true;
          holder.controller?.pause();
        },
      },
    );
    holder.controller = controller;
    expect(await controller.start()).toMatchObject({ kind: 'paused', problem: null });
    expect(events.at(-1)).toEqual({ kind: 'paused', by: 'you' });
    expect(await controller.resume('continue')).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(events.slice(2)).toEqual([
      { kind: 'paused', by: 'you' },
      { kind: 'resumed' },
      { kind: 'review-round-started', round: 1 },
      { kind: 'round-verdict', round: 1, passed: true, issues: 0 },
      { kind: 'build-done', clean: true },
    ]);
  });

  it('a user pause, then stop: build stopped, and no done line', async () => {
    await lockFeature(SPEC_V1);
    const { events, onActivity } = collect();
    const holder: { controller?: BuildController } = {};
    let asked = false;
    const { controller } = await makeController(
      { writer: [{ text: IMPL_OK }], reviewer: [] },
      {
        onActivity,
        beforeJob: (name) => {
          if (name !== 'writer' || asked) return;
          asked = true;
          holder.controller?.pause();
        },
      },
    );
    holder.controller = controller;
    await controller.start();
    expect(await controller.resume('stop')).toEqual({
      kind: 'done',
      outcome: 'Stopped by the user',
    });
    expect(events.slice(-2)).toEqual([{ kind: 'paused', by: 'you' }, { kind: 'build-stopped' }]);
  });

  it('a spec-problem pause, then continue: paused for a spec problem, resumed, and the step again', async () => {
    await lockFeature(SPEC_V1);
    const { events, onActivity } = collect();
    const { controller } = await makeController(
      { writer: [{ text: IMPL_NEEDS }, { text: IMPL_OK }], reviewer: [{ text: REVIEW_PASS(1) }] },
      { onActivity },
    );
    expect(await controller.start()).toMatchObject({ kind: 'paused' });
    expect(events.at(-1)).toEqual({ kind: 'paused', by: 'spec-problem' });
    expect(await controller.resume('continue')).toEqual({ kind: 'done', outcome: 'Clean' });
    expect(events).toEqual([
      { kind: 'build-started' },
      { kind: 'implementation-started', mode: 1 },
      { kind: 'paused', by: 'spec-problem' },
      { kind: 'resumed' },
      { kind: 'implementation-started', mode: 1 },
      { kind: 'review-round-started', round: 1 },
      { kind: 'round-verdict', round: 1, passed: true, issues: 0 },
      { kind: 'build-done', clean: true },
    ]);
  });

  it('a spec revision: the revision number of the new revision starts', async () => {
    await lockFeature(SPEC_V1);
    await writeFile(folderPath('tasks.md'), '# Tasks\n');
    const { events, onActivity } = collect();
    const { controller } = await makeController(
      { writer: [{ text: IMPL_NEEDS }], reviewer: [] },
      { onActivity },
    );
    await controller.start();
    expect(await controller.resume('revise')).toEqual({ kind: 'awaiting-approval' });
    expect(events.slice(-2)).toEqual([
      { kind: 'paused', by: 'spec-problem' },
      { kind: 'revision-started', revision: 2 },
    ]);
  });

  it('a failed step: build failed, and no done line', async () => {
    await lockFeature(SPEC_V1);
    const { events, onActivity } = collect();
    const { controller } = await makeController(
      { writer: [{ text: BAD }, { text: BAD }], reviewer: [] },
      { onActivity },
    );
    expect((await controller.start()).kind).toBe('failed');
    expect(events.at(-1)).toEqual({ kind: 'build-failed' });
    expect(events.some((event) => event.kind === 'build-done')).toBe(false);
  });

  it('a change round: its number, the fixes, then the change review ends done clean', async () => {
    await lockFeature(SPEC_V1);
    const { events, onActivity } = collect();
    const { controller } = await makeController(
      {
        writer: [{ text: IMPL_OK }, { text: CHANGE_ANALYSIS }],
        reviewer: [{ text: REVIEW_PASS(1) }, { text: REVIEW_PASS('U1') }],
      },
      { onActivity },
    );
    await controller.start();
    expect(await controller.requestChanges(['rename the helper'])).toEqual({
      kind: 'done',
      outcome: 'Clean',
    });
    expect(events.slice(5)).toEqual([
      { kind: 'change-round-started', u: 1 },
      { kind: 'implementation-started', mode: 2 },
      { kind: 'build-done', clean: true },
    ]);
  });

  it('a sink that throws changes no outcome', async () => {
    await lockFeature(SPEC_V1);
    const { controller } = await makeController(
      { writer: [{ text: IMPL_OK }], reviewer: [{ text: REVIEW_PASS(1) }] },
      {
        onActivity: () => {
          throw new Error('sink down');
        },
      },
    );
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });
  });
});

describe('no git and no commit (AC7)', () => {
  it('the new modules neither import child_process nor run git', () => {
    for (const file of [
      'src/shared/build-reports.ts',
      'src/shared/build-docs.ts',
      'src/main/workflow/job-runner.ts',
      'src/main/workflow/build-loop.ts',
    ]) {
      const text = sourceText(file);
      expect(text, file).not.toMatch(/child_process/);
      expect(text, file).not.toMatch(/['"`]git['"`]/);
    }
  });

  it('a scripted git commit is denied and the loop leaves the repository alone', async () => {
    await lockFeature(SPEC_V1);
    const { controller, requests } = await makeController({
      writer: [
        {
          toolCalls: [
            { name: 'run_command', args: { program: 'git', args: ['commit', '-m', 'x'] } },
          ],
        },
        { text: IMPL_OK },
      ],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });
    const denied = writerRequests(requests)[1]?.messages.at(-1);
    expect(denied && 'content' in denied ? denied.content : '').toMatch(/^tool error: /);
  });
});

describe('the build loop on a temp git repo (AC3)', () => {
  /** Runs git in the test repo. Test setup and checks only; the app's git runs in src/main/git. */
  function git(args: string[]): string {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
  }

  it('makes no commit, and leaves the committed files and the index alone', async () => {
    git(['init', '-q', '-b', 'main']);
    git(['config', 'user.name', 'Test User']);
    git(['config', 'user.email', 'test@example.com']);
    git(['config', 'core.autocrlf', 'false']);
    git(['config', 'commit.gpgsign', 'false']);
    const hooks = join(root, 'no-hooks');
    await mkdir(hooks);
    git(['config', 'core.hooksPath', hooks]);
    await writeFile(join(root, 'README.md'), 'readme\n');
    git(['add', 'README.md']);
    git(['commit', '-q', '-m', 'init']);
    const log = git(['log', '--format=%H']);
    const readmeStatus = git(['status', '--porcelain', '--', 'README.md']);

    await lockFeature(SPEC_V1);
    const { controller } = await makeController({
      writer: [
        {
          toolCalls: [
            { name: 'run_command', args: { program: 'git', args: ['commit', '-m', 'x'] } },
          ],
        },
        { text: IMPL_OK },
      ],
      reviewer: [{ text: REVIEW_PASS(1) }],
    });
    expect(await controller.start()).toEqual({ kind: 'done', outcome: 'Clean' });

    expect(git(['log', '--format=%H'])).toBe(log);
    expect(git(['diff', '--cached', '--name-only'])).toBe('');
    expect(git(['status', '--porcelain', '--', 'README.md'])).toBe(readmeStatus);
  }, 20_000);
});

describe('purity of the controller module', () => {
  it('imports no Electron module and no Node module in the shared documents', () => {
    const text = sourceText('src/shared/build-docs.ts');
    expect(text).not.toMatch(/from 'electron'/);
    expect(text).not.toMatch(/from 'node:/);
  });
});
