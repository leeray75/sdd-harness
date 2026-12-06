// parseSummary (p6-review-and-ship, AC2): the fields of SUMMARY.md that the review result and the ship reads use.

import { describe, expect, it } from 'vitest';
import { parseSummary } from '../../src/shared/spec-docs';

const SUMMARY = `# Summary: p6-demo

Ticket: none
Date: 2026-12-06
Outcome: Clean
Review rounds: 2, change rounds: 0
Findings: 1 fixed of 3
Models: writer w, reviewer r

## What was built

- Revision 1 (Mode 1): completed T1, T2.

## Files changed

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/a.ts | created | x | T1 |
| src/b.ts | edited | y | T2 |

## Acceptance criteria

| AC | Result | Evidence |
| --- | --- | --- |
| AC1 | pass | src/a.ts:3 |
| AC2 | fail | the limit is not set |
| Note | pass | not an AC id |

## Needs a runtime check

- check the screen

## Review ledger

- revision 1, round 1: ISSUES, 1 finding(s).

## Spec revisions

none

## Rejected findings

none

## Open issues

none

## Git state

approved; committed and pushed in the commit that adds this report.

## Next steps

- Mark the feature done.
`;

// The same summary with no criteria table and no file rows, and not yet approved.
const NOT_SHIPPED = SUMMARY.replace(
  'approved; committed and pushed in the commit that adds this report.',
  'uncommitted; the app commits after the result is approved',
)
  .replace(
    /## Acceptance criteria\n[\s\S]*?\n## Needs/,
    '## Acceptance criteria\n\nnot reported\n\n## Needs',
  )
  .replace(
    /## Files changed\n[\s\S]*?\n## Acceptance/,
    '## Files changed\n\nnot recorded\n\n## Acceptance',
  );

describe('parseSummary (AC2)', () => {
  it('reads the outcome, the rounds, the findings, the criteria and the files', () => {
    const summary = parseSummary(SUMMARY);
    expect(summary).toEqual({
      outcome: 'Clean',
      reviewRounds: 2,
      findings: { fixed: 1, total: 3 },
      criteria: [
        { id: 'AC1', result: 'pass', evidence: 'src/a.ts:3' },
        { id: 'AC2', result: 'fail', evidence: 'the limit is not set' },
      ],
      files: ['| src/a.ts | created | x | T1 |', '| src/b.ts | edited | y | T2 |'],
      gitState: 'approved; committed and pushed in the commit that adds this report.',
      approved: true,
      runtimeChecks: ['check the screen'],
      openIssues: [],
    });
  });

  it('reads not reported, not recorded and a missing section as null', () => {
    const summary = parseSummary(NOT_SHIPPED);
    expect(summary.criteria).toBeNull();
    expect(summary.files).toBeNull();
    expect(summary.approved).toBe(false);
    expect(summary.gitState).toBe('uncommitted; the app commits after the result is approved');
    expect(parseSummary('# Summary: x\n\nOutcome: Clean\n')).toMatchObject({
      criteria: null,
      files: null,
      findings: null,
      reviewRounds: null,
      gitState: '',
      approved: false,
    });
  });

  it('gives empty fields for a null or empty text, and never throws', () => {
    const empty = {
      outcome: '',
      reviewRounds: null,
      findings: null,
      criteria: null,
      files: null,
      gitState: '',
      approved: false,
      runtimeChecks: [],
      openIssues: [],
    };
    expect(parseSummary(null)).toEqual(empty);
    expect(parseSummary('')).toEqual(empty);
    expect(() => parseSummary('\u0000## Acceptance criteria\n| AC1 |')).not.toThrow();
  });

  it('reads the open issues as bullets, without none', () => {
    const text = SUMMARY.replace('## Open issues\n\nnone', '## Open issues\n\n- the list is short');
    expect(parseSummary(text).openIssues).toEqual(['the list is short']);
  });
});
