// The budget watch (p9-usage-page-and-budgets, G3, G4, G8). It keeps this month's cost per provider in memory, so the warnings
// need no read of the files on each record. The records are read once at start; every batch written after that is added.
// No record is counted twice or missed, also when a batch is written during the first read:
//   - the store's read calls `onSnapshot` when its turn comes, after every batch written before it and before every batch
//     written after it. A batch whose `add` came before the snapshot is already in the read's records, so it is ignored;
//     one that came after it is kept aside and added once the read's records are in.
//   - if the first read fails, the next batch starts it again, and that batch is in the new read's records.
// The levels are worked out again after a batch, a budget or provider change, a new local month, and the hourly tick. The
// window is told only when the warnings change. Nothing here stops or refuses work (G3). Main only; no Node import.

import type { ModelProvider } from '../../shared/models-overview';
import { providerKindOf, type UsageRecord } from '../../shared/usage';
import {
  addRecord,
  budgetRowsOf,
  localMonthOf,
  warningsOf,
  type BudgetWarning,
  type PageBudget,
  type PageTotal,
} from '../../shared/usage-page';
import type { UsageStore } from './store';

export interface BudgetWatchOptions {
  /** The usage store. Its `read` reports when its snapshot is taken. */
  store: Pick<UsageStore, 'read'>;
  /** The saved providers, read each time the levels are worked out. */
  providersOf: () => readonly ModelProvider[];
  /** The saved budgets, read each time the levels are worked out. */
  budgetsOf: () => readonly PageBudget[];
  /** The clock, in milliseconds since the epoch. Default: Date.now. */
  now?: () => number;
  /** Called only when the warnings change. A throw is caught. */
  onWarnings: (warnings: BudgetWarning[]) => void;
  /** The main log: one fixed line when a read fails. */
  log: { error: (message: string) => void };
}

export interface BudgetWatch {
  /** Starts the first read of the records. Calling it again while a read runs does nothing. */
  start(): void;
  /** Adds the records of a written batch. Called from the store's `onChanged`. */
  add(records: readonly UsageRecord[]): void;
  /** Works the levels out again after a budget or a provider changed. */
  refresh(): void;
  /** Checks the local month: at the start of a month the totals begin again at zero. */
  tick(): void;
  /** The warnings now (G8). */
  warnings(): BudgetWarning[];
}

export function createBudgetWatch(options: BudgetWatchOptions): BudgetWatch {
  const now = options.now ?? Date.now;
  let month = localMonthOf(now());
  let totals = new Map<string, PageTotal>();
  let loaded = false;
  let reading = false;
  let snapshotTaken = false;
  /** Batches written while the first read's snapshot was being taken: they are not in its records. */
  let pending: UsageRecord[] = [];
  let lastSent = '[]';

  /** Starts a new month's totals when the local month has changed. */
  function roll(): void {
    const current = localMonthOf(now());
    if (current === month) return;
    month = current;
    totals = new Map();
  }

  /** Adds this month's request records to the totals (G3). A record of another month, or with no provider, is left out. */
  function apply(records: readonly UsageRecord[]): void {
    for (const record of records) {
      if (record.kind !== 'request' || record.providerId === null) continue;
      if (localMonthOf(record.at) !== month) continue;
      let total = totals.get(record.providerId);
      if (total === undefined) {
        total = { tokens: 0, cost: 0, unpricedTokens: 0, pricedRecords: 0 };
        totals.set(record.providerId, total);
      }
      addRecord(total, record);
    }
  }

  function currentWarnings(): BudgetWarning[] {
    const providers = options.providersOf().map((provider) => ({
      id: provider.id,
      name: provider.name,
      kind: providerKindOf(provider),
    }));
    const rows = budgetRowsOf(providers, options.budgetsOf(), totals);
    return warningsOf(rows, month);
  }

  /** Tells the window when the warnings differ from the last ones told. */
  function publish(): void {
    const warnings = currentWarnings();
    const text = JSON.stringify(warnings);
    if (text === lastSent) return;
    lastSent = text;
    try {
      options.onWarnings(warnings);
    } catch {
      // The window catches up on its next read.
    }
  }

  function startRead(): void {
    if (reading) return;
    reading = true;
    snapshotTaken = false;
    options.store
      .read({
        onSnapshot: () => {
          snapshotTaken = true;
        },
      })
      .then(
        ({ records }) => {
          reading = false;
          roll();
          totals = new Map();
          apply(records);
          apply(pending);
          pending = [];
          loaded = true;
          publish();
        },
        () => {
          reading = false;
          pending = [];
          options.log.error(
            'usage budgets: the records could not be read; it is tried again at the next record',
          );
        },
      );
  }

  return {
    start() {
      startRead();
    },

    add(records) {
      if (!loaded) {
        // The first read has not finished. A batch written before its snapshot is in its records, so it is not added here.
        if (!reading) startRead();
        else if (snapshotTaken) pending.push(...records);
        return;
      }
      roll();
      apply(records);
      publish();
    },

    refresh() {
      roll();
      publish();
    },

    tick() {
      roll();
      publish();
    },

    warnings: () => {
      roll();
      return currentWarnings();
    },
  };
}
