import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSessionStore } from '../../src/main/sessions/store';
import { CHAT_REASONS, parseMessageLine } from '../../src/shared/chat-sessions';

// The cost under a chat reply (p9-usage-tracking, T6, G7, AC9): the saved message keeps the cost and the unpriced tokens as
// optional fields, an older line still reads and shows its tokens only, and the reply's note shows the fixed texts.

const PROJECT = '11111111-2222-4333-8444-555555555555';
const MESSAGE = '33333333-2222-4333-8444-555555555555';
const REPLY = { kind: 'message', id: MESSAGE, role: 'assistant', text: 'hello', at: 1790000000000 };

let appData: string;

beforeEach(async () => {
  appData = await fs.mkdtemp(join(tmpdir(), 'sdd-usage-reply-'));
});

afterEach(async () => {
  await fs.rm(appData, { recursive: true, force: true });
});

describe('the message line (G7)', () => {
  it('reads an older line with tokens only, and a new one with the cost and the unpriced tokens', () => {
    expect(parseMessageLine({ ...REPLY, tokens: 14200 })).toEqual({
      ok: true,
      value: { id: MESSAGE, role: 'assistant', text: 'hello', at: 1790000000000, tokens: 14200 },
    });
    expect(parseMessageLine({ ...REPLY, tokens: 14200, cost: 60_000_000, unpriced: 3100 })).toEqual(
      {
        ok: true,
        value: {
          id: MESSAGE,
          role: 'assistant',
          text: 'hello',
          at: 1790000000000,
          tokens: 14200,
          cost: 60_000_000,
          unpriced: 3100,
        },
      },
    );
  });

  it('refuses a cost without tokens, a bad count, and a cost on a user line', () => {
    expect(parseMessageLine({ ...REPLY, cost: 5 }).ok).toBe(false);
    expect(parseMessageLine({ ...REPLY, tokens: 5, cost: -1 })).toEqual({
      ok: false,
      reason: CHAT_REASONS.request,
    });
    expect(parseMessageLine({ ...REPLY, tokens: 5, unpriced: 1.5 }).ok).toBe(false);
    expect(parseMessageLine({ ...REPLY, role: 'user', tokens: 5, cost: 1 }).ok).toBe(false);
  });
});

describe('the session store keeps the cost (G7)', () => {
  const makeStore = () =>
    createSessionStore({
      rootDir: appData,
      newId: () => randomUUID(),
      now: () => Date.now(),
      logger: { info: () => undefined, error: () => undefined },
    });

  it('saves the cost and the unpriced tokens with a reply, reloads them, and refuses a bad figure', async () => {
    const store = makeStore();
    await store.load();
    const sent = await store.send({ project: PROJECT, target: { kind: 'new' }, text: 'Hi' }, true);
    if (!sent.ok) throw new Error(sent.reason);
    const session = sent.session.id;
    expect(
      await store.appendAssistant(PROJECT, session, {
        text: 'Answer.',
        tokens: 14200,
        cost: 60_000_000,
        unpriced: 3100,
      }),
    ).toEqual({ ok: true });
    expect(await store.appendAssistant(PROJECT, session, { text: 'Older.', tokens: 10 })).toEqual({
      ok: true,
    });
    expect(
      (await store.appendAssistant(PROJECT, session, { text: 'Bad.', tokens: 1, cost: -5 })).ok,
    ).toBe(false);

    const again = makeStore();
    await again.load();
    const view = again.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.skipped).toBe(0);
    expect(view.messages[1]).toMatchObject({ tokens: 14200, cost: 60_000_000, unpriced: 3100 });
    expect(view.messages[2]).toMatchObject({ tokens: 10 });
    expect(view.messages[2]).not.toHaveProperty('cost');
  });
});
