import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Provider, ProviderRequest, StreamEvent } from '../../src/agent/provider/types';
import type { Logger } from '../../src/main/log';
import { createUsageSettingsStore, USAGE_SETTINGS_FILE_NAME } from '../../src/main/usage/settings';
import { meterProvider, meterRoute, type MeterContext } from '../../src/main/usage/meter';
import type { UserPrices } from '../../src/shared/model-prices';
import type { RequestRecord, UsageRecord } from '../../src/shared/usage';

// An edited price applies to the next recorded request, also in a route that is already running, survives a restart, and
// leaves every past record's cost as it was (p9-usage-page-and-budgets, AC2). Fake adapters and a fake store; the settings
// store runs on a temp folder.

const PROJECT = '0b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4';
const REQUEST: ProviderRequest = { model: 'gpt-4o', messages: [], tools: [] };
const MILLION_INPUT: StreamEvent = { type: 'usage', inputTokens: 1_000_000, outputTokens: 0 };
const DONE: StreamEvent = { type: 'done', stopReason: 'end' };

/** A provider whose every request reports one million input tokens and no output. */
function fake(): Provider {
  return {
    listModels: () => Promise.resolve([]),
    stream() {
      return (async function* () {
        for (const event of [MILLION_INPUT, DONE]) yield event;
      })();
    },
  };
}

function context(): MeterContext {
  return {
    project: PROJECT,
    job: 'planner',
    feature: () => null,
    session: () => null,
    build: () => null,
  };
}

async function drain(provider: Provider): Promise<void> {
  for await (const event of provider.stream(REQUEST)) void event;
}

/** The fake store: a meter writes request records only, so the list holds those. */
function recorded(): { records: RequestRecord[]; store: { record: (r: UsageRecord) => void } } {
  const records: RequestRecord[] = [];
  return { records, store: { record: (r) => void records.push(r as RequestRecord) } };
}

describe('an edited price in a running request (p9 G1, AC2)', () => {
  it('applies to the next record and leaves the past record unchanged', async () => {
    let prices: UserPrices = new Map();
    const { records, store } = recorded();
    const metered = meterProvider(
      fake(),
      { providerId: 'hosted-1', providerKind: 'hosted', model: 'gpt-4o' },
      context(),
      { store, prices: () => prices },
    );
    await drain(metered);
    expect(records[0]?.cost).toBe(2_500_000_000);

    // The user saves a new price while the run goes on: the getter is read at the next record, not at the start.
    prices = new Map([['gpt-4o', { input: 1, output: 1 }]]);
    await drain(metered);
    expect(records[1]?.cost).toBe(1_000_000_000);
    expect(records[0]?.cost).toBe(2_500_000_000);
  });

  it('reaches a route that is already metered, through its main and its backup', async () => {
    let prices: UserPrices = new Map();
    const { records, store } = recorded();
    const route = meterRoute(
      {
        provider: fake(),
        model: 'gpt-4o',
        providerId: 'hosted-1',
        providerKind: 'hosted',
        backup: {
          provider: fake(),
          model: 'gpt-4o-mini',
          providerId: 'hosted-2',
          providerKind: 'hosted',
        },
      },
      context(),
      { store, prices: () => prices },
    );
    prices = new Map([['gpt-4o', { input: 3, output: 3 }]]);
    await drain(route.main);
    await drain(route.backup as Provider);
    expect(records[0]?.cost).toBe(3_000_000_000);
    // The backup has no user price: the table's gpt-4o-mini input price (0.15) applies.
    expect(records[1]?.cost).toBe(150_000_000);
  });

  it('is read as the table only when no getter is given', async () => {
    const { records, store } = recorded();
    const metered = meterProvider(
      fake(),
      { providerId: 'hosted-1', providerKind: 'hosted', model: 'gpt-4o' },
      context(),
      { store },
    );
    await drain(metered);
    expect(records[0]?.cost).toBe(2_500_000_000);
  });
});

describe('the settings file survives a restart (p9 G2, AC2)', () => {
  let base: string | undefined;
  const logger: Logger = { info: () => undefined, error: () => undefined };

  afterEach(() => {
    if (base !== undefined) rmSync(base, { recursive: true, force: true });
    base = undefined;
  });

  it('a saved price is in the next start and prices the next record', async () => {
    base = mkdtempSync(join(tmpdir(), 'usage-price-restart-'));
    const path = join(base, USAGE_SETTINGS_FILE_NAME);
    const first = createUsageSettingsStore({ filePath: path, logger });
    await first.load();
    expect(await first.savePrice({ model: 'gpt-4o', input: 4, output: 4 })).toEqual({ ok: true });

    const second = createUsageSettingsStore({ filePath: path, logger });
    await second.load();
    const { records, store } = recorded();
    const metered = meterProvider(
      fake(),
      { providerId: 'hosted-1', providerKind: 'hosted', model: 'gpt-4o' },
      context(),
      { store, prices: () => second.prices() },
    );
    await drain(metered);
    expect(records[0]?.cost).toBe(4_000_000_000);
  });
});
