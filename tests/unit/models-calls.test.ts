import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createModelsCalls,
  MODELS_UNTRUSTED_REASON,
  type ModelsCalls,
} from '../../src/main/models/calls';
import type { HumanActionSender } from '../../src/main/human/channel';
import { createModelStore, MODELS_FILE_NAME, type ModelStore } from '../../src/main/models/store';
import type { Logger } from '../../src/main/log';
import type { SecretStore } from '../../src/main/secrets/store';
import type { ModelsSnapshot } from '../../src/shared/models-overview';

// The models calls (p8-providers-overview, G3, T3). The read rejects for another sender, the payload holds no key and no
// secret name, and a push follows each successful write and no other change. The store runs on a temp folder with an
// in-memory secret store, wired to the calls the way the app wires it.

const KEY = 'sk-Example-KEY-9902';
const APP: HumanActionSender = { senderId: 1, frameUrl: 'app://main/index.html' };
const OTHER: HumanActionSender = { senderId: 2, frameUrl: 'https://example.invalid/' };

let base: string;
let values: Map<string, string>;
let logs: string[];
let pushes: ModelsSnapshot[];
let store: ModelStore;
let calls: ModelsCalls;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'models-calls-'));
  values = new Map();
  logs = [];
  pushes = [];
  const secrets: SecretStore = {
    save: (name, value) => {
      values.set(name, value);
    },
    read: (name) => values.get(name) ?? null,
    delete: (name) => values.delete(name),
    listNames: () => [...values.keys()].sort(),
  };
  const logger: Logger = { info: (m) => logs.push(m), error: (m) => logs.push(m) };
  store = createModelStore({
    filePath: join(base, MODELS_FILE_NAME),
    secrets,
    logger,
    onChange: () => calls.changed(),
  });
  calls = createModelsCalls({
    isTrustedSender: (sender) =>
      sender.senderId === APP.senderId && sender.frameUrl === APP.frameUrl,
    store,
    push: (snapshot) => {
      pushes.push(snapshot);
    },
  });
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('the overview call (G3, D46 pattern)', () => {
  it('rejects a sender that is not the app window, and reads nothing for it', async () => {
    await expect(calls.overview(OTHER)).rejects.toThrow(MODELS_UNTRUSTED_REASON);
  });

  it('answers the app window with the providers and the assignments', async () => {
    await store.load();
    await store.add({ kind: 'hosted', name: 'Anthropic', vendor: 'anthropic' }, KEY);
    const snapshot = await calls.overview(APP);
    expect(snapshot.providers.map((provider) => provider.name)).toEqual(['Anthropic']);
    expect(Object.keys(snapshot.assignments)).toEqual(['planner', 'writer', 'reviewer', 'reader']);
    expect(snapshot.providers[0]?.hasKey).toBe(true);
  });
});

describe('no key crosses to the window (AC2)', () => {
  it('keeps the key and the secret name out of the call payload and the push payload', async () => {
    await store.load();
    const added = await store.add(
      { kind: 'server', name: 'gpu-box', preset: 'vllm', address: '', headers: { 'X-Team': 'ml' } },
      KEY,
    );
    if (!added.ok) throw new Error('setup failed');
    const id = added.provider.id;
    // The key is saved under its name in the secret store; the payloads must hold neither.
    expect(values.get(`provider-${id}`)).toBe(KEY);
    const overview = JSON.stringify(await calls.overview(APP));
    expect(overview).not.toContain(KEY);
    expect(overview).not.toContain(`provider-${id}`);
    const pushed = JSON.stringify(pushes.at(-1) ?? null);
    expect(pushed).not.toContain(KEY);
    expect(pushed).not.toContain(`provider-${id}`);
    expect(logs.join('\n')).not.toContain(KEY);
  });
});

describe('a push follows each write (G3)', () => {
  it('pushes the new snapshot after each successful write', async () => {
    await store.load();
    const added = await store.add({ kind: 'hosted', name: 'OpenAI', vendor: 'openai' });
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.providers.map((provider) => provider.name)).toEqual(['OpenAI']);

    if (!added.ok) throw new Error('setup failed');
    await store.setAssignment('writer', 'model', { provider: added.provider.id, model: 'gpt-x' });
    expect(pushes).toHaveLength(2);
    expect(pushes[1]?.assignments.writer.model).toEqual({
      provider: added.provider.id,
      model: 'gpt-x',
    });

    await store.remove(added.provider.id);
    expect(pushes).toHaveLength(3);
    expect(pushes[2]?.providers).toEqual([]);
    expect(pushes[2]?.assignments.writer).toEqual({ model: null, backup: null });
  });

  it('pushes nothing for a refused write', async () => {
    await store.load();
    const refused = await store.add({ kind: 'hosted', name: '', vendor: 'openai' });
    expect(refused.ok).toBe(false);
    await store.setAssignment('planner', 'model', { provider: 'gone', model: 'm' });
    expect(pushes).toEqual([]);
  });

  it('keeps the write when the window cannot take the push', async () => {
    const failing = createModelsCalls({
      isTrustedSender: () => true,
      store,
      push: () => {
        throw new Error('window closed');
      },
    });
    await store.load();
    expect(() => failing.changed()).not.toThrow();
    const added = await store.add({ kind: 'hosted', name: 'OpenAI', vendor: 'openai' });
    expect(added.ok).toBe(true);
    expect(store.list()).toHaveLength(1);
  });
});
