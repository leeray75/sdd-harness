// The add-project wizard's calls in main (p4-add-project-wizard, D47): where, docker, checks, browse and add. Main
// only, and no Electron import: the sender check, the gesture tracker, the logger, detection, the environment maker,
// the checks, the folder dialog, the registry and the overview are passed in. Each call checks the sender first; a
// read-only call from an untrusted sender rejects with the fixed reason, and browse and add answer a refusal instead.
// browse and add also need a real user gesture, and they check it after the guard. Only browse opens the folder
// dialog. add runs main's own git gate (a check that is not ok blocks the add) before the registry stores anything.
// Every call writes its decision line (where and docker only when they refuse); no line carries a path, a name, a
// folder, a distribution, a server id or a rules value. No node:fs, node:fs/promises or node:child_process import.

import type {
  AddProjectCallRefusal,
  AddProjectResult,
  BrowseResult,
  ChecksResult,
  DockerInfo,
  WhereInfo,
  WizardWsl,
} from '../../shared/add-project';
import {
  linuxPathFromShare,
  parseAddProjectRequest,
  parseBrowseRequest,
  parseChecksRequest,
  parseDockerRequest,
  wslSharePrefixes,
} from '../../shared/add-project';
import type { HarnessPlatform } from '../../shared/bridge';
import type { ProjectChecks } from '../../shared/project-checks';
import type { EnvironmentDescriptor, EnvironmentResult } from '../env';
import { WSL_UNAVAILABLE } from '../env';
import type { DockerDetection } from '../env/container-detect';
import type { DockerHost } from '../env/container-transport';
import type { WslInfo } from '../env/wsl-detect';
import type { Environment } from '../env/types';
import type { HumanActionSender } from '../human/channel';
import type { GestureTracker } from '../human/gesture';
import type { Logger } from '../log';
import type { ProjectsOverviewSource } from './overview';
import type { ProjectRegistry } from './registry';
import type { SshServer } from './servers';

export interface AddProjectCallsDeps {
  /** True only for the app's own window and top-level page. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The gesture tracker the other channels use, so each gesture serves one request. */
  tracker: GestureTracker;
  logger: Logger;
  platform: HarnessPlatform;
  /** The installed WSL distributions (detectWsl in the app). Not called off Windows. */
  detectWsl: () => Promise<WslInfo>;
  /** The Docker detection of one host (detectDocker in the app, D44). */
  detectDocker: (host: DockerHost) => Promise<DockerDetection>;
  /** The saved SSH servers. Only their id, name and whether their host key is pinned leave this module. */
  servers: () => SshServer[];
  /** Makes an environment from its descriptor, with the same deps the registry uses. */
  environmentFor: (descriptor: EnvironmentDescriptor) => EnvironmentResult;
  /** Runs the five checks of a folder through its environment (runProjectChecks, D45). */
  runChecks: (env: Environment, root: string) => Promise<ProjectChecks>;
  /** Opens the folder dialog at a default path. Resolves the chosen folder, or null when cancelled. */
  chooseFolder: (defaultPath: string | undefined) => Promise<string | null>;
  registry: Pick<ProjectRegistry, 'addProject'>;
  overview: Pick<ProjectsOverviewSource, 'invalidate'>;
}

export interface AddProjectCalls {
  /** What the Where step shows. Rejects for an untrusted sender. */
  where(sender: HumanActionSender): Promise<WhereInfo>;
  /** The Docker detection of one host. Rejects for an untrusted sender or an invalid request. */
  docker(sender: HumanActionSender, raw: unknown): Promise<DockerInfo>;
  /** The five checks of a folder, nothing stored. */
  checks(sender: HumanActionSender, raw: unknown): Promise<ChecksResult>;
  /** The folder dialog, with the share-path mapping for WSL. Needs a gesture. */
  browse(sender: HumanActionSender, raw: unknown): Promise<BrowseResult>;
  /** Adds the project after main's git gate. Needs a gesture. */
  add(sender: HumanActionSender, raw: unknown): Promise<AddProjectResult>;
}

const UNTRUSTED_REASON = 'the call did not come from the app window';
const NO_GESTURE_REASON = 'no user gesture in the app window just before the call';
const FAILED_REASON = 'the action failed';
const NOT_CHECKED_REASON = 'the folder could not be checked';
const NOT_LINUX_FOLDER_REASON = 'choose a folder inside this Linux distribution';

/**
 * The log label of the Docker detection call. The call is named for the Docker detection it runs, so the label is not
 * the bare program name (the boundary test keeps the program name to the container modules).
 */
const DOCKER_LOG_LABEL = 'docker detection';

/** The log's refusal codes for a call. */
type RefusalCode = AddProjectCallRefusal['code'];

/** The kinds that connect before their checks, and before their add (D43, D44). */
function needsConnect(kind: string): boolean {
  return kind === 'ssh' || kind === 'container';
}

/** The Docker view of a detection (the config file stays in main). */
function dockerInfoOf(detection: DockerDetection): DockerInfo {
  if (!detection.cli) return { cli: false };
  if (!detection.engine) return { cli: true, engine: false };
  return {
    cli: true,
    engine: true,
    containers: detection.containers.map((container) => ({
      folder: container.folder,
      name: container.name,
      running: container.running,
    })),
  };
}

export function createAddProjectCalls(deps: AddProjectCallsDeps): AddProjectCalls {
  const { logger, registry, overview } = deps;

  /**
   * Writes the one decision line of a call: `add project <call>: accepted`, or `add project <call>: refused (<code>)`.
   * ` env=<kind>` is added once the request is known, and ` error=<ErrorName>` for a throw. No other value is written.
   */
  function logLine(
    call: string,
    outcome: 'accepted' | 'refused',
    code: string,
    env?: string,
    thrownName?: string,
  ): void {
    const head =
      outcome === 'accepted'
        ? `add project ${call}: accepted`
        : `add project ${call}: refused (${code})`;
    const scope = env === undefined ? '' : ` env=${env}`;
    const thrown = thrownName === undefined ? '' : ` error=${thrownName}`;
    const line = `${head}${scope}${thrown}`;
    if (outcome === 'accepted') {
      logger.info(line);
    } else {
      logger.error(line);
    }
  }

  function refuse(
    call: string,
    code: RefusalCode,
    reason: string,
    env?: string,
    thrownName?: string,
  ): AddProjectCallRefusal {
    logLine(call, 'refused', code, env, thrownName);
    return { ok: false, code, reason };
  }

  /** The name of a thrown value, for the log: its error name only. */
  function nameOf(error: unknown): string {
    return error instanceof Error ? error.name : 'non-error';
  }

  /** Rejects an untrusted read-only call, and logs it. */
  function rejectUntrusted(call: string, sender: HumanActionSender): void {
    if (deps.isTrustedSender(sender)) return;
    logLine(call, 'refused', 'untrusted-sender');
    throw new Error(UNTRUSTED_REASON);
  }

  return {
    async where(sender) {
      rejectUntrusted('where', sender);
      // Detection runs only on Windows; a throw from it gives no WSL distributions.
      let wsl: WizardWsl = { installed: false };
      if (deps.platform === 'win32') {
        try {
          const info = await deps.detectWsl();
          if (info.installed) {
            wsl = {
              installed: true,
              distributions: info.distributions.map((distribution) => ({
                name: distribution.name,
                isDefault: distribution.isDefault,
              })),
            };
          }
        } catch {
          wsl = { installed: false };
        }
      }
      // Only the id, the name and whether the host key is pinned leave main (never the host, user, key or secret).
      const servers = deps.servers().map((server) => ({
        id: server.id,
        name: server.name,
        trusted: server.hostKey !== null,
      }));
      return { platform: deps.platform, wsl, servers };
    },

    async docker(sender, raw) {
      rejectUntrusted(DOCKER_LOG_LABEL, sender);
      const parsed = parseDockerRequest(raw);
      if (!parsed.ok) {
        logLine(DOCKER_LOG_LABEL, 'refused', 'invalid');
        throw new Error(parsed.reason);
      }
      const host = parsed.request.docker;
      // A WSL host is not looked for off Windows: nothing runs, and the card reads as not installed.
      if (host.kind === 'wsl' && deps.platform !== 'win32') return { cli: false };
      const detection = await deps.detectDocker(host);
      return dockerInfoOf(detection);
    },

    async checks(sender, raw) {
      rejectUntrusted('checks', sender);
      const parsed = parseChecksRequest(raw);
      if (!parsed.ok) return refuse('checks', 'invalid', parsed.reason);
      const { environment, root } = parsed.request;
      const kind = environment.kind;
      const made = deps.environmentFor(environment);
      if (!made.ok) return refuse('checks', 'refused', made.reason, kind);
      try {
        // An unreachable environment is not an error here: runProjectChecks answers every check not-checked.
        if (needsConnect(kind)) await made.env.connection.reconnect();
        const result = await deps.runChecks(made.env, root);
        logLine('checks', 'accepted', 'ok', kind);
        return { ok: true, checks: result.checks };
      } catch (error) {
        return refuse('checks', 'refused', FAILED_REASON, kind, nameOf(error));
      }
    },

    async browse(sender, raw) {
      if (!deps.isTrustedSender(sender))
        return refuse('browse', 'untrusted-sender', UNTRUSTED_REASON);
      const parsed = parseBrowseRequest(raw);
      if (!parsed.ok) return refuse('browse', 'invalid', parsed.reason);
      const environment = parsed.request.environment;
      const kind = environment.kind;
      if (!deps.tracker.consume()) return refuse('browse', 'no-gesture', NO_GESTURE_REASON, kind);
      if (environment.kind === 'wsl' && deps.platform !== 'win32') {
        return refuse('browse', 'refused', WSL_UNAVAILABLE, kind);
      }
      // A WSL folder dialog opens at the distribution's share; a local one at the default folder.
      const defaultPath =
        environment.kind === 'wsl' ? wslSharePrefixes(environment.distribution)[0] : undefined;
      try {
        const picked = await deps.chooseFolder(defaultPath);
        if (picked === null) {
          logLine('browse', 'accepted', 'ok', kind);
          return { ok: true, path: null };
        }
        if (environment.kind !== 'wsl') {
          logLine('browse', 'accepted', 'ok', kind);
          return { ok: true, path: picked };
        }
        const linux = linuxPathFromShare(picked, environment.distribution);
        if (linux === null) return refuse('browse', 'refused', NOT_LINUX_FOLDER_REASON, kind);
        logLine('browse', 'accepted', 'ok', kind);
        return { ok: true, path: linux };
      } catch (error) {
        return refuse('browse', 'refused', FAILED_REASON, kind, nameOf(error));
      }
    },

    async add(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refuse('add', 'untrusted-sender', UNTRUSTED_REASON);
      const parsed = parseAddProjectRequest(raw);
      if (!parsed.ok) return refuse('add', 'invalid', parsed.reason);
      const request = parsed.request;
      const kind = request.environment.kind;
      if (!deps.tracker.consume()) return refuse('add', 'no-gesture', NO_GESTURE_REASON, kind);
      try {
        // Main's own git gate: the folder is checked again here, whatever the wizard showed (D47).
        const made = deps.environmentFor(request.environment);
        if (!made.ok) return refuse('add', 'refused', made.reason, kind);
        if (needsConnect(kind)) await made.env.connection.reconnect();
        const result = await deps.runChecks(made.env, request.root);
        const git = result.checks.find((check) => check.id === 'git');
        if (git === undefined || git.status === 'not-checked') {
          return refuse('add', 'refused', NOT_CHECKED_REASON, kind);
        }
        if (git.status !== 'ok') {
          return refuse(
            'add',
            'refused',
            git.detail !== '' ? git.detail : NOT_CHECKED_REASON,
            kind,
          );
        }
        const added = await registry.addProject({
          name: request.name,
          environment: request.environment,
          root: request.root,
          rules: request.rules,
        });
        if (!added.ok) return refuse('add', 'refused', added.reason, kind);
        overview.invalidate(added.project.id);
        logLine('add', 'accepted', 'ok', kind);
        return { ok: true, project: added.project.id };
      } catch (error) {
        return refuse('add', 'refused', FAILED_REASON, kind, nameOf(error));
      }
    },
  };
}
