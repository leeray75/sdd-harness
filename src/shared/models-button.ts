// The Models button of the Workspace header (p8-backup-switch-over, G7, D68). A pure derivation over the model state the
// window reads (ModelState, G6): the button's text, its accessible name and whether it is offline. Shared by both sides, so
// it imports no Node, Electron or DOM API. Every text is fixed words and model names the state already holds: no address,
// header or key.

import type { JobModelRow, ModelState } from './chat-run';
import { JOB_TITLES } from './models-overview';

/** The text when no job has a model. */
export const MODELS_NOT_SET_TEXT = 'Models: not set';

/** The words added to the text while any job's main model is offline (G7). */
export const OFFLINE_SUFFIX = ' · offline';

/** The jobs the button reads, in the order the planner's model comes first. */
const JOBS: readonly JobModelRow['job'][] = ['planner', 'writer', 'reviewer'];

/** What the button shows. */
export interface ModelsButtonView {
  /** "Models: <model>" with " + N more" and, when offline, " · offline". */
  text: string;
  /** The accessible name: the text, then the jobs that are offline, then what a click does. */
  label: string;
  /** True when any of the three jobs' main models is offline: the dot and the button turn red. */
  offline: boolean;
  /** True when no job has a model: the dot is muted. */
  notSet: boolean;
}

/**
 * The button of a model state (G7). The base model is the planner's; with no planner model it is the first job's that has
 * one. " + N more" counts the other models of the writer and the reviewer that differ from it and from each other. With no
 * model at all it is "Models: not set". Offline is any of the three rows' flags.
 */
export function modelsButtonOf(state: ModelState | null): ModelsButtonView {
  const rows = state?.project?.rows ?? [];
  const rowOf = (job: JobModelRow['job']): JobModelRow | undefined =>
    rows.find((row) => row.job === job);
  const base = JOBS.map((job) => rowOf(job)?.model ?? null).find((model) => model !== null) ?? null;
  const offlineJobs = JOBS.filter((job) => rowOf(job)?.offline === true);
  const offline = offlineJobs.length > 0;

  let text: string;
  if (base === null) {
    text = MODELS_NOT_SET_TEXT;
  } else {
    const others = new Set<string>();
    for (const job of ['writer', 'reviewer'] as const) {
      const model = rowOf(job)?.model ?? null;
      if (model !== null && model !== base) others.add(model);
    }
    text = others.size === 0 ? `Models: ${base}` : `Models: ${base} + ${others.size} more`;
  }
  if (offline) text += OFFLINE_SUFFIX;

  const offlineNames = offlineJobs.map((job) => JOB_TITLES[job]).join(', ');
  const label = `${text}${offline ? `. Offline: ${offlineNames}` : ''}. Opens Models and agents`;
  return { text, label, offline, notSet: base === null };
}
