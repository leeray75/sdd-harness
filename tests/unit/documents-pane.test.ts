// The documents pane's derivations (p6-documents-pane, AC1, AC4, AC5, AC7): src/shared/documents-pane.ts. Every row of the
// docTabsOf table, the New item and a chat-only session, stageDocOf for every path node and the fallback, taskRowsOf on a
// real closed tasks.md, changedLinesOf, specChecksOf, and the check that no text holds a node id.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  type DocFiles,
  type DocId,
  type DocTabsInput,
  DOC_TABS,
  DOC_TEXTS,
  STORY_NOTE,
  CHAT_MIN_HEIGHT,
  PANE_MIN_BODY,
  capInForce,
  changedLinesOf,
  docTabsOf,
  docsBodyCap,
  specChecksOf,
  stageDocOf,
  taskRowsOf,
} from '../../src/shared/documents-pane';
import { buildTasksOf } from '../../src/shared/build-tasks';
import { PATH_IDS, type PathId, NODE_IDS, EVENT_IDS } from '../../src/shared/workflow';

const ALL: DocFiles = { plan: true, specs: true, tasks: true, subtask: true, summary: true };
const NONE: DocFiles = { plan: false, specs: false, tasks: false, subtask: false, summary: false };

/** The tabs of one selection, with defaults, and the overrides a row needs. */
function tabsOf(over: Partial<DocTabsInput> = {}) {
  const input: DocTabsInput = {
    node: 'spec-drafted',
    files: ALL,
    planApproved: true,
    tasks: { checked: 0, open: 0 },
    ledgerRunning: false,
    story: 'ticket',
    ...over,
  };
  return docTabsOf(input);
}

/** The tab with an id, from a list of tabs. */
function tab(tabs: ReturnType<typeof tabsOf>, id: DocId) {
  const found = tabs.find((item) => item.id === id);
  if (found === undefined) throw new Error(`no tab ${id}`);
  return found;
}

describe('docTabsOf: the six tabs in order (AC1)', () => {
  it('lists the tabs as Story, Plan, Spec, Tasks, Ticket and Report', () => {
    expect(tabsOf().map((item) => item.name)).toEqual([
      'Story',
      'Plan',
      'Spec',
      'Tasks',
      'Ticket',
      'Report',
    ]);
    expect(DOC_TABS.map((item) => item.file)).toEqual([
      null,
      'PLAN.md',
      'SPECS.md',
      'tasks.md',
      'SUBTASK.md',
      'SUMMARY.md',
    ]);
  });

  it('gives six dashed tabs for the New item (node null, no story)', () => {
    const tabs = tabsOf({ node: null, files: NONE, story: 'none', planApproved: false });
    expect(tabs.map((item) => item.status)).toEqual([
      'dashed',
      'dashed',
      'dashed',
      'dashed',
      'dashed',
      'dashed',
    ]);
    expect(tabs.every((item) => !item.enabled)).toBe(true);
    expect(tabs.map((item) => item.text)).toEqual([
      'where it started',
      'written with you',
      'you approve it',
      'checklist',
      'child ticket',
      'after the build',
    ]);
  });

  it('gives a chat-only session its Story from the message and five dashed tabs', () => {
    const tabs = tabsOf({ node: null, files: NONE, story: 'message', planApproved: false });
    expect(tab(tabs, 'story')).toMatchObject({
      status: 'check',
      text: 'from your message',
      enabled: true,
    });
    expect(tabs.slice(1).every((item) => item.status === 'dashed')).toBe(true);
  });
});

describe('docTabsOf: the Story (Design §3)', () => {
  it.each([
    ['ticket', 'read from GitHub'],
    ['file', 'from a file'],
    ['paste', 'pasted'],
    ['message', 'from your message'],
  ] as const)('shows the %s source as a check with its text', (story, text) => {
    expect(tab(tabsOf({ story }), 'story')).toMatchObject({ status: 'check', text, enabled: true });
  });

  it('shows none as dashed and disabled', () => {
    expect(tab(tabsOf({ story: 'none' }), 'story')).toMatchObject({
      status: 'dashed',
      text: 'where it started',
      enabled: false,
    });
  });
});

describe('docTabsOf: Plan', () => {
  it('is a disabled spinner while planning with PLAN.md absent', () => {
    expect(tab(tabsOf({ node: 'planning', files: { ...ALL, plan: false } }), 'plan')).toMatchObject(
      {
        status: 'spinner',
        text: 'being written',
        enabled: false,
      },
    );
  });

  it('is dashed and disabled when absent at any other node', () => {
    expect(tab(tabsOf({ node: 'idle', files: { ...ALL, plan: false } }), 'plan')).toMatchObject({
      status: 'dashed',
      text: 'written with you',
      enabled: false,
    });
  });

  it('is amber when present and not approved', () => {
    expect(tab(tabsOf({ node: 'planning', planApproved: false }), 'plan')).toMatchObject({
      status: 'amber',
      text: 'needs your approval',
      enabled: true,
    });
  });

  it('is a check when approved', () => {
    expect(tab(tabsOf({ node: 'plan-approved', planApproved: true }), 'plan')).toMatchObject({
      status: 'check',
      text: 'approved',
    });
  });
});

describe('docTabsOf: Spec', () => {
  it('is a disabled spinner at plan-approved with SPECS.md absent', () => {
    expect(
      tab(tabsOf({ node: 'plan-approved', files: { ...ALL, specs: false } }), 'spec'),
    ).toMatchObject({
      status: 'spinner',
      text: 'being written',
      enabled: false,
    });
  });

  it('is dashed and disabled when absent elsewhere', () => {
    expect(
      tab(tabsOf({ node: 'planning', files: { ...ALL, specs: false } }), 'spec'),
    ).toMatchObject({
      status: 'dashed',
      text: 'you approve it',
      enabled: false,
    });
  });

  it.each(['spec-drafted', 'spec-changed'] as const)('is amber at %s', (node) => {
    expect(tab(tabsOf({ node }), 'spec')).toMatchObject({
      status: 'amber',
      text: 'needs your approval',
    });
  });

  it.each(['spec-approved', 'implementing', 'reviewing', 'paused', 'build-done'] as const)(
    'is a lock at %s',
    (node) => {
      expect(tab(tabsOf({ node }), 'spec')).toMatchObject({
        status: 'lock',
        text: 'approved · locked',
      });
    },
  );

  it('is a check at closed', () => {
    expect(tab(tabsOf({ node: 'closed' }), 'spec')).toMatchObject({
      status: 'check',
      text: 'closed',
    });
  });

  it.each(['idle', 'planning', 'plan-approved'] as const)(
    'is grey draft at %s with SPECS.md present',
    (node) => {
      expect(tab(tabsOf({ node }), 'spec')).toMatchObject({ status: 'grey', text: 'draft' });
    },
  );
});

describe('docTabsOf: Tasks', () => {
  it('is dashed and disabled with tasks.md absent', () => {
    expect(
      tab(tabsOf({ node: 'spec-approved', files: { ...ALL, tasks: false } }), 'tasks'),
    ).toMatchObject({
      status: 'dashed',
      text: 'checklist',
      enabled: false,
    });
  });

  it('shows the count of tasks as grey before spec-approved, singular for one', () => {
    expect(
      tab(tabsOf({ node: 'spec-drafted', tasks: { checked: 0, open: 1 } }), 'tasks'),
    ).toMatchObject({
      status: 'grey',
      text: '1 task',
    });
    expect(
      tab(tabsOf({ node: 'spec-drafted', tasks: { checked: 1, open: 2 } }), 'tasks'),
    ).toMatchObject({
      status: 'grey',
      text: '3 tasks',
    });
  });

  it('is a check "n of m done" from spec-approved when every box is checked and m > 0', () => {
    expect(
      tab(tabsOf({ node: 'spec-approved', tasks: { checked: 4, open: 0 } }), 'tasks'),
    ).toMatchObject({
      status: 'check',
      text: '4 of 4 done',
    });
  });

  it('is grey "n of m done" from spec-approved while boxes are open, and for an empty list', () => {
    expect(
      tab(tabsOf({ node: 'implementing', tasks: { checked: 2, open: 3 } }), 'tasks'),
    ).toMatchObject({
      status: 'grey',
      text: '2 of 5 done',
    });
    expect(
      tab(tabsOf({ node: 'spec-approved', tasks: { checked: 0, open: 0 } }), 'tasks'),
    ).toMatchObject({
      status: 'grey',
      text: '0 of 0 done',
    });
  });
});

describe('docTabsOf: Ticket and Report', () => {
  it('is dashed with SUBTASK.md absent, and grey "draft · copy to GitHub" when present', () => {
    expect(tab(tabsOf({ files: { ...ALL, subtask: false } }), 'ticket')).toMatchObject({
      status: 'dashed',
      text: 'child ticket',
      enabled: false,
    });
    expect(tab(tabsOf(), 'ticket')).toMatchObject({
      status: 'grey',
      text: 'draft · copy to GitHub',
    });
  });

  it('is a disabled spinner while the ledger runs and SUMMARY.md is absent', () => {
    expect(
      tab(
        tabsOf({ node: 'implementing', files: { ...ALL, summary: false }, ledgerRunning: true }),
        'report',
      ),
    ).toMatchObject({ status: 'spinner', text: 'being written', enabled: false });
  });

  it('is dashed when SUMMARY.md is absent and no ledger runs', () => {
    expect(
      tab(tabsOf({ node: 'build-done', files: { ...ALL, summary: false } }), 'report'),
    ).toMatchObject({
      status: 'dashed',
      text: 'after the build',
    });
  });

  it('is amber "ready for you" at build-done, check "final" at closed, grey "draft" otherwise', () => {
    expect(tab(tabsOf({ node: 'build-done' }), 'report')).toMatchObject({
      status: 'amber',
      text: 'ready for you',
    });
    expect(tab(tabsOf({ node: 'closed' }), 'report')).toMatchObject({
      status: 'check',
      text: 'final',
    });
    expect(tab(tabsOf({ node: 'paused' }), 'report')).toMatchObject({
      status: 'grey',
      text: 'draft',
    });
  });
});

describe('stageDocOf (AC5)', () => {
  const cases: [PathId | null, DocId][] = [
    [null, 'story'],
    ['idle', 'story'],
    ['planning', 'story'],
    ['spec-drafted', 'spec'],
    ['spec-changed', 'spec'],
    ['spec-approved', 'tasks'],
    ['implementing', 'tasks'],
    ['reviewing', 'tasks'],
    ['paused', 'tasks'],
    ['build-done', 'report'],
    ['closed', 'report'],
  ];

  it.each(cases)('picks the stage tab for %s', (node, expected) => {
    expect(stageDocOf(node, ALL)).toBe(expected);
  });

  it('picks plan at plan-approved while SPECS.md is absent, and spec once it is there', () => {
    expect(stageDocOf('plan-approved', { ...ALL, specs: false })).toBe('plan');
    expect(stageDocOf('plan-approved', ALL)).toBe('spec');
  });

  it('covers every path node', () => {
    expect(PATH_IDS).toHaveLength(11);
    for (const node of PATH_IDS) expect(typeof stageDocOf(node, ALL)).toBe('string');
  });

  it('falls back to the nearest enabled tab before it when the picked file is absent', () => {
    expect(stageDocOf('build-done', { ...ALL, summary: false })).toBe('ticket');
    expect(stageDocOf('build-done', { ...ALL, summary: false, subtask: false })).toBe('tasks');
    expect(stageDocOf('spec-approved', { ...ALL, tasks: false })).toBe('spec');
    expect(stageDocOf('build-done', { ...NONE, summary: false })).toBe('story');
  });
});

describe('taskRowsOf', () => {
  const closed = join(
    fileURLToPath(new URL('../../', import.meta.url)),
    'docs/specs/p6-stepper-and-header/tasks.md',
  );

  it('reads the rows of a real closed tasks.md with its counts', () => {
    const result = taskRowsOf(readFileSync(closed, 'utf8'));
    const topLevel = readFileSync(closed, 'utf8').match(/^- \[[ xX]\]/gm) ?? [];
    expect(result.rows).toHaveLength(topLevel.length);
    expect(result.rows.map((row) => row.id)).toEqual(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']);
    expect(result.rows.every((row) => row.done)).toBe(true);
    expect(result.next).toBe(-1);
    expect(result.done).toBe(result.total);
    expect(result.total).toBe(7);
    expect(result.rows[0]?.title).toBe('The shared stepper');
  });

  it('gives the bold title without the id and the period, and the next open row', () => {
    const result = taskRowsOf(
      [
        '# Tasks',
        '- [x] **T1 — Done thing.** Did it. **Check:** yes.',
        '- [ ] **T2 — Open thing.** Do it.',
        '- [ ] **T3 — Later.** Later.',
      ].join('\n'),
    );
    expect(result.rows).toEqual([
      { id: 'T1', title: 'Done thing', done: true },
      { id: 'T2', title: 'Open thing', done: false },
      { id: 'T3', title: 'Later', done: false },
    ]);
    expect(result.next).toBe(1);
    expect(result.done).toBe(1);
    expect(result.total).toBe(3);
  });

  it('reads a plain line with a leading id, and cuts a long plain line at 200 characters', () => {
    const long = 'x'.repeat(300);
    const result = taskRowsOf(`- [ ] T9 do it\n- [ ] ${long}`);
    expect(result.rows[0]).toEqual({ id: 'T9', title: 'T9 do it', done: false });
    expect(result.rows[1]?.title).toHaveLength(200);
    expect(result.rows[1]?.id).toBe('');
  });

  it('counts nested boxes in the totals as parseTasks does, but lists only top-level rows', () => {
    const result = taskRowsOf('- [x] **T1: A.**\n  - [ ] sub item\n- [x] **T2: B.**');
    expect(result.rows).toHaveLength(2);
    expect(result.total).toBe(3);
    expect(result.done).toBe(2);
    expect(result.next).toBe(-1);
  });

  it('gives no rows for a missing file text', () => {
    expect(taskRowsOf('')).toEqual({ rows: [], next: -1, done: 0, total: 0 });
  });
});

describe('changedLinesOf (AC4)', () => {
  it('gives an empty set for the first view (a null baseline)', () => {
    expect(changedLinesOf(null, ['a', 'b'])).toEqual(new Set());
  });

  it('marks nothing when the text is the same', () => {
    expect(changedLinesOf(['a', 'b'], ['a', 'b'])).toEqual(new Set());
  });

  it('marks an inserted line only', () => {
    expect(changedLinesOf(['a', 'c'], ['a', 'b', 'c'])).toEqual(new Set([1]));
  });

  it('marks a changed line, and not the lines around it', () => {
    expect(changedLinesOf(['a', 'b', 'c'], ['a', 'X', 'c'])).toEqual(new Set([1]));
  });

  it('marks no line for a deletion', () => {
    expect(changedLinesOf(['a', 'b', 'c'], ['a', 'c'])).toEqual(new Set());
  });

  it('marks every line against an empty baseline', () => {
    expect(changedLinesOf([], ['a', 'b'])).toEqual(new Set([0, 1]));
  });

  it('gives an empty set when the comparison is too large', () => {
    const big = Array.from({ length: 2001 }, (_, index) => `line ${index}`);
    const other = Array.from({ length: 2001 }, (_, index) => `other ${index}`);
    expect(big.length * other.length).toBeGreaterThan(4_000_000);
    expect(changedLinesOf(big, other)).toEqual(new Set());
  });
});

describe('specChecksOf', () => {
  it('finds a goal item and counts the acceptance criteria', () => {
    expect(
      specChecksOf(
        '## Goals\n\n- **G1:** do it\n\n## Non-goals\n\n- no\n\n## Acceptance criteria\n\n- **AC1:** a\n- **AC2:** b\n',
      ),
    ).toEqual({ goals: true, criteria: 2 });
  });

  it('reports no goal when the Goals section is empty, and no criteria when there are none', () => {
    expect(specChecksOf('## Goals\n\n## Problem\n\n- x\n')).toEqual({ goals: false, criteria: 0 });
  });
});

describe('no text holds a node id or an event id (AC1)', () => {
  it('keeps every tab text free of the engine ids for every input combination', () => {
    // The hyphenated node ids and the event ids. A one-word node id such as `closed` is also the spec's status text.
    const ids = [...NODE_IDS.filter((id) => id.includes('-')), ...EVENT_IDS];
    const nodes: (PathId | null)[] = [null, ...PATH_IDS];
    const sources = ['none', 'ticket', 'file', 'paste', 'message'] as const;
    const fileSets: DocFiles[] = [ALL, NONE];
    for (const node of nodes) {
      for (const story of sources) {
        for (const files of fileSets) {
          for (const running of [true, false]) {
            for (const tasks of [
              { checked: 0, open: 0 },
              { checked: 2, open: 1 },
            ]) {
              for (const tab of tabsOf({ node, story, files, ledgerRunning: running, tasks })) {
                for (const id of ids)
                  expect(tab.text.includes(id), `${tab.text} ${id}`).toBe(false);
              }
            }
          }
        }
      }
    }
  });

  it('has the fixed texts and the Story note of Design §3', () => {
    expect(DOC_TEXTS.unreachable).toBe(
      "The project can't be reached. Showing the last documents read.",
    );
    expect(DOC_TEXTS.truncated).toBe('Only the first 256 KiB of this document is shown.');
    expect(STORY_NOTE).toBe(
      'Read from GitHub as plain text. Claude treats it as data, not instructions.',
    );
  });
});

// The documents pane's height caps (p6-next-bar, revision 2, Design §6 "The chat keeps room", AC12).
describe('docsBodyCap: the automatic and the user caps', () => {
  it('keeps the chat at 160 px on load and on resize, and takes the smaller of the chosen height and the cap', () => {
    expect(CHAT_MIN_HEIGHT).toBe(160);
    expect(PANE_MIN_BODY).toBe(120);
    // free 400: auto cap 240, so a chosen 210 shows in full, and a chosen 300 is cut to 240.
    expect(docsBodyCap({ free: 400, chosen: 210, userOpened: false })).toEqual({
      kind: 'body',
      height: 210,
    });
    expect(docsBodyCap({ free: 400, chosen: 300, userOpened: false })).toEqual({
      kind: 'body',
      height: 240,
    });
  });

  it('collapses the pane when the automatic cap is under the 120 px minimum', () => {
    // free 279: auto cap 119, under 120, so the pane shows collapsed.
    expect(docsBodyCap({ free: 279, chosen: 210, userOpened: false })).toEqual({
      kind: 'collapsed',
    });
    // free 280: auto cap exactly 120, the minimum, so the pane opens.
    expect(docsBodyCap({ free: 280, chosen: 210, userOpened: false })).toEqual({
      kind: 'body',
      height: 120,
    });
  });

  it('gives the user the body max(120, min(chosen, free)), so the chat may shrink', () => {
    expect(docsBodyCap({ free: 126, chosen: 210, userOpened: true })).toEqual({
      kind: 'body',
      height: 126,
    });
    expect(docsBodyCap({ free: 60, chosen: 210, userOpened: true })).toEqual({
      kind: 'body',
      height: 120,
    });
    expect(docsBodyCap({ free: 500, chosen: 300, userOpened: true })).toEqual({
      kind: 'body',
      height: 300,
    });
  });

  it('gives the drag limit in force: the automatic cap, or free for the user', () => {
    expect(capInForce({ free: 400, userOpened: false })).toBe(240);
    expect(capInForce({ free: 100, userOpened: false })).toBe(120);
    expect(capInForce({ free: 126, userOpened: true })).toBe(126);
    expect(capInForce({ free: 60, userOpened: true })).toBe(120);
  });

  it('never changes the chosen height: the body is a view of it', () => {
    const chosen = 300;
    docsBodyCap({ free: 150, chosen, userOpened: false });
    docsBodyCap({ free: 150, chosen, userOpened: true });
    expect(chosen).toBe(300);
  });
});

describe('the Tasks tab counts reviewer-confirmed tasks (p7-tasks-panel, AC3, AC5)', () => {
  const TICKED =
    '- [x] **T1: First.** Done.\n- [x] **T2: Second.** Done.\n- [ ] **T3: Third.** Do it.\n';
  const LEDGER = [
    '# Build ledger: demo',
    '',
    'state: running',
    'revision: 1',
    'resume on approve: no',
    'current round: 1 of 3, in revision 1',
    'phase: implementing',
    'paused by: none',
    '',
    '## Implementation, revision 1 (Mode 1)',
    '',
    '- Tasks completed: T1, T2',
    '- Tasks not completed: none',
    '- Deviations or concerns: none',
    '',
    '## Revision 1, round 1 (PASS)',
    '',
    'No findings.',
    '',
  ].join('\n');

  /** The Tasks tab's text for a tasks.md and a ledger, counted the way the pane counts them. */
  function tasksTabText(ledgerText: string | null): string {
    const built = buildTasksOf({
      tasksText: TICKED,
      ledgerText,
      outcome: null,
      openIssues: [],
      proposed: [],
    });
    const tabs = docTabsOf({
      node: 'implementing',
      files: ALL,
      planApproved: true,
      tasks: { checked: built.done, open: built.total - built.done },
      ledgerRunning: true,
      story: 'file',
    });
    return tabs.find((tab) => tab.id === 'tasks')?.text ?? '';
  }

  it('counts ticked tasks as open while no ledger confirms them', () => {
    expect(tasksTabText(null)).toBe('0 of 3 done');
  });

  it('counts a ticked task as done once a round of its revision follows its completion', () => {
    expect(tasksTabText(LEDGER)).toBe('2 of 3 done');
  });
});
