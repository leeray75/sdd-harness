// The project action channel in main (p4-projects-screen, D46): the read-only list and the three project actions
// (rename, remove, reconnect). Pure: no Electron import. The sender check, the request guard, the gesture tracker,
// the logger, the registry and the overview are passed in. Like the human-only channel (D33), handle() runs its
// checks in order and stops at the first refusal: the sender, the guard, then a real user gesture. Each call writes
// exactly one decision line, and the name of a project never appears in it. These actions are gesture-checked, not
// human-only (D3): an agent has no tool for them, and the human channel is unchanged.

import {
  parseProjectActionRequest,
  type ProjectActionRequest,
  type ProjectActionResult,
  type ProjectsOverview,
} from '../../shared/project-overview';
import type { Logger } from '../log';
import type { GestureTracker } from '../human/gesture';
import type { HumanActionSender } from '../human/channel';
import type { ProjectRegistry } from './registry';
import type { ProjectsOverviewSource } from './overview';

export interface ProjectActionsDeps {
  /** True only for the app's own window and top-level page. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The gesture tracker the human-only channel uses, so each gesture serves one request across both. */
  tracker: GestureTracker;
  logger: Logger;
  registry: Pick<ProjectRegistry, 'renameProject' | 'removeProject' | 'reconnect'>;
  overview: Pick<ProjectsOverviewSource, 'list' | 'invalidate'>;
}

export interface ProjectActions {
  /** The overview, for a trusted sender. An untrusted sender rejects with a fixed error. */
  list(sender: HumanActionSender): Promise<ProjectsOverview>;
  /** Runs the checks and the action for one raw request from the renderer. */
  handle(sender: HumanActionSender, raw: unknown): Promise<ProjectActionResult>;
}

const UNTRUSTED_REASON = 'the call did not come from the app window';
const NO_GESTURE_REASON = 'no user gesture in the app window just before the call';
const FAILED_REASON = 'the action failed';

/** The log's action field for a request that did not pass the guard. */
const INVALID_LABEL = 'invalid';

export function createProjectActions(deps: ProjectActionsDeps): ProjectActions {
  const { registry, overview } = deps;

  /**
   * Writes the one decision line for a call. The fixed form is `project action <action>: accepted` or
   * `project action <action>: refused (<code>)`, with ` project=<id>` added once the request is known. A throw
   * adds its error name only.
   */
  function logDecision(
    action: string,
    outcome: 'accepted' | 'refused',
    code: string,
    project?: string,
    thrownName?: string,
  ): void {
    const head = `project action ${action}: ${outcome === 'accepted' ? 'accepted' : `refused (${code})`}`;
    const scope = project === undefined ? '' : ` project=${project}`;
    const thrown = thrownName === undefined ? '' : ` error=${thrownName}`;
    const line = `${head}${scope}${thrown}`;
    if (outcome === 'accepted') {
      deps.logger.info(line);
    } else {
      deps.logger.error(line);
    }
  }

  function refuse(
    code: 'untrusted-sender' | 'invalid' | 'no-gesture' | 'refused',
    reason: string,
    action: string,
    project?: string,
    thrownName?: string,
  ): ProjectActionResult {
    logDecision(action, 'refused', code, project, thrownName);
    return { ok: false, code, reason };
  }

  /** Runs the registry call for one request, and returns its outcome as the registry gave it. */
  async function run(
    request: ProjectActionRequest,
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (request.action === 'rename') {
      const renamed = await registry.renameProject(request.project, request.name);
      return renamed.ok ? { ok: true } : { ok: false, reason: renamed.reason };
    }
    if (request.action === 'remove') {
      const removed = await registry.removeProject(request.project);
      return removed.ok ? { ok: true } : { ok: false, reason: removed.reason };
    }
    return registry.reconnect(request.project);
  }

  return {
    async list(sender) {
      if (!deps.isTrustedSender(sender)) {
        throw new Error(UNTRUSTED_REASON);
      }
      return overview.list();
    },

    async handle(sender, raw) {
      // 1. The sender. Nothing from an untrusted call is read, so its action is `invalid`.
      if (!deps.isTrustedSender(sender)) {
        return refuse('untrusted-sender', UNTRUSTED_REASON, INVALID_LABEL);
      }

      // 2. The guard. The gesture is not touched when the request is refused here.
      const parsed = parseProjectActionRequest(raw);
      if (!parsed.ok) {
        return refuse('invalid', parsed.reason, INVALID_LABEL);
      }
      const request = parsed.request;
      const { action, project } = request;

      // 3. The gesture. Each gesture is used by one request, whatever happens next.
      if (!deps.tracker.consume()) {
        return refuse('no-gesture', NO_GESTURE_REASON, action, project);
      }

      // 4. The registry call. A throw is refused with a fixed reason and logged by its error name only.
      let outcome: { ok: true } | { ok: false; reason: string };
      try {
        outcome = await run(request);
      } catch (error) {
        const name = error instanceof Error ? error.name : 'non-error';
        return refuse('refused', FAILED_REASON, action, project, name);
      }
      if (!outcome.ok) {
        return refuse('refused', outcome.reason, action, project);
      }

      // 5. Accepted: the project's facts are recomputed now.
      overview.invalidate(project);
      logDecision(action, 'accepted', 'ok', project);
      return { ok: true };
    },
  };
}
