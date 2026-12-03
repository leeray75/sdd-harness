import { describe, expect, it } from 'vitest';
import { CHAT_REASONS } from '../../src/shared/chat-sessions';
import {
  CHAT_RUN_REASONS,
  CHAT_RUN_TEXTS,
  CLAIM_REASON,
  errorTextOf,
  parseRunStateRequest,
  parseStopRequest,
  tokensText,
} from '../../src/shared/chat-run';

// The planner chat run's shared contract (p5-planner-chat, D52, Design §3): the fixed texts, the parsers, the token
// text and the error text of a kind.

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const SESSION = '5f1e2d3c-4b5a-4968-8777-665544332211';

describe('fixed texts', () => {
  it('has the reasons, reply texts and claim refusal as written in Design §3', () => {
    expect(CHAT_RUN_REASONS).toEqual({
      noModel: 'No model is connected. Add one in Models and agents.',
      running: 'A reply is still being written.',
      notRunning: 'No reply is being written in this chat.',
      notOpen: 'This question can no longer be answered.',
      badChoice: 'That choice is not one of the options.',
    });
    expect(CHAT_RUN_TEXTS.stoppedEmpty).toBe('Stopped before any reply.');
    expect(CHAT_RUN_TEXTS.emptyReply).toBe('The planner sent an empty reply.');
    expect(Object.keys(CHAT_RUN_TEXTS.errors).sort()).toEqual(
      [
        'auth',
        'bad-request',
        'network',
        'rate-limit',
        'server',
        'turn-limit',
        'unknown',
        'unreachable',
      ].sort(),
    );
    expect(CLAIM_REASON).toBe(
      'not allowed: this chat can start only a new feature folder that no other chat uses',
    );
  });
});

describe('errorTextOf', () => {
  it('maps each known kind to its fixed text', () => {
    expect(errorTextOf('auth')).toBe(CHAT_RUN_TEXTS.errors.auth);
    expect(errorTextOf('rate-limit')).toBe(CHAT_RUN_TEXTS.errors['rate-limit']);
    expect(errorTextOf('turn-limit')).toBe(CHAT_RUN_TEXTS.errors['turn-limit']);
    expect(errorTextOf('unreachable')).toBe(CHAT_RUN_TEXTS.errors.unreachable);
  });

  it('maps an unknown kind, and a prototype name, to the unknown text', () => {
    expect(errorTextOf('something-else')).toBe(CHAT_RUN_TEXTS.errors.unknown);
    expect(errorTextOf('constructor')).toBe(CHAT_RUN_TEXTS.errors.unknown);
    expect(errorTextOf('')).toBe(CHAT_RUN_TEXTS.errors.unknown);
  });
});

describe('tokensText', () => {
  it('shows tokens below 1,000, one decimal in thousands, and the singular for one', () => {
    expect(tokensText(0)).toBe('0 tokens');
    expect(tokensText(1)).toBe('1 token');
    expect(tokensText(2)).toBe('2 tokens');
    expect(tokensText(999)).toBe('999 tokens');
    expect(tokensText(1000)).toBe('1.0k tokens');
    expect(tokensText(1234)).toBe('1.2k tokens');
    expect(tokensText(1250)).toBe('1.3k tokens');
    expect(tokensText(12345)).toBe('12.3k tokens');
  });
});

describe('parseStopRequest and parseRunStateRequest', () => {
  it('accept exactly { project, session }', () => {
    const value = { project: PROJECT, session: SESSION };
    expect(parseStopRequest(value)).toEqual({ ok: true, value });
    expect(parseRunStateRequest(value)).toEqual({ ok: true, value });
  });

  it('refuse extra keys, missing keys and bad ids with the request reason', () => {
    for (const parse of [parseStopRequest, parseRunStateRequest]) {
      const refused = [
        { project: PROJECT, session: SESSION, extra: 1 },
        { project: PROJECT },
        { project: 'not-a-project', session: SESSION },
        { project: PROJECT, session: 'x' },
        null,
        'text',
      ];
      for (const value of refused) {
        expect(parse(value)).toEqual({ ok: false, reason: CHAT_REASONS.request });
      }
    }
  });
});
