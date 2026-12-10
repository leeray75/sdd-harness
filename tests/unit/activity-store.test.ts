import { existsSync, readFileSync } from 'node:fs';
import { appendFile as realAppend, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createActivityStore, type ActivityStore } from '../../src/main/activity/store';
import type { ActivityRecord } from '../../src/shared/build-activity';

// The build activity store (p7-activity-log, T4, D62): batched appends, the cap, clear, remove, a bad line, the
// immediate flush of an app event, and the queue per file. The tests use a temp folder.

const PROJECT = '0b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4';
const FEATURE = 'p7-activity-log';
const AT = '2026-12-09T09:00:00.000Z';

let root: string;
const stores: ActivityStore[] = [];

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'activity-store-'));
});

afterEach(async () => {
  stores.length = 0;
  await rm(root, { recursive: true, force: true });
});

const tool = (target: string): ActivityRecord => ({
  kind: 'tool',
  at: AT,
  job: 'writer',
  tool: 'read_file',
  target,
  allowed: true,
});

const app = (): ActivityRecord => ({
  kind: 'app',
  at: AT,
  job: null,
  event: { kind: 'build-started' },
});

function fileOf(): string {
  return join(root, 'activity', PROJECT, `${FEATURE}.jsonl`);
}

function linesOf(): string[] {
  return readFileSync(fileOf(), 'utf8')
    .split('\n')
    .filter((line) => line.length > 0);
}

function makeStore(
  options: {
    flushMs?: number;
    appendFile?: (path: string, data: string) => Promise<void>;
    writeFile?: (path: string, data: string) => Promise<void>;
    onChanged?: (project: string, feature: string) => void;
  } = {},
) {
  const logger = {
    info: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  };
  const store = createActivityStore({ rootDir: root, logger, ...options });
  stores.push(store);
  return { store, logger };
}

describe('batched appends (D62, AC3)', () => {
  it('writes a batch in one append, and only when it is flushed', async () => {
    const appendFile = vi.fn((path: string, data: string) => realAppend(path, data, 'utf8'));
    const { store } = makeStore({ flushMs: 60_000, appendFile });
    store.record(PROJECT, FEATURE, tool('a.ts'));
    store.record(PROJECT, FEATURE, tool('b.ts'));
    store.record(PROJECT, FEATURE, tool('c.ts'));
    expect(appendFile).not.toHaveBeenCalled();
    await store.flush(PROJECT, FEATURE);
    expect(appendFile).toHaveBeenCalledTimes(1);
    expect(linesOf()).toHaveLength(3);
  });

  it('flushes a batch within its delay after its first record', async () => {
    const appendFile = vi.fn((path: string, data: string) => realAppend(path, data, 'utf8'));
    makeStore({ flushMs: 30, appendFile }).store.record(PROJECT, FEATURE, tool('a.ts'));
    await vi.waitFor(() => expect(appendFile).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(linesOf()).toEqual([JSON.stringify(tool('a.ts'))]);
  });

  it('flushes at once on an app event, with the tool records before it in the same write', async () => {
    const appendFile = vi.fn((path: string, data: string) => realAppend(path, data, 'utf8'));
    const { store } = makeStore({ flushMs: 60_000, appendFile });
    store.record(PROJECT, FEATURE, tool('a.ts'));
    store.record(PROJECT, FEATURE, app());
    await vi.waitFor(() => expect(appendFile).toHaveBeenCalledTimes(1), { timeout: 200 });
    expect(linesOf()).toHaveLength(2);
  });

  it('reads the records oldest first, after the pending batch is written', async () => {
    const { store } = makeStore({ flushMs: 60_000 });
    store.record(PROJECT, FEATURE, tool('first.ts'));
    store.record(PROJECT, FEATURE, tool('second.ts'));
    const read = await store.read(PROJECT, FEATURE);
    expect(read.records.map((record) => (record.kind === 'tool' ? record.target : ''))).toEqual([
      'first.ts',
      'second.ts',
    ]);
    expect(read.skipped).toBe(0);
  });
});

describe('the cap, clear and remove (D62, AC3)', () => {
  it('keeps the newest 2,000 records when a write passes the cap', async () => {
    const { store } = makeStore({ flushMs: 60_000 });
    for (let index = 0; index < 2002; index += 1) {
      store.record(PROJECT, FEATURE, tool(`t${index}`));
    }
    await store.flush(PROJECT, FEATURE);
    expect(linesOf()).toHaveLength(2000);
    const read = await store.read(PROJECT, FEATURE);
    expect(read.records).toHaveLength(2000);
    expect(read.records[0]).toMatchObject({ target: 't2' });
    expect(read.records[1999]).toMatchObject({ target: 't2001' });
  });

  it('clear empties the log, and drops the pending batch', async () => {
    const onChanged = vi.fn<(project: string, feature: string) => void>();
    const { store } = makeStore({ flushMs: 60_000, onChanged });
    store.record(PROJECT, FEATURE, tool('kept.ts'));
    await store.flush(PROJECT, FEATURE);
    store.record(PROJECT, FEATURE, tool('pending.ts'));
    await store.clear(PROJECT, FEATURE);
    expect((await store.read(PROJECT, FEATURE)).records).toEqual([]);
    expect(onChanged).toHaveBeenLastCalledWith(PROJECT, FEATURE);
  });

  it('remove deletes the file, and a later read is empty', async () => {
    const { store } = makeStore({ flushMs: 60_000 });
    store.record(PROJECT, FEATURE, app());
    await store.flush(PROJECT, FEATURE);
    expect(existsSync(fileOf())).toBe(true);
    await store.remove(PROJECT, FEATURE);
    expect(existsSync(fileOf())).toBe(false);
    expect((await store.read(PROJECT, FEATURE)).records).toEqual([]);
  });

  it('a feature or project that is not valid writes nothing', async () => {
    const { store } = makeStore({ flushMs: 60_000 });
    store.record('../escape', FEATURE, tool('x.ts'));
    store.record(PROJECT, '../escape', tool('x.ts'));
    await store.flush(PROJECT, FEATURE);
    expect(existsSync(join(root, 'activity'))).toBe(false);
  });
});

describe('a bad line and a failed write (AC3)', () => {
  it('skips a bad line, counts it, and logs the count only', async () => {
    await mkdir(join(root, 'activity', PROJECT), { recursive: true });
    await writeFile(
      fileOf(),
      [JSON.stringify(tool('good.ts')), 'not json', JSON.stringify({ kind: 'tool' }), ''].join(
        '\n',
      ),
      'utf8',
    );
    const { store, logger } = makeStore({ flushMs: 60_000 });
    const read = await store.read(PROJECT, FEATURE);
    expect(read.records).toHaveLength(1);
    expect(read.skipped).toBe(2);
    expect(logger.error).toHaveBeenCalledWith('activity: skipped 2 line(s)');
    expect(logger.error.mock.calls.join(' ')).not.toContain('good.ts');
  });

  it('a failed write is logged and dropped, and does not notify', async () => {
    const onChanged = vi.fn<(project: string, feature: string) => void>();
    const { store, logger } = makeStore({
      flushMs: 60_000,
      onChanged,
      appendFile: async () => {
        throw new Error('disk full');
      },
    });
    store.record(PROJECT, FEATURE, tool('a.ts'));
    await store.flush(PROJECT, FEATURE);
    expect(logger.error).toHaveBeenCalledWith('activity: a write failed; the batch was dropped');
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('notifies after each write, so the window reads again', async () => {
    const onChanged = vi.fn<(project: string, feature: string) => void>();
    const { store } = makeStore({ flushMs: 60_000, onChanged });
    store.record(PROJECT, FEATURE, app());
    await store.flush(PROJECT, FEATURE);
    expect(onChanged).toHaveBeenCalledWith(PROJECT, FEATURE);
  });
});
