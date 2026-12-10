// The Builds page's decision screens rendered to static markup (p7-decision-screens, AC1, AC3, AC4, AC6, AC7): the banner,
// the two cards, the radio group with its disabled Revise and reason, the waiting line, the −/+ diff markers, the round
// limit's banner, table, failing criteria and options, and the stylesheet's tokens. The container's effects are not run
// here; the e2e covers them.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BuildsView, type BuildsViewProps } from '../../src/renderer/builds/BuildsPage';
import { RoundLimitScreen, limitTitleOf } from '../../src/renderer/builds/RoundLimitScreen';
import {
  SpecProblemScreen,
  SuggestedChangeBlock,
  bannerTextOf,
} from '../../src/renderer/builds/SpecProblemScreen';
import { CHOICE_TEXTS } from '../../src/shared/choice-texts';
import type { RoundLimitFacts, SpecProblemFacts } from '../../src/shared/decision-screens';
import { buildTasksOf } from '../../src/shared/build-tasks';

/** The markup with its quotes and ampersands read back as the text a reader sees. */
function textOf(html: string): string {
  return html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
}

/** The radio input whose value is the given id: its tag, with its attributes in whatever order the renderer wrote them. */
function inputOf(html: string, value: string): string {
  const tags = html.match(/<input[^>]*>/g) ?? [];
  return tags.find((tag) => tag.includes(`value="${value}"`)) ?? '';
}

const SPEC: SpecProblemFacts = {
  kind: 'spec-problem',
  problem: 'R1-2: contradictory',
  step: 'reviewer, round 1',
  specCard: 'the limit is 3 or 4',
  specFallback: false,
  sourceCard: 'SPECS.md line 5',
  sourceNamed: true,
  choices: [
    {
      id: 'revise',
      title: CHOICE_TEXTS.cards.revise.title,
      text: CHOICE_TEXTS.cards.revise.text,
      recommended: true,
      enabled: false,
      reason: CHOICE_TEXTS.limit,
    },
    {
      id: 'continue',
      title: CHOICE_TEXTS.cards.deviation.title,
      text: CHOICE_TEXTS.cards.deviation.text,
      recommended: false,
      enabled: true,
      reason: null,
    },
    {
      id: 'stop',
      title: CHOICE_TEXTS.cards.stop.title,
      text: CHOICE_TEXTS.cards.stop.text,
      recommended: false,
      enabled: true,
      reason: null,
    },
  ],
  revisionWaiting: false,
  suggestion: { kind: 'hint', text: 'name one value' },
  proposed: [],
};

const noop = () => Promise.resolve({ ok: true as const });

function spec(over: Partial<SpecProblemFacts> = {}): string {
  return textOf(
    renderToStaticMarkup(
      createElement(SpecProblemScreen, {
        facts: { ...SPEC, ...over },
        disabled: false,
        onChoice: noop,
        onBackToChat: () => undefined,
      }),
    ),
  );
}

describe('the spec-problem screen (AC1, AC7)', () => {
  it('draws the amber banner with its title and the line that says what was found and that the code is kept', () => {
    const html = spec();
    expect(html).toContain('Build paused: the problem is in the spec, not the code');
    expect(html).toContain('decision-banner--amber');
    expect(html).toContain(
      'The reviewer found: R1-2: contradictory. The code so far is kept, uncommitted.',
    );
    expect(bannerTextOf({ ...SPEC, step: 'writer, Mode 1', problem: '' })).toBe(
      'The code so far is kept, uncommitted.',
    );
  });

  it('draws the spec and the conflicting source as two labelled cards', () => {
    const html = spec();
    expect(html).toContain('>Spec</h3>');
    expect(html).toContain('>Conflicts with</h3>');
    expect(html).toContain('the limit is 3 or 4');
    expect(html).toContain('SPECS.md line 5');
  });

  it('marks a fallback text as a fallback, and the unnamed source with its fixed text', () => {
    const html = spec({
      specCard: 'R1-2: contradictory',
      specFallback: true,
      sourceCard: "The source isn't named in the report",
      sourceNamed: false,
    });
    expect(html).toContain('decision-card__text--fallback');
    expect(html).toContain("The source isn't named in the report");
  });

  it('draws the three choices as one radio group with a label, and Revise disabled with its reason', () => {
    const html = spec();
    expect(html).toContain('How do you want to handle it?');
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html).toMatch(/<fieldset[^>]*>\s*<legend[^>]*>How do you want to handle it\?<\/legend>/);
    expect(inputOf(html, 'revise')).toContain('disabled=""');
    expect(inputOf(html, 'continue')).not.toContain('disabled=""');
    expect(html).toContain(CHOICE_TEXTS.limit);
    expect(html).toMatch(/aria-describedby="[^"]+"/);
    expect(html).toContain('Recommended');
    expect(html).toContain('>Confirm<');
  });

  it('replaces the choices with one line and a Back to chat button while a revision waits', () => {
    const html = spec({ revisionWaiting: true });
    expect(html).toContain('The changed spec is waiting for your approval in the chat');
    expect(html).toContain('Back to chat');
    expect(html).not.toContain('type="radio"');
  });

  it('disables every input when the project is unreachable', () => {
    const html = textOf(
      renderToStaticMarkup(
        createElement(SpecProblemScreen, {
          facts: SPEC,
          disabled: true,
          onChoice: noop,
          onBackToChat: () => undefined,
        }),
      ),
    );
    expect(html.match(/type="radio"[^>]*disabled=""/g)).toHaveLength(3);
  });
});

describe('the suggested spec change block (AC3)', () => {
  it('draws the hint as text', () => {
    const html = textOf(
      renderToStaticMarkup(
        createElement(SuggestedChangeBlock, {
          suggestion: { kind: 'hint', text: 'name one value' },
        }),
      ),
    );
    expect(html).toContain('Suggested spec change');
    expect(html).toContain('name one value');
  });

  it('marks removed lines with a minus and added lines with a plus, and a gap with an ellipsis', () => {
    const html = textOf(
      renderToStaticMarkup(
        createElement(SuggestedChangeBlock, {
          suggestion: {
            kind: 'diff',
            lines: [
              { kind: 'gap', text: '…' },
              { kind: 'removed', text: 'the limit is 3' },
              { kind: 'added', text: 'the limit is 4' },
              { kind: 'context', text: '## Goals' },
            ],
          },
        }),
      ),
    );
    expect(html).toContain('decision-diff__line--removed');
    expect(html).toContain('decision-diff__line--added');
    expect(html).toMatch(/decision-diff__mark">−</);
    expect(html).toMatch(/decision-diff__mark">\+</);
    expect(html).toMatch(/decision-diff__mark">…</);
    expect(html).toContain('the limit is 3');
  });

  it('draws the fixed message as text when there is no diff', () => {
    const html = renderToStaticMarkup(
      createElement(SuggestedChangeBlock, {
        suggestion: { kind: 'message', text: 'No change drafted yet.' },
      }),
    );
    expect(html).toContain('No change drafted yet.');
    expect(html).not.toContain('decision-diff');
  });
});

describe('the Builds view with a decision screen (AC1, AC4)', () => {
  const tasks = buildTasksOf({
    tasksText: null,
    ledgerText: null,
    outcome: null,
    openIssues: [],
    proposed: ['The added one'],
  });
  const base: BuildsViewProps = {
    feature: 'p9-demo',
    node: null,
    ticket: '',
    opensIssue: false,
    branch: null,
    tasks,
    main: null,
    mainScreen: createElement('p', null, 'MAIN-SCREEN'),
    sideSuggestion: createElement('p', null, 'SIDE-SUGGESTION'),
    activity: null,
    ledgerText: null,
    unreachable: false,
    loaded: true,
    refusal: null,
    ledgerOpen: false,
    onBackToChat: () => undefined,
    onOpenTicket: () => undefined,
    onOpenLedger: () => undefined,
    onCloseLedger: () => undefined,
  };

  it('draws the screen in place of the main column, the suggestion above Activity, and the proposed note', () => {
    const html = textOf(renderToStaticMarkup(createElement(BuildsView, base)));
    expect(html).toContain('MAIN-SCREEN');
    expect(html).toContain('SIDE-SUGGESTION');
    expect(html).toContain('The added one');
    expect(html).toContain('Added only if you approve the changed spec.');
  });

  it('keeps the normal main column and omits the note when there is no screen and no proposed row', () => {
    const plain = buildTasksOf({
      tasksText: null,
      ledgerText: null,
      outcome: null,
      openIssues: [],
      proposed: [],
    });
    const html = textOf(
      renderToStaticMarkup(
        createElement(BuildsView, {
          ...base,
          tasks: plain,
          mainScreen: null,
          sideSuggestion: null,
        }),
      ),
    );
    expect(html).not.toContain('MAIN-SCREEN');
    expect(html).not.toContain('SIDE-SUGGESTION');
    expect(html).not.toContain('Added only if you approve the changed spec.');
  });
});

describe('the round-limit screen (AC6, AC7)', () => {
  const FACTS: RoundLimitFacts = {
    kind: 'round-limit',
    roundsUsed: 3,
    limit: 3,
    issuesLeft: 2,
    issues: [
      { id: 'R3-1', severity: 'major', location: 'src/a.ts:1', problem: 'first problem' },
      { id: 'R3-2', severity: 'minor', location: 'src/b.ts:9', problem: 'second problem' },
    ],
    failing: ['AC1'],
    choices: [
      {
        id: 'ask-for-changes',
        title: 'Ask for changes',
        text: '',
        recommended: true,
        enabled: true,
        reason: null,
      },
      {
        id: 'approve-and-push',
        title: 'Approve & push',
        text: '',
        recommended: false,
        enabled: true,
        reason: null,
      },
      {
        id: 'not-yet',
        title: 'Not yet',
        text: '',
        recommended: false,
        enabled: true,
        reason: null,
      },
    ],
  };

  function limit(over: Partial<RoundLimitFacts> = {}): string {
    return textOf(
      renderToStaticMarkup(
        createElement(RoundLimitScreen, {
          facts: { ...FACTS, ...over },
          rounds: null,
          disabled: false,
          onChoice: noop,
        }),
      ),
    );
  }

  it('draws the amber banner with "n of n rounds used · k issues left" and the stop line', () => {
    const html = limit();
    expect(limitTitleOf(FACTS)).toBe('3 of 3 rounds used · 2 issues left');
    expect(html).toContain('3 of 3 rounds used · 2 issues left');
    expect(html).toContain(
      "The app stops automatic fixing after 3 rounds so a build can't loop forever.",
    );
    expect(html).toContain('decision-banner--amber');
  });

  it('draws the open issues in a table with the columns Issue, Severity and Location, and the failing criteria', () => {
    const html = limit();
    expect(html).toContain('>The open issues</h2>');
    for (const head of ['Issue', 'Severity', 'Location']) {
      expect(html).toContain(`>${head}</th>`);
    }
    expect(html).toContain('first problem');
    expect(html).toContain('src/b.ts:9');
    expect(html).toContain('Failing criteria: AC1');
  });

  it('gives the singular heading for one issue, and "none" for an old ledger with no failing criteria', () => {
    const one = limit({
      issues: [FACTS.issues[0] as RoundLimitFacts['issues'][number]],
      issuesLeft: 1,
      failing: [],
    });
    expect(one).toContain('>The open issue</h2>');
    expect(one).not.toContain('>The open issues</h2>');
    expect(one).toContain('Failing criteria: none');
  });

  it('draws the three review actions as one radio group under "Your options", with Ask for changes recommended', () => {
    const html = limit();
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html).toMatch(/<legend[^>]*>Your options<\/legend>/);
    expect(html).toContain('Ask for changes');
    expect(html).toContain('Approve & push');
    expect(html).toContain('Not yet');
    expect(html).toContain('>Confirm<');
  });
});
