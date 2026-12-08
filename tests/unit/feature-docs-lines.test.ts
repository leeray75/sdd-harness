// The line counts in the documents read (p7-rounds-agents-issues, G5): src/main/workflow/feature-docs.ts calls the
// environment's diffStat at the build, review and done nodes only, and returns its counts as FeatureDocs.lineCounts. A failed
// or thrown read gives null. The read is checked with a stub git part on the real local environment's folder.

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import type { Environment, GitPart } from '../../src/main/env/types';
import { lineCountsOf, readFeatureDocs } from '../../src/main/workflow/feature-docs';
import type { LineCount } from '../../src/shared/bridge';
import type { PathId } from '../../src/shared/workflow';

const COUNTS: LineCount[] = [{ path: 'src/a.ts', added: 2, removed: 1, binary: false }];

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-feature-lines-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function put(relative: string, text: string): Promise<void> {
  const path = join(root, 'docs', 'specs', relative);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

/** The local environment, with its diffStat replaced; `calls` counts the reads. */
function withDiffStat(read: GitPart['diffStat'], calls: string[]): Environment {
  const base = localEnvironment();
  return {
    ...base,
    git: {
      ...base.git,
      diffStat: (folder: string) => {
        calls.push(folder);
        return read(folder);
      },
    },
  };
}

const OK: GitPart['diffStat'] = async () => ({ ok: true, value: COUNTS });

describe('lineCountsOf: the node rule (G5)', () => {
  it('reads the counts at the build, review and done nodes only', async () => {
    const nodes: PathId[] = [
      'idle',
      'planning',
      'plan-approved',
      'spec-drafted',
      'spec-approved',
      'spec-changed',
      'implementing',
      'reviewing',
      'paused',
      'build-done',
      'closed',
    ];
    for (const node of nodes) {
      const calls: string[] = [];
      const counts = await lineCountsOf(withDiffStat(OK, calls), root, node);
      const reads = ['implementing', 'reviewing', 'build-done'].includes(node);
      expect(calls.length, node).toBe(reads ? 1 : 0);
      expect(counts, node).toEqual(reads ? COUNTS : null);
    }
  });

  it('gives null when the read fails, and when it throws', async () => {
    const failed = await lineCountsOf(
      withDiffStat(async () => ({ ok: false, code: 'failed' }), []),
      root,
      'reviewing',
    );
    expect(failed).toBeNull();
    const thrown = await lineCountsOf(
      withDiffStat(async () => {
        throw new Error('boom');
      }, []),
      root,
      'build-done',
    );
    expect(thrown).toBeNull();
  });
});

describe('readFeatureDocs: lineCounts (G5)', () => {
  it('carries the counts at the implementing node, and null at the spec-approved node', async () => {
    await put('p7-lines/PLAN.md', '# Plan: p7-lines\nStatus: approved\nDate: 2026-12-07\n');
    await put('p7-lines/SPECS.md', '---\nstatus: approved\nticket:\n---\n\n# Spec\n');
    await put(
      'p7-lines/build-ledger.md',
      'state: running\nrevision: 0\ncurrent round: 0 of 3, in revision 0\nphase: implementing\n',
    );
    const calls: string[] = [];
    const docs = await readFeatureDocs(withDiffStat(OK, calls), root, 'p7-lines', 'approved');
    expect(docs?.node).toBe('implementing');
    expect(docs?.lineCounts).toEqual(COUNTS);
    expect(calls).toHaveLength(1);
  });

  it('gives null lineCounts and makes no read at a node that is not a build node', async () => {
    await put('p7-early/PLAN.md', '# Plan: p7-early\nStatus: approved\nDate: 2026-12-07\n');
    await put('p7-early/SPECS.md', '---\nstatus: approved\nticket:\n---\n\n# Spec\n');
    const calls: string[] = [];
    const docs = await readFeatureDocs(withDiffStat(OK, calls), root, 'p7-early', 'approved');
    expect(docs?.node).toBe('spec-approved');
    expect(docs?.lineCounts).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
