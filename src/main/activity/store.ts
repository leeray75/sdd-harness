// The build activity store (p7-activity-log, D62). Main keeps one JSON-lines file per project and feature, `activity/
// <projectId>/<feature>.jsonl`, in the app-data folder. It holds the latest build only: Start build clears it, a close
// deletes it, and each write trims it to the newest MAX_ACTIVITY_RECORDS. Main only, with no Electron import: the folder,
// the logger, the batch delay and the file seams are injected, so tests use a temp folder.
//
// Appends are batched. A record waits in memory for up to ACTIVITY_FLUSH_MS after the first of its batch, and an app
// event flushes its batch at once. A batch is one append (or one rewrite, when the cap is passed). Every write of one file
// runs through its own queue, so the file's lines keep their order. After each write, clear and remove, the store calls
// `onChanged`, so the window reads again. A bad line is skipped and counted on read, never fatal, and it is logged with a
// count only. A failed write is logged and dropped; the build does not depend on it.

import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  MAX_ACTIVITY_RECORDS,
  parseActivityRecord,
  type ActivityRecord,
} from '../../shared/build-activity';
import { isProjectId } from '../../shared/human-actions';
import { isFeatureSlug } from '../../shared/spec-docs';
import type { Logger } from '../log';

/** The folder under app data that holds one folder per project, each with its feature files. */
const ACTIVITY_DIR = 'activity';

const FILE_SUFFIX = '.jsonl';

/** The longest a batch waits in memory after its first record (D62). */
export const ACTIVITY_FLUSH_MS = 500;

export interface ActivityStoreOptions {
  /** The app-data folder. The log lives under it. */
  rootDir: string;
  logger: Logger;
  /** Called after each write, clear and remove, with the project and the feature. A throw is caught. */
  onChanged?: (project: string, feature: string) => void;
  /** The batch delay in milliseconds. Default: ACTIVITY_FLUSH_MS. */
  flushMs?: number;
  /** Replaces the append, for tests. Default: fs.appendFile in UTF-8. */
  appendFile?: (path: string, data: string) => Promise<void>;
  /** Replaces the whole-file read, for tests. Null when the file is missing. Default: fs.readFile in UTF-8. */
  readFile?: (path: string) => Promise<string | null>;
  /** Replaces the whole-file write, for tests. Default: fs.writeFile in UTF-8. */
  writeFile?: (path: string, data: string) => Promise<void>;
}

/** The records of one feature's log, oldest first, and the number of lines skipped. */
export interface ActivityRead {
  records: ActivityRecord[];
  skipped: number;
}

export interface ActivityStore {
  /** Queues one record. An app event flushes its batch at once; any other record flushes within the batch delay. */
  record(project: string, feature: string, record: ActivityRecord): void;
  /** The feature's records, oldest first, after its pending batch is written. A missing file reads as empty. */
  read(project: string, feature: string): Promise<ActivityRead>;
  /** Start build: drops the pending batch and empties the file. */
  clear(project: string, feature: string): Promise<void>;
  /** Close: drops the pending batch and deletes the file. */
  remove(project: string, feature: string): Promise<void>;
  /** Writes the pending batch now, and waits for every queued write of the file. */
  flush(project: string, feature: string): Promise<void>;
}

interface Batch {
  project: string;
  feature: string;
  records: ActivityRecord[];
  timer: ReturnType<typeof setTimeout> | null;
}

function keyOf(project: string, feature: string): string {
  return `${project}/${feature}`;
}

function isMissing(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ENOENT'
  );
}

/** A line of the file, as the record it holds. Null when the line is not valid JSON or not a record. */
function recordOfLine(line: string): ActivityRecord | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  return parseActivityRecord(value);
}

/** Creates the store over one app-data folder. Nothing is read until a call needs it. */
export function createActivityStore(options: ActivityStoreOptions): ActivityStore {
  const flushMs = options.flushMs ?? ACTIVITY_FLUSH_MS;
  const appendFile =
    options.appendFile ?? ((path: string, data: string) => fs.appendFile(path, data, 'utf8'));
  const readFile =
    options.readFile ??
    (async (path: string): Promise<string | null> => {
      try {
        return await fs.readFile(path, 'utf8');
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    });
  const writeFile =
    options.writeFile ?? ((path: string, data: string) => fs.writeFile(path, data, 'utf8'));

  /** One queue per file: a task runs after the one before it. */
  const queues = new Map<string, Promise<unknown>>();
  const batches = new Map<string, Batch>();

  function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
    const run = (queues.get(key) ?? Promise.resolve()).then(task);
    const tail = run.catch(() => undefined);
    queues.set(key, tail);
    void tail.then(() => {
      if (queues.get(key) === tail) queues.delete(key);
    });
    return run;
  }

  function pathOf(project: string, feature: string): string {
    return join(options.rootDir, ACTIVITY_DIR, project, `${feature}${FILE_SUFFIX}`);
  }

  function isKnown(project: string, feature: string): boolean {
    return isProjectId(project) && isFeatureSlug(feature);
  }

  function notify(project: string, feature: string): void {
    try {
      options.onChanged?.(project, feature);
    } catch {
      // The window catches up on its next read.
    }
  }

  /** Takes the pending batch out of memory and cancels its timer. Returns its records (none when there is no batch). */
  function takeBatch(key: string): ActivityRecord[] {
    const batch = batches.get(key);
    if (batch === undefined) return [];
    if (batch.timer !== null) clearTimeout(batch.timer);
    batches.delete(key);
    return batch.records;
  }

  /** Appends one batch, or rewrites the file with its newest records when the cap is passed. One write per batch. */
  async function writeBatch(
    project: string,
    feature: string,
    records: ActivityRecord[],
  ): Promise<void> {
    const path = pathOf(project, feature);
    await fs.mkdir(dirname(path), { recursive: true });
    const current = ((await readFile(path)) ?? '').split('\n').filter((line) => line.length > 0);
    const added = records.map((record) => JSON.stringify(record));
    if (current.length + added.length <= MAX_ACTIVITY_RECORDS) {
      await appendFile(path, added.map((line) => `${line}\n`).join(''));
      return;
    }
    const kept = [...current, ...added].slice(-MAX_ACTIVITY_RECORDS);
    await writeFile(path, kept.map((line) => `${line}\n`).join(''));
  }

  function flush(project: string, feature: string): Promise<void> {
    const key = keyOf(project, feature);
    const records = takeBatch(key);
    return enqueue(key, async () => {
      if (records.length === 0) return;
      try {
        await writeBatch(project, feature, records);
        notify(project, feature);
      } catch {
        options.logger.error('activity: a write failed; the batch was dropped');
      }
    });
  }

  return {
    record(project, feature, record) {
      if (!isKnown(project, feature)) return;
      const key = keyOf(project, feature);
      let batch = batches.get(key);
      if (batch === undefined) {
        batch = { project, feature, records: [], timer: null };
        batches.set(key, batch);
      }
      batch.records.push(record);
      if (record.kind === 'app') {
        void flush(project, feature);
        return;
      }
      if (batch.timer === null) {
        const { project: p, feature: f } = batch;
        batch.timer = setTimeout(() => {
          void flush(p, f);
        }, flushMs);
      }
    },

    async read(project, feature) {
      if (!isKnown(project, feature)) return { records: [], skipped: 0 };
      await flush(project, feature);
      return enqueue(keyOf(project, feature), async (): Promise<ActivityRead> => {
        const text = await readFile(pathOf(project, feature));
        if (text === null) return { records: [], skipped: 0 };
        const records: ActivityRecord[] = [];
        let skipped = 0;
        for (const line of text.split('\n')) {
          if (line.length === 0) continue;
          const record = recordOfLine(line);
          if (record === null) skipped += 1;
          else records.push(record);
        }
        if (skipped > 0) options.logger.error(`activity: skipped ${skipped} line(s)`);
        return { records: records.slice(-MAX_ACTIVITY_RECORDS), skipped };
      });
    },

    clear(project, feature) {
      if (!isKnown(project, feature)) return Promise.resolve();
      const key = keyOf(project, feature);
      takeBatch(key);
      return enqueue(key, async () => {
        await fs.mkdir(dirname(pathOf(project, feature)), { recursive: true });
        await writeFile(pathOf(project, feature), '');
        notify(project, feature);
      });
    },

    remove(project, feature) {
      if (!isKnown(project, feature)) return Promise.resolve();
      const key = keyOf(project, feature);
      takeBatch(key);
      return enqueue(key, async () => {
        await fs.rm(pathOf(project, feature), { force: true });
        notify(project, feature);
      });
    },

    flush(project, feature) {
      if (!isKnown(project, feature)) return Promise.resolve();
      return flush(project, feature);
    },
  };
}
