// The Usage and budgets page's calls (p9-usage-page-and-budgets, G9, D3). The window reads the page's figures, saves and resets
// a price, saves and removes a budget, and reads the current warnings through these. Each call checks the sender (only the
// app's own window) and the exact input in main, as the other calls do; a refusal is a fixed text that repeats nothing from
// the input. These are the user's own actions, so no agent tool can reach them (D3). Main only, no Node import: the store,
// the registry's projects, the sessions and the budget watch are injected.
//
// Pushes: `recordsWritten` follows every written batch, chats with no feature included, and `settingsChanged` follows every
// settings change; each tells the window that the page should read again. The existing per-feature push is unchanged.

import type { HumanActionSender } from '../human/channel';
import type { ModelProvider, JobSlot } from '../../shared/models-overview';
import {
  parsePageRequest,
  PAGE_READ_FAILED,
  PAGE_REFUSED,
  usagePageOf,
  type PageLink,
  type UsagePageAnswer,
  type BudgetWarning,
} from '../../shared/usage-page';
import {
  parseBudgetRequest,
  parseModelRequest,
  parseProviderRequest,
  SETTINGS_REASONS,
  type SettingsResult,
} from '../../shared/usage-settings';
import type { UsageRecord } from '../../shared/usage';
import type { UsageSettingsStore } from './settings';
import type { UsageStore } from './store';

export interface UsagePageCallsDeps {
  /** True only for the app's own window. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The usage store. A read waits for the pending batches. */
  store: Pick<UsageStore, 'read'>;
  /** The settings store: the prices and the budgets, and their saves. */
  settings: Pick<
    UsageSettingsStore,
    | 'prices'
    | 'priceEntries'
    | 'budgets'
    | 'savePrice'
    | 'resetPrice'
    | 'saveBudget'
    | 'removeBudget'
  >;
  /** The saved providers now. */
  providersOf: () => readonly ModelProvider[];
  /** Each job's model and backup now. */
  assignmentsOf: () => ReadonlyArray<Pick<JobSlot, 'model' | 'backup'>>;
  /** The chats linked to a feature, of every project. */
  linksOf: () => PageLink[];
  /** A project's name, or null when it is no longer in the app. */
  projectNameOf: (project: string) => string | null;
  /** The clock, in milliseconds since the epoch. */
  now: () => number;
  /** The warnings now (G8). */
  warnings: () => BudgetWarning[];
  /** Called at each page read: a new local month is noticed then (G4). */
  onRead?: () => void;
  /** Tells the window to read the page again. A throw is caught. */
  push: () => void;
  /** The main log: one fixed line when a read fails. */
  log: { error: (message: string) => void };
}

export interface UsagePageCalls {
  /** The page's figures for a period. A refusal or a failed read is a fixed reason; figures already shown stay on the window. */
  page(sender: HumanActionSender, raw: unknown): Promise<UsagePageAnswer>;
  /** Saves a user's price (G1). A refusal is the field's fixed reason, and nothing changes. */
  savePrice(sender: HumanActionSender, raw: unknown): Promise<SettingsResult>;
  /** Puts a model back to the list price, or removes a price for a name the table does not have (G1). */
  resetPrice(sender: HumanActionSender, raw: unknown): Promise<SettingsResult>;
  /** Saves a provider's monthly budget (G3). Only a hosted provider or a server not marked private can have one. */
  saveBudget(sender: HumanActionSender, raw: unknown): Promise<SettingsResult>;
  /** Removes a provider's monthly budget. */
  removeBudget(sender: HumanActionSender, raw: unknown): Promise<SettingsResult>;
  /** The current warnings (G8). Empty for a sender that is not the window. */
  warnings(sender: HumanActionSender): Promise<BudgetWarning[]>;
  /** A written batch was stored: the page reads again. Nothing is pushed for an empty batch. */
  recordsWritten(records: readonly UsageRecord[]): void;
  /** A price or a budget changed: the page reads again. */
  settingsChanged(): void;
}

export function createUsagePageCalls(deps: UsagePageCallsDeps): UsagePageCalls {
  const pushed = (): void => {
    try {
      deps.push();
    } catch {
      // The window catches up on its next read.
    }
  };

  /** A provider can have a budget when it is a hosted one or a server not marked private (G3). */
  function canHaveBudget(providerId: string): boolean {
    const provider = deps.providersOf().find((candidate) => candidate.id === providerId);
    if (provider === undefined) return false;
    return provider.kind === 'hosted' || provider.private !== true;
  }

  return {
    async page(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: PAGE_REFUSED };
      const request = parsePageRequest(raw);
      if (request === null) return { ok: false, reason: PAGE_REFUSED };
      deps.onRead?.();
      let records: readonly UsageRecord[];
      try {
        records = (await deps.store.read()).records;
      } catch {
        deps.log.error('usage page: the records could not be read');
        return { ok: false, reason: PAGE_READ_FAILED };
      }
      const page = usagePageOf({
        records,
        now: deps.now(),
        period: request.period,
        providers: deps.providersOf(),
        budgets: deps.settings.budgets(),
        assignments: deps.assignmentsOf(),
        userPrices: deps.settings.priceEntries(),
        links: deps.linksOf(),
        projectNameOf: deps.projectNameOf,
      });
      return { ok: true, page };
    },

    async savePrice(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: SETTINGS_REASONS.invalid };
      return deps.settings.savePrice(raw);
    },

    async resetPrice(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: SETTINGS_REASONS.invalid };
      if (parseModelRequest(raw) === null) return { ok: false, reason: SETTINGS_REASONS.model };
      return deps.settings.resetPrice(raw);
    },

    async saveBudget(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: SETTINGS_REASONS.invalid };
      const request = parseBudgetRequest(raw);
      if (request === null) return { ok: false, reason: SETTINGS_REASONS.invalid };
      if (!canHaveBudget(request.providerId))
        return { ok: false, reason: SETTINGS_REASONS.provider };
      return deps.settings.saveBudget(request);
    },

    async removeBudget(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: SETTINGS_REASONS.invalid };
      const request = parseProviderRequest(raw);
      if (request === null) return { ok: false, reason: SETTINGS_REASONS.invalid };
      return deps.settings.removeBudget(request);
    },

    async warnings(sender) {
      if (!deps.isTrustedSender(sender)) return [];
      return deps.warnings();
    },

    recordsWritten(records) {
      if (records.length > 0) pushed();
    },

    settingsChanged() {
      pushed();
    },
  };
}
