import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { LineCount } from '../../src/shared/bridge';
import {
  renderLedger,
  type BuildState,
  type LedgerEntry,
  type LedgerReview,
} from '../../src/shared/build-docs';
import {
  buildMainOf,
  changedPathsOf,
  filesOf,
  TOOL_LABELS,
  type BuildMainInput,
} from '../../src/shared/build-main';
import type { CriterionResult, FindingRow, ReviewFinding } from '../../src/shared/build-reports';
import { BASE_TOOLS } from '../../src/shared/jobs';

// The Builds page's main column derivation (p7-rounds-agents-issues, AC1 to AC3, AC5). The ledgers are written with
// renderLedger, so the text is the one the build writes; an old ledger is written by hand in the six-column form.

function finding(
  id: string,
  problem = `problem ${id}`,
  location = `src/${id.toLowerCase()}.ts:1`,
): ReviewFinding {
  return {
    id,
    type: 'defect',
    severity: 'major',
    location,
    problem,
    evidence: 'seen',
    suggestedFix: 'fix it',
    specLine: null,
  };
}

function decision(id: string, value: FindingRow['decision']): FindingRow {
  return { finding: id, decision: value, reasoning: 'because', action: 'done' };
}

function review(
  verdict: 'PASS' | 'ISSUES',
  findings: ReviewFinding[] = [],
  decisions: FindingRow[] = [],
  criteria: CriterionResult[] = [],
): LedgerReview {
  return { verdict, findings, decisions, criteria, runtimeNotes: [] };
}

function round(revision: number, n: number, value: LedgerReview): LedgerEntry {
  return { kind: 'round', revision, round: n, review: value };
}

interface LedgerOptions {
  state?: BuildState['state'];
  phase?: BuildState['phase'];
  round?: number;
  revision?: number;
  entries?: LedgerEntry[];
  models?: BuildState['models'];
}

function ledgerOf(options: LedgerOptions = {}): string {
  return renderLedger({
    feature: 'demo',
    ticket: '',
    date: '2026-12-07',
    state: options.state ?? 'running',
    outcome: null,
    revision: options.revision ?? 1,
    resumeOnApprove: false,
    round: options.round ?? 1,
    limit: 3,
    phase: options.phase ?? 'implementing',
    pausedBy: '',
    models: options.models ?? {
      writer: 'Qwen3 Coder 30B · gpu-box',
      reviewer: 'Claude Sonnet 5.5',
    },
    entries: options.entries ?? [],
    specProblems: [],
    carried: [],
    openIssues: [],
  });
}

function inputOf(overrides: Partial<BuildMainInput> = {}): BuildMainInput {
  return {
    ledgerText: null,
    changesText: null,
    feature: 'demo',
    lineCounts: null,
    ...overrides,
  };
}

const ALLOWED_WRITER = [
  'read files',
  'list files',
  'search files',
  'write files',
  'edit files',
  'run commands',
];

describe('the round cards (AC1)', () => {
  it('shows a finished round with its verdict and finding count, the live round, and the later rounds as dashed', () => {
    const ledgerText = ledgerOf({
      state: 'running',
      phase: 'reviewing',
      round: 2,
      entries: [round(1, 1, review('ISSUES', [finding('R1-1'), finding('R1-2')], []))],
    });
    const { rounds } = buildMainOf(inputOf({ ledgerText }));
    expect(rounds.heading).toBe('up to 3; the app stops at 3');
    expect(rounds.cards).toEqual([
      {
        round: 1,
        state: 'finished',
        title: 'Round 1',
        line: 'Found issues · 2 findings',
        phase: null,
      },
      {
        round: 2,
        state: 'live',
        title: 'Round 2 · now',
        line: 'Reviewer is checking it',
        phase: 'reviewing code',
      },
      {
        round: 3,
        state: 'later',
        title: 'Round 3',
        line: 'Runs only if round 2 finds issues.',
        phase: null,
      },
    ]);
  });

  it('shows a passed round with no findings and dashed cards for the rounds after it', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      phase: '',
      round: 1,
      entries: [round(1, 1, review('PASS'))],
    });
    const { rounds } = buildMainOf(inputOf({ ledgerText }));
    expect(rounds.cards.map((card) => [card.state, card.line])).toEqual([
      ['finished', 'Passed · 0 findings'],
      ['later', 'Runs only if round 1 finds issues.'],
      ['later', 'Runs only if round 2 finds issues.'],
    ]);
    expect(rounds.cards.some((card) => card.state === 'live')).toBe(false);
  });

  it('shows no live card before the writer has finished, and round 1 as waiting on the code', () => {
    const ledgerText = ledgerOf({ state: 'running', phase: 'implementing', round: 0, entries: [] });
    const { rounds } = buildMainOf(inputOf({ ledgerText }));
    expect(rounds.cards.map((card) => [card.state, card.line])).toEqual([
      ['later', 'Runs after the code is written.'],
      ['later', 'Runs only if round 1 finds issues.'],
      ['later', 'Runs only if round 2 finds issues.'],
    ]);
  });

  it('gives the rounds of the second revision only, not those of the first', () => {
    const ledgerText = ledgerOf({
      state: 'running',
      phase: 'reviewing',
      revision: 2,
      round: 2,
      entries: [
        round(1, 1, review('ISSUES', [finding('R1-1')])),
        round(2, 1, review('ISSUES', [finding('R2-1'), finding('R2-2')])),
      ],
    });
    const { rounds } = buildMainOf(inputOf({ ledgerText }));
    expect(rounds.cards.map((card) => [card.round, card.state, card.line])).toEqual([
      [1, 'finished', 'Found issues · 2 findings'],
      [2, 'live', 'Reviewer is checking it'],
      [3, 'later', 'Runs only if round 2 finds issues.'],
    ]);
  });

  it('has no heading when the ledger gives no limit, and shows the rounds it has', () => {
    const { rounds } = buildMainOf(inputOf({ ledgerText: null }));
    expect(rounds.heading).toBeNull();
    expect(rounds.cards).toEqual([]);
  });
});

describe('the agent cards (AC2)', () => {
  it('shows the writer as writing while implementing, and the reviewer as waiting', () => {
    const { agents } = buildMainOf(inputOf({ ledgerText: ledgerOf({ phase: 'implementing' }) }));
    expect(agents.map((agent) => [agent.job, agent.title, agent.status])).toEqual([
      ['writer', 'Writes code', 'writing'],
      ['reviewer', 'Reviews code', 'waiting'],
      ['reader', 'Reads big files', 'idle'],
    ]);
    expect(agents[0]?.model).toBe('Qwen3 Coder 30B · gpu-box');
    expect(agents[1]?.model).toBe('Claude Sonnet 5.5');
  });

  it('shows the reviewer as checking while reviewing, and the writer as waiting', () => {
    const { agents } = buildMainOf(
      inputOf({ ledgerText: ledgerOf({ phase: 'reviewing', round: 1 }) }),
    );
    expect(agents[0]?.status).toBe('waiting');
    expect(agents[1]?.status).toBe('checking');
  });

  it('shows idle for the writer and the reviewer when the build is not running', () => {
    for (const state of ['paused-for-revision', 'done'] as const) {
      const { agents } = buildMainOf(
        inputOf({ ledgerText: ledgerOf({ state, phase: state === 'done' ? '' : 'reviewing' }) }),
      );
      expect(agents.map((agent) => agent.status)).toEqual(['idle', 'idle', 'idle']);
    }
  });

  it('shows the reader as not used and idle, and a model the ledger does not give as not recorded', () => {
    const { agents } = buildMainOf(
      inputOf({ ledgerText: ledgerOf({ models: { writer: '', reviewer: '' } }) }),
    );
    expect(agents[0]?.model).toBe('not recorded');
    expect(agents[1]?.model).toBe('not recorded');
    expect(agents[2]?.model).toBe('not used');
    expect(agents[2]?.status).toBe('idle');
  });

  it('gives each job its allowed tools from the base set, and the denied chips', () => {
    const { agents } = buildMainOf(inputOf({ ledgerText: ledgerOf() }));
    expect(agents[0]?.allowed).toEqual(ALLOWED_WRITER);
    expect(agents[0]?.denied).toEqual(['no spec edits', 'no git', 'no network']);
    expect(agents[1]?.allowed).toEqual([
      'read files',
      'list files',
      'search files',
      'run commands',
    ]);
    expect(agents[1]?.denied).toEqual(['no spec edits', 'no git', 'no network', 'no edits']);
    expect(agents[2]?.allowed).toEqual(['read files', 'list files', 'search files', 'read ticket']);
    expect(agents[2]?.denied).toEqual(['no spec edits', 'no git', 'no network', 'no edits']);
  });

  it('leaves a removed tool out of the allowed chips, and keeps the base set for the other jobs', () => {
    const { agents } = buildMainOf(
      inputOf({
        ledgerText: ledgerOf(),
        tightening: { remove: { writer: ['run_command'] } },
      }),
    );
    expect(agents[0]?.allowed).toEqual(ALLOWED_WRITER.filter((label) => label !== 'run commands'));
    expect(agents[0]?.allowed).not.toContain(TOOL_LABELS.run_command);
    expect(agents[1]?.allowed).toContain('run commands');
    expect(agents[0]?.denied).toEqual(['no spec edits', 'no git', 'no network']);
  });

  it('labels every base tool, so no chip is an internal name', () => {
    for (const tools of Object.values(BASE_TOOLS)) {
      for (const tool of tools) expect(TOOL_LABELS[tool]).toMatch(/^[a-z ]+$/);
    }
  });
});

describe('the issues table (AC3)', () => {
  it('shows a rejected finding as rejected', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      phase: '',
      entries: [
        round(
          1,
          1,
          review('ISSUES', [finding('R1-1', 'breaks AC2')], [decision('R1-1', 'REJECT')]),
        ),
      ],
    });
    const { issues } = buildMainOf(inputOf({ ledgerText }));
    expect(issues).toEqual([
      {
        id: 'R1-1',
        issue: 'breaks AC2',
        criterion: 'AC2',
        where: 'src/r1-1.ts:1',
        status: 'rejected',
        statusKind: 'rejected',
      },
    ]);
  });

  it('shows an accepted finding as fixed in the next round when that round does not raise it', () => {
    const ledgerText = ledgerOf({
      state: 'running',
      phase: 'implementing',
      round: 2,
      entries: [
        round(1, 1, review('ISSUES', [finding('R1-1')], [decision('R1-1', 'ACCEPT')])),
        round(1, 2, review('ISSUES', [finding('R1-2')], [decision('R1-2', 'ACCEPT')])),
      ],
    });
    const { issues } = buildMainOf(inputOf({ ledgerText }));
    expect(issues.map((row) => [row.id, row.status, row.statusKind])).toEqual([
      ['R1-1', 'fixed in round 2', 'fixed'],
      ['R1-2', 'open', 'open'],
    ]);
  });

  it('shows an accepted finding as checking while the next round is live', () => {
    const ledgerText = ledgerOf({
      state: 'running',
      phase: 'reviewing',
      round: 2,
      entries: [round(1, 1, review('ISSUES', [finding('R1-1')], [decision('R1-1', 'ACCEPT')]))],
    });
    const { issues } = buildMainOf(inputOf({ ledgerText }));
    expect(issues[0]).toMatchObject({ status: 'checking', statusKind: 'checking' });
  });

  it('shows an accepted finding as open once the build ended without the next round', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      phase: '',
      entries: [round(1, 1, review('ISSUES', [finding('R1-1')], [decision('R1-1', 'ACCEPT')]))],
    });
    const { issues } = buildMainOf(inputOf({ ledgerText }));
    expect(issues[0]).toMatchObject({ status: 'open', statusKind: 'open' });
  });

  it('shows a finding the writer has not analysed yet as open', () => {
    const ledgerText = ledgerOf({
      state: 'running',
      phase: 'implementing',
      entries: [round(1, 1, review('ISSUES', [finding('R1-1')]))],
    });
    const { issues } = buildMainOf(inputOf({ ledgerText }));
    expect(issues[0]).toMatchObject({ status: 'open', statusKind: 'open' });
  });

  it('shows a finding raised again once, with its latest state', () => {
    const ledgerText = ledgerOf({
      state: 'done',
      phase: '',
      round: 3,
      entries: [
        round(
          1,
          1,
          review('ISSUES', [finding('R1-1', 'first text')], [decision('R1-1', 'ACCEPT')]),
        ),
        round(
          1,
          2,
          review('ISSUES', [finding('R1-1', 'second text')], [decision('R1-1', 'ACCEPT')]),
        ),
        round(1, 3, review('PASS')),
      ],
    });
    const { issues } = buildMainOf(inputOf({ ledgerText }));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      id: 'R1-1',
      issue: 'second text',
      status: 'fixed in round 3',
      statusKind: 'fixed',
    });
  });

  it('shows a finding raised again in the next round as open when that round has not analysed it', () => {
    const ledgerText = ledgerOf({
      state: 'running',
      phase: 'implementing',
      round: 2,
      entries: [
        round(1, 1, review('ISSUES', [finding('R1-1')], [decision('R1-1', 'ACCEPT')])),
        round(1, 2, review('ISSUES', [finding('R1-1')])),
      ],
    });
    const { issues } = buildMainOf(inputOf({ ledgerText }));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ status: 'open', statusKind: 'open' });
  });

  it('reads the criterion from the AC ids in the problem, then from the failing criteria, then the dash', () => {
    const criteria: CriterionResult[] = [
      { id: 'AC3', result: 'fail', evidence: 'missing' },
      { id: 'AC4', result: 'fail', evidence: 'wrong' },
    ];
    const ledgerText = ledgerOf({
      state: 'done',
      phase: '',
      entries: [
        {
          kind: 'round',
          revision: 1,
          round: 1,
          review: review(
            'ISSUES',
            [
              finding('R1-1', 'off by one at AC2 and AC2 again'),
              finding('R1-2', 'a plain problem'),
              finding('R1-3', 'nothing named'),
            ],
            [],
            criteria,
          ),
        },
        { kind: 'round', revision: 1, round: 2, review: review('PASS') },
      ],
    });
    const { issues } = buildMainOf(inputOf({ ledgerText }));
    expect(issues.map((row) => row.criterion)).toEqual([
      'AC2',
      'see failing: AC3, AC4',
      'see failing: AC3, AC4',
    ]);
  });

  it('shows not recorded and the dash for an old ledger with no Problem column', () => {
    const oldLedger = `state: running
revision: 1
current round: 1 of 3, in revision 1
phase: implementing
Implementor: a1, haiku    Reviewer: a2, sonnet

## Revision 1, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | major | src/a.ts:3 | REJECT | not a defect | none |
`;
    const { issues, agents } = buildMainOf(inputOf({ ledgerText: oldLedger }));
    expect(issues).toEqual([
      {
        id: 'R1-1',
        issue: 'not recorded',
        criterion: '—',
        where: 'src/a.ts:3',
        status: 'rejected',
        statusKind: 'rejected',
      },
    ]);
    expect(agents[0]?.model).toBe('a1, haiku');
  });

  it('lists only the current revision, and no rows without a ledger', () => {
    const ledgerText = ledgerOf({
      revision: 2,
      round: 1,
      state: 'running',
      phase: 'implementing',
      entries: [
        round(1, 1, review('ISSUES', [finding('R1-9')], [decision('R1-9', 'REJECT')])),
        round(2, 1, review('ISSUES', [finding('R2-1')], [decision('R2-1', 'REJECT')])),
      ],
    });
    expect(buildMainOf(inputOf({ ledgerText })).issues.map((row) => row.id)).toEqual(['R2-1']);
    expect(buildMainOf(inputOf()).issues).toEqual([]);
  });
});

describe('the files changed (AC5)', () => {
  const CHANGES = `# Changes: demo

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| \`src/a.ts\` | created | the route | T1 |
| src/b.ts | edited | the menu | T2 |
| docs/specs/demo/tasks.md | edited | the tick | T1 |
`;

  it('lists the changes.md paths with their counts, and says it matches git', () => {
    const lineCounts: LineCount[] = [
      { path: 'src/a.ts', added: 38, removed: 0, binary: false },
      { path: 'src/b.ts', added: 22, removed: 3, binary: false },
      { path: 'docs/specs/demo/tasks.md', added: 4, removed: 1, binary: false },
    ];
    const files = filesOf(CHANGES, 'demo', lineCounts);
    expect(files.summary).toBe('2 files · +60 −3 · matches git');
    expect(files.matches).toBe(true);
    expect(files.rows).toEqual([
      { path: 'src/a.ts', added: 38, removed: 0, binary: false, flag: null },
      { path: 'src/b.ts', added: 22, removed: 3, binary: false, flag: null },
    ]);
  });

  it('flags a changes.md path that git does not show as not in git', () => {
    const files = filesOf(CHANGES, 'demo', [
      { path: 'src/b.ts', added: 22, removed: 3, binary: false },
    ]);
    expect(files.matches).toBe(false);
    expect(files.summary).toBe('2 files · +22 −3 · differs from git');
    expect(files.rows.find((row) => row.path === 'src/a.ts')).toMatchObject({
      added: null,
      flag: 'not in git',
    });
  });

  it('adds a path git shows that changes.md does not list, flagged not in changes.md', () => {
    const files = filesOf(CHANGES, 'demo', [
      { path: 'src/a.ts', added: 1, removed: 0, binary: false },
      { path: 'src/b.ts', added: 1, removed: 0, binary: false },
      { path: 'src/c.ts', added: 5, removed: 2, binary: false },
    ]);
    expect(files.matches).toBe(false);
    expect(files.rows.at(-1)).toEqual({
      path: 'src/c.ts',
      added: 5,
      removed: 2,
      binary: false,
      flag: 'not in changes.md',
    });
    expect(files.summary).toBe('3 files · +7 −2 · differs from git');
  });

  it('shows binary in place of the counts and leaves it out of the totals', () => {
    const files = filesOf(
      '| File | Action |\n| --- | --- |\n| src/img.png | created |\n| src/b.ts | edited |\n',
      'demo',
      [
        { path: 'src/img.png', added: 0, removed: 0, binary: true },
        { path: 'src/b.ts', added: 2, removed: 1, binary: false },
      ],
    );
    expect(files.rows[0]).toEqual({
      path: 'src/img.png',
      added: null,
      removed: null,
      binary: true,
      flag: null,
    });
    expect(files.summary).toBe('2 files · +2 −1 · matches git');
  });

  it('says not checked against git when the line counts are null', () => {
    const files = filesOf(CHANGES, 'demo', null);
    expect(files.matches).toBeNull();
    expect(files.summary).toBe('2 files · not checked against git');
    expect(files.rows.every((row) => row.flag === null && row.added === null)).toBe(true);
  });

  it('reads the changes.md paths, without the header, the separators or the feature docs', () => {
    expect(changedPathsOf(CHANGES)).toEqual(['src/a.ts', 'src/b.ts', 'docs/specs/demo/tasks.md']);
    expect(changedPathsOf(null)).toEqual([]);
    expect(changedPathsOf('| ./src\\c.ts | x |\n')).toEqual(['src/c.ts']);
  });

  it('leaves the lock state file out of the comparison, from git and from changes.md (G5, revision 1)', () => {
    const changes =
      '| File | Action |\n| --- | --- |\n| src/a.ts | created |\n| docs/specs/.sdd-state.json | edited |\n';
    const files = filesOf(changes, 'demo', [
      { path: 'src/a.ts', added: 2, removed: 0, binary: false },
      { path: 'docs/specs/.sdd-state.json', added: 7, removed: 0, binary: false },
    ]);
    expect(files.matches).toBe(true);
    expect(files.summary).toBe('1 file · +2 −0 · matches git');
    expect(files.rows.map((row) => row.path)).toEqual(['src/a.ts']);
    // Only the lock file in git: nothing is left to compare, and no "not in changes.md" flag.
    const onlyLock = filesOf(null, 'demo', [
      { path: 'docs/specs/.sdd-state.json', added: 7, removed: 0, binary: false },
    ]);
    expect(onlyLock.rows).toEqual([]);
    expect(onlyLock.matches).toBe(true);
  });

  it('gives a zero summary for a feature with no changes and no git counts', () => {
    expect(filesOf(null, 'demo', []).summary).toBe('0 files · +0 −0 · matches git');
  });
});

describe('the derivation is pure (G8)', () => {
  it('names no Node, Electron or DOM API', () => {
    const text = readFileSync(
      fileURLToPath(new URL('../../src/shared/build-main.ts', import.meta.url)),
      'utf8',
    );
    expect(text).not.toMatch(
      /from ['"]node:|require\(|from ['"]electron['"]|\bdocument\.|\bwindow\./,
    );
  });
});
