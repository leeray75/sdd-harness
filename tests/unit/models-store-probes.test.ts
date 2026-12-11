import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Logger } from '../../src/main/log';
import {
  createModelStore,
  MODEL_REASONS,
  MODELS_FILE_NAME,
  type ModelStore,
} from '../../src/main/models/store';
import type { SecretStore } from '../../src/main/secrets/store';

// The model test summaries and the tool-use rule (p8-test-and-assign, D66, AC3 and AC4). The store runs on a temp
// folder and an in-memory secret store. Each check reads the saved file back, so the summaries and the clearing are
// tested on what the store writes, not only on what it returns.

const KEY = 'sk-Probe-Store-KEY-4412';
const ADDRESS = 'http://probe-store.lan:8000';
const AT = '2026-12-11T10:00:00.000Z';

function memorySecrets(): SecretStore {
  const values = new Map<string, string>();
  return {
    save: (name, value) => {
      values.set(name, value);
    },
    read: (name) => values.get(name) ?? null,
    delete: (name) => values.delete(name),
    listNames: () => [...values.keys()].sort(),
  };
}

/** A summary for a model, with every field valid. Tests override one field at a time. */
function summaryOf(model: string, overrides: Record<string, unknown> = {}) {
  return {
    model,
    at: AT,
    chat: 'passed',
    toolUse: 'passed',
    editRun: 'passed',
    contextWindow: 32768,
    tokensPerSecond: 41.5,
    ...overrides,
  };
}

let base: string;
let file: string;
let lines: string[];
let logger: Logger;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'models-probes-'));
  file = join(base, MODELS_FILE_NAME);
  lines = [];
  logger = { info: (message) => lines.push(message), error: (message) => lines.push(message) };
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function makeStore(): ModelStore {
  return createModelStore({ filePath: file, secrets: memorySecrets(), logger });
}

/** Adds a self-hosted server with the key, and returns its id. */
async function addServer(store: ModelStore, address = ADDRESS): Promise<string> {
  const added = await store.add(
    {
      kind: 'server',
      name: 'gpu-box',
      preset: 'other',
      address,
      format: 'openai',
      headers: {},
      private: false,
    },
    KEY,
  );
  if (!added.ok) throw new Error('setup failed');
  return added.provider.id;
}

/** The providers as the file holds them. */
function savedProviders(): Array<Record<string, unknown>> {
  return (JSON.parse(readFileSync(file, 'utf8')) as { providers: Array<Record<string, unknown>> })
    .providers;
}

describe('recording a model test summary (D66, AC3)', () => {
  it('records a summary, replaces the one for the same model in place, and keeps the others', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);

    await store.recordProbe(id, summaryOf('model-a'));
    await store.recordProbe(id, summaryOf('model-b', { toolUse: 'failed' }));
    const replaced = await store.recordProbe(id, summaryOf('model-a', { chat: 'unreliable' }));
    expect(replaced).toMatchObject({ ok: true });
    if (!replaced.ok) return;
    expect(replaced.provider.probes).toEqual([
      summaryOf('model-a', { chat: 'unreliable' }),
      summaryOf('model-b', { toolUse: 'failed' }),
    ]);
    // The file holds the same summaries, and a new store reads them back.
    expect(savedProviders()[0]?.['probes']).toEqual(replaced.provider.probes);
    const reread = makeStore();
    await reread.load();
    expect(reread.get(id)?.probes).toEqual(replaced.provider.probes);
  });

  it('leaves the provider other fields as they were', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    await store.recordCheck(id, {
      at: AT,
      ok: true,
      models: [{ id: 'model-a', contextWindow: 32768 }],
    });
    const before = store.get(id);
    await store.recordProbe(id, summaryOf('model-a'));
    const after = store.get(id);
    expect(after).toMatchObject({
      name: before?.name,
      lastCheck: before?.lastCheck,
      hasKey: true,
    });
    expect(after?.kind === 'server' && after.address).toBe(ADDRESS);
  });

  it('refuses an unknown provider and an invalid summary, each with its fixed text', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    expect(await store.recordProbe('no-such-provider', summaryOf('model-a'))).toEqual({
      ok: false,
      reason: MODEL_REASONS.noProvider,
    });
    const invalid: unknown[] = [
      summaryOf('model-a', { chat: 'great' }),
      summaryOf('model-a', { at: 'not a time' }),
      summaryOf('model-a', { tokensPerSecond: -1 }),
      summaryOf('model-a', { contextWindow: 0 }),
      summaryOf('model-a', { failures: ['missing-token'] }),
      summaryOf('model-a', { text: 'the server said hello' }),
      { ...summaryOf('model-a'), model: '' },
      'not a summary',
    ];
    for (const summary of invalid) {
      const result = await store.recordProbe(id, summary);
      expect(result).toEqual({ ok: false, reason: MODEL_REASONS.probe });
    }
    expect(store.get(id)?.probes).toEqual([]);
  });

  it('drops a provider summaries with the provider', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    await store.recordProbe(id, summaryOf('model-a'));
    expect(await store.remove(id)).toMatchObject({ ok: true });
    expect(store.list()).toEqual([]);
    expect(readFileSync(file, 'utf8')).not.toContain('model-a');
  });

  it('clears the summaries when the address, preset or format changes, and keeps them for a name or private change', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    await store.recordProbe(id, summaryOf('model-a'));

    expect(await store.update(id, { name: 'renamed' })).toMatchObject({
      ok: true,
      provider: { probes: [summaryOf('model-a')] },
    });
    expect(await store.update(id, { private: true })).toMatchObject({
      ok: true,
      provider: { probes: [summaryOf('model-a')] },
    });

    expect(await store.update(id, { address: 'http://other.lan:8000' })).toMatchObject({
      ok: true,
      provider: { probes: [] },
    });
    await store.recordProbe(id, summaryOf('model-a'));
    expect(await store.update(id, { format: 'anthropic' })).toMatchObject({
      ok: true,
      provider: { probes: [] },
    });
  });

  it('reads a row 2 models.json with no probes as no summaries, and sets no file aside', async () => {
    const id = '11111111-2222-4333-8444-555555555555';
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        providers: [
          {
            id,
            kind: 'server',
            name: 'gpu-box',
            preset: 'other',
            address: ADDRESS,
            format: 'openai',
            headers: {},
            private: false,
            hasKey: true,
            lastCheck: null,
          },
        ],
        assignments: {},
      }),
    );
    const store = makeStore();
    await store.load();
    expect(store.get(id)).toMatchObject({ probes: [] });
    expect(lines).toEqual([]);
    expect(readdirSync(base).some((name) => name.includes('.corrupt-'))).toBe(false);
    expect(existsSync(file)).toBe(true);
  });

  it('keeps the key out of the file, and the address and any header out of the summary', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    await store.recordProbe(id, summaryOf('model-a'));
    expect(readFileSync(file, 'utf8')).not.toContain(KEY);
    const summaries = JSON.stringify(savedProviders()[0]?.['probes']);
    expect(summaries).not.toContain(ADDRESS);
    expect(summaries).not.toContain(KEY);
  });
});

describe('the tool-use rule for writing and reviewing code (D66, AC4)', () => {
  it('refuses a writer or reviewer slot, model or backup, for an untested model', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    const ref = { provider: id, model: 'model-a' };
    for (const job of ['writer', 'reviewer'] as const) {
      for (const slot of ['model', 'backup'] as const) {
        expect(await store.setAssignment(job, slot, ref)).toEqual({
          ok: false,
          reason: MODEL_REASONS.untested,
        });
      }
    }
    expect(store.assignments().writer).toEqual({ model: null, backup: null });
  });

  it('refuses a model whose Use tools result is unreliable or failed', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    await store.recordProbe(id, summaryOf('model-a', { toolUse: 'unreliable' }));
    await store.recordProbe(id, summaryOf('model-b', { toolUse: 'failed' }));
    for (const model of ['model-a', 'model-b']) {
      for (const job of ['writer', 'reviewer'] as const) {
        expect(await store.setAssignment(job, 'model', { provider: id, model })).toEqual({
          ok: false,
          reason: MODEL_REASONS.noToolUse,
        });
      }
    }
  });

  it('allows a writer or reviewer slot for a model whose Use tools result passed, and always allows null', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    await store.recordProbe(id, summaryOf('model-a', { chat: 'failed', editRun: 'failed' }));
    const ref = { provider: id, model: 'model-a' };
    expect(await store.setAssignment('writer', 'model', ref)).toEqual({ ok: true });
    expect(await store.setAssignment('reviewer', 'backup', ref)).toEqual({ ok: true });
    expect(await store.setAssignment('writer', 'model', null)).toEqual({ ok: true });
    expect(store.assignments().writer.model).toBeNull();
  });

  it('does not limit the planner or the reader for an untested model', async () => {
    const store = makeStore();
    await store.load();
    const id = await addServer(store);
    const ref = { provider: id, model: 'model-a' };
    expect(await store.setAssignment('planner', 'model', ref)).toEqual({ ok: true });
    expect(await store.setAssignment('reader', 'backup', ref)).toEqual({ ok: true });
  });

  it('keeps the writer and reviewer slots saved before this build, untested or not', async () => {
    const id = '11111111-2222-4333-8444-555555555555';
    const slot = { provider: id, model: 'model-a' };
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        providers: [
          {
            id,
            kind: 'server',
            name: 'gpu-box',
            preset: 'other',
            address: ADDRESS,
            format: 'openai',
            headers: {},
            private: false,
            hasKey: false,
            lastCheck: null,
          },
        ],
        assignments: {
          writer: { model: slot, backup: null },
          reviewer: { model: null, backup: slot },
        },
      }),
    );
    const store = makeStore();
    await store.load();
    expect(store.assignments().writer.model).toEqual(slot);
    expect(store.assignments().reviewer.backup).toEqual(slot);
    expect(lines).toEqual([]);
  });
});
