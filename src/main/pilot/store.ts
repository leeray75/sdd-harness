// The pilot record store (p9-pilot-metrics, AC1, D73). It keeps the pilot events and the baseline median in one file,
// `pilot-metrics.json`, in the app-data folder, written whole and atomically as usage-settings.json is (D69, D70). A missing
// file reads as empty. A bad file is renamed aside with one log line that gives a reason code only, and the store starts
// empty. Entries older than 13 months are dropped on load and on each save. A failed save changes nothing in memory.
// The store reads and writes through the local environment's files part (D41), so it imports no Node file module.

import { dirname } from 'node:path';
import { localEnvironment } from '../env';
import type { Logger } from '../log';
import { writeFileAtomic } from '../tools/atomic-write';
import {
  emptyPilotRecord,
  keepRecentEvents,
  parsePilotRecord,
  PILOT_FILE_VERSION,
  type PilotEvent,
  type PilotRecord,
} from '../../shared/pilot-metrics';

/** The record's file name in the app-data folder. */
export const PILOT_FILE_NAME = 'pilot-metrics.json';

/** Kinds that happen once per feature or once per app: a second one is not recorded again. */
const ONCE_KINDS: ReadonlyArray<PilotEvent['kind']> = ['start', 'spec-ready', 'done', 'first-ship'];

export interface PilotStoreOptions {
  /** The file's full path, in the app-data folder. */
  filePath: string;
  logger: Logger;
  /** The clock, in milliseconds since the epoch. Used for the 13-month cut. */
  now?: () => number;
  /** Called after each successful save, never after a refusal or on load. A throw is caught. */
  onChange?: () => void;
}

export interface PilotStore {
  /** Reads the file once. A bad file is set aside and the store starts empty. */
  load(): Promise<void>;
  /** The record as it is now, as a copy. */
  record(): PilotRecord;
  /**
   * Saves one event. A kind that happens once (the first start, a feature's first spec ready or first done, the first
   * answer) is not saved twice. Returns false when the save failed; nothing changed then.
   */
  addEvent(event: PilotEvent): Promise<boolean>;
  /** Saves the baseline median in hours, or clears it with null. Returns false when the save failed. */
  saveBaseline(hours: number | null): Promise<boolean>;
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ENOENT'
  );
}

/** Creates the store over one file. Nothing is read or written until a call needs it. */
export function createPilotStore(options: PilotStoreOptions): PilotStore {
  const { filePath, logger } = options;
  const now = options.now ?? Date.now;
  let current: PilotRecord = emptyPilotRecord();

  // One write at a time, so each save starts from the state the last one left.
  let queue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  function changed(): void {
    try {
      options.onChange?.();
    } catch {
      // The listener failing does not undo the save.
    }
  }

  /** Saves the whole file. True only when it was written; memory changes only after this returns true. */
  async function persist(next: PilotRecord): Promise<boolean> {
    try {
      const files = localEnvironment().files;
      await files.mkdir(dirname(filePath), { recursive: true });
      const text = `${JSON.stringify(
        { version: PILOT_FILE_VERSION, baselineHours: next.baselineHours, events: next.events },
        null,
        2,
      )}\n`;
      const written = await writeFileAtomic(files, filePath, Buffer.from(text, 'utf8'));
      return written.ok;
    } catch {
      return false;
    }
  }

  /** Writes the next record; when it is written, it becomes the current one and the owner is told. */
  async function commit(next: PilotRecord): Promise<boolean> {
    const trimmed: PilotRecord = {
      baselineHours: next.baselineHours,
      events: keepRecentEvents(next.events, now()),
    };
    if (!(await persist(trimmed))) return false;
    current = trimmed;
    changed();
    return true;
  }

  /** Renames a bad file aside and starts empty. The log line gives a reason code only. */
  async function setAside(reason: string): Promise<void> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    current = emptyPilotRecord();
    try {
      await localEnvironment().files.rename(filePath, `${filePath}.corrupt-${stamp}`);
      logger.error(
        `pilot metrics: ${PILOT_FILE_NAME} is not valid (reason: ${reason}); it was set aside and the store starts empty`,
      );
    } catch {
      logger.error(
        `pilot metrics: ${PILOT_FILE_NAME} is not valid (reason: ${reason}); setting it aside failed, so the store starts empty and the next save replaces it`,
      );
    }
  }

  async function loadOnce(): Promise<void> {
    let text: string;
    try {
      text = (await localEnvironment().files.readFile(filePath)).toString('utf8');
    } catch (error) {
      if (isNotFound(error)) {
        current = emptyPilotRecord();
        return;
      }
      await setAside('unreadable');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      await setAside('not-json');
      return;
    }
    const record = parsePilotRecord(parsed);
    if (record === null) {
      await setAside('invalid-file');
      return;
    }
    current = {
      baselineHours: record.baselineHours,
      events: keepRecentEvents(record.events, now()),
    };
  }

  return {
    load: () =>
      enqueue(async () => {
        await loadOnce();
      }),

    record: () => ({
      baselineHours: current.baselineHours,
      events: current.events.map((event) => ({ ...event })),
    }),

    addEvent: (event) =>
      enqueue(async () => {
        if (
          ONCE_KINDS.includes(event.kind) &&
          current.events.some((known) => known.kind === event.kind && sameFeature(known, event))
        ) {
          return true;
        }
        return commit({ baselineHours: current.baselineHours, events: [...current.events, event] });
      }),

    saveBaseline: (hours) =>
      enqueue(async () => commit({ baselineHours: hours, events: current.events })),
  };
}

/**
 * Writes the pilot report to the path the user chose in the save dialog (AC10), through the local environment and an atomic
 * write. True only when the file was written; a failure changes nothing the app keeps.
 */
export async function writeReportFile(path: string, text: string): Promise<boolean> {
  try {
    const written = await writeFileAtomic(
      localEnvironment().files,
      path,
      Buffer.from(text, 'utf8'),
    );
    return written.ok;
  } catch {
    return false;
  }
}

/** Two events name the same feature, or neither names one (the app-wide kinds). */
function sameFeature(a: PilotEvent, b: PilotEvent): boolean {
  if (!('feature' in a) || !('feature' in b)) return !('feature' in a) && !('feature' in b);
  return a.project === b.project && a.feature === b.feature;
}
