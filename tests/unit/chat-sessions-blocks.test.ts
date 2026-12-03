import { describe, expect, it } from 'vitest';
import {
  answerPromptOf,
  cardHistoryText,
  openCardOf,
  parseAnswerLine,
  parseAnswerRequest,
  parseAskCard,
  parseEventLine,
  parseMessageLine,
  parseStepsValue,
  type AskCard,
  type ChatItem,
  type ChatMessage,
} from '../../src/shared/chat-sessions';

const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const ID3 = '33333333-3333-4333-8333-333333333333';
const PROJECT = 'dev';

function reply(extra: Record<string, unknown> = {}, text = 'Here is my plan.') {
  return { kind: 'message', id: ID, role: 'assistant', text, at: 5, ...extra };
}

function card(extra: Record<string, unknown> = {}) {
  return {
    id: ID2,
    kind: 'choice',
    question: 'Which path?',
    options: [{ label: 'Plain' }, { label: 'Detailed', detail: 'More work' }],
    ...extra,
  };
}

function okCard(extra: Record<string, unknown> = {}): AskCard {
  const parsed = parseAskCard(card(extra));
  if (!parsed.ok) throw new Error('the sample card must parse');
  return parsed.value;
}

describe('parseStepsValue (D53, Design §2)', () => {
  it('accepts 1 to 31 steps of text and a boolean', () => {
    expect(parseStepsValue([{ text: 'Read a.md', ok: true }])).toEqual({
      ok: true,
      value: [{ text: 'Read a.md', ok: true }],
    });
    const thirtyOne = Array.from({ length: 31 }, (_, at) => ({ text: `s${at}`, ok: true }));
    expect(parseStepsValue(thirtyOne).ok).toBe(true);
  });

  it('refuses an empty array, 32 steps, a long text and a non-boolean ok, with fixed reasons', () => {
    expect(parseStepsValue([]).ok).toBe(false);
    const tooMany = Array.from({ length: 32 }, () => ({ text: 'x', ok: true }));
    expect(parseStepsValue(tooMany).ok).toBe(false);
    expect(parseStepsValue([{ text: 'x'.repeat(161), ok: true }]).ok).toBe(false);
    expect(parseStepsValue([{ text: 'x', ok: 'yes' }]).ok).toBe(false);
    expect(parseStepsValue([{ text: 'x', ok: true, extra: 1 }]).ok).toBe(false);
  });
});

describe('parseAskCard (D53, Design §2)', () => {
  it('accepts a choice card with its optional fields', () => {
    const parsed = parseAskCard(card({ recommended: 1, index: 1, total: 2 }));
    expect(parsed).toEqual({
      ok: true,
      value: {
        id: ID2,
        kind: 'choice',
        question: 'Which path?',
        options: [{ label: 'Plain' }, { label: 'Detailed', detail: 'More work' }],
        recommended: 1,
        index: 1,
        total: 2,
      },
    });
  });

  it('refuses the whole card for each bad field', () => {
    expect(parseAskCard(card({ id: 'not-a-uuid' })).ok).toBe(false);
    expect(parseAskCard(card({ kind: 'radio' })).ok).toBe(false);
    expect(parseAskCard(card({ question: '' })).ok).toBe(false);
    expect(parseAskCard(card({ question: 'q'.repeat(501) })).ok).toBe(false);
    expect(parseAskCard(card({ options: [{ label: 'only' }] })).ok).toBe(false);
    expect(parseAskCard(card({ options: [{ label: 'l'.repeat(121) }, { label: 'b' }] })).ok).toBe(
      false,
    );
    expect(
      parseAskCard(card({ options: [{ label: 'a', detail: 'd'.repeat(201) }, { label: 'b' }] })).ok,
    ).toBe(false);
    expect(parseAskCard(card({ recommended: 2 })).ok).toBe(false);
    expect(parseAskCard(card({ index: 1 })).ok).toBe(false);
    expect(parseAskCard(card({ index: 2, total: 1 })).ok).toBe(false);
    expect(parseAskCard(card({ index: 1, total: 21 })).ok).toBe(false);
  });

  it('gives a pick card 1 to 50 options, and a choice card 2 to 4', () => {
    expect(parseAskCard({ ...card(), kind: 'pick', options: [{ label: 'only' }] }).ok).toBe(true);
    const fiftyOne = Array.from({ length: 51 }, (_, at) => ({ label: `i${at}` }));
    expect(parseAskCard({ ...card(), kind: 'pick', options: fiftyOne }).ok).toBe(false);
    const five = Array.from({ length: 5 }, (_, at) => ({ label: `c${at}` }));
    expect(parseAskCard({ ...card(), options: five }).ok).toBe(false);
  });
});

describe('parseMessageLine with the D53 keys', () => {
  it('reads steps and an ask on an assistant line', () => {
    const parsed = parseMessageLine(
      reply({ steps: [{ text: 'Read a.md', ok: true }], ask: card() }, ''),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.text).toBe('');
    expect(parsed.value.steps).toEqual([{ text: 'Read a.md', ok: true }]);
    expect(parsed.value.ask?.id).toBe(ID2);
    expect(parsed.value.status).toBeUndefined();
  });

  it('refuses an ask together with a status, and the new keys on a user line', () => {
    expect(parseMessageLine(reply({ ask: card(), status: 'stopped' })).ok).toBe(false);
    const user = { kind: 'message', id: ID, role: 'user', text: 'hi', at: 1, steps: [] };
    expect(parseMessageLine(user).ok).toBe(false);
  });

  it('keeps the empty text refusal for a reply without an ask', () => {
    expect(parseMessageLine(reply({}, '')).ok).toBe(false);
  });
});

describe('parseAnswerLine and parseEventLine (D53)', () => {
  it('reads a click answer and a typed answer, and refuses both or neither', () => {
    expect(parseAnswerLine({ kind: 'answer', card: ID2, at: 3, choice: 1 })).toEqual({
      ok: true,
      value: { card: ID2, at: 3, choice: 1 },
    });
    expect(parseAnswerLine({ kind: 'answer', card: ID2, at: 3, message: ID3 })).toEqual({
      ok: true,
      value: { card: ID2, at: 3, message: ID3 },
    });
    expect(parseAnswerLine({ kind: 'answer', card: ID2, at: 3 }).ok).toBe(false);
    expect(parseAnswerLine({ kind: 'answer', card: ID2, at: 3, choice: 0, message: ID3 }).ok).toBe(
      false,
    );
    expect(parseAnswerLine({ kind: 'answer', card: ID2, at: 3, choice: -1 }).ok).toBe(false);
    expect(parseAnswerLine({ kind: 'answer', card: 'x', at: 3, choice: 0 }).ok).toBe(false);
  });

  it('reads the two event names with a feature slug, and refuses any other', () => {
    expect(parseEventLine({ kind: 'event', event: 'spec-locked', feature: 'p5-x', at: 1 })).toEqual(
      { ok: true, value: { event: 'spec-locked', feature: 'p5-x', at: 1 } },
    );
    expect(
      parseEventLine({ kind: 'event', event: 'feature-started', feature: 'p5-x', at: 1 }).ok,
    ).toBe(true);
    expect(parseEventLine({ kind: 'event', event: 'other', feature: 'p5-x', at: 1 }).ok).toBe(
      false,
    );
    expect(
      parseEventLine({ kind: 'event', event: 'spec-locked', feature: 'Bad Slug', at: 1 }).ok,
    ).toBe(false);
  });

  it('parseAnswerRequest takes exactly its four keys', () => {
    const good = { project: PROJECT, session: ID, card: ID2, choice: 0 };
    expect(parseAnswerRequest(good).ok).toBe(true);
    expect(parseAnswerRequest({ ...good, extra: 1 }).ok).toBe(false);
    expect(parseAnswerRequest({ ...good, choice: 1.5 }).ok).toBe(false);
    expect(parseAnswerRequest({ ...good, card: 'nope' }).ok).toBe(false);
  });
});

describe('openCardOf (D53)', () => {
  const asked = (message: ChatMessage): ChatItem => ({ kind: 'message', message });
  const replyMessage: ChatMessage = {
    id: ID,
    role: 'assistant',
    text: 'Q',
    at: 1,
    ask: okCard(),
  };
  const user: ChatMessage = { id: ID3, role: 'user', text: 'hi', at: 0 };

  it('is the last reply card while it has no answer', () => {
    expect(openCardOf([asked(user), asked(replyMessage)])).toBe(ID2);
  });

  it('is null once the card is answered, or when the last reply asks nothing', () => {
    const answered: ChatItem = { kind: 'answer', card: ID2, at: 2, choice: 0 };
    expect(openCardOf([asked(replyMessage), answered])).toBeNull();
    const plain: ChatMessage = { id: ID, role: 'assistant', text: 'ok', at: 1 };
    expect(openCardOf([asked(replyMessage), asked(plain)])).toBeNull();
    expect(openCardOf([])).toBeNull();
  });
});

describe('history and answer prompt texts (D53)', () => {
  it('lists the question and the numbered options, with the recommended one marked', () => {
    const withRecommended = { ...okCard(), recommended: 1 };
    expect(cardHistoryText('Here is my plan.', withRecommended)).toBe(
      'Here is my plan.\n\nQuestion: Which path?\n1. Plain\n2. Detailed (recommended)',
    );
  });

  it('leaves out the blank line when the reply text is empty', () => {
    expect(cardHistoryText('', okCard())).toBe('Question: Which path?\n1. Plain\n2. Detailed');
  });

  it('builds the answer prompt from the question and the chosen label', () => {
    expect(answerPromptOf(okCard(), 1)).toBe('Answer to "Which path?": Detailed');
  });
});
