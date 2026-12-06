// The documents pane's reads and watch (p6-documents-pane, D57, AC3, AC8): src/main/workflow/feature-docs.ts. The reads
// run on temp folders through the local environment; the watch runs on a fake env.watch that records each watch and its
// callbacks, so the debounce, the re-arm after an error and the close are checked without the OS watcher.

import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import type { Environment, WatchHandle } from '../../src/main/env/types';
import { createFeatureDocsWatcher, readFeatureDocs } from '../../src/main/workflow/feature-docs';
import { MAX_SPEC_FILE_BYTES } from '../../src/main/workflow/spec-folders';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-feature-docs-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function put(relative: string, text: string): Promise<void> {
  const path = join(root, 'docs', 'specs', relative);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

const SPEC =
  '---\nstatus: draft\nticket:\n---\n\n## Goals\n\n- **G1:** a\n\n## Acceptance criteria\n\n- **AC1:** b\n';

describe('readFeatureDocs (AC8)', () => {
  it('reads the five documents with their text, and detects the node from the files', async () => {
    await put('p6-demo/PLAN.md', 'Status: approved\n');
    await put('p6-demo/SPECS.md', SPEC);
    await put('p6-demo/tasks.md', '- [x] **T1: A.**\n- [ ] **T2: B.**\n');
    await put('p6-demo/SUBTASK.md', '# Child\n');

    const docs = await readFeatureDocs(localEnvironment(), root, 'p6-demo', 'none');
    expect(docs).not.toBeNull();
    expect(docs?.node).toBe('spec-drafted');
    expect(docs?.planApproved).toBe(true);
    expect(docs?.ledgerRunning).toBe(false);
    expect(docs?.tasks).toEqual({ checked: 1, open: 1 });
    expect(docs?.files['PLAN.md']).toMatchObject({ state: 'present', truncated: false });
    expect(docs?.files['PLAN.md'].text).toBe('Status: approved\n');
    expect(docs?.files['SPECS.md'].text).toBe(SPEC);
    expect(docs?.files['SUBTASK.md'].text).toBe('# Child\n');
    expect(docs?.files['SUMMARY.md']).toMatchObject({ state: 'absent', text: null, mtimeMs: -1 });
    expect(docs?.files['tasks.md'].mtimeMs).toBeGreaterThan(0);
  });

  it('uses the approval to detect a locked node, and the ledger for a running build', async () => {
    await put('p6-demo/PLAN.md', 'Status: approved\n');
    await put('p6-demo/SPECS.md', SPEC);
    await put('p6-demo/tasks.md', '- [ ] **T1: A.**\n');
    await put('p6-demo/build-ledger.md', 'state: running\nphase: reviewing\ncurrent round: 1\n');
    const docs = await readFeatureDocs(localEnvironment(), root, 'p6-demo', 'approved');
    expect(docs?.node).toBe('reviewing');
    expect(docs?.ledgerRunning).toBe(true);
  });

  it('gives the build: the ledger with its rounds and pause, its text, the tasks and the live flag (D59)', async () => {
    await put('p6-demo/PLAN.md', 'Status: approved\n');
    await put('p6-demo/SPECS.md', SPEC);
    await put('p6-demo/tasks.md', '- [x] **T1: A.**\n- [ ] **T2: B.**\n');
    await put(
      'p6-demo/build-ledger.md',
      [
        'state: paused-for-revision',
        'revision: 1',
        'resume on approve: no',
        'current round: 1 of 3, in revision 1',
        'phase: implementing',
        'paused by: you',
        '',
        '## Revision 1, round 1 (ISSUES)',
        '',
        'No findings.',
        '',
      ].join('\n'),
    );
    const docs = await readFeatureDocs(localEnvironment(), root, 'p6-demo', 'approved', false);
    expect(docs?.build.live).toBe(false);
    expect(docs?.build.interrupted).toBe(true);
    expect(docs?.build.tasks).toEqual({ checked: 1, open: 1 });
    expect(docs?.build.ledgerText).toContain('paused by: you');
    expect(docs?.build.ledger).toMatchObject({
      state: 'paused-for-revision',
      limit: 3,
      pausedBy: 'you',
      rounds: [{ revision: 1, round: 1, verdict: 'ISSUES' }],
      outcome: null,
    });
    const live = await readFeatureDocs(localEnvironment(), root, 'p6-demo', 'approved', true);
    expect(live?.build).toMatchObject({ live: true, interrupted: false });
  });

  it('is not interrupted when the lock reads changed (a revision in progress), and takes the outcome from SUMMARY.md', async () => {
    await put('p6-demo/SPECS.md', SPEC);
    await put('p6-demo/build-ledger.md', 'state: paused-for-revision\nrevision: 2\nphase:\n');
    await put('p6-demo/SUMMARY.md', '# Summary: p6-demo\n\nOutcome: Stopped by the user\n');
    const changed = await readFeatureDocs(localEnvironment(), root, 'p6-demo', 'changed', false);
    expect(changed?.build.interrupted).toBe(false);
    expect(changed?.build.ledger.outcome).toBe('Stopped by the user');
  });

  it('gives the documents as absent, at idle, for a folder with none of the files', async () => {
    await mkdir(join(root, 'docs', 'specs', 'p6-empty'), { recursive: true });
    const docs = await readFeatureDocs(localEnvironment(), root, 'p6-empty');
    expect(docs?.node).toBe('idle');
    expect(Object.values(docs?.files ?? {}).every((file) => file.state === 'absent')).toBe(true);
  });

  it('is null for a bad slug, and for a missing docs/specs or feature folder', async () => {
    const env = localEnvironment();
    expect(await readFeatureDocs(env, root, 'Not_A_Slug')).toBeNull();
    expect(await readFeatureDocs(env, root, '../escape')).toBeNull();
    expect(await readFeatureDocs(env, root, 'p6-missing')).toBeNull();
    await mkdir(join(root, 'docs', 'specs'), { recursive: true });
    expect(await readFeatureDocs(env, root, 'p6-missing')).toBeNull();
  });

  it('is null for a feature folder that is a junction or symbolic link', async () => {
    const target = join(root, 'elsewhere');
    await mkdir(target, { recursive: true });
    await put('p6-target/PLAN.md', 'Status: draft\n');
    await mkdir(join(root, 'docs', 'specs'), { recursive: true });
    // A directory junction needs no privilege on Windows; a symbolic link needs it there.
    await symlink(
      join(root, 'docs', 'specs', 'p6-target'),
      join(root, 'docs', 'specs', 'p6-link'),
      'junction',
    );
    expect(await readFeatureDocs(localEnvironment(), root, 'p6-link')).toBeNull();
  });

  it('caps a longer file at MAX_SPEC_FILE_BYTES and marks it truncated', async () => {
    await put('p6-big/PLAN.md', 'Status: draft\n' + 'x'.repeat(MAX_SPEC_FILE_BYTES + 100));
    const docs = await readFeatureDocs(localEnvironment(), root, 'p6-big');
    expect(docs?.files['PLAN.md'].truncated).toBe(true);
    expect(docs?.files['PLAN.md'].text?.length).toBe(MAX_SPEC_FILE_BYTES);
  });
});

/** A fake watch part: each watchDir call is recorded with its callbacks, and its close is counted. */
function fakeEnvironment(): {
  env: Environment;
  watches: {
    path: string;
    onEvent: () => void;
    onError: (error: Error) => void;
    closed: boolean;
  }[];
} {
  const base = localEnvironment();
  const watches: {
    path: string;
    onEvent: () => void;
    onError: (error: Error) => void;
    closed: boolean;
  }[] = [];
  const env: Environment = {
    ...base,
    watch: {
      watchDir(path, onEvent, onError): WatchHandle {
        const entry = { path, onEvent: () => onEvent('change', null), onError, closed: false };
        watches.push(entry);
        return {
          close(): void {
            entry.closed = true;
          },
        };
      },
    },
  };
  return { env, watches };
}

/** Resolves once `count` calls have been made, or rejects after `ms`. */
function callsOf(count: () => number, ms = 2000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = (): void => {
      if (count() >= 1) resolve();
      else if (Date.now() - started > ms) reject(new Error('timed out'));
      else setTimeout(tick, 5);
    };
    tick();
  });
}

describe('createFeatureDocsWatcher (AC3)', () => {
  it('watches docs/specs and the feature folder, and debounces a burst into one callback', async () => {
    await mkdir(join(root, 'docs', 'specs', 'p6-demo'), { recursive: true });
    const { env, watches } = fakeEnvironment();
    let changes = 0;
    const watcher = createFeatureDocsWatcher({
      env,
      root,
      feature: 'p6-demo',
      debounceMs: 30,
      onChange: () => {
        changes += 1;
      },
    });
    await watcher.refresh();
    expect(watches.map((entry) => entry.path)).toEqual([
      join(root, 'docs', 'specs'),
      join(root, 'docs', 'specs', 'p6-demo'),
    ]);
    watches[1]?.onEvent();
    watches[1]?.onEvent();
    watches[0]?.onEvent();
    await callsOf(() => changes);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(changes).toBe(1);
    watcher.close();
  });

  it('re-arms a watch that errored on the next refresh, and does not call back on refresh', async () => {
    await mkdir(join(root, 'docs', 'specs', 'p6-demo'), { recursive: true });
    const { env, watches } = fakeEnvironment();
    let changes = 0;
    const watcher = createFeatureDocsWatcher({
      env,
      root,
      feature: 'p6-demo',
      debounceMs: 10,
      onChange: () => {
        changes += 1;
      },
    });
    await watcher.refresh();
    const folder = watches[1];
    folder?.onError(new Error('gone'));
    await watcher.refresh();
    const rearmed = watches.filter(
      (entry) => entry.path === join(root, 'docs', 'specs', 'p6-demo'),
    );
    expect(rearmed).toHaveLength(2);
    expect(changes).toBe(0);
    watcher.close();
  });

  it('stops every watch on close, and no callback fires after it', async () => {
    await mkdir(join(root, 'docs', 'specs', 'p6-demo'), { recursive: true });
    const { env, watches } = fakeEnvironment();
    let changes = 0;
    const watcher = createFeatureDocsWatcher({
      env,
      root,
      feature: 'p6-demo',
      debounceMs: 10,
      onChange: () => {
        changes += 1;
      },
    });
    await watcher.refresh();
    watches[1]?.onEvent();
    watcher.close();
    expect(watches.every((entry) => entry.closed)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(changes).toBe(0);
  });

  it('watches only docs/specs while the feature folder is missing, and adds it once it appears', async () => {
    await mkdir(join(root, 'docs', 'specs'), { recursive: true });
    const { env, watches } = fakeEnvironment();
    const watcher = createFeatureDocsWatcher({
      env,
      root,
      feature: 'p6-later',
      debounceMs: 10,
      onChange: () => undefined,
    });
    await watcher.refresh();
    expect(watches.map((entry) => entry.path)).toEqual([join(root, 'docs', 'specs')]);
    await mkdir(join(root, 'docs', 'specs', 'p6-later'), { recursive: true });
    await watcher.refresh();
    expect(watches.map((entry) => entry.path)).toContain(join(root, 'docs', 'specs', 'p6-later'));
    watcher.close();
  });
});
