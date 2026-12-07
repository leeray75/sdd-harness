// The Next bar's derivation (p6-next-bar, D58): the one next action of a feature or of a chat, from the node and the
// chat's state. Pure: it imports only from src/shared/, with no Node, Electron or DOM API. The renderer shows what
// it gives (src/renderer/workspace/NextBar.tsx); the buttons that act are wired there and in main.
//
// The buttons of the build (p6-build-start, D59) are here too: Start build, Not now, See every step, Pause, the paused
// choices. The buttons of the review and the ship (rows 5 and 6) are not here: those nodes give no buttons yet.

import { BUILD_REASONS, MAX_REVISIONS } from './build-run';
import type { ShipState } from './bridge';
import { CHAT_RUN_REASONS } from './chat-run';
import { CHAT_REASONS, type ChatParse } from './chat-sessions';
import { isProjectId } from './human-actions';
import { NEXT_FEATURE_TEXTS } from './next-feature';
import { isFeatureSlug } from './spec-docs';
import { READ_ONLY_TEXT } from './workspace-sidebar';
import type { PathId } from './workflow';

export type NextBarStyle = 'amber' | 'blue' | 'working' | 'green';
export type NextBarAction =
  | 'stop'
  | 'approve-plan'
  | 'approve-spec'
  | 'ask-for-changes'
  | 'start-build'
  | 'not-now'
  | 'see-every-step'
  | 'pause'
  | 'continue'
  | 'revise'
  | 'stop-build'
  | 'approve-result'
  | 'mark-done'
  | 'not-yet'
  | 'copy-ticket'
  | 'start-next-feature'
  | 'open-pull-request';
export type NextBarVariant = 'gate' | 'primary' | 'secondary' | 'ghost';

export interface NextBarButton {
  action: NextBarAction;
  label: string;
  variant: NextBarVariant;
  /** The fixed reason the button is disabled, or null when it is enabled. */
  disabledReason: string | null;
}

export interface NextBar {
  style: NextBarStyle;
  sentence: string;
  explanation: string;
  buttons: NextBarButton[];
}

/** What the build of a feature shows the bar (D59): from the live controller and the ledger on disk. */
export interface NextBarBuild {
  /** A controller is in memory for the feature. */
  live: boolean;
  /** The ledger says a build was running or paused, and no controller is live (the app closed mid-build). */
  interrupted: boolean;
  /** Who paused the build; null when it is not paused by a user pause or a spec problem. */
  pausedBy: 'you' | 'spec problem' | null;
  /** A user pause is requested and waits for the current step. */
  pauseRequested: boolean;
  /** The revisions the build may still make. */
  revisionsLeft: number;
  /** The current review round, null when unknown. */
  round: number | null;
  /** The review round limit, null when unknown. */
  limit: number | null;
}

export interface NextBarInput {
  /** The New feature screen, a chat-only session, or a feature. */
  screen: 'start' | 'chat' | 'feature';
  /** The feature's node; null unless screen is 'feature'. */
  node: PathId | null;
  /** A reply is being written in the open session. */
  running: boolean;
  /** The open session has an open question card. */
  questionOpen: boolean;
  /** The feature has a chat session. */
  hasSession: boolean;
  /** The project is unreachable. */
  readOnly: boolean;
  /** No model is connected. */
  noModel: boolean;
  /** The feature's build, or null when it has none (D59). */
  build: NextBarBuild | null;
  /** The ship facts of a build-done or closed feature (D60), or null. */
  ship: ShipState | null;
  /** The feature's branch is pushed, with a branch name (the ship facts; p6-next-feature-and-walk, D61). */
  pushed: boolean;
  /** The project has a GitHub repository (the tracker's repository of the project; D61). */
  hasRepo: boolean;
  /**
   * A build controller exists in this session for the feature (D60). False after a restart: Ask for changes is then
   * disabled with the fixed reason of BUILD_REASONS.noLive.
   */
  buildLive: boolean;
}

/** The texts of the Next bar. The tests and the e2e tests read them from here. */
export const NEXT_BAR_TEXTS = {
  label: 'Next',
  working: {
    sentence: 'Claude is working',
    explanation: "Replies appear in the chat as they're written. Stop ends this reply.",
  },
  startScreen: {
    sentence: 'Pick how to start the feature',
    explanation: 'Choose a ticket, a spec you already have, or describe it.',
  },
  chatOnly: {
    sentence: 'Tell Claude what to build',
    explanation: 'Claude asks its questions here, then writes a plan.',
  },
  nodes: {
    idle: {
      sentence: 'Tell Claude what to build',
      explanation: 'Claude asks its questions here, then writes a plan.',
    },
    planningQuestion: {
      sentence: "Answer Claude's question",
      explanation: 'Pick an option in the chat, or type your own answer.',
    },
    planning: {
      sentence: 'Approve the plan so Claude can write the spec',
      explanation:
        'Read it in the Plan tab. Claude then writes the spec, the tasks and the ticket draft.',
    },
    'plan-approved': {
      sentence: 'Claude writes the spec next',
      explanation: 'It appears in the Spec tab, with new lines highlighted.',
    },
    'spec-drafted': {
      sentence: 'Approve the spec so Claude can start coding',
      explanation: 'Only you can approve. It locks this version; any later edit asks you again.',
    },
    'spec-approved': {
      sentence: 'Start the build',
      explanation: 'Up to 3 review rounds. You approve the result before anything is committed.',
    },
    'spec-changed': {
      sentence: 'Approve the changed spec',
      explanation: 'It changed after approval, so the build waits for you.',
    },
    implementing: {
      sentence: 'Building',
      explanation: "Keep chatting; you'll be notified when it needs you.",
    },
    reviewing: {
      sentence: 'Building',
      explanation: "Keep chatting; you'll be notified when it needs you.",
    },
    paused: {
      sentence: 'The build is paused on a spec problem',
      explanation: 'Choose in the chat: revise the spec, continue, or stop.',
    },
  },
  /**
   * The review and ship bars (p6-review-and-ship, D60, design-notes §8 rule 4): build-done before and after the approval,
   * and closed. The sentences and explanations are the ones of Design §7.
   */
  review: {
    approve: {
      sentence: 'Approve the result to commit and push',
      explanation: 'Ask for changes sends your notes back for one more build and review.',
    },
    pushed: {
      sentence: 'Committed and pushed. Mark the feature done',
      explanation: 'That closes the spec and unlocks the project for the next feature.',
    },
    pushFailed: {
      sentence: 'The push failed',
      explanation: 'The commit is kept. Push again to retry.',
    },
    shipped: {
      sentence: 'Shipped. Start the next feature?',
      explanation: 'Starts fresh with a short summary of this one.',
    },
  },
  buttons: {
    startNextFeature: 'Start next feature',
    openPullRequest: 'Open pull request',
    stop: 'Stop',
    approvePlan: 'Approve plan',
    approveSpec: 'Approve spec',
    askForChanges: 'Ask for changes',
    startBuild: 'Start build',
    notNow: 'Not now',
    seeEverySteps: 'See every step',
    pause: 'Pause',
    continue: 'Continue',
    continueDeviation: 'Continue as a deviation',
    reviseSpec: 'Revise the spec',
    stopBuild: 'Stop the build',
    // The design's copy (Flow5Done, Main): "Approve & push" (p6-next-feature-and-walk, the design check, AC9).
    approveAndPush: 'Approve & push',
    markDone: 'Mark as done',
    pushAgain: 'Push again',
    notYet: 'Not yet',
    copyTicket: 'Copy ticket',
  },
  /** The placeholder the message box shows after Ask for changes, until the next send or a change of selection. */
  changePlaceholder: 'Say what to change',
  /** The alert line when an action's call fails without a reason from main. */
  failed: 'Something went wrong. Try again.',
  reasons: {
    readOnly: READ_ONLY_TEXT,
    noModel: CHAT_RUN_REASONS.noModel,
    noSession: 'This feature has no chat to continue in',
    /** Pause while the current step finishes (D59). */
    pausing: 'Pausing after this step',
    /** Revise with no revisions left (D59). */
    revisionLimit: 'The spec has been revised twice, which is the limit',
    /** Copy ticket with no SUBTASK.md to copy (D60). */
    noTicket: 'There is no child ticket draft to copy',
    /** Open pull request before the branch is pushed (D61). The same text as the call's refusal. */
    notPushed: NEXT_FEATURE_TEXTS.reasons.notPushed,
    /** Open pull request with no GitHub repository (D61). The same text as the call's refusal. */
    noRepo: NEXT_FEATURE_TEXTS.reasons.noRepo,
    /** Copy ticket when the clipboard write is refused (row 5 fix, p6-next-feature-and-walk). */
    copyFailed: 'Could not copy. Try again.',
  },
  /** The build's bars (D59). The round line is "Building · review round n of m" when both are known. */
  build: {
    startExplanation: (limit: number | null) =>
      `Up to ${limit ?? 3} review rounds. You approve the result before anything is committed.`,
    interrupted: {
      sentence: 'The build stopped when the app closed',
      explanation: 'Start it again; it begins from the first step, on the code as it is.',
    },
    building: 'Building',
    buildingRound: (round: number, limit: number) => `Building · review round ${round} of ${limit}`,
    buildingExplanation: "Keep chatting; you'll be notified when it needs you.",
    pausedByYou: {
      sentence: 'The build is paused',
      explanation: 'It stopped after the last step. Continue, or stop the build.',
    },
    pausedBySpecProblem: {
      sentence: 'The build is paused on a spec problem',
      explanation: 'Choose in the chat: revise the spec, continue, or stop.',
    },
  },
} as const;

/** The reason a button is disabled, checked in order (Design §2, D59): read-only; no model (Start build and the chat's own actions); then the build's own reasons. */
function reasonOf(action: Exclude<NextBarAction, 'stop'>, input: NextBarInput): string | null {
  // Not yet and Copy ticket change nothing and read only the saved texts, so a read-only project does not disable them.
  if (action === 'not-yet' || action === 'copy-ticket') return null;
  if (input.readOnly) return NEXT_BAR_TEXTS.reasons.readOnly;
  if (action === 'open-pull-request') {
    if (!input.pushed) return NEXT_BAR_TEXTS.reasons.notPushed;
    if (!input.hasRepo) return NEXT_BAR_TEXTS.reasons.noRepo;
    return null;
  }
  if (action === 'approve-spec') return null;
  if (
    input.noModel &&
    (action === 'approve-plan' || action === 'ask-for-changes' || action === 'start-build')
  ) {
    return NEXT_BAR_TEXTS.reasons.noModel;
  }
  if (action === 'approve-plan' && !input.hasSession) return NEXT_BAR_TEXTS.reasons.noSession;
  if (action === 'pause' && input.build?.pauseRequested) return NEXT_BAR_TEXTS.reasons.pausing;
  if (action === 'revise' && (input.build?.revisionsLeft ?? MAX_REVISIONS) <= 0) {
    return NEXT_BAR_TEXTS.reasons.revisionLimit;
  }
  return null;
}

/** A button of the bar, with its label and its disabled reason for the input. */
function actionButton(
  action: Exclude<NextBarAction, 'stop'>,
  variant: NextBarVariant,
  input: NextBarInput,
  labelOverride?: string,
): NextBarButton {
  const labels: Record<Exclude<NextBarAction, 'stop'>, string> = {
    'approve-plan': NEXT_BAR_TEXTS.buttons.approvePlan,
    'approve-spec': NEXT_BAR_TEXTS.buttons.approveSpec,
    'ask-for-changes': NEXT_BAR_TEXTS.buttons.askForChanges,
    'start-build': NEXT_BAR_TEXTS.buttons.startBuild,
    'not-now': NEXT_BAR_TEXTS.buttons.notNow,
    'see-every-step': NEXT_BAR_TEXTS.buttons.seeEverySteps,
    pause: NEXT_BAR_TEXTS.buttons.pause,
    continue: NEXT_BAR_TEXTS.buttons.continue,
    revise: NEXT_BAR_TEXTS.buttons.reviseSpec,
    'stop-build': NEXT_BAR_TEXTS.buttons.stopBuild,
    'approve-result': NEXT_BAR_TEXTS.buttons.approveAndPush,
    'mark-done': NEXT_BAR_TEXTS.buttons.markDone,
    'not-yet': NEXT_BAR_TEXTS.buttons.notYet,
    'copy-ticket': NEXT_BAR_TEXTS.buttons.copyTicket,
    'start-next-feature': NEXT_BAR_TEXTS.buttons.startNextFeature,
    'open-pull-request': NEXT_BAR_TEXTS.buttons.openPullRequest,
  };
  return {
    action,
    label: labelOverride ?? labels[action],
    variant,
    disabledReason: reasonOf(action, input),
  };
}

/** The Stop button: always enabled (Design §2, rule 1). */
const STOP_BUTTON: NextBarButton = {
  action: 'stop',
  label: NEXT_BAR_TEXTS.buttons.stop,
  variant: 'secondary',
  disabledReason: null,
};

/** The amber bar of a build the app closed on (D59): Start build starts it again from the first step. */
function interruptedBar(input: NextBarInput): NextBar {
  return {
    style: 'amber',
    ...NEXT_BAR_TEXTS.build.interrupted,
    buttons: [actionButton('start-build', 'primary', input)],
  };
}

/** The working bar of a live build at implementing or reviewing (D59). */
function buildingBar(input: NextBarInput): NextBar {
  const build = input.build;
  if (build?.interrupted) return interruptedBar(input);
  if (build === null || !build.live) {
    // A build the bar cannot follow: the plain working text with no buttons, as before.
    return {
      style: 'working',
      sentence: NEXT_BAR_TEXTS.build.building,
      explanation: NEXT_BAR_TEXTS.build.buildingExplanation,
      buttons: [],
    };
  }
  const known = build.round !== null && build.round >= 1 && build.limit !== null;
  const sentence = known
    ? NEXT_BAR_TEXTS.build.buildingRound(build.round ?? 0, build.limit ?? 0)
    : NEXT_BAR_TEXTS.build.building;
  return {
    style: 'working',
    sentence,
    explanation: NEXT_BAR_TEXTS.build.buildingExplanation,
    buttons: [
      actionButton('see-every-step', 'secondary', input),
      actionButton('pause', 'ghost', input),
    ],
  };
}

/**
 * The amber bars of a finished build (D60, design-notes §8 rule 4): Approve and push before the approval; after it,
 * Mark as done once the work is pushed, or Push again after a failed push. A change round that runs gives the build's
 * working bar (D59), so the buttons follow the round. The ship facts of null count as not approved.
 */
function buildDoneBar(input: NextBarInput): NextBar {
  if (input.build?.live === true) return buildingBar(input);
  const text = NEXT_BAR_TEXTS.review;
  const ship = input.ship;
  if (ship === null || !ship.approved) {
    return {
      style: 'amber',
      ...text.approve,
      buttons: [
        actionButton('approve-result', 'gate', input, NEXT_BAR_TEXTS.buttons.approveAndPush),
        buildChangesButton(input),
        actionButton('not-yet', 'ghost', input),
      ],
    };
  }
  if (ship.pushed === true) {
    return {
      style: 'amber',
      ...text.pushed,
      buttons: [actionButton('mark-done', 'gate', input)],
    };
  }
  return {
    style: 'amber',
    ...text.pushFailed,
    buttons: [actionButton('approve-result', 'gate', input, NEXT_BAR_TEXTS.buttons.pushAgain)],
  };
}

/**
 * Ask for changes at build-done (D60). It is disabled with the fixed reason of BUILD_REASONS.noLive when no build of the
 * feature is live in this session; the other reasons of the bar come first. It is not the chat's own Ask for changes.
 */
function buildChangesButton(input: NextBarInput): NextBarButton {
  const button = actionButton('ask-for-changes', 'secondary', input);
  return {
    ...button,
    disabledReason: button.disabledReason ?? (input.buildLive ? null : BUILD_REASONS.noLive),
  };
}

/** The amber bar of a paused build: by the person (Continue, Stop) or by a spec problem (the three choices). */
function pausedBar(input: NextBarInput): NextBar {
  const build = input.build;
  if (build === null) {
    return { style: 'amber', ...NEXT_BAR_TEXTS.build.pausedBySpecProblem, buttons: [] };
  }
  if (build.interrupted) return interruptedBar(input);
  if (build.pausedBy === 'you') {
    return {
      style: 'amber',
      ...NEXT_BAR_TEXTS.build.pausedByYou,
      buttons: [
        actionButton('continue', 'primary', input),
        actionButton('stop-build', 'ghost', input),
      ],
    };
  }
  return {
    style: 'amber',
    ...NEXT_BAR_TEXTS.build.pausedBySpecProblem,
    buttons: [
      actionButton('revise', 'primary', input),
      actionButton('continue', 'secondary', input, NEXT_BAR_TEXTS.buttons.continueDeviation),
      actionButton('stop-build', 'ghost', input),
    ],
  };
}

/** The bar of a feature's node, for the states that are not a reply being written. */
function nodeBar(node: PathId, input: NextBarInput): NextBar {
  const text = NEXT_BAR_TEXTS.nodes;
  switch (node) {
    case 'idle':
      return { style: 'blue', ...text.idle, buttons: [] };
    case 'planning':
      if (input.questionOpen) {
        return { style: 'blue', ...text.planningQuestion, buttons: [] };
      }
      return {
        style: 'blue',
        ...text.planning,
        buttons: [
          actionButton('approve-plan', 'primary', input),
          actionButton('ask-for-changes', 'secondary', input),
        ],
      };
    case 'plan-approved':
      return { style: 'blue', ...text['plan-approved'], buttons: [] };
    case 'spec-drafted':
      return {
        style: 'amber',
        ...text['spec-drafted'],
        buttons: [
          actionButton('approve-spec', 'gate', input),
          actionButton('ask-for-changes', 'secondary', input),
        ],
      };
    case 'spec-approved':
      return {
        style: 'blue',
        sentence: text['spec-approved'].sentence,
        explanation: NEXT_BAR_TEXTS.build.startExplanation(input.build?.limit ?? null),
        buttons: [
          actionButton('start-build', 'primary', input),
          actionButton('not-now', 'ghost', input),
        ],
      };
    case 'spec-changed':
      return {
        style: 'amber',
        ...text['spec-changed'],
        buttons: [actionButton('approve-spec', 'gate', input)],
      };
    case 'implementing':
    case 'reviewing':
      return buildingBar(input);
    case 'paused':
      return pausedBar(input);
    case 'build-done':
      return buildDoneBar(input);
    case 'closed':
      return {
        style: 'green',
        ...NEXT_BAR_TEXTS.review.shipped,
        // The closed bar (AC4): Start next feature, Open pull request, then Copy ticket.
        buttons: [
          actionButton('start-next-feature', 'primary', input),
          actionButton('open-pull-request', 'secondary', input),
          actionButton('copy-ticket', 'secondary', input),
        ],
      };
  }
}

/**
 * The Next bar of the input (Design §2), applied in order: a reply being written gives the working bar with Stop; the
 * start screen and a chat-only session give their blue bars; a feature gives its node's bar. A feature with no node
 * (the input never has one) shows the idle bar.
 */
export function nextBarOf(input: NextBarInput): NextBar {
  if (input.running) {
    return {
      style: 'working',
      sentence: NEXT_BAR_TEXTS.working.sentence,
      explanation: NEXT_BAR_TEXTS.working.explanation,
      buttons: [STOP_BUTTON],
    };
  }
  if (input.screen === 'start') {
    return { style: 'blue', ...NEXT_BAR_TEXTS.startScreen, buttons: [] };
  }
  if (input.screen === 'chat') {
    return { style: 'blue', ...NEXT_BAR_TEXTS.chatOnly, buttons: [] };
  }
  return nodeBar(input.node ?? 'idle', input);
}

/** `{ project, feature }`: the Approve plan request, with exactly those keys (D58). */
export function parseApprovePlanRequest(
  value: unknown,
): ChatParse<{ project: string; feature: string }> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ok: false, reason: CHAT_REASONS.request };
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (keys.length !== 2 || keys[0] !== 'feature' || keys[1] !== 'project') {
    return { ok: false, reason: CHAT_REASONS.request };
  }
  if (!isProjectId(record['project']) || !isFeatureSlug(record['feature'])) {
    return { ok: false, reason: CHAT_REASONS.request };
  }
  return { ok: true, value: { project: record['project'], feature: record['feature'] } };
}
