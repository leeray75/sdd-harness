// The three states of the project list's first load (p9-states, G3): not read yet, failed with nothing read before, and read.
// Projects and the Workspace both derive what they draw from this one function, so "No projects yet" and a zero count show
// only after a good read with no projects. A later failure keeps the last list (the caller keeps the overview it has).

import type { ProjectsOverview } from './project-overview';

/** waiting: no answer yet. failed: the first read failed. read: an answer is on screen (it may be a later failure's kept list). */
export type ProjectsLoad = 'waiting' | 'failed' | 'read';

/** The fixed texts of the project list's loading and failure. */
export const PROJECTS_LOAD_TEXTS = {
  waiting: 'Loading the projects…',
  failed: 'The projects could not be loaded.',
  tryAgain: 'Try again',
} as const;

/** The load state from the overview held (null until a read succeeds) and whether the latest read failed. */
export function projectsLoadOf(overview: ProjectsOverview | null, failed: boolean): ProjectsLoad {
  if (overview !== null) return 'read';
  return failed ? 'failed' : 'waiting';
}

/** True when the list is on screen and its latest read failed, so the alert shows above the kept list (G3). */
export function keptAfterFailure(overview: ProjectsOverview | null, failed: boolean): boolean {
  return overview !== null && failed;
}

/** True only after a good read with no projects: the only time "No projects yet" shows. */
export function noProjectsShown(overview: ProjectsOverview | null): boolean {
  return overview !== null && overview.projects.length === 0;
}
