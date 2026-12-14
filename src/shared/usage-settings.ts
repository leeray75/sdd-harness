// The usage settings' rules (p9-usage-page-and-budgets, G1, G2, G3, G7): the limits of a price and of a budget, the parse of
// a typed value, and the fixed reasons a refusal gives. Pure: no Node, Electron or DOM API, so the store, the calls and the
// dialogs share it. A reason never repeats what was typed.

import { isModelName } from './model-switch';
import { normalizeModelName } from './model-prices';

/** The highest price a model can have, in US dollars per million tokens (G1). */
export const PRICE_MAX = 10_000;

/** The most decimals a price can have (G1). */
export const PRICE_DECIMALS = 4;

/** The smallest budget, in cents: $0.01 (G3). */
export const BUDGET_MIN_CENTS = 1;

/** The largest budget, in cents: $1,000,000.00 (G3). */
export const BUDGET_MAX_CENTS = 100_000_000;

/** A price, typed or stored: a number from 0 to PRICE_MAX with at most PRICE_DECIMALS decimals. */
export function isPriceNumber(value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (value < 0 || value > PRICE_MAX) return false;
  const scaled = value * 10 ** PRICE_DECIMALS;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

/** A budget, stored: a whole number of cents from BUDGET_MIN_CENTS to BUDGET_MAX_CENTS. */
export function isBudgetCents(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= BUDGET_MIN_CENTS &&
    value <= BUDGET_MAX_CENTS
  );
}

/** The fixed reasons (G2, G7). A reason is shown beside its field, or as the refusal of a save. */
export const SETTINGS_REASONS = {
  model: 'Enter a model name.',
  price: `Enter a number from 0 to ${PRICE_MAX.toLocaleString('en-US')}, with at most ${PRICE_DECIMALS} decimals.`,
  priceRequired: 'Enter a price.',
  budget: 'Enter an amount from $0.01 to $1,000,000.00, with at most 2 decimals.',
  provider: 'That provider cannot have a budget.',
  invalid: 'The change is not valid; nothing was changed.',
  save: 'The change could not be saved; nothing was changed.',
} as const;

/** A price as the window sends it to save (G1): the cache prices are null when left empty. */
export interface UsagePriceRequest {
  model: string;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;
}

/** The result of a save: ok, or a fixed reason with nothing changed. */
export type SettingsResult = { ok: true } | { ok: false; reason: string };

/** The result of a text parse: the value, the empty value (null), or a reason. */
export type ParseResult<T> = { ok: true; value: T | null } | { ok: false; reason: string };

const PRICE_TEXT = /^\d{1,5}(\.\d{1,4})?$/;
const BUDGET_TEXT = /^\d{1,7}(\.\d{1,2})?$/;

/**
 * A typed price as a number. Empty reads as null, which the caller takes as "no value" (an empty cache price uses the input
 * price, G1); `required` turns it into the refusal "Enter a price.". Anything else must match the price pattern.
 */
export function parsePriceText(text: string, required: boolean): ParseResult<number> {
  const typed = text.trim();
  if (typed === '')
    return required
      ? { ok: false, reason: SETTINGS_REASONS.priceRequired }
      : { ok: true, value: null };
  if (!PRICE_TEXT.test(typed)) return { ok: false, reason: SETTINGS_REASONS.price };
  const value = Number(typed);
  return isPriceNumber(value) ? { ok: true, value } : { ok: false, reason: SETTINGS_REASONS.price };
}

/** A typed budget as whole cents: "50", "50.5" and "50.50" are 5000, 5050 and 5050. Null when the text is not an amount. */
export function parseBudgetText(text: string): ParseResult<number> {
  const typed = text.trim();
  if (!BUDGET_TEXT.test(typed)) return { ok: false, reason: SETTINGS_REASONS.budget };
  const [whole = '0', fraction = ''] = typed.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return isBudgetCents(cents)
    ? { ok: true, value: cents }
    : { ok: false, reason: SETTINGS_REASONS.budget };
}

/** The exact keys of a request, or null when the value is not an object with exactly these keys. */
function exactRecord(raw: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const found = Object.keys(record);
  if (found.length !== keys.length || !keys.every((key) => found.includes(key))) return null;
  return record;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The request of a budget save: a saved provider's id and a whole number of cents. Null for any other shape (G9). */
export function parseBudgetRequest(raw: unknown): { providerId: string; cents: number } | null {
  const record = exactRecord(raw, ['providerId', 'cents']);
  if (record === null) return null;
  const providerId = record['providerId'];
  if (typeof providerId !== 'string' || !UUID.test(providerId)) return null;
  return isBudgetCents(record['cents']) ? { providerId, cents: record['cents'] } : null;
}

/** The request of a budget removal: exactly `{ providerId }`, a provider id. Null for any other shape (G9). */
export function parseProviderRequest(raw: unknown): { providerId: string } | null {
  const record = exactRecord(raw, ['providerId']);
  if (record === null) return null;
  const providerId = record['providerId'];
  return typeof providerId === 'string' && UUID.test(providerId) ? { providerId } : null;
}

/** The request of a price reset: exactly `{ model }`. Null for any other shape (G9). */
export function parseModelRequest(raw: unknown): { model: string } | null {
  const record = exactRecord(raw, ['model']);
  if (record === null || typeof record['model'] !== 'string') return null;
  return { model: record['model'] };
}

/**
 * A model name as it is stored and matched: the normalized name (case, one vendor part and one trailing date removed). Null
 * for a name that is not a model name after that, so an empty or a control-character name is refused.
 */
export function storedModelName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = normalizeModelName(raw);
  return isModelName(name) ? name : null;
}
