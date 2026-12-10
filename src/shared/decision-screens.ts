// The Builds page's two decision screens (p7-decision-screens, F5, D63): the spec-problem pause (Build2Paused) and the
// round limit reached (Build3Limit). A pure derivation over the feature's documents (FeatureDocs), the build state
// (BuildStateResult) and the texts the choices use. It decides which screen shows, the facts each one draws, the
// suggested spec change (a hint, or a line diff against the copy taken at Revise) and the proposed tasks. Pure, shared
// code: it imports only from src/shared/, with no Node, Electron or DOM API.

import type { BuildStateResult, FeatureDocs } from './bridge';
import { MAX_REVISIONS, specProblemDetailOf, type SpecProblemDetail } from './build-run';
import { CHOICE_TEXTS } from './choice-texts';
import { taskRowsOf } from './documents-pane';
import { NEXT_BAR_TEXTS } from './next-bar';
import type { LedgerReviewSection } from './spec-docs';
import { parseSummary } from './spec-docs';

/** Which decision screen shows; null when the page draws its normal main column. */
export type DecisionScreen = 'spec-problem' | 'round-limit' | null;

/** The ids of the choices: the paused choices (D59) and the round limit's review actions (D60). */
export type DecisionChoiceId =
  'revise' | 'continue' | 'stop' | 'ask-for-changes' | 'approve-and-push' | 'not-yet';

/** One choice card: its title and text, whether it is recommended, and why it is disabled when it is. */
export interface DecisionChoice {
  id: DecisionChoiceId;
  title: string;
  text: string;
  recommended: boolean;
  enabled: boolean;
  /** The fixed reason a disabled choice shows under it; null when it is enabled. */
  reason: string | null;
}

/** One line of the suggested change: removed and added lines, unchanged context, or the gap of a long unchanged run. */
export interface DiffLine {
  kind: 'removed' | 'added' | 'context' | 'gap';
  text: string;
}

/**
 * The suggested spec change: the hint before Revise, the line diff while a revised spec waits, or a fixed text (no change,
 * a diff too large to show, or no copy of the approved text).
 */
export type SuggestedChange =
  | { kind: 'hint'; text: string }
  | { kind: 'diff'; lines: DiffLine[] }
  | { kind: 'message'; text: string };

/** A task the drafted revision adds: its id and title, as tasks.md writes them. */
export interface ProposedTask {
  id: string;
  title: string;
}

/** The facts of the spec-problem screen (Build2Paused). */
export interface SpecProblemFacts {
  kind: 'spec-problem';
  problem: string;
  /** The step the problem came from, such as "reviewer, round 1"; '' when the ledger does not say. */
  step: string;
  /** The spec card: the spec's words, or the problem text when none are known (specFallback). */
  specCard: string;
  specFallback: boolean;
  /** The source card: the conflicting source, or the fixed "not named" text (sourceNamed false). */
  sourceCard: string;
  sourceNamed: boolean;
  choices: DecisionChoice[];
  /** A revised spec waits for its approval in the chat. */
  revisionWaiting: boolean;
  suggestion: SuggestedChange;
  proposed: ProposedTask[];
}

/** One open issue of the round limit's table: the finding's id, severity, location and problem. */
export interface OpenIssueRow {
  id: string;
  severity: string;
  location: string;
  problem: string;
}

/** The facts of the round-limit screen (Build3Limit). */
export interface RoundLimitFacts {
  kind: 'round-limit';
  roundsUsed: number;
  limit: number;
  issuesLeft: number;
  issues: OpenIssueRow[];
  /** The criteria the last review failed, from its `Failing criteria:` line; empty for an old ledger. */
  failing: string[];
  choices: DecisionChoice[];
}

export type DecisionFacts = SpecProblemFacts | RoundLimitFacts;

/** What the derivation reads: the feature's documents and the build's state (null when no controller is known). */
export interface DecisionInput {
  docs: FeatureDocs;
  build: BuildStateResult | null;
}

/** The fixed texts this file writes. */
export const DECISION_TEXTS = {
  drafted: 'Claude drafts the change after you choose Revise the spec.',
  notNamed: "The source isn't named in the report",
  noCopy: "The approved text isn't available, so the change can't be shown.",
  noChange: 'No change drafted yet.',
  tooLarge: 'The change is too large to show here; open SPECS.md.',
} as const;

/** The most lines of either text the diff is computed for (D63, the diff's cap). */
export const DIFF_MAX_LINES = 2000;

/** The unchanged lines kept on each side of a change. */
const DIFF_CONTEXT = 2;

/** The review section the round limit is about: the last one, when it is a round that ended with issues at the limit. */
function atLimitReview(input: DecisionInput): LedgerReviewSection | null {
  const ledger = input.docs.build.ledger;
  if (ledger.state !== 'done' || ledger.limit === null) return null;
  if (parseSummary(input.docs.files['SUMMARY.md'].text).outcome !== 'Open issues remain')
    return null;
  const last = ledger.reviews.at(-1);
  if (last === undefined || last.kind !== 'round') return null;
  if (last.verdict !== 'ISSUES' || last.round !== ledger.limit) return null;
  return last;
}

/** Whether a revised spec waits for its approval: a copy is held, or the ledger says so (without a controller). */
function revisionWaitingOf(input: DecisionInput): boolean {
  const ledger = input.docs.build.ledger;
  return (
    (input.build?.revisionBase ?? null) !== null ||
    (ledger.resumeOnApprove && ledger.state === 'paused-for-revision')
  );
}

/** The spec-problem screen is shown while the build is paused by a spec problem or a revision waits (D63). */
function isSpecProblem(input: DecisionInput): boolean {
  const pausedBy = input.build === null ? input.docs.build.ledger.pausedBy : input.build.pausedBy;
  return pausedBy === 'spec problem' || revisionWaitingOf(input);
}

/** Which screen the Builds page draws: spec-problem, round-limit, or null for the normal main column. */
export function decisionScreenOf(input: DecisionInput): DecisionScreen {
  if (isSpecProblem(input)) return 'spec-problem';
  if (atLimitReview(input) !== null) return 'round-limit';
  return null;
}

/** The facts of the screen that decisionScreenOf picks; null when the page draws the normal main column. */
export function decisionFactsOf(input: DecisionInput): DecisionFacts | null {
  const screen = decisionScreenOf(input);
  if (screen === 'spec-problem') return specProblemFactsOf(input);
  if (screen === 'round-limit') return roundLimitFactsOf(input);
  return null;
}

// -- the spec-problem screen -----------------------------------------------------------------

function specProblemFactsOf(input: DecisionInput): SpecProblemFacts {
  const ledger = input.docs.build.ledger;
  const detail: SpecProblemDetail | null = specProblemDetailOf(input.docs.build.ledgerText);
  const problem = detail?.problem ?? '';
  const specText = detail?.specText ?? '';
  const source = detail?.source ?? '';
  const revisionWaiting = revisionWaitingOf(input);
  const base = input.build?.revisionBase ?? null;
  const revisionsLeft = input.build?.revisionsLeft ?? MAX_REVISIONS - ((ledger.revision ?? 1) - 1);
  const limitReason = revisionsLeft <= 0 ? CHOICE_TEXTS.limit : null;
  return {
    kind: 'spec-problem',
    problem,
    step: detail?.step ?? '',
    specCard: specText !== '' ? specText : problem,
    specFallback: specText === '',
    sourceCard: source !== '' ? source : DECISION_TEXTS.notNamed,
    sourceNamed: source !== '',
    choices: [
      {
        id: 'revise',
        title: CHOICE_TEXTS.cards.revise.title,
        text: CHOICE_TEXTS.cards.revise.text,
        recommended: true,
        enabled: limitReason === null,
        reason: limitReason,
      },
      {
        id: 'continue',
        title: CHOICE_TEXTS.cards.deviation.title,
        text: CHOICE_TEXTS.cards.deviation.text,
        recommended: false,
        enabled: true,
        reason: null,
      },
      {
        id: 'stop',
        title: CHOICE_TEXTS.cards.stop.title,
        text: CHOICE_TEXTS.cards.stop.text,
        recommended: false,
        enabled: true,
        reason: null,
      },
    ],
    revisionWaiting,
    suggestion: suggestionOf(
      detail?.suggestion ?? '',
      revisionWaiting,
      base,
      input.docs.files['SPECS.md'].text,
    ),
    proposed: base === null ? [] : proposedOf(input.docs.files['tasks.md'].text, base.tasks),
  };
}

/** The hint before Revise; after Revise, the line diff against the copy, or the fixed text that says why there is none. */
function suggestionOf(
  hint: string,
  waiting: boolean,
  base: { spec: string; tasks: string } | null,
  currentSpec: string | null,
): SuggestedChange {
  if (!waiting) {
    return { kind: 'hint', text: hint !== '' ? hint : DECISION_TEXTS.drafted };
  }
  if (base === null) {
    return { kind: 'message', text: DECISION_TEXTS.noCopy };
  }
  return lineChangeOf(base.spec, currentSpec ?? '');
}

/** The lines of a text: line endings normalized, one trailing line break dropped; no lines for ''. */
function linesOf(text: string): string[] {
  const body = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  return body === '' ? [] : body.split('\n');
}

/**
 * The change from the approved text to the current one (D63): equal texts read "No change drafted yet."; a text over
 * DIFF_MAX_LINES lines reads "too large"; otherwise the line diff, with two context lines around each change and a gap
 * line for each longer unchanged run.
 */
export function lineChangeOf(before: string, after: string): SuggestedChange {
  const a = linesOf(before);
  const b = linesOf(after);
  if (a.join('\n') === b.join('\n')) {
    return { kind: 'message', text: DECISION_TEXTS.noChange };
  }
  if (a.length > DIFF_MAX_LINES || b.length > DIFF_MAX_LINES) {
    return { kind: 'message', text: DECISION_TEXTS.tooLarge };
  }
  return { kind: 'diff', lines: diffLines(a, b) };
}

type Op = { kind: 'same' | 'removed' | 'added'; text: string };

/** The line diff of two line lists, by a longest common subsequence; removed lines come before added ones. */
function diffLines(a: string[], b: string[]): DiffLine[] {
  const n = a.length;
  const m = b.length;
  const width = m + 1;
  // table[i * width + j]: the length of the common subsequence of a[i..] and b[j..].
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] =
        a[i] === b[j]
          ? (table[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(table[(i + 1) * width + j] ?? 0, table[i * width + j + 1] ?? 0);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ kind: 'same', text: a[i] ?? '' });
      i++;
      j++;
    } else if ((table[(i + 1) * width + j] ?? 0) >= (table[i * width + j + 1] ?? 0)) {
      ops.push({ kind: 'removed', text: a[i] ?? '' });
      i++;
    } else {
      ops.push({ kind: 'added', text: b[j] ?? '' });
      j++;
    }
  }
  while (i < n) ops.push({ kind: 'removed', text: a[i++] ?? '' });
  while (j < m) ops.push({ kind: 'added', text: b[j++] ?? '' });

  const keep = ops.map(() => false);
  ops.forEach((op, at) => {
    if (op.kind === 'same') return;
    for (
      let k = Math.max(0, at - DIFF_CONTEXT);
      k <= Math.min(ops.length - 1, at + DIFF_CONTEXT);
      k++
    ) {
      keep[k] = true;
    }
  });
  const lines: DiffLine[] = [];
  let gap = false;
  ops.forEach((op, at) => {
    if (keep[at] !== true) {
      if (!gap) lines.push({ kind: 'gap', text: '…' });
      gap = true;
      return;
    }
    gap = false;
    lines.push({ kind: op.kind === 'same' ? 'context' : op.kind, text: op.text });
  });
  return lines;
}

/** The tasks of the current tasks.md whose ids the approved copy does not have (D63); a row with no id is not proposed. */
export function proposedOf(tasksText: string | null, baseTasks: string): ProposedTask[] {
  if (tasksText === null) return [];
  const known = new Set(taskRowsOf(baseTasks).rows.map((row) => row.id));
  return taskRowsOf(tasksText)
    .rows.filter((row) => row.id !== '' && !known.has(row.id))
    .map((row) => ({ id: row.id, title: row.title }));
}

// -- the round-limit screen ------------------------------------------------------------------

function roundLimitFactsOf(input: DecisionInput): RoundLimitFacts | null {
  const last = atLimitReview(input);
  const limit = input.docs.build.ledger.limit;
  if (last === null || limit === null) return null;
  return {
    kind: 'round-limit',
    roundsUsed: last.round ?? limit,
    limit,
    issuesLeft: last.findings.length,
    issues: last.findings.map((row) => ({
      id: row.finding,
      severity: row.severity,
      location: row.location,
      problem: row.problem ?? '',
    })),
    failing: last.failing ?? [],
    choices: [
      {
        id: 'ask-for-changes',
        title: NEXT_BAR_TEXTS.buttons.askForChanges,
        text: '',
        recommended: true,
        enabled: true,
        reason: null,
      },
      {
        id: 'approve-and-push',
        title: NEXT_BAR_TEXTS.buttons.approveAndPush,
        text: '',
        recommended: false,
        enabled: true,
        reason: null,
      },
      {
        id: 'not-yet',
        title: NEXT_BAR_TEXTS.buttons.notYet,
        text: '',
        recommended: false,
        enabled: true,
        reason: null,
      },
    ],
  };
}
