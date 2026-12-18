// The main-side projects overview (p4-projects-screen, D46). It keeps each project's facts (its open features and
// its features shipped in the last 7 days), built from the project's spec folders through the project's environment
// (D41), and answers list() with the overview the Projects screen shows. A project is recomputed only when its
// spec watcher refreshes, when its connection state changes, or after an action on it; nothing polls. An
// unreachable project, or one with no environment, is never scanned: its last facts stay. Main only, and no
// Electron import. It imports no node:fs, node:fs/promises or node:child_process: every file read is the scan's,
// through the environment (D41).

import { DEV_PROJECT_ID } from '../../shared/human-actions';
import {
  locationOf,
  type OpenFeature,
  type ProjectOverview,
  type ProjectsOverview,
  type ShippedFeature,
  ticketTextOf,
} from '../../shared/project-overview';
import type { Environment } from '../env/types';
import type { ProjectRegistry } from './registry';
import type { SpecFolder } from '../workflow/spec-folders';

/** A feature closed within this many milliseconds of `now` is shipped this week. */
const SHIPPED_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export interface ProjectsOverviewDeps {
  registry: Pick<
    ProjectRegistry,
    'projects' | 'environmentOf' | 'stateOf' | 'onStateChange' | 'onSpecsRefresh'
  >;
  /** Reads a project's spec folders through its environment (scanSpecFoldersWithLock in the app). */
  scan: (env: Environment, root: string) => Promise<{ folders: SpecFolder[] }>;
  /** The name of a saved SSH server, or null when it is not saved. */
  serverName: (serverId: string) => string | null;
  /** Called after each scan of a connected project with its folders (p9-pilot-metrics, AC2). A throw is caught. */
  onFolders?: (projectId: string, folders: readonly SpecFolder[]) => unknown;
  now: () => number;
  /** Called once after each finished recompute. A throw from it is caught. */
  onChanged: () => void;
}

export interface ProjectsOverviewSource {
  /** Computes any project not yet cached, then answers from the cache. Never rejects. */
  list(): Promise<ProjectsOverview>;
  /** Recomputes this project now, after an action on it. */
  invalidate(projectId: string): void;
  /** Stops both listeners. No onChanged after this. */
  close(): void;
}

/** One project's cached facts. */
interface Facts {
  open: OpenFeature[];
  shipped: ShippedFeature[];
  history: ShippedFeature[];
}

const EMPTY_FACTS: Facts = { open: [], shipped: [], history: [] };

/** The recompute state of one project: the run in progress, and whether a request came in while it ran. */
interface Slot {
  current: Promise<void> | null;
  again: boolean;
}

/**
 * The facts of a project from its spec folders: its open features, its shipped features in the window, and its
 * history (every closed feature with SUMMARY.md, no window).
 */
function factsOf(folders: readonly SpecFolder[], now: number): Facts {
  const open: OpenFeature[] = [];
  const shipped: ShippedFeature[] = [];
  const history: ShippedFeature[] = [];
  for (const folder of folders) {
    const node = folder.detection.node;
    const ticket = ticketTextOf(folder.parsed.specs.ticket);
    if (node !== 'idle' && node !== 'closed') {
      open.push({
        feature: folder.feature,
        node,
        stage: folder.detection.stage,
        round: folder.detection.round,
        newestMtime: folder.newestMtime,
        ticket,
      });
    }
    if (node === 'closed') {
      const summary = folder.files['SUMMARY.md'];
      if (summary.state === 'present') {
        const item: ShippedFeature = { feature: folder.feature, closedAt: summary.mtimeMs, ticket };
        history.push(item);
        const age = now - summary.mtimeMs;
        if (age >= 0 && age <= SHIPPED_WINDOW_MS) shipped.push(item);
      }
    }
  }
  return { open, shipped, history };
}

export function createProjectsOverview(deps: ProjectsOverviewDeps): ProjectsOverviewSource {
  const { registry } = deps;
  const facts = new Map<string, Facts>();
  const slots = new Map<string, Slot>();
  let closed = false;

  /** Recomputes one project once: a scan only when it is connected and has an environment. */
  async function runOnce(id: string): Promise<void> {
    const project = registry.projects().find((candidate) => candidate.id === id);
    if (project === undefined) {
      facts.delete(id);
    } else {
      const env = registry.environmentOf(id);
      const state = registry.stateOf(id);
      if (env !== null && state === 'connected') {
        try {
          const scanned = await deps.scan(env, project.root);
          facts.set(id, factsOf(scanned.folders, deps.now()));
          // The pilot record's spec-ready hook reads the same folders (p9-pilot-metrics, AC2). A throw is caught.
          try {
            deps.onFolders?.(id, scanned.folders);
          } catch {
            // The record is best effort.
          }
        } catch {
          // A scan that throws keeps the previous facts.
        }
      }
      if (!facts.has(id)) facts.set(id, EMPTY_FACTS);
    }
    if (!closed) {
      try {
        deps.onChanged();
      } catch {
        // A failing listener must not stop the overview.
      }
    }
  }

  /**
   * Recomputes a project. A request that arrives while a run is in progress is merged into one follow-up run.
   * The returned promise settles after the run that covers the request. It never rejects.
   */
  function recompute(id: string): Promise<void> {
    let slot = slots.get(id);
    if (slot === undefined) {
      slot = { current: null, again: false };
      slots.set(id, slot);
    }
    const current = slot.current;
    if (current !== null) {
      slot.again = true;
      return current;
    }
    const target = slot;
    const run = async (): Promise<void> => {
      do {
        target.again = false;
        await runOnce(id);
      } while (target.again && !closed);
      // Cleared right after the last check, so a request cannot slip between the check and the clear.
      target.current = null;
    };
    target.current = run();
    return target.current;
  }

  const stopRefresh = registry.onSpecsRefresh((projectId) => {
    if (!closed) void recompute(projectId);
  });
  const stopState = registry.onStateChange(({ projectId }) => {
    if (!closed) void recompute(projectId);
  });

  return {
    async list(): Promise<ProjectsOverview> {
      const projects = registry.projects();
      const listed = new Set(projects.map((project) => project.id));
      for (const id of [...facts.keys()]) {
        if (!listed.has(id)) facts.delete(id);
      }
      await Promise.all(
        projects.map((project) => (facts.has(project.id) ? undefined : recompute(project.id))),
      );
      const overview: ProjectOverview[] = projects.map((project) => {
        const cached = facts.get(project.id) ?? EMPTY_FACTS;
        const environment = project.environment;
        const serverName = environment.kind === 'ssh' ? deps.serverName(environment.server) : null;
        return {
          id: project.id,
          name: project.name,
          kind: environment.kind,
          location: locationOf(environment.kind, project.root, serverName),
          state: registry.stateOf(project.id) ?? 'unreachable',
          removable: project.id !== DEV_PROJECT_ID,
          roundLimit: project.rules.roundLimit,
          rules: { ...project.rules },
          open: cached.open.map((feature) => ({ ...feature })),
          shipped: cached.shipped.map((item) => ({ ...item })),
          history: cached.history.map((item) => ({ ...item })),
        };
      });
      return { projects: overview, now: deps.now() };
    },

    invalidate(projectId: string): void {
      if (!closed) void recompute(projectId);
    },

    close(): void {
      closed = true;
      stopRefresh();
      stopState();
    },
  };
}
