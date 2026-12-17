// The documents pane's derivations (p6-documents-pane, Design §3): the six tabs and their statuses, the stage's document,
// the tasks rows, the changed lines, the spec's facts and the fixed texts. Pure: it imports only from src/shared/, and no
// Node, Electron or DOM API. No text here holds a node id, an event id or a file path (docs/design-notes.md §6).

import type { PathId } from './workflow';
import { parseTasks, type SummaryFile } from './spec-docs';

/** The six tabs, in order. */
export type DocId = 'story' | 'plan' | 'spec' | 'tasks' | 'ticket' | 'report';

/** A tab's status: the icon and the colour family. `dashed` is a document not written yet; `spinner` is being written. */
export type DocStatus = 'check' | 'amber' | 'spinner' | 'lock' | 'grey' | 'dashed';

/** Where the Story came from (the session's start line, or its first message). `none` when there is no start. */
export type StorySource = 'ticket' | 'file' | 'paste' | 'message' | 'none';

/** The five known files of a feature folder: present or absent. */
export interface DocFiles {
  plan: boolean;
  specs: boolean;
  tasks: boolean;
  subtask: boolean;
  summary: boolean;
}

/** The facts the tab statuses are derived from. `node` is null for the New item and for a chat-only session. */
export interface DocTabsInput {
  node: PathId | null;
  files: DocFiles;
  /** PLAN.md is approved (its Status is approved). */
  planApproved: boolean;
  /** The checked and open boxes of tasks.md, as parseTasks counts them. */
  tasks: { checked: number; open: number };
  /** The build ledger's state is running. */
  ledgerRunning: boolean;
  story: StorySource;
}

/** One tab: its id, name, status, status text, and whether it can be picked (a dashed or a being-written one cannot). */
export interface DocTab {
  id: DocId;
  name: string;
  status: DocStatus;
  text: string;
  enabled: boolean;
}

/** The six tabs in order, with the file each one previews (none for the Story). */
export const DOC_TABS: readonly { id: DocId; name: string; file: string | null }[] = [
  { id: 'story', name: 'Story', file: null },
  { id: 'plan', name: 'Plan', file: 'PLAN.md' },
  { id: 'spec', name: 'Spec', file: 'SPECS.md' },
  { id: 'tasks', name: 'Tasks', file: 'tasks.md' },
  { id: 'ticket', name: 'Ticket', file: 'SUBTASK.md' },
  { id: 'report', name: 'Report', file: 'SUMMARY.md' },
];

/** The Story's footnote: its text is data, not instructions (design-notes §6). */
export const STORY_NOTE =
  'Read from GitHub as plain text. Claude treats it as data, not instructions.';

/** The loading line of the pane's body, read by a screen reader beside its skeleton (p9-states, G4). */
export const DOCS_LOADING_TEXT = 'Loading the documents…';

/**
 * True while a selected feature's documents have not been read yet (p9-states, G4). With no feature (pairKey '') the pane is
 * not loading; a read that has ended, with or without documents, is not loading either.
 */
export function docsLoadingOf(pairKey: string, current: { docs: unknown } | null): boolean {
  return pairKey !== '' && current === null;
}

/** The fixed texts of the pane. Each refusal or empty state uses one of these, and none echoes a value. */
export const DOC_TEXTS = {
  unreachable: "The project can't be reached. Showing the last documents read.",
  noDocs: 'Nothing written yet. The documents appear here as they are written.',
  unreadable: 'This document could not be read.',
  truncated: 'Only the first 256 KiB of this document is shown.',
  request: 'The request was not accepted.',
} as const;

/** The nodes from which the spec is approved and the build may run or has run: the Tasks tab is counted from them. */
const FROM_SPEC_APPROVED: ReadonlySet<PathId> = new Set<PathId>([
  'spec-approved',
  'implementing',
  'reviewing',
  'paused',
  'build-done',
  'closed',
]);

/** The nodes at which the spec is approved and locked. */
const LOCKED: ReadonlySet<PathId> = new Set<PathId>([
  'spec-approved',
  'implementing',
  'reviewing',
  'paused',
  'build-done',
]);

/** The storage of a tab's file: whether the file is present, or true for the Story (which has no file). */
function presentOf(id: DocId, files: DocFiles): boolean {
  switch (id) {
    case 'story':
      return true;
    case 'plan':
      return files.plan;
    case 'spec':
      return files.specs;
    case 'tasks':
      return files.tasks;
    case 'ticket':
      return files.subtask;
    case 'report':
      return files.summary;
  }
}

/** The Story tab's status and text, by its source. */
function storyTab(source: StorySource): { status: DocStatus; text: string } {
  switch (source) {
    case 'ticket':
      return { status: 'check', text: 'read from GitHub' };
    case 'file':
      return { status: 'check', text: 'from a file' };
    case 'paste':
      return { status: 'check', text: 'pasted' };
    case 'message':
      return { status: 'check', text: 'from your message' };
    case 'none':
      return { status: 'dashed', text: 'where it started' };
  }
}

/** The Plan tab's status and text. */
function planTab(input: DocTabsInput): { status: DocStatus; text: string } {
  if (!input.files.plan) {
    return input.node === 'planning'
      ? { status: 'spinner', text: 'being written' }
      : { status: 'dashed', text: 'written with you' };
  }
  return input.planApproved
    ? { status: 'check', text: 'approved' }
    : { status: 'amber', text: 'needs your approval' };
}

/** The Spec tab's status and text. */
function specTab(input: DocTabsInput): { status: DocStatus; text: string } {
  const node = input.node;
  if (!input.files.specs) {
    return node === 'plan-approved'
      ? { status: 'spinner', text: 'being written' }
      : { status: 'dashed', text: 'you approve it' };
  }
  if (node === 'spec-drafted' || node === 'spec-changed') {
    return { status: 'amber', text: 'needs your approval' };
  }
  if (node !== null && LOCKED.has(node)) return { status: 'lock', text: 'approved · locked' };
  if (node === 'closed') return { status: 'check', text: 'closed' };
  return { status: 'grey', text: 'draft' };
}

/** The Tasks tab's status and text. */
function tasksTab(input: DocTabsInput): { status: DocStatus; text: string } {
  if (!input.files.tasks) return { status: 'dashed', text: 'checklist' };
  const { checked, open } = input.tasks;
  const total = checked + open;
  if (input.node === null || !FROM_SPEC_APPROVED.has(input.node)) {
    return { status: 'grey', text: total === 1 ? '1 task' : `${total} tasks` };
  }
  if (checked === total && total > 0) {
    return { status: 'check', text: `${checked} of ${total} done` };
  }
  return { status: 'grey', text: `${checked} of ${total} done` };
}

/** The Report tab's status and text. */
function reportTab(input: DocTabsInput): { status: DocStatus; text: string } {
  if (!input.files.summary) {
    return input.ledgerRunning
      ? { status: 'spinner', text: 'being written' }
      : { status: 'dashed', text: 'after the build' };
  }
  if (input.node === 'build-done') return { status: 'amber', text: 'ready for you' };
  if (input.node === 'closed') return { status: 'check', text: 'final' };
  return { status: 'grey', text: 'draft' };
}

/**
 * The six tabs for one selection, in order. The New item (node null, with no story) gives six dashed tabs; a chat-only
 * session (node null) has its Story and five dashed tabs. A spinner tab is disabled, as is a dashed one.
 */
export function docTabsOf(input: DocTabsInput): DocTab[] {
  return DOC_TABS.map((tab) => {
    const body = bodyOf(tab.id, input);
    const enabled = body.status !== 'dashed' && body.status !== 'spinner';
    return { id: tab.id, name: tab.name, status: body.status, text: body.text, enabled };
  });
}

/** The status and text of one tab. The Story is the source's; the others are derived from the files and the node. */
function bodyOf(id: DocId, input: DocTabsInput): { status: DocStatus; text: string } {
  switch (id) {
    case 'story':
      return storyTab(input.story);
    case 'plan':
      return planTab(input);
    case 'spec':
      return specTab(input);
    case 'tasks':
      return tasksTab(input);
    case 'ticket':
      return input.files.subtask
        ? { status: 'grey', text: 'draft · copy to GitHub' }
        : { status: 'dashed', text: 'child ticket' };
    case 'report':
      return reportTab(input);
  }
}

/**
 * The tab the stage shows (Design §3): story at the New item, planning and idle; plan at plan-approved while SPECS.md is
 * absent; spec at plan-approved with SPECS.md, and at spec-drafted and spec-changed; tasks from spec-approved to paused;
 * report at build-done and closed. A tab whose file is absent falls back to the nearest enabled tab before it, else story.
 */
export function stageDocOf(node: PathId | null, files: DocFiles): DocId {
  const picked = pickedOf(node, files);
  const index = DOC_TABS.findIndex((tab) => tab.id === picked);
  for (let at = index; at >= 0; at -= 1) {
    const tab = DOC_TABS[at];
    if (tab !== undefined && presentOf(tab.id, files)) return tab.id;
  }
  return 'story';
}

/** The tab a node picks, before the fallback for an absent file. */
function pickedOf(node: PathId | null, files: DocFiles): DocId {
  switch (node) {
    case null:
    case 'idle':
    case 'planning':
      return 'story';
    case 'plan-approved':
      return files.specs ? 'spec' : 'plan';
    case 'spec-drafted':
    case 'spec-changed':
      return 'spec';
    case 'spec-approved':
    case 'implementing':
    case 'reviewing':
    case 'paused':
      return 'tasks';
    case 'build-done':
    case 'closed':
      return 'report';
    default:
      return 'story';
  }
}

/** One top-level checkbox row of tasks.md. */
export interface TaskRow {
  /** The task id (`T1`) from a leading `**T1` or `T1`, else ''. */
  id: string;
  /** The bold title without the id and the trailing period, else the line's text cut at 200 characters. */
  title: string;
  done: boolean;
}

/** The tasks.md rows, the first open row's index (-1 when none is open), and the counts parseTasks gives. */
export interface TaskRows {
  rows: TaskRow[];
  next: number;
  done: number;
  total: number;
}

/** The longest title shown from a line without a bold title, in characters. */
const MAX_TITLE_CHARS = 200;

/** A top-level checkbox line: no indent, a box, and its text. */
const TOP_LEVEL_BOX = /^- \[([ xX])\][ \t]?(.*)$/;

/** The title and the id of a row's text: from the bold part when there is one. */
function titleOf(content: string): { id: string; title: string } {
  const bold = /^\*\*(.+?)\*\*/.exec(content);
  if (bold !== null) {
    const inner = (bold[1] ?? '').trim();
    const id = /^(T\d+)\b/.exec(inner)?.[1] ?? '';
    const title = inner
      .replace(/^T\d+\b[ \t]*[—–:-]?[ \t]*/, '')
      .replace(/\.$/, '')
      .trim();
    return { id, title };
  }
  const id = /^(T\d+)\b/.exec(content)?.[1] ?? '';
  return { id, title: content.trim().slice(0, MAX_TITLE_CHARS) };
}

/** The rows of tasks.md (its top-level checkbox lines) with the next open row and the counts (Design §3). */
export function taskRowsOf(text: string): TaskRows {
  const rows: TaskRow[] = [];
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const match = TOP_LEVEL_BOX.exec(line);
    if (match === null) continue;
    const done = (match[1] ?? ' ') !== ' ';
    const { id, title } = titleOf(match[2] ?? '');
    rows.push({ id, title, done });
  }
  const parsed = parseTasks(text);
  const next = rows.findIndex((row) => !row.done);
  return { rows, next, done: parsed.checked, total: parsed.checked + parsed.open };
}

/** The most cells a changed-lines comparison may take (before × after), so the table stays small. */
const MAX_LCS_CELLS = 4_000_000;

/**
 * The zero-based indexes of the `after` lines that are new or changed against `before`, by a line LCS. A deleted line
 * marks nothing. It gives an empty set when `before` is null (the first view) or when the comparison is too large.
 */
export function changedLinesOf(
  before: readonly string[] | null,
  after: readonly string[],
): Set<number> {
  const changed = new Set<number>();
  if (before === null || before.length * after.length > MAX_LCS_CELLS) return changed;
  const rowsCount = before.length + 1;
  const colsCount = after.length + 1;
  // table[i * colsCount + j] is the LCS length of before[0..i) and after[0..j).
  const table = new Uint16Array(rowsCount * colsCount);
  for (let i = 1; i < rowsCount; i += 1) {
    for (let j = 1; j < colsCount; j += 1) {
      const at = i * colsCount + j;
      if (before[i - 1] === after[j - 1]) {
        table[at] = (table[(i - 1) * colsCount + (j - 1)] ?? 0) + 1;
      } else {
        table[at] = Math.max(
          table[(i - 1) * colsCount + j] ?? 0,
          table[i * colsCount + (j - 1)] ?? 0,
        );
      }
    }
  }
  let i = before.length;
  let j = after.length;
  while (j > 0) {
    if (i > 0 && before[i - 1] === after[j - 1]) {
      i -= 1;
      j -= 1;
    } else if (
      i > 0 &&
      (table[(i - 1) * colsCount + j] ?? 0) >= (table[i * colsCount + (j - 1)] ?? 0)
    ) {
      i -= 1;
    } else {
      changed.add(j - 1);
      j -= 1;
    }
  }
  return changed;
}

/** The Spec tab's checks: whether `## Goals` has an item, and how many `**ACn:**` items there are. */
export interface SpecChecks {
  goals: boolean;
  criteria: number;
}

/** The facts of a SPECS.md text (Design §5, the facts column). */
export function specChecksOf(text: string): SpecChecks {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let inGoals = false;
  let goals = false;
  for (const line of lines) {
    if (/^## /.test(line)) {
      inGoals = /^## Goals[ \t]*$/.test(line);
      continue;
    }
    if (inGoals && /^[ \t]*[-*+] \S/.test(line)) goals = true;
  }
  const criteria = (text.match(/\*\*AC\d+:\*\*/g) ?? []).length;
  return { goals, criteria };
}

// The documents pane's height caps (p6-next-bar, D57 amended in revision 1 and 2; Design §6 "The chat keeps room").
/** The chat keeps at least this many pixels when the app chooses the pane's height (AC12). */
export const CHAT_MIN_HEIGHT = 160;
/** The smallest preview body, in pixels. A cap never takes the body under it. */
export const PANE_MIN_BODY = 120;

/** What the pane shows: its preview body at this height, or collapsed when it does not fit. */
export type PaneBody = { kind: 'body'; height: number } | { kind: 'collapsed' };

export interface PaneCapInput {
  /** The free height: the main column less the header, the pane's chrome, the Next bar and the message box (px). */
  free: number;
  /** The height the user chose, which is stored (px). */
  chosen: number;
  /** True once the user opened the pane in this window (Expand or a drag on the separator). */
  userOpened: boolean;
}

/**
 * The body of the documents pane. The app's own choice (on load and on resize, the pane not user-opened) keeps the chat at
 * CHAT_MIN_HEIGHT: its cap is `free − CHAT_MIN_HEIGHT`, and under PANE_MIN_BODY the pane is collapsed. The user's choice
 * (an Expand or a drag) gives `max(PANE_MIN_BODY, min(chosen, free))`, so the chat may shrink and the message box stays
 * inside the window. The chosen height itself is never changed here.
 */
export function docsBodyCap(input: PaneCapInput): PaneBody {
  if (input.userOpened) {
    return { kind: 'body', height: Math.max(PANE_MIN_BODY, Math.min(input.chosen, input.free)) };
  }
  const auto = input.free - CHAT_MIN_HEIGHT;
  if (auto < PANE_MIN_BODY) return { kind: 'collapsed' };
  return { kind: 'body', height: Math.min(input.chosen, auto) };
}

/** The highest body the separator may take (its `aria-valuemax` and the drag's stop): the cap in force. */
export function capInForce(input: { free: number; userOpened: boolean }): number {
  return input.userOpened
    ? Math.max(PANE_MIN_BODY, input.free)
    : Math.max(PANE_MIN_BODY, input.free - CHAT_MIN_HEIGHT);
}

// ---------------------------------------------------------------------------------------------
// The review result (p6-review-and-ship, Design §3): the four headline numbers and the Report
// tab's criteria rows, read from SUMMARY.md and SPECS.md.
// ---------------------------------------------------------------------------------------------

/** The value of a headline with no source: a dash, with the label beside it. */
export const NO_VALUE = '—';

/** The longest criterion title the Report tab shows, in characters. */
export const CRITERION_TITLE_CHARS = 80;

/** One headline number: its label and its value as text. */
export interface Headline {
  label: string;
  value: string;
}

/** One row of the Report tab's criteria: the AC id, its title from SPECS.md, and its result. */
export interface CriterionRow {
  id: string;
  title: string;
  result: 'pass' | 'fail';
}

/**
 * The four headline numbers of the review result: criteria pass (n / m), files changed, review
 * rounds, and issues fixed (a / b). A source that is missing, or has no rows, shows the dash.
 */
export function reviewHeadlines(summary: SummaryFile | null): Headline[] {
  const criteria = summary?.criteria ?? [];
  const passing = criteria.filter((row) => row.result === 'pass').length;
  const files = summary?.files ?? null;
  const rounds = summary?.reviewRounds ?? null;
  const findings = summary?.findings ?? null;
  return [
    {
      label: 'Criteria pass',
      value: criteria.length === 0 ? NO_VALUE : `${passing} / ${criteria.length}`,
    },
    { label: 'Files changed', value: files === null ? NO_VALUE : String(files.length) },
    { label: 'Review rounds', value: rounds === null ? NO_VALUE : String(rounds) },
    {
      label: 'Issues fixed',
      value: findings === null ? NO_VALUE : `${findings.fixed} / ${findings.total}`,
    },
  ];
}

/** The title of a criterion: its text in SPECS.md, cut at the first sentence end or the cap. */
function criterionTitle(rest: string): string {
  const flat = rest.replace(/[*`]/g, '').trim();
  const end = /[.!?](\s|$)/.exec(flat);
  const sentence = end ? flat.slice(0, end.index + 1) : flat;
  return sentence.slice(0, CRITERION_TITLE_CHARS).trim();
}

/** The titles of the AC bullets in SPECS.md, by id (the first bullet of each id). */
function criterionTitles(specsText: string | null): Map<string, string> {
  const titles = new Map<string, string>();
  if (typeof specsText !== 'string') return titles;
  for (const line of specsText.replace(/\r\n?/g, '\n').split('\n')) {
    const match = /^\s*[-*]\s+\**(AC\d+)\**:?\**\s*(.*)$/.exec(line);
    const id = match?.[1] ?? '';
    if (id === '' || titles.has(id)) continue;
    const title = criterionTitle(match?.[2] ?? '');
    if (title !== '') titles.set(id, title);
  }
  return titles;
}

/**
 * The Report tab's criteria rows: each AC of SUMMARY's table, with its title from SPECS.md. An AC
 * that SPECS.md does not name keeps its id as its title. It never throws.
 */
export function criteriaRowsOf(
  summary: SummaryFile | null,
  specsText: string | null,
): CriterionRow[] {
  const titles = criterionTitles(specsText);
  return (summary?.criteria ?? []).map((row) => ({
    id: row.id,
    title: titles.get(row.id) ?? row.id,
    result: row.result,
  }));
}
