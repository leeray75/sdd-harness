// The Usage and budgets tab's state and texts (p9-usage-page-and-budgets, G5, G7, G9, G10). Pure: the page draws from a state,
// and its reads apply an answer through these functions, so an older answer never replaces a newer one (the latest gate in
// the page). The throttle keeps the page's reads to at most one a second while records arrive, and always reads once after
// the last push.

import {
  FEATURE_ROWS_SHOWN,
  PERIOD_THIS_MONTH,
  type PriceRow,
  type UsagePageAnswer,
  type UsagePageView,
  type UsageRow,
} from '../../shared/usage-page';

/** The tab's fixed texts (G5, G10). */
export const USAGE_TEXTS = {
  tab: 'Usage and budgets',
  period: 'Period',
  loading: 'Loading the usage…',
  failed: 'The usage could not be read.',
  tryAgain: 'Try again',
  noRecords: 'No usage recorded yet.',
  budgets: 'Monthly budgets',
  budgetsEmpty: 'Add a provider on the Models and providers tab to set a budget.',
  spent: 'Spent',
  budget: 'Budget',
  used: 'Used',
  noBudget: 'No budget',
  setBudget: 'Set budget',
  changeBudget: 'Change',
  removeBudget: 'Remove',
  byFeature: 'By feature',
  byJob: 'By job',
  byModel: 'By model',
  showAll: 'Show all',
  name: 'Name',
  tokens: 'Tokens',
  cost: 'Cost',
  prices: 'Prices',
  pricesEmpty: 'No prices to show yet.',
  addPrice: 'Add a price',
  editPrice: 'Edit',
  useList: 'Use list price',
  removePrice: 'Remove price',
  model: 'Model',
  input: 'Input',
  output: 'Output',
  cacheRead: 'Cache read',
  cacheWrite: 'Cache write',
  source: 'Source',
  actions: 'Actions',
  perMillion: 'Prices are US dollars per million tokens.',
} as const;

/** The dialog that is open over the page, if any. Each is one of the four modal dialogs of G7. */
export type UsageDialog =
  | { kind: 'edit-price'; row: PriceRow }
  | { kind: 'add-price' }
  | { kind: 'set-budget'; providerId: string; name: string; cents: number | null };

/** The page's state: the period picked, the last figures it was given, and what is open. */
export interface UsageState {
  period: string;
  view: UsagePageView | null;
  failed: boolean;
  showAll: boolean;
  dialog: UsageDialog | null;
  /** The fixed reason of a change that was refused or could not be saved, or null (G7). */
  notice: string | null;
}

export const EMPTY_USAGE_STATE: UsageState = {
  period: PERIOD_THIS_MONTH,
  view: null,
  failed: false,
  showAll: false,
  dialog: null,
  notice: null,
};

/**
 * An answer applied: figures replace the shown ones; a refusal or a failed read keeps the figures already shown and sets the
 * failure (G10).
 */
export function applyAnswer(prev: UsageState, answer: UsagePageAnswer): UsageState {
  // A new answer clears the reason of an earlier refused act (R1-3).
  if (!answer.ok) return { ...prev, failed: true };
  return { ...prev, view: answer.page, failed: false, notice: null };
}

/** A failed read with no answer: the figures already shown stay. */
export function applyFailure(prev: UsageState): UsageState {
  return { ...prev, failed: true };
}

/** A new period is picked: the feature table goes back to its first rows, and the shown figures stay until the new ones come. */
export function applyPeriod(prev: UsageState, period: string): UsageState {
  return { ...prev, period, showAll: false };
}

/** The feature table's rows to show, and whether a "Show all" button is needed (G5). */
export function featureRowsShown(
  rows: readonly UsageRow[],
  showAll: boolean,
): { rows: UsageRow[]; more: boolean } {
  if (showAll || rows.length <= FEATURE_ROWS_SHOWN) return { rows: [...rows], more: false };
  return { rows: rows.slice(0, FEATURE_ROWS_SHOWN), more: true };
}

/** The period select's choices: the view's, or "This month" until the first answer comes. */
export function periodOptionsOf(view: UsagePageView | null): Array<{ id: string; label: string }> {
  return view === null ? [{ id: PERIOD_THIS_MONTH, label: 'This month' }] : view.periods;
}

/** A clock, so the throttle is tested without timers: the real one is the default. */
export interface ThrottleClock {
  now(): number;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const realClock: ThrottleClock = {
  now: () => Date.now(),
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * A throttle with a trailing call: `call` runs `run` at once when the last run is at least `gapMs` old, and otherwise once when
 * that gap has passed. Calls in the gap are one trailing run, so the last push is always read (G9). `cancel` drops a pending run.
 */
export function createThrottle(
  run: () => void,
  gapMs: number,
  clock: ThrottleClock = realClock,
): { call(): void; cancel(): void } {
  let last = Number.NEGATIVE_INFINITY;
  let pending: unknown = null;
  return {
    call() {
      if (pending !== null) return;
      const wait = last + gapMs - clock.now();
      if (wait <= 0) {
        last = clock.now();
        run();
        return;
      }
      pending = clock.setTimeout(() => {
        pending = null;
        last = clock.now();
        run();
      }, wait);
    },
    cancel() {
      if (pending !== null) clock.clearTimeout(pending);
      pending = null;
    },
  };
}

/** The gap of the page's reads after pushes: at most one a second (G9). */
export const USAGE_READ_GAP_MS = 1000;
