// The pilot event hooks (p9-pilot-metrics, AC2, AC3, D73). Each hook is called where an event happens and saves one pilot
// event through the store: the first app start; a feature's spec ready (the first time its stage offers Approve spec);
// spec approved with the branch head at that moment; the two gate checks at Approve result, and the result approved that
// follows when the approval stands; marked done; and each refused build tool call. A hook never throws and never changes
// the outcome of the step it follows: the record is best effort, as the activity log is (D62).
//
// The head is read by the caller (the git module), so this file imports no git and no file module.

import type { Logger } from '../log';
import type { ActivityRecord } from '../../shared/build-activity';
import type { PilotEvent } from '../../shared/pilot-metrics';
import type { PilotStore } from './store';

/** The two gate checks of Approve result (AC3), taken before the commit. */
export interface GateChecks {
  /** Check (a): the spec's hash equals the approved hash (the gate's approval is `approved`). */
  specOk: boolean;
  /** The branch head now, or null when it cannot be read. */
  head: string | null;
}

export interface PilotHooksDeps {
  store: Pick<PilotStore, 'record' | 'addEvent'>;
  /** The clock, in milliseconds since the epoch. */
  now: () => number;
  log: Pick<Logger, 'error'>;
}

export interface PilotHooks {
  /** The app started. Saved once: the store keeps only the first start. */
  start(): Promise<void>;
  /** A project's spec folders were read: each feature whose stage offers Approve spec is marked spec ready (AC2). */
  specFolders(
    projectId: string,
    folders: ReadonlyArray<{ feature: string; detection: { node: string } }>,
  ): Promise<void>;
  /** A spec was approved: the lock's approval time and the branch head at that moment (AC2). */
  specApproved(
    projectId: string,
    feature: string,
    approvedAtMs: number,
    head: string | null,
  ): Promise<void>;
  /** The gate checks of Approve result, taken before the commit. Held until the approval stands (AC3). */
  gateChecks(projectId: string, feature: string, checks: GateChecks): void;
  /** The approval of the result stood (committed; a kept push counts). Records the held checks (AC2, AC3). */
  resultApproved(projectId: string, feature: string): Promise<void>;
  /** Marked done (AC2). */
  done(projectId: string, feature: string): Promise<void>;
  /** The activity log's record of a build's tool call: a refused one is saved with its job and tool (AC2). */
  activity(record: ActivityRecord): Promise<void>;
}

const pendingKey = (projectId: string, feature: string): string => `${projectId}\n${feature}`;

/** Creates the hooks over the store. Each hook writes through the store's own queue. */
export function createPilotHooks(deps: PilotHooksDeps): PilotHooks {
  const pending = new Map<string, { specOk: boolean; headOk: boolean }>();

  async function save(event: PilotEvent): Promise<void> {
    try {
      const saved = await deps.store.addEvent(event);
      if (!saved) deps.log.error(`pilot metrics: the ${event.kind} event could not be saved`);
    } catch {
      deps.log.error(`pilot metrics: the ${event.kind} event could not be saved`);
    }
  }

  /** The head recorded at the feature's latest spec approval, or null when none was recorded. */
  function approvedHeadOf(projectId: string, feature: string): string | null {
    let head: string | null = null;
    for (const event of deps.store.record().events) {
      if (
        event.kind === 'spec-approved' &&
        event.project === projectId &&
        event.feature === feature
      ) {
        head = event.head;
      }
    }
    return head;
  }

  return {
    async start() {
      await save({ kind: 'start', at: deps.now() });
    },

    async specFolders(projectId, folders) {
      for (const folder of folders) {
        if (folder.detection.node === 'spec-drafted') {
          await save({
            kind: 'spec-ready',
            at: deps.now(),
            project: projectId,
            feature: folder.feature,
          });
        }
      }
    },

    async specApproved(projectId, feature, approvedAtMs, head) {
      await save({ kind: 'spec-approved', at: approvedAtMs, project: projectId, feature, head });
    },

    gateChecks(projectId, feature, checks) {
      // Check (b): the head equals the head recorded at spec approval. A missing head on either side fails it, so a
      // shipped feature with no head recorded counts as a missed gate (AC3). A later head made by the app's own commit is
      // not seen here: approve-result's retry path commits nothing and never reaches these checks.
      const recorded = approvedHeadOf(projectId, feature);
      const headOk = recorded !== null && checks.head !== null && checks.head === recorded;
      pending.set(pendingKey(projectId, feature), { specOk: checks.specOk, headOk });
    },

    async resultApproved(projectId, feature) {
      const key = pendingKey(projectId, feature);
      const checks = pending.get(key);
      if (checks === undefined) return;
      pending.delete(key);
      await save({
        kind: 'result-approved',
        at: deps.now(),
        project: projectId,
        feature,
        specOk: checks.specOk,
        headOk: checks.headOk,
      });
    },

    async done(projectId, feature) {
      await save({ kind: 'done', at: deps.now(), project: projectId, feature });
    },

    async activity(record) {
      if (record.kind !== 'tool' || record.allowed) return;
      const at = Date.parse(record.at);
      if (!Number.isFinite(at)) return;
      await save({ kind: 'refused', at, job: record.job, tool: record.tool });
    },
  };
}
