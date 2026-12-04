// The project store's tracker repository (p5-tracker-read, D54): the optional tracker.repo on a project, its
// load (a bad one is dropped, the project kept), setTrackerRepo, and the file staying version 1. A real store
// in a temp folder; the logger is a fake that records kinds only.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createProjectStore, type ProjectStore } from '../../src/main/projects/store';
import { DEFAULT_RULES } from '../../src/shared/project-rules';
import { TRACKER_TEXTS } from '../../src/shared/tracker';

const ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '33333333-3333-4333-8333-333333333333';

let dir: string;
let file: string;
let logs: string[];

function store(): ProjectStore {
  return createProjectStore({
    filePath: file,
    newId: () => OTHER_ID,
    now: () => new Date('2026-12-04T10:00:00Z'),
    platform: 'linux',
    logger: {
      info: (message) => logs.push(message),
      error: (message) => logs.push(message),
    },
  });
}

/** One stored project, with the root folder that exists in the temp dir. */
function entry(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: ID,
    name: 'Widgets',
    environment: { kind: 'local' },
    root: dir,
    rules: DEFAULT_RULES,
    ...extra,
  };
}

function writeStore(projects: Record<string, unknown>[]): void {
  writeFileSync(file, JSON.stringify({ version: 1, projects }, null, 2));
}

function onDisk(): { version: number; projects: Record<string, unknown>[] } {
  return JSON.parse(readFileSync(file, 'utf8')) as {
    version: number;
    projects: Record<string, unknown>[];
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tracker-store-'));
  mkdirSync(join(dir, 'repo'));
  file = join(dir, 'projects.json');
  logs = [];
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('setTrackerRepo', () => {
  it('saves the canonical owner/name, keeps version 1, and clears it with null', async () => {
    writeStore([entry()]);
    const s = store();
    await s.load();
    const set = await s.setTrackerRepo(ID, ' Acme/Gadgets ');
    expect(set.ok).toBe(true);
    expect(s.get(ID)?.tracker).toEqual({ repo: 'Acme/Gadgets' });
    expect(onDisk().version).toBe(1);
    expect(onDisk().projects[0]?.['tracker']).toEqual({ repo: 'Acme/Gadgets' });

    const cleared = await s.setTrackerRepo(ID, null);
    expect(cleared.ok).toBe(true);
    expect(s.get(ID)?.tracker).toBeUndefined();
    expect(onDisk().projects[0]?.['tracker']).toBeUndefined();
  });

  it('refuses a repo that is not owner/name, and changes nothing', async () => {
    writeStore([entry()]);
    const s = store();
    await s.load();
    const before = readFileSync(file, 'utf8');
    const refused = await s.setTrackerRepo(ID, 'acme/widgets/extra');
    expect(refused).toEqual({ ok: false, reason: TRACKER_TEXTS.badRepoText });
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(s.get(ID)?.tracker).toBeUndefined();
  });

  it('refuses an unknown project with the store reason', async () => {
    const s = store();
    await s.load();
    const result = await s.setTrackerRepo(ID, 'acme/widgets');
    expect(result.ok).toBe(false);
  });
});

describe('load of tracker.repo', () => {
  it('keeps a valid repository', async () => {
    writeStore([entry({ tracker: { repo: 'acme/widgets' } })]);
    const s = store();
    await s.load();
    expect(s.get(ID)?.tracker).toEqual({ repo: 'acme/widgets' });
    expect(logs).toHaveLength(0);
  });

  it('drops a bad repository, keeps the project, and logs the kind only', async () => {
    const bad: unknown[] = [
      { repo: 'not a repo' },
      { repo: 'acme/widgets', extra: 1 },
      { repo: 'Acme/Widgets/x' },
      'acme/widgets',
      null,
    ];
    for (const tracker of bad) {
      writeStore([entry({ tracker })]);
      logs = [];
      const s = store();
      await s.load();
      expect(s.get(ID)?.name).toBe('Widgets');
      expect(s.get(ID)?.tracker).toBeUndefined();
      expect(logs).toHaveLength(1);
      expect(logs[0]).not.toContain('not a repo');
      expect(logs[0]).not.toContain('acme');
    }
  });

  it('returns a copy, so a caller cannot change the stored repository', async () => {
    writeStore([entry({ tracker: { repo: 'acme/widgets' } })]);
    const s = store();
    await s.load();
    const copy = s.get(ID);
    if (copy?.tracker) copy.tracker.repo = 'evil/repo';
    expect(s.get(ID)?.tracker).toEqual({ repo: 'acme/widgets' });
  });
});
