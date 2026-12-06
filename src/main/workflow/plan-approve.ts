// Approve plan (p6-next-bar, D58): the one write the app makes to a feature's PLAN.md. Approving a plan is a user event,
// not a human-only action, so it has no channel of its own beyond the chat's (src/main/chat/runs.ts). This file only
// reads the plan, checks it, and writes its Status line through the project's environment (D41). It imports no
// node:fs, node:fs/promises or node:child_process.

import { parsePlan, setPlanStatus } from '../../shared/spec-docs';
import type { Environment } from '../env/types';
import { MAX_SPEC_FILE_BYTES } from './spec-folders';
import { featureFilePath, readRegularText, writeAtomic } from './spec-lock';

/** The fixed texts of Approve plan. None echoes a value from the plan or the request. */
export const PLAN_APPROVE_REASONS = {
  unreadable: "Couldn't read the plan, so it was not approved.",
  noStatus: 'The plan has no Status line, so it was not approved.',
  approved: 'The plan is already approved.',
  write: "Couldn't save the plan, so it was not approved.",
  /** The plan is approved on disk, but the receipt or the planner's run did not start (D58). */
  notStarted: 'The plan is approved, but Claude did not start. Write in the chat to continue.',
} as const;

/** The result of the plan write: done, or the fixed reason it was refused. */
export type PlanApproveResult = { ok: true } | { ok: false; reason: string };

/**
 * Sets the first Status line of the feature's PLAN.md to `approved` (D58). Refused, with nothing written, when the file
 * can't be read (or is a link, or over the cap), has no Status line, or is already approved. The write is atomic, and
 * only the Status line's value changes.
 */
export async function approvePlanFile(
  env: Environment,
  root: string,
  feature: string,
): Promise<PlanApproveResult> {
  try {
    const path = await featureFilePath(env, root, feature, 'PLAN.md');
    if (path === null) return { ok: false, reason: PLAN_APPROVE_REASONS.unreadable };
    const read = await readRegularText(env, path, MAX_SPEC_FILE_BYTES);
    if (!read.ok) return { ok: false, reason: PLAN_APPROVE_REASONS.unreadable };
    if (parsePlan(read.text).status === 'approved') {
      return { ok: false, reason: PLAN_APPROVE_REASONS.approved };
    }
    const next = setPlanStatus(read.text, 'approved');
    if (next === null) return { ok: false, reason: PLAN_APPROVE_REASONS.noStatus };
    const written = await writeAtomic(env, path, next);
    return written.ok ? { ok: true } : { ok: false, reason: PLAN_APPROVE_REASONS.write };
  } catch {
    return { ok: false, reason: PLAN_APPROVE_REASONS.write };
  }
}
