// The Next bar's actions, shared by the Workspace and the Builds page (p7-rounds-agents-issues, G6). Each action takes the
// feature it acts on and returns the outcome the bar shows; the caller reads its screen again afterwards. The calls are the
// same ones the Workspace always made, so a button does the same thing on either screen. The actions that need the
// Workspace's own state (Start next feature, Ask for changes, the focus-only buttons) stay in the Workspace.

import type { BuildStateResult, FeatureBuild, ShipState } from '../../shared/bridge';
import { NEXT_BAR_TEXTS, type NextBarBuild } from '../../shared/next-bar';

/** The feature an action acts on. */
export interface BarTarget {
  project: string;
  feature: string;
}

/** What an action returned: done, or the reason it was refused. Matches the bar's outcome. */
export type BarActionResult = { ok: true } | { ok: false; reason: string };

/** Approve plan (D58): main writes the plan's Status line and starts the planner for the spec. */
export function approvePlanCall(target: BarTarget): Promise<BarActionResult> {
  return window.harness.approvePlan(target);
}

/** Approve spec (D3): the human-only approve, from the click. */
export function approveSpecCall(target: BarTarget): Promise<BarActionResult> {
  return window.harness
    .humanAction({ action: 'approve-spec', project: target.project, feature: target.feature })
    .then((result) => (result.ok ? { ok: true } : { ok: false, reason: result.reason }));
}

/**
 * Approve and push, or Push again (D60): the human-only approve-result. `message` is the commit message Approve sends; pass
 * null for Push again, once the approval is made.
 */
export function approveResultCall(
  target: BarTarget,
  message: string | null,
): Promise<BarActionResult> {
  const request =
    message === null
      ? { action: 'approve-result' as const, project: target.project, feature: target.feature }
      : {
          action: 'approve-result' as const,
          project: target.project,
          feature: target.feature,
          message,
        };
  return window.harness
    .humanAction(request)
    .then((result) => (result.ok ? { ok: true } : { ok: false, reason: result.reason }));
}

/** Mark as done (D60): the human-only mark-done, from the click. */
export function markDoneCall(target: BarTarget): Promise<BarActionResult> {
  return window.harness
    .humanAction({ action: 'mark-done', project: target.project, feature: target.feature })
    .then((result) => (result.ok ? { ok: true } : { ok: false, reason: result.reason }));
}

/** Start build (D59): main starts the build in the background and returns once it has started. */
export function startBuildCall(target: BarTarget): Promise<BarActionResult> {
  return window.harness.build.start(target);
}

/** Pause (D59): the build pauses after its current step. */
export function pauseBuildCall(target: BarTarget): Promise<BarActionResult> {
  return window.harness.build.pause(target);
}

/** Continue or Stop the build at a pause (D59). */
export function resumeBuildCall(
  target: BarTarget,
  choice: 'continue' | 'stop',
): Promise<BarActionResult> {
  return window.harness.build.resume({ ...target, choice });
}

/**
 * Revise the spec (D59): the build's revise, then the human-only edit from the same click (D3). The planner's revise run
 * starts in main when the edit goes through.
 */
export async function reviseBuildCall(target: BarTarget): Promise<BarActionResult> {
  const resumed = await window.harness.build.resume({ ...target, choice: 'revise' });
  if (!resumed.ok) return resumed;
  const edited = await window.harness.humanAction({
    action: 'edit-approved-spec',
    project: target.project,
    feature: target.feature,
  });
  return edited.ok ? { ok: true } : { ok: false, reason: edited.reason };
}

/** Open pull request (D61): main builds and checks GitHub's page for the pushed branch, and opens it. */
export function openPullRequestCall(target: BarTarget): Promise<BarActionResult> {
  return window.harness.nextFeature.openPullRequest(target.project, target.feature);
}

/** Copy ticket (D60): copies SUBTASK.md's text, read from the feature's documents. */
export async function copyTicketCall(target: BarTarget): Promise<BarActionResult> {
  const read = await window.harness.featureDocs.read(target.project, target.feature);
  const text = read.ok && read.docs !== null ? read.docs.files['SUBTASK.md'].text : null;
  if (text === null) return { ok: false, reason: NEXT_BAR_TEXTS.reasons.noTicket };
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return { ok: false, reason: NEXT_BAR_TEXTS.reasons.copyFailed };
  }
  return { ok: true };
}

/**
 * The build facts of the Next bar (D59), from the build state and the feature's build facts. Null when the feature has no
 * build read yet. The Workspace and the Builds page both derive their bar's build input here.
 */
export function nextBuildOf(
  read: { state: BuildStateResult | null; build: FeatureBuild | null } | null,
): NextBarBuild | null {
  if (read === null) return null;
  const { state, build } = read;
  return {
    live: state?.live ?? build?.live ?? false,
    interrupted: build?.interrupted ?? false,
    pausedBy: state?.pausedBy ?? (build?.ledger.pausedBy || null),
    pauseRequested: state?.pauseRequested ?? false,
    revisionsLeft: state?.revisionsLeft ?? 2,
    round: build?.ledger.currentRound ?? null,
    limit: build?.ledger.limit ?? null,
  };
}

/** True when a feature's ship facts say the branch is pushed and named (D61): the pull request page needs both. */
export function isPushed(ship: ShipState | null): boolean {
  return ship !== null && ship.pushed === true && ship.branch !== null;
}
