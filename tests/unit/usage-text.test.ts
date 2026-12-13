import { describe, expect, it } from 'vitest';
import {
  buildTotalText,
  costFactText,
  costText,
  elapsedFactText,
  replyUsageText,
  shippedLineText,
  shippedTimeText,
  timeAndCostText,
  tokensText,
  totalCostText,
  workTimeText,
  type UsageTotal,
} from '../../src/shared/usage';

function total(over: Partial<UsageTotal>): UsageTotal {
  return { tokens: 0, cost: 0, unpricedTokens: 0, workMs: 0, ...over };
}

const DOLLAR = 1_000_000_000;

describe('the texts (p9 G6)', () => {
  it('writes a cost with two decimals, and "<$0.01" under one cent', () => {
    expect(costText(310_000_000)).toBe('$0.31');
    expect(costText(DOLLAR * 12)).toBe('$12.00');
    expect(costText(10_000_000)).toBe('$0.01');
    expect(costText(9_999_999)).toBe('<$0.01');
    expect(costText(1)).toBe('<$0.01');
    expect(costText(0)).toBe('$0.00');
  });

  it('writes tokens as plain, k and M', () => {
    expect(tokensText(980)).toBe('980 tokens');
    expect(tokensText(1)).toBe('1 token');
    expect(tokensText(12_400)).toBe('12.4k tokens');
    expect(tokensText(999_949)).toBe('999.9k tokens');
    expect(tokensText(1_000_000)).toBe('1.0M tokens');
    expect(tokensText(1_200_000)).toBe('1.2M tokens');
  });

  it('writes a total: all priced, partly priced, nothing priced, nothing', () => {
    expect(totalCostText(total({ tokens: 500, cost: 310_000_000 }))).toBe('$0.31');
    expect(
      totalCostText(total({ tokens: 20_000, cost: 310_000_000, unpricedTokens: 12_400 })),
    ).toBe('$0.31 + 12.4k tokens');
    expect(totalCostText(total({ tokens: 12_400, unpricedTokens: 12_400 }))).toBe('12.4k tokens');
    expect(totalCostText(total({}))).toBeNull();
  });

  it('never reads $0.00 for a cost with no known price', () => {
    expect(totalCostText(total({ tokens: 50, unpricedTokens: 50 }))).not.toContain('$');
  });

  it('writes a chat reply', () => {
    expect(replyUsageText(14_200, 60_000_000, 0)).toBe('14.2k tokens · $0.06');
    expect(replyUsageText(14_200, 60_000_000, 3_100)).toBe('14.2k tokens · $0.06 + 3.1k unpriced');
    expect(replyUsageText(14_200, undefined, 14_200)).toBe('14.2k tokens');
    expect(replyUsageText(14_200, 0, 14_200)).toBe('14.2k tokens');
    // An older message has no cost and no unpriced count: its tokens alone.
    expect(replyUsageText(14_200, undefined, undefined)).toBe('14.2k tokens');
  });

  it('writes the working time', () => {
    expect(workTimeText(0)).toBe('0 s');
    expect(workTimeText(40_000)).toBe('40 s');
    expect(workTimeText(400_000)).toBe('6 min 40 s');
    expect(workTimeText(544_000)).toBe('9 min 04 s');
    expect(workTimeText(3_900_000)).toBe('1 h 05 min');
    expect(workTimeText(59_600)).toBe('1 min 00 s');
  });

  it('writes the shipped card time', () => {
    expect(shippedTimeText(32 * 60_000, true)).toBe('32 minutes from ticket to push');
    expect(shippedTimeText(32 * 60_000, false)).toBe('32 minutes from start to push');
    expect(shippedTimeText(5_000, true)).toBe('1 minute from ticket to push');
  });
});

describe('the lines of the cards (p9 G7)', () => {
  const all = total({ tokens: 1000, cost: 310_000_000, workMs: 400_000 });

  it('writes the build card line', () => {
    expect(timeAndCostText(all)).toBe('6 min 40 s · $0.31');
    expect(timeAndCostText(total({ tokens: 10, unpricedTokens: 10, workMs: 40_000 }))).toBe(
      '40 s · 10 tokens',
    );
    expect(timeAndCostText(total({ workMs: 40_000 }))).toBe('40 s');
    expect(timeAndCostText(total({}))).toBeNull();
    expect(timeAndCostText(null)).toBeNull();
  });

  it('writes the review result line', () => {
    expect(buildTotalText(total({ tokens: 1, cost: 460_000_000, workMs: 712_000 }))).toBe(
      'Build total 11 min 52 s · $0.46',
    );
    expect(buildTotalText(null)).toBeNull();
  });

  it('writes the shipped card line', () => {
    const feature = total({ tokens: 9, cost: 580_000_000 });
    expect(shippedLineText(32 * 60_000, true, feature)).toBe(
      '32 minutes from ticket to push · $0.58',
    );
    expect(shippedLineText(32 * 60_000, false, null)).toBe('32 minutes from start to push');
    expect(shippedLineText(null, true, feature)).toBe('$0.58');
    expect(shippedLineText(null, true, null)).toBeNull();
  });

  it('writes the Builds page facts, with a dash for nothing', () => {
    expect(elapsedFactText(400_000)).toBe('6 min 40 s');
    expect(elapsedFactText(0)).toBe('—');
    expect(costFactText(all)).toBe('$0.31');
    expect(costFactText(total({}))).toBe('—');
    expect(costFactText(null)).toBe('—');
  });
});
