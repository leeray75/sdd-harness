import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ModelsView } from '../../src/renderer/models/ModelsPage';
import { UsagePanel } from '../../src/renderer/models/UsagePage';
import {
  applyAnswer,
  applyFailure,
  applyPeriod,
  createThrottle,
  EMPTY_USAGE_STATE,
  featureRowsShown,
  USAGE_TEXTS,
  type ThrottleClock,
  type UsageState,
} from '../../src/renderer/models/usage-view';
import { EMPTY_MODELS_STATE } from '../../src/renderer/models/view';
import type { ModelProvider } from '../../src/shared/models-overview';
import {
  PAGE_READ_FAILED,
  usagePageOf,
  type UsagePageView,
  type UsagePageInput,
} from '../../src/shared/usage-page';
import type { RequestRecord } from '../../src/shared/usage';

// The Usage and budgets tab's render (p9-usage-page-and-budgets, G5, G7, G10, AC9 part): the tab row, the period select, each
// section, each state, and the throttle of the page's reads. The panel is drawn to static markup from a state.

const HOSTED = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const PRIVATE = '7e6d5c4b-3a29-4180-8f7e-6d5c4b3a2918';
const PROJECT = '0b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4';
const NOW = new Date(2026, 5, 15, 12).getTime();

function req(over: Partial<RequestRecord> = {}): RequestRecord {
  return {
    kind: 'request',
    at: NOW,
    project: PROJECT,
    feature: 'p9-demo',
    session: null,
    build: null,
    job: 'writer',
    providerId: HOSTED,
    providerKind: 'hosted',
    model: 'gpt-4o',
    inputTokens: 12_400,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cost: 310_000_000,
    ...over,
  };
}

const providers: ModelProvider[] = [
  { id: HOSTED, name: 'Claude', kind: 'hosted', vendor: 'openai' } as unknown as ModelProvider,
  {
    id: PRIVATE,
    name: 'Lab box',
    kind: 'server',
    private: true,
    preset: 'agentgateway',
    address: 'http://127.0.0.1:4101',
    headers: {},
  } as unknown as ModelProvider,
];

function pageOf(over: Partial<UsagePageInput> = {}): UsagePageView {
  return usagePageOf({
    records: [req()],
    now: NOW,
    period: 'this-month',
    providers,
    budgets: [{ providerId: HOSTED, cents: 5000 }],
    assignments: [],
    userPrices: [],
    links: [],
    projectNameOf: () => 'Demo project',
    ...over,
  });
}

function stateWith(view: UsagePageView | null, over: Partial<UsageState> = {}): UsageState {
  return { ...EMPTY_USAGE_STATE, view, ...over };
}

function panel(state: UsageState): string {
  const noop = () => undefined;
  return renderToStaticMarkup(
    createElement(UsagePanel, {
      state,
      onPeriod: noop,
      onShowAll: noop,
      onRetry: noop,
      onBudget: noop,
      onRemoveBudget: noop,
      onEditPrice: noop,
      onAddPrice: noop,
      onUseList: noop,
      onRemovePrice: noop,
    }),
  );
}

describe('the tab row (p9 G5)', () => {
  function models(tab: 'providers' | 'usage'): string {
    return renderToStaticMarkup(
      createElement(ModelsView, {
        state: EMPTY_MODELS_STATE,
        tab,
        onTab: () => undefined,
        usage: createElement('p', { className: 'usage-marker' }, 'usage body'),
      }),
    );
  }

  it('shows two real buttons, and marks the open one aria-current="page"', () => {
    const usageOpen = models('usage');
    expect(usageOpen).toMatch(/<button[^>]*aria-current="page"[^>]*>Usage and budgets<\/button>/);
    expect(usageOpen).toMatch(/<button[^>]*>Models and providers<\/button>/);
    expect(usageOpen).toContain('usage body');
    const providersOpen = models('providers');
    expect(providersOpen).toMatch(
      /<button[^>]*aria-current="page"[^>]*>Models and providers<\/button>/,
    );
    expect(providersOpen).not.toContain('usage body');
    expect(providersOpen).toContain('Add provider');
    expect(usageOpen).not.toContain('Add provider');
  });
});

describe('the states (p9 G10)', () => {
  it('draws the loading text until the first figures come', () => {
    const markup = panel(stateWith(null));
    expect(markup).toContain(USAGE_TEXTS.loading);
    // The loading text is read by the announcer after the skeleton's wait, not by a live region of its own (p9 G5).
    expect(markup).not.toContain('role="status"');
    expect(markup).not.toContain('Monthly budgets');
  });

  it('draws a failure with Try again, and keeps the figures already shown', () => {
    const failedNoFigures = panel(stateWith(null, { failed: true }));
    expect(failedNoFigures).toContain(USAGE_TEXTS.failed);
    expect(failedNoFigures).toContain(USAGE_TEXTS.tryAgain);
    expect(failedNoFigures).not.toContain(USAGE_TEXTS.loading);

    const failedWithFigures = panel(stateWith(pageOf(), { failed: true }));
    expect(failedWithFigures).toContain(USAGE_TEXTS.failed);
    expect(failedWithFigures).toContain('Monthly budgets');
    expect(failedWithFigures).toContain('$0.31');
  });

  it('draws "No usage recorded yet." in place of the three tables, with the budgets and prices still shown', () => {
    const markup = panel(stateWith(pageOf({ records: [] })));
    expect(markup).toContain(USAGE_TEXTS.noRecords);
    expect(markup).not.toContain('By feature');
    expect(markup).not.toContain('By model');
    expect(markup).toContain('Monthly budgets');
    expect(markup).toContain('Prices');
  });

  it('tells the budgets section to add a provider when there is none', () => {
    const markup = panel(stateWith(pageOf({ providers: [], budgets: [] })));
    expect(markup).toContain(USAGE_TEXTS.budgetsEmpty);
  });
});

describe('the sections (p9 G5, G6)', () => {
  it('draws the period select with each choice, the total line and the note', () => {
    const page = pageOf({
      records: [req(), req({ at: new Date(2026, 4, 20, 12).getTime() })],
    });
    const markup = panel(stateWith(page));
    expect(markup).toContain('<label for="usage-period"');
    expect(markup).toContain('<select id="usage-period"');
    expect(markup).toContain('<option value="this-month" selected="">This month</option>');
    expect(markup).toContain('<option value="2026-05">May 2026</option>');
    expect(markup).toContain('<option value="all">All kept months</option>');
    expect(markup).toContain('$0.31 · 12.4k tokens');
    expect(markup).toContain('a cost can differ from the vendor');
  });

  it('draws the three tables with the names of the app, and the feature table cut to 20 rows with Show all', () => {
    const records = Array.from({ length: 22 }, (_, index) =>
      req({ feature: `p9-f${index}`, cost: 1_000_000_000 }),
    );
    const cut = panel(stateWith(pageOf({ records })));
    expect(cut).toContain('Show all');
    expect(cut).toContain('Writes code');
    const shown = (cut.match(/<th scope="row">p9-f\d+/g) ?? []).length;
    expect(shown).toBe(20);
    const all = panel(stateWith(pageOf({ records }), { showAll: true }));
    expect(all).not.toContain('Show all');
    expect((all.match(/<th scope="row">p9-f\d+/g) ?? []).length).toBe(22);
  });

  it('shows the project name beside a feature, and "Removed project" for a removed one', () => {
    const page = pageOf({ projectNameOf: () => null });
    expect(panel(stateWith(page))).toContain('Removed project');
  });

  it('draws the budget rows with the level word, Set budget, Change and Remove, and no control for a private server', () => {
    const page = pageOf({
      records: [
        req({ cost: 40_000_000_000 }),
        req({ providerId: PRIVATE, providerKind: 'private-server', cost: null, inputTokens: 5000 }),
      ],
    });
    const markup = panel(stateWith(page));
    expect(markup).toContain('Near the limit');
    expect(markup).toContain('Change');
    expect(markup).toContain('Remove');
    expect(markup).not.toContain('Set budget for Lab box');
    expect(markup).toContain('5.0k tokens');
    const noBudget = panel(stateWith(pageOf({ budgets: [] })));
    expect(noBudget).toContain('No budget');
    expect(noBudget).toContain('Set budget');
    expect(noBudget).not.toContain('Over budget');
  });

  it('draws each price with its source line, its Edit, and Use list price or Remove price only where they apply', () => {
    const page = pageOf({
      records: [
        req({ model: 'gpt-4o' }),
        req({
          model: 'lab-model',
          providerKind: 'private-server',
          providerId: PRIVATE,
          cost: null,
        }),
      ],
      userPrices: [
        { model: 'gpt-4o', input: 1, output: 2, cacheRead: null, cacheWrite: null },
        { model: 'qwen-custom', input: 0, output: 0, cacheRead: null, cacheWrite: null },
      ],
    });
    const markup = panel(stateWith(page));
    expect(markup).toContain('Your price');
    expect(markup).toContain('Use list price');
    expect(markup).toContain('Remove price');
    expect(markup).toContain('$0.00');
    expect(markup).toContain('Add a price');
  });

  it('draws a refusal of an action as a live alert with its fixed reason', () => {
    const markup = panel(
      stateWith(pageOf(), { notice: 'The change could not be saved; nothing was changed.' }),
    );
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('The change could not be saved; nothing was changed.');
  });

  it('tells each level by its word as well as its class (AC10)', () => {
    const page = pageOf({ records: [req({ cost: 50_000_000_000 })] });
    const markup = panel(stateWith(page));
    expect(markup).toContain('Over budget');
    expect(markup).toContain('100% · Over budget');
  });
});

describe('the state changes (p9 G5, G9, G10)', () => {
  it('keeps the figures on a refusal, and sets the failure', () => {
    const shown = stateWith(pageOf());
    const after = applyAnswer(shown, { ok: false, reason: PAGE_READ_FAILED });
    expect(after.view).toBe(shown.view);
    expect(after.failed).toBe(true);
    const recovered = applyAnswer(after, { ok: true, page: pageOf() });
    expect(recovered.failed).toBe(false);
  });

  it('keeps the figures on a failed read with no answer', () => {
    const shown = stateWith(pageOf());
    expect(applyFailure(shown).view).toBe(shown.view);
  });

  it('a new period cuts the feature table back to its first rows', () => {
    const expanded = stateWith(pageOf(), { showAll: true });
    const next = applyPeriod(expanded, '2026-05');
    expect(next.period).toBe('2026-05');
    expect(next.showAll).toBe(false);
    expect(next.view).toBe(expanded.view);
  });

  it('shows the first 20 rows of a long feature table, and all of them when asked', () => {
    const rows = Array.from({ length: 21 }, (_, i) => ({
      key: `k${i}`,
      label: `f${i}`,
      sub: null,
      tokens: 1,
      tokensText: '1 token',
      cost: 0,
      costText: '—',
      unpricedTokens: 1,
    }));
    expect(featureRowsShown(rows, false)).toEqual({ rows: rows.slice(0, 20), more: true });
    expect(featureRowsShown(rows, true)).toEqual({ rows, more: false });
    expect(featureRowsShown(rows.slice(0, 20), false).more).toBe(false);
  });
});

describe('the page reads (p9 G9)', () => {
  function fakeClock(): ThrottleClock & { advance(ms: number): void; pending: number } {
    let now = 0;
    const timers: Array<{ at: number; run: () => void; id: number }> = [];
    let nextId = 1;
    return {
      now: () => now,
      setTimeout(run, ms) {
        const id = nextId++;
        timers.push({ at: now + ms, run, id });
        return id;
      },
      clearTimeout(handle) {
        const index = timers.findIndex((timer) => timer.id === handle);
        if (index >= 0) timers.splice(index, 1);
      },
      advance(ms) {
        now += ms;
        for (const timer of timers.filter((t) => t.at <= now)) {
          timers.splice(timers.indexOf(timer), 1);
          timer.run();
        }
      },
      get pending() {
        return timers.length;
      },
    };
  }

  it('runs at once, then at most once a second, with one trailing read after the last push', () => {
    const clock = fakeClock();
    let reads = 0;
    const throttle = createThrottle(
      () => {
        reads += 1;
      },
      1000,
      clock,
    );
    throttle.call();
    expect(reads).toBe(1);
    clock.advance(100);
    throttle.call();
    throttle.call();
    throttle.call();
    expect(reads).toBe(1);
    clock.advance(900);
    expect(reads).toBe(2);
    expect(clock.pending).toBe(0);
  });

  it('reads again at once when the last read is more than a second old', () => {
    const clock = fakeClock();
    let reads = 0;
    const throttle = createThrottle(
      () => {
        reads += 1;
      },
      1000,
      clock,
    );
    throttle.call();
    clock.advance(5000);
    throttle.call();
    expect(reads).toBe(2);
  });

  it('drops a pending read when cancelled', () => {
    const clock = fakeClock();
    let reads = 0;
    const throttle = createThrottle(
      () => {
        reads += 1;
      },
      1000,
      clock,
    );
    throttle.call();
    throttle.call();
    throttle.cancel();
    clock.advance(2000);
    expect(reads).toBe(1);
  });
});
