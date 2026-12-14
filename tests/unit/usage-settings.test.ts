import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Logger } from '../../src/main/log';
import {
  createUsageSettingsStore,
  USAGE_SETTINGS_FILE_NAME,
  type UsageSettingsStore,
} from '../../src/main/usage/settings';
import { parseBudgetText, parsePriceText, SETTINGS_REASONS } from '../../src/shared/usage-settings';

// The usage settings store (p9-usage-page-and-budgets, G1 to G3, AC3). Each check runs on a temp folder and reads the file
// back. A failed save is made with a folder that cannot be created, so no mock is needed.

const PROVIDER = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const OTHER = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';

let base: string;
let file: string;
let lines: string[];
let logger: Logger;
let changes: number;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'usage-settings-'));
  file = join(base, USAGE_SETTINGS_FILE_NAME);
  lines = [];
  changes = 0;
  logger = { info: (m) => lines.push(m), error: (m) => lines.push(m) };
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function makeStore(path = file): UsageSettingsStore {
  return createUsageSettingsStore({
    filePath: path,
    logger,
    onChange: () => {
      changes += 1;
    },
  });
}

async function loaded(path = file): Promise<UsageSettingsStore> {
  const store = makeStore(path);
  await store.load();
  return store;
}

describe('the typed values (p9 G1, G3)', () => {
  it('reads a price with at most 4 decimals from 0 to 10,000', () => {
    expect(parsePriceText('0', true)).toEqual({ ok: true, value: 0 });
    expect(parsePriceText(' 10000 ', true)).toEqual({ ok: true, value: 10000 });
    expect(parsePriceText('0.0001', true)).toEqual({ ok: true, value: 0.0001 });
    expect(parsePriceText('', false)).toEqual({ ok: true, value: null });
    expect(parsePriceText('', true)).toEqual({ ok: false, reason: SETTINGS_REASONS.priceRequired });
    for (const bad of ['10000.0001', '0.00001', '-1', '1e3', '$2', '2,5', 'abc', '10001']) {
      const result = parsePriceText(bad, true);
      expect(result, bad).toEqual({ ok: false, reason: SETTINGS_REASONS.price });
    }
  });

  it('reads a budget in whole cents, from $0.01 to $1,000,000.00 with at most 2 decimals', () => {
    expect(parseBudgetText('0.01')).toEqual({ ok: true, value: 1 });
    expect(parseBudgetText('50')).toEqual({ ok: true, value: 5000 });
    expect(parseBudgetText('50.5')).toEqual({ ok: true, value: 5050 });
    expect(parseBudgetText('1000000.00')).toEqual({ ok: true, value: 100_000_000 });
    for (const bad of ['0', '0.00', '0.001', '1000000.01', '1000001', '-5', '5.', '$5', '']) {
      expect(parseBudgetText(bad), bad).toEqual({ ok: false, reason: SETTINGS_REASONS.budget });
    }
  });
});

describe('the file (p9 G2)', () => {
  it('reads a missing file as empty, and writes and reads back the prices and budgets', async () => {
    const store = await loaded();
    expect(store.priceEntries()).toEqual([]);
    expect(store.budgets()).toEqual([]);
    expect(await store.savePrice({ model: 'Gpt-4o', input: 1, output: 2, cacheRead: 0.1 })).toEqual(
      {
        ok: true,
      },
    );
    expect(await store.saveBudget({ providerId: PROVIDER, cents: 5000 })).toEqual({ ok: true });
    expect(changes).toBe(2);

    const again = await loaded();
    expect(again.priceEntries()).toEqual([
      { model: 'gpt-4o', input: 1, output: 2, cacheRead: 0.1, cacheWrite: null },
    ]);
    expect(again.budgetOf(PROVIDER)).toBe(5000);
    expect(again.prices().get('gpt-4o')).toEqual({ input: 1, output: 2, cacheRead: 0.1 });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
      version: 1,
      prices: [{ model: 'gpt-4o', input: 1, output: 2, cacheRead: 0.1, cacheWrite: null }],
      budgets: [{ providerId: PROVIDER, cents: 5000 }],
    });
  });

  it('sets a bad file aside with a reason code and starts empty', async () => {
    writeFileSync(file, '{ not json with a secret-looking sk-Example-KEY-1', 'utf8');
    const store = await loaded();
    expect(store.priceEntries()).toEqual([]);
    expect(store.budgets()).toEqual([]);
    const kept = readdirSync(base).filter((name) =>
      name.startsWith(`${USAGE_SETTINGS_FILE_NAME}.corrupt-`),
    );
    expect(kept).toHaveLength(1);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('reason: not-json');
    expect(lines[0]).not.toContain('sk-Example');
  });

  it('sets a file with an invalid price or budget aside', async () => {
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        prices: [{ model: 'x', input: 99999, output: 1 }],
        budgets: [],
      }),
      'utf8',
    );
    await loaded();
    expect(lines[0]).toContain('reason: invalid-price');
    writeFileSync(
      file,
      JSON.stringify({ version: 1, prices: [], budgets: [{ providerId: 'nope', cents: 5 }] }),
      'utf8',
    );
    await loaded();
    expect(lines[1]).toContain('reason: invalid-budget');
  });

  it('a failed save changes nothing and returns a fixed reason', async () => {
    const blocked = join(base, 'blocker');
    writeFileSync(blocked, 'a file where a folder should be', 'utf8');
    const store = await loaded(join(blocked, USAGE_SETTINGS_FILE_NAME));
    const result = await store.savePrice({ model: 'gpt-4o', input: 1, output: 2 });
    expect(result).toEqual({ ok: false, reason: SETTINGS_REASONS.save });
    expect(store.priceEntries()).toEqual([]);
    expect(store.prices().size).toBe(0);
    expect(changes).toBe(0);
  });

  it('two saves at once both land, one after the other', async () => {
    const store = await loaded();
    const [a, b] = await Promise.all([
      store.savePrice({ model: 'gpt-4o', input: 1, output: 2 }),
      store.saveBudget({ providerId: PROVIDER, cents: 100 }),
    ]);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    const again = await loaded();
    expect(again.priceEntries().map((entry) => entry.model)).toEqual(['gpt-4o']);
    expect(again.budgetOf(PROVIDER)).toBe(100);
  });

  it('refuses a wrong input with a fixed reason that repeats nothing typed', async () => {
    const store = await loaded();
    const secret = 'typed-secret-text-9931';
    const results = [
      await store.savePrice({ model: secret, input: 1, output: 2, extra: secret }),
      await store.savePrice({ model: '   ', input: 1, output: 2 }),
      await store.savePrice({ model: 'gpt-4o', input: 10001, output: 2 }),
      await store.savePrice({ model: 'gpt-4o', input: 1, output: 2, cacheRead: 'x' }),
      await store.saveBudget({ providerId: 'not-a-uuid', cents: 5 }),
      await store.saveBudget({ providerId: PROVIDER, cents: 0 }),
      await store.removeBudget({ providerId: secret }),
      await store.resetPrice({ model: '' }),
    ];
    for (const result of results) {
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).not.toContain(secret);
    }
    expect(changes).toBe(0);
  });

  it('keeps an empty cache price empty and a price of 0 as 0', async () => {
    const store = await loaded();
    await store.savePrice({ model: 'free', input: 0, output: 0 });
    expect(store.prices().get('free')).toEqual({ input: 0, output: 0 });
    expect(store.priceEntries()[0]).toMatchObject({ cacheRead: null, cacheWrite: null });
  });

  it('replaces a price with the same name and resets it to nothing', async () => {
    const store = await loaded();
    await store.savePrice({ model: 'gpt-4o', input: 1, output: 2 });
    await store.savePrice({ model: 'openai/GPT-4o-2024-08-06', input: 3, output: 4 });
    expect(store.priceEntries()).toHaveLength(1);
    expect(store.prices().get('gpt-4o')?.input).toBe(3);
    expect(await store.resetPrice({ model: 'gpt-4o' })).toEqual({ ok: true });
    expect(store.priceEntries()).toEqual([]);
    expect(await store.resetPrice({ model: 'gpt-4o' })).toEqual({ ok: true });
    expect(changes).toBe(3);
  });

  it('keeps a model named constructor as an ordinary key', async () => {
    const store = await loaded();
    await store.savePrice({ model: 'constructor', input: 1, output: 1 });
    expect(store.prices().get('constructor')?.input).toBe(1);
    expect(store.prices().get('toString')).toBeUndefined();
  });

  it('applies the price limits of G1 and the budget limits of G3 at the store', async () => {
    const store = await loaded();
    expect(await store.savePrice({ model: 'a', input: 10000, output: 0 })).toEqual({ ok: true });
    expect(await store.savePrice({ model: 'a', input: 10000.0001, output: 0 })).toMatchObject({
      ok: false,
    });
    expect(await store.saveBudget({ providerId: PROVIDER, cents: 100_000_000 })).toEqual({
      ok: true,
    });
    expect(await store.saveBudget({ providerId: PROVIDER, cents: 100_000_001 })).toMatchObject({
      ok: false,
    });
    expect(await store.saveBudget({ providerId: PROVIDER, cents: 1 })).toEqual({ ok: true });
  });

  it('drops a removed provider budget and leaves the others', async () => {
    const store = await loaded();
    await store.saveBudget({ providerId: PROVIDER, cents: 5000 });
    await store.saveBudget({ providerId: OTHER, cents: 700 });
    expect(await store.removeBudget({ providerId: PROVIDER })).toEqual({ ok: true });
    expect(store.budgetOf(PROVIDER)).toBeNull();
    expect(store.budgetOf(OTHER)).toBe(700);
    const again = await loaded();
    expect(again.budgets()).toEqual([{ providerId: OTHER, cents: 700 }]);
    expect(await store.removeBudget({ providerId: PROVIDER })).toEqual({ ok: true });
  });

  it('a stored file is read whole: an empty list does not clear the budgets', async () => {
    const store = await loaded();
    await store.saveBudget({ providerId: PROVIDER, cents: 5000 });
    expect((await loaded()).budgets()).toHaveLength(1);
  });

  it('writes its file in the given folder and keeps no other file', async () => {
    mkdirSync(join(base, 'nested'));
    const store = await loaded(join(base, 'nested', USAGE_SETTINGS_FILE_NAME));
    await store.saveBudget({ providerId: PROVIDER, cents: 1 });
    expect(readdirSync(join(base, 'nested'))).toEqual([USAGE_SETTINGS_FILE_NAME]);
  });
});
