import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Logger } from '../../src/main/log';
import {
  createModelStore,
  MODEL_REASONS,
  MODELS_FILE_NAME,
  providerSecretName,
  type ModelStore,
} from '../../src/main/models/store';
import type { SecretStore } from '../../src/main/secrets/store';

// The models store (p8-providers-overview, D64, AC1 and the store half of AC2). The store runs on a temp folder and an
// in-memory secret store, so no keychain is touched. Each check reads the saved file, the secret store and the log back.

const KEY = 'sk-Example-KEY-7731';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface MemorySecrets extends SecretStore {
  values: Map<string, string>;
  failSave: boolean;
}

function memorySecrets(): MemorySecrets {
  const values = new Map<string, string>();
  const store: MemorySecrets = {
    values,
    failSave: false,
    save(name, value) {
      if (store.failSave) throw new Error('secure storage is unavailable');
      values.set(name, value);
    },
    read: (name) => values.get(name) ?? null,
    delete: (name) => values.delete(name),
    listNames: () => [...values.keys()].sort(),
  };
  return store;
}

let base: string;
let file: string;
let secrets: MemorySecrets;
let lines: string[];
let logger: Logger;
let changes: number;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'models-store-'));
  file = join(base, MODELS_FILE_NAME);
  secrets = memorySecrets();
  lines = [];
  changes = 0;
  logger = { info: (message) => lines.push(message), error: (message) => lines.push(message) };
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function makeStore(path = file): ModelStore {
  return createModelStore({
    filePath: path,
    secrets,
    logger,
    onChange: () => {
      changes += 1;
    },
  });
}

function savedText(): string {
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

const HOSTED = { kind: 'hosted', name: 'Anthropic', vendor: 'anthropic' } as const;
const SERVER = {
  kind: 'server',
  name: 'gpu-box',
  preset: 'vllm',
  address: 'http://gpu-box.lan:8000/v1',
  format: 'openai',
  headers: { 'X-Team': 'ml' },
  private: true,
} as const;

describe('the file and the round trip (G1, AC1)', () => {
  it('saves the providers and all four assignments, and reads them back the same', async () => {
    const store = makeStore();
    await store.load();
    const hostedResult = await store.add(HOSTED, KEY);
    const serverResult = await store.add(SERVER);
    expect(hostedResult.ok && serverResult.ok).toBe(true);
    if (!hostedResult.ok || !serverResult.ok) return;
    const hostedId = hostedResult.provider.id;
    const serverId = serverResult.provider.id;
    expect(hostedId).toMatch(UUID);

    await store.recordCheck(hostedId, {
      at: '2026-12-01T10:00:00.000Z',
      ok: true,
      models: [{ id: 'claude-sonnet', contextWindow: 200000 }],
    });
    await store.recordCheck(serverId, {
      at: '2026-12-01T10:05:00.000Z',
      ok: false,
      models: [],
    });
    const ref = { provider: hostedId, model: 'claude-sonnet' };
    await store.setAssignment('planner', 'model', ref);
    await store.setAssignment('planner', 'backup', { provider: serverId, model: 'qwen3' });
    await store.setAssignment('writer', 'model', { provider: serverId, model: 'qwen3-coder' });
    await store.setAssignment('reader', 'model', null);

    const reloaded = makeStore();
    await reloaded.load();
    expect(reloaded.list()).toEqual(store.list());
    expect(reloaded.assignments()).toEqual(store.assignments());
    const server = reloaded.get(serverId);
    expect(server?.kind).toBe('server');
    expect(server?.kind === 'server' && server.headers).toEqual({ 'X-Team': 'ml' });
    expect(server?.kind === 'server' && server.private).toBe(true);
    expect(reloaded.get(hostedId)?.lastCheck?.models).toEqual([
      { id: 'claude-sonnet', contextWindow: 200000 },
    ]);
    expect(reloaded.assignments().planner).toEqual({
      model: ref,
      backup: { provider: serverId, model: 'qwen3' },
    });
    expect(reloaded.assignments().reviewer).toEqual({ model: null, backup: null });
  });

  it('fills the server address with the preset default when it is left empty', async () => {
    const store = makeStore();
    await store.load();
    const result = await store.add({ ...SERVER, address: '' });
    expect(result.ok).toBe(true);
    if (!result.ok || result.provider.kind !== 'server') return;
    expect(result.provider.address).toBe('http://localhost:8000');
    expect(result.provider.format).toBe('openai');
  });

  it('sets a hosted provider format from its vendor', async () => {
    const store = makeStore();
    await store.load();
    const result = await store.add({ kind: 'hosted', name: 'OpenAI', vendor: 'openai' });
    expect(result.ok && result.provider.format).toBe('openai');
  });

  it('reads a missing file as an empty store with no log line', async () => {
    const store = makeStore();
    await store.load();
    expect(store.list()).toEqual([]);
    expect(store.assignments().planner).toEqual({ model: null, backup: null });
    expect(lines).toEqual([]);
  });
});

describe('a bad file is set aside (G1, AC1)', () => {
  const uuid = '11111111-2222-4333-8444-555555555555';
  const cases: [string, string, string][] = [
    ['not JSON', '{not json', 'not-json'],
    ['another version', JSON.stringify({ version: 2, providers: [], assignments: {} }), 'version'],
    [
      'an invalid provider',
      JSON.stringify({
        version: 1,
        providers: [
          {
            id: uuid,
            kind: 'hosted',
            name: 'x',
            vendor: 'nope',
            format: 'nope',
            hasKey: false,
            lastCheck: null,
          },
        ],
        assignments: {},
      }),
      'invalid-provider',
    ],
    [
      'an invalid assignment',
      JSON.stringify({
        version: 1,
        providers: [],
        assignments: { planner: { model: { provider: uuid, model: '' }, backup: null } },
      }),
      'invalid-assignment',
    ],
  ];

  for (const [label, text, code] of cases) {
    it(`renames a file with ${label} aside with one reason-code line, and starts empty`, async () => {
      writeFileSync(file, text);
      const store = makeStore();
      await store.load();
      expect(store.list()).toEqual([]);
      expect(existsSync(file)).toBe(false);
      const aside = readdirSync(base).filter((name) =>
        name.startsWith(`${MODELS_FILE_NAME}.corrupt-`),
      );
      expect(aside).toHaveLength(1);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain(`reason: ${code}`);
      expect(lines[0]).not.toContain(text);
    });
  }

  it('sets aside a file that cannot be read, with the unreadable reason', async () => {
    mkdirSync(file);
    const store = makeStore();
    await store.load();
    expect(store.list()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('reason: unreadable');
  });
});

describe('refusals are fixed texts that never echo the input (G1, AC1)', () => {
  it('refuses a name that is too long, a bad address, and a reserved header, each with its fixed text', async () => {
    const store = makeStore();
    await store.load();
    const longName = 'n'.repeat(101);
    const badAddress = 'http://user:hunter2@gpu.lan:8000';
    const reserved = 'Authorization';

    const named = await store.add({ ...HOSTED, name: longName });
    expect(named).toEqual({ ok: false, reason: MODEL_REASONS.name });
    const address = await store.add({ ...SERVER, address: badAddress });
    expect(address).toEqual({ ok: false, reason: MODEL_REASONS.address });
    const header = await store.add({ ...SERVER, headers: { [reserved]: 'Bearer hunter2' } });
    expect(header).toEqual({ ok: false, reason: MODEL_REASONS.headers });

    for (const result of [named, address, header]) {
      expect(JSON.stringify(result)).not.toContain('hunter2');
      expect(JSON.stringify(result)).not.toContain(longName);
    }
    expect(JSON.stringify(header)).not.toContain(reserved);
    expect(changes).toBe(0);
  });

  it('refuses an unknown key, a provider id given in add, and a format the preset does not offer', async () => {
    const store = makeStore();
    await store.load();
    expect((await store.add({ ...HOSTED, id: 'x' })).ok).toBe(false);
    expect(await store.add({ ...SERVER, format: 'anthropic' })).toEqual({
      ok: false,
      reason: MODEL_REASONS.format,
    });
    expect(await store.add({ ...SERVER, preset: 'nope' })).toEqual({
      ok: false,
      reason: MODEL_REASONS.preset,
    });
  });

  it('refuses an update that changes the kind, and an unknown provider', async () => {
    const store = makeStore();
    await store.load();
    const added = await store.add(HOSTED);
    if (!added.ok) throw new Error('setup failed');
    expect(await store.update(added.provider.id, { kind: 'server' })).toEqual({
      ok: false,
      reason: MODEL_REASONS.kind,
    });
    expect(await store.update('no-such-id', { name: 'x' })).toEqual({
      ok: false,
      reason: MODEL_REASONS.noProvider,
    });
  });
});

describe('keys stay in the secret store (AC2, the store half)', () => {
  it('saves the key under provider-<id>, and keeps it and its name out of the file and the reads', async () => {
    const store = makeStore();
    await store.load();
    const result = await store.add(HOSTED, KEY);
    if (!result.ok) throw new Error('setup failed');
    const id = result.provider.id;
    expect(secrets.values.get(providerSecretName(id))).toBe(KEY);
    expect(result.provider.hasKey).toBe(true);

    const text = savedText();
    expect(text).not.toContain(KEY);
    expect(text).not.toContain(providerSecretName(id));
    expect(JSON.stringify(store.list())).not.toContain(KEY);
    expect(JSON.stringify(store.get(id))).not.toContain(providerSecretName(id));
    expect(lines).toEqual([]);
  });

  it('keeps the stored key on an update with an empty key, and drops it with clearKey', async () => {
    const store = makeStore();
    await store.load();
    const result = await store.add(HOSTED, KEY);
    if (!result.ok) throw new Error('setup failed');
    const id = result.provider.id;

    const kept = await store.update(id, { name: 'Anthropic prod' }, '');
    expect(kept.ok && kept.provider.hasKey).toBe(true);
    expect(secrets.values.get(providerSecretName(id))).toBe(KEY);

    const cleared = await store.update(id, { clearKey: true });
    expect(cleared.ok && cleared.provider.hasKey).toBe(false);
    expect(secrets.values.has(providerSecretName(id))).toBe(false);
  });

  it('refuses a new key together with clearKey, and changes nothing', async () => {
    const store = makeStore();
    await store.load();
    const result = await store.add(HOSTED, KEY);
    if (!result.ok) throw new Error('setup failed');
    const refused = await store.update(result.provider.id, { clearKey: true }, 'other-key-value');
    expect(refused).toEqual({ ok: false, reason: MODEL_REASONS.keyAndClear });
    expect(secrets.values.get(providerSecretName(result.provider.id))).toBe(KEY);
  });
});

describe('add, update, remove, checks and assignments (G1)', () => {
  it('drops the key and clears every slot that names a removed provider', async () => {
    const store = makeStore();
    await store.load();
    const hostedResult = await store.add(HOSTED, KEY);
    const serverResult = await store.add(SERVER);
    if (!hostedResult.ok || !serverResult.ok) throw new Error('setup failed');
    const hostedId = hostedResult.provider.id;
    const serverId = serverResult.provider.id;
    await store.setAssignment('planner', 'model', { provider: hostedId, model: 'm' });
    await store.setAssignment('planner', 'backup', { provider: serverId, model: 'b' });
    await store.setAssignment('writer', 'model', { provider: hostedId, model: 'w' });
    await store.setAssignment('writer', 'backup', { provider: hostedId, model: 'w2' });

    const removed = await store.remove(hostedId);
    expect(removed.ok).toBe(true);
    expect(secrets.values.has(providerSecretName(hostedId))).toBe(false);
    expect(store.get(hostedId)).toBeNull();
    expect(store.assignments().planner).toEqual({
      model: null,
      backup: { provider: serverId, model: 'b' },
    });
    expect(store.assignments().writer).toEqual({ model: null, backup: null });

    const reloaded = makeStore();
    await reloaded.load();
    expect(reloaded.assignments()).toEqual(store.assignments());
  });

  it('refuses setAssignment for a provider the store does not hold, and for a bad job or slot', async () => {
    const store = makeStore();
    await store.load();
    expect(await store.setAssignment('planner', 'model', { provider: 'gone', model: 'm' })).toEqual(
      {
        ok: false,
        reason: MODEL_REASONS.unknownProvider,
      },
    );
    expect(await store.setAssignment('judge', 'model', null)).toEqual({
      ok: false,
      reason: MODEL_REASONS.job,
    });
    expect(await store.setAssignment('planner', 'primary', null)).toEqual({
      ok: false,
      reason: MODEL_REASONS.slot,
    });
    expect(changes).toBe(0);
  });

  it('records a check with its models, and refuses a failed check that lists models', async () => {
    const store = makeStore();
    await store.load();
    const added = await store.add(HOSTED);
    if (!added.ok) throw new Error('setup failed');
    const id = added.provider.id;
    expect(await store.recordCheck(id, { at: 'not a time', ok: true, models: [] })).toEqual({
      ok: false,
      reason: MODEL_REASONS.check,
    });
    expect(
      await store.recordCheck(id, {
        at: '2026-12-01T10:00:00.000Z',
        ok: false,
        models: [{ id: 'm', contextWindow: null }],
      }),
    ).toEqual({ ok: false, reason: MODEL_REASONS.check });
    const good = await store.recordCheck(id, {
      at: '2026-12-01T10:00:00.000Z',
      ok: false,
      models: [],
    });
    expect(good.ok && good.provider.lastCheck?.ok).toBe(false);
  });
});

describe('a changed address, preset or format clears a stale check (D65, AC4)', () => {
  const CHECK = {
    at: '2026-12-01T10:00:00.000Z',
    ok: true,
    models: [{ id: 'm', contextWindow: null }],
  };

  it('clears lastCheck when the address, preset or format changes, and keeps it for a name or private change', async () => {
    const store = makeStore();
    await store.load();
    const added = await store.add({
      kind: 'server',
      name: 'gpu-box',
      preset: 'other',
      address: 'http://a.lan:8000',
      format: 'openai',
      headers: {},
      private: false,
    });
    if (!added.ok) throw new Error('setup failed');
    const id = added.provider.id;

    await store.recordCheck(id, CHECK);
    const renamed = await store.update(id, { name: 'renamed' });
    expect(renamed).toMatchObject({ ok: true, provider: { lastCheck: CHECK } });
    const flagged = await store.update(id, { private: true });
    expect(flagged).toMatchObject({ ok: true, provider: { lastCheck: CHECK } });

    const moved = await store.update(id, { address: 'http://b.lan:8000' });
    expect(moved).toMatchObject({ ok: true, provider: { lastCheck: null } });

    await store.recordCheck(id, CHECK);
    const reformatted = await store.update(id, { format: 'anthropic' });
    expect(reformatted).toMatchObject({ ok: true, provider: { lastCheck: null } });

    await store.recordCheck(id, CHECK);
    const represet = await store.update(id, { preset: 'vllm', format: 'openai' });
    expect(represet).toMatchObject({ ok: true, provider: { lastCheck: null } });
  });
});

describe('writes run one at a time, a failed save changes nothing, and onChange (G1, AC1)', () => {
  it('calls onChange after each successful write only', async () => {
    const store = makeStore();
    await store.load();
    const added = await store.add(HOSTED, KEY);
    if (!added.ok) throw new Error('setup failed');
    expect(changes).toBe(1);
    await store.add({ kind: 'hosted', name: '', vendor: 'openai' });
    expect(changes).toBe(1);
    await store.setAssignment('planner', 'model', null);
    expect(changes).toBe(2);
    await store.remove(added.provider.id);
    expect(changes).toBe(3);
  });

  it('leaves the store and the secret store unchanged when the save fails on add', async () => {
    const blocked = join(base, 'blocker');
    writeFileSync(blocked, 'a file, not a folder');
    const store = makeStore(join(blocked, MODELS_FILE_NAME));
    await store.load();
    const result = await store.add(HOSTED, KEY);
    expect(result).toEqual({ ok: false, reason: MODEL_REASONS.save });
    expect(store.list()).toEqual([]);
    expect(secrets.values.size).toBe(0);
    expect(changes).toBe(0);
  });

  it('puts the old key back when a save fails after the new key was written', async () => {
    const store = makeStore();
    await store.load();
    const added = await store.add(HOSTED, KEY);
    if (!added.ok) throw new Error('setup failed');
    const before = store.list();
    // Replace the file with a folder, so the atomic rename of the next save cannot land.
    rmSync(file);
    mkdirSync(file);
    const result = await store.update(
      added.provider.id,
      { name: 'Renamed' },
      'replacement-key-value',
    );
    expect(result).toEqual({ ok: false, reason: MODEL_REASONS.save });
    expect(secrets.values.get(providerSecretName(added.provider.id))).toBe(KEY);
    expect(store.list()).toEqual(before);
    expect(changes).toBe(1);
  });
});
