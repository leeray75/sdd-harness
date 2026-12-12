// Model routing (p8-routing-and-self-hosted-only, G1 to G4, AC1 and AC2). With a fake store, rules and key reader: each
// job resolves from its own assignment; the dev fallback applies to a null slot in an unpackaged run only; a removed or
// refused provider is refused with no fallback; `custom` is treated as defaults. Under Self-hosted only, a hosted vendor,
// a non-private server and the dev fallback are refused before any adapter is built (AC2).

import { describe, expect, it, vi } from 'vitest';
import { createProvider as realCreateProvider } from '../../src/agent/provider/factory';
import type { Provider } from '../../src/agent/provider/types';
import type { JobId } from '../../src/shared/agent-protocol';
import { CHAT_RUN_REASONS } from '../../src/shared/chat-run';
import type { Assignments, JobSlot, ModelProvider } from '../../src/shared/models-overview';
import type { ModelPolicy } from '../../src/shared/project-rules';
import { SELF_HOSTED_REFUSAL, UNREACHABLE_MODEL_REFUSAL } from '../../src/shared/self-hosted-only';
import type { DevModel } from '../../src/main/chat/model';
import { createModelRouter, type RoutingDeps } from '../../src/main/models/routing';
import type { RuleLogger } from '../../src/main/policy/rule-event';

const KEY = 'SENTINEL-KEY-routing-7731';
const DEV_PROVIDER = { name: 'dev' } as unknown as Provider;
const DEV_OK: DevModel = { ok: true, provider: DEV_PROVIDER, model: 'dev-model' };
const DEV_NONE: DevModel = { ok: false };

const hosted: ModelProvider = {
  id: 'hosted1',
  name: 'Vendor',
  kind: 'hosted',
  vendor: 'openai',
  format: 'openai',
  hasKey: true,
  lastCheck: null,
  probes: [],
} as ModelProvider;

const privateServer: ModelProvider = {
  id: 'priv1',
  name: 'Lab',
  kind: 'server',
  preset: 'other',
  format: 'openai',
  address: 'http://127.0.0.1:8013/v1',
  headers: {},
  private: true,
  hasKey: true,
  lastCheck: null,
  probes: [],
} as ModelProvider;

const plainServer: ModelProvider = {
  id: 'plain1',
  name: 'Office',
  kind: 'server',
  preset: 'other',
  format: 'openai',
  address: 'http://10.0.0.5:4100',
  headers: {},
  private: false,
  hasKey: false,
  lastCheck: null,
  probes: [],
} as ModelProvider;

const EMPTY: JobSlot = { model: null, backup: null };

function assignmentsOf(overrides: Partial<Record<JobId, JobSlot>>): Assignments {
  return {
    planner: EMPTY,
    writer: EMPTY,
    reviewer: EMPTY,
    reader: EMPTY,
    ...overrides,
  };
}

interface Harness {
  deps: RoutingDeps;
  logs: string[];
  createSpy: ReturnType<typeof vi.fn>;
  policy: { value: ModelPolicy | null };
}

function harness(options: {
  providers?: ModelProvider[];
  assignments?: Partial<Record<JobId, JobSlot>>;
  dev?: DevModel;
  policy?: ModelPolicy | null;
  storedKey?: (id: string) => string | null;
  fetch?: typeof globalThis.fetch;
}): Harness {
  const providers = options.providers ?? [hosted, privateServer, plainServer];
  const assignments = assignmentsOf(options.assignments ?? {});
  const logs: string[] = [];
  const log: RuleLogger = {
    info: (m: string) => logs.push(m),
    error: (m: string) => logs.push(m),
    warn: (m: string) => logs.push(m),
  };
  const policy = { value: options.policy === undefined ? 'defaults' : options.policy };
  const createSpy = vi.fn(realCreateProvider);
  const deps: RoutingDeps = {
    store: {
      get: (id) => providers.find((p) => p.id === id) ?? null,
      list: () => providers,
      assignments: () => assignments,
    },
    storedKey: options.storedKey ?? (() => KEY),
    dev: options.dev ?? DEV_OK,
    policyOf: () => policy.value,
    log,
    fetch: options.fetch,
    createProvider: createSpy as unknown as RoutingDeps['createProvider'],
  };
  return { deps, logs, createSpy, policy };
}

describe('routing: each job from its own assignment (G1, AC1)', () => {
  it('resolves the planner, the writer and the reviewer from their own assignments', async () => {
    const h = harness({
      assignments: {
        planner: { model: { provider: 'priv1', model: 'plan-m' }, backup: null },
        writer: { model: { provider: 'hosted1', model: 'write-m' }, backup: null },
        reviewer: { model: { provider: 'priv1', model: 'review-m' }, backup: null },
      },
    });
    const router = createModelRouter(h.deps);
    const planner = await router.resolve('p1', 'planner');
    const writer = await router.resolve('p1', 'writer');
    const reviewer = await router.resolve('p1', 'reviewer');
    expect(planner).toMatchObject({
      ok: true,
      model: 'plan-m',
      providerId: 'priv1',
      source: 'defaults',
    });
    expect(writer).toMatchObject({
      ok: true,
      model: 'write-m',
      providerId: 'hosted1',
      source: 'defaults',
    });
    expect(reviewer).toMatchObject({
      ok: true,
      model: 'review-m',
      providerId: 'priv1',
      source: 'defaults',
    });
  });

  it('uses the dev fallback for a null slot in an unpackaged run', async () => {
    const h = harness({});
    const result = await createModelRouter(h.deps).resolve('p1', 'writer');
    expect(result).toMatchObject({
      ok: true,
      provider: DEV_PROVIDER,
      model: 'dev-model',
      providerId: null,
      source: 'dev',
      backup: null,
    });
  });

  it('refuses a null slot with the no-model text when there is no dev model (packaged)', async () => {
    const h = harness({ dev: DEV_NONE });
    expect(await createModelRouter(h.deps).resolve('p1', 'planner')).toEqual({
      ok: false,
      reason: CHAT_RUN_REASONS.noModel,
    });
  });

  it('refuses a provider that is gone, with no fallback taken', async () => {
    const h = harness({
      assignments: { reviewer: { model: { provider: 'removed', model: 'x' }, backup: null } },
    });
    expect(await createModelRouter(h.deps).resolve('p1', 'reviewer')).toEqual({
      ok: false,
      reason: UNREACHABLE_MODEL_REFUSAL,
    });
  });

  it('refuses when the factory refuses the saved config, with no fallback taken', async () => {
    const broken = {
      ...privateServer,
      id: 'bad1',
      preset: 'no-such-preset',
    } as unknown as ModelProvider;
    const h = harness({
      providers: [broken],
      assignments: { writer: { model: { provider: 'bad1', model: 'x' }, backup: null } },
    });
    expect(await createModelRouter(h.deps).resolve('p1', 'writer')).toEqual({
      ok: false,
      reason: UNREACHABLE_MODEL_REFUSAL,
    });
  });

  it('refuses when the stored key cannot be read, and never echoes it', async () => {
    const h = harness({
      assignments: { writer: { model: { provider: 'hosted1', model: 'x' }, backup: null } },
      storedKey: () => {
        throw new Error(`cannot read ${KEY}`);
      },
    });
    const result = await createModelRouter(h.deps).resolve('p1', 'writer');
    expect(result).toEqual({ ok: false, reason: UNREACHABLE_MODEL_REFUSAL });
    expect(h.logs.join('\n')).not.toContain(KEY);
  });

  it('treats a project that holds custom as Use my defaults', async () => {
    const h = harness({
      policy: 'custom',
      assignments: { writer: { model: { provider: 'priv1', model: 'w' }, backup: null } },
    });
    const result = await createModelRouter(h.deps).resolve('p1', 'writer');
    expect(result).toMatchObject({ ok: true, source: 'defaults' });
    // Use my defaults builds the adapter with no guard: the fetch option is not set.
    expect(h.createSpy.mock.calls[0]?.[2]).not.toHaveProperty('fetch');
  });

  it('refuses an unknown project with the can not be reached text', async () => {
    const h = harness({ policy: null });
    expect(await createModelRouter(h.deps).resolve('nope', 'planner')).toEqual({
      ok: false,
      reason: UNREACHABLE_MODEL_REFUSAL,
    });
  });
});

describe('routing: Self-hosted only (G3, G4, AC2)', () => {
  const selfHosted = { policy: 'self-hosted-only' as ModelPolicy };

  it('refuses a hosted vendor, a non-private server and the dev fallback, and builds no adapter', async () => {
    const h = harness({
      ...selfHosted,
      assignments: {
        planner: { model: { provider: 'hosted1', model: 'h' }, backup: null },
        writer: { model: { provider: 'plain1', model: 'p' }, backup: null },
      },
    });
    const router = createModelRouter(h.deps);
    expect(await router.resolve('p1', 'planner')).toEqual({
      ok: false,
      reason: SELF_HOSTED_REFUSAL,
    });
    expect(await router.resolve('p1', 'writer')).toEqual({
      ok: false,
      reason: SELF_HOSTED_REFUSAL,
    });
    expect(await router.resolve('p1', 'reviewer')).toEqual({
      ok: false,
      reason: SELF_HOSTED_REFUSAL,
    });
    expect(h.createSpy).not.toHaveBeenCalled();
  });

  it('allows a private server, with the guard on its adapter', async () => {
    const h = harness({
      ...selfHosted,
      assignments: { writer: { model: { provider: 'priv1', model: 'w' }, backup: null } },
    });
    const result = await createModelRouter(h.deps).resolve('p1', 'writer');
    expect(result).toMatchObject({
      ok: true,
      model: 'w',
      providerId: 'priv1',
      source: 'self-hosted-only',
    });
    expect(h.createSpy).toHaveBeenCalledTimes(1);
    expect(typeof h.createSpy.mock.calls[0]?.[2]?.fetch).toBe('function');
  });

  it('the guard refuses a request off the private origin, records it, and never calls the fake fetch', async () => {
    const fake = vi.fn(async () => new Response('ok'));
    const h = harness({
      ...selfHosted,
      fetch: fake as unknown as typeof globalThis.fetch,
      assignments: { writer: { model: { provider: 'priv1', model: 'w' }, backup: null } },
    });
    await createModelRouter(h.deps).resolve('p1', 'writer');
    const guard = h.createSpy.mock.calls[0]?.[2]?.fetch as typeof globalThis.fetch;
    await guard('http://127.0.0.1:8013/v1/models');
    expect(fake).toHaveBeenCalledTimes(1);
    await expect(guard('https://api.openai.com/v1/models')).rejects.toThrow();
    expect(fake).toHaveBeenCalledTimes(1);
    const blocked = h.logs.filter((line) => line.startsWith('rule network:'));
    expect(blocked).toEqual([
      'rule network: job=writer tool=model_request target=outside-private-servers level=blocked',
    ]);
    expect(h.logs.join('\n')).not.toContain('api.openai.com');
  });

  it('refuses the dev fallback for a null slot', async () => {
    const h = harness({ ...selfHosted });
    expect(await createModelRouter(h.deps).resolve('p1', 'planner')).toEqual({
      ok: false,
      reason: SELF_HOSTED_REFUSAL,
    });
    expect(h.createSpy).not.toHaveBeenCalled();
  });

  it('reads the policy at each start, so a rules change applies to the next start', async () => {
    const h = harness({
      policy: 'defaults',
      assignments: { writer: { model: { provider: 'plain1', model: 'p' }, backup: null } },
    });
    const router = createModelRouter(h.deps);
    expect(await router.resolve('p1', 'writer')).toMatchObject({ ok: true, source: 'defaults' });
    h.policy.value = 'self-hosted-only';
    expect(await router.resolve('p1', 'writer')).toEqual({
      ok: false,
      reason: SELF_HOSTED_REFUSAL,
    });
  });
});

describe('routing: the backup (p8-backup-switch-over, G1, AC1)', () => {
  const secondPrivate: ModelProvider = {
    ...privateServer,
    id: 'priv2',
    name: 'Lab two',
    address: 'http://127.0.0.1:8014/v1',
  } as ModelProvider;
  const main = { provider: 'priv1', model: 'main-m' };

  it('returns a usable backup for each of the three jobs', async () => {
    const slot = { model: main, backup: { provider: 'hosted1', model: 'bak-m' } };
    const h = harness({ assignments: { planner: slot, writer: slot, reviewer: slot } });
    const router = createModelRouter(h.deps);
    for (const job of ['planner', 'writer', 'reviewer'] as const) {
      const result = await router.resolve('p1', job);
      expect(result).toMatchObject({
        ok: true,
        model: 'main-m',
        providerId: 'priv1',
        backup: { model: 'bak-m', providerId: 'hosted1' },
      });
    }
  });

  it('is null when it is not set', async () => {
    const h = harness({ assignments: { writer: { model: main, backup: null } } });
    expect(await createModelRouter(h.deps).resolve('p1', 'writer')).toMatchObject({
      ok: true,
      backup: null,
    });
  });

  it('is null when it names the same provider and model as the main one', async () => {
    const h = harness({ assignments: { writer: { model: main, backup: { ...main } } } });
    expect(await createModelRouter(h.deps).resolve('p1', 'writer')).toMatchObject({
      ok: true,
      backup: null,
    });
  });

  it('is usable when it is the same provider with another model', async () => {
    const h = harness({
      assignments: { writer: { model: main, backup: { provider: 'priv1', model: 'other-m' } } },
    });
    expect(await createModelRouter(h.deps).resolve('p1', 'writer')).toMatchObject({
      ok: true,
      backup: { model: 'other-m', providerId: 'priv1' },
    });
  });

  it('is null when its provider was removed, and the job still starts', async () => {
    const h = harness({
      assignments: { writer: { model: main, backup: { provider: 'gone', model: 'b' } } },
    });
    expect(await createModelRouter(h.deps).resolve('p1', 'writer')).toMatchObject({
      ok: true,
      model: 'main-m',
      backup: null,
    });
  });

  it('is null when its key cannot be read, and the main model is still built', async () => {
    const h = harness({
      assignments: { writer: { model: main, backup: { provider: 'hosted1', model: 'b' } } },
      storedKey: (id) => {
        if (id === 'hosted1') throw new Error(`cannot read ${KEY}`);
        return KEY;
      },
    });
    const result = await createModelRouter(h.deps).resolve('p1', 'writer');
    expect(result).toMatchObject({ ok: true, model: 'main-m', backup: null });
    expect(h.logs.join('\n')).not.toContain(KEY);
  });

  it('is null when the factory refuses its config', async () => {
    const broken = {
      ...privateServer,
      id: 'bad1',
      preset: 'no-such-preset',
    } as unknown as ModelProvider;
    const h = harness({
      providers: [privateServer, broken],
      assignments: { writer: { model: main, backup: { provider: 'bad1', model: 'b' } } },
    });
    expect(await createModelRouter(h.deps).resolve('p1', 'writer')).toMatchObject({
      ok: true,
      backup: null,
    });
  });

  it('under Self-hosted only, is null for a backup that is not on a private server, and its adapter is never built', async () => {
    const h = harness({
      policy: 'self-hosted-only',
      assignments: {
        writer: { model: main, backup: { provider: 'hosted1', model: 'b' } },
        reviewer: { model: main, backup: { provider: 'plain1', model: 'b' } },
      },
    });
    const router = createModelRouter(h.deps);
    expect(await router.resolve('p1', 'writer')).toMatchObject({ ok: true, backup: null });
    expect(await router.resolve('p1', 'reviewer')).toMatchObject({ ok: true, backup: null });
    // Only the two main adapters were built.
    expect(h.createSpy).toHaveBeenCalledTimes(2);
  });

  it('under Self-hosted only, a private backup is built with its own guard', async () => {
    const fake = vi.fn(async () => new Response('ok'));
    const h = harness({
      policy: 'self-hosted-only',
      providers: [privateServer, secondPrivate],
      fetch: fake as unknown as typeof globalThis.fetch,
      assignments: {
        writer: { model: main, backup: { provider: 'priv2', model: 'b' } },
      },
    });
    const result = await createModelRouter(h.deps).resolve('p1', 'writer');
    expect(result).toMatchObject({ ok: true, backup: { providerId: 'priv2' } });
    expect(h.createSpy).toHaveBeenCalledTimes(2);
    expect(typeof h.createSpy.mock.calls[1]?.[2]?.fetch).toBe('function');
    // A blocked request is counted on the adapter that sent it.
    if (!result.ok || result.backup == null || result.blocked === undefined) {
      throw new Error('expected a backup');
    }
    const guard = h.createSpy.mock.calls[1]?.[2]?.fetch as typeof globalThis.fetch;
    await expect(guard('https://api.example.com/v1/models')).rejects.toThrow();
    expect(result.backup.blocked()).toBe(1);
    expect(result.blocked()).toBe(0);
  });

  it('a refused main model is still refused, and the backup does not replace it', async () => {
    const h = harness({
      policy: 'self-hosted-only',
      assignments: {
        writer: {
          model: { provider: 'hosted1', model: 'm' },
          backup: { provider: 'priv1', model: 'b' },
        },
      },
    });
    expect(await createModelRouter(h.deps).resolve('p1', 'writer')).toEqual({
      ok: false,
      reason: SELF_HOSTED_REFUSAL,
    });
    expect(h.createSpy).not.toHaveBeenCalled();
  });

  it('the dev fallback has no backup, even when a backup is saved', async () => {
    const h = harness({
      assignments: { writer: { model: null, backup: { provider: 'hosted1', model: 'b' } } },
    });
    expect(await createModelRouter(h.deps).resolve('p1', 'writer')).toMatchObject({
      ok: true,
      source: 'dev',
      backup: null,
    });
  });
});
