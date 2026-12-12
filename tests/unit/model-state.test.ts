// The model state call (p8-routing-and-self-hosted-only, G6, AC6). `connected` with and without a planner assignment and the
// dev model; the per-project rows and source for each policy (Custom reads as defaults); an unknown project; an untrusted
// sender is refused and nothing is read; the result holds no address, header or key.

import { describe, expect, it, vi } from 'vitest';
import type { JobId } from '../../src/shared/agent-protocol';
import type { Assignments, JobSlot, ModelProvider } from '../../src/shared/models-overview';
import type { ModelPolicy } from '../../src/shared/project-rules';
import { CHAT_RUN_REASONS } from '../../src/shared/chat-run';
import { SELF_HOSTED_REFUSAL, UNREACHABLE_MODEL_REFUSAL } from '../../src/shared/self-hosted-only';
import {
  createModelStateCall,
  MODEL_STATE_UNTRUSTED_REASON,
} from '../../src/main/models/state-call';
import type { HumanActionSender } from '../../src/main/human/channel';

const ADDRESS = 'http://127.0.0.1:8013/v1';
const HEADER_VALUE = 'SENTINEL-HEADER-model-state-7750';
const KEY = 'SENTINEL-KEY-model-state-7751';
const TRUSTED: HumanActionSender = { senderId: 1, frameUrl: 'app://main' };
const UNTRUSTED: HumanActionSender = { senderId: 2, frameUrl: 'https://evil.example.test/' };

const privateServer = {
  id: 'priv1',
  name: 'Lab',
  kind: 'server',
  preset: 'other',
  format: 'openai',
  address: ADDRESS,
  headers: { 'X-Lab': HEADER_VALUE },
  private: true,
  hasKey: true,
  lastCheck: null,
  probes: [],
} as unknown as ModelProvider;

const hostedVendor = {
  id: 'hosted1',
  name: 'Vendor',
  kind: 'hosted',
  vendor: 'openai',
  format: 'openai',
  hasKey: true,
  lastCheck: null,
  probes: [],
} as unknown as ModelProvider;

const EMPTY: JobSlot = { model: null, backup: null };
const PROVIDERS = [privateServer, hostedVendor];

function assignmentsOf(overrides: Partial<Record<JobId, JobSlot>>): Assignments {
  return { planner: EMPTY, writer: EMPTY, reviewer: EMPTY, reader: EMPTY, ...overrides };
}

function callWith(options: {
  assignments: Assignments;
  devModel?: string | null;
  policy?: ModelPolicy | null;
  providers?: ModelProvider[];
  offline?: string[];
}) {
  const list = vi.fn(() => options.providers ?? PROVIDERS);
  const assignments = vi.fn(() => options.assignments);
  const call = createModelStateCall({
    isTrustedSender: (sender) => sender.senderId === TRUSTED.senderId,
    store: { list, assignments },
    health: { offline: () => options.offline ?? [] },
    devModel: options.devModel === undefined ? null : options.devModel,
    policyOf: (projectId) => (projectId === 'unknown' ? null : (options.policy ?? 'defaults')),
  });
  return { call, list, assignments };
}

const PROJECT = { project: 'p1' };

describe('the model state call (G6, AC6)', () => {
  it('is connected with a planner assignment whose provider is saved, or with the dev model', () => {
    const saved = callWith({
      assignments: assignmentsOf({
        planner: { model: { provider: 'priv1', model: 'plan-m' }, backup: null },
      }),
    });
    expect(saved.call.read(TRUSTED, null).connected).toBe(true);

    const removed = callWith({
      assignments: assignmentsOf({
        planner: { model: { provider: 'gone', model: 'x' }, backup: null },
      }),
    });
    expect(removed.call.read(TRUSTED, null).connected).toBe(false);

    const none = callWith({ assignments: assignmentsOf({}) });
    expect(none.call.read(TRUSTED, null).connected).toBe(false);

    const dev = callWith({ assignments: assignmentsOf({}), devModel: 'dev-model' });
    expect(dev.call.read(TRUSTED, null).connected).toBe(true);
  });

  it('gives a row per job with the model name, and the source of the policy, for Use my defaults', () => {
    const made = callWith({
      assignments: assignmentsOf({
        planner: { model: { provider: 'priv1', model: 'plan-m' }, backup: null },
        writer: { model: { provider: 'hosted1', model: 'write-m' }, backup: null },
      }),
    });
    const state = made.call.read(TRUSTED, PROJECT);
    expect(state.project).toEqual({
      source: 'defaults',
      rows: [
        { job: 'planner', model: 'plan-m', refusal: null, offline: false },
        { job: 'writer', model: 'write-m', refusal: null, offline: false },
        { job: 'reviewer', model: null, refusal: CHAT_RUN_REASONS.noModel, offline: false },
      ],
    });
  });

  it('gives the self-hosted-only source, and the refusal text in the row of a hosted model', () => {
    const made = callWith({
      policy: 'self-hosted-only',
      assignments: assignmentsOf({
        planner: { model: { provider: 'priv1', model: 'plan-m' }, backup: null },
        writer: { model: { provider: 'hosted1', model: 'write-m' }, backup: null },
        reviewer: { model: { provider: 'priv1', model: 'review-m' }, backup: null },
      }),
    });
    const state = made.call.read(TRUSTED, PROJECT);
    expect(state.project?.source).toBe('self-hosted-only');
    expect(state.project?.rows).toEqual([
      { job: 'planner', model: 'plan-m', refusal: null, offline: false },
      { job: 'writer', model: null, refusal: SELF_HOSTED_REFUSAL, offline: false },
      { job: 'reviewer', model: 'review-m', refusal: null, offline: false },
    ]);
  });

  it('gives the dev source for a planner on the dev model, and no source change for custom', () => {
    const dev = callWith({ assignments: assignmentsOf({}), devModel: 'dev-model' });
    expect(dev.call.read(TRUSTED, PROJECT).project).toEqual({
      source: 'dev',
      rows: [
        { job: 'planner', model: 'dev-model', refusal: null, offline: false },
        { job: 'writer', model: 'dev-model', refusal: null, offline: false },
        { job: 'reviewer', model: 'dev-model', refusal: null, offline: false },
      ],
    });
    const custom = callWith({
      policy: 'custom',
      assignments: assignmentsOf({
        planner: { model: { provider: 'priv1', model: 'plan-m' }, backup: null },
      }),
    });
    expect(custom.call.read(TRUSTED, PROJECT).project?.source).toBe('defaults');
  });

  it('gives an unreachable refusal for a row whose provider is gone, and no project for an unknown one', () => {
    const made = callWith({
      assignments: assignmentsOf({
        planner: { model: { provider: 'gone', model: 'x' }, backup: null },
      }),
    });
    expect(made.call.read(TRUSTED, PROJECT).project?.rows[0]).toEqual({
      job: 'planner',
      model: null,
      refusal: UNREACHABLE_MODEL_REFUSAL,
      offline: false,
    });
    expect(made.call.read(TRUSTED, { project: 'unknown' }).project).toBeNull();
    expect(made.call.read(TRUSTED, null).project).toBeNull();
  });

  it('flags the rows whose main model is on an offline provider (p8-backup-switch-over, G6)', () => {
    const second = { ...privateServer, id: 'priv2', name: 'Lab two' } as unknown as ModelProvider;
    const made = callWith({
      providers: [privateServer, second, hostedVendor],
      offline: ['priv1'],
      assignments: assignmentsOf({
        planner: { model: { provider: 'priv1', model: 'plan-m' }, backup: null },
        writer: { model: { provider: 'priv2', model: 'write-m' }, backup: null },
        reviewer: { model: { provider: 'priv1', model: 'review-m' }, backup: null },
      }),
    });
    const rows = made.call.read(TRUSTED, PROJECT).project?.rows ?? [];
    expect(rows.map((row) => [row.job, row.offline])).toEqual([
      ['planner', true],
      ['writer', false],
      ['reviewer', true],
    ]);
  });

  it('does not flag a backup that is offline, a refused row, or the dev model', () => {
    const backupOffline = callWith({
      offline: ['hosted1'],
      assignments: assignmentsOf({
        planner: {
          model: { provider: 'priv1', model: 'plan-m' },
          backup: { provider: 'hosted1', model: 'b' },
        },
      }),
    });
    expect(backupOffline.call.read(TRUSTED, PROJECT).project?.rows[0]?.offline).toBe(false);
    const dev = callWith({
      assignments: assignmentsOf({}),
      devModel: 'dev-model',
      offline: ['priv1', 'hosted1'],
    });
    expect(
      dev.call.read(TRUSTED, PROJECT).project?.rows.every((row) => row.offline === false),
    ).toBe(true);
    const refused = callWith({
      assignments: assignmentsOf({}),
      offline: ['priv1'],
    });
    expect(
      refused.call.read(TRUSTED, PROJECT).project?.rows.every((row) => row.offline === false),
    ).toBe(true);
  });

  it('refuses an untrusted sender, and reads nothing', () => {
    const made = callWith({ assignments: assignmentsOf({}) });
    expect(() => made.call.read(UNTRUSTED, PROJECT)).toThrow(MODEL_STATE_UNTRUSTED_REASON);
    expect(made.list).not.toHaveBeenCalled();
    expect(made.assignments).not.toHaveBeenCalled();
  });

  it('holds no address, header value or key', () => {
    const made = callWith({
      policy: 'self-hosted-only',
      assignments: assignmentsOf({
        planner: { model: { provider: 'priv1', model: 'plan-m' }, backup: null },
        writer: { model: { provider: 'hosted1', model: 'write-m' }, backup: null },
      }),
    });
    const text = JSON.stringify(made.call.read(TRUSTED, PROJECT));
    expect(text).not.toContain(ADDRESS);
    expect(text).not.toContain('127.0.0.1');
    expect(text).not.toContain(HEADER_VALUE);
    expect(text).not.toContain('X-Lab');
    expect(text).not.toContain(KEY);
  });
});
