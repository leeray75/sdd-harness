// The documents pane's reads and watch (p6-documents-pane, D57). readFeatureDocs reads one feature's documents through the
// project's environment (D41), each file capped at MAX_SPEC_FILE_BYTES, and detects its node the way the scanner does.
// createFeatureDocsWatcher watches the feature's folder and docs/specs with env.watch.watchDir (no polling) and calls back
// after a debounce. Nothing here writes, and nothing here logs a path or a document's text. Main only.

import type { Environment, WatchHandle } from '../env/types';
import { detectFolder, type Approval } from '../../shared/spec-detect';
import {
  SPECS_DIR,
  isFeatureSlug,
  parseLedger,
  parsePlan,
  parseTasks,
} from '../../shared/spec-docs';
import type { PathId } from '../../shared/workflow';
import type { FeatureDocFile, FeatureDocName, FeatureDocs, LineCount } from '../../shared/bridge';
import { inspectSpecFile } from './spec-folders';
import { readShipState } from './ship';

/** The documents the pane reads, in the order of the tabs' files. */
const DOC_NAMES: readonly FeatureDocName[] = [
  'PLAN.md',
  'SPECS.md',
  'tasks.md',
  'SUBTASK.md',
  'SUMMARY.md',
];

/** True for a folder that is a real directory (not a symbolic link or junction). Never throws. */
async function isRealDir(env: Environment, path: string): Promise<boolean> {
  try {
    const stats = await env.files.lstat(path);
    return stats.isDirectory() && !stats.isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * The project's current branch, through the environment's git part (p7-tasks-panel, revision 1). Null when HEAD is not on a
 * branch, git fails, or the root is not a repository. It never throws and never names git's output.
 */
export async function currentBranchOf(env: Environment, root: string): Promise<string | null> {
  try {
    const head = await env.git.currentBranch(root);
    return head.ok && 'branch' in head.value ? head.value.branch : null;
  } catch {
    return null;
  }
}

/** The nodes at which the documents read counts the changed lines (p7-rounds-agents-issues, G5): the build, review and done nodes. */
const LINE_COUNT_NODES: readonly PathId[] = ['implementing', 'reviewing', 'build-done'];

/**
 * The changed files' line counts, through the environment's git part, read only at the build, review and done nodes. Null at
 * any other node, and when the read fails. It never throws and never names git's output.
 */
export async function lineCountsOf(
  env: Environment,
  root: string,
  node: PathId,
): Promise<LineCount[] | null> {
  if (!LINE_COUNT_NODES.includes(node)) return null;
  try {
    const counts = await env.git.diffStat(root);
    return counts.ok ? counts.value : null;
  } catch {
    return null;
  }
}

/**
 * One feature's documents: the five the pane shows, with the text of each one that is present (capped), and the node
 * and facts the pane derives its tabs from. Null for a feature name that is not a slug, or when docs/specs or the feature
 * folder is missing or a symbolic link. A folder with none of the files gives its documents as absent, at `idle`. The
 * ship facts (D60) are read only at build-done and closed, with the project's commit format.
 */
export async function readFeatureDocs(
  env: Environment,
  root: string,
  feature: string,
  approval: Approval = 'none',
  live = false,
  commitFormat?: string,
): Promise<FeatureDocs | null> {
  if (!isFeatureSlug(feature)) return null;
  const specsDir = env.path.join(root, SPECS_DIR);
  if (!(await isRealDir(env, specsDir))) return null;
  const dir = env.path.join(specsDir, feature);
  if (!(await isRealDir(env, dir))) return null;

  const files = {} as Record<FeatureDocName, FeatureDocFile>;
  for (const name of DOC_NAMES) {
    const inspected = await inspectSpecFile(env, env.path.join(dir, name), true);
    files[name] = {
      state: inspected.file.state,
      mtimeMs: inspected.file.mtimeMs,
      truncated: inspected.file.truncated,
      text: inspected.text,
    };
  }
  // The build ledger is read for the node and the running flag only; the pane does not show it.
  const ledgerRead = await inspectSpecFile(env, env.path.join(dir, 'build-ledger.md'), true);
  // changes.md is read for the Builds page's files changed (p7-rounds-agents-issues); the pane does not show it.
  const changesRead = await inspectSpecFile(env, env.path.join(dir, 'changes.md'), true);

  const plan = parsePlan(files['PLAN.md'].text);
  const tasks = parseTasks(files['tasks.md'].text);
  const ledger = parseLedger(ledgerRead.text);
  const detection = detectFolder({
    approval,
    files: {
      plan: files['PLAN.md'].state === 'present',
      specs: files['SPECS.md'].state === 'present',
      summary: files['SUMMARY.md'].state === 'present',
    },
    planStatus: plan.status,
    ledgerState: ledger.state,
    currentRound: ledger.currentRound,
    phase: ledger.phase,
    pausedBy: ledger.pausedBy,
  });
  const node: PathId = detection.node;
  // The build (D59): the ledger's facts, its text for See every step, the tasks, and whether a controller is live.
  // A ledger still running or paused is interrupted when no controller is live and the lock reads approved; a revision in
  // progress has the lock at changed, so it is not interrupted.
  const interrupted =
    (ledger.state === 'running' || ledger.state === 'paused-for-revision') &&
    !live &&
    approval === 'approved';
  const summaryOutcome = parseLedger(files['SUMMARY.md'].text).outcome;
  const ship =
    node === 'build-done' || node === 'closed'
      ? await readShipState(env, root, feature, commitFormat)
      : null;
  // The branch is read at every node, the build's included (revision 1 of p7-tasks-panel).
  const branch = await currentBranchOf(env, root);
  const lineCounts = await lineCountsOf(env, root, node);
  return {
    feature,
    node,
    ship,
    branch,
    lineCounts,
    ledgerRunning: ledger.state === 'running',
    planApproved: plan.status === 'approved',
    tasks: { checked: tasks.checked, open: tasks.open },
    files,
    build: {
      ledger: { ...ledger, outcome: ledger.outcome ?? summaryOutcome },
      ledgerText: ledgerRead.text,
      changesText: changesRead.text,
      tasks: { checked: tasks.checked, open: tasks.open },
      live,
      interrupted,
    },
  };
}

export interface FeatureDocsWatcherOptions {
  env: Environment;
  /** The project root: docs/specs is watched under it. */
  root: string;
  /** The feature whose folder is watched. A slug, checked by the caller. */
  feature: string;
  /** How long events are collected before the callback, in milliseconds. Defaults to 150. */
  debounceMs?: number;
  /** Called after the debounce, once per burst of events. Never after close(). */
  onChange: () => void;
}

export interface FeatureDocsWatcher {
  /** Re-arms the watches that are down (a watch that errored, or a folder that appeared). Does not call onChange. */
  refresh(): Promise<void>;
  /** Stops the watches and the timer. No callback fires after this. */
  close(): void;
}

/**
 * Watches docs/specs and the feature's folder (when it exists) with non-recursive watches. An event starts a debounced
 * re-arm and a callback, so a folder that appears is watched from then on. A watch that errors is removed and is armed
 * again by the next event or by refresh().
 */
export function createFeatureDocsWatcher(options: FeatureDocsWatcherOptions): FeatureDocsWatcher {
  const { env, root, feature, onChange } = options;
  const debounceMs = options.debounceMs ?? 150;
  const specsDir = env.path.join(root, SPECS_DIR);
  const folder = env.path.join(specsDir, feature);

  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const watchers = new Map<string, WatchHandle>();

  function closeWatcher(dir: string): void {
    const watcher = watchers.get(dir);
    watchers.delete(dir);
    try {
      watcher?.close();
    } catch {
      // Already closed.
    }
  }

  // arm: the watches for the folders that exist now. A folder that cannot be watched is tried again on the next event.
  async function arm(): Promise<void> {
    const dirs: string[] = [];
    if (await isRealDir(env, specsDir)) dirs.push(specsDir);
    if (await isRealDir(env, folder)) dirs.push(folder);
    if (closed) return;
    for (const dir of [...watchers.keys()]) {
      if (!dirs.includes(dir)) closeWatcher(dir);
    }
    for (const dir of dirs) {
      if (watchers.has(dir)) continue;
      try {
        const handle: WatchHandle = env.watch.watchDir(
          dir,
          () => schedule(),
          () => {
            if (watchers.get(dir) === handle) closeWatcher(dir);
          },
        );
        watchers.set(dir, handle);
      } catch {
        // Not watchable right now. The next event or refresh tries again.
      }
    }
  }

  function schedule(): void {
    if (closed) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void arm()
        .then(() => {
          if (!closed) onChange();
        })
        .catch(() => undefined);
    }, debounceMs);
  }

  return {
    refresh: async () => {
      if (!closed) await arm();
    },
    close(): void {
      closed = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      for (const dir of [...watchers.keys()]) closeWatcher(dir);
    },
  };
}
