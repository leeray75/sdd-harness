// The project store (p4-project-store, D40). It keeps the projects in one JSON file in app data
// and answers add, list, get, rename, set rules and remove. Main only. No Electron import: the
// file path, the id maker, the clock, the platform and the logger are all injected, so tests use a
// temp folder.
//
// The file is `{ "version": 1, "projects": [...] }`, saved whole through writeFileAtomic after each
// write. A file that cannot be read, is not JSON, has another version or holds an invalid project
// is renamed aside (`projects.json.corrupt-<timestamp>`) and the store starts empty (G5). Nothing
// here touches a project's folder beyond a stat when a project is added (AC2).
//
// Every write runs one at a time, so two writes never read the same base. A failed save leaves the
// list as it was before the call. Refusals are fixed text and never echo the input.

import { promises as fs } from 'node:fs';
import { isAbsolute, dirname, posix, resolve } from 'node:path';
import {
  DEFAULT_RULES,
  hasLineBreak,
  parseRules,
  type ProjectRules,
} from '../../shared/project-rules';
import type { Logger } from '../log';
import { localEnvironment } from '../env';
import { isContainerFolder, parseDockerHost, type DockerHost } from '../env/container-transport';
import type { Environment } from '../env/types';
import { isDistributionName } from '../env/wsl-detect';
import { writeFileAtomic } from '../tools/atomic-write';
import { parseRepo, TRACKER_TEXTS } from '../../shared/tracker';

/**
 * Where a project's folder is (D40, D42, D43, D44): the local folder, a folder inside a WSL distribution, a
 * folder on a saved SSH server, or a folder in a dev container. The WSL distribution is the one name the
 * environment factory accepts; the SSH server is the lowercase UUID of a saved server
 * (src/main/projects/servers.ts); a dev container is its devcontainer.local_folder label and the Docker host
 * that runs it (D44).
 */
export type ProjectEnvironment =
  | { kind: 'local' }
  | { kind: 'wsl'; distribution: string }
  | { kind: 'ssh'; server: string }
  | { kind: 'container'; folder: string; docker: DockerHost };

/** One project: a repo folder with its own rules (D40). */
export interface Project {
  id: string;
  name: string;
  environment: ProjectEnvironment;
  root: string;
  rules: ProjectRules;
  /** The GitHub repository this project reads, when the user set one (D54). Absent means the origin. */
  tracker?: { repo: string };
}

/** The result of a write: the project it touched, or the fixed reason it was refused. */
export type ProjectResult = { ok: true; project: Project } | { ok: false; reason: string };

export interface AddProjectInput {
  name: string;
  environment: ProjectEnvironment;
  root: string;
  /** Rules as a caller gave them. Undefined takes DEFAULT_RULES; anything else goes through parseRules. */
  rules?: unknown;
}

export interface ProjectStoreOptions {
  /** The store file, for example `<userData>/projects.json`. */
  filePath: string;
  /** Makes a new project id: a lowercase UUID in the app. */
  newId: () => string;
  /** The clock, for the timestamp of a set-aside file. */
  now: () => Date;
  platform: NodeJS.Platform;
  logger: Logger;
}

export interface ProjectStore {
  /** Reads the file once. Called at start; a corrupt file is set aside and the store starts empty. */
  load(): Promise<void>;
  /** The saved projects, in the order they were added. */
  list(): Project[];
  /** The project with this id, or null. */
  get(id: string): Project | null;
  /**
   * Adds a project. A WSL root is checked through `env`, the environment the registry made for it; a
   * local root is checked with local fs. A WSL add without `env` is refused.
   */
  add(input: AddProjectInput, env?: Environment): Promise<ProjectResult>;
  rename(id: string, name: unknown): Promise<ProjectResult>;
  setRules(id: string, rules: unknown): Promise<ProjectResult>;
  /**
   * Sets the project's GitHub repository (D54), or clears it with null so the origin is used again. A repo
   * that is not owner/name is refused with the tracker's fixed text. The file stays version 1.
   */
  setTrackerRepo(id: string, repo: string | null): Promise<ProjectResult>;
  /** Drops the project from the store. Never touches its folder. */
  remove(id: string): Promise<ProjectResult>;
}

/** The fixed refusal reasons. None echoes a value from the input. */
export const STORE_REASONS = {
  noProject: 'no project with this id',
  root: 'the root must be an absolute path to an existing folder',
  duplicate: 'a project already uses this folder',
  name: 'the name must be 1 to 80 characters with no line break',
  environment:
    'the environment must be local, a WSL distribution, a saved SSH server or a dev container',
  save: 'the projects could not be saved, so nothing changed',
  failed: 'the action failed',
} as const;

/** The longest project name, in characters. */
export const MAX_PROJECT_NAME_LENGTH = 80;

/** The file version this store reads and writes. */
const FILE_VERSION = 1;

/** The base name of the store file, for log lines. */
const FILE_LABEL = 'projects.json';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Step<T> = { ok: true; value: T } | { ok: false; reason: string };

function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Windows and macOS compare folder paths without case; Linux compares them exactly. */
function caseInsensitive(platform: NodeJS.Platform): boolean {
  return platform === 'win32' || platform === 'darwin';
}

/** True when two resolved roots are the same folder for this platform. */
function sameRoot(a: string, b: string, platform: NodeJS.Platform): boolean {
  if (caseInsensitive(platform)) return a.toLowerCase() === b.toLowerCase();
  return a === b;
}

/** The trimmed name when it is 1 to 80 characters with no line break; otherwise null. */
function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const length = Array.from(trimmed).length;
  if (length < 1 || length > MAX_PROJECT_NAME_LENGTH) return null;
  if (hasLineBreak(trimmed)) return null;
  return trimmed;
}

/**
 * The environment a descriptor names, with exactly its keys: `{ kind: 'local' }`, `{ kind: 'wsl',
 * distribution }` with a valid distribution name, `{ kind: 'ssh', server }` with a saved server's id, or
 * `{ kind: 'container', folder, docker }` with a folder that passes the folder rule and a Docker host (D44).
 * Anything else is null. Loading never touches the network or starts a process (D43, D44).
 */
function parseEnvironment(value: unknown): ProjectEnvironment | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value).sort();
  if (value['kind'] === 'local') {
    return keys.length === 1 ? { kind: 'local' } : null;
  }
  if (value['kind'] === 'wsl') {
    if (keys.length !== 2 || keys[0] !== 'distribution' || keys[1] !== 'kind') return null;
    const distribution = value['distribution'];
    return isDistributionName(distribution) ? { kind: 'wsl', distribution } : null;
  }
  if (value['kind'] === 'ssh') {
    if (keys.length !== 2 || keys[0] !== 'kind' || keys[1] !== 'server') return null;
    const server = value['server'];
    return typeof server === 'string' && UUID_PATTERN.test(server) ? { kind: 'ssh', server } : null;
  }
  if (value['kind'] === 'container') {
    if (keys.length !== 3 || keys[0] !== 'docker' || keys[1] !== 'folder' || keys[2] !== 'kind') {
      return null;
    }
    const folder = value['folder'];
    const docker = parseDockerHost(value['docker']);
    return isContainerFolder(folder) && docker !== null
      ? { kind: 'container', folder, docker }
      : null;
  }
  return null;
}

/** True when two Docker hosts are the same: the host's own docker, or the same WSL distribution (D44). */
function sameDockerHost(a: DockerHost, b: DockerHost): boolean {
  if (a.kind === 'host' || b.kind === 'host') return a.kind === b.kind;
  return a.distribution === b.distribution;
}

/** A copy of an environment descriptor, so a caller cannot change the stored one. */
function copyEnvironment(environment: ProjectEnvironment): ProjectEnvironment {
  if (environment.kind === 'local') return { kind: 'local' };
  if (environment.kind === 'wsl') return { kind: 'wsl', distribution: environment.distribution };
  if (environment.kind === 'container') {
    const docker: DockerHost =
      environment.docker.kind === 'host'
        ? { kind: 'host' }
        : { kind: 'wsl', distribution: environment.docker.distribution };
    return { kind: 'container', folder: environment.folder, docker };
  }
  return { kind: 'ssh', server: environment.server };
}

/** A copy that the caller can keep without changing the store. */
function copyOf(project: Project): Project {
  const copy: Project = {
    id: project.id,
    name: project.name,
    environment: copyEnvironment(project.environment),
    root: project.root,
    rules: { ...project.rules },
  };
  if (project.tracker !== undefined) copy.tracker = { repo: project.tracker.repo };
  return copy;
}

/**
 * A saved tracker repository: an object with exactly the key `repo`, holding the canonical owner/name. Any
 * other shape, or a repo that fails parseRepo, is null.
 */
function storedTracker(value: unknown): { repo: string } | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== 'repo') return null;
  const text = value['repo'];
  if (typeof text !== 'string') return null;
  const parsed = parseRepo(text);
  if (parsed === null || `${parsed.owner}/${parsed.name}` !== text) return null;
  return { repo: text };
}

/**
 * True when two projects are the same folder (D42, D43): the same kind, the same distribution or server
 * (exact) and the same root. Local roots compare as the platform does; WSL and SSH roots compare exactly.
 */
function sameProject(
  a: ProjectEnvironment,
  rootA: string,
  b: ProjectEnvironment,
  rootB: string,
  platform: NodeJS.Platform,
): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'wsl' && b.kind === 'wsl') {
    return a.distribution === b.distribution && rootA === rootB;
  }
  if (a.kind === 'ssh' && b.kind === 'ssh') {
    return a.server === b.server && rootA === rootB;
  }
  if (a.kind === 'container' && b.kind === 'container') {
    return sameDockerHost(a.docker, b.docker) && a.folder === b.folder && rootA === rootB;
  }
  return sameRoot(rootA, rootB, platform);
}

/**
 * A remote root (WSL or SSH): a string, absolute in POSIX, and already normalized (equal to path.posix.resolve
 * of itself).
 */
function isPosixRoot(root: unknown): root is string {
  return typeof root === 'string' && posix.isAbsolute(root) && posix.resolve(root) === root;
}

/** True when the environment's stat says the path is a folder. Any failure is false (a fixed refusal). */
async function isFolderThrough(env: Environment, path: string): Promise<boolean> {
  try {
    return (await env.files.stat(path)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * The checks a stored project must pass on load. Returns the project, or null when it fails. A saved tracker
 * repository that fails its check is dropped (the project is kept) and `dropped` is called (D54).
 */
function storedProject(value: unknown, dropped: () => void): Project | null {
  if (!isRecord(value)) return null;
  const id = value['id'];
  if (typeof id !== 'string' || !UUID_PATTERN.test(id)) return null;
  const name = cleanName(value['name']);
  if (name === null || name !== value['name']) return null;
  const environment = parseEnvironment(value['environment']);
  if (environment === null) return null;
  const root = value['root'];
  const rootOk =
    environment.kind === 'local'
      ? typeof root === 'string' && isAbsolute(root) && resolve(root) === root
      : isPosixRoot(root);
  if (typeof root !== 'string' || !rootOk) return null;
  const parsed = parseRules(value['rules']);
  if (!parsed.ok) return null;
  const project: Project = { id, name, environment, root, rules: parsed.rules };
  if (value['tracker'] !== undefined) {
    const tracker = storedTracker(value['tracker']);
    if (tracker === null) dropped();
    else project.tracker = tracker;
  }
  return project;
}

/** The stored projects, or null when one fails a check or two share an id or a folder. */
function storedProjects(
  values: unknown[],
  platform: NodeJS.Platform,
  dropped: () => void,
): Project[] | null {
  const out: Project[] = [];
  for (const value of values) {
    const project = storedProject(value, dropped);
    if (project === null) return null;
    const clash = out.some(
      (other) =>
        other.id === project.id ||
        sameProject(other.environment, other.root, project.environment, project.root, platform),
    );
    if (clash) return null;
    out.push(project);
  }
  return out;
}

function isNotFound(error: unknown): boolean {
  return isRecord(error) && error['code'] === 'ENOENT';
}

export function createProjectStore(options: ProjectStoreOptions): ProjectStore {
  const { filePath, newId, now, platform, logger } = options;
  let projects: Project[] = [];

  // One write at a time, so each write starts from the list the last one left.
  let queue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  /** Saves a whole list. True only when the file was written. */
  async function persist(next: Project[]): Promise<boolean> {
    try {
      await fs.mkdir(dirname(filePath), { recursive: true });
      const text = `${JSON.stringify({ version: FILE_VERSION, projects: next }, null, 2)}\n`;
      const written = await writeFileAtomic(
        localEnvironment().files,
        filePath,
        Buffer.from(text, 'utf8'),
      );
      return written.ok;
    } catch {
      return false;
    }
  }

  /** Saves the next list; the in-memory list changes only when the save worked. */
  async function commit(next: Project[]): Promise<Step<null>> {
    if (!(await persist(next))) return { ok: false, reason: STORE_REASONS.save };
    projects = next;
    return { ok: true, value: null };
  }

  /** Renames a corrupt file aside and starts empty. The reason is a code, never the content. */
  async function setAside(reason: string): Promise<void> {
    const stamp = now().toISOString().replace(/[:.]/g, '-');
    const target = `${filePath}.corrupt-${stamp}`;
    projects = [];
    try {
      await fs.rename(filePath, target);
      logger.error(
        `project store: ${FILE_LABEL} is not valid (reason: ${reason}); it was set aside and the store starts empty`,
      );
    } catch {
      logger.error(
        `project store: ${FILE_LABEL} is not valid (reason: ${reason}); setting it aside failed, so the store starts empty and the next save replaces it`,
      );
    }
  }

  async function loadOnce(): Promise<void> {
    let text: string;
    try {
      text = await fs.readFile(filePath, 'utf8');
    } catch (error) {
      if (isNotFound(error)) {
        projects = [];
        return;
      }
      await setAside('unreadable');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      await setAside('not-json');
      return;
    }
    if (!isRecord(parsed) || parsed['version'] !== FILE_VERSION) {
      await setAside('version');
      return;
    }
    const list = parsed['projects'];
    const checked = Array.isArray(list)
      ? storedProjects(list, platform, () =>
          logger.error('project store: a saved tracker repository was not valid and was dropped'),
        )
      : null;
    if (checked === null) {
      await setAside('invalid-project');
      return;
    }
    projects = checked;
  }

  function findIndex(id: string): number {
    return projects.findIndex((project) => project.id === id);
  }

  /** Replaces one project in the list and saves. Returns the stored copy, or the refusal. */
  async function replaceAt(index: number, updated: Project): Promise<ProjectResult> {
    const next = projects.map((project, at) => (at === index ? updated : project));
    const saved = await commit(next);
    return saved.ok ? { ok: true, project: copyOf(updated) } : fail(saved.reason);
  }

  return {
    load: () =>
      enqueue(async () => {
        await loadOnce();
      }),

    list: () => projects.map(copyOf),

    get: (id) => {
      const project = projects.find((candidate) => candidate.id === id);
      return project === undefined ? null : copyOf(project);
    },

    add: (input, env) =>
      enqueue(async (): Promise<ProjectResult> => {
        try {
          const name = cleanName(input.name);
          if (name === null) return fail(STORE_REASONS.name);
          const environment = parseEnvironment(input.environment);
          if (environment === null) return fail(STORE_REASONS.environment);
          const rules =
            input.rules === undefined
              ? { ok: true as const, rules: DEFAULT_RULES }
              : parseRules(input.rules);
          if (!rules.ok) return fail(rules.reason);
          let root: string;
          if (environment.kind !== 'local') {
            // A WSL or SSH root is checked through the environment the registry made, never local fs (D42, D43).
            if (env === undefined || !isPosixRoot(input.root)) return fail(STORE_REASONS.root);
            root = input.root;
            if (!(await isFolderThrough(env, root))) return fail(STORE_REASONS.root);
          } else {
            if (typeof input.root !== 'string' || !isAbsolute(input.root)) {
              return fail(STORE_REASONS.root);
            }
            root = resolve(input.root);
            try {
              const info = await fs.stat(root);
              if (!info.isDirectory()) return fail(STORE_REASONS.root);
            } catch {
              return fail(STORE_REASONS.root);
            }
          }
          if (
            projects.some((other) =>
              sameProject(other.environment, other.root, environment, root, platform),
            )
          ) {
            return fail(STORE_REASONS.duplicate);
          }
          const project: Project = {
            id: newId(),
            name,
            environment,
            root,
            rules: rules.rules,
          };
          const saved = await commit([...projects, project]);
          return saved.ok ? { ok: true, project: copyOf(project) } : fail(saved.reason);
        } catch {
          return fail(STORE_REASONS.failed);
        }
      }),

    rename: (id, name) =>
      enqueue(async (): Promise<ProjectResult> => {
        try {
          const index = findIndex(id);
          if (index < 0) return fail(STORE_REASONS.noProject);
          const clean = cleanName(name);
          if (clean === null) return fail(STORE_REASONS.name);
          const current = projects[index];
          if (current === undefined) return fail(STORE_REASONS.noProject);
          return await replaceAt(index, { ...current, name: clean });
        } catch {
          return fail(STORE_REASONS.failed);
        }
      }),

    setRules: (id, rules) =>
      enqueue(async (): Promise<ProjectResult> => {
        try {
          const index = findIndex(id);
          if (index < 0) return fail(STORE_REASONS.noProject);
          const parsed = parseRules(rules);
          if (!parsed.ok) return fail(parsed.reason);
          const current = projects[index];
          if (current === undefined) return fail(STORE_REASONS.noProject);
          return await replaceAt(index, { ...current, rules: parsed.rules });
        } catch {
          return fail(STORE_REASONS.failed);
        }
      }),

    setTrackerRepo: (id, repo) =>
      enqueue(async (): Promise<ProjectResult> => {
        try {
          const index = findIndex(id);
          if (index < 0) return fail(STORE_REASONS.noProject);
          const current = projects[index];
          if (current === undefined) return fail(STORE_REASONS.noProject);
          const updated: Project = { ...current };
          if (repo === null) {
            delete updated.tracker;
          } else {
            const parsed = typeof repo === 'string' ? parseRepo(repo) : null;
            if (parsed === null) return fail(TRACKER_TEXTS.badRepoText);
            updated.tracker = { repo: `${parsed.owner}/${parsed.name}` };
          }
          return await replaceAt(index, updated);
        } catch {
          return fail(STORE_REASONS.failed);
        }
      }),

    remove: (id) =>
      enqueue(async (): Promise<ProjectResult> => {
        try {
          const index = findIndex(id);
          if (index < 0) return fail(STORE_REASONS.noProject);
          const removed = projects[index];
          if (removed === undefined) return fail(STORE_REASONS.noProject);
          const next = projects.filter((_project, at) => at !== index);
          const saved = await commit(next);
          return saved.ok ? { ok: true, project: copyOf(removed) } : fail(saved.reason);
        } catch {
          return fail(STORE_REASONS.failed);
        }
      }),
  };
}
