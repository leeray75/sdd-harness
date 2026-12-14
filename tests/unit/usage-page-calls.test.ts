import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HumanActionSender } from '../../src/main/human/channel';
import { createUsagePageCalls, type UsagePageCallsDeps } from '../../src/main/usage/page-calls';
import {
  createUsageSettingsStore,
  USAGE_SETTINGS_FILE_NAME,
  type UsageSettingsStore,
} from '../../src/main/usage/settings';
import type { ModelProvider } from '../../src/shared/models-overview';
import { PAGE_READ_FAILED, PAGE_REFUSED, type PageLink } from '../../src/shared/usage-page';
import type { RequestRecord, UsageRecord } from '../../src/shared/usage';
import { SETTINGS_REASONS } from '../../src/shared/usage-settings';

// The Usage and budgets page's calls (p9-usage-page-and-budgets, G9, AC8). The sender must be the app's window, the input must
// be exactly what each call takes, a refusal repeats nothing from the input, and a written batch or a settings change pushes.

const HOSTED = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const SERVER = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';
const PRIVATE = '7e6d5c4b-3a29-4180-8f7e-6d5c4b3a2918';
const PROJECT = '0b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4';
const APP: HumanActionSender = { senderId: 1, frameUrl: 'app://window' };
const OTHER: HumanActionSender = { senderId: 2, frameUrl: 'https://example.test/' };
const SECRET = 'typed-secret-text-4471';
const NOW = new Date(2026, 5, 15, 12).getTime();

const providers: ModelProvider[] = [
  { id: HOSTED, name: 'Claude', kind: 'hosted', vendor: 'openai' } as unknown as ModelProvider,
  {
    id: SERVER,
    name: 'Box',
    kind: 'server',
    private: false,
    preset: 'agentgateway',
    address: 'http://127.0.0.1:4100',
    headers: {},
  } as unknown as ModelProvider,
  {
    id: PRIVATE,
    name: 'Lab',
    kind: 'server',
    private: true,
    preset: 'agentgateway',
    address: 'http://127.0.0.1:4101',
    headers: {},
  } as unknown as ModelProvider,
];

function chatRecord(): RequestRecord {
  return {
    kind: 'request',
    at: NOW,
    project: PROJECT,
    feature: null,
    session: '33333333-3333-4333-8333-333333333333',
    build: null,
    job: 'planner',
    providerId: HOSTED,
    providerKind: 'hosted',
    model: 'gpt-4o',
    inputTokens: 1000,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cost: 2_500_000,
  };
}

let base: string;
let lines: string[];
let pushes: number;
let reads: number;
let readFails: boolean;
let records: UsageRecord[];
let settings: UsageSettingsStore;

beforeEach(async () => {
  base = mkdtempSync(join(tmpdir(), 'usage-page-calls-'));
  lines = [];
  pushes = 0;
  reads = 0;
  readFails = false;
  records = [chatRecord()];
  settings = createUsageSettingsStore({
    filePath: join(base, USAGE_SETTINGS_FILE_NAME),
    logger: { info: () => undefined, error: (m) => lines.push(m) },
  });
  await settings.load();
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function calls(over: Partial<UsagePageCallsDeps> = {}) {
  const deps: UsagePageCallsDeps = {
    isTrustedSender: (sender) => sender.senderId === APP.senderId,
    store: {
      read: async () => {
        reads += 1;
        if (readFails) throw new Error(`read failed for ${SECRET}`);
        return { records: [...records], skipped: 0 };
      },
    },
    settings,
    providersOf: () => providers,
    assignmentsOf: () => [],
    linksOf: (): PageLink[] => [],
    projectNameOf: () => 'Demo',
    now: () => NOW,
    warnings: () => [],
    push: () => {
      pushes += 1;
    },
    log: { error: (message) => lines.push(message) },
    ...over,
  };
  return createUsagePageCalls(deps);
}

describe('the sender (p9 G9, AC8)', () => {
  it('refuses every call from a sender that is not the app window', async () => {
    const c = calls();
    expect(await c.page(OTHER, { period: 'this-month' })).toEqual({
      ok: false,
      reason: PAGE_REFUSED,
    });
    expect(
      await c.savePrice(OTHER, {
        model: 'gpt-4o',
        input: 1,
        output: 2,
        cacheRead: null,
        cacheWrite: null,
      }),
    ).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.invalid,
    });
    expect(await c.resetPrice(OTHER, { model: 'gpt-4o' })).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.invalid,
    });
    expect(await c.saveBudget(OTHER, { providerId: HOSTED, cents: 500 })).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.invalid,
    });
    expect(await c.removeBudget(OTHER, { providerId: HOSTED })).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.invalid,
    });
    expect(await c.warnings(OTHER)).toEqual([]);
    expect(reads).toBe(0);
    expect(settings.budgets()).toEqual([]);
    expect(settings.priceEntries()).toEqual([]);
  });
});

describe('the input (p9 G9, AC8)', () => {
  it('reads the page for a period it holds, and refuses any other shape with a fixed reason', async () => {
    const c = calls();
    const good = await c.page(APP, { period: 'this-month' });
    expect(good.ok).toBe(true);
    if (good.ok) expect(good.page.period).toBe('this-month');
    for (const bad of [
      { period: '2026-13' },
      { period: 'all', extra: SECRET },
      { period: SECRET },
      {},
      'this-month',
      null,
    ]) {
      const answer = await c.page(APP, bad);
      expect(answer).toEqual({ ok: false, reason: PAGE_REFUSED });
    }
    expect(reads).toBe(1);
  });

  it('refuses a price with a wrong field, and repeats nothing typed', async () => {
    const c = calls();
    const results = [
      await c.savePrice(APP, {
        model: SECRET,
        input: 1,
        output: 2,
        cacheRead: null,
        cacheWrite: null,
        extra: SECRET,
      }),
      await c.savePrice(APP, {
        model: 'gpt-4o',
        input: '1',
        output: 2,
        cacheRead: null,
        cacheWrite: null,
      }),
      await c.savePrice(APP, {
        model: 'gpt-4o',
        input: 10001,
        output: 2,
        cacheRead: null,
        cacheWrite: null,
      }),
      await c.resetPrice(APP, { model: '', extra: SECRET }),
      await c.resetPrice(APP, { model: 7 }),
    ];
    for (const result of results) {
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).not.toContain(SECRET);
    }
    expect(settings.priceEntries()).toEqual([]);
  });

  it('saves a price with exactly the five fields', async () => {
    const c = calls();
    expect(
      await c.savePrice(APP, {
        model: 'GPT-4o',
        input: 1,
        output: 2,
        cacheRead: null,
        cacheWrite: 0.5,
      }),
    ).toEqual({
      ok: true,
    });
    expect(settings.priceEntries()).toEqual([
      { model: 'gpt-4o', input: 1, output: 2, cacheRead: null, cacheWrite: 0.5 },
    ]);
    expect(await c.resetPrice(APP, { model: 'gpt-4o' })).toEqual({ ok: true });
    expect(settings.priceEntries()).toEqual([]);
  });

  it('refuses a budget for an unknown provider or a private server, and saves one for a hosted or a server not private', async () => {
    const c = calls();
    expect(
      await c.saveBudget(APP, { providerId: '00000000-0000-4000-8000-000000000000', cents: 500 }),
    ).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.provider,
    });
    expect(await c.saveBudget(APP, { providerId: PRIVATE, cents: 500 })).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.provider,
    });
    expect(await c.saveBudget(APP, { providerId: HOSTED, cents: 0 })).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.invalid,
    });
    expect(await c.saveBudget(APP, { providerId: HOSTED, cents: 500, extra: SECRET })).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.invalid,
    });
    expect(await c.saveBudget(APP, { providerId: SERVER, cents: 700 })).toEqual({ ok: true });
    expect(settings.budgetOf(SERVER)).toBe(700);
    expect(await c.removeBudget(APP, { providerId: SERVER })).toEqual({ ok: true });
    expect(settings.budgetOf(SERVER)).toBeNull();
    expect(await c.removeBudget(APP, { providerId: SERVER, extra: SECRET })).toEqual({
      ok: false,
      reason: SETTINGS_REASONS.invalid,
    });
  });
});

describe('the page and its read (p9 G10, AC8)', () => {
  it('reads a failed page as a fixed text, and logs one line that names no input', async () => {
    readFails = true;
    const answer = await calls().page(APP, { period: 'all' });
    expect(answer).toEqual({ ok: false, reason: PAGE_READ_FAILED });
    expect(lines).toEqual(['usage page: the records could not be read']);
    expect(JSON.stringify(answer)).not.toContain(SECRET);
  });

  it('notices a new local month at each page read', async () => {
    let ticks = 0;
    await calls({ onRead: () => (ticks += 1) }).page(APP, { period: 'this-month' });
    expect(ticks).toBe(1);
  });

  it('answers the warnings to the app window only', async () => {
    const warning = {
      month: '2026-06',
      providerId: HOSTED,
      name: 'Claude',
      level: 'warning' as const,
      percent: 84,
      spentDollars: '$42.10',
      budgetText: '$50.00',
      budgetCents: 5000,
    };
    const c = calls({ warnings: () => [warning] });
    expect(await c.warnings(APP)).toEqual([warning]);
    expect(await c.warnings(OTHER)).toEqual([]);
  });
});

describe('the pushes (p9 G9, AC8)', () => {
  it('pushes for a written batch with a chat that has no feature', () => {
    const c = calls();
    c.recordsWritten([chatRecord()]);
    expect(pushes).toBe(1);
  });

  it('does not push for an empty batch, and pushes for each settings change', () => {
    const c = calls();
    c.recordsWritten([]);
    expect(pushes).toBe(0);
    c.settingsChanged();
    c.settingsChanged();
    expect(pushes).toBe(2);
  });

  it('pushes for a settings save made through the calls', async () => {
    const c = calls();
    await c.saveBudget(APP, { providerId: HOSTED, cents: 500 });
    c.settingsChanged();
    expect(pushes).toBe(1);
  });

  it('keeps the push from throwing into the write that caused it', () => {
    const c = calls({
      push: () => {
        throw new Error('the window is gone');
      },
    });
    expect(() => c.recordsWritten([chatRecord()])).not.toThrow();
    expect(() => c.settingsChanged()).not.toThrow();
  });
});
