// The update settings store (p9-auto-update, G5, AC4). It keeps one switch, the automatic check, in `update-settings.json`
// in the app-data folder: `{ "version": 1, "autoCheck": true }`. The file is written whole and atomically, as the usage
// settings are. A missing file reads as the default (on). A bad file is renamed aside as
// `update-settings.json.corrupt-<timestamp>` with one log line that gives a reason code only, and the default is used.
// A failed save changes nothing and returns a fixed reason. The store reads and writes through the local environment's
// files part (D41), so it imports no Node file module.

import { dirname } from 'node:path';
import { localEnvironment } from '../env';
import type { Logger } from '../log';
import { writeFileAtomic } from '../tools/atomic-write';

/** The settings file's name in the app-data folder. */
export const UPDATE_SETTINGS_FILE_NAME = 'update-settings.json';

/** The default: the automatic check is on (G5). */
export const DEFAULT_AUTO_CHECK = true;

const FILE_VERSION = 1;

/** The fixed reasons a save can be refused for. The window shows a fixed text for each, never the input. */
export const UPDATE_SETTINGS_REASONS = {
  invalid: 'the setting is not valid; nothing was changed',
  save: 'the setting could not be saved; nothing was changed',
} as const;

export type UpdateSettingsResult = { ok: true } | { ok: false; reason: string };

export interface UpdateSettingsOptions {
  /** The file's full path, in the app-data folder. */
  filePath: string;
  logger: Logger;
  /** Called after each successful save, never after a refusal or on load. A throw is caught. */
  onChange?: (autoCheck: boolean) => void;
}

export interface UpdateSettingsStore {
  /** Reads the file once. Called at start; a bad file is set aside and the default is used. */
  load(): Promise<void>;
  /** The automatic check's switch now. */
  autoCheck(): boolean;
  /** Saves the switch. A value that is not a boolean is refused, and nothing changes. */
  setAutoCheck(value: unknown): Promise<UpdateSettingsResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNotFound(error: unknown): boolean {
  return isRecord(error) && error['code'] === 'ENOENT';
}

/** Creates the store over one file. Nothing is read or written until a call needs it. */
export function createUpdateSettingsStore(options: UpdateSettingsOptions): UpdateSettingsStore {
  const { filePath, logger } = options;
  let current = DEFAULT_AUTO_CHECK;

  // One write at a time, so each save starts from the state the last one left.
  let queue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  function changed(value: boolean): void {
    try {
      options.onChange?.(value);
    } catch {
      // The listener failing does not undo the save.
    }
  }

  /** Renames a bad file aside and uses the default. The log line gives a reason code only. */
  async function setAside(reason: string): Promise<void> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    current = DEFAULT_AUTO_CHECK;
    try {
      await localEnvironment().files.rename(filePath, `${filePath}.corrupt-${stamp}`);
      logger.error(
        `update settings: ${UPDATE_SETTINGS_FILE_NAME} is not valid (reason: ${reason}); it was set aside and the default is used`,
      );
    } catch {
      logger.error(
        `update settings: ${UPDATE_SETTINGS_FILE_NAME} is not valid (reason: ${reason}); setting it aside failed, so the default is used and the next save replaces it`,
      );
    }
  }

  async function loadOnce(): Promise<void> {
    let text: string;
    try {
      text = (await localEnvironment().files.readFile(filePath)).toString('utf8');
    } catch (error) {
      if (isNotFound(error)) {
        current = DEFAULT_AUTO_CHECK;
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
    if (!isRecord(parsed)) {
      await setAside('invalid-file');
      return;
    }
    if (parsed['version'] !== FILE_VERSION) {
      await setAside('version');
      return;
    }
    if (typeof parsed['autoCheck'] !== 'boolean') {
      await setAside('invalid-setting');
      return;
    }
    current = parsed['autoCheck'];
  }

  /** Writes the whole file. True only when it was written. */
  async function persist(value: boolean): Promise<boolean> {
    try {
      const files = localEnvironment().files;
      await files.mkdir(dirname(filePath), { recursive: true });
      const text = `${JSON.stringify({ version: FILE_VERSION, autoCheck: value }, null, 2)}\n`;
      const written = await writeFileAtomic(files, filePath, Buffer.from(text, 'utf8'));
      return written.ok;
    } catch {
      return false;
    }
  }

  return {
    load: () =>
      enqueue(async () => {
        await loadOnce();
      }),

    autoCheck: () => current,

    setAutoCheck: (value) =>
      enqueue(async (): Promise<UpdateSettingsResult> => {
        if (typeof value !== 'boolean') {
          return { ok: false, reason: UPDATE_SETTINGS_REASONS.invalid };
        }
        if (!(await persist(value))) {
          return { ok: false, reason: UPDATE_SETTINGS_REASONS.save };
        }
        const was = current;
        current = value;
        if (was !== value) changed(value);
        return { ok: true };
      }),
  };
}
