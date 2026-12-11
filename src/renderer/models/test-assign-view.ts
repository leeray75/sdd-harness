// The Test and assign step's view helpers (p8-test-and-assign, G7): plain functions the step calls, with no React and no
// DOM. The picker's cap, the rows' texts, the job cards' ticks and the fixed texts live here, so the rules can be unit
// tested. The derivations (Good for, the suggestions, the card lines, the changes) are in src/shared/test-assign.ts.

import type { JobId } from '../../shared/agent-protocol';
import type { Assignments, ModelProbeSummary, ProbeStatus } from '../../shared/models-overview';
import {
  assignmentChangesOf,
  type AssignmentChange,
  type GoodFor,
  type JobSuggestion,
  type TestedModel,
} from '../../shared/test-assign';

/**
 * The tone of a Good for chip (user change to step 3, design Models3Test): green for the two labels that can do the
 * writing or reviewing jobs, plain for chat only, and the red tone for not usable. The words always show.
 */
export type GoodTone = 'ok' | 'plain' | 'bad';

export function goodToneOf(label: GoodFor): GoodTone {
  if (label === 'writing code' || label === 'reviewing') return 'ok';
  if (label === 'chat only') return 'plain';
  return 'bad';
}

/** At most this many models can be ticked for one test run (G7). */
export const PICK_LIMIT = 5;

/** The hint under the picker once the limit is reached. */
export const PICK_HINT = 'Test up to 5 models at a time';

/** The note under the results table (G7). */
export const RESULTS_NOTE =
  'Models that fail "Use tools" can\'t be picked for writing or reviewing code: agents need tools to do those jobs.';

/** The text of a failed call that threw or did not answer. Fixed, with nothing the user typed. */
export const STEP_FAILED_TEXT = 'The action failed.';

/** The heading of the wizard's title row when the step is reached from the wizard. */
export const WIZARD_TITLE = 'Add a self-hosted server';

/** The models ticked when the listing arrives: all of them at five or fewer, none above that (G7). */
export function initialTicks(models: readonly string[]): string[] {
  return models.length <= PICK_LIMIT ? [...models] : [];
}

/** Ticks or unticks one model. A tick past the limit is refused, so the list never holds more than the limit. */
export function toggleTick(ticked: readonly string[], model: string): string[] {
  if (ticked.includes(model)) return ticked.filter((item) => item !== model);
  return ticked.length >= PICK_LIMIT ? [...ticked] : [...ticked, model];
}

/** An unticked box is disabled once the limit is reached; a ticked box can always be unticked. */
export function tickDisabled(ticked: readonly string[], model: string): boolean {
  return !ticked.includes(model) && ticked.length >= PICK_LIMIT;
}

/** The words of a status. Every status cell shows its word, so no colour alone carries it. */
export function statusWord(status: ProbeStatus): string {
  return status;
}

/** Context reads as "<n>k" (whole thousands), or a dash when it is not known. */
export function contextText(contextWindow: number | null): string {
  return contextWindow === null ? '—' : `${Math.floor(contextWindow / 1000)}k`;
}

/** Speed reads as "<n> tok/s", or a dash when it is not known. */
export function speedText(tokensPerSecond: number | null): string {
  return tokensPerSecond === null ? '—' : `${Math.round(tokensPerSecond)} tok/s`;
}

/** One row of the results table: a model, and what its test shows now. */
export interface ResultRow {
  model: string;
  /** The row's call is running now. */
  testing: boolean;
  /** The row's call is queued behind the one running. */
  waiting: boolean;
  /** The stored or new summary, or null before the test has answered. */
  summary: ModelProbeSummary | null;
  /** The fixed reason a call failed, or null. */
  reason: string | null;
}

/** The rows in their order, with each row's state filled in from the run's state. */
export function resultRowsOf(
  order: readonly string[],
  summaryOf: (model: string) => ModelProbeSummary | undefined,
  reasons: Readonly<Record<string, string>>,
  current: string | null,
  queued: readonly string[],
): ResultRow[] {
  return order.map((model) => ({
    model,
    testing: current === model,
    waiting: current !== model && queued.includes(model),
    summary: summaryOf(model) ?? null,
    reason: reasons[model] ?? null,
  }));
}

/**
 * The models a run tests, in the listing's order: the ticked ones, at most the limit. Models already tested are tested
 * again, so the stored summary is replaced with the newest one.
 */
export function runQueueOf(models: readonly string[], ticked: readonly string[]): string[] {
  return models.filter((model) => ticked.includes(model)).slice(0, PICK_LIMIT);
}

/** The order of the rows after a run: the rows already there, then any newly queued model not yet among them. */
export function rowOrderAfter(order: readonly string[], queue: readonly string[]): string[] {
  return [...order, ...queue.filter((model) => !order.includes(model))];
}

/**
 * The changes Save and use sends (G6, revision 1): the ticked jobs in the given order, through the shared rule. A writer
 * or reviewer whose previous model did not pass Use tools gets its model slot only, so no refused backup is sent.
 */
export function changesToSave(
  order: readonly JobId[],
  ticks: Readonly<Record<JobId, boolean>>,
  suggestions: Record<JobId, JobSuggestion>,
  assignments: Assignments,
  tested: readonly TestedModel[],
): AssignmentChange[] {
  const chosen = order.filter((job) => ticks[job]);
  return assignmentChangesOf(chosen, suggestions, assignments, tested);
}
