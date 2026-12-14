// The price and budget dialogs' form rules (p9-usage-page-and-budgets, G1, G3, G7). Pure: a field's reason is the shared fixed
// text, shown beside the field, and nothing is saved while a field has one. The window sends the request to main, which checks
// it again (G9).

import type { PriceRow } from '../../shared/usage-page';
import {
  parseBudgetText,
  parsePriceText,
  SETTINGS_REASONS,
  storedModelName,
  type UsagePriceRequest,
} from '../../shared/usage-settings';

/** The typed values of a price form. The cache fields are empty when they use the input price (G1). */
export interface PriceFormValues {
  model: string;
  input: string;
  output: string;
  cacheRead: string;
  cacheWrite: string;
}

export type PriceField = 'model' | 'input' | 'output' | 'cacheRead' | 'cacheWrite';

/** The reason beside each field that has one. A field with none is left out. */
export type PriceFormProblems = Partial<Record<PriceField, string>>;

/** The price form's problems. `modelRequired` is true for Add a price, where the name is typed; Edit keeps the model's name. */
export function priceFormProblems(
  values: PriceFormValues,
  modelRequired: boolean,
): PriceFormProblems {
  const problems: PriceFormProblems = {};
  if (modelRequired && storedModelName(values.model) === null) {
    problems.model = SETTINGS_REASONS.model;
  }
  const input = parsePriceText(values.input, true);
  if (!input.ok) problems.input = input.reason;
  const output = parsePriceText(values.output, true);
  if (!output.ok) problems.output = output.reason;
  const cacheRead = parsePriceText(values.cacheRead, false);
  if (!cacheRead.ok) problems.cacheRead = cacheRead.reason;
  const cacheWrite = parsePriceText(values.cacheWrite, false);
  if (!cacheWrite.ok) problems.cacheWrite = cacheWrite.reason;
  return problems;
}

/** True when a problems object holds no reason. */
export function noProblems(problems: PriceFormProblems): boolean {
  return Object.keys(problems).length === 0;
}

/**
 * The reasons a form shows now: a field's reason shows once the field was changed, or once a save was tried (so a fresh Add a
 * price form does not open with its reasons already beside the empty fields).
 */
export function shownProblems(
  problems: PriceFormProblems,
  touched: Partial<Record<PriceField, boolean>>,
  attempted: boolean,
): PriceFormProblems {
  const shown: PriceFormProblems = {};
  for (const field of Object.keys(problems) as PriceField[]) {
    if (attempted || touched[field] === true) shown[field] = problems[field];
  }
  return shown;
}

/**
 * The save request of a valid price form: the model's name (the row's for Edit, the typed one for Add), the two prices and the
 * cache prices, null where empty. Null when the form has a problem.
 */
export function priceFormRequest(
  values: PriceFormValues,
  modelRequired: boolean,
  editedModel: string,
): UsagePriceRequest | null {
  if (!noProblems(priceFormProblems(values, modelRequired))) return null;
  const model = modelRequired ? storedModelName(values.model) : editedModel;
  const input = parsePriceText(values.input, true);
  const output = parsePriceText(values.output, true);
  const cacheRead = parsePriceText(values.cacheRead, false);
  const cacheWrite = parsePriceText(values.cacheWrite, false);
  if (model === null || !input.ok || !output.ok || !cacheRead.ok || !cacheWrite.ok) return null;
  if (input.value === null || output.value === null) return null;
  return {
    model,
    input: input.value,
    output: output.value,
    cacheRead: cacheRead.value,
    cacheWrite: cacheWrite.value,
  };
}

/** A number as a typed value: its digits, with no trailing zeros the user did not type. */
function typed(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/**
 * The fields an Edit price dialog opens with: the price in use. A user's own cache price shows as it was typed; an empty one
 * shows empty. A model on the list shows the list's cache prices, so the user sees what they replace.
 */
export function pricePrefill(row: PriceRow): PriceFormValues {
  const userPrice = row.userPrice;
  return {
    model: row.key,
    input: typed(row.prices?.input),
    output: typed(row.prices?.output),
    cacheRead: userPrice === null ? typed(row.prices?.cacheRead) : typed(userPrice.cacheRead),
    cacheWrite: userPrice === null ? typed(row.prices?.cacheWrite) : typed(userPrice.cacheWrite),
  };
}

/** The empty form of Add a price. */
export const EMPTY_PRICE_FORM: PriceFormValues = {
  model: '',
  input: '',
  output: '',
  cacheRead: '',
  cacheWrite: '',
};

/** The reason a budget field has, or null when it is an amount in range (G3). */
export function budgetFormProblem(text: string): string | null {
  const parsed = parseBudgetText(text);
  return parsed.ok ? null : parsed.reason;
}

/** The whole cents of a valid budget field, or null when it has a problem. */
export function budgetFormCents(text: string): number | null {
  const parsed = parseBudgetText(text);
  return parsed.ok ? parsed.value : null;
}

/** The field a Set or Change budget dialog opens with: the budget in dollars, or empty when there is none. */
export function budgetPrefill(cents: number | null): string {
  return cents === null ? '' : (cents / 100).toFixed(2);
}
