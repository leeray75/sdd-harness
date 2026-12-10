// The Models page's view helpers (p8-providers-overview, G4): plain functions the page calls, with no React and no DOM.
// The derivations are in src/shared/models-overview.ts; these are the page's fixed texts and the rule that applies the
// overview, whether it came from a read or from a push.

import type { ModelsSnapshot } from '../../shared/models-overview';

/** The page's title, subtitle and section headings, as the design draws them (Providers.dc.html). */
export const MODELS_TEXTS = {
  title: 'Models and agents',
  subtitle:
    'Connect hosted or self-hosted models, choose who does what, and see what each agent is allowed to do.',
  addProvider: 'Add provider',
  addServer: 'Add a self-hosted server',
  providers: 'Providers',
  whoDoesWhat: 'Who does what',
  whoHint: 'projects can override this',
  canDo: 'What each agent can do',
  canDoHint: 'built into the app; a project can remove tools, never add them',
  tab: 'Models and providers',
  loading: 'Loading the models…',
  failed: 'The models could not be loaded.',
} as const;

/** The reason the add controls are disabled (G4, the D46 pattern). */
export const ADD_REASON = 'Adding providers comes in a later version.';

/** The state the page holds: the last overview it was given, and whether the read failed. */
export interface ModelsState {
  snapshot: ModelsSnapshot | null;
  failed: boolean;
}

/** The state before any answer. */
export const EMPTY_MODELS_STATE: ModelsState = { snapshot: null, failed: false };

/**
 * The page's update for an overview, from a read or a push: the given overview replaces the held one, and a failed read
 * is cleared. A push is the newest state the store has, so it always wins over a read that is still in flight.
 */
export function applySnapshot(_state: ModelsState, snapshot: ModelsSnapshot): ModelsState {
  return { snapshot, failed: false };
}

/** The state after a failed read: the held overview stays, and the failure shows. */
export function applyFailure(state: ModelsState): ModelsState {
  return { ...state, failed: true };
}

/** The heading's count text, for example "5 connected". */
export function connectedText(count: number): string {
  return `${count} connected`;
}
