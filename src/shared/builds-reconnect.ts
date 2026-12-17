// The Builds page's unreachable banner and its Reconnect (p9-states, G7, AC8). The page draws the banner from these two decisions, and
// the node tests reach them without a DOM: which read shows the banner, and what a Reconnect answer does next.

import { DOC_TEXTS } from './documents-pane';

/** The answer of the project's reconnect action (the same shape as the bridge's). */
export type ReconnectAnswer = { ok: true } | { ok: false; reason: string };

/** The banner shows for an unreachable project, and only for it. Any other failed read shows its own text, with no Reconnect. */
export function unreachableBannerOf(unreachable: boolean, failure: string | null): boolean {
  return unreachable && failure === DOC_TEXTS.unreachable;
}

/**
 * A Reconnect that worked reads the feature's documents again, and the refusal is cleared (the banner goes once the read comes back
 * reachable). A refused Reconnect keeps its reason in the banner, and reads nothing.
 */
export function reconnectOutcomeOf(answer: ReconnectAnswer): {
  reload: boolean;
  refusal: string | null;
} {
  return answer.ok ? { reload: true, refusal: null } : { reload: false, refusal: answer.reason };
}
