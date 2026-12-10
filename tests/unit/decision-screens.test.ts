import { describe, expect, it } from 'vitest';
import type { BuildStateResult, FeatureDocs } from '../../src/shared/bridge';
import {
  renderLedger,
  renderSummary,
  type BuildState,
  type LedgerEntry,
  type SpecProblem,
} from '../../src/shared/build-docs';
import { CHOICE_TEXTS } from '../../src/shared/choice-texts';
import {
  DECISION_TEXTS,
  decisionFactsOf,
  decisionScreenOf,
  lineChangeOf,
  proposedOf,
  type DecisionInput,
} from '../../src/shared/decision-screens';
import { parseLedger } from '../../src/shared/spec-docs';

// The decision screens' derivation (p7-decision-screens, G3). The documents are the real renderers' text, so the reader
// and the derivation see the same formats the app writes.

const SPEC_V1 =
  '# Spec\n\n## Goals\n\n- **G1:** the limit is 3\n\n## Acceptance criteria\n\n- **AC1:** y\n';
const SPEC_V2 =
  '# Spec\n\n## Goals\n\n- **G1:** the limit is 4\n\n## Acceptance criteria\n\n- **AC1:** y\n';
const TASKS_V1 = '# Tasks\n\n- [x] **T1 — The first.**\n- [ ] **T2 — The second.**\n';
const TASKS_V2 = `${TASKS_V1}- [ ] **T3 — The added one.**\n- [ ] no id here\n`;

const PROBLEM: SpecProblem = {
  revision: 1,
  step: 'reviewer, round 1',
  problem: 'R1-2: contradictory',
  resolution: '',
  specText: 'the limit is 3 or 4',
  source: 'SPECS.md line 5',
  suggestion: 'name one value',
};

function stateOf(over: Partial<BuildState> = {}): BuildState {
  return {
    feature: 'p9-demo',
    ticket: '',
    date: '2026-12-09',
    state: 'paused-for-revision',
    outcome: null,
    revision: 1,
    resumeOnApprove: false,
    round: 1,
    limit: 3,
    phase: 'reviewing',
    pausedBy: 'spec problem',
    models: { writer: 'w', reviewer: 'r' },
    entries: [],
    specProblems: [PROBLEM],
    carried: [],
    openIssues: [],
    ...over,
  };
}

const ISSUES_ROUND = (round: number, findings: number): LedgerEntry => ({
  kind: 'round',
  revision: 1,
  round,
  review: {
    verdict: 'ISSUES',
    findings: Array.from({ length: findings }, (_, at) => ({
      id: `R${round}-${at + 1}`,
      type: 'defect' as const,
      severity: 'major' as const,
      location: `src/a.ts:${at + 1}`,
      problem: `problem ${at + 1}`,
      evidence: '',
      suggestedFix: '',
      specLine: null,
    })),
    decisions: [],
    criteria: [
      { id: 'AC1', result: 'fail', evidence: 'x' },
      { id: 'AC2', result: 'pass', evidence: 'y' },
    ],
    runtimeNotes: [],
  },
});

function file(text: string | null) {
  return { state: text === null ? 'absent' : 'present', mtimeMs: 0, truncated: false, text };
}

/** The feature's documents as main reads them, built from the renderers' own text. */
function docsOf(
  state: Partial<BuildState>,
  options: {
    specs?: string | null;
    tasks?: string | null;
    ledgerText?: string;
    summary?: string | null;
  } = {},
): FeatureDocs {
  const full = stateOf(state);
  const ledgerText = options.ledgerText ?? renderLedger(full);
  const summary = options.summary === undefined ? renderSummary(full, null) : options.summary;
  return {
    feature: 'p9-demo',
    node: 'spec-approved',
    ledgerRunning: false,
    planApproved: true,
    tasks: { checked: 0, open: 0 },
    files: {
      'PLAN.md': file(null),
      'SPECS.md': file(options.specs === undefined ? SPEC_V1 : options.specs),
      'tasks.md': file(options.tasks === undefined ? TASKS_V1 : options.tasks),
      'SUBTASK.md': file(null),
      'SUMMARY.md': file(summary),
    },
    build: {
      ledger: parseLedger(ledgerText),
      ledgerText,
      changesText: null,
      tasks: { checked: 0, open: 0 },
      live: false,
      interrupted: false,
    },
    ship: null,
    branch: null,
    lineCounts: null,
  } as unknown as FeatureDocs;
}

function buildOf(over: Partial<BuildStateResult> = {}): BuildStateResult {
  return {
    live: true,
    hasController: true,
    pausedBy: 'spec problem',
    revisionsLeft: 2,
    pauseRequested: false,
    revisionBase: null,
    ...over,
  };
}

describe('which screen shows (G3)', () => {
  it('shows the spec-problem screen while the build is paused by a spec problem', () => {
    const input: DecisionInput = { docs: docsOf({}), build: buildOf() };
    expect(decisionScreenOf(input)).toBe('spec-problem');
  });

  it('shows it while a revision waits, with a copy held or with the ledger alone', () => {
    const waitingState = {
      state: 'paused-for-revision' as const,
      resumeOnApprove: true,
      revision: 2,
    };
    const withCopy = {
      docs: docsOf({ ...waitingState, pausedBy: '' }),
      build: buildOf({ pausedBy: null, revisionBase: { spec: SPEC_V1, tasks: TASKS_V1 } }),
    };
    expect(decisionScreenOf(withCopy)).toBe('spec-problem');
    const ledgerOnly = { docs: docsOf({ ...waitingState, pausedBy: '' }), build: null };
    expect(decisionScreenOf(ledgerOnly)).toBe('spec-problem');
  });

  it('shows the round-limit screen for a done build with open issues at the limit', () => {
    const state = {
      state: 'done' as const,
      pausedBy: '' as const,
      outcome: 'Open issues remain' as const,
    };
    const docs = docsOf({
      ...state,
      entries: [ISSUES_ROUND(1, 1), ISSUES_ROUND(2, 1), ISSUES_ROUND(3, 2)],
      openIssues: ['x'],
    });
    expect(decisionScreenOf({ docs, build: null })).toBe('round-limit');
  });

  it('gives null for a clean build, a change round last, a round below the limit, and a user pause', () => {
    const done = { state: 'done' as const, pausedBy: '' as const };
    const clean = docsOf({ ...done, outcome: 'Clean', entries: [ISSUES_ROUND(3, 1)] });
    expect(decisionScreenOf({ docs: clean, build: null })).toBeNull();

    const below = docsOf({ ...done, outcome: 'Open issues remain', entries: [ISSUES_ROUND(2, 1)] });
    expect(decisionScreenOf({ docs: below, build: null })).toBeNull();

    const change = docsOf({
      ...done,
      outcome: 'Open issues remain',
      entries: [
        ISSUES_ROUND(3, 1),
        {
          kind: 'change',
          u: 1,
          items: ['x'],
          review: (ISSUES_ROUND(3, 1) as Extract<LedgerEntry, { kind: 'round' }>).review,
        },
      ],
    });
    expect(decisionScreenOf({ docs: change, build: null })).toBeNull();

    const userPause = docsOf({ state: 'paused-for-revision', pausedBy: 'you' });
    expect(decisionScreenOf({ docs: userPause, build: buildOf({ pausedBy: 'you' }) })).toBeNull();
  });
});

describe('the spec-problem facts (G3)', () => {
  it('gives the problem, its step, and the two cards from the record', () => {
    const facts = decisionFactsOf({ docs: docsOf({}), build: buildOf() });
    expect(facts).toMatchObject({
      kind: 'spec-problem',
      problem: 'R1-2: contradictory',
      step: 'reviewer, round 1',
      specCard: 'the limit is 3 or 4',
      specFallback: false,
      sourceCard: 'SPECS.md line 5',
      sourceNamed: true,
      revisionWaiting: false,
    });
  });

  it('falls back to the problem text and the fixed "not named" text for empty fields', () => {
    const bare = { ...PROBLEM, specText: '', source: '', suggestion: '' };
    const facts = decisionFactsOf({ docs: docsOf({ specProblems: [bare] }), build: buildOf() });
    expect(facts).toMatchObject({
      specCard: 'R1-2: contradictory',
      specFallback: true,
      sourceCard: DECISION_TEXTS.notNamed,
      sourceNamed: false,
    });
  });

  it('gives the three choices in order, Revise recommended, and disables Revise at no revisions with its reason', () => {
    const facts = decisionFactsOf({ docs: docsOf({}), build: buildOf({ revisionsLeft: 0 }) });
    expect(facts?.kind === 'spec-problem' && facts.choices.map((c) => c.id)).toEqual([
      'revise',
      'continue',
      'stop',
    ]);
    if (facts?.kind !== 'spec-problem') throw new Error('expected the spec-problem facts');
    expect(facts.choices[0]).toMatchObject({
      recommended: true,
      enabled: false,
      reason: CHOICE_TEXTS.limit,
      title: CHOICE_TEXTS.cards.revise.title,
    });
    expect(facts.choices[1]).toMatchObject({
      enabled: true,
      reason: null,
      title: 'Continue as a deviation',
    });
    const open = decisionFactsOf({ docs: docsOf({}), build: buildOf({ revisionsLeft: 1 }) });
    expect(open?.kind === 'spec-problem' && open.choices[0]?.enabled).toBe(true);
  });

  it('shows the hint before Revise, or the drafted text when the record has no suggestion', () => {
    const hinted = decisionFactsOf({ docs: docsOf({}), build: buildOf() });
    expect(hinted?.kind === 'spec-problem' && hinted.suggestion).toEqual({
      kind: 'hint',
      text: 'name one value',
    });
    const bare = { ...PROBLEM, suggestion: '' };
    const drafted = decisionFactsOf({ docs: docsOf({ specProblems: [bare] }), build: buildOf() });
    expect(drafted?.kind === 'spec-problem' && drafted.suggestion).toEqual({
      kind: 'hint',
      text: 'Claude drafts the change after you choose Revise the spec.',
    });
  });

  it('shows the line diff of the current SPECS.md against the copy after Revise, with the proposed tasks', () => {
    const docs = docsOf(
      { state: 'paused-for-revision', resumeOnApprove: true, pausedBy: '', revision: 2 },
      { specs: SPEC_V2, tasks: TASKS_V2 },
    );
    const facts = decisionFactsOf({
      docs,
      build: buildOf({ pausedBy: null, revisionBase: { spec: SPEC_V1, tasks: TASKS_V1 } }),
    });
    if (facts?.kind !== 'spec-problem') throw new Error('expected the spec-problem facts');
    expect(facts.revisionWaiting).toBe(true);
    expect(facts.suggestion).toEqual({
      kind: 'diff',
      lines: [
        { kind: 'gap', text: '…' },
        { kind: 'context', text: '## Goals' },
        { kind: 'context', text: '' },
        { kind: 'removed', text: '- **G1:** the limit is 3' },
        { kind: 'added', text: '- **G1:** the limit is 4' },
        { kind: 'context', text: '' },
        { kind: 'context', text: '## Acceptance criteria' },
        { kind: 'gap', text: '…' },
      ],
    });
    expect(facts.proposed).toEqual([{ id: 'T3', title: 'The added one' }]);
  });

  it('shows the fixed text when the copy is missing while a revision waits', () => {
    const docs = docsOf({
      state: 'paused-for-revision',
      resumeOnApprove: true,
      pausedBy: '',
      revision: 2,
    });
    const facts = decisionFactsOf({ docs, build: buildOf({ pausedBy: null, revisionBase: null }) });
    expect(facts?.kind === 'spec-problem' && facts.suggestion).toEqual({
      kind: 'message',
      text: DECISION_TEXTS.noCopy,
    });
    expect(facts?.kind === 'spec-problem' && facts.proposed).toEqual([]);
  });
});

describe('the line change (D63)', () => {
  it('keeps two context lines around each change and makes one gap line for a longer run', () => {
    const before = 'a\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk';
    const after = 'a\nB\nc\nd\ne\nf\ng\nh\ni\nj\nk';
    expect(lineChangeOf(before, after)).toEqual({
      kind: 'diff',
      lines: [
        { kind: 'context', text: 'a' },
        { kind: 'removed', text: 'b' },
        { kind: 'added', text: 'B' },
        { kind: 'context', text: 'c' },
        { kind: 'context', text: 'd' },
        { kind: 'gap', text: '…' },
      ],
    });
  });

  it('reads "No change drafted yet." for equal texts, whatever their line endings', () => {
    expect(lineChangeOf('x\r\ny\r\n', 'x\ny')).toEqual({
      kind: 'message',
      text: DECISION_TEXTS.noChange,
    });
  });

  it('reads the fixed text when a text is over the line cap', () => {
    const big = 'x\n'.repeat(2001);
    expect(lineChangeOf(big, 'y')).toEqual({ kind: 'message', text: DECISION_TEXTS.tooLarge });
  });

  it('normalizes line endings in a diff', () => {
    expect(lineChangeOf('a\r\nb', 'a\nc')).toEqual({
      kind: 'diff',
      lines: [
        { kind: 'context', text: 'a' },
        { kind: 'removed', text: 'b' },
        { kind: 'added', text: 'c' },
      ],
    });
  });
});

describe('the proposed tasks (D63)', () => {
  it('lists the rows whose ids the copy lacks, and no row without an id', () => {
    expect(proposedOf(TASKS_V2, TASKS_V1)).toEqual([{ id: 'T3', title: 'The added one' }]);
    expect(proposedOf(TASKS_V1, TASKS_V1)).toEqual([]);
    expect(proposedOf(null, TASKS_V1)).toEqual([]);
  });
});

describe('the round-limit facts (G3)', () => {
  const limitState = {
    state: 'done' as const,
    pausedBy: '' as const,
    outcome: 'Open issues remain' as const,
  };

  it('gives the rounds used, the open issues and the failing criteria, with the three choices', () => {
    const docs = docsOf({ ...limitState, entries: [ISSUES_ROUND(3, 2)], openIssues: ['x'] });
    const facts = decisionFactsOf({ docs, build: null });
    expect(facts).toEqual({
      kind: 'round-limit',
      roundsUsed: 3,
      limit: 3,
      issuesLeft: 2,
      issues: [
        { id: 'R3-1', severity: 'major', location: 'src/a.ts:1', problem: 'problem 1' },
        { id: 'R3-2', severity: 'major', location: 'src/a.ts:2', problem: 'problem 2' },
      ],
      failing: ['AC1'],
      choices: [
        {
          id: 'ask-for-changes',
          title: 'Ask for changes',
          text: '',
          recommended: true,
          enabled: true,
          reason: null,
        },
        {
          id: 'approve-and-push',
          title: 'Approve & push',
          text: '',
          recommended: false,
          enabled: true,
          reason: null,
        },
        {
          id: 'not-yet',
          title: 'Not yet',
          text: '',
          recommended: false,
          enabled: true,
          reason: null,
        },
      ],
    });
  });

  it('gives no failing criteria for an old ledger with no Failing criteria line', () => {
    const state = stateOf({ ...limitState, entries: [ISSUES_ROUND(3, 1)] });
    const text = renderLedger(state).replace(/Failing criteria: .*\n\n/, '');
    const docs = docsOf({}, { ledgerText: text, summary: renderSummary(state, null) });
    const facts = decisionFactsOf({ docs, build: null });
    expect(facts?.kind === 'round-limit' && facts.failing).toEqual([]);
  });
});
