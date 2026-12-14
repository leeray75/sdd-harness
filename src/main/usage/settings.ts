// The usage settings store (p9-usage-page-and-budgets, G1, G2, G3). It keeps the user's prices and the monthly budgets in one
// file, `usage-settings.json`, in the app-data folder. The file is written whole and atomically, one write at a time, as
// models.json is (D64). A missing file reads as empty. A bad file is renamed aside with one log line that gives a reason
// code only, and the store starts empty. A failed save changes nothing and returns a fixed reason. The file holds model
// names, provider ids and numbers only: no key, address or header.
//
// Removing a provider removes its budget (the caller decides that the provider is gone, G2); its usage records stay (D69).
// The store reads and writes through the local environment's files part (D41), so it imports no Node file module.

import { dirname } from 'node:path';
import { localEnvironment } from '../env';
import type { Logger } from '../log';
import { writeFileAtomic } from '../tools/atomic-write';
import type { PriceSet, UserPrices } from '../../shared/model-prices';
import {
  isBudgetCents,
  isPriceNumber,
  SETTINGS_REASONS,
  storedModelName,
  type SettingsResult,
} from '../../shared/usage-settings';

/** The settings file's name in the app-data folder. */
export const USAGE_SETTINGS_FILE_NAME = 'usage-settings.json';

const FILE_VERSION = 1;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** One user's price, as the file and the page hold it. An empty cache price is null and uses the input price (G1). */
export interface UsagePriceEntry {
  model: string;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;
}

/** One provider's monthly budget, in whole cents (G3). */
export interface UsageBudgetEntry {
  providerId: string;
  cents: number;
}

export interface UsageSettingsOptions {
  /** The file's full path, in the app-data folder. */
  filePath: string;
  logger: Logger;
  /** Called after each successful save, never after a refusal or on load. A throw is caught. */
  onChange?: () => void;
}

export interface UsageSettingsStore {
  /** Reads the file once. Called at start; a bad file is set aside and the store starts empty. */
  load(): Promise<void>;
  /** The user's prices, keyed by the normalized name. The map is replaced on each save, so a getter always reads the newest. */
  prices(): UserPrices;
  /** The prices, sorted by model name, as copies. */
  priceEntries(): UsagePriceEntry[];
  /** Saves one price (new or replaced). A refusal names the field's reason and changes nothing. */
  savePrice(raw: unknown): Promise<SettingsResult>;
  /** Removes a user's price, so the model goes back to the list price or has none. A name with no price is not an error. */
  resetPrice(raw: unknown): Promise<SettingsResult>;
  /** The budgets, as copies. */
  budgets(): UsageBudgetEntry[];
  /** The budget of a provider in cents, or null when it has none. */
  budgetOf(providerId: string): number | null;
  /** Saves one provider's budget (new or replaced). */
  saveBudget(raw: unknown): Promise<SettingsResult>;
  /** Removes a provider's budget. Used when the provider is removed (G2); a provider with no budget is not an error. */
  removeBudget(raw: unknown): Promise<SettingsResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isNotFound(error: unknown): boolean {
  return isRecord(error) && error['code'] === 'ENOENT';
}

type Checked<T> = { ok: true; value: T } | { ok: false; reason: string };

/** A price from a save or from the file: the fields checked, the name normalized, an empty cache price null. */
function priceFrom(raw: unknown): Checked<UsagePriceEntry> {
  const invalid = { ok: false as const, reason: SETTINGS_REASONS.invalid };
  if (!isRecord(raw) || !onlyKeys(raw, ['model', 'input', 'output', 'cacheRead', 'cacheWrite'])) {
    return invalid;
  }
  const model = storedModelName(raw['model']);
  if (model === null) return { ok: false, reason: SETTINGS_REASONS.model };
  const input = raw['input'];
  const output = raw['output'];
  if (!isPriceNumber(input) || !isPriceNumber(output)) {
    return { ok: false, reason: SETTINGS_REASONS.price };
  }
  const cache = (value: unknown): Checked<number | null> => {
    if (value === undefined || value === null) return { ok: true, value: null };
    return isPriceNumber(value)
      ? { ok: true, value }
      : { ok: false, reason: SETTINGS_REASONS.price };
  };
  const cacheRead = cache(raw['cacheRead']);
  if (!cacheRead.ok) return cacheRead;
  const cacheWrite = cache(raw['cacheWrite']);
  if (!cacheWrite.ok) return cacheWrite;
  return {
    ok: true,
    value: { model, input, output, cacheRead: cacheRead.value, cacheWrite: cacheWrite.value },
  };
}

/** A budget from a save or from the file: a provider id and a whole number of cents in range. */
function budgetFrom(raw: unknown): Checked<UsageBudgetEntry> {
  const invalid = { ok: false as const, reason: SETTINGS_REASONS.invalid };
  if (!isRecord(raw) || !onlyKeys(raw, ['providerId', 'cents'])) return invalid;
  const providerId = raw['providerId'];
  if (typeof providerId !== 'string' || !UUID.test(providerId)) return invalid;
  if (!isBudgetCents(raw['cents'])) return { ok: false, reason: SETTINGS_REASONS.budget };
  return { ok: true, value: { providerId, cents: raw['cents'] } };
}

function sortedPrices(list: readonly UsagePriceEntry[]): UsagePriceEntry[] {
  return [...list].sort((a, b) => (a.model < b.model ? -1 : a.model > b.model ? 1 : 0));
}

/** The user's prices as the map the price lookup reads. A Map, so no name is an Object.prototype key (G1). */
function priceMapOf(list: readonly UsagePriceEntry[]): UserPrices {
  const map = new Map<string, PriceSet>();
  for (const entry of list) {
    map.set(entry.model, {
      input: entry.input,
      output: entry.output,
      ...(entry.cacheRead === null ? {} : { cacheRead: entry.cacheRead }),
      ...(entry.cacheWrite === null ? {} : { cacheWrite: entry.cacheWrite }),
    });
  }
  return map;
}

/** Creates the store over one file. Nothing is read or written until a call needs it. */
export function createUsageSettingsStore(options: UsageSettingsOptions): UsageSettingsStore {
  const { filePath, logger } = options;
  let priceList: UsagePriceEntry[] = [];
  let budgetList: UsageBudgetEntry[] = [];
  let priceMap: UserPrices = new Map();

  // One write at a time, so each save starts from the state the last one left.
  let queue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  function changed(): void {
    try {
      options.onChange?.();
    } catch {
      // The listener failing does not undo the save.
    }
  }

  /** Saves the whole file. True only when it was written; nothing in memory changes until then. */
  async function persist(
    nextPrices: UsagePriceEntry[],
    nextBudgets: UsageBudgetEntry[],
  ): Promise<boolean> {
    try {
      const files = localEnvironment().files;
      await files.mkdir(dirname(filePath), { recursive: true });
      const text = `${JSON.stringify(
        { version: FILE_VERSION, prices: nextPrices, budgets: nextBudgets },
        null,
        2,
      )}\n`;
      const written = await writeFileAtomic(files, filePath, Buffer.from(text, 'utf8'));
      return written.ok;
    } catch {
      return false;
    }
  }

  /** Writes the next state and, when it is written, makes it the current one and tells the owner. */
  async function commit(
    nextPrices: UsagePriceEntry[],
    nextBudgets: UsageBudgetEntry[],
  ): Promise<SettingsResult> {
    const ordered = sortedPrices(nextPrices);
    if (!(await persist(ordered, nextBudgets))) return { ok: false, reason: SETTINGS_REASONS.save };
    priceList = ordered;
    budgetList = nextBudgets;
    priceMap = priceMapOf(ordered);
    changed();
    return { ok: true };
  }

  /** Renames a bad file aside and starts empty. The log line gives a reason code only. */
  async function setAside(reason: string): Promise<void> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    priceList = [];
    budgetList = [];
    priceMap = new Map();
    try {
      await localEnvironment().files.rename(filePath, `${filePath}.corrupt-${stamp}`);
      logger.error(
        `usage settings: ${USAGE_SETTINGS_FILE_NAME} is not valid (reason: ${reason}); it was set aside and the store starts empty`,
      );
    } catch {
      logger.error(
        `usage settings: ${USAGE_SETTINGS_FILE_NAME} is not valid (reason: ${reason}); setting it aside failed, so the store starts empty and the next save replaces it`,
      );
    }
  }

  /** The stored list of prices, or null when a line is not valid or a name is given twice. */
  function storedPrices(list: unknown[]): UsagePriceEntry[] | null {
    const out: UsagePriceEntry[] = [];
    const seen = new Set<string>();
    for (const raw of list) {
      const checked = priceFrom(raw);
      if (!checked.ok || seen.has(checked.value.model)) return null;
      seen.add(checked.value.model);
      out.push(checked.value);
    }
    return out;
  }

  /** The stored list of budgets, or null when a line is not valid or a provider is given twice. */
  function storedBudgets(list: unknown[]): UsageBudgetEntry[] | null {
    const out: UsageBudgetEntry[] = [];
    const seen = new Set<string>();
    for (const raw of list) {
      const checked = budgetFrom(raw);
      if (!checked.ok || seen.has(checked.value.providerId)) return null;
      seen.add(checked.value.providerId);
      out.push(checked.value);
    }
    return out;
  }

  async function loadOnce(): Promise<void> {
    let text: string;
    try {
      text = (await localEnvironment().files.readFile(filePath)).toString('utf8');
    } catch (error) {
      if (isNotFound(error)) {
        priceList = [];
        budgetList = [];
        priceMap = new Map();
        return;
      }
      await setAside('unreadable');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      await setAside('not-json');
      return;
    }
    if (!isRecord(parsed)) {
      await setAside('invalid-file');
      return;
    }
    if (parsed['version'] !== FILE_VERSION) {
      await setAside('version');
      return;
    }
    const prices = Array.isArray(parsed['prices']) ? storedPrices(parsed['prices']) : null;
    if (prices === null) {
      await setAside('invalid-price');
      return;
    }
    const budgets = Array.isArray(parsed['budgets']) ? storedBudgets(parsed['budgets']) : null;
    if (budgets === null) {
      await setAside('invalid-budget');
      return;
    }
    priceList = sortedPrices(prices);
    budgetList = budgets;
    priceMap = priceMapOf(priceList);
  }

  return {
    load: () =>
      enqueue(async () => {
        await loadOnce();
      }),

    prices: () => priceMap,

    priceEntries: () => priceList.map((entry) => ({ ...entry })),

    savePrice: (raw) =>
      enqueue(async (): Promise<SettingsResult> => {
        const checked = priceFrom(raw);
        if (!checked.ok) return { ok: false, reason: checked.reason };
        const next = priceList.filter((entry) => entry.model !== checked.value.model);
        return commit([...next, checked.value], budgetList);
      }),

    resetPrice: (raw) =>
      enqueue(async (): Promise<SettingsResult> => {
        const model = isRecord(raw) ? storedModelName(raw['model']) : null;
        if (model === null) return { ok: false, reason: SETTINGS_REASONS.model };
        if (!priceList.some((entry) => entry.model === model)) return { ok: true };
        return commit(
          priceList.filter((entry) => entry.model !== model),
          budgetList,
        );
      }),

    budgets: () => budgetList.map((entry) => ({ ...entry })),

    budgetOf: (providerId) =>
      budgetList.find((entry) => entry.providerId === providerId)?.cents ?? null,

    saveBudget: (raw) =>
      enqueue(async (): Promise<SettingsResult> => {
        const checked = budgetFrom(raw);
        if (!checked.ok) return { ok: false, reason: checked.reason };
        const next = budgetList.filter((entry) => entry.providerId !== checked.value.providerId);
        return commit(priceList, [...next, checked.value]);
      }),

    removeBudget: (raw) =>
      enqueue(async (): Promise<SettingsResult> => {
        const id = isRecord(raw) ? raw['providerId'] : undefined;
        if (typeof id !== 'string' || !UUID.test(id)) {
          return { ok: false, reason: SETTINGS_REASONS.invalid };
        }
        if (!budgetList.some((entry) => entry.providerId === id)) return { ok: true };
        return commit(
          priceList,
          budgetList.filter((entry) => entry.providerId !== id),
        );
      }),
  };
}
