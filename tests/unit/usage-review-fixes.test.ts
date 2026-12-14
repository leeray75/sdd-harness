import { describe, expect, it } from 'vitest';
import { applyAnswer, EMPTY_USAGE_STATE } from '../../src/renderer/models/usage-view';
import {
  barShown,
  seenAfterDismiss,
  seenKeptFor,
  usagePageOf,
  type BudgetWarning,
} from '../../src/shared/usage-page';

// Review round 1 fixes (p9-usage-page-and-budgets, R1-2, R1-3): a dismissed warning that goes away is forgotten, so its return
// shows the bar again; and a refused act's reason is cleared when a new answer comes.

const CLAUDE = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';

function warning(over: Partial<BudgetWarning> = {}): BudgetWarning {
  return {
    month: '2026-06',
    providerId: CLAUDE,
    name: 'Claude',
    level: 'warning',
    percent: 84,
    spentDollars: '$42.10',
    budgetText: '$50.00',
    budgetCents: 5000,
    ...over,
  };
}

describe('a dismissed warning that goes away is forgotten (R1-2)', () => {
  it('shows the bar again when the same warning returns after the budget was removed and set again', () => {
    const shown = [warning()];
    const dismissed = seenAfterDismiss(shown, new Set());
    expect(barShown(shown, dismissed)).toBe(false);
    // The budget is removed: no warning. The pruned set forgets the key.
    const afterRemoval = seenKeptFor(dismissed, []);
    expect(afterRemoval.size).toBe(0);
    // The same amount is set again: the warning returns and the bar shows.
    expect(barShown(shown, afterRemoval)).toBe(true);
  });

  it('keeps a key that is still a warning, so the bar stays dismissed when only another provider changes', () => {
    const claude = warning();
    const box = warning({ providerId: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d', name: 'Box' });
    const dismissed = seenAfterDismiss([claude], new Set());
    const kept = seenKeptFor(dismissed, [claude]);
    expect(barShown([claude], kept)).toBe(false);
    expect(barShown([claude, box], kept)).toBe(true);
  });
});

describe("a refused act's reason is cleared by a new answer (R1-3)", () => {
  it('clears the notice when a new page answer is applied, and keeps the figures', () => {
    const page = usagePageOf({
      records: [],
      now: Date.now(),
      period: 'this-month',
      providers: [],
      budgets: [],
      assignments: [],
      userPrices: [],
      links: [],
      projectNameOf: () => null,
    });
    const withNotice = {
      ...EMPTY_USAGE_STATE,
      notice: 'The change could not be saved; nothing was changed.',
    };
    const after = applyAnswer(withNotice, { ok: true, page });
    expect(after.notice).toBeNull();
    expect(after.view).toBe(page);
  });
});
