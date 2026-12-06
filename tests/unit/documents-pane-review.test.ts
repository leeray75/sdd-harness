// The review result's derivations (p6-review-and-ship, AC2): reviewHeadlines and criteriaRowsOf in
// src/shared/documents-pane.ts, read from parseSummary's output.

import { describe, expect, it } from 'vitest';
import {
  CRITERION_TITLE_CHARS,
  criteriaRowsOf,
  NO_VALUE,
  reviewHeadlines,
} from '../../src/shared/documents-pane';
import { parseSummary } from '../../src/shared/spec-docs';

const SUMMARY = `# Summary: p6-demo

Outcome: Clean
Review rounds: 2, change rounds: 0
Findings: 1 fixed of 3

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
| AC9 | pass | not in SPECS |
`;

const SPECS = `---
status: done
ticket:
---

# p6-demo

## Goals

- **G1:** the goal is here.

## Acceptance criteria

- **AC1:** The build runs and the review passes. A second sentence.
- AC2: ${'x'.repeat(120)}
`;

describe('reviewHeadlines (AC2)', () => {
  it('gives the four numbers from SUMMARY.md, in order', () => {
    expect(reviewHeadlines(parseSummary(SUMMARY))).toEqual([
      { label: 'Criteria pass', value: '2 / 3' },
      { label: 'Files changed', value: '2' },
      { label: 'Review rounds', value: '2' },
      { label: 'Issues fixed', value: '1 / 3' },
    ]);
  });

  it('shows the dash for every number whose source is missing', () => {
    expect(reviewHeadlines(null).map((headline) => headline.value)).toEqual([
      NO_VALUE,
      NO_VALUE,
      NO_VALUE,
      NO_VALUE,
    ]);
    expect(reviewHeadlines(parseSummary('# Summary: x\n')).map((h) => h.value)).toEqual([
      NO_VALUE,
      NO_VALUE,
      NO_VALUE,
      NO_VALUE,
    ]);
  });
});

describe('criteriaRowsOf (AC2)', () => {
  it('takes each title from SPECS.md, cut at the first sentence end', () => {
    const rows = criteriaRowsOf(parseSummary(SUMMARY), SPECS);
    expect(rows[0]).toEqual({
      id: 'AC1',
      title: 'The build runs and the review passes.',
      result: 'pass',
    });
    expect(rows[1]).toMatchObject({ id: 'AC2', result: 'fail' });
  });

  it('caps a long title, and keeps the id as the title of an AC SPECS.md does not name', () => {
    const rows = criteriaRowsOf(parseSummary(SUMMARY), SPECS);
    expect(rows[1]?.title.length).toBe(CRITERION_TITLE_CHARS);
    expect(rows[2]).toEqual({ id: 'AC9', title: 'AC9', result: 'pass' });
  });

  it('gives no rows for a null summary, and never throws on a null SPECS.md', () => {
    expect(criteriaRowsOf(null, null)).toEqual([]);
    expect(criteriaRowsOf(parseSummary(SUMMARY), null).map((row) => row.title)).toEqual([
      'AC1',
      'AC2',
      'AC9',
    ]);
  });
});
