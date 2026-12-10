import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { FeatureDocs } from '../../src/shared/bridge';
import {
  renderLedger,
  type BuildState,
  type LedgerEntry,
  type LedgerReview,
} from '../../src/shared/build-docs';
import type { ReviewFinding } from '../../src/shared/build-reports';
import {
  buildTasksOf,
  buildTasksOfDocs,
  BUILD_TASK_TEXTS,
  type BuildTasksInput,
} from '../../src/shared/build-tasks';

// The Tasks panel's derivation (p7-tasks-panel, F5): every row state, the done rule (a tick or a listing needs a later
// review round of its revision), the paused reasons, Issue left, "up next", the counts and the facts. The ledgers are
// written with renderLedger, so the text is the one the build writes.

const TASKS = [
  '# Tasks: demo',
  '',
  '- [ ] **T1: First thing.** Do it.',
  '- [ ] **T2: Second thing.** Do it.',
  '- [ ] **T3: Third thing.** Do it.',
  '',
].join('\n');

function finding(id: string): ReviewFinding {
  return {
    id,
    type: 'defect',
    severity: 'major',
    location: `src/${id.toLowerCase()}.ts:1`,
    problem: `problem ${id}`,
    evidence: 'seen',
    suggestedFix: 'fix it',
    specLine: null,
  };
}

function review(verdict: 'PASS' | 'ISSUES', ids: string[] = []): LedgerReview {
  return {
    verdict,
    findings: ids.map(finding),
    decisions: [],
    criteria: [],
    runtimeNotes: [],
  };
}

function implementation(revision: number, completed: string[], mode: 1 | 3 = 1): LedgerEntry {
  return {
    kind: 'implementation',
    revision,
    mode,
    report: { completed, notCompleted: [], concerns: '', specProblems: [] },
  };
}

function round(revision: number, n: number, verdict: 'PASS' | 'ISSUES', ids: string[] = []) {
  return { kind: 'round' as const, revision, round: n, review: review(verdict, ids) };
}

interface LedgerOptions {
  state?: BuildState['state'];
  outcome?: BuildState['outcome'];
  revision?: number;
  round?: number;
  phase?: BuildState['phase'];
  pausedBy?: BuildState['pausedBy'];
  entries?: LedgerEntry[];
  specProblems?: BuildState['specProblems'];
}

/** A ledger as the build writes it, with the given header and sections. */
function ledgerOf(options: LedgerOptions = {}): string {
  return renderLedger({
    feature: 'demo',
    ticket: '',
    date: '2026-12-07',
    state: options.state ?? 'running',
    outcome: options.outcome ?? null,
    revision: options.revision ?? 1,
    resumeOnApprove: false,
    round: options.round ?? 1,
    limit: 3,
    phase: options.phase ?? 'implementing',
    pausedBy: options.pausedBy ?? '',
    models: { writer: 'writer model', reviewer: 'reviewer model' },
    entries: options.entries ?? [],
    specProblems: options.specProblems ?? [],
    carried: [],
    openIssues: [],
  });
}

function input(overrides: Partial<BuildTasksInput>): BuildTasksInput {
  return {
    tasksText: TASKS,
    ledgerText: null,
    outcome: null,
    openIssues: [],
    proposed: [],
    ...overrides,
  };
}

/** The state of each row, by id (or title for a row without one), in order. */
function statesOf(result: ReturnType<typeof buildTasksOf>): string[] {
  return result.rows.map((row) => `${row.id || row.title}:${row.state}`);
}

describe('buildTasksOf: without a ledger', () => {
  it('shows every task to do and nothing done, with no facts', () => {
    const result = buildTasksOf(input({}));
    expect(statesOf(result)).toEqual(['T1:todo', 'T2:todo', 'T3:todo']);
    expect(result).toMatchObject({ done: 0, total: 3, rounds: null, specVersion: null });
    // Nothing is Now, so the first open row says up next.
    expect(result.rows.map((row) => row.upNext)).toEqual([true, false, false]);
  });

  it('does not count a tick as done without a ledger', () => {
    const result = buildTasksOf(
      input({ tasksText: '- [x] **T1: First.** Done.\n- [ ] **T2: B.**' }),
    );
    expect(statesOf(result)).toEqual(['T1:todo', 'T2:todo']);
    expect(result.done).toBe(0);
  });

  it('reads no tasks when tasks.md is absent', () => {
    const result = buildTasksOf(input({ tasksText: null }));
    expect(result).toMatchObject({ rows: [], done: 0, total: 0 });
  });
});

describe('buildTasksOf: the Now row and its worker', () => {
  it('makes the first undone task Now, names the writer while implementing, and says up next after it', () => {
    const ledgerText = ledgerOf({ entries: [implementation(1, ['T1'])] });
    const result = buildTasksOf(input({ ledgerText }));
    expect(statesOf(result)).toEqual(['T1:now', 'T2:todo', 'T3:todo']);
    expect(result.rows[0]?.note).toBe(BUILD_TASK_TEXTS.writer);
    expect(result.rows.map((row) => row.upNext)).toEqual([false, true, false]);
  });

  it('names the reviewer while reviewing', () => {
    const ledgerText = ledgerOf({ phase: 'reviewing', entries: [implementation(1, ['T1'])] });
    const result = buildTasksOf(input({ ledgerText }));
    expect(result.rows[0]?.note).toBe(BUILD_TASK_TEXTS.reviewer);
  });

  it('gives no worker line when the phase is empty', () => {
    const result = buildTasksOf(input({ ledgerText: ledgerOf({ phase: '' }) }));
    expect(result.rows[0]).toMatchObject({ state: 'now', note: null });
  });
});

describe('buildTasksOf: the done rule (F5)', () => {
  it('does not mark a listed task done without a later round', () => {
    const ledgerText = ledgerOf({ entries: [implementation(1, ['T1'])] });
    const result = buildTasksOf(input({ ledgerText, tasksText: '- [x] **T1: First.** Done.\n' }));
    expect(result.rows[0]).toMatchObject({ state: 'now', confirmedBy: null });
    expect(result.done).toBe(0);
  });

  it('keeps a ticked task not done until a round of its revision follows', () => {
    const ledgerText = ledgerOf({ entries: [implementation(1, ['T1'])] });
    const result = buildTasksOf(
      input({ ledgerText, tasksText: '- [x] **T1: First.** Done.\n- [ ] **T2: B.**' }),
    );
    expect(result.rows[0]?.state).toBe('now');
    expect(result.done).toBe(0);
  });

  it('marks the task done with the first round after it, whatever the verdict', () => {
    const ledgerText = ledgerOf({
      entries: [implementation(1, ['T1']), round(1, 1, 'ISSUES', ['F1'])],
    });
    const result = buildTasksOf(input({ ledgerText }));
    expect(statesOf(result)).toEqual(['T1:done', 'T2:now', 'T3:todo']);
    expect(result.rows[0]?.confirmedBy).toBe('round 1');
    expect(result.done).toBe(1);
  });

  it('counts a task ticked without a listing once a round of its revision follows', () => {
    const tasksText = '- [x] **T1: First.** Done.\n- [ ] **T2: B.**';
    const before = buildTasksOf(
      input({ tasksText, ledgerText: ledgerOf({ entries: [implementation(1, ['T2'])] }) }),
    );
    expect(before.rows[0]?.state).toBe('now');
    const after = buildTasksOf(
      input({
        tasksText,
        ledgerText: ledgerOf({
          entries: [implementation(1, ['T2']), round(1, 1, 'PASS')],
        }),
      }),
    );
    expect(after.rows[0]).toMatchObject({ state: 'done', confirmedBy: 'round 1' });
  });

  it('counts a task listed without a tick', () => {
    const ledgerText = ledgerOf({ entries: [implementation(1, ['T1']), round(1, 1, 'PASS')] });
    const result = buildTasksOf(input({ ledgerText }));
    expect(result.rows[0]).toMatchObject({ state: 'done', confirmedBy: 'round 1' });
  });

  it('waits for the next round after a Mode 2 fix ticks a task', () => {
    const fixing = ledgerOf({
      entries: [
        implementation(1, ['T1']),
        round(1, 1, 'ISSUES', ['F1']),
        implementation(1, ['T2']),
      ],
    });
    const waiting = buildTasksOf(input({ ledgerText: fixing }));
    expect(statesOf(waiting)).toEqual(['T1:done', 'T2:now', 'T3:todo']);

    const confirmed = buildTasksOf(
      input({
        ledgerText: ledgerOf({
          entries: [
            implementation(1, ['T1']),
            round(1, 1, 'ISSUES', ['F1']),
            implementation(1, ['T2']),
            round(1, 2, 'PASS'),
          ],
          round: 2,
        }),
      }),
    );
    expect(statesOf(confirmed)).toEqual(['T1:done', 'T2:done', 'T3:now']);
    expect(confirmed.rows[1]?.confirmedBy).toBe('round 2');
  });

  it('makes a task of a second revision wait for that revision round', () => {
    const entries: LedgerEntry[] = [
      implementation(1, ['T1', 'T2']),
      round(1, 1, 'ISSUES', ['F1']),
      implementation(2, ['T2'], 3),
    ];
    const waiting = buildTasksOf(input({ ledgerText: ledgerOf({ revision: 2, entries }) }));
    expect(statesOf(waiting)).toEqual(['T1:done', 'T2:now', 'T3:todo']);
    expect(waiting.rows[0]?.confirmedBy).toBe('round 1');

    const confirmed = buildTasksOf(
      input({
        ledgerText: ledgerOf({ revision: 2, entries: [...entries, round(2, 1, 'PASS')] }),
      }),
    );
    expect(confirmed.rows[1]).toMatchObject({ state: 'done', confirmedBy: 'round 1' });
  });

  it('confirms a task with a change round of the same revision', () => {
    const ledgerText = ledgerOf({
      entries: [
        implementation(1, ['T1']),
        {
          kind: 'change',
          u: 1,
          items: ['Rename the button.'],
          review: review('PASS'),
        },
      ],
    });
    const result = buildTasksOf(input({ ledgerText }));
    expect(result.rows[0]).toMatchObject({ state: 'done', confirmedBy: 'change round U1' });
  });
});

describe('buildTasksOf: paused', () => {
  it('shows the Now row as paused by the person, with the reason', () => {
    const ledgerText = ledgerOf({
      state: 'paused-for-revision',
      pausedBy: 'you',
      entries: [implementation(1, ['T1']), round(1, 1, 'ISSUES', ['F1'])],
    });
    const result = buildTasksOf(input({ ledgerText }));
    expect(result.rows[1]).toMatchObject({
      state: 'paused',
      note: BUILD_TASK_TEXTS.pausedByYou,
    });
    expect(result.rows[2]?.upNext).toBe(true);
  });

  it('gives the open spec problem text as the reason', () => {
    const ledgerText = ledgerOf({
      state: 'paused-for-revision',
      pausedBy: 'spec problem',
      specProblems: [
        {
          revision: 1,
          step: 'writer, Mode 1',
          problem: 'Old rule',
          resolution: 'Settled',
          specText: '',
          source: '',
          suggestion: '',
        },
        {
          revision: 1,
          step: 'writer, Mode 1',
          problem: 'The spec is wrong',
          resolution: '',
          specText: '',
          source: '',
          suggestion: '',
        },
      ],
      entries: [implementation(1, ['T1'])],
    });
    const result = buildTasksOf(input({ ledgerText }));
    expect(result.rows[0]).toMatchObject({ state: 'paused', note: 'The spec is wrong' });
  });

  it('falls back to the fixed text when every spec problem is settled', () => {
    const ledgerText = ledgerOf({
      state: 'paused-for-revision',
      pausedBy: 'spec problem',
      specProblems: [
        {
          revision: 1,
          step: 'writer, Mode 1',
          problem: 'Old',
          resolution: 'Done',
          specText: '',
          source: '',
          suggestion: '',
        },
      ],
      entries: [implementation(1, ['T1'])],
    });
    const result = buildTasksOf(input({ ledgerText }));
    expect(result.rows[0]).toMatchObject({
      state: 'paused',
      note: BUILD_TASK_TEXTS.pausedOnSpec,
    });
  });
});

describe('buildTasksOf: Issue left', () => {
  it('marks the undone tasks of a build that ended with open issues, with the first issue text', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      outcome: 'Open issues remain',
      entries: [implementation(1, ['T1']), round(1, 1, 'ISSUES', ['F1', 'F2'])],
    });
    const result = buildTasksOf(
      input({
        ledgerText,
        outcome: 'Open issues remain',
        openIssues: ['F1: problem F1', 'F2: problem F2'],
      }),
    );
    expect(statesOf(result)).toEqual(['T1:done', 'T2:issue', 'T3:issue']);
    expect(result.rows[1]?.note).toBe('F1: problem F1');
    expect(result.issuesLeft).toBe(2);
    expect(result.rows.some((row) => row.upNext)).toBe(false);
  });

  it('falls back to the last review finding when the summary gives no text', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      outcome: 'Open issues remain',
      entries: [implementation(1, ['T1']), round(1, 1, 'ISSUES', ['F1'])],
    });
    const result = buildTasksOf(input({ ledgerText, outcome: 'Open issues remain' }));
    expect(result.rows[1]).toMatchObject({ state: 'issue', note: 'F1 at src/f1.ts:1' });
    expect(result.issuesLeft).toBe(1);
  });

  it('gives To do rows, not Issue left, when the build was stopped by the user', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      outcome: 'Stopped by the user',
      entries: [implementation(1, ['T1'])],
    });
    const result = buildTasksOf(input({ ledgerText, outcome: 'Stopped by the user' }));
    expect(statesOf(result)).toEqual(['T1:todo', 'T2:todo', 'T3:todo']);
  });

  it('says up next on the first open row when nothing is Now', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      outcome: 'Clean',
      entries: [implementation(1, ['T1']), round(1, 1, 'PASS')],
    });
    const result = buildTasksOf(input({ ledgerText, outcome: 'Clean' }));
    expect(statesOf(result)).toEqual(['T1:done', 'T2:todo', 'T3:todo']);
    expect(result.rows.map((row) => row.upNext)).toEqual([false, true, false]);
  });
});

describe('buildTasksOf: Proposed rows, counts and facts', () => {
  it('adds proposed rows after the tasks without counting them', () => {
    const result = buildTasksOf(input({ proposed: ['Add a guard'] }));
    expect(result.rows.at(-1)).toMatchObject({ id: '', title: 'Add a guard', state: 'proposed' });
    expect(result.total).toBe(3);
  });

  it('counts only reviewer-confirmed tasks, below the tick count', () => {
    const ledgerText = ledgerOf({
      entries: [implementation(1, ['T1', 'T2']), round(1, 1, 'PASS'), implementation(1, ['T3'])],
    });
    const result = buildTasksOf(
      input({ ledgerText, tasksText: '- [x] **T1: A.**\n- [x] **T2: B.**\n- [x] **T3: C.**\n' }),
    );
    expect(result).toMatchObject({ done: 2, total: 3 });
    expect(statesOf(result)).toEqual(['T1:done', 'T2:done', 'T3:now']);
  });

  it('gives the round, its limit and the spec version the ledger holds', () => {
    const ledgerText = ledgerOf({ revision: 1, round: 2, entries: [implementation(1, ['T1'])] });
    const result = buildTasksOf(input({ ledgerText }));
    expect(result.rounds).toEqual({ current: 2, limit: 3 });
    expect(result.specVersion).toBe(2);
  });

  it('counts a ticked row without an id once a round of its revision follows', () => {
    const result = buildTasksOf(
      input({
        tasksText: '- [x] Plain task\n',
        ledgerText: ledgerOf({ entries: [implementation(1, []), round(1, 1, 'PASS')] }),
      }),
    );
    expect(result.rows[0]).toMatchObject({ id: '', state: 'done' });
  });
});

describe('buildTasksOf: the ledger with a Problem column (p7-rounds-agents-issues, AC4)', () => {
  it('gives the same rows from the new findings table as from the same table without its Problem column', () => {
    const entries: LedgerEntry[] = [
      implementation(1, ['T1']),
      { kind: 'round', revision: 1, round: 1, review: review('ISSUES', ['R1-1']) },
    ];
    const newText = ledgerOf({ entries, round: 2, phase: 'reviewing' });
    // The same ledger with the Problem column cut from each row: the shape the older ledgers have.
    const oldText = newText
      .split('\n')
      .map((text) => (text.startsWith('|') ? text.replace(/ \| [^|]*\|$/, ' |') : text))
      .join('\n');
    expect(newText).toContain('| Problem |');
    expect(oldText).not.toContain('| Problem |');
    const fresh = buildTasksOf(input({ ledgerText: newText }));
    const old = buildTasksOf(input({ ledgerText: oldText }));
    expect(fresh.rows).toEqual(old.rows);
    expect(fresh.issuesLeft).toBe(old.issuesLeft);
    expect(fresh.issuesLeft).toBe(1);
  });

  it('derives the Tasks panel from the plugin-written p7-tasks-panel ledger (an old ledger) without throwing', () => {
    const ledgerText = readFileSync(
      fileURLToPath(new URL('../../docs/specs/p7-tasks-panel/build-ledger.md', import.meta.url)),
      'utf8',
    );
    const result = buildTasksOf(input({ ledgerText, tasksText: TASKS }));
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.specVersion).not.toBeNull();
  });
});

describe('buildTasksOfDocs: the documents read as main gives it', () => {
  function docsOf(tasksText: string | null, ledgerText: string | null, summary: string | null) {
    return {
      files: {
        'tasks.md': { text: tasksText },
        'SUMMARY.md': { text: summary },
      },
      build: {
        ledgerText,
        ledger: { outcome: summary === null ? null : 'Open issues remain' },
      },
    } as unknown as FeatureDocs;
  }

  it('gives the same rows as buildTasksOf, with the summary open issues as the issue text', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      outcome: 'Open issues remain',
      entries: [implementation(1, ['T1']), round(1, 1, 'ISSUES', ['F1'])],
    });
    const summary =
      '# Summary: demo\n\nOutcome: Open issues remain\n\n## Open issues\n\n- F1: problem F1\n';
    const result = buildTasksOfDocs(docsOf(TASKS, ledgerText, summary));
    expect(statesOf(result)).toEqual(['T1:done', 'T2:issue', 'T3:issue']);
    expect(result.rows[1]?.note).toBe('F1: problem F1');
  });

  it('reads nothing as done when the ledger and tasks.md are absent', () => {
    expect(buildTasksOfDocs(docsOf(null, null, null))).toMatchObject({ rows: [], done: 0 });
  });
});
