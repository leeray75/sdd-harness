// The model state call the window reads (p8-routing-and-self-hosted-only, G6, D67). It answers `connected` (a planner
// model is available app-wide) and, for a named known project, the project's source and a row per job with its model
// name or its fixed refusal text. It reads the store and the rules through routing's pure plan (routing.ts): it builds no
// adapter and reads no key, and its result holds no address, header or key. An untrusted sender is refused with a fixed
// error and nothing is read. Main only; no Node or Electron import.

import type { HumanActionSender } from '../human/channel';
import type { ModelState } from '../../shared/chat-run';
import type { ModelPolicy } from '../../shared/project-rules';
import { plannerConnected, projectModelState } from './routing';
import type { Health } from './health';
import type { ModelStore } from './store';

/** The error an untrusted sender gets (the same rule as the other calls, D3). */
export const MODEL_STATE_UNTRUSTED_REASON = 'the call did not come from the app window';

export interface ModelStateCallDeps {
  /** True only for the app's own window. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The models store: its providers and assignments, read live. */
  store: Pick<ModelStore, 'list' | 'assignments'>;
  /** The offline record (G6): the rows carry a flag for their main model's provider. Unset means none is offline. */
  health?: Pick<Health, 'offline'>;
  /** The dev model's name when it resolved in this run, or null. */
  devModel: string | null;
  /** The project's model policy from the registry, or null for an unknown project. */
  policyOf: (projectId: string) => ModelPolicy | null;
}

export interface ModelStateCall {
  /** The model state. A request of `{ project }` names a project; any other value gives the app-wide state only. */
  read(sender: HumanActionSender, raw: unknown): ModelState;
}

/** The project a request names, or null when the request names none. */
function projectOf(raw: unknown): string | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const project = (raw as { project?: unknown }).project;
  return typeof project === 'string' ? project : null;
}

export function createModelStateCall(deps: ModelStateCallDeps): ModelStateCall {
  return {
    read(sender, raw) {
      if (!deps.isTrustedSender(sender)) throw new Error(MODEL_STATE_UNTRUSTED_REASON);
      const providers = deps.store.list();
      const assignments = deps.store.assignments();
      const project = projectOf(raw);
      return {
        connected: plannerConnected({ assignments, providers, devModel: deps.devModel }),
        project:
          project === null
            ? null
            : projectModelState({
                assignments,
                providers,
                devModel: deps.devModel,
                policy: deps.policyOf(project),
                offline: deps.health?.offline() ?? [],
              }),
      };
    },
  };
}
