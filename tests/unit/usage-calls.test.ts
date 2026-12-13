import { describe, expect, it, vi } from 'vitest';
import { changedFeatures, createUsageCalls } from '../../src/main/usage/calls';
import type { HumanActionSender } from '../../src/main/human/channel';
import { EVENT_CHANNELS, IPC_CHANNELS } from '../../src/shared/bridge';
import type { BuildRecord, RequestRecord, StepRecord, UsageRecord } from '../../src/shared/usage';

// The usage call (p9-usage-tracking, T7, G7): the sender and the request are checked as the build calls do, a bad one reads
// as empty figures, and a feature with no records has none.

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const SESSION = '33333333-3333-4333-8333-333333333333';
const BUILD = '44444444-4444-4444-8444-444444444444';
const TRUSTED: HumanActionSender = { senderId: 1, frameUrl: 'app://main' };
const EMPTY = {
  build: null,
  feature: { tokens: 0, cost: 0, unpricedTokens: 0, workMs: 0 },
  runningSince: null,
};

const request = (over: Partial<RequestRecord> = {}): RequestRecord => ({
  kind: 'request',
  at: 1,
  project: PROJECT,
  feature: 'p9-demo',
  session: null,
  build: BUILD,
  job: 'writer',
  providerId: null,
  providerKind: 'hosted',
  model: 'gpt-4o',
  inputTokens: 100,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  cost: 250_000,
  ...over,
});
const build: BuildRecord = {
  kind: 'build',
  at: 1,
  project: PROJECT,
  feature: 'p9-demo',
  build: BUILD,
};
const step: StepRecord = {
  kind: 'step',
  at: 2,
  project: PROJECT,
  feature: 'p9-demo',
  build: BUILD,
  job: 'writer',
  ms: 4000,
};

function calls(records: UsageRecord[], over: Partial<Parameters<typeof createUsageCalls>[0]> = {}) {
  const log = { error: vi.fn() };
  const read = vi.fn(async () => ({ records, skipped: 0 }));
  return {
    log,
    read,
    calls: createUsageCalls({
      isTrustedSender: () => true,
      stateOf: () => 'connected',
      store: { read },
      sessionOf: () => SESSION,
      runningSince: () => null,
      log,
      ...over,
    }),
  };
}

const ASK = { project: PROJECT, feature: 'p9-demo' };

describe('the usage call (G7)', () => {
  it('names its channel and its push', () => {
    expect(IPC_CHANNELS.usage).toBe('harness:usage');
    expect(EVENT_CHANNELS.usageChanged).toBe('harness:usage-changed');
  });

  it('gives the build total, the feature total and the running step', async () => {
    const h = calls(
      [build, request(), step, request({ feature: null, session: SESSION, build: null })],
      {
        runningSince: () => 12345,
      },
    );
    expect(await h.calls.get(TRUSTED, ASK)).toEqual({
      build: { tokens: 100, cost: 250_000, unpricedTokens: 0, workMs: 4000 },
      feature: { tokens: 200, cost: 500_000, unpricedTokens: 0, workMs: 4000 },
      runningSince: 12345,
    });
  });

  it('refuses a sender that is not the app window, with empty figures and no read', async () => {
    const h = calls([request()], { isTrustedSender: () => false });
    expect(await h.calls.get({ senderId: 9, frameUrl: 'https://example.invalid/' }, ASK)).toEqual(
      EMPTY,
    );
    expect(h.read).not.toHaveBeenCalled();
  });

  it('refuses a request of the wrong shape', async () => {
    const h = calls([request()]);
    for (const raw of [
      null,
      'x',
      [],
      {},
      { project: PROJECT },
      { project: 'nope', feature: 'p9-demo' },
      { project: PROJECT, feature: '../x' },
      { ...ASK, extra: 1 },
    ]) {
      expect(await h.calls.get(TRUSTED, raw)).toEqual(EMPTY);
    }
    expect(h.read).not.toHaveBeenCalled();
  });

  it('gives empty figures for an unknown project', async () => {
    const h = calls([request()], { stateOf: () => null });
    expect(await h.calls.get(TRUSTED, ASK)).toEqual(EMPTY);
  });

  it('gives no build and an empty total for a feature with no records', async () => {
    const h = calls([request({ feature: 'other' })]);
    expect(await h.calls.get(TRUSTED, ASK)).toEqual(EMPTY);
  });

  it('gives no build figure, but the feature total, for a build from before this work', async () => {
    const h = calls([request({ build: null })]);
    const figures = await h.calls.get(TRUSTED, ASK);
    expect(figures.build).toBeNull();
    expect(figures.feature.tokens).toBe(100);
  });

  it('logs one fixed line and gives empty totals when the read fails', async () => {
    const h = calls([], {
      store: {
        read: async () => {
          throw new Error('disk with SECRET');
        },
      },
      runningSince: () => 7,
    });
    expect(await h.calls.get(TRUSTED, ASK)).toEqual({ ...EMPTY, runningSince: 7 });
    expect(h.log.error).toHaveBeenCalledWith('usage: the figures could not be read');
    expect(JSON.stringify(h.log.error.mock.calls)).not.toContain('SECRET');
  });
});

describe('the push (G7)', () => {
  it('names each changed feature once, and none for a chat before its link', () => {
    expect(
      changedFeatures([
        request(),
        request(),
        build,
        request({ feature: null, session: SESSION }),
        request({ feature: 'other' }),
      ]),
    ).toEqual([
      { project: PROJECT, feature: 'p9-demo' },
      { project: PROJECT, feature: 'other' },
    ]);
  });
});
