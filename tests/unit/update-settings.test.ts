import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Logger } from '../../src/main/log';
import {
  createUpdateSettingsStore,
  UPDATE_SETTINGS_FILE_NAME,
  UPDATE_SETTINGS_REASONS,
  type UpdateSettingsStore,
} from '../../src/main/update/settings';

// The update settings store (p9-auto-update, G5, AC4). Each check runs on a temp folder and reads the file back.

let base: string;
let file: string;
let lines: string[];
let logger: Logger;
let changes: boolean[];

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'update-settings-'));
  file = join(base, UPDATE_SETTINGS_FILE_NAME);
  lines = [];
  changes = [];
  logger = { info: (m) => lines.push(m), error: (m) => lines.push(m) };
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function makeStore(path = file): UpdateSettingsStore {
  return createUpdateSettingsStore({
    filePath: path,
    logger,
    onChange: (value) => {
      changes.push(value);
    },
  });
}

async function loaded(path = file): Promise<UpdateSettingsStore> {
  const store = makeStore(path);
  await store.load();
  return store;
}

describe('the update settings file (AC4)', () => {
  it('reads a missing file as the default, with the check on', async () => {
    const store = await loaded();
    expect(store.autoCheck()).toBe(true);
    expect(lines).toEqual([]);
  });

  it('saves the switch as { version: 1, autoCheck } and reads it back', async () => {
    const store = await loaded();
    expect(await store.setAutoCheck(false)).toEqual({ ok: true });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ version: 1, autoCheck: false });
    expect(store.autoCheck()).toBe(false);

    const again = await loaded();
    expect(again.autoCheck()).toBe(false);
  });

  it('calls the change listener only when the value changes', async () => {
    const store = await loaded();
    await store.setAutoCheck(true);
    expect(changes).toEqual([]);
    await store.setAutoCheck(false);
    await store.setAutoCheck(true);
    expect(changes).toEqual([false, true]);
  });

  it('refuses a value that is not a boolean, and changes nothing', async () => {
    const store = await loaded();
    for (const bad of ['false', 0, 1, null, undefined, {}]) {
      expect(await store.setAutoCheck(bad)).toEqual({
        ok: false,
        reason: UPDATE_SETTINGS_REASONS.invalid,
      });
    }
    expect(store.autoCheck()).toBe(true);
    expect(changes).toEqual([]);
  });

  it('refuses a save that cannot be written, and changes nothing', async () => {
    // The folder's parent is a file, so the folder cannot be created and the save fails.
    const blocker = join(base, 'blocker');
    writeFileSync(blocker, 'not a folder');
    const store = await loaded(join(blocker, UPDATE_SETTINGS_FILE_NAME));
    expect(await store.setAutoCheck(false)).toEqual({
      ok: false,
      reason: UPDATE_SETTINGS_REASONS.save,
    });
    expect(store.autoCheck()).toBe(true);
    expect(changes).toEqual([]);
  });

  it('sets a bad file aside and uses the default', async () => {
    writeFileSync(file, '{ not json');
    const store = await loaded();
    expect(store.autoCheck()).toBe(true);
    const names = readdirSync(base);
    expect(names.some((name) => /^update-settings\.json\.corrupt-/.test(name))).toBe(true);
    expect(names).not.toContain(UPDATE_SETTINGS_FILE_NAME);
    expect(lines.join('\n')).toMatch(/reason: not-json/);
  });

  it('treats a file with the wrong shape or version as bad', async () => {
    const cases: Array<[string, string]> = [
      ['[]', 'invalid-file'],
      [JSON.stringify({ version: 2, autoCheck: false }), 'version'],
      [JSON.stringify({ version: 1 }), 'invalid-setting'],
      [JSON.stringify({ version: 1, autoCheck: 'no' }), 'invalid-setting'],
    ];
    for (const [text, reason] of cases) {
      writeFileSync(file, text);
      lines = [];
      const store = await loaded();
      expect(store.autoCheck(), text).toBe(true);
      expect(lines.join('\n'), text).toMatch(new RegExp(`reason: ${reason}`));
      rmSync(file, { force: true });
      for (const name of readdirSync(base)) {
        if (name.includes('.corrupt-')) rmSync(join(base, name), { force: true });
      }
    }
  });

  it('reads a saved false as false and keeps it across loads', async () => {
    writeFileSync(file, JSON.stringify({ version: 1, autoCheck: false }));
    const store = await loaded();
    expect(store.autoCheck()).toBe(false);
  });
});
