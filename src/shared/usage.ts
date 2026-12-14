// Usage records, cost, totals and texts (p9-usage-tracking, G2, G3, G5, G6, D69). The record types of the usage store and
// their parser, the cost of one request in billionths of a US dollar, the totals per feature, build, session, job and
// model, and the fixed texts the window shows. Pure: no Node, Electron or DOM API, so both sides share it.
//
// A record holds numbers, ids and a cleaned model name only: never a prompt, a reply, a key, a header, an address or a
// server's own text. A cost is the vendor's list price (model-prices.ts) and is fixed when the request is recorded.

import type { ChatItem } from './chat-sessions';
import { isProjectId } from './human-actions';
import { cleanModelName, isModelName } from './model-switch';
import { priceOf, type UserPrices } from './model-prices';
import type { ModelProvider } from './models-overview';
import { isFeatureSlug } from './spec-docs';

// ---------------------------------------------------------------------------------------------
// Record types
// ---------------------------------------------------------------------------------------------

/** What a provider is, for pricing (G3): a hosted vendor, a server, a server marked private, or the dev model. */
export const PROVIDER_KINDS = ['hosted', 'server', 'private-server', 'dev'] as const;
export type UsageProviderKind = (typeof PROVIDER_KINDS)[number];

/** The jobs a record can name: the planner's chat, the two build jobs. */
export const USAGE_JOBS = ['planner', 'writer', 'reviewer'] as const;
export type UsageJob = (typeof USAGE_JOBS)[number];

/** The four token counts of one request. They do not overlap, and their sum is the request's tokens (G1). */
export interface TokenCounts {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/** One model request that reported token counts. `at` is milliseconds since the epoch. */
export interface RequestRecord extends TokenCounts {
  kind: 'request';
  at: number;
  project: string;
  feature: string | null;
  session: string | null;
  build: string | null;
  job: UsageJob;
  providerId: string | null;
  providerKind: UsageProviderKind;
  model: string;
  /** Billionths of a US dollar, or null when there is no price. */
  cost: number | null;
}

/** Start build: the build's id, so a later record can say which build it belongs to. */
export interface BuildRecord {
  kind: 'build';
  at: number;
  project: string;
  feature: string;
  build: string;
}

/** A writer's or reviewer's run ended, any way: its length in milliseconds. */
export interface StepRecord {
  kind: 'step';
  at: number;
  project: string;
  feature: string;
  build: string;
  job: 'writer' | 'reviewer';
  ms: number;
}

export type UsageRecord = RequestRecord | BuildRecord | StepRecord;

/** The most characters of a provider's id a record holds. */
const PROVIDER_ID_MAX_CHARS = 64;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PROVIDER_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

/** The kind of a saved provider, for pricing: a server marked private is `private-server`. */
export function providerKindOf(
  provider: Pick<ModelProvider, 'kind'> & { private?: boolean },
): UsageProviderKind {
  if (provider.kind === 'hosted') return 'hosted';
  return provider.private === true ? 'private-server' : 'server';
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

/** True for a build id: a UUID. */
export function isBuildId(value: unknown): value is string {
  return isUuid(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isProviderKind(value: unknown): value is UsageProviderKind {
  return typeof value === 'string' && (PROVIDER_KINDS as readonly string[]).includes(value);
}

function isUsageJob(value: unknown): value is UsageJob {
  return typeof value === 'string' && (USAGE_JOBS as readonly string[]).includes(value);
}

function orNull(value: unknown, ok: (candidate: unknown) => boolean): string | null | undefined {
  if (value === null) return null;
  return ok(value) ? (value as string) : undefined;
}

/**
 * A stored line as the record it holds, or null when it is not one. Every field is checked, so a hand-edited line cannot
 * put free text into a total or a window.
 */
export function parseUsageRecord(value: unknown): UsageRecord | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const at = r['at'];
  if (!isCount(at) || !isProjectId(r['project'])) return null;
  const project = r['project'] as string;
  switch (r['kind']) {
    case 'request': {
      const feature = orNull(r['feature'], isFeatureSlug);
      const session = orNull(r['session'], isUuid);
      const build = orNull(r['build'], isBuildId);
      const providerId = orNull(
        r['providerId'],
        (id) =>
          typeof id === 'string' &&
          id.length <= PROVIDER_ID_MAX_CHARS &&
          PROVIDER_ID_PATTERN.test(id),
      );
      const cost = r['cost'];
      if (feature === undefined || session === undefined || build === undefined) return null;
      if (providerId === undefined || !isUsageJob(r['job']) || !isProviderKind(r['providerKind'])) {
        return null;
      }
      if (!isModelName(r['model'])) return null;
      if (
        !isCount(r['inputTokens']) ||
        !isCount(r['outputTokens']) ||
        !isCount(r['cacheReadTokens']) ||
        !isCount(r['cacheWriteTokens'])
      ) {
        return null;
      }
      if (cost !== null && !isCount(cost)) return null;
      return {
        kind: 'request',
        at,
        project,
        feature,
        session,
        build,
        job: r['job'],
        providerId,
        providerKind: r['providerKind'],
        model: r['model'],
        inputTokens: r['inputTokens'],
        outputTokens: r['outputTokens'],
        cacheReadTokens: r['cacheReadTokens'],
        cacheWriteTokens: r['cacheWriteTokens'],
        cost: cost as number | null,
      };
    }
    case 'build': {
      if (!isFeatureSlug(r['feature']) || !isBuildId(r['build'])) return null;
      return { kind: 'build', at, project, feature: r['feature'], build: r['build'] };
    }
    case 'step': {
      if (!isFeatureSlug(r['feature']) || !isBuildId(r['build'])) return null;
      if (r['job'] !== 'writer' && r['job'] !== 'reviewer') return null;
      if (!isCount(r['ms'])) return null;
      return {
        kind: 'step',
        at,
        project,
        feature: r['feature'],
        build: r['build'],
        job: r['job'],
        ms: r['ms'],
      };
    }
    default:
      return null;
  }
}

/** The model name of a record: cleaned and bounded the way the switch-over's names are (D68). */
export function usageModelName(name: string): string {
  return cleanModelName(name);
}

// ---------------------------------------------------------------------------------------------
// Cost
// ---------------------------------------------------------------------------------------------

/** The tokens of one request: the sum of the four counts. */
export function tokensOf(counts: TokenCounts): number {
  return (
    counts.inputTokens + counts.outputTokens + counts.cacheReadTokens + counts.cacheWriteTokens
  );
}

/**
 * The cost of one request in billionths of a US dollar, or null when there is no price (G2). A server marked private is
 * never priced, whatever the user typed (p9 G1). The user's prices (when given) come before the table. The prompt length
 * that picks the table's price set is input plus cache read plus cache write. A price is dollars per million tokens, so a
 * token costs `price * 1000` billionths.
 */
export function costOfRequest(
  providerKind: UsageProviderKind,
  model: string,
  counts: TokenCounts,
  userPrices?: UserPrices,
): number | null {
  if (providerKind === 'private-server') return null;
  const prompt = counts.inputTokens + counts.cacheReadTokens + counts.cacheWriteTokens;
  const prices = priceOf(model, prompt, userPrices);
  if (prices === null) return null;
  const dollarsPerMillion =
    counts.inputTokens * prices.input +
    counts.outputTokens * prices.output +
    counts.cacheReadTokens * prices.cacheRead +
    counts.cacheWriteTokens * prices.cacheWrite;
  return Math.round(dollarsPerMillion * 1000);
}

// ---------------------------------------------------------------------------------------------
// Totals
// ---------------------------------------------------------------------------------------------

/**
 * A total (G5): all the tokens, the cost of the priced requests, the tokens of the requests with no price, and the working
 * time of the steps. `cost` is in billionths of a US dollar.
 */
export interface UsageTotal {
  tokens: number;
  cost: number;
  unpricedTokens: number;
  workMs: number;
}

export function emptyTotal(): UsageTotal {
  return { tokens: 0, cost: 0, unpricedTokens: 0, workMs: 0 };
}

/** Adds one record to a total. A build record adds nothing. */
function addTo(total: UsageTotal, record: UsageRecord): void {
  if (record.kind === 'request') {
    const tokens = tokensOf(record);
    total.tokens += tokens;
    if (record.cost === null) total.unpricedTokens += tokens;
    else total.cost += record.cost;
  } else if (record.kind === 'step') {
    total.workMs += record.ms;
  }
}

/** The total of some records. */
export function totalOf(records: readonly UsageRecord[]): UsageTotal {
  const total = emptyTotal();
  for (const record of records) addTo(total, record);
  return total;
}

/** The facts a grouping reads from a record. */
export type GroupBy = 'feature' | 'build' | 'session' | 'job' | 'model';

function groupKey(record: UsageRecord, by: GroupBy): string | null {
  switch (by) {
    case 'feature':
      return record.feature;
    case 'build':
      return record.build;
    case 'session':
      return record.kind === 'request' ? record.session : null;
    case 'job':
      return record.kind === 'build' ? null : record.job;
    case 'model':
      return record.kind === 'request' ? record.model : null;
  }
}

/** The totals of the records grouped by one fact, ordered by key. A record with no value for the fact is left out. */
export function groupTotals(
  records: readonly UsageRecord[],
  by: GroupBy,
): Array<{ key: string; total: UsageTotal }> {
  const groups = new Map<string, UsageTotal>();
  for (const record of records) {
    const key = groupKey(record, by);
    if (key === null) continue;
    let total = groups.get(key);
    if (total === undefined) {
      total = emptyTotal();
      groups.set(key, total);
    }
    addTo(total, record);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, total]) => ({ key, total }));
}

/** The total of one session: its requests, from before its link to a feature and after it. */
export function sessionTotal(records: readonly UsageRecord[], session: string): UsageTotal {
  return totalOf(records.filter((r) => r.kind === 'request' && r.session === session));
}

/**
 * A feature's total: every record of the feature, plus the records of its linked session from before the link (those
 * carry no feature). A record is tested once, so none counts twice. Records of other projects are left out.
 */
export function featureTotal(
  records: readonly UsageRecord[],
  project: string,
  feature: string,
  session: string | null,
): UsageTotal {
  return totalOf(
    records.filter((r) => {
      if (r.project !== project) return false;
      if (r.feature === feature) return true;
      return (
        session !== null && r.kind === 'request' && r.feature === null && r.session === session
      );
    }),
  );
}

/** The id of the feature's latest build: its newest `build` record. Null when it has none (a build from before this work). */
export function latestBuildOf(
  records: readonly UsageRecord[],
  project: string,
  feature: string,
): string | null {
  let latest: BuildRecord | null = null;
  for (const record of records) {
    if (record.kind !== 'build' || record.project !== project || record.feature !== feature)
      continue;
    if (latest === null || record.at >= latest.at) latest = record;
  }
  return latest === null ? null : latest.build;
}

/**
 * A build's total (G5): the feature's latest build, change rounds included. Null when the feature has no `build` record, so
 * a build from before this work shows no figure.
 */
export function buildTotal(
  records: readonly UsageRecord[],
  project: string,
  feature: string,
): UsageTotal | null {
  const build = latestBuildOf(records, project, feature);
  if (build === null) return null;
  return totalOf(records.filter((r) => r.project === project && r.build === build));
}

/** True when a total holds nothing to show: no tokens and no working time. */
export function isEmptyTotal(total: UsageTotal | null): boolean {
  return total === null || (total.tokens === 0 && total.workMs === 0);
}

// ---------------------------------------------------------------------------------------------
// Texts (G6)
// ---------------------------------------------------------------------------------------------

/** The cost, in billionths of a dollar, as "$0.31"; "<$0.01" when above zero and under one cent. */
export function costText(nano: number): string {
  if (nano > 0 && nano < 10_000_000) return '<$0.01';
  return `$${(Math.round(nano / 10_000_000) / 100).toFixed(2)}`;
}

/** A count of tokens as "980", "12.4k" or "1.2M" (no unit word). */
export function tokenCountText(tokens: number): string {
  if (tokens < 1000) return String(tokens);
  if (tokens < 999_950) return `${(tokens / 1000).toFixed(1)}k`;
  return `${(tokens / 1_000_000).toFixed(1)}M`;
}

/** A count of tokens with its unit: "12.4k tokens", "1 token". */
export function tokensText(tokens: number): string {
  return tokens === 1 ? '1 token' : `${tokenCountText(tokens)} tokens`;
}

/**
 * A total's figure: all priced "$0.31"; partly priced "$0.31 + 12.4k tokens"; nothing priced "12.4k tokens". A cost with no
 * known price never reads "$0.00". Null when the total has no tokens.
 */
export function totalCostText(total: UsageTotal): string | null {
  if (total.tokens === 0) return null;
  if (total.unpricedTokens >= total.tokens) return tokensText(total.tokens);
  if (total.unpricedTokens === 0) return costText(total.cost);
  return `${costText(total.cost)} + ${tokensText(total.unpricedTokens)}`;
}

/**
 * The line under a chat reply: "14.2k tokens · $0.06"; partly priced "14.2k tokens · $0.06 + 3.1k unpriced"; nothing priced
 * "14.2k tokens". `cost` and `unpriced` are the optional fields of a saved message: an older message has neither and shows
 * its tokens only.
 */
export function replyUsageText(
  tokens: number,
  cost: number | undefined,
  unpriced: number | undefined,
): string {
  const base = tokensText(tokens);
  if (cost === undefined || unpriced === undefined || unpriced >= tokens) return base;
  if (unpriced === 0) return `${base} · ${costText(cost)}`;
  return `${base} · ${costText(cost)} + ${tokenCountText(unpriced)} unpriced`;
}

/** Working time: "40 s", "6 min 40 s", "9 min 04 s", "1 h 05 min". Rounded to the second. */
export function workTimeText(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const pad = (n: number): string => String(n).padStart(2, '0');
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${pad(seconds % 60)} s`;
  return `${Math.floor(seconds / 3600)} h ${pad(Math.floor((seconds % 3600) / 60))} min`;
}

/**
 * The shipped card's time: "32 minutes from ticket to push", or "from start to push" when the session did not start from
 * a ticket. Whole minutes, at least one.
 */
export function shippedTimeText(ms: number, fromTicket: boolean): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} from ${fromTicket ? 'ticket' : 'start'} to push`;
}

const SEPARATOR = ' · ';

/**
 * The time and cost line of a total, "6 min 40 s · $0.31": the time when the steps ran, then the cost figure. Null when the
 * total is null or empty, so a build from before this work shows no line.
 */
export function timeAndCostText(total: UsageTotal | null): string | null {
  if (total === null || isEmptyTotal(total)) return null;
  const parts: string[] = [];
  if (total.workMs > 0) parts.push(workTimeText(total.workMs));
  const cost = totalCostText(total);
  if (cost !== null) parts.push(cost);
  return parts.join(SEPARATOR);
}

/** The review result card's line, "Build total 11 min 52 s · $0.46". Null when there is nothing to show. */
export function buildTotalText(total: UsageTotal | null): string | null {
  const line = timeAndCostText(total);
  return line === null ? null : `Build total ${line}`;
}

/**
 * The shipped card's line, "32 minutes from ticket to push · $0.58": the clock time and the feature's total cost. Null when
 * the time is not known and the feature has no cost.
 */
export function shippedLineText(
  ms: number | null,
  fromTicket: boolean,
  total: UsageTotal | null,
): string | null {
  const parts: string[] = [];
  if (ms !== null) parts.push(shippedTimeText(ms, fromTicket));
  const cost = total === null ? null : totalCostText(total);
  if (cost !== null) parts.push(cost);
  return parts.length === 0 ? null : parts.join(SEPARATOR);
}

/** The Builds page's two facts: Elapsed and Cost. Each reads "—" when there is nothing to show. */
export const NO_FIGURE = '—';

export function elapsedFactText(workMs: number): string {
  return workMs > 0 ? workTimeText(workMs) : NO_FIGURE;
}

export function costFactText(total: UsageTotal | null): string {
  return total === null ? NO_FIGURE : (totalCostText(total) ?? NO_FIGURE);
}

// ---------------------------------------------------------------------------------------------
// The usage call (G7)
// ---------------------------------------------------------------------------------------------

/**
 * What `harness:usage` returns for one feature: the latest build's total (null when the feature has no `build` record, as a
 * build from before this work), the feature's total, and when the running writer or reviewer step began (null when none runs).
 */
export interface UsageFigures {
  build: UsageTotal | null;
  feature: UsageTotal;
  runningSince: number | null;
}

/** The figures of a feature with no records, and of a refused request. */
export function emptyFigures(): UsageFigures {
  return { build: null, feature: emptyTotal(), runningSince: null };
}

/** The push that tells the window a feature's figures changed. */
export interface UsageChanged {
  project: string;
  feature: string;
}

// ---------------------------------------------------------------------------------------------
// What the cards read (G7)
// ---------------------------------------------------------------------------------------------

/**
 * A total with the clock: the total of a build, when the running step began (null when none runs) and the time now. The
 * window moves `now` once a second while a step runs; the figure it shows is `liveTotal`.
 */
export interface UsageView {
  total: UsageTotal | null;
  runningSince: number | null;
  now: number;
}

/**
 * The total with the running step's elapsed time added to its working time, so the time counts up while a step runs. With no
 * running step it is the total itself. A running step with no total yet counts from zero.
 */
export function liveTotal(view: UsageView): UsageTotal | null {
  if (view.runningSince === null) return view.total;
  const elapsed = Math.max(0, view.now - view.runningSince);
  const base = view.total ?? emptyTotal();
  return { ...base, workMs: base.workMs + elapsed };
}

/**
 * The clock time of a session for the shipped card (G7): from its first item to its last "Approved the result" receipt, and
 * whether it started from a ticket. Null when it has no item or no approval.
 */
export function sessionSpanOf(
  items: readonly ChatItem[],
): { ms: number; fromTicket: boolean } | null {
  const first = items[0];
  if (first === undefined) return null;
  const timeOf = (item: ChatItem): number =>
    item.kind === 'message' ? item.message.at : item.kind === 'start' ? item.line.at : item.at;
  let approvedAt: number | null = null;
  let fromTicket = false;
  for (const item of items) {
    if (item.kind === 'receipt' && item.receipt === 'approved-result') approvedAt = item.at;
    if (item.kind === 'start' && item.line.way === 'ticket') fromTicket = true;
  }
  if (approvedAt === null) return null;
  return { ms: Math.max(0, approvedAt - timeOf(first)), fromTicket };
}
