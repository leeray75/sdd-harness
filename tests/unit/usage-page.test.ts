import { describe, expect, it } from 'vitest';
import type { ModelProvider } from '../../src/shared/models-overview';
import {
  barShown,
  barTextOf,
  budgetRowsOf,
  FEATURE_ROWS_SHOWN,
  isPeriodId,
  levelOf,
  localMonthOf,
  pageCostText,
  pageTotalOf,
  percentOf,
  periodRecordsOf,
  periodsOf,
  priceRowsOf,
  priceText,
  seenAfterDismiss,
  tablesOf,
  usagePageOf,
  warningsOf,
  type BudgetWarning,
  type PageProvider,
} from '../../src/shared/usage-page';
import { type RequestRecord, type UsageRecord, tokensOf } from '../../src/shared/usage';

// The page's figures (p9-usage-page-and-budgets, G3, G5, G6, G8, AC4, AC6, AC7). Each month is built with local Date parts, so
// the checks hold in any time zone the test machine has.

const P1 = '0b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4';
const P2 = '1c9d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5';
const P3 = '2d0e3f4a-5b6c-4d7e-8f80-91a2b3c4d5e6';
const HOSTED = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const SERVER = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';
const PRIVATE = '7e6d5c4b-3a29-4180-8f7e-6d5c4b3a2918';
const JUNE = new Date(2026, 5, 15, 12).getTime();
const NOW = JUNE;
const GB = 1_000_000_000; // one dollar in billionths
const CENT = 10_000_000; // one cent in billionths

function req(over: Partial<RequestRecord> = {}): RequestRecord {
  return {
    kind: 'request',
    at: JUNE,
    project: P1,
    feature: 'p9-demo',
    session: null,
    build: null,
    job: 'writer',
    providerId: HOSTED,
    providerKind: 'hosted',
    model: 'gpt-4o',
    inputTokens: 1000,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cost: 0,
    ...over,
  };
}

function hosted(id: string, name: string): ModelProvider {
  return { id, name, kind: 'hosted', vendor: 'openai' } as unknown as ModelProvider;
}

function server(id: string, name: string, isPrivate: boolean): ModelProvider {
  return {
    id,
    name,
    kind: 'server',
    private: isPrivate,
    preset: 'agentgateway',
    address: 'http://127.0.0.1:4100',
    headers: {},
  } as unknown as ModelProvider;
}

const noProject = (): string | null => null;

describe('the level of a budget (p9 G3, AC4)', () => {
  const budget = 5000; // $50.00, so the budget is 5 * 10^10 billionths
  const full = budget * CENT;

  it('is on track just under 80%, warns from exactly 80%, and is over from exactly 100%', () => {
    expect(levelOf(0, budget)).toBe('on-track');
    expect(levelOf((full * 8) / 10 - 1, budget)).toBe('on-track');
    expect(levelOf((full * 8) / 10, budget)).toBe('warning');
    expect(levelOf(full - 1, budget)).toBe('warning');
    expect(levelOf(full, budget)).toBe('over');
    expect(levelOf((full * 12) / 10, budget)).toBe('over');
  });

  it('compares whole billionths, so one billionth under 80% of a one-cent budget is on track', () => {
    const oneCent = 1;
    expect(levelOf((CENT * 8) / 10 - 1, oneCent)).toBe('on-track');
    expect(levelOf((CENT * 8) / 10, oneCent)).toBe('warning');
  });

  it('reads no level without a budget', () => {
    expect(levelOf(10 * GB, null)).toBe('none');
  });

  it('shows the percentage rounded down, so 84.9% reads 84 and 79.9% reads 79', () => {
    expect(percentOf((full * 849) / 1000, budget)).toBe(84);
    expect(percentOf((full * 799) / 1000, budget)).toBe(79);
    expect(percentOf(full, budget)).toBe(100);
    expect(percentOf((full * 12) / 10, budget)).toBe(120);
  });
});

describe('the local month (p9 G3, AC4)', () => {
  it('takes the first and the last moment of a local month, with no time zone assumed', () => {
    expect(localMonthOf(new Date(2026, 5, 1, 0, 0, 0, 0).getTime())).toBe('2026-06');
    expect(localMonthOf(new Date(2026, 5, 30, 23, 59, 59, 999).getTime())).toBe('2026-06');
    expect(localMonthOf(new Date(2026, 6, 1, 0, 0, 0, 0).getTime())).toBe('2026-07');
    expect(localMonthOf(new Date(2026, 5, 1, 0, 0, 0, 0).getTime() - 1)).toBe('2026-05');
  });

  it('counts a record in the budget of its local month only', () => {
    const providers: PageProvider[] = [{ id: HOSTED, name: 'Claude', kind: 'hosted' }];
    const justBefore = new Date(2026, 5, 1, 0, 0, 0, 0).getTime() - 1;
    const first = new Date(2026, 5, 1, 0, 0, 0, 0).getTime();
    const records = [req({ at: justBefore, cost: 4 * GB }), req({ at: first, cost: 1 * GB })];
    const spend = new Map([[HOSTED, pageTotalOf(records.slice(1))]]);
    const [row] = budgetRowsOf(providers, [{ providerId: HOSTED, cents: 500 }], spend);
    expect(row?.spentDollars).toBe('$1.00');
    const page = usagePageOf({
      records,
      now: first,
      period: 'this-month',
      providers: [hosted(HOSTED, 'Claude')],
      budgets: [{ providerId: HOSTED, cents: 500 }],
      assignments: [],
      userPrices: [],
      links: [],
      projectNameOf: noProject,
    });
    expect(page.budgets[0]?.spentDollars).toBe('$1.00');
  });
});

describe('budgets (p9 G3, AC4)', () => {
  it('has no level and no control for a private server, which shows its tokens', () => {
    const providers: PageProvider[] = [{ id: PRIVATE, name: 'Lab box', kind: 'private-server' }];
    const spend = new Map([
      [
        PRIVATE,
        pageTotalOf([
          req({
            providerId: PRIVATE,
            providerKind: 'private-server',
            cost: null,
            inputTokens: 12_400,
          }),
        ]),
      ],
    ]);
    const [row] = budgetRowsOf(providers, [{ providerId: PRIVATE, cents: 500 }], spend);
    expect(row).toMatchObject({
      canBudget: false,
      level: 'none',
      budgetCents: null,
      budgetText: '—',
      spentText: '12.4k tokens',
    });
    expect(warningsOf([row as NonNullable<typeof row>], '2026-06')).toEqual([]);
  });

  it('counts unpriced tokens out of the spend and says how many were left out', () => {
    const records = [req({ cost: 40 * GB }), req({ cost: null, inputTokens: 2_000 })];
    const providers: PageProvider[] = [{ id: HOSTED, name: 'Claude', kind: 'hosted' }];
    const [row] = budgetRowsOf(
      providers,
      [{ providerId: HOSTED, cents: 5000 }],
      new Map([[HOSTED, pageTotalOf(records)]]),
    );
    expect(row?.spentDollars).toBe('$40.00');
    expect(row?.spentText).toBe('$40.00 + 2.0k tokens');
    expect(row?.unpricedText).toBe('2.0k tokens not counted');
    expect(row?.level).toBe('warning');
    expect(row?.percent).toBe(80);
  });

  it('reads the level word and the warning at each line', () => {
    const providers: PageProvider[] = [{ id: HOSTED, name: 'Claude', kind: 'hosted' }];
    const at = (cost: number) =>
      budgetRowsOf(
        providers,
        [{ providerId: HOSTED, cents: 5000 }],
        new Map([[HOSTED, pageTotalOf([req({ cost })])]]),
      )[0];
    expect(at(40 * GB - 1)?.levelText).toBe('On track');
    expect(at(40 * GB)?.levelText).toBe('Near the limit');
    expect(at(50 * GB - 1)?.levelText).toBe('Near the limit');
    expect(at(50 * GB)?.levelText).toBe('Over budget');
    expect(at(50 * GB)?.percentText).toBe('100%');
  });

  it('reads "No budget" for a provider with none', () => {
    const [row] = budgetRowsOf([{ id: HOSTED, name: 'Claude', kind: 'hosted' }], [], new Map());
    expect(row).toMatchObject({ budgetText: 'No budget', level: 'none', percentText: null });
  });
});

describe('the period and its tables (p9 G5, G6, AC6)', () => {
  const P_JUNE = JUNE;
  const MAY = new Date(2026, 4, 20, 12).getTime();
  const DEC = new Date(2025, 11, 3, 12).getTime();

  it('lists this month first, then the earlier months with records, newest first, then all kept months', () => {
    const periods = periodsOf([req({ at: P_JUNE }), req({ at: MAY }), req({ at: DEC })], NOW);
    expect(periods).toEqual([
      { id: 'this-month', label: 'This month' },
      { id: '2026-05', label: 'May 2026' },
      { id: '2025-12', label: 'December 2025' },
      { id: 'all', label: 'All kept months' },
    ]);
    expect(periodRecordsOf([req({ at: P_JUNE }), req({ at: MAY })], '2026-05', NOW)).toHaveLength(
      1,
    );
    expect(periodRecordsOf([req({ at: P_JUNE }), req({ at: MAY })], 'all', NOW)).toHaveLength(2);
  });

  it('keeps every request record of a period in one row of each table, with the same totals', () => {
    const records: UsageRecord[] = [
      req({ feature: 'p9-demo', project: P1, inputTokens: 1000, cost: 2 * GB, providerId: HOSTED }),
      req({
        feature: 'p9-demo',
        project: P2,
        inputTokens: 500,
        cost: 1 * GB,
        model: 'claude-haiku-5-5',
        job: 'reviewer',
      }),
      req({
        feature: null,
        session: 'aaaaaaaa-1111-4111-8111-111111111111',
        inputTokens: 300,
        cost: null,
        job: 'planner',
        providerKind: 'hosted',
      }),
      req({
        feature: null,
        session: 'bbbbbbbb-2222-4222-8222-222222222222',
        inputTokens: 700,
        cost: 3 * GB,
        job: 'planner',
      }),
      req({
        feature: 'p9-old',
        project: P3,
        inputTokens: 4000,
        cost: 5 * GB,
        model: 'constructor',
      }),
      {
        kind: 'build',
        at: JUNE,
        project: P1,
        feature: 'p9-demo',
        build: '44444444-4444-4444-8444-444444444444',
      },
      {
        kind: 'step',
        at: JUNE,
        project: P1,
        feature: 'p9-demo',
        build: '44444444-4444-4444-8444-444444444444',
        job: 'writer',
        ms: 5000,
      },
    ];
    const links = [
      { session: 'aaaaaaaa-1111-4111-8111-111111111111', project: P1, feature: 'p9-demo' },
    ];
    const projectNameOf = (project: string): string | null =>
      project === P3 ? null : `Project ${project.slice(0, 4)}`;
    const total = pageTotalOf(records);
    const tables = tablesOf(records, links, projectNameOf);

    for (const rows of [tables.feature, tables.job, tables.model]) {
      expect(rows.reduce((sum, row) => sum + row.tokens, 0)).toBe(total.tokens);
      expect(rows.reduce((sum, row) => sum + row.cost, 0)).toBe(total.cost);
      expect(rows.reduce((sum, row) => sum + row.unpricedTokens, 0)).toBe(total.unpricedTokens);
    }
    expect(total.tokens).toBe(tokensOf(records[0] as RequestRecord) + 500 + 300 + 700 + 4000);

    // The linked chat's pre-link record counts in the feature's row; the unlinked chat shares one row.
    const demo = tables.feature.find(
      (row) => row.label === 'p9-demo' && row.sub === 'Project 0b8c',
    );
    expect(demo?.tokens).toBe(1000 + 300);
    expect(tables.feature.find((row) => row.label === 'Chats with no feature')?.tokens).toBe(700);
    expect(tables.feature.find((row) => row.label === 'p9-old')?.sub).toBe('Removed project');
    expect(tables.feature.filter((row) => row.label === 'p9-demo')).toHaveLength(2);
    expect(tables.job.map((row) => row.label)).toEqual(
      expect.arrayContaining(['Plans and chats', 'Writes code', 'Reviews code']),
    );
    expect(tables.model.find((row) => row.label === 'constructor')?.cost).toBe(5 * GB);
  });

  it('sorts rows by cost, then tokens, then name, highest first', () => {
    const tables = tablesOf(
      [
        req({ model: 'zeta', cost: 1 * GB, inputTokens: 10 }),
        req({ model: 'alpha', cost: 1 * GB, inputTokens: 10 }),
        req({ model: 'beta', cost: 1 * GB, inputTokens: 99 }),
        req({ model: 'top', cost: 9 * GB, inputTokens: 1 }),
      ],
      [],
      noProject,
    );
    expect(tables.model.map((row) => row.label)).toEqual(['top', 'beta', 'alpha', 'zeta']);
  });

  it('shows the first 20 features of a long table, then the rest with Show all', () => {
    expect(FEATURE_ROWS_SHOWN).toBe(20);
    const records = Array.from({ length: 25 }, (_, index) =>
      req({ feature: `p9-f${index}`, cost: GB }),
    );
    expect(tablesOf(records, [], noProject).feature).toHaveLength(25);
  });

  it('reads "—" for a cost when nothing is priced, and the partly priced text otherwise', () => {
    expect(pageCostText(pageTotalOf([req({ cost: null, inputTokens: 12_400 })]))).toBe('—');
    expect(
      pageCostText(
        pageTotalOf([req({ cost: 310_000_000 }), req({ cost: null, inputTokens: 12_400 })]),
      ),
    ).toBe('$0.31 + 12.4k tokens');
    expect(pageCostText(pageTotalOf([req({ cost: 0 })]))).toBe('$0.00');
  });

  it('keeps a step or build record out of every table', () => {
    const records: UsageRecord[] = [
      {
        kind: 'build',
        at: JUNE,
        project: P1,
        feature: 'p9-demo',
        build: '44444444-4444-4444-8444-444444444444',
      },
    ];
    expect(tablesOf(records, [], noProject)).toEqual({ feature: [], job: [], model: [] });
    expect(pageTotalOf(records)).toEqual({
      tokens: 0,
      cost: 0,
      unpricedTokens: 0,
      pricedRecords: 0,
    });
  });

  it('keeps the total of the page equal to its tables', () => {
    const records: UsageRecord[] = [
      req({ cost: GB }),
      req({ model: 'gpt-4o-mini', cost: null, inputTokens: 900 }),
    ];
    const page = usagePageOf({
      records,
      now: NOW,
      period: 'this-month',
      providers: [hosted(HOSTED, 'Claude')],
      budgets: [],
      assignments: [],
      userPrices: [],
      links: [],
      projectNameOf: noProject,
    });
    expect(page.totalText).toBe('$1.00 + 900 tokens');
    expect(page.totalTokensText).toBe('1.9k tokens');
    expect(page.tables.model.reduce((sum, row) => sum + row.tokens, 0)).toBe(1900);
  });
});

describe('the Prices list (p9 G1, G5, AC7)', () => {
  it('leaves out a model used only on private servers, and shows its cost as "—"', () => {
    const records = [
      req({
        providerId: PRIVATE,
        providerKind: 'private-server',
        model: 'lab-model',
        cost: null,
        inputTokens: 5000,
      }),
    ];
    const rows = priceRowsOf({
      records,
      providers: [{ id: PRIVATE, name: 'Lab', kind: 'private-server' }],
      assignments: [],
      userPrices: [],
    });
    expect(rows.map((row) => row.key)).not.toContain('lab-model');
    const page = usagePageOf({
      records,
      now: NOW,
      period: 'this-month',
      providers: [server(PRIVATE, 'Lab', true)],
      budgets: [],
      assignments: [],
      userPrices: [],
      links: [],
      projectNameOf: noProject,
    });
    expect(page.tables.model[0]).toMatchObject({ label: 'lab-model', tokens: 5000, costText: '—' });
    expect(page.prices).toEqual([]);
  });

  it('lists a used model, an assigned model on a provider that can be priced, and a model with a user price', () => {
    const rows = priceRowsOf({
      records: [req({ model: 'gpt-4o' })],
      providers: [
        { id: HOSTED, name: 'Claude', kind: 'hosted' },
        { id: SERVER, name: 'Box', kind: 'server' },
      ],
      assignments: [{ model: { provider: SERVER, model: 'claude-haiku-5-5' }, backup: null }],
      userPrices: [
        { model: 'qwen-custom', input: 1, output: 2, cacheRead: null, cacheWrite: null },
      ],
    });
    expect(rows.map((row) => row.key)).toEqual(['claude-haiku-5-5', 'gpt-4o', 'qwen-custom']);
    const gpt = rows.find((row) => row.key === 'gpt-4o');
    expect(gpt).toMatchObject({
      source: 'list',
      sourceText: 'List price, read on 2026-12-13',
      canUseList: false,
      canRemove: false,
    });
    expect(gpt?.prices).toMatchObject({ input: 2.5, output: 10 });
    const custom = rows.find((row) => row.key === 'qwen-custom');
    expect(custom).toMatchObject({
      source: 'user',
      sourceText: 'Your price',
      canRemove: true,
      canUseList: false,
    });
    expect(custom?.prices).toEqual({ input: 1, output: 2, cacheRead: 1, cacheWrite: 1 });
  });

  it('says a model with a higher list price for long prompts, and not for a user price', () => {
    const rows = priceRowsOf({
      records: [req({ model: 'claude-haiku-5-5' })],
      providers: [{ id: HOSTED, name: 'Claude', kind: 'hosted' }],
      assignments: [],
      userPrices: [],
    });
    expect(rows[0]?.longPromptText).toBe('Higher list price for prompts over 100,000 tokens');
    const withUser = priceRowsOf({
      records: [req({ model: 'claude-haiku-5-5' })],
      providers: [{ id: HOSTED, name: 'Claude', kind: 'hosted' }],
      assignments: [],
      userPrices: [
        { model: 'claude-haiku-5-5', input: 1, output: 1, cacheRead: null, cacheWrite: null },
      ],
    });
    expect(withUser[0]).toMatchObject({ longPromptText: null, canUseList: true, canRemove: false });
  });

  it('gives a model with no price "No price", and a price of 0 reads $0.00', () => {
    const rows = priceRowsOf({
      records: [req({ model: 'constructor' }), req({ model: 'gpt-4o-mini' })],
      providers: [{ id: HOSTED, name: 'Claude', kind: 'hosted' }],
      assignments: [],
      userPrices: [{ model: 'free-model', input: 0, output: 0, cacheRead: null, cacheWrite: null }],
    });
    expect(rows.find((row) => row.key === 'constructor')).toMatchObject({
      source: 'none',
      sourceText: 'No price',
      prices: null,
    });
    expect(rows.find((row) => row.key === 'free-model')?.prices).toEqual({
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    });
    expect(priceText(0)).toBe('$0.00');
    expect(priceText(0.0125)).toBe('$0.0125');
    expect(priceText(2.5)).toBe('$2.50');
    expect(priceText(10000)).toBe('$10,000.00');
  });
});

describe('the bar and its dismiss (p9 G8, AC9 part)', () => {
  const warning = (over: Partial<BudgetWarning> = {}): BudgetWarning => ({
    month: '2026-06',
    providerId: HOSTED,
    name: 'Claude',
    level: 'warning',
    percent: 84,
    spentDollars: '$42.10',
    budgetText: '$50.00',
    budgetCents: 5000,
    ...over,
  });

  it('reads one provider, an over-budget provider, and several', () => {
    expect(barTextOf([])).toBeNull();
    expect(barTextOf([warning()])).toBe(
      "Claude has used 84% of this month's budget ($42.10 of $50.00).",
    );
    expect(barTextOf([warning({ level: 'over', spentDollars: '$51.20' })])).toBe(
      "Claude is over this month's budget ($51.20 of $50.00).",
    );
    expect(barTextOf([warning(), warning({ providerId: SERVER, name: 'Box' })])).toBe(
      "2 providers have used 80% or more of this month's budget.",
    );
  });

  it('comes back at a higher level, another provider, a changed budget and a new month, but not for an amount alone', () => {
    const shown = [warning()];
    const seen = seenAfterDismiss(shown, new Set());
    expect(barShown(shown, seen)).toBe(false);
    expect(barShown([warning({ spentDollars: '$43.00', percent: 86 })], seen)).toBe(false);
    expect(barShown([warning({ level: 'over' })], seen)).toBe(true);
    expect(barShown([warning(), warning({ providerId: SERVER, name: 'Box' })], seen)).toBe(true);
    expect(barShown([warning({ budgetCents: 6000 })], seen)).toBe(true);
    expect(barShown([warning({ month: '2026-07' })], seen)).toBe(true);
    expect(barShown([], seen)).toBe(false);
  });

  it('keeps a warning that was never dismissed on screen', () => {
    expect(barShown([warning()], new Set())).toBe(true);
  });
});

describe('the period labels and ids (p9 G5)', () => {
  it('accepts the period ids the page holds and no others', () => {
    expect(isPeriodId('this-month')).toBe(true);
    expect(isPeriodId('all')).toBe(true);
    expect(isPeriodId('2026-05')).toBe(true);
    expect(isPeriodId('2026-13')).toBe(false);
    expect(isPeriodId('constructor')).toBe(false);
    expect(isPeriodId(7)).toBe(false);
  });
});
