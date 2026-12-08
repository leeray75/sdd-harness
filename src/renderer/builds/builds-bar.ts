// The Builds page's Next bar handlers (p7-rounds-agents-issues, G6, AC6). Every action runs through the shared calls in
// src/renderer/workspace/next-bar-calls.ts, the same ones the Workspace's bar uses. Four buttons return to the feature's chat
// in the Workspace instead: Ask for changes and Start next feature (they need the Workspace's notes card and carried summary),
// and Not now and Not yet (they only focus the chat's message box, which the page does not have).

import { CHAT_REASONS } from '../../shared/chat-sessions';
import type { NextBarOutcome, NextBarProps } from '../workspace/NextBar';
import {
  approvePlanCall,
  approveResultCall,
  approveSpecCall,
  copyTicketCall,
  markDoneCall,
  openPullRequestCall,
  pauseBuildCall,
  resumeBuildCall,
  reviseBuildCall,
  startBuildCall,
  type BarActionResult,
  type BarTarget,
} from '../workspace/next-bar-calls';

/** The handlers of the bar: every prop of NextBarView except the bar and its focus flag. */
export type BuildsBarHandlers = Omit<NextBarProps, 'bar' | 'focusOnAmber'>;

export interface BuildsBarInput {
  /** The feature in view, or null when there is none. */
  target: BarTarget | null;
  /** The commit message Approve sends; null for Push again, or when the card has none. */
  commitMessage: string | null;
  /** Returns to the feature's chat in the Workspace. */
  onBackToChat: () => void;
  /** Opens the build ledger in the reader (See every step). */
  onOpenLedger: () => void;
}

/** The handlers of the page's Next bar, built from the feature in view and the two page actions. */
export function buildsBarHandlers({
  target,
  commitMessage,
  onBackToChat,
  onOpenLedger,
}: BuildsBarInput): BuildsBarHandlers {
  /** Runs one shared action on the feature in view. The documents and build pushes redraw the page after it. */
  function run(call: (at: BarTarget) => Promise<BarActionResult>): Promise<NextBarOutcome> {
    if (target === null) return Promise.resolve({ ok: false, reason: CHAT_REASONS.request });
    return call(target);
  }
  /** A button that returns to the chat: it does nothing on the page itself. */
  function toChat(): Promise<NextBarOutcome> {
    onBackToChat();
    return Promise.resolve({ ok: true });
  }
  return {
    // No reply runs on this page, so there is nothing to stop.
    onStop: () => Promise.resolve({ ok: true }),
    onApprovePlan: () => run(approvePlanCall),
    onApproveSpec: () => run(approveSpecCall),
    onAskForChanges: onBackToChat,
    onStartBuild: () => run(startBuildCall),
    onNotNow: onBackToChat,
    onSeeEverySteps: onOpenLedger,
    onPause: () => run(pauseBuildCall),
    onContinue: () => run((at) => resumeBuildCall(at, 'continue')),
    onRevise: () => run(reviseBuildCall),
    onStopBuild: () => run((at) => resumeBuildCall(at, 'stop')),
    onApproveResult: () => run((at) => approveResultCall(at, commitMessage)),
    onMarkDone: () => run(markDoneCall),
    onNotYet: onBackToChat,
    onCopyTicket: () => run(copyTicketCall),
    onStartNextFeature: toChat,
    onOpenPullRequest: () => run(openPullRequestCall),
  };
}
