// The price table (p9-usage-tracking, G2, D69): the standard list prices of the Claude and OpenAI text models, in US dollars
// per million tokens, as the two vendors' pages listed them on the date below. Pure data and the name match: no Node,
// Electron or DOM API. A price is the vendor's list price; a gateway may charge its own, and the app cannot see a discount.
//
// Read from the two pages on PRICES_READ_ON, standard tier only (no fast, batch, regional or discounted price):
//   - input, output, cache read ("cached input"), and the cache write of the shortest-lived kind (Claude's 5-minute write,
//     OpenAI's 30-minute write);
//   - a second set above a prompt length where the vendor has one: Claude Haiku 5.5 above 100,000 prompt tokens, and the
//     OpenAI models with a long-context price above 272,000 input tokens.
// A kind the vendor does not list (`-` on its page) is left out here and falls back to the input price (priceOf).

/** The date the two pages were read, as year-month-day. */
export const PRICES_READ_ON = '2026-12-13';

/** The two pages the table was read from. */
export const PRICE_SOURCES = [
  'https://platform.claude.com/docs/en/about-claude/pricing',
  'https://developers.openai.com/api/docs/pricing',
] as const;

/** One set of prices, in US dollars per million tokens. A cache kind that is left out uses the input price. */
export interface PriceSet {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
}

/** A model's prices: its standard set, and the set that applies to a request whose prompt is over `promptTokens`. */
export interface ModelPrice {
  standard: PriceSet;
  above?: { promptTokens: number; prices: PriceSet };
}

/** The prompt length above which the OpenAI long-context prices apply (the page's "Long context: >272K input tokens"). */
const OPENAI_LONG_PROMPT = 272_000;

/** The prompt length above which Claude Haiku 5.5's higher prices apply. */
const HAIKU_LONG_PROMPT = 100_000;

function set(input: number, output: number, cacheRead?: number, cacheWrite?: number): PriceSet {
  return {
    input,
    output,
    ...(cacheRead === undefined ? {} : { cacheRead }),
    ...(cacheWrite === undefined ? {} : { cacheWrite }),
  };
}

function flat(input: number, output: number, cacheRead?: number, cacheWrite?: number): ModelPrice {
  return { standard: set(input, output, cacheRead, cacheWrite) };
}

function long(standard: PriceSet, above: PriceSet, promptTokens: number): ModelPrice {
  return { standard, above: { promptTokens, prices: above } };
}

/** An OpenAI model with a long-context set above 272,000 input tokens. */
function openai(standard: PriceSet, above: PriceSet): ModelPrice {
  return long(standard, above, OPENAI_LONG_PROMPT);
}

/**
 * The table, by the model's name as the vendor's API names it (lower case). Claude: input, output, cache read, 5-minute
 * cache write. OpenAI: input, output, cached input, 30-minute write where the page lists one.
 */
export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  // Claude
  'claude-fable-5-2': flat(8, 40, 0.2, 10),
  'claude-mythos-5-2': flat(8, 40, 0.2, 10),
  'claude-fable-5-1': flat(10, 50, 0.25, 12.5),
  'claude-mythos-5-1': flat(10, 50, 0.25, 12.5),
  'claude-fable-5': flat(10, 50, 1, 12.5),
  'claude-mythos-5': flat(10, 50, 1, 12.5),
  'claude-opus-5-5': flat(4, 20, 0.2, 5),
  'claude-opus-5': flat(5, 25, 0.5, 6.25),
  'claude-opus-4-8': flat(5, 25, 0.5, 6.25),
  'claude-opus-4-7': flat(5, 25, 0.5, 6.25),
  'claude-opus-4-6': flat(5, 25, 0.5, 6.25),
  'claude-opus-4-5': flat(5, 25, 0.5, 6.25),
  'claude-opus-4-1': flat(15, 75, 1.5, 18.75),
  'claude-opus-4': flat(15, 75, 1.5, 18.75),
  'claude-sonnet-5-5': flat(2, 10, 0.1, 2.5),
  'claude-sonnet-5': flat(2, 10, 0.2, 2.5),
  'claude-sonnet-4-6': flat(3, 15, 0.3, 3.75),
  'claude-sonnet-4-5': flat(3, 15, 0.3, 3.75),
  'claude-sonnet-4': flat(3, 15, 0.3, 3.75),
  'claude-haiku-5-5': long(
    set(0.1, 0.5, 0.01, 0.125),
    set(0.5, 2.5, 0.05, 0.625),
    HAIKU_LONG_PROMPT,
  ),
  'claude-haiku-4-5': flat(1, 5, 0.1, 1.25),

  // OpenAI
  'gpt-6.3-astra': openai(set(8, 40, 0.4, 10), set(16, 60, 0.8, 20)),
  'gpt-6.2-astra': openai(set(8, 40, 0.4, 10), set(16, 60, 0.8, 20)),
  'gpt-6-astra': openai(set(10, 50, 1, 12.5), set(20, 75, 2, 25)),
  'gpt-6.2-sol': openai(set(2, 10, 0.1, 2.5), set(4, 15, 0.2, 5)),
  'gpt-6.1-sol': openai(set(2, 10, 0.1, 2.5), set(4, 15, 0.2, 5)),
  'gpt-6-sol': openai(set(2, 10, 0.2, 2.5), set(4, 15, 0.4, 5)),
  'gpt-6.1-terra': openai(set(1, 5, 0.05, 1.25), set(2, 7.5, 0.1, 2.5)),
  'gpt-6-luna': openai(set(0.1, 0.5, 0.01, 0.125), set(0.2, 0.75, 0.02, 0.25)),
  'gpt-5.6-sol': openai(set(5, 30, 0.5, 6.25), set(10, 45, 1, 12.5)),
  'gpt-5.6-terra': openai(set(2, 12, 0.2, 2.5), set(4, 18, 0.4, 5)),
  'gpt-5.6-luna': openai(set(0.2, 1.2, 0.02, 0.25), set(0.4, 1.8, 0.04, 0.5)),
  'gpt-5.5': openai(set(5, 30, 0.5), set(10, 45, 1)),
  'gpt-5.5-pro': openai(set(30, 180), set(60, 270)),
  'gpt-5.4': openai(set(2.5, 15, 0.25), set(5, 22.5, 0.5)),
  'gpt-5.4-pro': openai(set(30, 180), set(60, 270)),
  'gpt-5.4-mini': flat(0.75, 4.5, 0.075),
  'gpt-5.4-nano': flat(0.2, 1.25, 0.02),
  'gpt-5.3-codex': flat(1.75, 14, 0.175),
  'gpt-5.2': flat(1.75, 14, 0.175),
  'gpt-5.2-pro': flat(21, 168),
  'gpt-5.1': flat(1.25, 10, 0.125),
  'gpt-4.1': flat(2, 8, 0.5),
  'gpt-4.1-mini': flat(0.4, 1.6, 0.1),
  'gpt-4o': flat(2.5, 10, 1.25),
  'gpt-4o-mini': flat(0.15, 0.6, 0.075),
};

/** The prices of one request, after the fallbacks: every kind has a value. */
export interface ResolvedPrices {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/**
 * The name a model is priced and matched by: case ignored, one leading `vendor/` part and one trailing date
 * (`-YYYYMMDD` or `-YYYY-MM-DD`) removed. Nothing else is cut, so no name is guessed from part of another.
 */
export function normalizeModelName(name: string): string {
  let rest = name.trim().toLowerCase();
  const slash = rest.indexOf('/');
  if (slash >= 0) rest = rest.slice(slash + 1);
  return rest.replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, '');
}

/**
 * The user's prices (G1), keyed by the normalized model name. A `Map`, so a name such as `constructor` is an ordinary key.
 * The price set has the same fields as a table entry; an empty cache price is left out and uses the input price.
 */
export type UserPrices = ReadonlyMap<string, PriceSet>;

/**
 * The model's table name for a name a server reports, or null. The match ignores case, one leading `vendor/` part and one
 * trailing date; what is left must equal a name in the table. Nothing is guessed from part of a name.
 */
export function matchModelName(name: string): string | null {
  const rest = normalizeModelName(name);
  return Object.prototype.hasOwnProperty.call(MODEL_PRICES, rest) ? rest : null;
}

function resolved(set: PriceSet): ResolvedPrices {
  return {
    input: set.input,
    output: set.output,
    cacheRead: set.cacheRead ?? set.input,
    cacheWrite: set.cacheWrite ?? set.input,
  };
}

/**
 * The prices that apply to one request (G1). The user's price for the name comes first and applies to every prompt length.
 * Otherwise the table: the higher set when the prompt (input plus cache read plus cache write) is over the model's limit,
 * else the standard set. A cache kind not listed uses the input price of the chosen set. Null when there is no price.
 */
export function priceOf(
  name: string,
  promptTokens: number,
  userPrices?: UserPrices,
): ResolvedPrices | null {
  const user = userPrices?.get(normalizeModelName(name));
  if (user !== undefined) return resolved(user);
  const matched = matchModelName(name);
  if (matched === null) return null;
  const price = MODEL_PRICES[matched];
  if (price === undefined) return null;
  const chosen =
    price.above !== undefined && promptTokens > price.above.promptTokens
      ? price.above.prices
      : price.standard;
  return resolved(chosen);
}
