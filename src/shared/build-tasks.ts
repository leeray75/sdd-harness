// The task states of the Build view and the Workspace's Tasks tab (p7-tasks-panel, F5, design-notes §6 "Tasks panel").
// The rows come from tasks.md (taskRowsOf) and the build ledger's sections, and the ledger header gives the state, the
// phase, the pause and the round facts. A task is done only once a review round of its revision is recorded after the
// step that completed it (G4). Pure, shared code: it imports only from src/shared/ and no Node, Electron or DOM API.
// docs/workflow-engine.md ("Build view and Tasks panel") is the reference for this module.

import type { Outcome } from './build-docs';
import type { FeatureDocs } from './bridge';
import { taskRowsOf } from './documents-pane';
import { parseLedger, parseSummary } from './spec-docs';

/** The six row states of the Tasks panel (design-notes §6). */
export type TaskState = 'done' | 'now' | 'paused' | 'issue' | 'proposed' | 'todo';

/** One row of the Tasks panel: a task of tasks.md, or a proposed task (its id is ''). */
export interface BuildTaskRow {
  /** The task id (T1), or '' when the row has none or is proposed. */
  id: string;
  title: string;
  state: TaskState;
  /** For a done row: the first review round that confirmed it, as "round 2" or "change round U1"; else null. */
  confirmedBy: string | null;
  /** For a now row, the worker line; for a paused row, the reason; for an issue row, the first open issue's text; else null. */
  note: string | null;
  /** True on the one to-do row that says "up next". */
  upNext: boolean;
}

/** What the derivation reads: the file texts, the summary's outcome and open issues, and the proposed tasks. */
export interface BuildTasksInput {
  /** tasks.md's text; null when the file is absent. */
  tasksText: string | null;
  /** build-ledger.md's text; null when the file is absent. */
  ledgerText: string | null;
  /** The build's outcome, from SUMMARY.md or the ledger; null while the build runs or when it is unknown. */
  outcome: Outcome | null;
  /** The open issues the summary lists (SUMMARY.md's Open issues bullets), in order. */
  openIssues: readonly string[];
  /** Proposed task titles: the tasks a drafted revision adds, while it waits for approval (p7-decision-screens, D63). */
  proposed: readonly string[];
}

/** The derivation's result: the rows, the counts and the facts. */
export interface BuildTasks {
  rows: BuildTaskRow[];
  /** Reviewer-confirmed tasks. */
  done: number;
  /** The tasks of tasks.md (proposed rows are not counted). */
  total: number;
  /** The round the build is on and its limit; null without a ledger that has both. */
  rounds: { current: number; limit: number } | null;
  /** The spec version the build works on, the ledger's revision plus one; null without a ledger revision. */
  specVersion: number | null;
  /** The findings of the last review, or the summary's open issues when that review had none. */
  issuesLeft: number;
}

/** The fixed texts of the rows that the derivation writes. */
export const BUILD_TASK_TEXTS = {
  writer: 'Writer is writing code',
  reviewer: 'Reviewer is checking it',
  pausedByYou: 'Paused by you',
  pausedOnSpec: 'Paused on a spec problem',
  upNext: 'up next',
} as const;

const IMPLEMENTATION_HEAD = /^## Implementation, revision (\d+) \(Mode \d+\)\s*$/;
const ROUND_HEAD = /^## Revision (\d+), round (\d+) \((PASS|ISSUES)\)\s*$/;
const CHANGE_HEAD = /^## User-requested change round U(\d+) \((PASS|ISSUES)\)\s*$/;
const SPEC_PROBLEMS_HEAD = /^## Spec problems\s*$/;
const SPEC_PROBLEM_LINE = /^- revision (\d+), (.*?): "(.*)"(?: \((.*)\))?$/;
const BOM = String.fromCharCode(0xfeff);

/** One completed-task entry of the ledger: an implementation section, in ledger order. */
interface ImplementationStep {
  kind: 'implementation';
  /** The position in the ledger's order of steps. */
  at: number;
  revision: number;
  completed: string[];
}

/** One review round of the ledger (a round or a change round), in ledger order. */
interface ReviewStep {
  kind: 'review';
  at: number;
  revision: number;
  /** "round 2" or "change round U1". */
  label: string;
  /** The findings the review table lists. */
  findings: number;
  /** The first finding's id and location, as the fallback text of an issue row. */
  firstIssue: string | null;
}

type Step = ImplementationStep | ReviewStep;

/** One line of the ledger's Spec problems section. */
interface SpecProblemLine {
  problem: string;
  /** False once the person has settled it (a resolution is written). */
  open: boolean;
}

interface Section {
  head: string;
  lines: string[];
}

interface Scan {
  steps: Step[];
  specProblems: SpecProblemLine[];
  /** The revision of the last implementation or round heading, or null when there is none. */
  lastRevision: number | null;
}

/** The ledger split at its `## ` headings, with the byte order mark and CRLF dropped. */
function sectionsOf(text: string): Section[] {
  const body = text.startsWith(BOM) ? text.slice(BOM.length) : text;
  const sections: Section[] = [];
  let current: Section = { head: '', lines: [] };
  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.startsWith('## ')) {
      sections.push(current);
      current = { head: line.trim(), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  sections.push(current);
  return sections;
}

/** The task ids in a text: every T<number> token. */
function taskIdsOf(text: string): string[] {
  return [...new Set(text.match(/\bT\d+\b/g) ?? [])];
}

/** The cells of a table row, or null when the line is not a row. */
function cellsOf(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;
  return trimmed
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

/** The findings of a review section: its table rows (the header and separator leave out), and the first one. */
function reviewRowsOf(lines: string[]): { findings: number; firstIssue: string | null } {
  let findings = 0;
  let firstIssue: string | null = null;
  for (const line of lines) {
    const cells = cellsOf(line);
    if (cells === null) continue;
    if (cells[0] === 'Finding' || cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    findings += 1;
    if (firstIssue === null) {
      firstIssue = `${cells[0] ?? ''} at ${cells[2] ?? ''}`.trim();
    }
  }
  return { findings, firstIssue };
}

/** Reads the ledger's sections in order: the implementation and review steps, and the spec problem lines. */
function scanLedger(text: string): Scan {
  const steps: Step[] = [];
  const specProblems: SpecProblemLine[] = [];
  let lastRevision: number | null = null;
  for (const section of sectionsOf(text)) {
    const implementation = IMPLEMENTATION_HEAD.exec(section.head);
    const round = ROUND_HEAD.exec(section.head);
    const change = CHANGE_HEAD.exec(section.head);
    if (implementation !== null) {
      const revision = Number(implementation[1]);
      lastRevision = revision;
      const completedLine = section.lines.find((line) => /^- Tasks completed:/.test(line.trim()));
      const completed = taskIdsOf(completedLine?.replace(/^\s*- Tasks completed:/, '') ?? '');
      steps.push({ kind: 'implementation', at: steps.length, revision, completed });
    } else if (round !== null) {
      const revision = Number(round[1]);
      lastRevision = revision;
      const reviewed = reviewRowsOf(section.lines);
      steps.push({
        kind: 'review',
        at: steps.length,
        revision,
        label: `round ${Number(round[2])}`,
        ...reviewed,
      });
    } else if (change !== null) {
      const reviewed = reviewRowsOf(section.lines);
      steps.push({
        kind: 'review',
        at: steps.length,
        revision: lastRevision ?? 0,
        label: `change round U${Number(change[1])}`,
        ...reviewed,
      });
    } else if (SPEC_PROBLEMS_HEAD.test(section.head)) {
      for (const line of section.lines) {
        const match = SPEC_PROBLEM_LINE.exec(line.trim());
        if (match === null) continue;
        specProblems.push({ problem: match[3] ?? '', open: (match[4] ?? '') === '' });
      }
    }
  }
  return { steps, specProblems, lastRevision };
}

/** The point a task was completed at: its revision and the step's position (-1 before the ledger's first step). */
interface Completion {
  revision: number;
  at: number;
}

/**
 * The completion of one task: the last implementation step that lists it as completed, or, when none does, the tick in
 * tasks.md, placed after the last implementation step of the ledger's revision. Null when neither signal is there.
 */
function completionOf(
  id: string,
  ticked: boolean,
  scan: Scan,
  headerRevision: number | null,
): Completion | null {
  let listed: ImplementationStep | null = null;
  for (const step of scan.steps) {
    if (step.kind === 'implementation' && id !== '' && step.completed.includes(id)) listed = step;
  }
  if (listed !== null) return { revision: listed.revision, at: listed.at };
  if (!ticked) return null;
  const revision = headerRevision ?? scan.lastRevision ?? 0;
  let at = -1;
  for (const step of scan.steps) {
    if (step.kind === 'implementation' && step.revision === revision) at = step.at;
  }
  return { revision, at };
}

/** The first review round of the same revision recorded after the completion (F5), or null. */
function confirmerOf(completion: Completion, steps: readonly Step[]): ReviewStep | null {
  for (const step of steps) {
    if (
      step.kind === 'review' &&
      step.at > completion.at &&
      step.revision === completion.revision
    ) {
      return step;
    }
  }
  return null;
}

/**
 * The Tasks panel's rows and facts for one feature (p7-tasks-panel, F5). A task is done only when a review round of its
 * revision follows its completion (confirmerOf); a tick alone is not enough. Without a ledger nothing is done. While the
 * build runs, the first task not done is Now (or Paused, with the reason); after a build that ended with open issues, the
 * tasks not done are Issue left. The rest are To do, and the first one after Now says "up next".
 */
export function buildTasksOf(input: BuildTasksInput): BuildTasks {
  const ledger = parseLedger(input.ledgerText);
  const scan = scanLedger(input.ledgerText ?? '');
  const tasks = input.tasksText === null ? [] : taskRowsOf(input.tasksText).rows;

  const confirmed = tasks.map((task) => {
    const completion = completionOf(task.id, task.done, scan, ledger.revision);
    const confirmer = completion === null ? null : confirmerOf(completion, scan.steps);
    return { task, confirmer };
  });

  const ended = ledger.state === 'done';
  const paused = ledger.pausedBy !== '' || ledger.state === 'paused-for-revision';
  const live = ledger.present && !ended && (ledger.state !== '' || paused);
  const outcome = input.outcome ?? ledger.outcome;
  const openProblem = [...scan.specProblems].reverse().find((problem) => problem.open) ?? null;
  const lastReview = [...scan.steps].reverse().find((step) => step.kind === 'review') ?? null;
  const issueText =
    input.openIssues[0] ?? (lastReview?.kind === 'review' ? lastReview.firstIssue : null);

  const nowAt = live ? confirmed.findIndex((item) => item.confirmer === null) : -1;
  const rows: BuildTaskRow[] = confirmed.map(({ task, confirmer }, index) => {
    const base = { id: task.id, title: task.title, upNext: false };
    if (confirmer !== null) {
      return { ...base, state: 'done', confirmedBy: confirmer.label, note: null };
    }
    if (index === nowAt && paused) {
      const reason =
        ledger.pausedBy === 'you'
          ? BUILD_TASK_TEXTS.pausedByYou
          : (openProblem?.problem ?? BUILD_TASK_TEXTS.pausedOnSpec);
      return { ...base, state: 'paused', confirmedBy: null, note: reason };
    }
    if (index === nowAt) {
      const worker =
        ledger.phase === 'reviewing'
          ? BUILD_TASK_TEXTS.reviewer
          : ledger.phase === 'implementing'
            ? BUILD_TASK_TEXTS.writer
            : null;
      return { ...base, state: 'now', confirmedBy: null, note: worker };
    }
    if (ended && outcome === 'Open issues remain') {
      return { ...base, state: 'issue', confirmedBy: null, note: issueText };
    }
    return { ...base, state: 'todo', confirmedBy: null, note: null };
  });

  // The Proposed rows come after the tasks; they are not counted.
  for (const title of input.proposed) {
    rows.push({
      id: '',
      title,
      state: 'proposed',
      confirmedBy: null,
      note: null,
      upNext: false,
    });
  }

  // "up next": the first to-do row after Now, or the first open row when nothing is Now.
  const anchor = nowAt >= 0 ? nowAt + 1 : rows.findIndex((row) => row.state !== 'done');
  if (anchor >= 0) {
    const upAt = rows.findIndex((row, index) => index >= anchor && row.state === 'todo');
    const target = rows[upAt];
    if (target !== undefined) target.upNext = true;
  }

  const done = confirmed.filter((item) => item.confirmer !== null).length;
  const lastFindings = lastReview?.kind === 'review' ? lastReview.findings : 0;
  return {
    rows,
    done,
    total: tasks.length,
    rounds:
      ledger.currentRound !== null && ledger.limit !== null
        ? { current: ledger.currentRound, limit: ledger.limit }
        : null,
    specVersion: ledger.revision === null ? null : ledger.revision + 1,
    issuesLeft: lastFindings > 0 ? lastFindings : input.openIssues.length,
  };
}

/**
 * The derivation for one feature's documents as main read them (FeatureDocs): tasks.md, the ledger and its outcome, and
 * the open issues SUMMARY.md lists. The Workspace's Tasks tab and the Builds page both call it, so they count the same.
 */
export function buildTasksOfDocs(docs: FeatureDocs, proposed: readonly string[] = []): BuildTasks {
  return buildTasksOf({
    tasksText: docs.files['tasks.md'].text,
    ledgerText: docs.build.ledgerText,
    outcome: docs.build.ledger.outcome,
    openIssues: parseSummary(docs.files['SUMMARY.md'].text).openIssues,
    proposed,
  });
}
