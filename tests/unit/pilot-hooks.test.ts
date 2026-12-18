import { describe, expect, it } from 'vitest';
import { createPilotHooks } from '../../src/main/pilot/hooks';
import type { PilotStore } from '../../src/main/pilot/store';
import type { PilotEvent, PilotRecord } from '../../src/shared/pilot-metrics';
import type { ActivityRecord } from '../../src/shared/build-activity';

// The pilot event hooks (p9-pilot-metrics, AC2, AC3, T4). The store is an in-memory fake; each hook is checked for the
// event it saves, and both gate checks are checked when they fail.

const PROJECT = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const FEATURE = 'p9-pilot-metrics';
const NOW = Date.parse('2026-12-18T12:00:00Z');
const HEAD = 'abcdef1234567890abcdef1234567890abcdef12';
const OTHER_HEAD = '1234567890abcdef1234567890abcdef12345678';

function fakeStore(): { store: PilotStore; events: PilotEvent[]; errors: string[] } {
  const events: PilotEvent[] = [];
  const errors: string[] = [];
  const store = {
    record: (): PilotRecord => ({ baselineHours: null, events: [...events] }),
    addEvent: async (event: PilotEvent) => {
      events.push(event);
      return true;
    },
    saveBaseline: async () => true,
    load: async () => undefined,
  } as unknown as PilotStore;
  return { store, events, errors };
}

function hooksOver(store: PilotStore, errors: string[] = []) {
  return createPilotHooks({
    store,
    now: () => NOW,
    log: { error: (message: string) => errors.push(message) },
  });
}

describe('pilot hooks', () => {
  it('saves the first start', async () => {
    const f = fakeStore();
    await hooksOver(f.store).start();
    expect(f.events).toEqual([{ kind: 'start', at: NOW }]);
  });

  it('marks spec ready only for a feature whose stage offers Approve spec', async () => {
    const f = fakeStore();
    await hooksOver(f.store).specFolders(PROJECT, [
      { feature: FEATURE, detection: { node: 'spec-drafted' } },
      { feature: 'p8-other', detection: { node: 'building' } },
    ]);
    expect(f.events).toEqual([{ kind: 'spec-ready', at: NOW, project: PROJECT, feature: FEATURE }]);
  });

  it('saves the spec approval at the lock time, with the head', async () => {
    const f = fakeStore();
    const approvedAt = NOW - 60_000;
    await hooksOver(f.store).specApproved(PROJECT, FEATURE, approvedAt, HEAD);
    expect(f.events).toEqual([
      { kind: 'spec-approved', at: approvedAt, project: PROJECT, feature: FEATURE, head: HEAD },
    ]);
  });

  it('records both gate checks as passed when the head equals the approval head', async () => {
    const f = fakeStore();
    const hooks = hooksOver(f.store);
    await hooks.specApproved(PROJECT, FEATURE, NOW - 1000, HEAD);
    hooks.gateChecks(PROJECT, FEATURE, { specOk: true, head: HEAD });
    await hooks.resultApproved(PROJECT, FEATURE);
    expect(f.events.at(-1)).toEqual({
      kind: 'result-approved',
      at: NOW,
      project: PROJECT,
      feature: FEATURE,
      specOk: true,
      headOk: true,
    });
  });

  it('fails the head check when the head moved since the approval', async () => {
    const f = fakeStore();
    const hooks = hooksOver(f.store);
    await hooks.specApproved(PROJECT, FEATURE, NOW - 1000, HEAD);
    hooks.gateChecks(PROJECT, FEATURE, { specOk: true, head: OTHER_HEAD });
    await hooks.resultApproved(PROJECT, FEATURE);
    expect(f.events.at(-1)).toMatchObject({ kind: 'result-approved', specOk: true, headOk: false });
  });

  it('fails the head check when no head was recorded at approval', async () => {
    const f = fakeStore();
    const hooks = hooksOver(f.store);
    await hooks.specApproved(PROJECT, FEATURE, NOW - 1000, null);
    hooks.gateChecks(PROJECT, FEATURE, { specOk: true, head: HEAD });
    await hooks.resultApproved(PROJECT, FEATURE);
    expect(f.events.at(-1)).toMatchObject({ kind: 'result-approved', headOk: false });
  });

  it('fails the spec check and the head check together, and saves both', async () => {
    const f = fakeStore();
    const hooks = hooksOver(f.store);
    await hooks.specApproved(PROJECT, FEATURE, NOW - 1000, HEAD);
    hooks.gateChecks(PROJECT, FEATURE, { specOk: false, head: null });
    await hooks.resultApproved(PROJECT, FEATURE);
    expect(f.events.at(-1)).toMatchObject({
      kind: 'result-approved',
      specOk: false,
      headOk: false,
    });
  });

  it('saves nothing for a result whose checks were never taken (a retry of a kept push)', async () => {
    const f = fakeStore();
    await hooksOver(f.store).resultApproved(PROJECT, FEATURE);
    expect(f.events).toEqual([]);
  });

  it('marks done', async () => {
    const f = fakeStore();
    await hooksOver(f.store).done(PROJECT, FEATURE);
    expect(f.events).toEqual([{ kind: 'done', at: NOW, project: PROJECT, feature: FEATURE }]);
  });

  it('saves each refused build tool call with its job, tool and the activity time, and no target', async () => {
    const f = fakeStore();
    const at = new Date(NOW - 500).toISOString();
    const refused: ActivityRecord = {
      kind: 'tool',
      at,
      job: 'writer',
      tool: 'run_command',
      target: 'npm secret-target',
      allowed: false,
      reason: 'denied by policy',
    };
    await hooksOver(f.store).activity(refused);
    expect(f.events).toEqual([
      { kind: 'refused', at: NOW - 500, job: 'writer', tool: 'run_command' },
    ]);
  });

  it('saves no allowed call and no rule record', async () => {
    const f = fakeStore();
    const hooks = hooksOver(f.store);
    await hooks.activity({
      kind: 'tool',
      at: new Date(NOW).toISOString(),
      job: 'writer',
      tool: 'read_file',
      target: 'a.ts',
      allowed: true,
    });
    await hooks.activity({
      kind: 'rule',
      rule: 'network',
      at: new Date(NOW).toISOString(),
      job: 'writer',
      target: 'example',
    });
    expect(f.events).toEqual([]);
  });

  it('logs a fixed line and does not throw when the store refuses a save', async () => {
    const errors: string[] = [];
    const store = {
      record: (): PilotRecord => ({ baselineHours: null, events: [] }),
      addEvent: async () => false,
    } as unknown as PilotStore;
    await hooksOver(store, errors).done(PROJECT, FEATURE);
    expect(errors).toEqual(['pilot metrics: the done event could not be saved']);
  });
});
