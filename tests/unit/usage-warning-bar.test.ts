import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UsageWarningBar } from '../../src/renderer/shell/UsageWarningBar';
import {
  announceTextOf,
  barShown,
  barTextOf,
  seenAfterDismiss,
  warningKeyOf,
  type BudgetWarning,
} from '../../src/shared/usage-page';

// The budget warning bar (p9-usage-page-and-budgets, G8, AC9 and AC10 part). Its visible sentence carries the amounts; its live
// region says the level in words only, so an amount change is not announced again; Dismiss hides it until the warning changes.

const CLAUDE = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const BOX = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';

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

describe("the bar's texts (p9 G8)", () => {
  it('reads one provider at 80% with its amounts, and the two buttons', () => {
    const markup = renderToStaticMarkup(
      createElement(UsageWarningBar, {
        warnings: [warning()],
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    expect(markup).toContain('Claude has used 84% of this month&#x27;s budget ($42.10 of $50.00).');
    expect(markup).toContain('Open Usage and budgets');
    expect(markup).toContain('>Dismiss<');
    // The bar has no live region; the announcer reads its sentence once when it appears (p9 G5).
    expect(markup).not.toContain('role="status"');
  });

  it('reads one provider over budget, with the red panel and the word', () => {
    const over = warning({ level: 'over', percent: 102, spentDollars: '$51.20' });
    expect(barTextOf([over])).toBe("Claude is over this month's budget ($51.20 of $50.00).");
    const markup = renderToStaticMarkup(
      createElement(UsageWarningBar, {
        warnings: [over],
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    expect(markup).toContain('usage-bar usage-bar--over');
  });

  it('reads several providers as a count', () => {
    const two = [warning(), warning({ providerId: BOX, name: 'Box' })];
    expect(barTextOf(two)).toBe("2 providers have used 80% or more of this month's budget.");
  });

  it('keeps the live region to the words, so an amount change is not announced again', () => {
    const before = renderToStaticMarkup(
      createElement(UsageWarningBar, {
        warnings: [warning()],
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    const after = renderToStaticMarkup(
      createElement(UsageWarningBar, {
        warnings: [warning({ percent: 90, spentDollars: '$45.00' })],
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    // The bar has no live region; the sentence the announcer reads keeps the level in words only (G5).
    expect(before).not.toContain('role="status"');
    expect(after).not.toContain('role="status"');
    expect(announceTextOf([warning()])).toBe(
      announceTextOf([warning({ percent: 90, spentDollars: '$45.00' })]),
    );
    expect(announceTextOf([warning()])).not.toContain('$');
    expect(announceTextOf([warning()])).toContain('has used 80% or more of this month');
  });

  it('announces a change of level, and a change in the number of providers', () => {
    expect(announceTextOf([warning()])).not.toBe(announceTextOf([warning({ level: 'over' })]));
    expect(announceTextOf([warning({ level: 'over' })])).toBe(
      "Claude is over this month's budget.",
    );
    expect(announceTextOf([warning(), warning({ providerId: BOX, name: 'Box' })])).toBe(
      "2 providers have used 80% or more of this month's budget.",
    );
    expect(announceTextOf([])).toBeNull();
  });
});

describe("the bar's dismiss and its return (p9 G8)", () => {
  it('is hidden after Dismiss until a provider reaches a higher level, another reaches 80%, the budget changes or a month starts', () => {
    const shown = [warning()];
    const seen = seenAfterDismiss(shown, new Set());
    expect(barShown(shown, seen)).toBe(false);
    expect(barShown([warning({ level: 'over' })], seen)).toBe(true);
    expect(barShown([warning(), warning({ providerId: BOX, name: 'Box' })], seen)).toBe(true);
    expect(barShown([warning({ budgetCents: 6000 })], seen)).toBe(true);
    expect(barShown([warning({ month: '2026-07' })], seen)).toBe(true);
  });

  it('comes back at a restart, since the dismiss is kept in the window only', () => {
    expect(barShown([warning()], new Set())).toBe(true);
  });

  it('keys a warning by its month, provider, level and budget only', () => {
    expect(warningKeyOf(warning())).toBe(`2026-06|${CLAUDE}|warning|5000`);
    expect(warningKeyOf(warning({ percent: 99, spentDollars: '$49.00' }))).toBe(
      warningKeyOf(warning()),
    );
  });
});
