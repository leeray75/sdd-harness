import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ModelProbeResult, ProbeResult } from '../../src/agent/probes/types';
import {
  createModelsCalls,
  MODELS_UNTRUSTED_REASON,
  PROBE_RUNS,
  PROBE_TEXTS,
  type ModelsCalls,
} from '../../src/main/models/calls';
import type { HumanActionSender } from '../../src/main/human/channel';
import {
  createModelStore,
  MODEL_REASONS,
  MODELS_FILE_NAME,
  type ModelStore,
} from '../../src/main/models/store';
import type { Logger } from '../../src/main/log';
import type { SecretStore } from '../../src/main/secrets/store';
import { TEST_TEXTS } from '../../src/shared/add-server';

// The Test and assign calls (p8-test-and-assign, G5, AC5). Each call rejects an untrusted sender, runs nothing for it,
// and answers with fixed texts only. A fake fetch answers the listing and the probe runner is a fake that records its
// options, so no real network is reached. The key and the address are checked against every answer and every log line.

const KEY = 'sk-Test-Assign-KEY-5521';
const HEADER_VALUE = 'hdr-Test-Assign-VALUE-5522';
const ADDRESS = 'http://fake-test-assign.test:8000';
const APP: HumanActionSender = { senderId: 1, frameUrl: 'app://main/index.html' };
const OTHER: HumanActionSender = { senderId: 2, frameUrl: 'https://example.invalid/' };

const PASSED: ProbeResult = {
  status: 'passed',
  runs: 2,
  passes: 2,
  latencyMs: 100,
  tokensPerSecond: 40,
  failures: [],
};
const FAILED: ProbeResult = { ...PASSED, status: 'failed', passes: 0, failures: ['no-tool-call'] };

let base: string;
let values: Map<string, string>;
let logs: string[];
let store: ModelStore;
let calls: ModelsCalls;
let fetchUrls: string[];
let fetchHeaders: Headers[];
let probeCalls: Array<{ model: string; contextWindow: number | null; runs: number | undefined }>;
let listingStatus: number;
let probeFor: (model: string) => Partial<ModelProbeResult>;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'models-test-assign-'));
  values = new Map();
  logs = [];
  fetchUrls = [];
  fetchHeaders = [];
  probeCalls = [];
  listingStatus = 200;
  probeFor = () => ({ chat: PASSED, toolUse: PASSED, editRun: PASSED, tokensPerSecond: 40 });
  const secrets: SecretStore = {
    save: (name, value) => {
      values.set(name, value);
    },
    read: (name) => values.get(name) ?? null,
    delete: (name) => values.delete(name),
    listNames: () => [...values.keys()].sort(),
  };
  const logger: Logger = { info: (m) => logs.push(m), error: (m) => logs.push(m) };
  store = createModelStore({ filePath: join(base, MODELS_FILE_NAME), secrets, logger });
  calls = callsWith();
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

/** The calls, wired the way the app wires them: the stored key, a fake fetch and a fake probe runner. */
function callsWith(): ModelsCalls {
  const fetchFake = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    fetchUrls.push(url);
    fetchHeaders.push(new Headers(init?.headers));
    if (listingStatus !== 200) {
      return new Response(JSON.stringify({ error: { message: KEY } }), { status: listingStatus });
    }
    return new Response(
      JSON.stringify({
        object: 'list',
        data: [
          { id: 'qwen-a', object: 'model', max_model_len: 32768 },
          { id: 'qwen-b', object: 'model' },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as unknown as typeof globalThis.fetch;
  return createModelsCalls({
    isTrustedSender: (sender) =>
      sender.senderId === APP.senderId && sender.frameUrl === APP.frameUrl,
    store,
    push: () => undefined,
    storedKey: (id) => values.get(`provider-${id}`) ?? null,
    fetch: fetchFake,
    runProbes: (_provider, model, contextWindow, options) => {
      probeCalls.push({ model, contextWindow, runs: options?.runs });
      const result = probeFor(model);
      return Promise.resolve({
        model,
        contextWindow,
        chat: PASSED,
        toolUse: PASSED,
        editRun: PASSED,
        tokensPerSecond: 40,
        ...result,
      } as ModelProbeResult);
    },
  });
}

/** Adds a self-hosted server with its key and a header value, and returns its id. */
async function addServer(): Promise<string> {
  const added = await store.add(
    {
      kind: 'server',
      name: 'gpu-box',
      preset: 'other',
      address: ADDRESS,
      format: 'openai',
      headers: { 'X-Team': HEADER_VALUE },
      private: false,
    },
    KEY,
  );
  if (!added.ok) throw new Error('setup failed');
  return added.provider.id;
}

/** Every answer and every log line of a test, joined: a key, a header value or the address must not be among them. */
function everything(...answers: unknown[]): string {
  return JSON.stringify(answers) + logs.join('\n');
}

describe('the sender check for the new calls (D65 pattern)', () => {
  it('rejects an untrusted sender for each call, and runs nothing for it', async () => {
    await store.load();
    const id = await addServer();
    await expect(calls.listModels(OTHER, id)).rejects.toThrow(MODELS_UNTRUSTED_REASON);
    await expect(calls.probe(OTHER, id, 'qwen-a')).rejects.toThrow(MODELS_UNTRUSTED_REASON);
    await expect(
      calls.assign(OTHER, [
        { job: 'planner', slot: 'model', ref: { provider: id, model: 'qwen-a' } },
      ]),
    ).rejects.toThrow(MODELS_UNTRUSTED_REASON);
    expect(fetchUrls).toEqual([]);
    expect(probeCalls).toEqual([]);
    expect(store.assignments().planner.model).toBeNull();
  });
});

describe('listModels (G5, AC5)', () => {
  it('lists a saved provider with its stored key in memory, and returns the models and the latency', async () => {
    await store.load();
    const id = await addServer();
    const answer = await calls.listModels(APP, id);
    expect(answer).toMatchObject({
      ok: true,
      models: [
        { id: 'qwen-a', contextWindow: 32768 },
        { id: 'qwen-b', contextWindow: null },
      ],
    });
    expect(fetchUrls).toEqual([`${ADDRESS}/v1/models`]);
    expect(fetchHeaders[0]?.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(everything(answer)).not.toContain(KEY);
    expect(everything(answer)).not.toContain(HEADER_VALUE);
    expect(everything(answer)).not.toContain(ADDRESS);
  });

  it('answers an unknown provider with the store reason, and a failed listing with its fixed text', async () => {
    await store.load();
    const id = await addServer();
    expect(await calls.listModels(APP, 'no-such-provider')).toEqual({
      ok: false,
      reason: MODEL_REASONS.noProvider,
    });
    listingStatus = 401;
    const failed = await calls.listModels(APP, id);
    expect(failed).toEqual({ ok: false, reason: TEST_TEXTS['refused-key'] });
    expect(everything(failed)).not.toContain(KEY);
  });
});

describe('probe (G5, AC5)', () => {
  it('runs the three probes with two runs, stores the summary and returns it', async () => {
    await store.load();
    const id = await addServer();
    const answer = await calls.probe(APP, id, 'qwen-a');
    expect(probeCalls).toEqual([{ model: 'qwen-a', contextWindow: 32768, runs: PROBE_RUNS }]);
    expect(PROBE_RUNS).toBe(2);
    expect(answer).toMatchObject({
      ok: true,
      summary: {
        model: 'qwen-a',
        chat: 'passed',
        toolUse: 'passed',
        editRun: 'passed',
        contextWindow: 32768,
        tokensPerSecond: 40,
      },
    });
    const stored = store.get(id)?.probes ?? [];
    expect(stored).toEqual([answer.ok ? answer.summary : null]);
    expect(stored[0]?.at).toEqual(expect.any(String));
  });

  it('gives a null context window for a model the listing does not give one for', async () => {
    await store.load();
    const id = await addServer();
    await calls.probe(APP, id, 'qwen-b');
    expect(probeCalls).toEqual([{ model: 'qwen-b', contextWindow: null, runs: PROBE_RUNS }]);
  });

  it('stores a failed probe status as a status, and keeps the key, the header and the address out of it', async () => {
    await store.load();
    const id = await addServer();
    probeFor = () => ({ toolUse: FAILED, chat: PASSED });
    const answer = await calls.probe(APP, id, 'qwen-a');
    expect(answer).toMatchObject({ ok: true, summary: { toolUse: 'failed', editRun: 'passed' } });
    // The window sees the snapshot, which holds header names only; the store itself keeps the header value in main.
    const snapshot = await calls.overview(APP);
    expect(snapshot.providers[0]).toMatchObject({
      probes: [{ model: 'qwen-a', toolUse: 'failed', editRun: 'passed' }],
    });
    expect(everything(answer, snapshot)).not.toContain(KEY);
    expect(everything(answer, snapshot)).not.toContain(HEADER_VALUE);
    expect(JSON.stringify(store.get(id)?.probes)).not.toContain(ADDRESS);
  });

  it('returns a fixed reason and stores nothing when the listing fails', async () => {
    await store.load();
    const id = await addServer();
    listingStatus = 500;
    const answer = await calls.probe(APP, id, 'qwen-a');
    expect(answer).toEqual({ ok: false, reason: TEST_TEXTS['server-error'] });
    expect(probeCalls).toEqual([]);
    expect(store.get(id)?.probes).toEqual([]);
    expect(everything(answer)).not.toContain(KEY);
  });

  it('refuses an unknown provider, and a model id that is not a clean string', async () => {
    await store.load();
    const id = await addServer();
    expect(await calls.probe(APP, 'no-such-provider', 'qwen-a')).toEqual({
      ok: false,
      reason: MODEL_REASONS.noProvider,
    });
    expect(await calls.probe(APP, id, '  qwen-a ')).toEqual({
      ok: false,
      reason: PROBE_TEXTS.invalid,
    });
    expect(await calls.probe(APP, id, 42)).toEqual({ ok: false, reason: PROBE_TEXTS.invalid });
    expect(probeCalls).toEqual([]);
  });
});

describe('assign (G5, AC5)', () => {
  it('applies the changes in order, and stops at the first refusal keeping the ones before it', async () => {
    await store.load();
    const id = await addServer();
    await calls.probe(APP, id, 'qwen-a');
    const ref = { provider: id, model: 'qwen-a' };
    const untested = { provider: id, model: 'qwen-b' };
    const answer = await calls.assign(APP, [
      { job: 'planner', slot: 'model', ref },
      { job: 'writer', slot: 'model', ref },
      { job: 'reviewer', slot: 'model', ref: untested },
      { job: 'reader', slot: 'model', ref },
    ]);
    expect(answer).toEqual({ ok: false, reason: MODEL_REASONS.untested });
    expect(store.assignments().planner.model).toEqual(ref);
    expect(store.assignments().writer.model).toEqual(ref);
    expect(store.assignments().reviewer.model).toBeNull();
    expect(store.assignments().reader.model).toBeNull();
  });

  it('applies every change and answers ok when none is refused', async () => {
    await store.load();
    const id = await addServer();
    await calls.probe(APP, id, 'qwen-a');
    const ref = { provider: id, model: 'qwen-a' };
    expect(
      await calls.assign(APP, [
        { job: 'writer', slot: 'model', ref },
        { job: 'reviewer', slot: 'backup', ref },
      ]),
    ).toEqual({ ok: true });
    expect(store.assignments().reviewer.backup).toEqual(ref);
  });

  it('refuses a change that is not a record, and a list that is not one', async () => {
    await store.load();
    expect(await calls.assign(APP, 'planner')).toEqual({
      ok: false,
      reason: MODEL_REASONS.invalid,
    });
    expect(await calls.assign(APP, [7])).toEqual({ ok: false, reason: MODEL_REASONS.invalid });
  });

  it('writes the file and pushes nothing extra when the changes are refused', async () => {
    await store.load();
    const id = await addServer();
    const before = readFileSync(join(base, MODELS_FILE_NAME), 'utf8');
    await calls.assign(APP, [{ job: 'writer', slot: 'model', ref: { provider: id, model: 'x' } }]);
    expect(readFileSync(join(base, MODELS_FILE_NAME), 'utf8')).toBe(before);
  });
});
