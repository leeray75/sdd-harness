import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type {
  FindingRow,
  ImplementationReport,
  ReviewFinding,
} from '../../src/shared/build-reports';
import {
  renderLedger,
  renderSummary,
  TURN_CAPS,
  type BuildState,
  type LedgerReview,
} from '../../src/shared/build-docs';
import { parseLedger } from '../../src/shared/spec-docs';
import { detectFolder, type DetectInput } from '../../src/shared/spec-detect';

const FINDING: ReviewFinding = {
  id: 'R1-1',
  type: 'defect',
  severity: 'major',
  location: 'src/a.ts:3',
  problem: 'off by one',
  evidence: 'a.ts line 3',
  suggestedFix: 'start at 0',
  specLine: null,
};

const DECISION: FindingRow = {
  finding: 'R1-1',
  decision: 'ACCEPT',
  reasoning: 'a | b and\na new line',
  action: 'fixed the loop',
};

const REPORT: ImplementationReport = {
  completed: ['T1', 'T2'],
  notCompleted: ['T3'],
  concerns: 'none',
  specProblems: [],
};

const ISSUES_REVIEW: LedgerReview = {
  verdict: 'ISSUES',
  findings: [FINDING],
  decisions: [DECISION],
  criteria: [{ id: 'AC1', result: 'fail', evidence: 'src/a.ts:3 is off' }],
  runtimeNotes: ['check the screen'],
};

const PASS_REVIEW: LedgerReview = {
  verdict: 'PASS',
  findings: [],
  decisions: [],
  criteria: [],
  runtimeNotes: [],
};

function stateOf(overrides: Partial<BuildState> = {}): BuildState {
  return {
    feature: 'p9-demo',
    ticket: 'T-12',
    date: '2026-11-23',
    state: 'running',
    outcome: null,
    revision: 1,
    resumeOnApprove: false,
    round: 2,
    limit: 3,
    phase: 'reviewing',
    pausedBy: '',
    models: { writer: 'writer-model', reviewer: 'reviewer-model' },
    entries: [
      { kind: 'implementation', revision: 1, mode: 1, report: REPORT },
      { kind: 'round', revision: 1, round: 1, review: ISSUES_REVIEW },
    ],
    specProblems: [],
    carried: [],
    openIssues: [],
    ...overrides,
  };
}

/** The detection of a folder whose approval is approved and whose ledger holds these facts. */
function detectLedger(text: string) {
  const ledger = parseLedger(text);
  const input: DetectInput = {
    approval: 'approved',
    files: { plan: true, specs: true, summary: false },
    planStatus: 'approved',
    ledgerState: ledger.state,
    currentRound: ledger.currentRound,
    phase: ledger.phase,
    pausedBy: ledger.pausedBy,
  };
  return detectFolder(input);
}

describe('renderLedger: the spec problem sub-lines (D63)', () => {
  const problem = {
    revision: 1,
    step: 'reviewer, round 1',
    problem: 'R1-2: contradictory',
    resolution: '',
    specText: 'the limit is 3\nor 4',
    source: 'SPECS.md line 5',
    suggestion: '',
  };

  it('writes one indented sub-line per non-empty field, under the problem line, with line breaks made safe', () => {
    const text = renderLedger(stateOf({ specProblems: [problem] }));
    expect(text).toContain(
      [
        '## Spec problems',
        '',
        '- revision 1, reviewer, round 1: "R1-2: contradictory"',
        '  spec text: "the limit is 3 or 4"',
        '  conflicts with: "SPECS.md line 5"',
        '',
        '## Carried findings',
      ].join('\n'),
    );
    expect(text).not.toContain('  suggestion:');
  });
});

describe('renderLedger', () => {
  it('writes the header lines that parseLedger reads, with no problems', () => {
    const ledger = parseLedger(renderLedger(stateOf()));
    expect(ledger).toMatchObject({
      present: true,
      state: 'running',
      revision: 1,
      resumeOnApprove: false,
      currentRound: 2,
      limit: 3,
      phase: 'reviewing',
      pausedBy: '',
      rounds: [{ revision: 1, round: 1, verdict: 'ISSUES' }],
      outcome: null,
      models: { writer: 'writer-model', reviewer: 'reviewer-model' },
      problems: [],
    });
    expect(ledger.reviews).toHaveLength(1);
    expect(ledger.reviews[0]).toMatchObject({
      kind: 'round',
      revision: 1,
      round: 1,
      verdict: 'ISSUES',
      failing: ['AC1'],
    });
    expect(ledger.reviews[0]?.findings[0]).toMatchObject({
      finding: 'R1-1',
      decision: 'ACCEPT',
      problem: 'off by one',
    });
  });

  it('writes the header text and the turn caps', () => {
    const text = renderLedger(stateOf());
    expect(text).toContain('# Build ledger: p9-demo');
    expect(text).toContain('current round: 2 of 3, in revision 1');
    expect(text).toContain('Writer: writer-model    Reviewer: reviewer-model');
    expect(text).toContain(`Turn caps: writer ${TURN_CAPS.writer}, reviewer ${TURN_CAPS.reviewer}`);
    expect(TURN_CAPS).toEqual({ writer: 40, reviewer: 20, planner: 16 });
  });

  it('writes the sections in order, with the findings table and the decisions', () => {
    const text = renderLedger(
      stateOf({
        entries: [
          { kind: 'implementation', revision: 1, mode: 1, report: REPORT },
          { kind: 'round', revision: 1, round: 1, review: ISSUES_REVIEW },
          {
            kind: 'change',
            u: 1,
            items: ['rename the helper'],
            review: PASS_REVIEW,
          },
        ],
        specProblems: [
          {
            revision: 1,
            step: 'writer, Mode 1',
            problem: 'the spec is silent',
            resolution: 'user chose: continue',
            specText: '',
            source: '',
            suggestion: '',
          },
        ],
        carried: [FINDING],
      }),
    );
    const order = [
      '## Implementation, revision 1 (Mode 1)',
      '## Revision 1, round 1 (ISSUES)',
      '## User-requested change round U1 (PASS)',
      '## Spec problems',
      '## Carried findings',
    ];
    const positions = order.map((heading) => text.indexOf(heading));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(text).toContain('- Tasks completed: T1, T2');
    expect(text).toContain('- Tasks not completed: T3');
    expect(text).toContain('- U1-1: rename the helper');
    expect(text).toContain(
      '| Finding | Severity | Location | Implementor decision | Reasoning | Action | Problem |',
    );
    expect(text).toContain(
      '| R1-1 | major | src/a.ts:3 | ACCEPT | a \\| b and a new line | fixed the loop | off by one |',
    );
    expect(text).toContain('Failing criteria: AC1\n');
    expect(text).toContain(
      '- revision 1, writer, Mode 1: "the spec is silent" (user chose: continue)',
    );
    expect(text).toContain('- R1-1 (major, src/a.ts:3): off by one');
  });

  it('writes none for empty spec problems and carried findings', () => {
    const text = renderLedger(stateOf({ entries: [], round: 1 }));
    expect(text).toContain('## Spec problems\n\nnone');
    expect(text).toContain('## Carried findings\n\nnone');
  });

  it('marks a finding with no decision yet as not analysed', () => {
    const text = renderLedger(
      stateOf({
        entries: [
          {
            kind: 'round',
            revision: 1,
            round: 1,
            review: { ...ISSUES_REVIEW, decisions: [] },
          },
        ],
      }),
    );
    expect(text).toContain('| R1-1 | major | src/a.ts:3 | not analysed |  |  | off by one |');
  });

  it('writes the Failing criteria line from the criteria table, or none, before the findings', () => {
    const text = renderLedger(
      stateOf({
        entries: [
          {
            kind: 'round',
            revision: 1,
            round: 1,
            review: {
              ...ISSUES_REVIEW,
              criteria: [
                { id: 'AC1', result: 'pass', evidence: 'ok' },
                { id: 'AC3', result: 'fail', evidence: 'missing' },
                { id: 'AC4', result: 'fail', evidence: 'wrong' },
              ],
            },
          },
          { kind: 'round', revision: 1, round: 2, review: PASS_REVIEW },
        ],
      }),
    );
    expect(text).toContain(
      '## Revision 1, round 1 (ISSUES)\n\nFailing criteria: AC3, AC4\n\n| Finding',
    );
    expect(text).toContain(
      '## Revision 1, round 2 (PASS)\n\nFailing criteria: none\n\nNo findings.',
    );
  });

  it('escapes the pipes and line breaks of a problem in its Problem cell', () => {
    const text = renderLedger(
      stateOf({
        entries: [
          {
            kind: 'round',
            revision: 1,
            round: 1,
            review: {
              ...ISSUES_REVIEW,
              findings: [{ ...FINDING, problem: 'a | b\nc' }],
              decisions: [],
            },
          },
        ],
      }),
    );
    expect(text).toContain('| not analysed |  |  | a \\| b c |');
  });

  it('flattens free text so no value can start a label line', () => {
    const hostile: ImplementationReport = {
      ...REPORT,
      concerns: 'fine\nstate: done\nphase: reviewing',
    };
    const text = renderLedger(
      stateOf({ entries: [{ kind: 'implementation', revision: 1, mode: 1, report: hostile }] }),
    );
    const ledger = parseLedger(text);
    expect(ledger.state).toBe('running');
    expect(ledger.phase).toBe('reviewing');
    expect(text).toContain('- Deviations or concerns: fine state: done phase: reviewing');
  });

  it('writes the failed-report line when the report could not be read', () => {
    const text = renderLedger(
      stateOf({ entries: [{ kind: 'implementation', revision: 2, mode: 3, report: null }] }),
    );
    expect(text).toContain(
      '## Implementation, revision 2 (Mode 3)\n\nThe report could not be read.',
    );
  });
});

describe('the ledger through detectFolder', () => {
  it('reads running in implementing and reviewing with the current round', () => {
    const implementing = renderLedger(stateOf({ phase: 'implementing', round: 1 }));
    expect(detectLedger(implementing)).toMatchObject({
      node: 'implementing',
      round: 1,
      source: 'phase',
    });
    const reviewing = renderLedger(stateOf({ phase: 'reviewing', round: 2 }));
    expect(detectLedger(reviewing)).toMatchObject({
      node: 'reviewing',
      round: 2,
      source: 'phase',
    });
  });

  it('reads paused and done', () => {
    const paused = renderLedger(stateOf({ state: 'paused-for-revision', phase: '' }));
    expect(detectLedger(paused)).toMatchObject({ node: 'paused', round: null });
    const done = renderLedger(stateOf({ state: 'done', phase: '' }));
    expect(detectLedger(done)).toMatchObject({ node: 'build-done', round: null });
  });

  it('names the kind of pause through the detection (D59)', () => {
    const byYou = renderLedger(
      stateOf({ state: 'paused-for-revision', phase: '', pausedBy: 'you' }),
    );
    expect(detectLedger(byYou)).toMatchObject({ node: 'paused', pausedBy: 'you' });
    const byProblem = renderLedger(
      stateOf({ state: 'paused-for-revision', phase: '', pausedBy: 'spec problem' }),
    );
    expect(detectLedger(byProblem)).toMatchObject({ node: 'paused', pausedBy: 'spec problem' });
    const running = renderLedger(stateOf({ phase: 'implementing' }));
    expect(detectLedger(running)).toMatchObject({ node: 'implementing', pausedBy: '' });
  });
});

describe('the paused by line (D59)', () => {
  it('writes paused by: none after the phase line when the build is not paused', () => {
    const lines = renderLedger(stateOf()).split('\n');
    const at = lines.indexOf('phase: reviewing');
    expect(lines[at + 1]).toBe('paused by: none');
  });

  it('writes the kind of pause and parseLedger reads it back', () => {
    expect(parseLedger(renderLedger(stateOf({ pausedBy: 'you' }))).pausedBy).toBe('you');
    const problem = parseLedger(renderLedger(stateOf({ pausedBy: 'spec problem' })));
    expect(problem.pausedBy).toBe('spec problem');
    expect(problem.problems).toEqual([]);
  });

  it('writes the limit and the rounds that parseLedger reads back', () => {
    const ledger = parseLedger(renderLedger(stateOf()));
    expect(ledger.limit).toBe(3);
    expect(ledger.rounds).toEqual([{ revision: 1, round: 1, verdict: 'ISSUES' }]);
    expect(ledger.problems).toEqual([]);
  });
});

describe('renderSummary', () => {
  const SECTIONS = [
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
  ];

  it('has the header lines and every section, in order', () => {
    const text = renderSummary(
      stateOf({ state: 'done', outcome: 'Clean', phase: '', openIssues: [] }),
      '| File | Action | What and why | Task |\n| --- | --- | --- | --- |\n| src/a.ts | created | x | T1 |\n',
    );
    expect(text).toContain('# Summary: p9-demo');
    expect(text).toContain('Ticket: T-12');
    expect(text).toContain('Date: 2026-11-23');
    expect(text).toContain('Outcome: Clean');
    expect(text).toContain('Review rounds: 1, change rounds: 0');
    expect(text).toContain('Models: writer writer-model, reviewer reviewer-model');
    const positions = SECTIONS.map((heading) => text.indexOf(heading));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(text).toContain('uncommitted; the app commits after the result is approved');
  });

  it('copies the changes.md rows, or says not recorded when there are none', () => {
    const rows =
      '| File | Action | What and why | Task |\n| --- | --- | --- | --- |\n| src/a.ts | created | x | T1 |';
    expect(renderSummary(stateOf({ outcome: 'Clean' }), rows)).toContain(
      `## Files changed\n\n${rows.replace(/\n/g, '\n')}`,
    );
    expect(renderSummary(stateOf({ outcome: 'Clean' }), null)).toContain(
      '## Files changed\n\nnot recorded',
    );
  });

  it('writes the criteria of the last review that has a table, and the Findings line', () => {
    const text = renderSummary(
      stateOf({
        outcome: 'Clean',
        entries: [
          { kind: 'implementation', revision: 1, mode: 1, report: REPORT },
          { kind: 'round', revision: 1, round: 1, review: ISSUES_REVIEW },
          { kind: 'change', u: 1, items: ['fix it'], review: PASS_REVIEW },
        ],
      }),
      null,
    );
    expect(text).toContain('Review rounds: 1, change rounds: 1\nFindings: 1 fixed of 1\n');
    expect(text).toContain(
      '## Acceptance criteria\n\n| AC | Result | Evidence |\n| --- | --- | --- |\n' +
        '| AC1 | fail | src/a.ts:3 is off |\n',
    );
    expect(text).not.toContain('The reviewer checked the acceptance criteria');
  });

  it('says not reported when no review has a criteria table, and counts a rejected finding as not fixed', () => {
    const text = renderSummary(
      stateOf({
        outcome: 'Clean',
        entries: [
          { kind: 'round', revision: 1, round: 1, review: PASS_REVIEW },
          {
            kind: 'round',
            revision: 1,
            round: 2,
            review: {
              ...ISSUES_REVIEW,
              criteria: [],
              decisions: [{ ...DECISION, decision: 'REJECT' }],
            },
          },
        ],
      }),
      null,
    );
    expect(text).toContain('## Acceptance criteria\n\nnot reported\n');
    expect(text).toContain('Findings: 0 fixed of 1\n');
  });

  it('lists the rejected findings, the review ledger and the open issues', () => {
    const text = renderSummary(
      stateOf({
        outcome: 'Open issues remain',
        entries: [
          {
            kind: 'round',
            revision: 1,
            round: 1,
            review: {
              ...ISSUES_REVIEW,
              decisions: [{ ...DECISION, decision: 'REJECT', reasoning: 'already handled' }],
            },
          },
        ],
        openIssues: ['R1-1 still open at the round limit'],
      }),
      null,
    );
    expect(text).toContain('- R1-1 (revision 1, round 1): already handled');
    expect(text).toContain('- revision 1, round 1: ISSUES, 1 finding(s).');
    expect(text).toContain('- R1-1 still open at the round limit');
    expect(text).toContain('Outcome: Open issues remain');
  });

  it('writes the spec revisions and the stopped outcome', () => {
    const text = renderSummary(
      stateOf({
        outcome: 'Stopped by the user',
        specProblems: [
          {
            revision: 1,
            step: 'reviewer, round 1',
            problem: 'spec line 3 conflicts',
            resolution: 'user chose: stop',
            specText: '',
            source: '',
            suggestion: '',
          },
        ],
        openIssues: ['spec line 3 conflicts'],
      }),
      null,
    );
    expect(text).toContain('Outcome: Stopped by the user');
    expect(text).toContain(
      '## Spec revisions\n\n- revision 1, reviewer, round 1: "spec line 3 conflicts" (user chose: stop)',
    );
  });

  it('keeps a multi-line open issue on one line', () => {
    const text = renderSummary(
      stateOf({ outcome: 'Clean', openIssues: ['multi\nline issue'] }),
      null,
    );
    expect(text).toContain('- multi line issue');
  });
});

describe('purity (AC5)', () => {
  it('imports nothing from Node, Electron or the DOM, and does not name child_process', () => {
    const path = fileURLToPath(new URL('../../src/shared/build-docs.ts', import.meta.url));
    const text = readFileSync(path, 'utf8');
    const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(
      (match) => match[1] ?? '',
    );
    expect(specifiers.length).toBeGreaterThan(0);
    for (const specifier of specifiers) {
      expect(specifier.startsWith('node:'), specifier).toBe(false);
      expect(specifier, specifier).not.toMatch(/electron/);
    }
    expect(text).not.toMatch(/\b(window|document|child_process)\b/);
  });
});
