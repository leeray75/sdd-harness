// The human-only channel in main (D33). Pure: no Electron import. The sender check, the gesture
// tracker, the logger and the handlers are passed in. Every request on `harness:human-action`
// passes through handle(), which runs three checks in order and stops at the first refusal:
//   1. the sender is the app's own window and page;
//   2. the request passes the guard (parseHumanActionRequest);
//   3. a real user gesture came just before the call (the tracker).
// Then the registry: an action with no handler is refused as not-available. Phase 3 registers
// the feature handlers; p4-add-project-wizard registers the one change-rules handler (D47). Each
// call logs exactly one decision line.

import {
  type ChangeRulesRequest,
  type FeatureActionId,
  type HumanActionRequest,
  type HumanActionResult,
  type HumanRequest,
  parseHumanActionRequest,
} from '../../shared/human-actions';
import type { Logger } from '../log';
import type { GestureTracker } from './gesture';

/** The part of an IPC call the sender check reads: the web contents id and the frame's URL. */
export interface HumanActionSender {
  senderId: number;
  frameUrl: string | undefined;
}

/** Runs one feature action. The result is returned to the caller. */
export type HumanActionHandler = (
  request: HumanActionRequest,
) => HumanActionResult | Promise<HumanActionResult>;

/** Runs the rules change (D47). The result is returned to the caller. */
export type ChangeRulesHandler = (
  request: ChangeRulesRequest,
) => HumanActionResult | Promise<HumanActionResult>;

export interface HumanActionChannelDeps {
  /** True only for the app's own window and top-level page. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  tracker: GestureTracker;
  logger: Logger;
}

export interface HumanActionChannel {
  /** Registers the handler for one feature action. Throws if that action already has one. */
  register(action: FeatureActionId, handler: HumanActionHandler): void;
  /** Registers the one change-rules handler. Throws if it already has one (D47). */
  registerChangeRules(handler: ChangeRulesHandler): void;
  /** Runs the checks and the handler for one raw request from the renderer. */
  handle(sender: HumanActionSender, raw: unknown): Promise<HumanActionResult>;
}

const UNTRUSTED_REASON = 'the call did not come from the app window';
const NO_GESTURE_REASON = 'no user gesture in the app window just before the call';
const NOT_AVAILABLE_REASON = 'no handler is registered for this action';
const FAILED_REASON = 'the action failed';

/** The log's action field for a request that did not pass the guard. */
const INVALID_LABEL = 'invalid';

export function createHumanActionChannel(deps: HumanActionChannelDeps): HumanActionChannel {
  const handlers = new Map<FeatureActionId, HumanActionHandler>();
  let changeRules: ChangeRulesHandler | undefined;

  /**
   * Writes the one decision line for a call. A valid feature request adds its feature and project; a rules change adds
   * only its project, so the rules never reach the log.
   */
  function logDecision(
    action: string,
    outcome: 'accepted' | 'refused',
    code: string,
    scope?: string,
  ): void {
    const line = `human action ${action}: ${outcome} (${code})` + (scope ?? '');
    if (outcome === 'accepted') {
      deps.logger.info(line);
    } else {
      deps.logger.error(line);
    }
  }

  function refuse(
    code: 'untrusted-sender' | 'invalid' | 'no-gesture' | 'not-available',
    reason: string,
    action: string,
    scope?: string,
  ): HumanActionResult {
    logDecision(action, 'refused', code, scope);
    return { ok: false, code, reason };
  }

  /** The log scope of a valid request: the feature and the project, or only the project for a rules change. */
  function scopeOf(request: HumanRequest): string {
    if (request.action === 'change-rules') return ` project=${request.project}`;
    return ` feature=${request.feature} project=${request.project}`;
  }

  return {
    register(action, handler) {
      if (handlers.has(action)) {
        throw new Error(`a handler is already registered for ${action}`);
      }
      handlers.set(action, handler);
    },

    registerChangeRules(handler) {
      if (changeRules !== undefined) {
        throw new Error('a handler is already registered for change-rules');
      }
      changeRules = handler;
    },

    async handle(sender, raw) {
      // 1. The sender. Nothing from an untrusted call is read or logged, so its action is `invalid`.
      if (!deps.isTrustedSender(sender)) {
        return refuse('untrusted-sender', UNTRUSTED_REASON, INVALID_LABEL);
      }

      // 2. The guard. The gesture is not touched when the request is refused here.
      const parsed = parseHumanActionRequest(raw);
      if (!parsed.ok) {
        return refuse('invalid', parsed.reason, INVALID_LABEL);
      }
      const request = parsed.request;
      const action = request.action;
      const scope = scopeOf(request);

      // 3. The gesture. Each gesture is used by one request, whatever happens next.
      if (!deps.tracker.consume()) {
        return refuse('no-gesture', NO_GESTURE_REASON, action, scope);
      }

      // 4. The registry: the handler for this action, bound to this request.
      let call: (() => HumanActionResult | Promise<HumanActionResult>) | undefined;
      if (request.action === 'change-rules') {
        const handler = changeRules;
        call = handler === undefined ? undefined : () => handler(request);
      } else {
        const handler = handlers.get(request.action);
        call = handler === undefined ? undefined : () => handler(request);
      }
      if (call === undefined) {
        return refuse('not-available', NOT_AVAILABLE_REASON, action, scope);
      }

      // 5. The handler. A throw is logged by its error name only, never by its message.
      let result: HumanActionResult;
      try {
        result = await call();
      } catch (error) {
        const name = error instanceof Error ? error.name : 'non-error';
        deps.logger.error(`human action ${action}: handler threw (${name})`);
        return refuse('not-available', FAILED_REASON, action, scope);
      }
      logDecision(
        action,
        result.ok ? 'accepted' : 'refused',
        result.ok ? 'ok' : result.code,
        scope,
      );
      return result;
    },
  };
}
