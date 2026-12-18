// The two ship handlers of the human-only channel (p3-ship, D38): approve-result and mark-done. They
// run only through the channel's checks (D33, src/main/human/channel.ts), and they never throw: a
// refusal comes back with the ship module's fixed reason, and an unexpected error becomes a refusal
// too. The ship module (src/main/workflow/ship.ts) does the work and runs git only through
// src/main/git/git.ts. After each call the lock is refreshed, so the watcher re-reads the state.

import type { HumanActionRequest, HumanActionResult } from '../../shared/human-actions';
import type { NodeId } from '../../shared/workflow';
import { DEFAULT_RULES } from '../../shared/project-rules';
import type { Environment } from '../env/types';
import { approveResult, markDone, type ShipOptions, type ShipResult } from '../workflow/ship';
import type { HumanActionHandler } from './channel';

export interface ShipHandlersDeps {
  /** The project's environment (D41): the feature folder and git are reached through it. */
  env: Environment;
  /** The project root. The feature folder and git are used under it. */
  root: string;
  /** Called after each call, so the watcher re-reads the lock. Errors are ignored. */
  onLockChanged: () => unknown;
  /**
   * The node of the feature's build controller, or null when it has none (D37). A controller that
   * is not at build-done refuses the ship step.
   */
  controllerNode: (feature: string) => NodeId | null;
  /** The project's commit format for approve-result (D40). Undefined takes the default format. */
  commitFormat?: string;
  /**
   * Called after a successful mark-done, when the feature is closed (p7-activity-log, D62): the build's activity log is
   * deleted then. A throw is caught; the close stands.
   */
  onClosed?: (feature: string) => unknown;
  /**
   * Runs one call's whole work (the step, the lock refresh and the deletion of the log) in the feature's turn, so it waits
   * for a build still saving its files and for another ship step (p9-fix-approve-start-race). Unset runs the work at once.
   */
  runStep?: (feature: string, work: () => Promise<HumanActionResult>) => Promise<HumanActionResult>;
  /** The gate checks of approve-result, before its commit (p9-pilot-metrics, AC3). Unset does nothing. */
  onGate?: (feature: string, checks: { specOk: boolean; head: string | null }) => unknown;
}

export interface ShipHandlers {
  'approve-result': HumanActionHandler;
  'mark-done': HumanActionHandler;
}

/** The reason when an unexpected error reaches the handler. Fixed text, no echo of the error. */
const ACTION_FAILED = 'the action failed';

/**
 * Builds the two handlers. The channel registers them by action. Each reads its feature from the
 * checked request only.
 */
export function createShipHandlers(deps: ShipHandlersDeps): ShipHandlers {
  async function notify(): Promise<void> {
    try {
      await deps.onLockChanged();
    } catch {
      // The watcher catches up on its next event.
    }
  }

  /**
   * Runs the whole work of one call (the step, the lock refresh and, for mark-done, the deletion of the log) through the
   * injected function, or directly when there is none. A throw of the function reads as a refusal with a fixed text.
   */
  async function inTurn(
    request: HumanActionRequest,
    work: () => Promise<HumanActionResult>,
  ): Promise<HumanActionResult> {
    if (deps.runStep === undefined) return work();
    try {
      return await deps.runStep(request.feature, work);
    } catch {
      return { ok: false, code: 'refused', reason: ACTION_FAILED };
    }
  }

  async function run(
    request: HumanActionRequest,
    step: (
      env: Environment,
      root: string,
      feature: string,
      options: ShipOptions,
    ) => Promise<ShipResult>,
  ): Promise<HumanActionResult> {
    let outcome: ShipResult;
    try {
      outcome = await step(deps.env, deps.root, request.feature, {
        controllerNode: () => deps.controllerNode(request.feature),
        commitFormat: deps.commitFormat ?? DEFAULT_RULES.commitFormat,
        // Only approve-result carries a message (D60); the guard has checked it.
        ...(request.message === undefined ? {} : { message: request.message }),
        onGate: (checks) => deps.onGate?.(request.feature, checks),
      });
    } catch {
      outcome = { ok: false, reason: ACTION_FAILED };
    }
    await notify();
    return outcome.ok ? { ok: true } : { ok: false, code: 'refused', reason: outcome.reason };
  }

  /** Mark done, then the feature's activity log is deleted when the close stood (D62). */
  async function close(request: HumanActionRequest): Promise<HumanActionResult> {
    const result = await run(request, markDone);
    if (result.ok) {
      try {
        await deps.onClosed?.(request.feature);
      } catch {
        // The close stands; the log is best effort.
      }
    }
    return result;
  }

  return {
    'approve-result': (request) => inTurn(request, () => run(request, approveResult)),
    'mark-done': (request) => inTurn(request, () => close(request)),
  };
}
