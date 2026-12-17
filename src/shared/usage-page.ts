// The Usage and budgets page's figures (p9-usage-page-and-budgets, G3, G5, G6, G8): the periods, the period's total, the three
// tables (by feature, by job, by model), the Prices list, the monthly budget rows, the warning levels and the fixed texts.
// Pure: no Node, Electron or DOM API, so the window and the main process's warning watch share the one derivation.
//
// Every request record of a period lands in exactly one row of each table, so the three tables add up to the period's total
// (tokens, cost and unpriced tokens). A step or a build record holds no tokens and makes no row. Months are LOCAL calendar
// months (the computer's own time zone), for periods and for budgets, although the files are named by UTC month.
//
// Money: a cost is in billionths of a US dollar (usage.ts), a budget in whole cents. A level is compared as integers (BigInt)
// and never through a rounded percentage: 80% is `spent * 5 >= budget * 4`, and the shown percentage is rounded down.

import {
  matchModelName,
  MODEL_PRICES,
  normalizeModelName,
  PRICES_READ_ON,
  priceOf,
} from './model-prices';
import type { JobSlot, ModelProvider } from './models-overview';
import {
  costText,
  NO_FIGURE,
  providerKindOf,
  tokensOf,
  tokensText,
  type RequestRecord,
  type UsageJob,
  type UsageProviderKind,
  type UsageRecord,
} from './usage';

/** The job labels of the page, in the app's names (G6). */
export const USAGE_JOB_LABELS: Readonly<Record<UsageJob, string>> = {
  planner: 'Plans and chats',
  writer: 'Writes code',
  reviewer: 'Reviews code',
};

/** The row that holds the chats with no feature (G6). */
export const NO_FEATURE_ROW = 'Chats with no feature';

/** The name shown for the features of a project that is no longer in the app (G6). */
export const REMOVED_PROJECT = 'Removed project';

/** The feature table shows this many rows before "Show all" (G5). */
export const FEATURE_ROWS_SHOWN = 20;

/** The one line under the page: what a cost is, and what it is not (G5). */
export const USAGE_NOTE =
  "A cost is the vendor's list price or your own price. Only this app's work counts, and a cost can differ from the vendor's bill.";

/** The period id of "This month"; the other month periods are their `YYYY-MM` keys, and "All kept months" is `all`. */
export const PERIOD_THIS_MONTH = 'this-month';
export const PERIOD_ALL = 'all';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Nano-dollars per cent: a cent is 10^7 billionths of a dollar (G3). */
const CENT_NANO = 10_000_000n;

/** The levels of a budget (G3). `none` is a row with no budget, or a private server. */
export type BudgetLevel = 'none' | 'on-track' | 'warning' | 'over';

/** The word of each level (G3, G5). A level is always told in words, never by colour alone. */
export const LEVEL_WORDS: Readonly<Record<Exclude<BudgetLevel, 'none'>, string>> = {
  'on-track': 'On track',
  warning: 'Near the limit',
  over: 'Over budget',
};

/** A saved provider as the page reads it: its id, its name and what it is for pricing (G3). */
export interface PageProvider {
  id: string;
  name: string;
  kind: UsageProviderKind;
}

/** A session linked to a feature: its records before the link count in the feature's row (G6). */
export interface PageLink {
  session: string;
  project: string;
  feature: string;
}

/** A saved user price as the page reads it. An empty cache price is null and uses the input price (G1). */
export interface PagePriceEntry {
  model: string;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;
}

/** A saved monthly budget as the page reads it: whole cents. */
export interface PageBudget {
  providerId: string;
  cents: number;
}

/** The sums of request records: tokens, the cost of the priced ones, the tokens of the unpriced ones, and how many were priced. */
export interface PageTotal {
  tokens: number;
  cost: number;
  unpricedTokens: number;
  pricedRecords: number;
}

export function emptyPageTotal(): PageTotal {
  return { tokens: 0, cost: 0, unpricedTokens: 0, pricedRecords: 0 };
}

/** Adds one request record to a total: its tokens, and its cost or its unpriced tokens. */
export function addRecord(total: PageTotal, record: RequestRecord): void {
  const tokens = tokensOf(record);
  total.tokens += tokens;
  if (record.cost === null) {
    total.unpricedTokens += tokens;
  } else {
    total.cost += record.cost;
    total.pricedRecords += 1;
  }
}

/** The sums of the request records among some records. Step and build records add nothing. */
export function pageTotalOf(records: readonly UsageRecord[]): PageTotal {
  const total = emptyPageTotal();
  for (const record of records) if (record.kind === 'request') addRecord(total, record);
  return total;
}

/** Groups digits by thousands: "1000000" reads "1,000,000". */
function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** A cost figure from billionths of a dollar, with the thousands grouped: "$1,234.56" (G6). */
export function moneyText(nano: number): string {
  return costText(nano).replace(/^\$(\d+)/, (_all, whole: string) => `$${groupThousands(whole)}`);
}

/** A budget from whole cents: "$50.00", "$1,000,000.00". */
export function dollarsText(cents: number): string {
  const whole = Math.floor(cents / 100);
  return `$${groupThousands(String(whole))}.${String(cents % 100).padStart(2, '0')}`;
}

/** A price per million tokens: "$2.50", "$0.0125", "$0.00". Up to 4 decimals, at least 2. */
export function priceText(value: number): string {
  const [whole = '0', fraction = ''] = value.toFixed(4).split('.');
  const digits = fraction.replace(/0+$/, '').padEnd(2, '0');
  return `$${groupThousands(whole)}.${digits}`;
}

/**
 * The cost cell of a total (G6): "$0.31" when all is priced, "$0.31 + 12.4k tokens" when part is, and "—" when nothing is.
 */
export function pageCostText(total: PageTotal): string {
  if (total.pricedRecords === 0) return NO_FIGURE;
  if (total.unpricedTokens === 0) return moneyText(total.cost);
  return `${moneyText(total.cost)} + ${tokensText(total.unpricedTokens)}`;
}

/** The first and the last moment of a local month are in it; this is its key, `YYYY-MM`, in the computer's own time zone. */
export function localMonthOf(at: number): string {
  const date = new Date(at);
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** A month key as "June 2026". */
export function monthLabel(key: string): string {
  const [year = '', month = '0'] = key.split('-');
  return `${MONTH_NAMES[Number(month) - 1] ?? ''} ${year}`;
}

/** True for a period id the page can hold: "this-month", "all" or a `YYYY-MM` month. */
export function isPeriodId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (value === PERIOD_THIS_MONTH || value === PERIOD_ALL || /^\d{4}-(0[1-9]|1[0-2])$/.test(value))
  );
}

/** One choice of the period select. */
export interface PeriodOption {
  id: string;
  label: string;
}

/**
 * The period choices (G5): "This month" first, then each earlier month that has records, newest first, then "All kept
 * months". The current month is always there, even with no records.
 */
export function periodsOf(records: readonly UsageRecord[], now: number): PeriodOption[] {
  const current = localMonthOf(now);
  const earlier = new Set<string>();
  for (const record of records) {
    const month = localMonthOf(record.at);
    if (month !== current) earlier.add(month);
  }
  const months = [...earlier].sort().reverse();
  return [
    { id: PERIOD_THIS_MONTH, label: 'This month' },
    ...months.map((month) => ({ id: month, label: monthLabel(month) })),
    { id: PERIOD_ALL, label: 'All kept months' },
  ];
}

/** The records of a period (G5). "All kept months" is every record. */
export function periodRecordsOf(
  records: readonly UsageRecord[],
  period: string,
  now: number,
): UsageRecord[] {
  if (period === PERIOD_ALL) return [...records];
  const key = period === PERIOD_THIS_MONTH ? localMonthOf(now) : period;
  return records.filter((record) => localMonthOf(record.at) === key);
}

// ---------------------------------------------------------------------------------------------
// The three tables (G6)
// ---------------------------------------------------------------------------------------------

/** One row of a table: its name, a second line, and the figures. */
export interface UsageRow {
  key: string;
  label: string;
  sub: string | null;
  tokens: number;
  tokensText: string;
  cost: number;
  costText: string;
  unpricedTokens: number;
}

/** The three tables of a period. */
export interface UsageTables {
  feature: UsageRow[];
  job: UsageRow[];
  model: UsageRow[];
}

interface Bucket {
  key: string;
  label: string;
  sub: string | null;
  total: PageTotal;
}

function rowOf(bucket: Bucket): UsageRow {
  const { total } = bucket;
  return {
    key: bucket.key,
    label: bucket.label,
    sub: bucket.sub,
    tokens: total.tokens,
    tokensText: tokensText(total.tokens),
    cost: total.cost,
    costText: pageCostText(total),
    unpricedTokens: total.unpricedTokens,
  };
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Rows highest cost first, then most tokens, then name (G6). Ties keep a stable order by key. */
export function sortRows(rows: readonly UsageRow[]): UsageRow[] {
  return [...rows].sort(
    (a, b) =>
      b.cost - a.cost ||
      b.tokens - a.tokens ||
      compareText(a.label, b.label) ||
      compareText(a.key, b.key),
  );
}

function bucketsOf(
  records: readonly UsageRecord[],
  keyOf: (record: RequestRecord) => Bucket,
): UsageRow[] {
  const buckets = new Map<string, Bucket>();
  for (const record of records) {
    if (record.kind !== 'request') continue;
    const made = keyOf(record);
    let bucket = buckets.get(made.key);
    if (bucket === undefined) {
      bucket = { ...made, total: emptyPageTotal() };
      buckets.set(made.key, bucket);
    }
    addRecord(bucket.total, record);
  }
  return sortRows([...buckets.values()].map(rowOf));
}

/**
 * The three tables of the request records (G6). A feature's row holds its records and the records of its linked chat from
 * before the link (those carry no feature); the chats with no feature share one row; features of a removed project read
 * "Removed project". A feature is keyed by its project and its name, so two projects' features are two rows.
 */
export function tablesOf(
  records: readonly UsageRecord[],
  links: readonly PageLink[],
  projectNameOf: (project: string) => string | null,
): UsageTables {
  const linkOf = new Map<string, PageLink>();
  for (const link of links) linkOf.set(link.session, link);
  const featureOf = (record: RequestRecord): Bucket => {
    let project = record.project;
    let feature = record.feature;
    if (feature === null && record.session !== null) {
      const link = linkOf.get(record.session);
      if (link !== undefined) {
        project = link.project;
        feature = link.feature;
      }
    }
    if (feature === null)
      return {
        key: JSON.stringify(['chats']),
        label: NO_FEATURE_ROW,
        sub: null,
        total: emptyPageTotal(),
      };
    return {
      key: JSON.stringify(['feature', project, feature]),
      label: feature,
      sub: projectNameOf(project) ?? REMOVED_PROJECT,
      total: emptyPageTotal(),
    };
  };
  return {
    feature: bucketsOf(records, featureOf),
    job: bucketsOf(records, (record) => ({
      key: record.job,
      label: USAGE_JOB_LABELS[record.job],
      sub: null,
      total: emptyPageTotal(),
    })),
    model: bucketsOf(records, (record) => ({
      key: record.model,
      label: record.model,
      sub: null,
      total: emptyPageTotal(),
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// The Prices list (G1, G5, G6, AC7)
// ---------------------------------------------------------------------------------------------

/** Where a row's price comes from (G5): the user's, the list price, or none. */
export type PriceSource = 'user' | 'list' | 'none';

/** The prices of one model name, as numbers, per million tokens. */
export interface EffectivePrices {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** One row of the Prices list (G5). */
export interface PriceRow {
  /** The normalized model name: a user's price is keyed by it, and so is the table. */
  key: string;
  source: PriceSource;
  sourceText: string;
  /** The prices in use, or null when the model has none. */
  prices: EffectivePrices | null;
  /** The user's own price, for the Edit dialog. Null when the price comes from the list or there is none. */
  userPrice: PagePriceEntry | null;
  /** "Use list price": a user's price for a name the table has. */
  canUseList: boolean;
  /** "Remove price": a user's price for a name the table does not have. */
  canRemove: boolean;
  /** The long-prompt note of a model with a higher list price above a prompt length; null otherwise. */
  longPromptText: string | null;
}

/** The source line of a row (G5), with the date the table was read. */
export function sourceTextOf(source: PriceSource): string {
  if (source === 'user') return 'Your price';
  if (source === 'list') return `List price, read on ${PRICES_READ_ON}`;
  return 'No price';
}

/** The price of one name as the table has it, or null when the table has none. */
function listPricesOf(key: string): EffectivePrices | null {
  return priceOf(key, 0) ?? null;
}

function userPricesOf(entry: PagePriceEntry): EffectivePrices {
  return {
    input: entry.input,
    output: entry.output,
    cacheRead: entry.cacheRead ?? entry.input,
    cacheWrite: entry.cacheWrite ?? entry.input,
  };
}

/**
 * The Prices list (G5, G6). The models are the ones used on a provider that can be priced (any provider not marked private),
 * the models assigned to a job on such a provider, and the models with a user's price. A model used only on private servers
 * is not in it (AC7).
 */
export function priceRowsOf(input: {
  records: readonly UsageRecord[];
  providers: readonly PageProvider[];
  assignments: ReadonlyArray<Pick<JobSlot, 'model' | 'backup'>>;
  userPrices: readonly PagePriceEntry[];
}): PriceRow[] {
  const names = new Set<string>();
  for (const record of input.records) {
    if (record.kind === 'request' && record.providerKind !== 'private-server') {
      names.add(normalizeModelName(record.model));
    }
  }
  const kindOf = new Map<string, UsageProviderKind>();
  for (const provider of input.providers) kindOf.set(provider.id, provider.kind);
  for (const slot of input.assignments) {
    for (const ref of [slot.model, slot.backup]) {
      if (ref === null) continue;
      const kind = kindOf.get(ref.provider);
      if (kind !== undefined && kind !== 'private-server') names.add(normalizeModelName(ref.model));
    }
  }
  for (const entry of input.userPrices) names.add(entry.model);

  const userOf = new Map<string, PagePriceEntry>();
  for (const entry of input.userPrices) userOf.set(entry.model, entry);

  return [...names].sort(compareText).map((key): PriceRow => {
    const user = userOf.get(key) ?? null;
    const inTable = matchModelName(key) !== null;
    const list = listPricesOf(key);
    const source: PriceSource = user !== null ? 'user' : list !== null ? 'list' : 'none';
    const prices = user !== null ? userPricesOf(user) : list;
    const tableEntry = inTable ? MODEL_PRICES[matchModelName(key) ?? ''] : undefined;
    const longPrompt =
      user === null && tableEntry?.above !== undefined
        ? `Higher list price for prompts over ${groupThousands(String(tableEntry.above.promptTokens))} tokens`
        : null;
    return {
      key,
      source,
      sourceText: sourceTextOf(source),
      prices,
      userPrice: user,
      canUseList: user !== null && inTable,
      canRemove: user !== null && !inTable,
      longPromptText: longPrompt,
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Budgets (G3, G8)
// ---------------------------------------------------------------------------------------------

/**
 * The level of a month's spent cost against a budget, exactly (G3): over from exactly 100%, warning from exactly 80%, else on
 * track. Integers only, so no rounding can move a line. A budget of null is `none`.
 */
export function levelOf(spent: number, budgetCents: number | null): BudgetLevel {
  if (budgetCents === null) return 'none';
  const budget = BigInt(budgetCents) * CENT_NANO;
  const amount = BigInt(spent);
  if (amount >= budget) return 'over';
  if (amount * 5n >= budget * 4n) return 'warning';
  return 'on-track';
}

/** The percentage of a budget used, rounded down (G3): 84.9% reads 84, so 80% never reads before the warning. */
export function percentOf(spent: number, budgetCents: number): number {
  const budget = BigInt(budgetCents) * CENT_NANO;
  return Number((BigInt(spent) * 100n) / budget);
}

/** One provider's row of the Monthly budgets section (G5). */
export interface BudgetRow {
  providerId: string;
  name: string;
  kind: UsageProviderKind;
  /** False for a private server: it shows its tokens and has no budget control (G3). */
  canBudget: boolean;
  /** The month's spent cost, or the tokens of a private server. "—" when nothing is priced. */
  spentText: string;
  /** The priced part's cost alone, for the warning's words: "$42.10". */
  spentDollars: string;
  /** The tokens with no price, which do not count toward the budget (G3); null when there are none. */
  unpricedText: string | null;
  budgetCents: number | null;
  budgetText: string;
  percent: number | null;
  percentText: string | null;
  level: BudgetLevel;
  levelText: string | null;
}

/**
 * The budget rows of one month (G3, G5): one per saved provider, whatever period is picked. A private server has no level and
 * no budget, even when a budget was saved before it became private (G3). `spend` holds each provider's sums for the month.
 */
export function budgetRowsOf(
  providers: readonly PageProvider[],
  budgets: readonly PageBudget[],
  spend: ReadonlyMap<string, PageTotal>,
): BudgetRow[] {
  const budgetOf = new Map<string, number>();
  for (const budget of budgets) budgetOf.set(budget.providerId, budget.cents);
  return providers.map((provider): BudgetRow => {
    const total = spend.get(provider.id) ?? emptyPageTotal();
    const unpricedText =
      total.unpricedTokens > 0 ? `${tokensText(total.unpricedTokens)} not counted` : null;
    if (provider.kind === 'private-server') {
      return {
        providerId: provider.id,
        name: provider.name,
        kind: provider.kind,
        canBudget: false,
        spentText: tokensText(total.tokens),
        spentDollars: NO_FIGURE,
        unpricedText: null,
        budgetCents: null,
        budgetText: NO_FIGURE,
        percent: null,
        percentText: null,
        level: 'none',
        levelText: null,
      };
    }
    const cents = budgetOf.get(provider.id) ?? null;
    const spent = total.cost;
    const level = levelOf(spent, cents);
    return {
      providerId: provider.id,
      name: provider.name,
      kind: provider.kind,
      canBudget: true,
      spentText: pageCostText(total),
      spentDollars: total.pricedRecords === 0 ? NO_FIGURE : moneyText(spent),
      unpricedText,
      budgetCents: cents,
      budgetText: cents === null ? 'No budget' : dollarsText(cents),
      percent: cents === null ? null : percentOf(spent, cents),
      percentText: cents === null ? null : `${percentOf(spent, cents)}%`,
      level,
      levelText: level === 'none' ? null : LEVEL_WORDS[level],
    };
  });
}

/** A provider at 80% or more of its budget this month (G8). */
export interface BudgetWarning {
  month: string;
  providerId: string;
  name: string;
  level: 'warning' | 'over';
  percent: number;
  spentDollars: string;
  budgetText: string;
  budgetCents: number;
}

/** The warnings of the rows: the providers at 80% or more (G8). */
export function warningsOf(rows: readonly BudgetRow[], month: string): BudgetWarning[] {
  const out: BudgetWarning[] = [];
  for (const row of rows) {
    if ((row.level !== 'warning' && row.level !== 'over') || row.budgetCents === null) continue;
    out.push({
      month,
      providerId: row.providerId,
      name: row.name,
      level: row.level,
      percent: row.percent ?? 0,
      spentDollars: row.spentDollars,
      budgetText: row.budgetText,
      budgetCents: row.budgetCents,
    });
  }
  return out;
}

/**
 * The bar's words (G8): none for no warning, one provider's sentence, or the count for several. Fixed texts; a name is the
 * saved provider's own name.
 */
export function barTextOf(warnings: readonly BudgetWarning[]): string | null {
  if (warnings.length === 0) return null;
  const [first] = warnings;
  if (warnings.length > 1 || first === undefined) {
    return `${warnings.length} providers have used 80% or more of this month's budget.`;
  }
  if (first.level === 'over') {
    return `${first.name} is over this month's budget (${first.spentDollars} of ${first.budgetText}).`;
  }
  return `${first.name} has used ${first.percent}% of this month's budget (${first.spentDollars} of ${first.budgetText}).`;
}

/**
 * What the bar's live region says (G8): the level in words, without the amounts, so a change of the amount alone is not said
 * again. Null for no warning.
 */
export function announceTextOf(warnings: readonly BudgetWarning[]): string | null {
  if (warnings.length === 0) return null;
  const [first] = warnings;
  if (warnings.length > 1 || first === undefined) {
    return `${warnings.length} providers have used 80% or more of this month's budget.`;
  }
  if (first.level === 'over') return `${first.name} is over this month's budget.`;
  return `${first.name} has used 80% or more of this month's budget.`;
}

/** The key of one warning's state: the month, the provider, its level and its budget. A new key brings the bar back (G8). */
export function warningKeyOf(warning: BudgetWarning): string {
  return `${warning.month}|${warning.providerId}|${warning.level}|${warning.budgetCents}`;
}

/**
 * The bar shows while a warning's key was not seen at its last dismiss (G8). A higher level, another provider at 80%, a
 * changed budget and a new month each make a new key; a change of the amount alone does not.
 */
export function barShown(warnings: readonly BudgetWarning[], seen: ReadonlySet<string>): boolean {
  return warnings.some((warning) => !seen.has(warningKeyOf(warning)));
}

/**
 * The dismissed keys still in force once the warnings changed (R1-2): a key whose warning went away is forgotten, so when that
 * warning comes back the bar shows again. A key that is still a warning stays dismissed.
 */
export function seenKeptFor(
  seen: ReadonlySet<string>,
  warnings: readonly BudgetWarning[],
): Set<string> {
  const current = new Set(warnings.map(warningKeyOf));
  return new Set([...seen].filter((key) => current.has(key)));
}

/** The keys seen after a dismiss: the ones seen before and every warning shown now. */
export function seenAfterDismiss(
  warnings: readonly BudgetWarning[],
  seen: ReadonlySet<string>,
): Set<string> {
  const next = new Set(seen);
  for (const warning of warnings) next.add(warningKeyOf(warning));
  return next;
}

// ---------------------------------------------------------------------------------------------
// The page (G5)
// ---------------------------------------------------------------------------------------------

/** What the page derives from: the records, the clock, the chosen period, and the saved state. */
export interface UsagePageInput {
  records: readonly UsageRecord[];
  now: number;
  period: string;
  providers: readonly ModelProvider[];
  budgets: readonly PageBudget[];
  assignments: ReadonlyArray<Pick<JobSlot, 'model' | 'backup'>>;
  userPrices: readonly PagePriceEntry[];
  links: readonly PageLink[];
  projectNameOf: (project: string) => string | null;
}

/** The page's figures (G5). The tables are whole; the view shows FEATURE_ROWS_SHOWN of the feature table until "Show all". */
export interface UsagePageView {
  period: string;
  periods: PeriodOption[];
  totalText: string;
  totalTokensText: string;
  budgetMonth: string;
  budgets: BudgetRow[];
  hasProviders: boolean;
  noRecords: boolean;
  tables: UsageTables;
  prices: PriceRow[];
  note: string;
}

/** The pure page derivation. */
export function usagePageOf(input: UsagePageInput): UsagePageView {
  const current = localMonthOf(input.now);
  const providers: PageProvider[] = input.providers.map((provider) => ({
    id: provider.id,
    name: provider.name,
    kind: providerKindOf(provider),
  }));
  const spend = new Map<string, PageTotal>();
  const monthRecords = input.records.filter(
    (record) => record.kind === 'request' && localMonthOf(record.at) === current,
  );
  for (const record of monthRecords) {
    if (record.kind !== 'request' || record.providerId === null) continue;
    let total = spend.get(record.providerId);
    if (total === undefined) {
      total = emptyPageTotal();
      spend.set(record.providerId, total);
    }
    addRecord(total, record);
  }
  const periodRecords = periodRecordsOf(input.records, input.period, input.now);
  const total = pageTotalOf(periodRecords);
  const noRecords = !periodRecords.some((record) => record.kind === 'request');
  return {
    period: input.period,
    periods: periodsOf(input.records, input.now),
    totalText: pageCostText(total),
    totalTokensText: tokensText(total.tokens),
    budgetMonth: monthLabel(current),
    budgets: budgetRowsOf(providers, input.budgets, spend),
    hasProviders: providers.length > 0,
    noRecords,
    tables: tablesOf(periodRecords, input.links, input.projectNameOf),
    prices: priceRowsOf({
      records: input.records,
      providers,
      assignments: input.assignments,
      userPrices: input.userPrices,
    }),
    note: USAGE_NOTE,
  };
}

/** The fixed texts of a refused or a failed page read (G10). Nothing typed is ever in them. */
export const PAGE_REFUSED = 'The usage page is not available from this window.';
export const PAGE_READ_FAILED = 'The usage could not be read.';

/** What the page call answers: the figures, or a fixed reason. */
export type UsagePageAnswer = { ok: true; page: UsagePageView } | { ok: false; reason: string };

/** The request of the page: exactly `{ period }`, with a period id the page holds. Null for any other shape (G9). */
export function parsePageRequest(raw: unknown): { period: string } | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length !== 1 || keys[0] !== 'period') return null;
  const period = (raw as Record<string, unknown>)['period'];
  return isPeriodId(period) ? { period } : null;
}

/** The texts a period's total line reads: "$0.31 · 12.4k tokens". */
export function totalLineText(view: Pick<UsagePageView, 'totalText' | 'totalTokensText'>): string {
  return `${view.totalText} · ${view.totalTokensText}`;
}
