import { describe, expect, it } from 'vitest';
import {
  normalizeModelName,
  priceOf,
  type PriceSet,
  type UserPrices,
} from '../../src/shared/model-prices';
import { costOfRequest, type TokenCounts } from '../../src/shared/usage';

// The user's prices (p9-usage-page-and-budgets, G1, AC1). A price the user typed comes before the shipped table, with the
// same name match, applies to every prompt length, is never used for a private server, and leaves the table when removed.

function counts(partial: Partial<TokenCounts>): TokenCounts {
  return { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, ...partial };
}

function prices(entries: Array<[string, PriceSet]>): UserPrices {
  return new Map(entries);
}

describe('the user price before the table (p9 G1)', () => {
  it('is used instead of the table price for a name the table has', () => {
    const user = prices([['gpt-4o', { input: 1, output: 2 }]]);
    expect(priceOf('gpt-4o', 10, user)).toEqual({
      input: 1,
      output: 2,
      cacheRead: 1,
      cacheWrite: 1,
    });
    expect(costOfRequest('hosted', 'gpt-4o', counts({ inputTokens: 1_000_000 }), user)).toBe(
      1_000_000_000,
    );
  });

  it('is used for a name the table does not have', () => {
    const user = prices([['qwen3.8-flash-next-nothink', { input: 0.5, output: 1.5 }]]);
    expect(priceOf('qwen3.8-flash-next-nothink', 10, user)?.output).toBe(1.5);
    expect(
      costOfRequest(
        'server',
        'qwen3.8-flash-next-nothink',
        counts({ outputTokens: 2_000_000 }),
        user,
      ),
    ).toBe(3_000_000_000);
  });

  it('has no price for a name the table does not have, with no user price', () => {
    expect(priceOf('qwen3.8-flash-next-nothink', 10)).toBeNull();
    expect(
      costOfRequest('server', 'qwen3.8-flash-next-nothink', counts({ inputTokens: 5 })),
    ).toBeNull();
  });

  it('applies to every prompt length, also on a model with a higher list price above a length', () => {
    const user = prices([['claude-haiku-5-5', { input: 2, output: 4 }]]);
    expect(priceOf('claude-haiku-5-5', 50, user)?.input).toBe(2);
    expect(priceOf('claude-haiku-5-5', 100_001, user)?.input).toBe(2);
    expect(priceOf('claude-haiku-5-5', 500_000, user)?.output).toBe(4);
    // Without the user's price the table's higher set applies above 100,000 prompt tokens.
    expect(priceOf('claude-haiku-5-5', 100_001)?.input).toBe(0.5);
  });

  it('matches the name the same way as the table: case, one vendor part, one trailing date', () => {
    const user = prices([['gpt-4.1', { input: 3, output: 3 }]]);
    expect(priceOf('openai/GPT-4.1-2025-04-14', 1, user)?.input).toBe(3);
    expect(priceOf('gpt-4.1-2025-04-14', 1, user)?.input).toBe(3);
    expect(priceOf('my-gpt-4.1', 1, user)).toBeNull();
    expect(priceOf('a/b/gpt-4.1', 1, user)).toBeNull();
    expect(normalizeModelName(' Vendor/Model-Name-2026-01-02 ')).toBe('model-name');
  });

  it('uses the input price for an empty cache price', () => {
    const user = prices([['mystery-1', { input: 4, output: 8 }]]);
    const cost = costOfRequest(
      'hosted',
      'mystery-1',
      counts({ inputTokens: 1_000_000, cacheReadTokens: 1_000_000, cacheWriteTokens: 1_000_000 }),
      user,
    );
    expect(cost).toBe(12_000_000_000);
  });

  it('uses a cache price the user typed, and a price of 0 as 0 (a free model reads $0.00)', () => {
    const user = prices([
      ['mystery-1', { input: 4, output: 8, cacheRead: 0.4, cacheWrite: 5 }],
      ['free-1', { input: 0, output: 0 }],
    ]);
    expect(priceOf('mystery-1', 1, user)).toEqual({
      input: 4,
      output: 8,
      cacheRead: 0.4,
      cacheWrite: 5,
    });
    expect(
      costOfRequest('hosted', 'free-1', counts({ inputTokens: 9, outputTokens: 9 }), user),
    ).toBe(0);
  });

  it('is never used for a private server (G1)', () => {
    const user = prices([['gpt-4o', { input: 1, output: 2 }]]);
    expect(
      costOfRequest('private-server', 'gpt-4o', counts({ inputTokens: 1_000 }), user),
    ).toBeNull();
    expect(costOfRequest('server', 'gpt-4o', counts({ inputTokens: 1_000 }), user)).toBe(1_000_000);
  });

  it('goes back to the list price when the user price is removed', () => {
    const user = prices([['gpt-4o', { input: 1, output: 2 }]]);
    expect(priceOf('gpt-4o', 1, user)?.input).toBe(1);
    expect(priceOf('gpt-4o', 1, new Map())?.input).toBe(2.5);
    expect(costOfRequest('hosted', 'gpt-4o', counts({ inputTokens: 1_000_000 }))).toBe(
      2_500_000_000,
    );
  });

  it('keys a name that Object.prototype also has as an ordinary name', () => {
    const user = prices([['constructor', { input: 1, output: 1 }]]);
    expect(priceOf('constructor', 1, user)?.input).toBe(1);
    expect(priceOf('toString', 1, user)).toBeNull();
    expect(priceOf('constructor', 1)).toBeNull();
  });
});
