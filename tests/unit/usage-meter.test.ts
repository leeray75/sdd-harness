import { describe, expect, it, vi } from 'vitest';
import {
  ProviderError,
  type Provider,
  type ProviderErrorKind,
  type ProviderRequest,
  type StreamEvent,
} from '../../src/agent/provider/types';
import { createFailover } from '../../src/main/models/failover';
import { createKeptUsage, meterProvider, type MeterContext } from '../../src/main/usage/meter';
import type { RequestRecord, UsageRecord } from '../../src/shared/usage';

// The meter (p9-usage-tracking, T4, G4): one record per attempt that reports counts, on its own model, whatever the end.
// Fake adapters and a fake store, so nothing sleeps and nothing is written.

const PROJECT = '0b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4';
const SESSION = '33333333-3333-4333-8333-333333333333';
const BUILD = '44444444-4444-4444-8444-444444444444';
const REQUEST: ProviderRequest = { model: 'loop-model', messages: [], tools: [] };

interface Attempt {
  events?: StreamEvent[];
  fail?: ProviderErrorKind;
}

const usage = (inputTokens: number, outputTokens: number, extra = {}): StreamEvent => ({
  type: 'usage',
  inputTokens,
  outputTokens,
  ...extra,
});
const text = (words: string): StreamEvent => ({ type: 'text', text: words });
const done: StreamEvent = { type: 'done', stopReason: 'end' };

function fake(attempts: Attempt[]): Provider {
  let index = 0;
  return {
    listModels: () => Promise.resolve([]),
    stream() {
      const attempt = attempts[index++];
      return (async function* () {
        if (attempt === undefined) throw new Error('no attempt left');
        for (const event of attempt.events ?? []) yield event;
        if (attempt.fail !== undefined) throw new ProviderError(attempt.fail);
      })();
    },
  };
}

function makeContext(over: Partial<MeterContext> = {}): MeterContext {
  return {
    project: PROJECT,
    job: 'writer',
    feature: () => 'p9-demo',
    session: () => null,
    build: () => BUILD,
    ...over,
  };
}

function fakeStore() {
  const records: UsageRecord[] = [];
  return { records, store: { record: (r: UsageRecord) => void records.push(r) } };
}

async function run(
  provider: Provider,
  signal?: AbortSignal,
): Promise<{ events: StreamEvent[]; error: ProviderError | null }> {
  const events: StreamEvent[] = [];
  try {
    for await (const event of provider.stream(REQUEST, signal)) events.push(event);
    return { events, error: null };
  } catch (error) {
    return { events, error: error as ProviderError };
  }
}

describe('a plain request', () => {
  it('makes one record with the ids, the job, the provider, the model, the counts and the cost', async () => {
    const { records, store } = fakeStore();
    const provider = meterProvider(
      fake([{ events: [text('hi'), usage(100, 20, { cacheReadTokens: 30 }), done] }]),
      { providerId: 'prov-1', providerKind: 'hosted', model: 'gpt-4o' },
      makeContext({ session: () => SESSION }),
      { store, now: () => 5_000 },
    );
    const result = await run(provider);
    expect(result.events.map((e) => e.type)).toEqual(['text', 'usage', 'done']);
    expect(records).toEqual([
      {
        kind: 'request',
        at: 5_000,
        project: PROJECT,
        feature: 'p9-demo',
        session: SESSION,
        build: BUILD,
        job: 'writer',
        providerId: 'prov-1',
        providerKind: 'hosted',
        model: 'gpt-4o',
        inputTokens: 100,
        outputTokens: 20,
        cacheReadTokens: 30,
        cacheWriteTokens: 0,
        cost: Math.round((100 * 2.5 + 20 * 10 + 30 * 1.25) * 1000),
      },
    ]);
  });

  it('makes no record when no counts were reported', async () => {
    const { records, store } = fakeStore();
    const provider = meterProvider(
      fake([{ events: [text('hi'), done] }]),
      { providerId: null, providerKind: 'dev', model: 'gpt-4o' },
      makeContext(),
      { store },
    );
    await run(provider);
    expect(records).toEqual([]);
  });

  it('reads the feature when the record is made, so a link part way gives the later records the feature', async () => {
    const { records, store } = fakeStore();
    let feature: string | null = null;
    const provider = meterProvider(
      fake([{ events: [usage(1, 1), done] }, { events: [usage(1, 1), done] }]),
      { providerId: null, providerKind: 'dev', model: 'm' },
      makeContext({
        feature: () => feature,
        session: () => SESSION,
        build: () => null,
        job: 'planner',
      }),
      { store },
    );
    await run(provider);
    feature = 'p9-demo';
    await run(provider);
    expect(records.map((r) => (r as RequestRecord).feature)).toEqual([null, 'p9-demo']);
  });

  it('prices a server that is not private and never a private one, and a name that is not in the table not at all', async () => {
    const { records, store } = fakeStore();
    const make = (providerKind: 'server' | 'private-server', model: string) =>
      meterProvider(
        fake([{ events: [usage(1_000_000, 0), done] }]),
        { providerId: 'p', providerKind, model },
        makeContext(),
        { store },
      );
    await run(make('server', 'gpt-4o'));
    await run(make('private-server', 'gpt-4o'));
    await run(make('server', 'local-llama'));
    expect(records.map((r) => (r as RequestRecord).cost)).toEqual([2_500_000_000, null, null]);
  });

  it('keeps a failing store from touching the request', async () => {
    const provider = meterProvider(
      fake([{ events: [usage(1, 1), done] }]),
      { providerId: null, providerKind: 'dev', model: 'm' },
      makeContext(),
      {
        store: {
          record: () => {
            throw new Error('disk');
          },
        },
      },
    );
    const result = await run(provider);
    expect(result.error).toBeNull();
    expect(result.events.map((e) => e.type)).toEqual(['usage', 'done']);
  });

  it('cleans and bounds the model name', async () => {
    const { records, store } = fakeStore();
    const provider = meterProvider(
      fake([{ events: [usage(1, 1), done] }]),
      { providerId: null, providerKind: 'dev', model: `bad\nname ${'x'.repeat(200)}` },
      makeContext(),
      { store },
    );
    await run(provider);
    const model = (records[0] as RequestRecord).model;
    expect(model).not.toContain('\n');
    expect(Array.from(model).length).toBeLessThanOrEqual(80);
  });
});

/** A switch-over around two metered fakes. */
function chain(main: Attempt[], backup: Attempt[] | null, kept = createKeptUsage()) {
  const { records, store } = fakeStore();
  const meter = (provider: Provider, model: string, providerKind: 'hosted' | 'server') =>
    meterProvider(provider, { providerId: `id-${model}`, providerKind, model }, makeContext(), {
      store,
      onRecord: kept.onRecord,
    });
  const failover = createFailover({
    main: {
      provider: meter(fake(main), 'gpt-4o', 'hosted'),
      model: 'gpt-4o',
      providerId: 'id-gpt-4o',
    },
    backup:
      backup === null
        ? null
        : {
            provider: meter(fake(backup), 'claude-haiku-4-5', 'hosted'),
            model: 'claude-haiku-4-5',
            providerId: 'id-claude',
          },
    wait: vi.fn(async () => undefined),
  });
  return { provider: kept.wrap(failover), records, kept };
}

describe('retry, switch, restart, failure and Stop (G4)', () => {
  it('counts a retry: the failed attempt and the working one each make a record', async () => {
    const c = chain(
      [
        { events: [text('half'), usage(10, 1)], fail: 'network' },
        { events: [text('whole'), usage(10, 5), done] },
      ],
      null,
    );
    const result = await run(c.provider);
    expect(result.error).toBeNull();
    expect(
      c.records.map((r) => [(r as RequestRecord).model, (r as RequestRecord).outputTokens]),
    ).toEqual([
      ['gpt-4o', 1],
      ['gpt-4o', 5],
    ]);
    // The restart dropped the first attempt's report, as the loop does, so the reply keeps the second one.
    expect(c.kept.summary().tokens).toBe(15);
  });

  it("counts a switch to the backup with each model's tokens apart", async () => {
    const c = chain(
      [
        { events: [usage(10, 1)], fail: 'server' },
        { events: [usage(20, 2)], fail: 'server' },
      ],
      [{ events: [text('b'), usage(30, 3), done] }],
    );
    const result = await run(c.provider);
    expect(result.error).toBeNull();
    expect(
      c.records.map((r) => {
        const q = r as RequestRecord;
        return [q.model, q.inputTokens, q.outputTokens];
      }),
    ).toEqual([
      ['gpt-4o', 10, 1],
      ['gpt-4o', 20, 2],
      ['claude-haiku-4-5', 30, 3],
    ]);
    // A token report alone is not the start of a reply: no restart reached the loop.
    expect(result.events.map((e) => e.type)).toEqual(['usage', 'usage', 'text', 'usage', 'done']);
    // The loop keeps the last report of the turn, so the reply is priced from the backup's record alone.
    expect(c.kept.summary().tokens).toBe(33);
  });

  it('sends no extra restart for a token report alone, and one for a reply that started', async () => {
    const c = chain(
      [
        { events: [text('half'), usage(10, 1)], fail: 'network' },
        { events: [text('x'), usage(1, 1), done] },
      ],
      null,
    );
    const result = await run(c.provider);
    expect(result.events.filter((e) => e.type === 'restart')).toHaveLength(1);
  });

  it('counts a failure that ends the request', async () => {
    const c = chain([{ events: [usage(7, 0)], fail: 'bad-request' }], null);
    const result = await run(c.provider);
    expect(result.error?.kind).toBe('bad-request');
    expect(c.records).toHaveLength(1);
    expect((c.records[0] as RequestRecord).inputTokens).toBe(7);
  });

  it('counts a Stop', async () => {
    const { records, store } = fakeStore();
    const controller = new AbortController();
    const provider = meterProvider(
      {
        listModels: () => Promise.resolve([]),
        async *stream() {
          yield usage(9, 0);
          controller.abort();
          throw new ProviderError('aborted');
        },
      },
      { providerId: null, providerKind: 'dev', model: 'm' },
      makeContext(),
      { store },
    );
    const result = await run(provider, controller.signal);
    expect(result.error?.kind).toBe('aborted');
    expect(records).toHaveLength(1);
  });

  it('counts the attempt whose reader stops reading', async () => {
    const { records, store } = fakeStore();
    const provider = meterProvider(
      fake([{ events: [usage(3, 3), text('more'), done] }]),
      { providerId: null, providerKind: 'dev', model: 'm' },
      makeContext(),
      { store },
    );
    for await (const event of provider.stream(REQUEST)) {
      if (event.type === 'usage') break;
    }
    expect(records).toHaveLength(1);
  });
});

describe('the usage a chat reply keeps', () => {
  it('keeps the last record of each turn and sums cost and the unpriced tokens', async () => {
    const kept = createKeptUsage();
    const { store } = fakeStore();
    const make = (model: string, providerKind: 'hosted' | 'server', counts: StreamEvent) =>
      meterProvider(
        fake([{ events: [counts, done] }]),
        { providerId: null, providerKind, model },
        makeContext(),
        { store, onRecord: kept.onRecord },
      );
    await run(kept.wrap(make('gpt-4o', 'hosted', usage(1_000_000, 0))));
    await run(kept.wrap(make('local-llama', 'server', usage(500, 500))));
    expect(kept.summary()).toEqual({
      cost: 2_500_000_000,
      unpricedTokens: 1000,
      tokens: 1_001_000,
    });
  });
});
