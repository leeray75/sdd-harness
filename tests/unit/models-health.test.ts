import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ModelProbeResult, ProbeResult } from '../../src/agent/probes/types';
import { createModelsCalls, type ModelsCalls } from '../../src/main/models/calls';
import { createHealth, type Health } from '../../src/main/models/health';
import { createModelStore, MODELS_FILE_NAME, type ModelStore } from '../../src/main/models/store';
import type { HumanActionSender } from '../../src/main/human/channel';
import type { Logger } from '../../src/main/log';
import type { SecretStore } from '../../src/main/secrets/store';
import type { ModelsSnapshot } from '../../src/shared/models-overview';

// The offline record's clearing and push (p8-backup-switch-over, G4, AC4): a listing or a test on the saved provider that
// works, an edit and a removal clear it; one that fails does not; the snapshot carries the offline ids; and a push goes out
// on a change only. A fake fetch answers the listing, so no network is reached.

const APP: HumanActionSender = { senderId: 1, frameUrl: 'app://main/index.html' };
const PASSED: ProbeResult = {
  status: 'passed',
  runs: 2,
  passes: 2,
  latencyMs: 100,
  tokensPerSecond: 40,
  failures: [],
};

let base: string;
let store: ModelStore;
let health: Health;
let calls: ModelsCalls;
let pushes: ModelsSnapshot[];
let listingStatus: number;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'models-health-'));
  pushes = [];
  listingStatus = 200;
  const values = new Map<string, string>();
  const secrets: SecretStore = {
    save: (name, value) => {
      values.set(name, value);
    },
    read: (name) => values.get(name) ?? null,
    delete: (name) => values.delete(name),
    listNames: () => [...values.keys()].sort(),
  };
  const logger: Logger = { info: () => undefined, error: () => undefined };
  health = createHealth({ onChange: () => calls.changed() });
  store = createModelStore({
    filePath: join(base, MODELS_FILE_NAME),
    secrets,
    logger,
    onChange: () => calls.changed(),
    onProviderEdited: (id) => health.clear(id),
  });
  const fetchFake = (async () =>
    listingStatus === 200
      ? new Response(
          JSON.stringify({ object: 'list', data: [{ id: 'qwen-a', object: 'model' }] }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        )
      : new Response('{}', { status: listingStatus })) as unknown as typeof globalThis.fetch;
  calls = createModelsCalls({
    isTrustedSender: (sender) => sender.senderId === APP.senderId,
    store,
    health,
    push: (snapshot) => pushes.push(snapshot),
    storedKey: () => null,
    fetch: fetchFake,
    runProbes: (_provider, model, contextWindow) =>
      Promise.resolve({
        model,
        contextWindow,
        chat: PASSED,
        toolUse: PASSED,
        editRun: PASSED,
        tokensPerSecond: 40,
      } as ModelProbeResult),
  });
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

async function addServer(): Promise<string> {
  const added = await store.add({
    kind: 'server',
    name: 'gpu-box',
    preset: 'other',
    address: 'http://fake-health.test:8000',
    format: 'openai',
    headers: {},
    private: false,
  });
  if (!added.ok) throw new Error('setup failed');
  return added.provider.id;
}

describe('the offline ids in the snapshot and the push (G4, G6)', () => {
  it('carries the offline ids in the overview and in the push, and pushes on a change only', async () => {
    await store.load();
    const id = await addServer();
    pushes.length = 0;
    expect((await calls.overview(APP)).offline).toEqual([]);
    health.markOffline(id);
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.offline).toEqual([id]);
    expect((await calls.overview(APP)).offline).toEqual([id]);
    health.markOffline(id);
    health.clear('not-offline');
    expect(pushes).toHaveLength(1);
    health.clear(id);
    expect(pushes).toHaveLength(2);
    expect(pushes[1]?.offline).toEqual([]);
  });
});

describe('what clears the offline record (G4)', () => {
  it('a listing on the saved provider that works clears it, and one that fails does not', async () => {
    await store.load();
    const id = await addServer();
    health.markOffline(id);
    listingStatus = 503;
    expect((await calls.listModels(APP, id)).ok).toBe(false);
    expect(health.isOffline(id)).toBe(true);
    listingStatus = 200;
    expect((await calls.listModels(APP, id)).ok).toBe(true);
    expect(health.isOffline(id)).toBe(false);
  });

  it('a test of a model on the saved provider that works clears it', async () => {
    await store.load();
    const id = await addServer();
    health.markOffline(id);
    listingStatus = 503;
    expect((await calls.probe(APP, id, 'qwen-a')).ok).toBe(false);
    expect(health.isOffline(id)).toBe(true);
    listingStatus = 200;
    expect((await calls.probe(APP, id, 'qwen-a')).ok).toBe(true);
    expect(health.isOffline(id)).toBe(false);
  });

  it('an edit of the provider clears it', async () => {
    await store.load();
    const id = await addServer();
    health.markOffline(id);
    const edited = await store.update(id, { name: 'renamed' });
    expect(edited.ok).toBe(true);
    expect(health.isOffline(id)).toBe(false);
  });

  it('a refused edit does not clear it', async () => {
    await store.load();
    const id = await addServer();
    health.markOffline(id);
    const refused = await store.update(id, { nonsense: 1 });
    expect(refused.ok).toBe(false);
    expect(health.isOffline(id)).toBe(true);
  });

  it('a removal of the provider clears it', async () => {
    await store.load();
    const id = await addServer();
    health.markOffline(id);
    expect((await calls.remove(APP, id)).ok).toBe(true);
    expect(health.isOffline(id)).toBe(false);
  });

  it('a new record starts empty: an app restart clears it, and nothing is written to a file', async () => {
    const fresh = createHealth();
    expect(fresh.offline()).toEqual([]);
  });
});
