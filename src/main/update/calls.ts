// The update calls (p9-auto-update, AC5, D75). The window reads the update state, checks now, restarts to install a ready
// update, opens the release page of the version on offer, and saves the automatic-check switch through these calls. Each
// call checks the sender (only the app's own window, as the other channels do, D46) and the exact input; a refusal is a
// fixed text that repeats nothing from the input. Restart runs only in the ready state, and the release page opens only
// for the version on offer. The push `harness:update-changed` follows every change of the snapshot.
//
// Main only, with no Node import: the service and the sender check are injected.

import type { HumanActionSender } from '../human/channel';
import type { UpdateResult, UpdateSnapshot, UpdateStateAnswer } from '../../shared/app-update';
import type { UpdateService } from './updater';
import { OPEN_REFUSED_TEXT } from './updater';
import { UPDATE_SETTINGS_REASONS } from './settings';

/** The refusal for a sender that is not the app's own window. Nothing is read or changed. */
export const UPDATE_REFUSED_TEXT = 'The update request was refused; nothing changed.';

export interface UpdateCallsDeps {
  /** True only for the app's own window. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The update service: state, checks, restart, the release page and the switch. */
  service: UpdateService;
  /** Tells the window the snapshot changed. A throw is caught. */
  push: (snapshot: UpdateSnapshot) => void;
}

export interface UpdateCalls {
  /** The snapshot the window shows (AC7). */
  state(sender: HumanActionSender): UpdateStateAnswer;
  /** Checks now, on demand. The result arrives through the push (AC5). */
  check(sender: HumanActionSender): Promise<UpdateResult>;
  /** Quits and installs. Refused in any state but ready (AC5). */
  restart(sender: HumanActionSender): UpdateResult;
  /** Opens the release page of the version on offer. The input must be empty (AC5). */
  openRelease(sender: HumanActionSender, raw: unknown): UpdateResult;
  /** Saves the automatic-check switch: `{ autoCheck: boolean }` and nothing else (G5). */
  setAutoCheck(sender: HumanActionSender, raw: unknown): Promise<UpdateResult>;
}

/** The input of the switch call: exactly one boolean field. */
function autoCheckRequest(raw: unknown): boolean | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length !== 1 || keys[0] !== 'autoCheck') return null;
  const value = (raw as { autoCheck: unknown }).autoCheck;
  return typeof value === 'boolean' ? value : null;
}

/** The empty input of the release page call: nothing, or an empty object. */
function isEmptyRequest(raw: unknown): boolean {
  if (raw === undefined || raw === null) return true;
  return typeof raw === 'object' && !Array.isArray(raw) && Object.keys(raw).length === 0;
}

export function createUpdateCalls(deps: UpdateCallsDeps): UpdateCalls {
  deps.service.onChange((snapshot) => {
    try {
      deps.push(snapshot);
    } catch {
      // The window catches up on its next read.
    }
  });

  return {
    state(sender) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: UPDATE_REFUSED_TEXT };
      return { ok: true, snapshot: deps.service.snapshot() };
    },

    async check(sender) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: UPDATE_REFUSED_TEXT };
      return deps.service.check();
    },

    restart(sender) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: UPDATE_REFUSED_TEXT };
      return deps.service.restart();
    },

    openRelease(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: UPDATE_REFUSED_TEXT };
      if (!isEmptyRequest(raw)) return { ok: false, reason: OPEN_REFUSED_TEXT };
      return deps.service.openRelease();
    },

    async setAutoCheck(sender, raw) {
      if (!deps.isTrustedSender(sender)) return { ok: false, reason: UPDATE_REFUSED_TEXT };
      const value = autoCheckRequest(raw);
      if (value === null) return { ok: false, reason: UPDATE_SETTINGS_REASONS.invalid };
      return deps.service.setAutoCheck(value);
    },
  };
}
