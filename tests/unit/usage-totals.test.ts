import { describe, expect, it } from 'vitest';
import {
  buildTotal,
  featureTotal,
  groupTotals,
  isEmptyTotal,
  latestBuildOf,
  parseUsageRecord,
  providerKindOf,
  sessionTotal,
  totalOf,
  type BuildRecord,
  type RequestRecord,
  type StepRecord,
  type UsageRecord,
} from '../../src/shared/usage';

const PROJECT = '11111111-1111-4111-8111-111111111111';
const OTHER_PROJECT = '22222222-2222-4222-8222-222222222222';
const SESSION = '33333333-3333-4333-8333-333333333333';
const BUILD_1 = '44444444-4444-4444-8444-444444444444';
const BUILD_2 = '55555555-5555-4555-8555-555555555555';

function request(over: Partial<RequestRecord> = {}): RequestRecord {
  return {
    kind: 'request',
    at: 1_000,
    project: PROJECT,
    feature: 'p9-demo',
    session: null,
    build: null,
    job: 'writer',
    providerId: 'prov-1',
    providerKind: 'hosted',
    model: 'gpt-4o',
    inputTokens: 100,
    outputTokens: 20,
    cacheReadTokens: 5,
    cacheWriteTokens: 5,
    cost: 1_000,
    ...over,
  };
}

function build(over: Partial<BuildRecord> = {}): BuildRecord {
  return {
    kind: 'build',
    at: 1_000,
    project: PROJECT,
    feature: 'p9-demo',
    build: BUILD_1,
    ...over,
  };
}

function step(over: Partial<StepRecord> = {}): StepRecord {
  return {
    kind: 'step',
    at: 1_000,
    project: PROJECT,
    feature: 'p9-demo',
    build: BUILD_1,
    job: 'writer',
    ms: 60_000,
    ...over,
  };
}

describe('parseUsageRecord (p9 G3)', () => {
  it('reads the three kinds back', () => {
    for (const record of [request({ session: SESSION, build: BUILD_1 }), build(), step()]) {
      expect(parseUsageRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
    }
  });

  it('reads a request with no feature, no session, no build, no provider and no cost', () => {
    const record = request({ feature: null, providerId: null, providerKind: 'dev', cost: null });
    expect(parseUsageRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it('refuses a line that is not a record', () => {
    expect(parseUsageRecord(null)).toBeNull();
    expect(parseUsageRecord([])).toBeNull();
    expect(parseUsageRecord({ kind: 'other', at: 1, project: PROJECT })).toBeNull();
    expect(parseUsageRecord({ ...request(), at: -1 })).toBeNull();
    expect(parseUsageRecord({ ...request(), project: 'nope' })).toBeNull();
    expect(parseUsageRecord({ ...request(), inputTokens: 1.5 })).toBeNull();
    expect(parseUsageRecord({ ...request(), cost: -1 })).toBeNull();
    expect(parseUsageRecord({ ...request(), model: 'bad\nname' })).toBeNull();
    expect(parseUsageRecord({ ...request(), providerKind: 'cloud' })).toBeNull();
    expect(parseUsageRecord({ ...request(), job: 'reader' })).toBeNull();
    expect(parseUsageRecord({ ...build(), build: 'x' })).toBeNull();
    expect(parseUsageRecord({ ...step(), ms: 'a' })).toBeNull();
  });

  it('drops a field it does not know', () => {
    const parsed = parseUsageRecord({ ...request(), prompt: 'secret' });
    expect(JSON.stringify(parsed)).not.toContain('secret');
  });
});

describe('providerKindOf', () => {
  it('names the kind of a saved provider', () => {
    expect(providerKindOf({ kind: 'hosted' })).toBe('hosted');
    expect(providerKindOf({ kind: 'server', private: false })).toBe('server');
    expect(providerKindOf({ kind: 'server', private: true })).toBe('private-server');
  });
});

describe('totals (p9 G5)', () => {
  it('adds priced and unpriced records and the working time', () => {
    const total = totalOf([
      request({ cost: 500 }),
      request({
        cost: null,
        inputTokens: 10,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      }),
      step({ ms: 1_500 }),
      step({ ms: 500, job: 'reviewer' }),
      build(),
    ]);
    expect(total).toEqual({ tokens: 130 + 10, cost: 500, unpricedTokens: 10, workMs: 2_000 });
  });

  it('groups by feature, build, session, job and model', () => {
    const records: UsageRecord[] = [
      request({ feature: 'a', build: BUILD_1, session: SESSION, job: 'writer', model: 'm1' }),
      request({ feature: 'b', build: BUILD_2, job: 'reviewer', model: 'm2', cost: null }),
      request({ feature: null, session: SESSION, job: 'planner', model: 'm1' }),
      step({ feature: 'a', build: BUILD_1, ms: 10 }),
    ];
    const keys = (by: Parameters<typeof groupTotals>[1]) =>
      groupTotals(records, by).map((g) => [g.key, g.total.tokens, g.total.workMs]);
    expect(keys('feature')).toEqual([
      ['a', 130, 10],
      ['b', 130, 0],
    ]);
    expect(keys('build')).toEqual([
      [BUILD_1, 130, 10],
      [BUILD_2, 130, 0],
    ]);
    expect(keys('session')).toEqual([[SESSION, 260, 0]]);
    expect(keys('job')).toEqual([
      ['planner', 130, 0],
      ['reviewer', 130, 0],
      ['writer', 130, 10],
    ]);
    expect(keys('model')).toEqual([
      ['m1', 260, 0],
      ['m2', 130, 0],
    ]);
    expect(groupTotals(records, 'model')[1]?.total).toMatchObject({ cost: 0, unpricedTokens: 130 });
  });

  it('totals a session', () => {
    const records = [request({ session: SESSION }), request({ session: null }), step()];
    expect(sessionTotal(records, SESSION).tokens).toBe(130);
  });

  it('takes a build total from the latest build record, change rounds included', () => {
    const records: UsageRecord[] = [
      build({ at: 100, build: BUILD_1 }),
      request({ build: BUILD_1, at: 110 }),
      step({ build: BUILD_1, ms: 1000 }),
      build({ at: 200, build: BUILD_2 }),
      request({ build: BUILD_2, at: 210 }),
      request({ build: BUILD_2, at: 300 }),
      step({ build: BUILD_2, ms: 4000, at: 310 }),
    ];
    expect(latestBuildOf(records, PROJECT, 'p9-demo')).toBe(BUILD_2);
    expect(buildTotal(records, PROJECT, 'p9-demo')).toEqual({
      tokens: 260,
      cost: 2_000,
      unpricedTokens: 0,
      workMs: 4000,
    });
  });

  it('has no build total for a feature with no build record', () => {
    expect(buildTotal([request()], PROJECT, 'p9-demo')).toBeNull();
    expect(buildTotal([build({ project: OTHER_PROJECT })], PROJECT, 'p9-demo')).toBeNull();
    expect(isEmptyTotal(null)).toBe(true);
    expect(isEmptyTotal(totalOf([build()]))).toBe(true);
  });

  it('totals a feature with both builds and the session from before the link, each record once', () => {
    const records: UsageRecord[] = [
      request({ feature: null, session: SESSION }), // before the link
      request({ feature: 'p9-demo', session: SESSION }), // after the link
      request({ build: BUILD_1 }),
      request({ build: BUILD_2 }),
      request({ feature: null, session: null }), // belongs to nothing
      request({ feature: 'other' }),
      request({ feature: null, session: SESSION, project: OTHER_PROJECT }),
    ];
    expect(featureTotal(records, PROJECT, 'p9-demo', SESSION).tokens).toBe(130 * 4);
    expect(featureTotal(records, PROJECT, 'p9-demo', null).tokens).toBe(130 * 3);
  });
});
