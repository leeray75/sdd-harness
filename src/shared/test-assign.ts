// The test-and-assign step's shared types and derivation (p8-test-and-assign, D66; the reviewer rule of D76). The call answers the window
// receives, the assignment change Save and use sends, and the pure functions that turn a model's test summary into
// its "Good for" label, the jobs' suggested models, the Reviews code choice, the job card lines and the changes Save
// and use applies. Shared by both sides, so it imports only from src/shared/ and no Node, Electron or DOM API.

import { JOB_IDS, type JobId } from './agent-protocol';
import {
  READER_CONTEXT_FLOOR,
  type Assignments,
  type ModelInfo,
  type ModelProbeSummary,
  type ModelRef,
} from './models-overview';

/** The answer of List models: the round trip time and the listed models, or the fixed reason it failed. */
export type ListingAnswer =
  { ok: true; latencyMs: number; models: ModelInfo[] } | { ok: false; reason: string };

/** The answer of Test a model: its summary, or the fixed reason it failed. Nothing else comes back. */
export type ProbeAnswer = { ok: true; summary: ModelProbeSummary } | { ok: false; reason: string };

/** The answer of Save and use: done, or the fixed reason the first refused change gave. */
export type AssignAnswer = { ok: true } | { ok: false; reason: string };

/** The answer of Add a server: done with the saved provider's id, or the fixed reason it was refused. */
export type AddServerAnswer = { ok: true; id: string } | { ok: false; reason: string };

/** One change to a job's slot, applied by the store's setAssignment in order. A null ref clears the slot. */
export interface AssignmentChange {
  job: JobId;
  slot: 'model' | 'backup';
  ref: ModelRef | null;
}

// ---------------------------------------------------------------------------------------------
// The derivation (G6)
// ---------------------------------------------------------------------------------------------

/** A model that was tested here: its reference (provider and model) and its stored summary. */
export interface TestedModel {
  ref: ModelRef;
  summary: ModelProbeSummary;
}

/** The "Good for" label of a tested model: a fixed rule on its three results (D66). */
export type GoodFor = 'writing code' | 'reviewing' | 'chat only' | 'not usable';

/** The fixed reasons a job has no suggested model (G6). */
export const SUGGESTION_REASONS: Readonly<
  Record<'writer' | 'reviewer' | 'planner' | 'reader', string>
> = {
  writer: 'No model here passed all three tests',
  reviewer: 'No model here passed Use tools',
  planner: 'No model here passed all planning tests',
  reader: 'No model here has the context to read big files',
};

/** The checkbox on the Reviews code card that picks the writer's model instead of the first suggestion (D76). */
export const SAME_MODEL_TICK_TEXT = 'Use the same model as Writes code';

/**
 * The "Good for" label of a summary (D66): all three passed is writing code; chat and tool use passed and the edit
 * probe did not is reviewing; chat passed and tool use did not is chat only; chat not passed is not usable.
 */
export function goodForOf(summary: ModelProbeSummary): GoodFor {
  if (summary.chat !== 'passed') return 'not usable';
  if (summary.toolUse !== 'passed') return 'chat only';
  return summary.editRun === 'passed' ? 'writing code' : 'reviewing';
}

/** The context rule of the planner and the reader (G6): a window not known to be under the floor qualifies. */
function contextOk(summary: ModelProbeSummary): boolean {
  return summary.contextWindow === null || summary.contextWindow >= READER_CONTEXT_FLOOR;
}

/** A model's speed for ranking: an unknown speed counts as the slowest. */
function speedOf(summary: ModelProbeSummary): number {
  return summary.tokensPerSecond ?? Number.NEGATIVE_INFINITY;
}

/** Orders the fastest first; equal speeds compare as 0, so a stable sort keeps the tested order. */
function rankOf(a: ModelProbeSummary, b: ModelProbeSummary): number {
  const x = speedOf(a);
  const y = speedOf(b);
  if (x === y) return 0;
  return x < y ? 1 : -1;
}

/** One job's suggestion: the model, or null with the job's fixed reason when no tested model qualifies. */
export type JobSuggestion = { ref: ModelRef; reason: null } | { ref: null; reason: string };

/** The qualifying test per job (G6). A reviewer qualifies with Chat and Use tools (D66, unchanged by D76). */
function qualifies(
  job: 'writer' | 'reviewer' | 'planner' | 'reader',
  summary: ModelProbeSummary,
): boolean {
  const allPassed =
    summary.chat === 'passed' && summary.toolUse === 'passed' && summary.editRun === 'passed';
  const chatAndTools = summary.chat === 'passed' && summary.toolUse === 'passed';
  switch (job) {
    case 'writer':
      return allPassed;
    case 'reviewer':
      return chatAndTools;
    case 'planner':
      return allPassed && contextOk(summary);
    case 'reader':
      return summary.chat === 'passed' && contextOk(summary);
  }
}

/** Whether two references name the same provider and model. */
export function sameRef(a: ModelRef, b: ModelRef): boolean {
  return a.provider === b.provider && a.model === b.model;
}

/**
 * Whether a model qualifies to review (D76, the rule of D66): it was tested here, its provider is still saved, and it
 * passed Chat and Use tools.
 */
export function qualifiesToReview(
  ref: ModelRef,
  tested: readonly TestedModel[],
  providers: readonly { id: string }[],
): boolean {
  if (!providers.some((provider) => provider.id === ref.provider)) return false;
  return tested.some((entry) => sameRef(entry.ref, ref) && qualifies('reviewer', entry.summary));
}

/**
 * The model the writer will have after Save and use (D76): its suggestion when Writes code is ticked and has one;
 * otherwise its saved model; otherwise its suggestion; otherwise none.
 */
export function writerModelOf(
  writerSuggestion: ModelRef | null,
  writerTicked: boolean,
  savedWriter: ModelRef | null,
): ModelRef | null {
  if (writerTicked && writerSuggestion !== null) return writerSuggestion;
  return savedWriter ?? writerSuggestion;
}

/**
 * The suggested model of each job (G6, D76): the fastest tested model that qualifies, ties going to the tested order. A
 * tested model whose provider is no longer saved is not suggested. The reviewer's first suggestion is the fastest
 * qualifying model that is not the writer's model (see writerModelOf); when there is none, it is the fastest qualifying
 * model, which is then the writer's model. The writer's suggestion does not depend on the reviewer.
 */
export function suggestionsOf(
  tested: readonly TestedModel[],
  providers: readonly { id: string }[],
  assignments: Pick<Assignments, 'writer'> = { writer: { model: null, backup: null } },
  writerTicked = false,
): Record<JobId, JobSuggestion> {
  const saved = tested.filter((entry) => providers.some((p) => p.id === entry.ref.provider));
  // Stable sort: equal speeds keep the tested order.
  const bySpeed = [...saved].sort((a, b) => rankOf(a.summary, b.summary));
  const fastest = (
    job: 'writer' | 'reviewer' | 'planner' | 'reader',
    exclude: ModelRef | null,
  ): JobSuggestion => {
    const other = bySpeed.find(
      (entry) =>
        qualifies(job, entry.summary) && !(exclude !== null && sameRef(exclude, entry.ref)),
    );
    // The reviewer falls back to the writer's model when no other model qualifies (D76).
    const pick =
      other ??
      (job === 'reviewer' ? bySpeed.find((entry) => qualifies(job, entry.summary)) : undefined);
    return pick === undefined
      ? { ref: null, reason: SUGGESTION_REASONS[job] }
      : { ref: pick.ref, reason: null };
  };
  const writer = fastest('writer', null);
  const writerModel = writerModelOf(writer.ref, writerTicked, assignments.writer.model);
  return {
    planner: fastest('planner', null),
    writer,
    reviewer: fastest('reviewer', writerModel),
    reader: fastest('reader', null),
  };
}

/** The Reviews code choice and the suggestions the card and Save and use both read (D76). */
export interface TestAssignPlan {
  /** Each job's suggestion. The reviewer's is the model Reviews code would save (the writer's when the choice is on). */
  suggestions: Record<JobId, JobSuggestion>;
  /** The writer's model after Save and use, or null. */
  writerModel: ModelRef | null;
  /** Whether the checkbox "Use the same model as Writes code" is shown: it is hidden unless it can change the choice. */
  sameOffered: boolean;
  /** Whether the Reviews code card saves the writer's model: the checkbox is shown and ticked. */
  sameOn: boolean;
  /** Whether the note shows: the model Reviews code would save is the writer's model. */
  note: boolean;
}

/**
 * The one pure rule of the Reviews code choice (D76, AC6). The card's line, its note and Save and use all read this result.
 * The checkbox's visibility compares the writer's model with the first suggestion, not with the final model, so it stays
 * visible once ticked. While it is hidden, its state has no effect.
 */
export function testAssignPlanOf(
  tested: readonly TestedModel[],
  providers: readonly { id: string }[],
  assignments: Pick<Assignments, 'writer'>,
  writerTicked: boolean,
  sameTicked: boolean,
): TestAssignPlan {
  const first = suggestionsOf(tested, providers, assignments, writerTicked);
  const writerModel = writerModelOf(first.writer.ref, writerTicked, assignments.writer.model);
  const firstReviewer = first.reviewer.ref;
  const sameOffered =
    writerModel !== null &&
    firstReviewer !== null &&
    qualifiesToReview(writerModel, tested, providers) &&
    !sameRef(writerModel, firstReviewer);
  const sameOn = sameOffered && sameTicked;
  const reviewer: JobSuggestion =
    sameOn && writerModel !== null ? { ref: writerModel, reason: null } : first.reviewer;
  const note = reviewer.ref !== null && writerModel !== null && sameRef(reviewer.ref, writerModel);
  return {
    suggestions: { ...first, reviewer },
    writerModel,
    sameOffered,
    sameOn,
    note,
  };
}

/**
 * A model's name in the UI (G6): its id, with its provider's name when that provider is not the one tested here. A
 * provider that is no longer saved gives its id alone.
 */
export function modelNameOf(
  ref: ModelRef,
  providers: readonly { id: string; name: string }[],
  testedProvider: string,
): string {
  const provider = providers.find((candidate) => candidate.id === ref.provider);
  if (provider === undefined || ref.provider === testedProvider) return ref.model;
  return `${ref.model} · ${provider.name}`;
}

/**
 * A job card's line (G6): "<model> · " then one of: replaces <current>, which becomes the backup; no model is set for
 * this job yet; already used for this job. A job with no suggested model shows its fixed reason instead.
 */
export function cardLineOf(
  suggestion: JobSuggestion,
  current: ModelRef | null,
  providers: readonly { id: string; name: string }[],
  testedProvider: string,
  blocked = false,
): string {
  if (suggestion.ref === null) return suggestion.reason;
  const name = modelNameOf(suggestion.ref, providers, testedProvider);
  if (current === null) return `${name} · no model is set for this job yet`;
  if (sameRef(current, suggestion.ref)) return `${name} · already used for this job`;
  const old = modelNameOf(current, providers, testedProvider);
  if (blocked) {
    return `${name} · replaces ${old}, which can't be the backup because it hasn't passed Use tools`;
  }
  return `${name} · replaces ${old}, which becomes the backup`;
}

/** Whether a model has a stored Use tools result of passed (revision 1). */
export function toolUsePassedOf(ref: ModelRef, tested: readonly TestedModel[]): boolean {
  return tested.some((entry) => sameRef(entry.ref, ref) && entry.summary.toolUse === 'passed');
}

/**
 * Whether a job's previous model may not become its backup (revision 1, G4). For a writer or reviewer, a previous model
 * with no stored Use tools result of passed is refused as a backup, so Save and use keeps the backup as it is.
 */
export function backupBlockedOf(
  job: JobId,
  current: ModelRef | null,
  tested: readonly TestedModel[],
): boolean {
  if (job !== 'writer' && job !== 'reviewer') return false;
  return current !== null && !toolUsePassedOf(current, tested);
}

/**
 * The changes Save and use applies (G6): for each ticked job with a suggestion, the model slot gets the suggestion and,
 * when the job had a model, the backup slot gets the previous model. A job already using the suggestion gets no change.
 * Changes come in the job order, and each job's model change comes before its backup change. For a writer or reviewer
 * whose previous model has no stored Use tools result of passed (revision 1), only the model slot changes and the backup
 * is kept, so no change asks for a backup G4 would refuse.
 */
export function assignmentChangesOf(
  ticked: readonly JobId[],
  suggestions: Record<JobId, JobSuggestion>,
  assignments: Assignments,
  tested: readonly TestedModel[] = [],
): AssignmentChange[] {
  const changes: AssignmentChange[] = [];
  for (const job of JOB_IDS) {
    if (!ticked.includes(job)) continue;
    const suggestion = suggestions[job].ref;
    if (suggestion === null) continue;
    const current = assignments[job].model;
    if (current !== null && sameRef(current, suggestion)) continue;
    changes.push({ job, slot: 'model', ref: suggestion });
    if (current !== null && !backupBlockedOf(job, current, tested)) {
      changes.push({ job, slot: 'backup', ref: current });
    }
  }
  return changes;
}
