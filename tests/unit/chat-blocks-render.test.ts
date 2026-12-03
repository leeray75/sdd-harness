import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EventLine } from '../../src/renderer/workspace/EventLine';
import { ChatView } from '../../src/renderer/workspace/ChatView';
import { Picker } from '../../src/renderer/workspace/Picker';
import { ProgressSteps } from '../../src/renderer/workspace/ProgressSteps';
import { QuestionCard } from '../../src/renderer/workspace/QuestionCard';
import { Receipt } from '../../src/renderer/workspace/Receipt';
import type { AskCard, ChatItem } from '../../src/shared/chat-sessions';

// The chat blocks of p5-chat-blocks (D53, Design §6 and §8), rendered to static markup. The renderer has no DOM test
// environment, so these checks read the markup: the elements, their states and the text they show.

const CARD: AskCard = {
  id: '11111111-2222-4333-8444-555555555555',
  kind: 'choice',
  question: 'Which path?',
  options: [
    { label: 'Plain', detail: 'The short one' },
    { label: 'Detailed', detail: 'More work' },
  ],
  recommended: 1,
  index: 1,
  total: 2,
};

const PICK: AskCard = {
  id: '22222222-2222-4333-8444-555555555555',
  kind: 'pick',
  question: 'Which item?',
  options: [{ label: 'Alpha' }, { label: 'Beta' }, { label: 'Gamma' }],
};

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(element);
}

describe('Receipt (D53, Design §6)', () => {
  it('has a blue tone by default, and amber and green are props of their own', () => {
    expect(render(createElement(Receipt, { text: 'Plain' }))).toContain('receipt--blue');
    expect(render(createElement(Receipt, { text: 'x', tone: 'amber' }))).toContain(
      'receipt--amber',
    );
    expect(render(createElement(Receipt, { text: 'x', tone: 'green' }))).toContain(
      'receipt--green',
    );
  });

  it('shows its text as plain text, so markup in a label is not made into an element', () => {
    const markup = render(createElement(Receipt, { text: '<b>Plain</b>' }));
    expect(markup).toContain('&lt;b&gt;Plain&lt;/b&gt;');
    expect(markup).not.toContain('<b>');
  });
});

describe('EventLine (D53)', () => {
  it('shows the given text between two rules', () => {
    const markup = render(
      createElement(EventLine, { text: 'Spec locked · code changes are now allowed' }),
    );
    expect(markup).toContain('Spec locked · code changes are now allowed');
    expect(markup.match(/event-line__rule/g)).toHaveLength(2);
  });
});

describe('ProgressSteps (D53, Design §6)', () => {
  it('shows a check for a done step and a cross for a refused one', () => {
    const markup = render(
      createElement(ProgressSteps, {
        steps: [
          { text: 'Read a.md', ok: true },
          { text: "Couldn't write b.md", ok: false },
        ],
        live: false,
      }),
    );
    expect(markup).toContain('Read a.md');
    expect(markup).toContain('progress-steps__row--refused');
    expect(markup).not.toContain('aria-busy');
    expect(markup).not.toContain('progress-steps__spinner');
  });

  it('shows the last step as the current one with a spinner while the reply is live', () => {
    const markup = render(
      createElement(ProgressSteps, {
        steps: [
          { text: 'Read a.md', ok: true },
          { text: 'Searched the project', ok: true },
        ],
        live: true,
      }),
    );
    expect(markup).toContain('progress-steps__spinner');
    expect(markup).toContain('aria-busy="true"');
  });

  it('shows the +<n> more step as plain text, with no check', () => {
    const markup = render(
      createElement(ProgressSteps, {
        steps: [
          { text: 'Read a.md', ok: true },
          { text: '+3 more', ok: true },
        ],
        live: false,
      }),
    );
    expect(markup).toContain('<li class="progress-steps__more">+3 more</li>');
  });

  it('renders nothing for no steps', () => {
    expect(render(createElement(ProgressSteps, { steps: [], live: false }))).toBe('');
  });
});

describe('QuestionCard (D53, Design §6 and §8)', () => {
  it('is a fieldset with the question, the count, and the recommended option first and marked', () => {
    const markup = render(
      createElement(QuestionCard, {
        card: CARD,
        answer: null,
        open: true,
        disabled: false,
        onAnswer: () => undefined,
      }),
    );
    expect(markup).toContain('<fieldset');
    expect(markup).toContain('<legend');
    expect(markup).toContain('Which path?');
    expect(markup).toContain('Question 1 of 2');
    expect(markup.indexOf('Detailed')).toBeLessThan(markup.indexOf('Plain'));
    expect(markup).toContain('Recommended');
    expect(markup).not.toContain('disabled=""');
  });

  it('an open card with no answer is answerable: its radios are not disabled', () => {
    const markup = render(
      createElement(QuestionCard, {
        card: CARD,
        answer: null,
        open: true,
        disabled: false,
        onAnswer: () => undefined,
      }),
    );
    expect(markup.match(/type="radio"/g)).toHaveLength(2);
    expect(markup).not.toContain('Not answered');
  });

  it('an answered card checks the chosen option and disables every input', () => {
    const markup = render(
      createElement(QuestionCard, {
        card: CARD,
        answer: { choice: 0 },
        open: false,
        disabled: false,
        onAnswer: () => undefined,
      }),
    );
    expect(markup).toContain('disabled=""');
    expect(markup).toMatch(/<input(?=[^>]*value="0")(?=[^>]*checked="")[^>]*>/);
  });

  it('a typed answer reads Answered in your own words', () => {
    const markup = render(
      createElement(QuestionCard, {
        card: CARD,
        answer: 'typed',
        open: false,
        disabled: false,
        onAnswer: () => undefined,
      }),
    );
    expect(markup).toContain('Answered in your own words');
  });

  it('an older unanswered card reads Not answered and is disabled', () => {
    const markup = render(
      createElement(QuestionCard, {
        card: CARD,
        answer: null,
        open: false,
        disabled: false,
        onAnswer: () => undefined,
      }),
    );
    expect(markup).toContain('Not answered');
    expect(markup).toContain('disabled=""');
  });

  it('a read-only or running state disables the open card too', () => {
    const markup = render(
      createElement(QuestionCard, {
        card: CARD,
        answer: null,
        open: true,
        disabled: true,
        onAnswer: () => undefined,
      }),
    );
    expect(markup).toContain('disabled=""');
  });
});

describe('Picker (D53, Design §6)', () => {
  it('has a search field, radio rows and a Confirm button that starts disabled', () => {
    const markup = render(
      createElement(Picker, {
        card: PICK,
        answer: null,
        open: true,
        disabled: false,
        onAnswer: () => undefined,
      }),
    );
    expect(markup).toContain('type="search"');
    expect(markup.match(/type="radio"/g)).toHaveLength(3);
    expect(markup).toMatch(/class="picker__confirm"[^>]*disabled=""/);
  });

  it('an answered picker checks the chosen row, disables everything and shows no Confirm', () => {
    const markup = render(
      createElement(Picker, {
        card: PICK,
        answer: { choice: 1 },
        open: false,
        disabled: false,
        onAnswer: () => undefined,
      }),
    );
    expect(markup).not.toContain('picker__confirm');
    expect(markup).toMatch(/<input(?=[^>]*value="1")(?=[^>]*checked="")[^>]*>/);
    expect(markup).toContain('disabled=""');
  });
});

describe('ChatView: the blocks in file order (D53)', () => {
  const USER = '33333333-3333-4333-8444-555555555555';
  const REPLY = '44444444-4444-4444-8444-555555555555';
  const items: ChatItem[] = [
    { kind: 'message', message: { id: USER, role: 'user', text: 'Plan it.', at: 1 } },
    {
      kind: 'message',
      message: {
        id: REPLY,
        role: 'assistant',
        text: 'Which one?',
        at: 2,
        steps: [{ text: 'Read a.md', ok: true }],
        ask: CARD,
      },
    },
    { kind: 'answer', card: CARD.id, at: 3, choice: 1 },
    { kind: 'event', event: 'feature-started', feature: 'p5-x', at: 4 },
  ];

  const base = {
    items,
    skipped: 0,
    readOnly: false,
    sessionKey: 'session-1',
    live: null,
    openCard: null,
    onAnswer: () => undefined,
  };

  it('shows the steps, the card, its receipt with the label, and the event line in order', () => {
    const markup = render(createElement(ChatView, base));
    expect(markup).toContain('Read a.md');
    expect(markup).toContain('Question 1 of 2');
    const receipt = markup.indexOf('receipt--blue');
    expect(receipt).toBeGreaterThan(markup.indexOf('Question 1 of 2'));
    expect(markup).toContain('>Detailed<');
    expect(markup).toContain('Started the feature p5-x');
    expect(markup.indexOf('Started the feature p5-x')).toBeGreaterThan(receipt);
  });

  it('a read-only session disables every input of every block', () => {
    const markup = render(
      createElement(ChatView, {
        ...base,
        readOnly: true,
        items: items.slice(0, 2),
        openCard: CARD.id,
      }),
    );
    expect(markup).toContain('<fieldset class="question-card" disabled=""');
    expect(markup).toContain('disabled=""');
  });

  it('a reply being written disables the open card inputs', () => {
    const markup = render(
      createElement(ChatView, {
        ...base,
        items: items.slice(0, 2),
        openCard: CARD.id,
        live: { text: '', startedAt: 0, steps: [] },
      }),
    );
    expect(markup).toContain('disabled=""');
  });

  it('shows the text of a model as plain text, with no element from the markup', () => {
    const markup = render(
      createElement(ChatView, {
        ...base,
        items: [
          { kind: 'message', message: { id: REPLY, role: 'assistant', text: '<b>hi</b>', at: 2 } },
        ],
      }),
    );
    expect(markup).toContain('&lt;b&gt;hi&lt;/b&gt;');
    expect(markup).not.toContain('<b>');
  });
});
