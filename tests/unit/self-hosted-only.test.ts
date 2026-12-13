// The no-leak test of Self-hosted only (p8-routing-and-self-hosted-only, AC4, D67). A project set to Self-hosted only has a
// private server (a fake fetch answers on its origin), a hosted vendor and a non-private server, all saved. A planner run
// and a build (writer and reviewer) go through routing and the host guard. Every request the fake fetch saw went to the
// private server's origin. A job assigned to the hosted provider is refused before any request. A forced request to
// another host through the guarded adapter is refused and never reaches the fake fetch.
//
// The fake network replays the recorded OpenAI-format chat stream (tests/fixtures/probes/openai) for the planner, and
// answers 400 for the build, so the build ends at its first job without any real request. No real host is reached.

import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createProvider as realCreateProvider,
  type FactoryOptions,
} from '../../src/agent/provider/factory';
import { createChatRuns } from '../../src/main/chat/runs';
import { localEnvironment } from '../../src/main/env';
import { createModelRouter, type RoutedJob } from '../../src/main/models/routing';
import type { ModelStore } from '../../src/main/models/store';
import type { RuleLogger } from '../../src/main/policy/rule-event';
import { createSessionStore, type SessionStore } from '../../src/main/sessions/store';
import { createBuildCalls, type BuildCallsDeps } from '../../src/main/workflow/build-calls';
import { approvalOf, hashSpec, writeSpecState } from '../../src/main/workflow/spec-lock';
import type { HumanActionSender } from '../../src/main/human/channel';
import type { Assignments, JobSlot, ModelProvider } from '../../src/shared/models-overview';
import { SELF_HOSTED_REFUSAL, GUARD_REFUSAL } from '../../src/shared/self-hosted-only';

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6c';
const FEATURE = 'p8-leak-demo';
const PRIVATE_ORIGIN = 'http://127.0.0.1:8013';
const TRUSTED: HumanActionSender = { senderId: 1, frameUrl: 'app://main' };
const KEY = 'SENTINEL-KEY-no-leak-7741';
const SPEC =
  '---\nstatus: draft\nticket: T-1\n---\n\n# Spec\n\n## Goals\n\n- **G1:** x\n\n## Acceptance criteria\n\n- **AC1:** y\n';

const FIXTURES = fileURLToPath(new URL('../fixtures/probes/openai/', import.meta.url));
const CHAT_BODY = readFileSync(join(FIXTURES, 'chat.sse'), 'utf8');
const MODELS_BODY = readFileSync(join(FIXTURES, 'models.json'), 'utf8');

const privateServer = {
  id: 'priv1',
  name: 'Lab',
  kind: 'server',
  preset: 'other',
  format: 'openai',
  address: `${PRIVATE_ORIGIN}/v1`,
  headers: {},
  private: true,
  hasKey: true,
  lastCheck: null,
  probes: [],
} as ModelProvider;

const hostedVendor = {
  id: 'hosted1',
  name: 'Vendor',
  kind: 'hosted',
  vendor: 'openai',
  format: 'openai',
  hasKey: true,
  lastCheck: null,
  probes: [],
} as ModelProvider;

const officeServer = {
  id: 'plain1',
  name: 'Office',
  kind: 'server',
  preset: 'other',
  format: 'openai',
  address: 'http://10.0.0.5:4100/v1',
  headers: {},
  private: false,
  hasKey: false,
  lastCheck: null,
  probes: [],
} as ModelProvider;

const PROVIDERS: ModelProvider[] = [privateServer, hostedVendor, officeServer];
const EMPTY: JobSlot = { model: null, backup: null };

function assignmentsFor(providerId: string): Assignments {
  const slot = (model: string): JobSlot => ({
    model: { provider: providerId, model },
    backup: null,
  });
  return {
    planner: slot('plan-m'),
    writer: slot('write-m'),
    reviewer: slot('review-m'),
    reader: EMPTY,
  };
}

/** The fake network: the chat stream for the planner, a 400 for the build (so it ends at its first job). */
function fakeNetwork() {
  const seen: string[] = [];
  // `down` holds origins that answer 500, a server error (p8-backup-switch-over, AC6).
  const state = { failing: false, down: new Set<string>() };
  const fetchFake = vi.fn(async (input: unknown) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : (input as Request).url;
    seen.push(url);
    if ([...state.down].some((origin) => url.startsWith(`${origin}/`))) {
      return new Response('{"error":{"message":"down"}}', {
        status: 500,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (state.failing) {
      return new Response('{"error":{"message":"refused"}}', {
        status: 400,
        headers: { 'content-type': 'application/json' },
      });
    }
    const models = url.endsWith('/models');
    return new Response(models ? MODELS_BODY : CHAT_BODY, {
      status: 200,
      headers: { 'content-type': models ? 'application/json' : 'text/event-stream' },
    });
  });
  return { fetchFake: fetchFake as unknown as typeof globalThis.fetch, seen, state };
}

function storeOf(
  assignments: Assignments,
  providers: ModelProvider[] = PROVIDERS,
): Pick<ModelStore, 'get' | 'list' | 'assignments'> {
  return {
    get: (id) => providers.find((provider) => provider.id === id) ?? null,
    list: () => providers,
    assignments: () => assignments,
  };
}

const quietLog: RuleLogger = {
  info: () => undefined,
  error: () => undefined,
  warn: () => undefined,
};

let appData: string;
let root: string;

beforeEach(async () => {
  appData = await mkdtemp(join(tmpdir(), 'self-hosted-data-'));
  root = await mkdtemp(join(tmpdir(), 'self-hosted-root-'));
});

afterEach(async () => {
  await rm(appData, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

async function until(check: () => boolean, limitMs = 20_000): Promise<void> {
  const end = Date.now() + limitMs;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function lockFeature(): Promise<void> {
  const path = join(root, 'docs', 'specs', FEATURE, 'SPECS.md');
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, SPEC);
  const hash = await hashSpec(localEnvironment(), root, FEATURE);
  if (hash === null) throw new Error('the test spec could not be hashed');
  const written = await writeSpecState(localEnvironment(), root, {
    version: 1,
    feature: FEATURE,
    sha256: hash,
    approvedAt: '2026-12-11T10:00:00.000Z',
    editing: false,
  });
  expect(written.ok).toBe(true);
}

/** The routing of this test: the Self-hosted only policy, the fake network, and the factory calls it saw. */
function routerFor(
  assignments: Assignments,
  network: ReturnType<typeof fakeNetwork>,
  captured: FactoryOptions[] = [],
  providers: ModelProvider[] = PROVIDERS,
) {
  return createModelRouter({
    store: storeOf(assignments, providers),
    storedKey: () => KEY,
    dev: { ok: false },
    policyOf: () => 'self-hosted-only',
    log: quietLog,
    fetch: network.fetchFake,
    createProvider: (config, key, options) => {
      captured.push(options);
      return realCreateProvider(config, key, options);
    },
  });
}

function sessionStoreOf(): SessionStore {
  return createSessionStore({
    rootDir: appData,
    newId: () => randomUUID(),
    now: () => Date.now(),
    logger: { info: () => undefined, error: () => undefined },
  });
}

describe('Self-hosted only: no request leaves the private servers (AC4)', () => {
  it('a planner run and a build reach only the private origin', async () => {
    const network = fakeNetwork();
    const router = routerFor(assignmentsFor('priv1'), network);
    const store = sessionStoreOf();
    await store.load();

    // The planner run (G5): routed to the private server, through the guard.
    const runs = createChatRuns({
      resolve: (projectId, job: RoutedJob) => router.resolve(projectId, job),
      store,
      environmentOf: () => localEnvironment(),
      rootOf: () => root,
      logRule: quietLog,
      push: () => undefined,
      ids: () => randomUUID(),
      now: () => Date.now(),
    });
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'Plan it.' },
      true,
    );
    if (!sent.ok) throw new Error(sent.reason);
    expect(await runs.start(PROJECT, sent.session.id)).toEqual({ ok: true });
    await until(() => !runs.isRunning(PROJECT, sent.session.id));
    expect(network.seen.length).toBeGreaterThan(0);

    // The build (writer and reviewer), through the same routing. The fake network answers 400 from here on.
    await lockFeature();
    network.state.failing = true;
    const calls = createBuildCalls({
      isTrustedSender: () => true,
      stateOf: () => 'connected',
      environmentOf: () => localEnvironment(),
      rootOf: () => root,
      roundLimitOf: () => undefined,
      resolve: (projectId, job) => router.resolve(projectId, job as RoutedJob),
      approvalOf: (env, folder, feature) => approvalOf(env, folder, feature),
      interruptedOf: async () => false,
      ticketSourceOf: () => ({ read: async () => ({ ok: false, reason: 'none' }) }) as never,
      sessions: store,
      activity: {
        record: async () => ({ ok: true }),
        read: async () => ({ records: [] }),
        clear: async () => ({ ok: true }),
      } as unknown as BuildCallsDeps['activity'],
      log: quietLog,
      changed: () => undefined,
      now: () => new Date('2026-12-11T10:00:00.000Z'),
    });
    expect(await calls.start(TRUSTED, { project: PROJECT, feature: FEATURE })).toEqual({
      ok: true,
    });
    await until(() => calls.controllerOf(PROJECT, FEATURE)?.isLive() !== true);

    // Every request the fake network saw went to the private server's origin.
    expect(network.seen.length).toBeGreaterThan(1);
    for (const url of network.seen) {
      expect(url.startsWith(`${PRIVATE_ORIGIN}/`)).toBe(true);
    }
  }, 60_000);

  it('a job assigned to the hosted provider or to a non-private server is refused before any request', async () => {
    const network = fakeNetwork();
    const hosted = routerFor(
      {
        ...assignmentsFor('hosted1'),
        writer: { model: { provider: 'hosted1', model: 'h' }, backup: null },
      },
      network,
    );
    const office = routerFor({ ...assignmentsFor('plain1') }, network);
    expect(await hosted.resolve(PROJECT, 'writer')).toEqual({
      ok: false,
      reason: SELF_HOSTED_REFUSAL,
    });
    expect(await office.resolve(PROJECT, 'planner')).toEqual({
      ok: false,
      reason: SELF_HOSTED_REFUSAL,
    });
    expect(network.fetchFake).not.toHaveBeenCalled();
    expect(network.seen).toEqual([]);
  });

  it('a forced request to another host through the guarded adapter is refused and never reaches the fake fetch', async () => {
    const network = fakeNetwork();
    const captured: FactoryOptions[] = [];
    const router = routerFor(assignmentsFor('priv1'), network, captured);
    const result = await router.resolve(PROJECT, 'writer');
    expect(result.ok).toBe(true);
    const guard = captured[0]?.fetch;
    if (guard === undefined) throw new Error('the adapter was built without the guard');
    await expect(
      guard('https://api.openai.com/v1/chat/completions', { method: 'POST' }),
    ).rejects.toThrow(GUARD_REFUSAL);
    await expect(guard('http://10.0.0.5:4100/v1/models')).rejects.toThrow(GUARD_REFUSAL);
    expect(network.fetchFake).not.toHaveBeenCalled();
    expect(network.seen).toEqual([]);
  });
});

// The backup under Self-hosted only (p8-backup-switch-over, G1, AC6). The main private server is down (it answers 500),
// and a backup is saved. A hosted or non-private backup is never used and never built, so no request leaves the private
// servers; a second private server as the backup takes the reply.
describe('Self-hosted only: a failing private server and its backup (AC6)', () => {
  const secondPrivate = {
    ...privateServer,
    id: 'priv2',
    name: 'Lab two',
    address: 'http://127.0.0.1:8014/v1',
  } as ModelProvider;
  const SECOND_ORIGIN = 'http://127.0.0.1:8014';
  const ALL: ModelProvider[] = [privateServer, secondPrivate, hostedVendor, officeServer];

  function plannerWith(backupProvider: string): Assignments {
    return {
      planner: {
        model: { provider: 'priv1', model: 'plan-m' },
        backup: { provider: backupProvider, model: 'plan-backup' },
      },
      writer: EMPTY,
      reviewer: EMPTY,
      reader: EMPTY,
    };
  }

  async function runPlanner(
    assignments: Assignments,
    network: ReturnType<typeof fakeNetwork>,
    captured: FactoryOptions[],
  ) {
    const router = routerFor(assignments, network, captured, ALL);
    const store = sessionStoreOf();
    await store.load();
    const runs = createChatRuns({
      resolve: (projectId, job: RoutedJob) => router.resolve(projectId, job),
      store,
      environmentOf: () => localEnvironment(),
      rootOf: () => root,
      logRule: quietLog,
      push: () => undefined,
      ids: () => randomUUID(),
      now: () => Date.now(),
      wait: async () => undefined,
    });
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'Plan it.' },
      true,
    );
    if (!sent.ok) throw new Error(sent.reason);
    expect(await runs.start(PROJECT, sent.session.id)).toEqual({ ok: true });
    await until(() => !runs.isRunning(PROJECT, sent.session.id));
    const view = store.read(PROJECT, sent.session.id);
    if (!('summary' in view)) throw new Error(view.reason);
    return view.messages[1];
  }

  for (const [label, backup] of [
    ['a hosted vendor', 'hosted1'],
    ['a server not marked private', 'plain1'],
  ] as const) {
    it(`with ${label} as the backup, no request leaves the private servers and the backup is never built`, async () => {
      const network = fakeNetwork();
      network.state.down.add(PRIVATE_ORIGIN);
      const captured: FactoryOptions[] = [];
      const reply = await runPlanner(plannerWith(backup), network, captured);
      // The main model's two tries (one retry) end the reply with the server-error text, as with no backup.
      expect(reply).toMatchObject({ status: 'error' });
      expect(reply).not.toHaveProperty('switched');
      expect(network.seen.length).toBe(2);
      for (const url of network.seen) expect(url.startsWith(`${PRIVATE_ORIGIN}/`)).toBe(true);
      // Only the main adapter was built: the backup's adapter never was.
      expect(captured).toHaveLength(1);
    });
  }

  it('with a second private server as the backup, the job finishes on it, and every request stays on private servers', async () => {
    const network = fakeNetwork();
    network.state.down.add(PRIVATE_ORIGIN);
    const captured: FactoryOptions[] = [];
    const reply = await runPlanner(plannerWith('priv2'), network, captured);
    expect(reply).toMatchObject({
      switched: { main: 'plan-m', backup: 'plan-backup', cause: 'server' },
    });
    expect(reply).not.toHaveProperty('status');
    const origins = new Set(network.seen.map((url) => new URL(url).origin));
    expect([...origins].sort()).toEqual([PRIVATE_ORIGIN, SECOND_ORIGIN].sort());
    expect(
      network.seen.filter((url) => url.startsWith(`${SECOND_ORIGIN}/`)).length,
    ).toBeGreaterThan(0);
    expect(captured).toHaveLength(2);
    // Both adapters carry the guard, and the backup's guard refuses a request off the private servers.
    const guard = captured[1]?.fetch;
    if (guard === undefined) throw new Error('the backup was built without the guard');
    const before = network.seen.length;
    await expect(guard('https://api.openai.com/v1/chat/completions')).rejects.toThrow(
      GUARD_REFUSAL,
    );
    expect(network.seen.length).toBe(before);
  }, 60_000);
});
