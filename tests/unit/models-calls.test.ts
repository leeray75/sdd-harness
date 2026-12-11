import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createModelsCalls,
  MODELS_UNTRUSTED_REASON,
  type ModelsCalls,
} from '../../src/main/models/calls';
import type { HumanActionSender } from '../../src/main/human/channel';
import {
  createModelStore,
  MODEL_REASONS,
  MODELS_FILE_NAME,
  type ModelStore,
} from '../../src/main/models/store';
import {
  FORM_REASONS,
  HOSTED_KEY_REASON,
  TEST_TEXTS,
  type TestAnswer,
} from '../../src/shared/add-server';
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
    // The planner, not the writer: a writer slot needs a model that passed Use tools (D66).
    await store.setAssignment('planner', 'model', { provider: added.provider.id, model: 'gpt-x' });
    expect(pushes).toHaveLength(2);
    expect(pushes[1]?.assignments.planner.model).toEqual({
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

describe('the snapshot carries header names only (D65, AC3)', () => {
  const HEADER_VALUE = 'hdr-value-DISTINCT-5581';
  const SERVER_KEY = 'sk-server-DISTINCT-6604';

  it('sends the header names and no header value, key or secret name, by the call and the push', async () => {
    await store.load();
    const added = await store.add(
      {
        kind: 'server',
        name: 'gpu-box',
        preset: 'vllm',
        address: '',
        headers: { 'X-Team': HEADER_VALUE },
      },
      SERVER_KEY,
    );
    if (!added.ok) throw new Error('setup failed');
    // The store keeps the value; the window must not get it.
    expect(store.get(added.provider.id)).toMatchObject({
      kind: 'server',
      headers: { 'X-Team': HEADER_VALUE },
    });
    calls.changed();

    const overview = await calls.overview(APP);
    const pushed = pushes.at(-1);
    for (const snapshot of [overview, pushed]) {
      const text = JSON.stringify(snapshot);
      expect(text).not.toContain(HEADER_VALUE);
      expect(text).not.toContain(SERVER_KEY);
      expect(text).not.toContain(`provider-${added.provider.id}`);
      expect(text).not.toContain('"headers"');
    }
    const [provider] = overview.providers;
    expect(provider).toMatchObject({ kind: 'server', headerNames: ['X-Team'] });
    expect(pushed?.providers[0]).toMatchObject({ headerNames: ['X-Team'] });
  });
});

describe('the add-server calls (p8-add-server, G2, G5, G7, AC2)', () => {
  const SERVER_ADDRESS = 'http://fake-gpu.test:8000';
  const HEADER_VALUE = 'hdr-VALUE-PRIVATE-7702';
  const SAVE_KEY = 'sk-save-PRIVATE-3319';
  const CHECK = {
    at: '2026-12-10T10:00:00.000Z',
    ok: true,
    models: [{ id: 'qwen-a', contextWindow: null }],
  };
  const SERVER = {
    kind: 'server',
    name: 'gpu-box',
    preset: 'vllm',
    address: SERVER_ADDRESS,
    format: 'openai',
    headers: { 'X-Team': HEADER_VALUE },
    private: true,
  };

  /** The models file as it is on disk, for the check that no key reached it. */
  const readFileOf = (dir: string): string => readFileSync(join(dir, MODELS_FILE_NAME), 'utf8');

  /** A fake fetch: records each URL, and answers with the given responder. No real network is reached. */
  function fakeFetch(respond: (url: string) => Response | Promise<Response>) {
    const urls: string[] = [];
    const fetchFake = (async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      urls.push(url);
      return respond(url);
    }) as unknown as typeof globalThis.fetch;
    return { fetch: fetchFake, urls };
  }

  const listing = () =>
    new Response(JSON.stringify({ object: 'list', data: [{ id: 'qwen-a', object: 'model' }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

  function callsWith(
    fetchFake: typeof globalThis.fetch | undefined,
    listModels?: unknown,
  ): ModelsCalls {
    return createModelsCalls({
      isTrustedSender: (sender) =>
        sender.senderId === APP.senderId && sender.frameUrl === APP.frameUrl,
      store,
      push: () => undefined,
      ...(fetchFake === undefined ? {} : { fetch: fetchFake }),
      ...(listModels === undefined ? {} : { listModels: listModels as never }),
    });
  }

  it('rejects a sender that is not the app window for each call, and runs nothing for it', async () => {
    await store.load();
    const fetchFake = fakeFetch(listing);
    const calls2 = callsWith(fetchFake.fetch);
    await expect(calls2.testConnection(OTHER, SERVER, SAVE_KEY)).rejects.toThrow(
      MODELS_UNTRUSTED_REASON,
    );
    await expect(calls2.addServer(OTHER, SERVER, SAVE_KEY, CHECK)).rejects.toThrow(
      MODELS_UNTRUSTED_REASON,
    );
    await expect(
      calls2.addHosted(OTHER, { kind: 'hosted', name: 'OpenAI', vendor: 'openai' }, SAVE_KEY),
    ).rejects.toThrow(MODELS_UNTRUSTED_REASON);
    await expect(calls2.remove(OTHER, 'any')).rejects.toThrow(MODELS_UNTRUSTED_REASON);
    expect(fetchFake.urls).toEqual([]);
    expect(store.list()).toEqual([]);
  });

  it('lists the models of a server through the fake fetch, with the key and header in memory only', async () => {
    await store.load();
    const fetchFake = fakeFetch(listing);
    const answer = await callsWith(fetchFake.fetch).testConnection(APP, SERVER, SAVE_KEY);
    expect(answer).toEqual({ ok: true, models: [{ id: 'qwen-a', contextWindow: null }] });
    expect(fetchFake.urls).toEqual([`${SERVER_ADDRESS}/v1/models`]);
    expect(store.list()).toEqual([]);
  });

  it('lists a hosted vendor at its official address (D65)', async () => {
    await store.load();
    const fetchFake = fakeFetch(listing);
    const answer = await callsWith(fetchFake.fetch).testConnection(
      APP,
      { kind: 'hosted', vendor: 'openai' },
      SAVE_KEY,
    );
    expect(answer.ok).toBe(true);
    expect(fetchFake.urls).toEqual(['https://api.openai.com/v1/models']);
  });

  it('refuses a hosted test with no key, before any call', async () => {
    await store.load();
    const fetchFake = fakeFetch(listing);
    const answer = await callsWith(fetchFake.fetch).testConnection(APP, {
      kind: 'hosted',
      vendor: 'anthropic',
    });
    expect(answer).toEqual({ ok: false, reason: HOSTED_KEY_REASON });
    expect(fetchFake.urls).toEqual([]);
  });

  it('answers a refused key, an unreachable address and a timeout with the fixed texts only', async () => {
    await store.load();
    const refused = await callsWith(
      fakeFetch(() => new Response('{"error":"bad key"}', { status: 401 })).fetch,
    ).testConnection(APP, SERVER, SAVE_KEY);
    expect(refused).toEqual({ ok: false, reason: TEST_TEXTS['refused-key'] });

    const unreachable = await callsWith(
      fakeFetch(() => {
        throw new TypeError(`connect failed to ${SERVER_ADDRESS} with ${SAVE_KEY} ${HEADER_VALUE}`);
      }).fetch,
    ).testConnection(APP, SERVER, SAVE_KEY);
    expect(unreachable).toEqual({ ok: false, reason: TEST_TEXTS.unreachable });

    const timedOut = await callsWith(fakeFetch(listing).fetch, async () => ({
      ok: false as const,
      latencyMs: 0,
      failure: 'timeout' as const,
    })).testConnection(APP, SERVER, SAVE_KEY);
    expect(timedOut).toEqual({ ok: false, reason: TEST_TEXTS.timeout });
  });

  it('keeps the key, the header value and the address out of every test result', async () => {
    await store.load();
    const results: TestAnswer[] = [
      await callsWith(
        fakeFetch(() => {
          throw new TypeError(`${SERVER_ADDRESS} ${SAVE_KEY} ${HEADER_VALUE}`);
        }).fetch,
      ).testConnection(APP, SERVER, SAVE_KEY),
      await callsWith(
        fakeFetch(() => new Response(`{"echo":"${SAVE_KEY} ${HEADER_VALUE}"}`, { status: 500 }))
          .fetch,
      ).testConnection(APP, SERVER, SAVE_KEY),
    ];
    for (const result of results) {
      const text = JSON.stringify(result);
      expect(text).not.toContain(SAVE_KEY);
      expect(text).not.toContain(HEADER_VALUE);
      expect(text).not.toContain(SERVER_ADDRESS);
    }
  });

  it('refuses a reserved header before anything is sent or saved', async () => {
    await store.load();
    const fetchFake = fakeFetch(listing);
    const reserved = { ...SERVER, headers: { Authorization: `Bearer ${HEADER_VALUE}` } };
    expect(await callsWith(fetchFake.fetch).testConnection(APP, reserved, SAVE_KEY)).toEqual({
      ok: false,
      reason: TEST_TEXTS.invalid,
    });
    expect(await callsWith(fetchFake.fetch).addServer(APP, reserved, SAVE_KEY, CHECK)).toEqual({
      ok: false,
      reason: FORM_REASONS.headerRule,
    });
    expect(fetchFake.urls).toEqual([]);
    expect(store.list()).toEqual([]);
  });

  it('saves a server with its key only in the secret store, and records the check', async () => {
    await store.load();
    const result = await callsWith(fakeFetch(listing).fetch).addServer(
      APP,
      SERVER,
      SAVE_KEY,
      CHECK,
    );
    const [saved] = store.list();
    // The answer carries the saved id, so step 2 can open step 3 for it (D66).
    expect(result).toEqual({ ok: true, id: saved?.id });
    expect(saved?.lastCheck).toEqual(CHECK);
    expect(values.get(`provider-${saved?.id}`)).toBe(SAVE_KEY);
    expect(JSON.stringify(result)).not.toContain(SAVE_KEY);
    expect(readFileOf(base)).not.toContain(SAVE_KEY);
  });

  it('saves a hosted provider with its key and records its check', async () => {
    await store.load();
    const result = await callsWith(fakeFetch(listing).fetch).addHosted(
      APP,
      { kind: 'hosted', name: 'Anthropic', vendor: 'anthropic' },
      SAVE_KEY,
      CHECK,
    );
    expect(result).toEqual({ ok: true });
    const [saved] = store.list();
    expect(saved).toMatchObject({
      kind: 'hosted',
      vendor: 'anthropic',
      hasKey: true,
      lastCheck: CHECK,
    });
    expect(values.get(`provider-${saved?.id}`)).toBe(SAVE_KEY);
    expect(JSON.stringify(result)).not.toContain(SAVE_KEY);
  });

  it('refuses a hosted save with no key', async () => {
    await store.load();
    const result = await callsWith(fakeFetch(listing).fetch).addHosted(
      APP,
      { kind: 'hosted', name: 'OpenAI', vendor: 'openai' },
      '',
    );
    expect(result).toEqual({ ok: false, reason: HOSTED_KEY_REASON });
    expect(store.list()).toEqual([]);
  });

  it('removes a provider and its key, and refuses an unknown id with the store reason', async () => {
    await store.load();
    const added = await callsWith(fakeFetch(listing).fetch).addHosted(
      APP,
      { kind: 'hosted', name: 'OpenAI', vendor: 'openai' },
      SAVE_KEY,
    );
    expect(added).toEqual({ ok: true });
    const [saved] = store.list();
    if (saved === undefined) throw new Error('setup failed');
    expect(values.has(`provider-${saved.id}`)).toBe(true);

    expect(await callsWith(undefined).remove(APP, saved.id)).toEqual({ ok: true });
    expect(store.list()).toEqual([]);
    expect(values.has(`provider-${saved.id}`)).toBe(false);
    expect(await callsWith(undefined).remove(APP, 'no-such-id')).toEqual({
      ok: false,
      reason: MODEL_REASONS.noProvider,
    });
  });
});
