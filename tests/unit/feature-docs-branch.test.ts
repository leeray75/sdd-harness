// The branch in the documents read (p7-tasks-panel, revision 1, T9): src/main/workflow/feature-docs.ts reads the project's
// current branch at every node through the environment's git part. The branch is checked with a fake git part (a branch, a
// detached HEAD, a failed read and a thrown read), and with the real local environment on a folder that is not a repository.

import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import type { Environment, GitPart } from '../../src/main/env/types';
import { currentBranchOf, readFeatureDocs } from '../../src/main/workflow/feature-docs';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-feature-branch-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function put(relative: string, text: string): Promise<void> {
  const path = join(root, 'docs', 'specs', relative);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

/** The local environment, with its git part replaced by the given currentBranch. */
function withBranch(read: GitPart['currentBranch']): Environment {
  const base = localEnvironment();
  return { ...base, git: { ...base.git, currentBranch: read } };
}

describe('the branch in the documents read (T9)', () => {
  it('gives the branch HEAD names, at a node that is not a build (the spec is only drafted)', async () => {
    await put('p7-demo/SPECS.md', '---\nstatus: draft\nticket:\n---\n\n# Spec\n');
    const env = withBranch(async () => ({ ok: true, value: { branch: 'feature/p7-demo' } }));
    const docs = await readFeatureDocs(env, root, 'p7-demo', 'none');
    expect(docs?.node).toBe('spec-drafted');
    expect(docs?.branch).toBe('feature/p7-demo');
  });

  it('gives the branch while a build runs, too', async () => {
    await put('p7-demo/PLAN.md', 'Status: approved\n');
    await put('p7-demo/SPECS.md', '---\nstatus: approved\nticket:\n---\n\n# Spec\n');
    await put('p7-demo/tasks.md', '- [ ] **T1: A.**\n');
    await put('p7-demo/build-ledger.md', 'state: running\nrevision: 1\nphase: implementing\n');
    const env = withBranch(async () => ({ ok: true, value: { branch: 'feature/p7-demo' } }));
    const docs = await readFeatureDocs(env, root, 'p7-demo', 'approved', true);
    expect(docs?.ledgerRunning).toBe(true);
    expect(docs?.branch).toBe('feature/p7-demo');
  });

  it('gives no branch when HEAD is detached', async () => {
    await put('p7-demo/SPECS.md', '# Spec\n');
    const env = withBranch(async () => ({ ok: true, value: { detached: true } }));
    const docs = await readFeatureDocs(env, root, 'p7-demo', 'none');
    expect(docs?.branch).toBeNull();
  });

  it('gives no branch when git fails, and the documents are still read', async () => {
    await put('p7-demo/SPECS.md', '# Spec\n');
    const env = withBranch(async () => ({ ok: false, code: 'failed' }));
    const docs = await readFeatureDocs(env, root, 'p7-demo', 'none');
    expect(docs?.branch).toBeNull();
    expect(docs?.files['SPECS.md'].state).toBe('present');
  });

  it('gives no branch when the git read throws', async () => {
    await put('p7-demo/SPECS.md', '# Spec\n');
    const env = withBranch(async () => {
      throw new Error('boom');
    });
    const docs = await readFeatureDocs(env, root, 'p7-demo', 'none');
    expect(docs?.branch).toBeNull();
  });

  it('gives no branch in a folder that is not a repository, through the real local environment', async () => {
    await put('p7-demo/SPECS.md', '# Spec\n');
    const docs = await readFeatureDocs(localEnvironment(), root, 'p7-demo', 'none');
    expect(docs).not.toBeNull();
    expect(docs?.branch).toBeNull();
  });

  it('currentBranchOf reads the same value and never throws', async () => {
    expect(
      await currentBranchOf(
        withBranch(async () => ({ ok: true, value: { branch: 'main' } })),
        root,
      ),
    ).toBe('main');
    expect(
      await currentBranchOf(
        withBranch(async () => ({ ok: false, code: 'not-a-repo' })),
        root,
      ),
    ).toBeNull();
  });
});
