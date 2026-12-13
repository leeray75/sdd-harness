import { describe, expect, it } from 'vitest';
import {
  MODEL_PRICES,
  PRICE_SOURCES,
  PRICES_READ_ON,
  matchModelName,
  priceOf,
} from '../../src/shared/model-prices';
import { costOfRequest, type TokenCounts } from '../../src/shared/usage';

function counts(partial: Partial<TokenCounts>): TokenCounts {
  return { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, ...partial };
}

describe('the price table (p9 G2)', () => {
  it('has its date and its two sources', () => {
    expect(PRICES_READ_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(PRICE_SOURCES).toEqual([
      'https://platform.claude.com/docs/en/about-claude/pricing',
      'https://developers.openai.com/api/docs/pricing',
    ]);
  });

  it('gives every entry an input and an output price above zero', () => {
    for (const [name, price] of Object.entries(MODEL_PRICES)) {
      expect(name, name).toBe(name.toLowerCase());
      expect(price.standard.input, name).toBeGreaterThan(0);
      expect(price.standard.output, name).toBeGreaterThan(0);
      if (price.above !== undefined) {
        expect(price.above.prices.input, name).toBeGreaterThan(0);
        expect(price.above.prices.output, name).toBeGreaterThan(0);
        expect(price.above.promptTokens, name).toBeGreaterThan(0);
      }
    }
  });
});

describe('the name match (p9 G2)', () => {
  it('ignores case, one leading vendor part and one trailing date', () => {
    expect(matchModelName('Claude-Sonnet-4-5')).toBe('claude-sonnet-4-5');
    expect(matchModelName('anthropic/claude-sonnet-4-5')).toBe('claude-sonnet-4-5');
    expect(matchModelName('claude-sonnet-4-5-20250929')).toBe('claude-sonnet-4-5');
    expect(matchModelName('gpt-4.1-2025-04-14')).toBe('gpt-4.1');
    expect(matchModelName('openai/GPT-4o-2024-08-06')).toBe('gpt-4o');
  });

  it('does not guess from part of a name', () => {
    expect(matchModelName('claude-sonnet')).toBeNull();
    expect(matchModelName('claude-sonnet-4-5-latest')).toBeNull();
    expect(matchModelName('my-gpt-4o')).toBeNull();
    expect(matchModelName('a/b/gpt-4o')).toBeNull();
    expect(matchModelName('gpt-4o-mini-extra')).toBeNull();
    expect(matchModelName('gpt-4o-2024')).toBeNull();
    expect(matchModelName('qwen3.8-flash-next-nothink')).toBeNull();
    expect(matchModelName('constructor')).toBeNull();
    expect(matchModelName('')).toBeNull();
  });
});

describe('the price of a request (p9 G2)', () => {
  it('uses each price kind', () => {
    expect(priceOf('claude-sonnet-4-5', 10)).toEqual({
      input: 3,
      output: 15,
      cacheRead: 0.3,
      cacheWrite: 3.75,
    });
  });

  it('falls back to the input price for a cache kind the vendor does not list', () => {
    expect(priceOf('gpt-5.4', 10)).toEqual({
      input: 2.5,
      output: 15,
      cacheRead: 0.25,
      cacheWrite: 2.5,
    });
    expect(priceOf('gpt-5.2-pro', 10)).toEqual({
      input: 21,
      output: 168,
      cacheRead: 21,
      cacheWrite: 21,
    });
  });

  it('picks the price set below, at and above a prompt-length limit', () => {
    expect(priceOf('claude-haiku-5-5', 99_999)?.input).toBe(0.1);
    expect(priceOf('claude-haiku-5-5', 100_000)?.input).toBe(0.1);
    expect(priceOf('claude-haiku-5-5', 100_001)).toEqual({
      input: 0.5,
      output: 2.5,
      cacheRead: 0.05,
      cacheWrite: 0.625,
    });
    expect(priceOf('gpt-6.2-sol', 272_000)?.input).toBe(2);
    expect(priceOf('gpt-6.2-sol', 272_001)?.input).toBe(4);
    expect(priceOf('gpt-4o', 5_000_000)?.input).toBe(2.5);
  });

  it('is null for an unknown name', () => {
    expect(priceOf('llama-3', 10)).toBeNull();
  });
});

describe('the cost of a request (p9 G2)', () => {
  it('is whole billionths of a dollar, over all four kinds', () => {
    // 1,000 input at $3, 500 output at $15, 2,000 cache read at $0.30, 400 cache write at $3.75 per million tokens.
    const cost = costOfRequest(
      'hosted',
      'claude-sonnet-4-5',
      counts({
        inputTokens: 1000,
        outputTokens: 500,
        cacheReadTokens: 2000,
        cacheWriteTokens: 400,
      }),
    );
    expect(cost).toBe(3_000_000 + 7_500_000 + 600_000 + 1_500_000);
    expect(Number.isInteger(cost)).toBe(true);
  });

  it('picks the price set by input plus cache read plus cache write', () => {
    // Input alone is under the limit; with the cache reads the prompt is over it.
    const cost = costOfRequest(
      'hosted',
      'claude-haiku-5-5',
      counts({ inputTokens: 50_000, cacheReadTokens: 60_000 }),
    );
    expect(cost).toBe(Math.round((50_000 * 0.5 + 60_000 * 0.05) * 1000));
  });

  it('prices each provider kind but a private server', () => {
    const usage = counts({ inputTokens: 1_000_000 });
    expect(costOfRequest('hosted', 'gpt-4o', usage)).toBe(2_500_000_000);
    expect(costOfRequest('server', 'gpt-4o', usage)).toBe(2_500_000_000);
    expect(costOfRequest('dev', 'gpt-4o', usage)).toBe(2_500_000_000);
    expect(costOfRequest('private-server', 'gpt-4o', usage)).toBeNull();
  });

  it('is null for an unknown name, and zero for a priced request of no tokens', () => {
    expect(costOfRequest('hosted', 'mystery-1', counts({ inputTokens: 5 }))).toBeNull();
    expect(costOfRequest('hosted', 'gpt-4o', counts({}))).toBe(0);
  });
});
