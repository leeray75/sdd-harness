import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Logger } from '../../src/main/log';
import { createPilotStore, PILOT_FILE_NAME, type PilotStore } from '../../src/main/pilot/store';
import type { PilotEvent } from '../../src/shared/pilot-metrics';

// The pilot record store (p9-pilot-metrics, AC1). Each check runs on a temp folder and reads the file back.

const PROJECT = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const NOW = Date.parse('2026-12-18T12:00:00Z');

let base: string;
let file: string;
let lines: string[];
let changes: number;
let logger: Logger;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'pilot-store-'));
  file = join(base, PILOT_FILE_NAME);
  lines = [];
  changes = 0;
  logger = { info: (m) => lines.push(m), error: (m) => lines.push(m) };
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function makeStore(path = file): PilotStore {
  return createPilotStore({
    filePath: path,
    logger,
    now: () => NOW,
    onChange: () => {
      changes += 1;
    },
  });
}

describe('pilot record store', () => {
  it('reads a missing file as empty', async () => {
    const store = makeStore();
    await store.load();
    expect(store.record()).toEqual({ baselineHours: null, events: [] });
  });

  it('saves events and the baseline, and reads them back after a reload', async () => {
    const store = makeStore();
    await store.load();
    const start: PilotEvent = { kind: 'start', at: NOW - 1000 };
    const refusal: PilotEvent = {
      kind: 'refused',
      at: NOW - 500,
      job: 'writer',
      tool: 'run_command',
    };
    expect(await store.addEvent(start)).toBe(true);
    expect(await store.addEvent(refusal)).toBe(true);
    expect(await store.saveBaseline(6.5)).toBe(true);
    expect(changes).toBe(3);

    const again = makeStore();
    await again.load();
    expect(again.record()).toEqual({ baselineHours: 6.5, events: [start, refusal] });
    const text = readFileSync(file, 'utf8');
    expect(text).toContain('"version": 1');
  });

  it('does not save a once-only event twice', async () => {
    const store = makeStore();
    await store.load();
    await store.addEvent({ kind: 'start', at: NOW - 3000 });
    await store.addEvent({ kind: 'start', at: NOW - 2000 });
    await store.addEvent({ kind: 'spec-ready', at: NOW - 1000, project: PROJECT, feature: 'p9-a' });
    await store.addEvent({ kind: 'spec-ready', at: NOW, project: PROJECT, feature: 'p9-a' });
    await store.addEvent({ kind: 'spec-ready', at: NOW, project: PROJECT, feature: 'p9-b' });
    expect(store.record().events.map((event) => event.kind)).toEqual([
      'start',
      'spec-ready',
      'spec-ready',
    ]);
    expect(changes).toBe(3);
  });

  it('clears the baseline with null', async () => {
    const store = makeStore();
    await store.load();
    await store.saveBaseline(4);
    await store.saveBaseline(null);
    expect(store.record().baselineHours).toBeNull();
  });

  it('sets a bad file aside, logs a reason code only, and starts empty', async () => {
    writeFileSync(file, '{ not json');
    const store = makeStore();
    await store.load();
    expect(store.record()).toEqual({ baselineHours: null, events: [] });
    expect(readdirSync(base).some((name) => name.startsWith(`${PILOT_FILE_NAME}.corrupt-`))).toBe(
      true,
    );
    expect(lines.join('\n')).toContain('reason: not-json');
  });

  it('drops entries older than 13 months on load', async () => {
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        baselineHours: null,
        events: [
          { kind: 'start', at: Date.parse('2025-10-01T00:00:00Z') },
          { kind: 'start', at: NOW - 1000 },
        ],
      }),
    );
    const store = makeStore();
    await store.load();
    expect(store.record().events).toEqual([{ kind: 'start', at: NOW - 1000 }]);
  });

  it('changes nothing in memory when the save fails', async () => {
    // The parent of the file is a file, so the folder cannot be made and the save is refused.
    const blocker = join(base, 'blocker');
    writeFileSync(blocker, 'x');
    const store = makeStore(join(blocker, PILOT_FILE_NAME));
    await store.load();
    expect(await store.addEvent({ kind: 'start', at: NOW })).toBe(false);
    expect(await store.saveBaseline(3)).toBe(false);
    expect(store.record()).toEqual({ baselineHours: null, events: [] });
    expect(changes).toBe(0);
  });
});
