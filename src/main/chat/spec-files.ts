// The project's Markdown file list for "I already have a spec" (p5-new-feature-flow, D55, Design §5). It walks the project
// through its environment with readdir only: breadth first, sorted by name, skipping `.git`, `node_modules`, `docs/specs`,
// the git-ignored entries and symbolic links, and reading at most MAX_SPEC_FILE_DEPTH levels deep (the root is level 0).
// It returns the relative POSIX paths of the `.md` files, at most MAX_SPEC_FILES, sorted. Main only; the environment is
// the only way it reaches a project (D41), and no path or name is logged here.

import type { DirEntryInfo, Environment } from '../env/types';
import {
  MAX_SPEC_FILES,
  MAX_SPEC_FILE_DEPTH,
  SKIPPED_DIRS,
  type SpecFileList,
} from '../../shared/start-flow';
import { READ_ONLY_TEXT } from '../../shared/workspace-sidebar';

/** A folder to read: its path relative to the root ('' for the root) and its level. */
interface Folder {
  rel: string;
  level: number;
}

/** True for a Markdown file name, in any case (as isSpecImportPath checks it). */
function isMarkdown(name: string): boolean {
  return name.toLowerCase().endsWith('.md');
}

/** The folder's entries, sorted by name. A folder that cannot be read gives null and is skipped. */
async function entriesOf(env: Environment, path: string): Promise<DirEntryInfo[] | null> {
  try {
    const entries = await env.files.readdir(path);
    return [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  } catch {
    return null;
  }
}

/**
 * Lists the Markdown files of the project at `root`. `env` is null for a project with no environment, and an
 * unreachable one gives the read-only reason with no list. Otherwise the answer holds the files found in breadth-first
 * order, up to MAX_SPEC_FILES, then sorted; `truncated` is true when a file was left out because of the limit.
 */
export async function listSpecFiles(
  env: Environment | null,
  root: string | null,
): Promise<SpecFileList> {
  if (env === null || root === null || env.connection.state() === 'unreachable') {
    return { ok: false, reason: READ_ONLY_TEXT };
  }
  let ignored: Set<string> | null = null;
  try {
    ignored = await env.git.ignoredEntries(root);
  } catch {
    ignored = null;
  }
  const isIgnored = (rel: string): boolean =>
    ignored !== null && (ignored.has(rel) || ignored.has(`${rel}/`));

  const found: string[] = [];
  let truncated = false;
  let queue: Folder[] = [{ rel: '', level: 0 }];
  while (queue.length > 0 && !truncated) {
    const next: Folder[] = [];
    for (const folder of queue) {
      const path = folder.rel === '' ? root : env.path.join(root, folder.rel);
      const entries = await entriesOf(env, path);
      if (entries === null) continue;
      for (const entry of entries) {
        const rel = folder.rel === '' ? entry.name : `${folder.rel}/${entry.name}`;
        if (entry.isSymbolicLink() || isIgnored(rel)) continue;
        if (entry.isDirectory()) {
          const skipped = SKIPPED_DIRS.includes(entry.name) || SKIPPED_DIRS.includes(rel);
          if (skipped || folder.level + 1 > MAX_SPEC_FILE_DEPTH) continue;
          next.push({ rel, level: folder.level + 1 });
        } else if (entry.isFile() && isMarkdown(entry.name)) {
          if (found.length >= MAX_SPEC_FILES) {
            truncated = true;
            break;
          }
          found.push(rel);
        }
      }
      if (truncated) break;
    }
    queue = next;
  }
  return { ok: true, files: found.sort(), truncated };
}
