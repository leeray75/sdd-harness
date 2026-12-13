import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChatView } from '../../src/renderer/workspace/ChatView';
import type { ChatItem } from '../../src/shared/chat-sessions';

// The note under a chat reply (p9-usage-tracking, T6, G7, AC9), rendered to static markup like the other chat blocks.

const MESSAGE = '33333333-2222-4333-8444-555555555555';

describe('the note under a reply (G7, AC9)', () => {
  const base = {
    skipped: 0,
    readOnly: false,
    sessionKey: 'session-1',
    live: null,
    openCard: null,
    onAnswer: () => undefined,
  };

  function noteOf(message: Record<string, unknown>): string {
    const items: ChatItem[] = [
      {
        kind: 'message',
        message: { id: MESSAGE, role: 'assistant', text: 'Answer.', at: 2, ...message },
      },
    ];
    const markup = renderToStaticMarkup(createElement(ChatView, { ...base, items }));
    const match = /<span class="chat-msg__meta[^"]*">([^<]*)<\/span>/.exec(markup);
    return match?.[1] ?? '';
  }

  it('shows the tokens and the cost of a priced reply', () => {
    expect(noteOf({ tokens: 14200, cost: 60_000_000, unpriced: 0 })).toBe('14.2k tokens · $0.06');
  });

  it('shows the cost plus the unpriced tokens of a partly priced reply', () => {
    expect(noteOf({ tokens: 14200, cost: 60_000_000, unpriced: 3100 })).toBe(
      '14.2k tokens · $0.06 + 3.1k unpriced',
    );
  });

  it('shows the tokens alone when nothing is priced, and for an older message', () => {
    expect(noteOf({ tokens: 14200, unpriced: 14200 })).toBe('14.2k tokens');
    expect(noteOf({ tokens: 14200 })).toBe('14.2k tokens');
  });

  it('keeps the status text alone for a stopped or failed reply', () => {
    expect(noteOf({ status: 'stopped' })).toBe('Stopped');
    expect(noteOf({ status: 'error' })).toBe('');
  });
});
