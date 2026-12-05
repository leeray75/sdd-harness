import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listSpecFiles } from '../../src/main/chat/spec-files';
import type { DirEntryInfo, Environment } from '../../src/main/env/types';
import { MAX_SPEC_FILES } from '../../src/shared/start-flow';
import { READ_ONLY_TEXT } from '../../src/shared/workspace-sidebar';

// The project's Markdown file list (p5-new-feature-flow, D55, Design §5): a fake environment with a readdir-only
// tree, so the limits, the skips, the sort, the truncation and an unreadable folder are checked without a disk.

const ROOT = '/proj';

interface Node {
  name: string;
  kind: 'file' | 'dir' | 'link';
}

const file = (name: string): Node => ({ name, kind: 'file' });
const dir = (name: string): Node => ({ name, kind: 'dir' });
const link = (name: string): Node => ({ name, kind: 'link' });

function entryOf(node: Node): DirEntryInfo {
  return {
    name: node.name,
    isFile: () => node.kind === 'file',
    isDirectory: () => node.kind === 'dir',
    isSymbolicLink: () => node.kind === 'link',
  };
}

interface Tree {
  /** The entries of each folder, by its path relative to the root ('' is the root). */
  folders: Record<string, Node[]>;
  /** Folders that cannot be read. */
  unreadable?: string[];
  /** The git-ignored entries, relative to the root; null when git does not answer. */
  ignored?: string[] | null;
  reachable?: boolean;
}

/** A fake environment over the tree: readdir, the ignored entries and the connection state only. */
function fakeEnv(tree: Tree): Environment {
  const readdir = async (path: string): Promise<DirEntryInfo[]> => {
    const rel = path === ROOT ? '' : path.slice(ROOT.length + 1);
    if (tree.unreadable?.includes(rel)) throw new Error('EACCES');
    const nodes = tree.folders[rel];
    if (nodes === undefined) throw new Error('ENOENT');
    return nodes.map(entryOf);
  };
  return {
    connection: { state: () => (tree.reachable === false ? 'unreachable' : 'connected') },
    path: { join: (...parts: string[]) => posix.join(...parts) },
    files: { readdir },
    git: {
      ignoredEntries: async () =>
        tree.ignored === undefined || tree.ignored === null ? null : new Set(tree.ignored),
    },
  } as unknown as Environment;
}

describe('listSpecFiles', () => {
  it('lists the Markdown files, sorted, from the root and the folders, and nothing else', async () => {
    const env = fakeEnv({
      folders: {
        '': [file('zeta.md'), file('notes.txt'), dir('b'), dir('a'), file('Alpha.MD')],
        a: [file('one.md')],
        b: [file('two.md')],
      },
    });
    const result = await listSpecFiles(env, ROOT);
    expect(result).toEqual({
      ok: true,
      files: ['Alpha.MD', 'a/one.md', 'b/two.md', 'zeta.md'],
      truncated: false,
    });
  });

  it('skips .git, node_modules, docs/specs, symbolic links and git-ignored entries', async () => {
    const env = fakeEnv({
      folders: {
        '': [
          dir('.git'),
          dir('node_modules'),
          dir('docs'),
          dir('build'),
          link('linked.md'),
          file('ignored.md'),
          file('kept.md'),
        ],
        docs: [dir('specs')],
        'docs/specs': [file('x.md')],
        '.git': [file('HEAD.md')],
        node_modules: [file('pkg.md')],
        build: [file('out.md')],
      },
      ignored: ['ignored.md', 'build/'],
    });
    const result = await listSpecFiles(env, ROOT);
    expect(result).toEqual({ ok: true, files: ['kept.md'], truncated: false });
  });

  it('reads the ignored list as none when git does not answer', async () => {
    const env = fakeEnv({ folders: { '': [file('a.md')] }, ignored: null });
    expect(await listSpecFiles(env, ROOT)).toEqual({ ok: true, files: ['a.md'], truncated: false });
  });

  it('reads at most six levels deep: a file in a level-6 folder is listed, one in level 7 is not', async () => {
    // Folder i (0-based) is at level i + 1 and holds its own file and the next folder down. The root is level 0.
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const folders: Record<string, Node[]> = { '': [dir('a')] };
    names.forEach((name, at) => {
      const path = names.slice(0, at + 1).join('/');
      const child = names[at + 1];
      folders[path] = [file(`${name}.md`), ...(child === undefined ? [] : [dir(child)])];
    });
    // Level 6 is 'a/b/c/d/e/f', whose file is listed. Level 7 is 'a/b/c/d/e/f/g', which is not read.
    const env = fakeEnv({ folders });
    const result = await listSpecFiles(env, ROOT);
    if (!result.ok) throw new Error('the list should be read');
    expect(result.files).toContain('a/b/c/d/e/f/f.md');
    expect(result.files.some((path) => path.includes('/g.md'))).toBe(false);
  });

  it('stops at 200 files and says it was truncated; exactly 200 is not truncated', async () => {
    const many = Array.from({ length: MAX_SPEC_FILES + 5 }, (_, at) =>
      file(`f${String(at).padStart(3, '0')}.md`),
    );
    const over = await listSpecFiles(fakeEnv({ folders: { '': many } }), ROOT);
    if (!over.ok) throw new Error('the list should be read');
    expect(over.files).toHaveLength(MAX_SPEC_FILES);
    expect(over.truncated).toBe(true);

    const exact = await listSpecFiles(
      fakeEnv({ folders: { '': many.slice(0, MAX_SPEC_FILES) } }),
      ROOT,
    );
    if (!exact.ok) throw new Error('the list should be read');
    expect(exact.files).toHaveLength(MAX_SPEC_FILES);
    expect(exact.truncated).toBe(false);
  });

  it('skips a folder that cannot be read and keeps the rest', async () => {
    const env = fakeEnv({
      folders: {
        '': [dir('locked'), dir('open'), file('top.md')],
        open: [file('inside.md')],
        locked: [file('hidden.md')],
      },
      unreadable: ['locked'],
    });
    const result = await listSpecFiles(env, ROOT);
    expect(result).toEqual({ ok: true, files: ['open/inside.md', 'top.md'], truncated: false });
  });

  it('gives the read-only reason for an unreachable project or one with no environment', async () => {
    const unreachable = await listSpecFiles(
      fakeEnv({ folders: { '': [] }, reachable: false }),
      ROOT,
    );
    expect(unreachable).toEqual({ ok: false, reason: READ_ONLY_TEXT });
    expect(await listSpecFiles(null, ROOT)).toEqual({ ok: false, reason: READ_ONLY_TEXT });
    expect(await listSpecFiles(fakeEnv({ folders: { '': [] } }), null)).toEqual({
      ok: false,
      reason: READ_ONLY_TEXT,
    });
  });
});
