// The usage store (p9-usage-tracking, G3, D69). Main keeps one JSON-lines file per month (UTC), `usage/<YYYY-MM>.jsonl`,
// in the app-data folder. It holds three kinds of record (a request that reported token counts, a Start build, and the length
// of a writer's or reviewer's step) and nothing else: no prompt, reply, key, header, address or server text. Main only, with
// no Electron import: the folder, the logger, the clock and the batch delay are injected, so tests use a temp folder.
//
// Appends are queued and batched as the activity log's are (D62): a record waits in memory for up to USAGE_FLUSH_MS after
// the first of its batch, `flush` writes every batch now (the app calls it before it quits), and the writes of one file
// run in order through its own queue. A failed write is logged with one fixed line and dropped; the work it counts does not
// depend on it. A bad line is skipped on read and counted in one fixed log line. `prune` runs once at start: it deletes
// month files older than 13 months, the current month included, and no other file name. Nothing else deletes a record:
// Start build, a close, and removing a project or a provider leave the files alone.

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { parseUsageRecord, type UsageRecord } from '../../shared/usage';
import type { Logger } from '../log';

/** The folder under app data that holds the month files. */
const USAGE_DIR = 'usage';

/** A month file's name: `YYYY-MM.jsonl`. Only names like this are read or deleted. */
const MONTH_FILE = /^(\d{4})-(0[1-9]|1[0-2])\.jsonl$/;

/** How many months are kept, the current one included (G3). */
export const USAGE_RETAIN_MONTHS = 13;

/** The longest a batch waits in memory after its first record. */
export const USAGE_FLUSH_MS = 500;

export interface UsageStoreOptions {
  /** The app-data folder. The records live under it. */
  rootDir: string;
  logger: Logger;
  /** The clock, in milliseconds since the epoch. Default: Date.now. */
  now?: () => number;
  /** The batch delay in milliseconds. Default: USAGE_FLUSH_MS. */
  flushMs?: number;
  /** Called after a batch is written, with its records. A throw is caught. */
  onChanged?: (records: readonly UsageRecord[]) => void;
  /** Replaces the append, for tests. Default: fs.appendFile in UTF-8. */
  appendFile?: (path: string, data: string) => Promise<void>;
}

/** The records of the kept months, oldest file first, and the number of lines skipped. */
export interface UsageRead {
  records: UsageRecord[];
  skipped: number;
}

/** The options of a read. `onSnapshot` is called when the read starts reading the files (p9 G4, the budget watch). */
export interface UsageReadOptions {
  onSnapshot?: () => void;
}

export interface UsageStore {
  /** Queues one record. It is written within the batch delay, or at the next flush. */
  record(record: UsageRecord): void;
  /**
   * Every record of the kept months after the pending batches are written. A missing folder reads as empty. `onSnapshot` runs
   * once the read's turn comes, after every batch written before it and before any batch written after it: so a batch's
   * `onChanged` that ran before `onSnapshot` is in the records, and one that runs after is not.
   */
  read(options?: UsageReadOptions): Promise<UsageRead>;
  /** Writes the pending batches now and waits for every queued write. */
  flush(): Promise<void>;
  /** Deletes the month files older than 13 months, and returns how many it deleted. Touches no other file name. */
  prune(): Promise<number>;
}

interface Batch {
  records: UsageRecord[];
  timer: ReturnType<typeof setTimeout> | null;
}

/** The month of a time as `YYYY-MM`, in UTC. */
export function monthOf(at: number): string {
  const date = new Date(at);
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** A month name as a count of months, so two months can be compared. */
function monthIndex(year: number, month: number): number {
  return year * 12 + (month - 1);
}

/** A line of a month file as the record it holds. Null when the line is not valid JSON or not a record. */
function parseLine(line: string): UsageRecord | null {
  try {
    return parseUsageRecord(JSON.parse(line));
  } catch {
    return null;
  }
}

/** Creates the store over one app-data folder. Nothing is read or written until a call needs it. */
export function createUsageStore(options: UsageStoreOptions): UsageStore {
  const flushMs = options.flushMs ?? USAGE_FLUSH_MS;
  const now = options.now ?? Date.now;
  const appendFile =
    options.appendFile ?? ((path: string, data: string) => fs.appendFile(path, data, 'utf8'));
  const dir = join(options.rootDir, USAGE_DIR);

  /** One queue for all the month files: a task runs after the one before it, so lines keep their order. */
  let queue: Promise<unknown> = Promise.resolve();
  const batches = new Map<string, Batch>();

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  function notify(records: readonly UsageRecord[]): void {
    try {
      options.onChanged?.(records);
    } catch {
      // The window catches up on its next read.
    }
  }

  /** Takes a month's pending batch out of memory and cancels its timer. */
  function takeBatch(month: string): UsageRecord[] {
    const batch = batches.get(month);
    if (batch === undefined) return [];
    if (batch.timer !== null) clearTimeout(batch.timer);
    batches.delete(month);
    return batch.records;
  }

  function flushMonth(month: string): Promise<void> {
    const records = takeBatch(month);
    if (records.length === 0) return queue.then(() => undefined);
    return enqueue(async () => {
      try {
        await fs.mkdir(dir, { recursive: true });
        await appendFile(
          join(dir, `${month}.jsonl`),
          records.map((record) => `${JSON.stringify(record)}\n`).join(''),
        );
      } catch {
        options.logger.error('usage: a write failed; the batch was dropped');
        return;
      }
      notify(records);
    });
  }

  async function flush(): Promise<void> {
    await Promise.all([...batches.keys()].map((month) => flushMonth(month)));
    await queue;
  }

  return {
    record(record) {
      const month = monthOf(record.at);
      let batch = batches.get(month);
      if (batch === undefined) {
        batch = { records: [], timer: null };
        batches.set(month, batch);
      }
      batch.records.push(record);
      if (batch.timer === null) {
        batch.timer = setTimeout(() => {
          void flushMonth(month);
        }, flushMs);
      }
    },

    async read(readOptions) {
      await flush();
      return enqueue(async (): Promise<UsageRead> => {
        try {
          readOptions?.onSnapshot?.();
        } catch {
          // The caller's listener failing does not change the read.
        }
        let names: string[];
        try {
          names = await fs.readdir(dir);
        } catch {
          return { records: [], skipped: 0 };
        }
        const records: UsageRecord[] = [];
        let skipped = 0;
        for (const name of names.filter((n) => MONTH_FILE.test(n)).sort()) {
          let text: string;
          try {
            text = await fs.readFile(join(dir, name), 'utf8');
          } catch {
            options.logger.error('usage: a file could not be read');
            continue;
          }
          for (const line of text.split('\n')) {
            if (line.length === 0) continue;
            const record = parseLine(line);
            if (record === null) skipped += 1;
            else records.push(record);
          }
        }
        if (skipped > 0) options.logger.error(`usage: skipped ${skipped} line(s)`);
        return { records, skipped };
      });
    },

    flush,

    prune() {
      return enqueue(async () => {
        let names: string[];
        try {
          names = await fs.readdir(dir);
        } catch {
          return 0;
        }
        const current = new Date(now());
        const oldest =
          monthIndex(current.getUTCFullYear(), current.getUTCMonth() + 1) -
          (USAGE_RETAIN_MONTHS - 1);
        let deleted = 0;
        for (const name of names) {
          const match = MONTH_FILE.exec(name);
          if (match === null) continue;
          if (monthIndex(Number(match[1]), Number(match[2])) >= oldest) continue;
          try {
            await fs.rm(join(dir, name), { force: true });
            deleted += 1;
          } catch {
            options.logger.error('usage: an old file could not be deleted');
          }
        }
        return deleted;
      });
    },
  };
}
