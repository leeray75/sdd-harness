// The window's model derivations (p8-routing-and-self-hosted-only, G7, D67). Pure: no Node, Electron or DOM import. They
// read the model state the call returns (ModelState, G6) and give each surface its text: the banner, the New feature
// chip, the message box's send refusal, the Builds start and the Who does what card. Texts are fixed; none holds an
// address, a header or a key.

import {
  CHAT_RUN_REASONS,
  type JobModelRow,
  type ModelSource,
  type ModelState,
  type ProjectModelState,
} from './chat-run';

/** The chip text when a job has a model (G7). */
export const MODEL_READY_TEXT = 'Model ready';

/** The chip and card text when a job has no model and the row gives no refusal (G7). */
export const NO_MODEL_TEXT = 'No model connected';

/** The Who does what card's Change reason (G7): Change stays disabled and points to Models and agents. */
export const CHANGE_MODELS_REASON = 'Change models in Models and agents';

/** The card's row text for Reads big files (G7): no job runs it yet. */
export const NOT_USED_YET_TEXT = 'Not used yet';

/** The card's subtitle per source (G7). */
export const SOURCE_SUBTITLE: Readonly<Record<ModelSource, string>> = {
  defaults: 'from your defaults',
  'self-hosted-only': 'self-hosted only',
  dev: "from the app's dev model",
};

/** The row of one job in a project's model state, or null when there is no project or no such row. */
export function jobRowOf(
  project: ProjectModelState | null,
  job: JobModelRow['job'],
): JobModelRow | null {
  return project?.rows.find((row) => row.job === job) ?? null;
}

/** The row of one job in a model state, or null when the state has no project or no such row. */
export function rowOf(state: ModelState | null, job: JobModelRow['job']): JobModelRow | null {
  return jobRowOf(state?.project ?? null, job);
}

/** The project's model state, or null when there is none. */
export function projectOf(state: ModelState | null): ProjectModelState | null {
  return state?.project ?? null;
}

/** The banner shows while no planner model is available app-wide (G7). Before the first read it does not show. */
export function bannerShown(state: ModelState | null): boolean {
  return state !== null && !state.connected;
}

/**
 * The reason a job cannot start or send, or null when it has a model (G7). A row with no model gives its refusal; the
 * no-model text is the fallback. No row (not read yet, or no project) blocks nothing.
 */
export function modelReasonOf(row: JobModelRow | null): string | null {
  if (row === null || row.model !== null) return null;
  return row.refusal ?? NO_MODEL_TEXT;
}

/**
 * The New feature screen's reason for a row (G7): the planner's refusal, except that the no-model refusal reads as the
 * start cards' wording, NO_MODEL_TEXT. The message box keeps the refusal's own text.
 */
export function startReasonOf(row: JobModelRow | null): string | null {
  const reason = modelReasonOf(row);
  return reason === CHAT_RUN_REASONS.noModel ? NO_MODEL_TEXT : reason;
}

/** The New feature chip's text: "Model ready", or the planner's reason (G7). */
export function chipModelText(reason: string | null): string {
  return reason ?? MODEL_READY_TEXT;
}

/** The Who does what card's model cell for a job: its model name, or its reason. */
export function modelCellOf(row: JobModelRow | null): string {
  if (row === null) return NO_MODEL_TEXT;
  if (row.model !== null) return row.model;
  return row.refusal ?? NO_MODEL_TEXT;
}
