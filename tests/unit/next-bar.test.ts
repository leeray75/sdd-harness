import { describe, expect, it } from 'vitest';
import {
  NEXT_BAR_TEXTS,
  nextBarOf,
  parseApprovePlanRequest,
  type NextBarInput,
} from '../../src/shared/next-bar';
import { CHAT_RUN_REASONS } from '../../src/shared/chat-run';
import { BUILD_REASONS } from '../../src/shared/build-run';
import type { ShipState } from '../../src/shared/bridge';
import { READ_ONLY_TEXT } from '../../src/shared/workspace-sidebar';
import { PATH_IDS } from '../../src/shared/workflow';

// The Next bar's derivation (p6-next-bar, D58, Design §2 and AC1): every row of the node table, the start screen and
// the chat-only session, the running rule, the disabled reasons in their order, and the Approve plan request.

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const TEXTS = NEXT_BAR_TEXTS.nodes;

const SHIP_NOT_APPROVED: ShipState = {
  approved: false,
  pushed: null,
  commit: null,
  branch: 'feature/x',
  proposedMessage: 'T-1: Ship',
};
const SHIP_PUSHED: ShipState = {
  ...SHIP_NOT_APPROVED,
  approved: true,
  pushed: true,
  commit: 'abc1234',
};
const SHIP_PUSH_FAILED: ShipState = { ...SHIP_NOT_APPROVED, approved: true, pushed: false };

function feature(overrides: Partial<NextBarInput> = {}): NextBarInput {
  return {
    screen: 'feature',
    node: 'idle',
    running: false,
    questionOpen: false,
    hasSession: true,
    readOnly: false,
    noModel: false,
    build: null,
    ship: null,
    pushed: false,
    hasRepo: false,
    buildLive: false,
    ...overrides,
  };
}

/** A build of the feature: the fields the bar reads, with the defaults of a live build with no pause. */
function buildOf(overrides: Partial<NonNullable<NextBarInput['build']>> = {}) {
  return {
    live: true,
    interrupted: false,
    pausedBy: null,
    pauseRequested: false,
    revisionsLeft: 2,
    round: 1,
    limit: 3,
    ...overrides,
  };
}

describe('nextBarOf: the node table (Design §2)', () => {
  it('gives idle the blue bar with no buttons', () => {
    const bar = nextBarOf(feature({ node: 'idle' }));
    expect(bar).toEqual({ style: 'blue', ...TEXTS.idle, buttons: [] });
    expect(bar.sentence).toBe('Tell Claude what to build');
  });

  it('gives planning with a question open the blue bar with no buttons', () => {
    const bar = nextBarOf(feature({ node: 'planning', questionOpen: true }));
    expect(bar).toEqual({ style: 'blue', ...TEXTS.planningQuestion, buttons: [] });
    expect(bar.sentence).toBe("Answer Claude's question");
  });

  it('gives planning without a question the blue bar with Approve plan and Ask for changes', () => {
    const bar = nextBarOf(feature({ node: 'planning' }));
    expect(bar.style).toBe('blue');
    expect(bar.sentence).toBe('Approve the plan so Claude can write the spec');
    expect(bar.explanation).toBe(
      'Read it in the Plan tab. Claude then writes the spec, the tasks and the ticket draft.',
    );
    expect(bar.buttons).toEqual([
      { action: 'approve-plan', label: 'Approve plan', variant: 'primary', disabledReason: null },
      {
        action: 'ask-for-changes',
        label: 'Ask for changes',
        variant: 'secondary',
        disabledReason: null,
      },
    ]);
  });

  it('gives plan-approved the blue bar with no buttons', () => {
    const bar = nextBarOf(feature({ node: 'plan-approved' }));
    expect(bar).toEqual({ style: 'blue', ...TEXTS['plan-approved'], buttons: [] });
    expect(bar.sentence).toBe('Claude writes the spec next');
  });

  it('gives spec-drafted the amber bar with Approve spec (gate) and Ask for changes', () => {
    const bar = nextBarOf(feature({ node: 'spec-drafted' }));
    expect(bar.style).toBe('amber');
    expect(bar.sentence).toBe('Approve the spec so Claude can start coding');
    expect(bar.explanation).toBe(
      'Only you can approve. It locks this version; any later edit asks you again.',
    );
    expect(bar.buttons).toEqual([
      { action: 'approve-spec', label: 'Approve spec', variant: 'gate', disabledReason: null },
      {
        action: 'ask-for-changes',
        label: 'Ask for changes',
        variant: 'secondary',
        disabledReason: null,
      },
    ]);
  });

  it('gives spec-approved the blue bar with Start build and Not now (row 4)', () => {
    const bar = nextBarOf(feature({ node: 'spec-approved' }));
    expect(bar.style).toBe('blue');
    expect(bar.sentence).toBe('Start the build');
    expect(bar.explanation).toBe(
      'Up to 3 review rounds. You approve the result before anything is committed.',
    );
    expect(bar.buttons).toEqual([
      { action: 'start-build', label: 'Start build', variant: 'primary', disabledReason: null },
      { action: 'not-now', label: 'Not now', variant: 'ghost', disabledReason: null },
    ]);
  });

  it('gives spec-changed the amber bar with Approve spec (gate) only', () => {
    const bar = nextBarOf(feature({ node: 'spec-changed' }));
    expect(bar.style).toBe('amber');
    expect(bar.sentence).toBe('Approve the changed spec');
    expect(bar.explanation).toBe('It changed after approval, so the build waits for you.');
    expect(bar.buttons).toEqual([
      { action: 'approve-spec', label: 'Approve spec', variant: 'gate', disabledReason: null },
    ]);
  });

  it.each(['implementing', 'reviewing'] as const)(
    'gives %s the working bar with no buttons (row 4)',
    (node) => {
      const bar = nextBarOf(feature({ node }));
      expect(bar.style).toBe('working');
      expect(bar.sentence).toBe('Building');
      expect(bar.explanation).toBe("Keep chatting; you'll be notified when it needs you.");
      expect(bar.buttons).toEqual([]);
    },
  );

  it('gives paused the amber bar with no buttons (row 4)', () => {
    const bar = nextBarOf(feature({ node: 'paused' }));
    expect(bar).toEqual({ style: 'amber', ...TEXTS.paused, buttons: [] });
    expect(bar.sentence).toBe('The build is paused on a spec problem');
  });

  it('gives build-done the amber approve bar with its three buttons before the approval (row 5)', () => {
    const bar = nextBarOf(
      feature({ node: 'build-done', ship: SHIP_NOT_APPROVED, buildLive: true }),
    );
    expect(bar).toEqual({
      style: 'amber',
      ...NEXT_BAR_TEXTS.review.approve,
      buttons: [
        {
          action: 'approve-result',
          label: 'Approve & push',
          variant: 'gate',
          disabledReason: null,
        },
        {
          action: 'ask-for-changes',
          label: 'Ask for changes',
          variant: 'secondary',
          disabledReason: null,
        },
        { action: 'not-yet', label: 'Not yet', variant: 'ghost', disabledReason: null },
      ],
    });
  });

  it('disables Ask for changes at build-done with the noLive reason when no build is live here', () => {
    const bar = nextBarOf(
      feature({ node: 'build-done', ship: SHIP_NOT_APPROVED, buildLive: false }),
    );
    const ask = bar.buttons.find((button) => button.action === 'ask-for-changes');
    expect(ask?.disabledReason).toBe(BUILD_REASONS.noLive);
  });

  it('shows Mark as done once the approved work is pushed, and Push again after a failed push', () => {
    const pushed = nextBarOf(feature({ node: 'build-done', ship: SHIP_PUSHED, buildLive: true }));
    expect(pushed.sentence).toBe('Committed and pushed. Mark the feature done');
    expect(pushed.buttons).toEqual([
      { action: 'mark-done', label: 'Mark as done', variant: 'gate', disabledReason: null },
    ]);
    const failed = nextBarOf(
      feature({ node: 'build-done', ship: SHIP_PUSH_FAILED, buildLive: true }),
    );
    expect(failed.sentence).toBe('The push failed');
    expect(failed.buttons).toEqual([
      { action: 'approve-result', label: 'Push again', variant: 'gate', disabledReason: null },
    ]);
  });

  it('gives the build working bar while a change round runs at build-done (D59)', () => {
    const bar = nextBarOf(
      feature({ node: 'build-done', build: buildOf({ live: true }), buildLive: true }),
    );
    expect(bar.style).toBe('working');
    expect(bar.buttons.map((button) => button.action)).toEqual(['see-every-step', 'pause']);
  });

  it('gives closed the green bar: Start next feature, Open pull request, then Copy ticket (D61, AC4)', () => {
    const bar = nextBarOf(
      feature({ node: 'closed', ship: SHIP_PUSHED, pushed: true, hasRepo: true, buildLive: false }),
    );
    expect(bar).toEqual({
      style: 'green',
      sentence: 'Shipped. Start the next feature?',
      explanation: 'Starts fresh with a short summary of this one.',
      buttons: [
        {
          action: 'start-next-feature',
          label: 'Start next feature',
          variant: 'primary',
          disabledReason: null,
        },
        {
          action: 'open-pull-request',
          label: 'Open pull request',
          variant: 'secondary',
          disabledReason: null,
        },
        { action: 'copy-ticket', label: 'Copy ticket', variant: 'secondary', disabledReason: null },
      ],
    });
    expect(NEXT_BAR_TEXTS.buttons.startNextFeature).toBe('Start next feature');
    expect(NEXT_BAR_TEXTS.buttons.openPullRequest).toBe('Open pull request');
  });

  it('disables Open pull request with its reason when the branch is not pushed, or the project has no repository', () => {
    const notPushed = nextBarOf(
      feature({ node: 'closed', ship: SHIP_PUSH_FAILED, pushed: false, hasRepo: true }),
    );
    expect(notPushed.buttons[1]?.disabledReason).toBe('The branch has not been pushed yet');
    const noRepo = nextBarOf(
      feature({ node: 'closed', ship: SHIP_PUSHED, pushed: true, hasRepo: false }),
    );
    expect(noRepo.buttons[1]?.disabledReason).toBe('This project has no GitHub repository');
    expect(noRepo.buttons[0]?.disabledReason).toBeNull();
    expect(noRepo.buttons[2]?.disabledReason).toBeNull();
  });

  it('disables Start next feature and Open pull request with the read-only text, and keeps Copy ticket and Not yet', () => {
    const closed = nextBarOf(
      feature({ node: 'closed', ship: SHIP_PUSHED, pushed: true, hasRepo: true, readOnly: true }),
    );
    expect(closed.buttons[0]?.disabledReason).toBe(READ_ONLY_TEXT);
    expect(closed.buttons[1]?.disabledReason).toBe(READ_ONLY_TEXT);
    expect(closed.buttons[2]?.disabledReason).toBeNull();
    const notYet = nextBarOf(
      feature({ node: 'build-done', ship: SHIP_NOT_APPROVED, readOnly: true }),
    );
    expect(notYet.buttons.find((button) => button.action === 'not-yet')?.disabledReason).toBeNull();
  });

  it('gives the texts of the copy and the pull request reasons the same wording as the calls', () => {
    expect(NEXT_BAR_TEXTS.reasons.copyFailed).toBe('Could not copy. Try again.');
    expect(NEXT_BAR_TEXTS.reasons.notPushed).toBe('The branch has not been pushed yet');
    expect(NEXT_BAR_TEXTS.reasons.noRepo).toBe('This project has no GitHub repository');
  });

  it('gives every path node a bar with a style, a sentence and an explanation', () => {
    for (const node of PATH_IDS) {
      const bar = nextBarOf(feature({ node }));
      expect(bar.sentence.length).toBeGreaterThan(0);
      expect(bar.explanation.length).toBeGreaterThan(0);
      expect(['amber', 'blue', 'working', 'green']).toContain(bar.style);
    }
  });
});

describe('nextBarOf: the start screen and a chat-only session', () => {
  it('gives the start screen the blue bar with no buttons', () => {
    const bar = nextBarOf({ ...feature(), screen: 'start', node: null });
    expect(bar).toEqual({
      style: 'blue',
      sentence: 'Pick how to start the feature',
      explanation: 'Choose a ticket, a spec you already have, or describe it.',
      buttons: [],
    });
  });

  it('gives a chat-only session the blue bar with no buttons', () => {
    const bar = nextBarOf({ ...feature(), screen: 'chat', node: null, hasSession: true });
    expect(bar).toEqual({
      style: 'blue',
      sentence: 'Tell Claude what to build',
      explanation: 'Claude asks its questions here, then writes a plan.',
      buttons: [],
    });
  });
});

describe('nextBarOf: a reply being written', () => {
  const screens: NextBarInput[] = [
    { ...feature(), screen: 'start', node: null },
    { ...feature(), screen: 'chat', node: null },
    ...PATH_IDS.map((node) => feature({ node })),
  ];

  it('gives the working bar with Stop for every screen and node', () => {
    for (const input of screens) {
      const bar = nextBarOf({ ...input, running: true });
      expect(bar.style).toBe('working');
      expect(bar.sentence).toBe('Claude is working');
      expect(bar.explanation).toBe(
        "Replies appear in the chat as they're written. Stop ends this reply.",
      );
      expect(bar.buttons).toEqual([
        { action: 'stop', label: 'Stop', variant: 'secondary', disabledReason: null },
      ]);
    }
  });

  it('keeps Stop enabled when the project is read-only or no model is connected', () => {
    const bar = nextBarOf(
      feature({ node: 'spec-drafted', running: true, readOnly: true, noModel: true }),
    );
    expect(bar.buttons).toHaveLength(1);
    expect(bar.buttons[0]?.disabledReason).toBeNull();
  });
});

describe('nextBarOf: disabled reasons, in order', () => {
  it('disables every button but Stop with the read-only text when the project is unreachable', () => {
    const planning = nextBarOf(
      feature({ node: 'planning', readOnly: true, noModel: true, hasSession: false }),
    );
    expect(planning.buttons.map((b) => b.disabledReason)).toEqual([READ_ONLY_TEXT, READ_ONLY_TEXT]);

    const drafted = nextBarOf(feature({ node: 'spec-drafted', readOnly: true }));
    expect(drafted.buttons.map((b) => b.disabledReason)).toEqual([READ_ONLY_TEXT, READ_ONLY_TEXT]);

    const changed = nextBarOf(feature({ node: 'spec-changed', readOnly: true }));
    expect(changed.buttons[0]?.disabledReason).toBe(READ_ONLY_TEXT);
  });

  it('gives Approve plan and Ask for changes the no-model reason when no model is connected', () => {
    const bar = nextBarOf(feature({ node: 'planning', noModel: true }));
    expect(bar.buttons.map((b) => b.disabledReason)).toEqual([
      CHAT_RUN_REASONS.noModel,
      CHAT_RUN_REASONS.noModel,
    ]);
  });

  it('gives Approve spec no reason for a missing model, and no reason for a missing session', () => {
    const drafted = nextBarOf(feature({ node: 'spec-drafted', noModel: true, hasSession: false }));
    expect(drafted.buttons[0]?.disabledReason).toBeNull();
    expect(drafted.buttons[1]?.disabledReason).toBe(CHAT_RUN_REASONS.noModel);

    const changed = nextBarOf(feature({ node: 'spec-changed', noModel: true, hasSession: false }));
    expect(changed.buttons[0]?.disabledReason).toBeNull();
  });

  it('gives Approve plan the no-session reason when there is no chat, and Ask for changes none', () => {
    const bar = nextBarOf(feature({ node: 'planning', hasSession: false }));
    expect(bar.buttons[0]?.disabledReason).toBe('This feature has no chat to continue in');
    expect(bar.buttons[1]?.disabledReason).toBeNull();
  });

  it('applies read-only before no model, and no model before no session', () => {
    const all = nextBarOf(
      feature({ node: 'planning', readOnly: true, noModel: true, hasSession: false }),
    );
    expect(all.buttons[0]?.disabledReason).toBe(READ_ONLY_TEXT);

    const noModel = nextBarOf(feature({ node: 'planning', noModel: true, hasSession: false }));
    expect(noModel.buttons[0]?.disabledReason).toBe(CHAT_RUN_REASONS.noModel);
  });

  it('exposes the texts table with the reasons it uses', () => {
    expect(NEXT_BAR_TEXTS.reasons.readOnly).toBe(READ_ONLY_TEXT);
    expect(NEXT_BAR_TEXTS.reasons.noModel).toBe(CHAT_RUN_REASONS.noModel);
    expect(NEXT_BAR_TEXTS.changePlaceholder).toBe('Say what to change');
    expect(NEXT_BAR_TEXTS.reasons.copyFailed).toBe('Could not copy. Try again.');
  });
});

describe('parseApprovePlanRequest', () => {
  it('accepts exactly a project id and a feature slug', () => {
    expect(parseApprovePlanRequest({ project: PROJECT, feature: 'p6-next-bar' })).toEqual({
      ok: true,
      value: { project: PROJECT, feature: 'p6-next-bar' },
    });
  });

  it.each([
    ['a missing key', { project: PROJECT }],
    ['an extra key', { project: PROJECT, feature: 'p6-next-bar', extra: 1 }],
    ['a bad project id', { project: 'dev/../x', feature: 'p6-next-bar' }],
    ['a bad feature slug', { project: PROJECT, feature: 'Not A Slug!' }],
    ['a non-string feature', { project: PROJECT, feature: 7 }],
    ['an array', [PROJECT, 'p6-next-bar']],
    ['null', null],
    ['a string', 'p6-next-bar'],
  ])('refuses %s with the fixed request text', (_name, value) => {
    const result = parseApprovePlanRequest(value);
    expect(result).toEqual({ ok: false, reason: 'the request is not valid' });
  });
});

describe('nextBarOf: the build rows (D59)', () => {
  const START = { action: 'start-build', label: 'Start build', variant: 'primary' };
  const SEE = { action: 'see-every-step', label: 'See every step', variant: 'secondary' };
  const PAUSE = { action: 'pause', label: 'Pause', variant: 'ghost' };
  const CONTINUE = { action: 'continue', label: 'Continue', variant: 'primary' };
  const REVISE = { action: 'revise', label: 'Revise the spec', variant: 'primary' };
  const DEVIATION = {
    action: 'continue',
    label: 'Continue as a deviation',
    variant: 'secondary',
  };
  const STOP_BUILD = { action: 'stop-build', label: 'Stop the build', variant: 'ghost' };
  const shape = (buttons: { action: string; label: string; variant: string }[]) =>
    buttons.map(({ action, label, variant }) => ({ action, label, variant }));

  it('gives spec-approved the limit from the build, and the default of 3 when there is none', () => {
    const limited = nextBarOf(feature({ node: 'spec-approved', build: buildOf({ limit: 2 }) }));
    expect(limited.explanation).toBe(
      'Up to 2 review rounds. You approve the result before anything is committed.',
    );
  });

  it('disables Start build with the no-model reason, and Not now is never disabled', () => {
    const bar = nextBarOf(feature({ node: 'spec-approved', noModel: true }));
    expect(bar.buttons[0]?.disabledReason).toBe(CHAT_RUN_REASONS.noModel);
    expect(bar.buttons[1]?.disabledReason).toBeNull();
  });

  it('disables every build button with the read-only text first when the project is unreachable', () => {
    const start = nextBarOf(feature({ node: 'spec-approved', readOnly: true, noModel: true }));
    expect(start.buttons.map((b) => b.disabledReason)).toEqual([READ_ONLY_TEXT, READ_ONLY_TEXT]);
    const paused = nextBarOf(
      feature({
        node: 'paused',
        readOnly: true,
        build: buildOf({ pausedBy: 'spec problem', revisionsLeft: 0 }),
      }),
    );
    expect(paused.buttons.map((b) => b.disabledReason)).toEqual([
      READ_ONLY_TEXT,
      READ_ONLY_TEXT,
      READ_ONLY_TEXT,
    ]);
  });

  it('gives an interrupted build the amber bar with Start build', () => {
    for (const node of ['implementing', 'reviewing', 'paused'] as const) {
      const bar = nextBarOf(
        feature({ node, build: buildOf({ live: false, interrupted: true, pausedBy: null }) }),
      );
      expect(bar.style).toBe('amber');
      expect(bar.sentence).toBe('The build stopped when the app closed');
      expect(bar.explanation).toBe(
        'Start it again; it begins from the first step, on the code as it is.',
      );
      expect(shape(bar.buttons)).toEqual([START]);
    }
  });

  it('gives a live build the working bar with See every step and Pause, and the round', () => {
    const bar = nextBarOf(feature({ node: 'reviewing', build: buildOf({ round: 2, limit: 3 }) }));
    expect(bar.style).toBe('working');
    expect(bar.sentence).toBe('Building · review round 2 of 3');
    expect(bar.explanation).toBe("Keep chatting; you'll be notified when it needs you.");
    expect(bar.buttons.map(({ action, label, variant }) => ({ action, label, variant }))).toEqual([
      SEE,
      PAUSE,
    ]);
    expect(bar.buttons.map((b) => b.disabledReason)).toEqual([null, null]);
  });

  it('says only "Building" while the round or the limit is not known', () => {
    expect(
      nextBarOf(feature({ node: 'implementing', build: buildOf({ round: 0 }) })).sentence,
    ).toBe('Building');
    expect(
      nextBarOf(feature({ node: 'implementing', build: buildOf({ round: 1, limit: null }) }))
        .sentence,
    ).toBe('Building');
  });

  it('disables Pause with the pausing reason once a pause is requested', () => {
    const bar = nextBarOf(
      feature({ node: 'implementing', build: buildOf({ pauseRequested: true }) }),
    );
    expect(bar.buttons[0]?.disabledReason).toBeNull();
    expect(bar.buttons[1]?.disabledReason).toBe('Pausing after this step');
  });

  it('gives a pause by you the amber bar with Continue and Stop the build', () => {
    const bar = nextBarOf(feature({ node: 'paused', build: buildOf({ pausedBy: 'you' }) }));
    expect(bar.style).toBe('amber');
    expect(bar.sentence).toBe('The build is paused');
    expect(bar.explanation).toBe('It stopped after the last step. Continue, or stop the build.');
    expect(bar.buttons.map(({ action, label, variant }) => ({ action, label, variant }))).toEqual([
      CONTINUE,
      STOP_BUILD,
    ]);
    expect(bar.buttons.map((b) => b.disabledReason)).toEqual([null, null]);
  });

  it('gives a spec-problem pause the three choices, with Revise recommended', () => {
    const bar = nextBarOf(
      feature({ node: 'paused', build: buildOf({ pausedBy: 'spec problem', revisionsLeft: 1 }) }),
    );
    expect(bar.style).toBe('amber');
    expect(bar.sentence).toBe('The build is paused on a spec problem');
    expect(bar.explanation).toBe('Choose in the chat: revise the spec, continue, or stop.');
    expect(bar.buttons.map(({ action, label, variant }) => ({ action, label, variant }))).toEqual([
      REVISE,
      DEVIATION,
      STOP_BUILD,
    ]);
    expect(bar.buttons.map((b) => b.disabledReason)).toEqual([null, null, null]);
  });

  it('disables Revise with the limit reason when no revisions are left', () => {
    const bar = nextBarOf(
      feature({ node: 'paused', build: buildOf({ pausedBy: 'spec problem', revisionsLeft: 0 }) }),
    );
    expect(bar.buttons[0]?.disabledReason).toBe(
      'The spec has been revised twice, which is the limit',
    );
    expect(bar.buttons[1]?.disabledReason).toBeNull();
  });

  it('keeps the paused bar without buttons when the build is not known', () => {
    const bar = nextBarOf(feature({ node: 'paused', build: null }));
    expect(bar.buttons).toEqual([]);
  });

  it('keeps a reply being written first: the working bar with Stop, ahead of the build', () => {
    const bar = nextBarOf(
      feature({ node: 'implementing', running: true, build: buildOf({ pausedBy: null }) }),
    );
    expect(bar.buttons).toEqual([
      { action: 'stop', label: 'Stop', variant: 'secondary', disabledReason: null },
    ]);
  });

  it('keeps spec-changed as it was, with Approve spec only', () => {
    const bar = nextBarOf(feature({ node: 'spec-changed', build: buildOf({ revisionsLeft: 0 }) }));
    expect(bar.buttons).toEqual([
      { action: 'approve-spec', label: 'Approve spec', variant: 'gate', disabledReason: null },
    ]);
  });
});
