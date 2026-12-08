import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseLedger, parsePlan, parseSpecs, parseTasks } from '../../src/shared/spec-docs';

function fixture(path: string): string {
  return readFileSync(fileURLToPath(new URL(`../fixtures/${path}`, import.meta.url)), 'utf8');
}

describe('parsePlan (AC3)', () => {
  it('reads the Status value of a present PLAN.md', () => {
    expect(parsePlan('# Plan: x\nStatus: approved\nDate: 2026-11-22\n')).toEqual({
      present: true,
      status: 'approved',
      problems: [],
    });
  });

  it('reports a missing file as absent, with no problems', () => {
    expect(parsePlan(null)).toEqual({ present: false, status: '', problems: [] });
  });

  it('reports a malformed file: no Status line, or an empty one', () => {
    expect(parsePlan('# Plan: x\n').problems).toEqual(['no Status line']);
    const empty = parsePlan('Status:\n');
    expect(empty.present).toBe(true);
    expect(empty.problems).toEqual(['the Status line is empty']);
  });

  it('reads CRLF text and a byte order mark', () => {
    expect(parsePlan('# Plan: x\r\nStatus: draft\r\n').status).toBe('draft');
    expect(parsePlan(String.fromCharCode(0xfeff) + 'Status: approved\n').status).toBe('approved');
  });

  it('takes the first Status line', () => {
    expect(parsePlan('Status: draft\nStatus: approved\n').status).toBe('draft');
  });

  it('reads the plugin template as draft', () => {
    const template = fixture('sdd-plugin/templates/PLAN.md');
    expect(parsePlan(template)).toEqual({ present: true, status: 'draft', problems: [] });
  });
});

describe('parseSpecs (AC3)', () => {
  it('reads status and ticket from the frontmatter', () => {
    expect(parseSpecs('---\nstatus: done\nticket: ABC-1\n---\n\n# x\n')).toEqual({
      present: true,
      status: 'done',
      ticket: 'ABC-1',
      problems: [],
    });
  });

  it('gives an empty ticket when the line is empty, which is not a problem', () => {
    const parsed = parseSpecs('---\nstatus: draft\nticket:\n---\n');
    expect(parsed.ticket).toBe('');
    expect(parsed.problems).toEqual([]);
  });

  it('reports a missing file as absent', () => {
    expect(parseSpecs(null)).toEqual({ present: false, status: '', ticket: '', problems: [] });
  });

  it('reports a file with no frontmatter', () => {
    expect(parseSpecs('# x\n').problems).toEqual(['no frontmatter']);
  });

  it('reports unterminated frontmatter', () => {
    expect(parseSpecs('---\nstatus: draft\n# x\n').problems).toEqual(['unterminated frontmatter']);
  });

  it('reports a frontmatter with no status line', () => {
    expect(parseSpecs('---\nticket: x\n---\n').problems).toEqual(['no status in the frontmatter']);
  });

  it('reads CRLF text', () => {
    const parsed = parseSpecs('---\r\nstatus: done\r\nticket: T-2\r\n---\r\n# x\r\n');
    expect(parsed.status).toBe('done');
    expect(parsed.ticket).toBe('T-2');
    expect(parsed.problems).toEqual([]);
  });

  it('reads the plugin template as draft with no ticket', () => {
    expect(parseSpecs(fixture('sdd-plugin/templates/SPECS.md'))).toEqual({
      present: true,
      status: 'draft',
      ticket: '',
      problems: [],
    });
  });
});

describe('parseTasks (AC3)', () => {
  it('counts checked and open boxes the plugin way', () => {
    const text = '- [x] one\n- [ ] two\n  - [X] three\n- [ ] four\n';
    expect(parseTasks(text)).toEqual({ present: true, checked: 2, open: 2, problems: [] });
  });

  it('reports a missing file as absent', () => {
    expect(parseTasks(null)).toEqual({ present: false, checked: 0, open: 0, problems: [] });
  });

  it('reports a file with no checkbox lines', () => {
    expect(parseTasks('# Tasks\n\nnone yet\n').problems).toEqual(['no checkbox lines']);
  });

  it('counts CRLF text', () => {
    expect(parseTasks('- [x] a\r\n- [ ] b\r\n').checked).toBe(1);
  });
});

describe('parseLedger (AC3)', () => {
  it('reads every field of a finished ledger', () => {
    const ledger = `state: running
revision: 2
resume on approve: yes
current round: 3 of 3, in revision 2
phase: reviewing
`;
    expect(parseLedger(ledger)).toEqual({
      present: true,
      state: 'running',
      revision: 2,
      resumeOnApprove: true,
      currentRound: 3,
      limit: 3,
      phase: 'reviewing',
      pausedBy: '',
      rounds: [],
      outcome: null,
      models: { writer: '', reviewer: '' },
      reviews: [],
      problems: [],
    });
  });

  it('reads the limit, the paused by line, the round headings and the outcome', () => {
    const ledger = `state: paused-for-revision
revision: 1
resume on approve: yes
current round: 2 of 3, in revision 1
phase:
paused by: spec problem
Writer: m

## Implementation, revision 1 (Mode 1)

## Revision 1, round 1 (ISSUES)

No findings.

## Revision 1, round 2 (PASS)

No findings.

## Revision 2, round 1 (ISSUES)

No findings.

Outcome: Open issues remain
`;
    const parsed = parseLedger(ledger);
    expect(parsed.problems).toEqual([]);
    expect(parsed.limit).toBe(3);
    expect(parsed.pausedBy).toBe('spec problem');
    expect(parsed.rounds).toEqual([
      { revision: 1, round: 1, verdict: 'ISSUES' },
      { revision: 1, round: 2, verdict: 'PASS' },
      { revision: 2, round: 1, verdict: 'ISSUES' },
    ]);
    expect(parsed.outcome).toBe('Open issues remain');
  });

  it('reads paused by: you, and none as empty', () => {
    expect(parseLedger('state: running\npaused by: you\n').pausedBy).toBe('you');
    expect(parseLedger('state: running\npaused by: none\n').pausedBy).toBe('');
    expect(parseLedger('state: running\npaused by: none\n').problems).toEqual([]);
  });

  it('reports a malformed paused by and reads it as empty', () => {
    const parsed = parseLedger('state: running\npaused by: the writer\n');
    expect(parsed.pausedBy).toBe('');
    expect(parsed.problems).toEqual(['paused by is not you, spec problem or none']);
  });

  it('reads a limit that is not a number as absent, with a problem', () => {
    const parsed = parseLedger('state: running\ncurrent round: 1 of many, in revision 1\n');
    expect(parsed.limit).toBeNull();
    expect(parsed.currentRound).toBe(1);
    expect(parsed.problems).toEqual(['the round limit is not a number']);
  });

  it('reads no limit when the current round line has no of', () => {
    const parsed = parseLedger('state: running\ncurrent round: 1\n');
    expect(parsed.limit).toBeNull();
    expect(parsed.problems).toEqual([]);
  });

  it('reports an outcome that is not one of the three and reads it as null', () => {
    const parsed = parseLedger('state: done\nOutcome: Maybe\n');
    expect(parsed.outcome).toBeNull();
    expect(parsed.problems).toEqual(['the outcome is not one of the three outcomes']);
  });

  it('reads the vendored p3-state-machine ledger with no problems', () => {
    const parsed = parseLedger(fixture('sdd-plugin/specs/p3-state-machine/build-ledger.md'));
    expect(parsed.state).toBe('done');
    expect(parsed.revision).toBe(1);
    expect(parsed.currentRound).toBe(1);
    expect(parsed.phase).toBe('reviewing');
    expect(parsed.resumeOnApprove).toBe(false);
    expect(parsed.problems).toEqual([]);
  });

  it('reads an empty phase as the empty string, with no problem', () => {
    const parsed = parseLedger('state: running\nphase:\n');
    expect(parsed.phase).toBe('');
    expect(parsed.problems).toEqual([]);
  });

  it('reports a missing file as absent', () => {
    expect(parseLedger(null)).toEqual({
      present: false,
      state: '',
      revision: null,
      resumeOnApprove: false,
      currentRound: null,
      limit: null,
      phase: '',
      pausedBy: '',
      rounds: [],
      outcome: null,
      models: { writer: '', reviewer: '' },
      reviews: [],
      problems: [],
    });
  });

  it('reports a non-numeric revision and reads it as null', () => {
    const parsed = parseLedger('state: done\nrevision: x\n');
    expect(parsed.revision).toBeNull();
    expect(parsed.problems).toEqual(['the revision is not a number']);
  });

  it('reports an unknown phase word and reads it as empty', () => {
    const parsed = parseLedger('state: running\nphase: testing\n');
    expect(parsed.phase).toBe('');
    expect(parsed.problems).toEqual(['the phase is not implementing or reviewing']);
  });

  it('reports a resume value that is not yes or no', () => {
    const parsed = parseLedger('state: done\nresume on approve: maybe\n');
    expect(parsed.resumeOnApprove).toBe(false);
    expect(parsed.problems).toEqual(['resume on approve is not yes or no']);
  });

  it('reports a missing state line', () => {
    const parsed = parseLedger('revision: 1\n');
    expect(parsed.state).toBe('');
    expect(parsed.problems).toEqual(['no state line']);
  });

  it('reads CRLF text', () => {
    const parsed = parseLedger('state: paused-for-revision\r\nphase: implementing\r\n');
    expect(parsed.state).toBe('paused-for-revision');
    expect(parsed.phase).toBe('implementing');
    expect(parsed.problems).toEqual([]);
  });
});

describe('parseLedger: review sections and their findings (p7-rounds-agents-issues, AC4)', () => {
  const NEW_FORMAT = `# Build ledger: p9-demo

state: running
revision: 2
resume on approve: no
current round: 2 of 3, in revision 2
phase: reviewing
Writer: writer-model    Reviewer: reviewer-model
Turn caps: writer 40, reviewer 20

## Implementation, revision 2 (Mode 3)

- Tasks completed: T1

## Revision 2, round 1 (ISSUES)

Failing criteria: AC2, AC4

| Finding | Severity | Location | Implementor decision | Reasoning | Action | Problem |
| --- | --- | --- | --- | --- | --- | --- |
| R1-1 | major | src/a.ts:3 | ACCEPT | a \\| b | fixed | off by one at AC2 \\| edge |
| R1-2 | minor | src/b.ts:9 | not analysed |  |  | the label is wrong |

## User-requested change round U1 (PASS)

- U1-1: rename the helper

Failing criteria: none

No findings.
`;

  it('reads the models, the failing criteria, the findings and their problem text', () => {
    const ledger = parseLedger(NEW_FORMAT);
    expect(ledger.models).toEqual({ writer: 'writer-model', reviewer: 'reviewer-model' });
    expect(ledger.reviews).toHaveLength(2);
    const [round, change] = ledger.reviews;
    expect(round).toEqual({
      kind: 'round',
      revision: 2,
      round: 1,
      change: null,
      verdict: 'ISSUES',
      failing: ['AC2', 'AC4'],
      findings: [
        {
          finding: 'R1-1',
          severity: 'major',
          location: 'src/a.ts:3',
          decision: 'ACCEPT',
          reasoning: 'a | b',
          action: 'fixed',
          problem: 'off by one at AC2 | edge',
        },
        {
          finding: 'R1-2',
          severity: 'minor',
          location: 'src/b.ts:9',
          decision: '',
          reasoning: '',
          action: '',
          problem: 'the label is wrong',
        },
      ],
    });
    expect(change).toEqual({
      kind: 'change',
      revision: 2,
      round: null,
      change: 1,
      verdict: 'PASS',
      failing: [],
      findings: [],
    });
    expect(ledger.problems).toEqual([]);
  });

  it('reads an old six-column table with no Problem column and no Failing criteria line', () => {
    const old = `state: running
revision: 1
current round: 1 of 3, in revision 1
phase: reviewing
Implementor: a1, haiku    Reviewer: a2, sonnet

## Revision 1, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | major | src/a.ts:3 | REJECT | not a defect | none |
`;
    const ledger = parseLedger(old);
    expect(ledger.models).toEqual({ writer: 'a1, haiku', reviewer: 'a2, sonnet' });
    expect(ledger.reviews).toEqual([
      {
        kind: 'round',
        revision: 1,
        round: 1,
        change: null,
        verdict: 'ISSUES',
        failing: null,
        findings: [
          {
            finding: 'R1-1',
            severity: 'major',
            location: 'src/a.ts:3',
            decision: 'REJECT',
            reasoning: 'not a defect',
            action: 'none',
            problem: null,
          },
        ],
      },
    ]);
    expect(ledger.problems).toEqual([]);
  });

  it('reads the plugin-written p7-tasks-panel ledger (an old ledger) without problems', () => {
    const text = readFileSync(
      fileURLToPath(new URL('../../docs/specs/p7-tasks-panel/build-ledger.md', import.meta.url)),
      'utf8',
    );
    const ledger = parseLedger(text);
    expect(ledger.problems).toEqual([]);
    expect(ledger.models.writer).toContain('haiku');
    expect(ledger.reviews.length).toBeGreaterThan(0);
    for (const review of ledger.reviews) {
      expect(review.failing).toBeNull();
      for (const row of review.findings) expect(row.problem).toBeNull();
    }
  });

  it('reads an empty writer model when the Reviewer label comes first on the header line', () => {
    const ledger = parseLedger('state: running\nWriter:     Reviewer: r-model\n');
    expect(ledger.models).toEqual({ writer: '', reviewer: 'r-model' });
  });

  it('reads no review sections and no models from a ledger without them', () => {
    const ledger = parseLedger('state: done\n');
    expect(ledger.reviews).toEqual([]);
    expect(ledger.models).toEqual({ writer: '', reviewer: '' });
  });
});

describe('the parsers never throw (AC3)', () => {
  const odd = [
    '',
    '\n',
    '---',
    '---\n---\n',
    'Status:',
    '- [',
    'state:',
    'revision:\n',
    String.fromCharCode(0xfeff),
    '\r\r\n',
  ];

  it('accept odd text and null without throwing', () => {
    for (const text of [...odd, null]) {
      expect(() => parsePlan(text)).not.toThrow();
      expect(() => parseSpecs(text)).not.toThrow();
      expect(() => parseTasks(text)).not.toThrow();
      expect(() => parseLedger(text)).not.toThrow();
    }
  });
});
