// The pilot metrics calls (p9-pilot-metrics, AC4, AC5, AC7, AC10, D73). The window reads the pilot section, saves the
// baseline, marks a blocked call and undoes the mark, answers the first-ship question and exports the pilot report through
// the save dialog. Each call checks the sender (only the app's own window) and the exact input in main; a refusal is a fixed
// text that repeats nothing from the input. These are the user's own actions, so no agent tool can reach them (D3).
// Main only, with no Node import: the store, the usage read, the dialog and the writer are injected.
//
// The push `onChanged` follows every saved change, so the open section and the Activity panel read again.

import { isFeatureSlug } from '../../shared/spec-docs';
import { isProjectId } from '../../shared/human-actions';
import type { PilotExportResult, PilotReadAnswer, PilotResult } from '../../shared/bridge';
import {
  firstShipQuestionShown,
  parseBaselineRequest,
  parseFirstShipRequest,
  parseMarkRequest,
  pilotFiguresOf,
  pilotReportFileName,
  pilotReportText,
  pilotViewOf,
  PILOT_REASONS,
  type FirstShipAnswer,
} from '../../shared/pilot-metrics';
import type { HumanActionSender } from '../human/channel';
import type { UsageRecord } from '../../shared/usage';
import type { PilotStore } from './store';

export interface PilotCallsDeps {
  /** True only for the app's own window. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The pilot record store. */
  store: Pick<PilotStore, 'record' | 'addEvent' | 'saveBaseline'>;
  /** The usage records of the kept months. A throw is a failed read. */
  usage: () => Promise<readonly UsageRecord[]>;
  /** The clock, in milliseconds since the epoch. */
  now: () => number;
  /** The app's version and the OS name, for the report's header. */
  appVersion: () => string;
  osName: () => string;
  /** Opens the save dialog with a default name. Null when the user cancels. */
  chooseReportPath: (defaultName: string) => Promise<string | null>;
  /** Writes the report text to the chosen path. False when the write failed. */
  writeReport: (path: string, text: string) => Promise<boolean>;
  /** Tells the window the record changed. A throw is caught. */
  push: () => void;
  /** The main log: one fixed line when a read fails. */
  log: { error: (message: string) => void };
}

export interface PilotCalls {
  /** The pilot section's view at this moment (AC9). */
  read(sender: HumanActionSender): Promise<PilotReadAnswer>;
  /** Saves the baseline median in hours, or clears it (AC5). */
  saveBaseline(sender: HumanActionSender, raw: unknown): Promise<PilotResult>;
  /** Marks a refused call as wrongly blocked, or undoes the mark (AC7). */
  markBlocked(sender: HumanActionSender, raw: unknown): Promise<PilotResult>;
  /** True while the first-ship question is open for this feature (AC4). */
  firstShipAsked(sender: HumanActionSender, raw: unknown): boolean;
  /** Records the answer to the first-ship question (AC4). */
  answerFirstShip(sender: HumanActionSender, raw: unknown): Promise<PilotResult>;
  /** Saves the pilot report through the save dialog (AC10). Cancel writes nothing. */
  exportReport(sender: HumanActionSender): Promise<PilotExportResult>;
}

/** The ids of a feature a request names: a project id and a feature slug. */
function featureOf(raw: unknown): { project: string; feature: string } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { project, feature } = raw as { project?: unknown; feature?: unknown };
  if (!isProjectId(project) || !isFeatureSlug(feature)) return null;
  return { project, feature };
}

export function createPilotCalls(deps: PilotCallsDeps): PilotCalls {
  const pushed = (): void => {
    try {
      deps.push();
    } catch {
      // The window catches up on its next read.
    }
  };

  /** The usage records of the kept months, or null when the read fails. */
  async function usageOrNull(): Promise<readonly UsageRecord[] | null> {
    try {
      return await deps.usage();
    } catch {
      deps.log.error('pilot metrics: the usage records could not be read');
      return null;
    }
  }

  return {
    async read(sender) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: PILOT_REASONS.invalid };
      const usage = await usageOrNull();
      if (usage === null) return { ok: false, reason: PILOT_REASONS.read };
      const now = deps.now();
      const view = pilotViewOf({ record: deps.store.record(), usage, now });
      return { ok: true, view };
    },

    async saveBaseline(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: PILOT_REASONS.invalid };
      const checked = parseBaselineRequest(raw);
      if (!checked.ok) return { ok: false, reason: checked.reason };
      if (!(await deps.store.saveBaseline(checked.hours)))
        return { ok: false, reason: PILOT_REASONS.save };
      pushed();
      return { ok: true };
    },

    async markBlocked(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: PILOT_REASONS.invalid };
      const request = parseMarkRequest(raw);
      if (request === null) return { ok: false, reason: PILOT_REASONS.invalid };
      const known = deps.store
        .record()
        .events.some((event) => event.kind === 'refused' && event.at === request.refusedAt);
      if (!known) return { ok: false, reason: PILOT_REASONS.refusal };
      const saved = await deps.store.addEvent({
        kind: 'mark',
        at: deps.now(),
        refusedAt: request.refusedAt,
        marked: request.marked,
      });
      if (!saved) return { ok: false, reason: PILOT_REASONS.save };
      pushed();
      return { ok: true };
    },

    firstShipAsked(sender, raw) {
      if (!deps.isTrustedSender(sender)) return false;
      const feature = featureOf(raw);
      if (feature === null) return false;
      return firstShipQuestionShown(deps.store.record(), feature.project, feature.feature);
    },

    async answerFirstShip(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: PILOT_REASONS.invalid };
      const feature = featureOf(raw);
      const answer: FirstShipAnswer | null = parseFirstShipRequest(raw);
      if (feature === null || answer === null) return { ok: false, reason: PILOT_REASONS.invalid };
      if (!firstShipQuestionShown(deps.store.record(), feature.project, feature.feature)) {
        return { ok: false, reason: PILOT_REASONS.question };
      }
      if (!(await deps.store.addEvent({ kind: 'first-ship', at: deps.now(), answer }))) {
        return { ok: false, reason: PILOT_REASONS.save };
      }
      pushed();
      return { ok: true };
    },

    async exportReport(sender) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: PILOT_REASONS.invalid };
      const usage = await usageOrNull();
      if (usage === null) return { ok: false, reason: PILOT_REASONS.read };
      const now = deps.now();
      const figures = pilotFiguresOf({ record: deps.store.record(), usage, now });
      const path = await deps.chooseReportPath(pilotReportFileName(now));
      if (path === null) return { ok: true, saved: false };
      const text = pilotReportText(figures, {
        appVersion: deps.appVersion(),
        osName: deps.osName(),
      });
      if (!(await deps.writeReport(path, text))) return { ok: false, reason: PILOT_REASONS.report };
      return { ok: true, saved: true };
    },
  };
}
