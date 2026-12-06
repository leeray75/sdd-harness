// The documents read's ship facts (p6-review-and-ship, D60): readFeatureDocs gives `ship` only at build-done and
// closed, read through the environment with the local git reads. The folder is not a repository, so the git fields are
// null and the proposed message comes from the feature's own files.

import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import { readFeatureDocs } from '../../src/main/workflow/feature-docs';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-feature-docs-ship-'));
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
  '---\nstatus: approved\nticket:\n---\n\n## Goals\n\n- **G1:** a\n\n## Acceptance criteria\n\n- **AC1:** b\n';

const SUMMARY =
  '# Summary: p6-demo\n\nOutcome: Clean\n\n## Git state\n\n' +
  'uncommitted; the app commits after the result is approved\n';

describe('readFeatureDocs: the ship facts (D60)', () => {
  it('gives null ship before build-done', async () => {
    await put('p6-demo/PLAN.md', 'Status: approved\n');
    await put('p6-demo/SPECS.md', SPEC);
    await put('p6-demo/tasks.md', '- [x] **T1: A.**\n');
    const docs = await readFeatureDocs(localEnvironment(), root, 'p6-demo', 'approved');
    expect(docs?.node).not.toBe('build-done');
    expect(docs?.ship).toBeNull();
  });

  it('reads the ship facts at build-done, with the proposed message and no git state', async () => {
    await put('p6-demo/PLAN.md', 'Status: approved\n');
    await put('p6-demo/SPECS.md', SPEC);
    await put('p6-demo/tasks.md', '- [x] **T1: A.**\n');
    await put('p6-demo/SUMMARY.md', SUMMARY);
    await put(
      'p6-demo/build-ledger.md',
      'state: done\nrevision: 1\ncurrent round: 1 of 3, in revision 1\nphase: \n',
    );
    const docs = await readFeatureDocs(localEnvironment(), root, 'p6-demo', 'approved');
    expect(docs?.node).toBe('build-done');
    expect(docs?.ship).toEqual({
      approved: false,
      pushed: null,
      commit: null,
      branch: null,
      proposedMessage: 'p6-demo',
    });
  });
});
