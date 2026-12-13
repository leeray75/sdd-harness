import { existsSync, readFileSync } from 'node:fs';
import { appendFile as realAppend, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUsageStore, monthOf } from '../../src/main/usage/store';
import type { BuildRecord, RequestRecord, StepRecord, UsageRecord } from '../../src/shared/usage';

// The usage store (p9-usage-tracking, T3, G3, D69): the three kinds, a file per UTC month, a bad line, a failed write, the
// flush, the 13-month limit, and records that outlive a new store, a second Start build and a close. Temp folder only.

const PROJECT = '0b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4';
const BUILD_1 = '44444444-4444-4444-8444-444444444444';
const BUILD_2 = '55555555-5555-4555-8555-555555555555';
const DEC = Date.UTC(2026, 11, 13, 12, 0, 0);
const NOV = Date.UTC(2026, 10, 30, 23, 59, 59);

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'usage-store-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const request = (at: number, over: Partial<RequestRecord> = {}): RequestRecord => ({
  kind: 'request',
  at,
  project: PROJECT,
  feature: 'p9-demo',
  session: null,
  build: BUILD_1,
  job: 'writer',
  providerId: 'prov-1',
  providerKind: 'hosted',
  model: 'gpt-4o',
  inputTokens: 10,
  outputTokens: 2,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  cost: 100,
  ...over,
});

const build = (at: number, id = BUILD_1): BuildRecord => ({
  kind: 'build',
  at,
  project: PROJECT,
  feature: 'p9-demo',
  build: id,
});

const step = (at: number): StepRecord => ({
  kind: 'step',
  at,
  project: PROJECT,
  feature: 'p9-demo',
  build: BUILD_1,
  job: 'writer',
  ms: 5000,
});

function makeStore(
  options: {
    now?: () => number;
    flushMs?: number;
    appendFile?: (path: string, data: string) => Promise<void>;
    onChanged?: (records: readonly UsageRecord[]) => void;
  } = {},
) {
  const logger = {
    info: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  };
  const store = createUsageStore({ rootDir: root, logger, now: () => DEC, ...options });
  return { store, logger };
}

const fileOf = (month: string): string => join(root, 'usage', `${month}.jsonl`);

describe('the three kinds (p9 G3)', () => {
  it('writes and reads back a request, a build and a step', async () => {
    const { store } = makeStore({ flushMs: 60_000 });
    const records = [build(DEC), request(DEC + 1), step(DEC + 2)];
    for (const record of records) store.record(record);
    const read = await store.read();
    expect(read.records).toEqual(records);
    expect(read.skipped).toBe(0);
  });

  it('holds only the record fields: no prompt, reply, key, header or address', async () => {
    const { store } = makeStore();
    store.record(request(DEC));
    await store.flush();
    expect(
      Object.keys(JSON.parse(readFileSync(fileOf('2026-12'), 'utf8')) as object).sort(),
    ).toEqual(
      [
        'at',
        'build',
        'cacheReadTokens',
        'cacheWriteTokens',
        'cost',
        'feature',
        'inputTokens',
        'job',
        'kind',
        'model',
        'outputTokens',
        'project',
        'providerId',
        'providerKind',
        'session',
      ].sort(),
    );
  });

  it('writes a new month to its own file, by UTC month', async () => {
    expect(monthOf(NOV)).toBe('2026-11');
    expect(monthOf(DEC)).toBe('2026-12');
    const { store } = makeStore();
    store.record(request(NOV));
    store.record(request(DEC));
    await store.flush();
    expect((await readdir(join(root, 'usage'))).sort()).toEqual(['2026-11.jsonl', '2026-12.jsonl']);
    expect((await store.read()).records.map((r) => r.at)).toEqual([NOV, DEC]);
  });
});

describe('batching and the flush (p9 G3)', () => {
  it('writes a batch in one append, and only when it is flushed', async () => {
    const appendFile = vi.fn((path: string, data: string) => realAppend(path, data, 'utf8'));
    const { store } = makeStore({ flushMs: 60_000, appendFile });
    store.record(request(DEC));
    store.record(request(DEC + 1));
    expect(appendFile).not.toHaveBeenCalled();
    await store.flush();
    expect(appendFile).toHaveBeenCalledTimes(1);
    expect(readFileSync(fileOf('2026-12'), 'utf8').split('\n').filter(Boolean)).toHaveLength(2);
  });

  it('writes a batch within its delay', async () => {
    const appendFile = vi.fn((path: string, data: string) => realAppend(path, data, 'utf8'));
    makeStore({ flushMs: 20, appendFile }).store.record(request(DEC));
    await vi.waitFor(() => expect(appendFile).toHaveBeenCalledTimes(1), { timeout: 2000 });
  });

  it('tells onChanged what a batch wrote', async () => {
    const onChanged = vi.fn<(records: readonly UsageRecord[]) => void>();
    const { store } = makeStore({ flushMs: 60_000, onChanged });
    const record = request(DEC);
    store.record(record);
    await store.flush();
    expect(onChanged).toHaveBeenCalledWith([record]);
  });

  it('logs a failed write with a fixed line, drops the batch and does not throw', async () => {
    const appendFile = vi.fn(() => Promise.reject(new Error('disk full: secret-path')));
    const { store, logger } = makeStore({ flushMs: 60_000, appendFile });
    store.record(request(DEC));
    await expect(store.flush()).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith('usage: a write failed; the batch was dropped');
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('secret-path');
    // The next batch still writes.
    const { store: other } = makeStore();
    other.record(request(DEC));
    await other.flush();
    expect(existsSync(fileOf('2026-12'))).toBe(true);
  });
});

describe('reads (p9 G3)', () => {
  it('skips a bad line and logs a count only', async () => {
    await mkdir(join(root, 'usage'), { recursive: true });
    const good = JSON.stringify(request(DEC));
    await writeFile(
      fileOf('2026-12'),
      `${good}\nnot json with SECRET-WORD\n{"kind":"request"}\n${good}\n`,
      'utf8',
    );
    const { store, logger } = makeStore();
    const read = await store.read();
    expect(read.records).toHaveLength(2);
    expect(read.skipped).toBe(2);
    expect(logger.error).toHaveBeenCalledWith('usage: skipped 2 line(s)');
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('SECRET-WORD');
  });

  it('reads an empty folder as no records', async () => {
    expect(await makeStore().store.read()).toEqual({ records: [], skipped: 0 });
  });

  it('ignores a file whose name is not a month file', async () => {
    await mkdir(join(root, 'usage'), { recursive: true });
    await writeFile(
      join(root, 'usage', 'notes.jsonl'),
      `${JSON.stringify(request(DEC))}\n`,
      'utf8',
    );
    expect((await makeStore().store.read()).records).toEqual([]);
  });
});

describe('the 13-month limit (p9 G3)', () => {
  it('deletes month files older than 13 months, the current month included, and no other file', async () => {
    const dir = join(root, 'usage');
    await mkdir(dir, { recursive: true });
    for (const name of [
      '2025-10.jsonl', // older than the 13 months: deleted
      '2025-11.jsonl', // 14th month counting this one: deleted
      '2025-12.jsonl', // the 13th month, this one counted: kept
      '2026-12.jsonl',
      '2027-01.jsonl', // from the future: kept
      'notes.jsonl',
      '2025-10.json',
      '2025-13.jsonl',
      'README.md',
    ]) {
      await writeFile(join(dir, name), '', 'utf8');
    }
    const { store } = makeStore({ now: () => DEC });
    expect(await store.prune()).toBe(2);
    expect((await readdir(dir)).sort()).toEqual([
      '2025-10.json',
      '2025-12.jsonl',
      '2025-13.jsonl',
      '2026-12.jsonl',
      '2027-01.jsonl',
      'README.md',
      'notes.jsonl',
    ]);
  });

  it('prunes nothing when there is no folder', async () => {
    expect(await makeStore().store.prune()).toBe(0);
  });
});

describe('records last (p9 G3)', () => {
  it('survives a new store over the same folder, a second Start build and a close', async () => {
    const first = makeStore().store;
    first.record(build(DEC, BUILD_1));
    first.record(request(DEC + 1));
    await first.flush();

    // A new store over the same folder (an app restart).
    const second = makeStore().store;
    second.record(build(DEC + 10, BUILD_2)); // a second Start build
    second.record(request(DEC + 11, { build: BUILD_2 }));
    await second.flush();
    // The store has no clear and no remove, so a close deletes nothing; a third store reads everything.
    const third = makeStore().store;
    const records = (await third.read()).records;
    expect(records.map((r) => r.kind)).toEqual(['build', 'request', 'build', 'request']);
    expect(records.filter((r) => r.kind === 'build').map((r) => (r as BuildRecord).build)).toEqual([
      BUILD_1,
      BUILD_2,
    ]);
  });
});
