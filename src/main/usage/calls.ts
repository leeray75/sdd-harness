// The usage call (p9-usage-tracking, G7, D69): `harness:usage` returns a feature's figures to the window. Like the build calls
// it is a user event, not a human-only action (D3): it checks the sender and the exact request, then the project, and a
// refusal reads as empty figures and changes nothing. Main only, with no Node import: the store, the registry's state and the
// build's running step are injected.
//
// A feature's figures are its latest build's total (null for a build from before this work), its own total (every record of
// the feature plus the records of its linked session from before the link, G5) and the start of the running step.

import type { HumanActionSender } from '../human/channel';
import { parseBuildStartRequest } from '../../shared/build-run';
import {
  buildTotal,
  emptyFigures,
  featureTotal,
  type UsageChanged,
  type UsageFigures,
} from '../../shared/usage';
import type { UsageStore } from './store';

export interface UsageCallsDeps {
  /** True only for the app's own window. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The registry's connection state of a project, or null when it is not known. */
  stateOf: (projectId: string) => 'connected' | 'unreachable' | null;
  /** The usage store. Reads wait for the pending batches. */
  store: Pick<UsageStore, 'read'>;
  /** The id of the session linked to the feature, or null. */
  sessionOf: (projectId: string, feature: string) => string | null;
  /** When the feature's running step began, or null. */
  runningSince: (projectId: string, feature: string) => number | null;
  /** The main log: one fixed line when a read fails. */
  log: { error: (message: string) => void };
}

export interface UsageCalls {
  /** A feature's figures. A bad sender, a bad request, an unknown project and a failed read give empty figures. */
  get(sender: HumanActionSender, raw: unknown): Promise<UsageFigures>;
}

export function createUsageCalls(deps: UsageCallsDeps): UsageCalls {
  return {
    async get(sender, raw) {
      if (!deps.isTrustedSender(sender)) return emptyFigures();
      const request = parseBuildStartRequest(raw);
      if (!request.ok) return emptyFigures();
      const { project, feature } = request.value;
      if (deps.stateOf(project) === null) return emptyFigures();
      try {
        const { records } = await deps.store.read();
        return {
          build: buildTotal(records, project, feature),
          feature: featureTotal(records, project, feature, deps.sessionOf(project, feature)),
          runningSince: deps.runningSince(project, feature),
        };
      } catch {
        deps.log.error('usage: the figures could not be read');
        return { ...emptyFigures(), runningSince: deps.runningSince(project, feature) };
      }
    },
  };
}

/** The features a written batch changed, once each, for the push (records of a chat before its link name no feature). */
export function changedFeatures(
  records: readonly { project: string; feature: string | null }[],
): UsageChanged[] {
  const seen = new Set<string>();
  const out: UsageChanged[] = [];
  for (const record of records) {
    if (record.feature === null) continue;
    const key = `${record.project}/${record.feature}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ project: record.project, feature: record.feature });
  }
  return out;
}
