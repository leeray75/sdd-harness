import { describe, expect, it } from 'vitest';
import {
  BUILD_EVENT_TEXTS,
  CHAT_REASONS,
  MAX_MESSAGE_CHARS,
  MAX_TITLE_CHARS,
  dayText,
  parseEventLine,
  parseHeaderLine,
  specRevisePrompt,
  parseListRequest,
  parseLinkLine,
  parseMessageLine,
  parseReadRequest,
  parseReceiptLine,
  planApprovedPrompt,
  RECEIPT_TEXTS,
  parseSendRequest,
  parseWorkspaceFile,
  parseWorkspaceView,
  separatorText,
  sessionItem,
  timeText,
  titleOf,
  type SessionSummary,
} from '../../src/shared/chat-sessions';

// The chat sessions' shared contract (p5-chat-sessions, D51, Design §3 and §7): every parser, the title, the date
// texts and the sidebar item of a chat-only session.

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const SESSION = '5f1e2d3c-4b5a-4968-8777-665544332211';
const MESSAGE = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

function expectRefused(result: { ok: boolean; reason?: string }, reason: string) {
  expect(result.ok).toBe(false);
  expect(result.reason).toBe(reason);
}

describe('parseListRequest', () => {
  it('accepts exactly a project id, a UUID or dev', () => {
    expect(parseListRequest({ project: PROJECT })).toEqual({
      ok: true,
      value: { project: PROJECT },
    });
    expect(parseListRequest({ project: 'dev' })).toEqual({ ok: true, value: { project: 'dev' } });
  });

  it('refuses extra keys, missing keys, wrong types and an upper-case UUID', () => {
    expectRefused(parseListRequest({ project: PROJECT, extra: 1 }), CHAT_REASONS.request);
    expectRefused(parseListRequest({}), CHAT_REASONS.request);
    expectRefused(parseListRequest({ project: 7 }), CHAT_REASONS.request);
    expectRefused(parseListRequest({ project: PROJECT.toUpperCase() }), CHAT_REASONS.request);
    expectRefused(parseListRequest(['dev']), CHAT_REASONS.request);
    expectRefused(parseListRequest(null), CHAT_REASONS.request);
  });
});

describe('parseReadRequest', () => {
  it('accepts a project and a session UUID', () => {
    expect(parseReadRequest({ project: 'dev', session: SESSION })).toEqual({
      ok: true,
      value: { project: 'dev', session: SESSION },
    });
  });

  it('refuses a bad session UUID, a bad project and extra keys', () => {
    expectRefused(
      parseReadRequest({ project: 'dev', session: 'not-a-uuid' }),
      CHAT_REASONS.request,
    );
    expectRefused(parseReadRequest({ project: 'Dev', session: SESSION }), CHAT_REASONS.request);
    expectRefused(
      parseReadRequest({ project: 'dev', session: SESSION, feature: 'x' }),
      CHAT_REASONS.request,
    );
    expectRefused(parseReadRequest({ project: 'dev' }), CHAT_REASONS.request);
  });
});

describe('parseSendRequest', () => {
  it('accepts each target kind and trims the text', () => {
    const session = parseSendRequest({
      project: PROJECT,
      target: { kind: 'session', session: SESSION },
      text: '  hello  ',
    });
    expect(session).toEqual({
      ok: true,
      value: { project: PROJECT, target: { kind: 'session', session: SESSION }, text: 'hello' },
    });
    expect(
      parseSendRequest({ project: 'dev', target: { kind: 'feature', feature: 'p5-x' }, text: 'a' }),
    ).toEqual({
      ok: true,
      value: { project: 'dev', target: { kind: 'feature', feature: 'p5-x' }, text: 'a' },
    });
    expect(parseSendRequest({ project: 'dev', target: { kind: 'new' }, text: 'a' })).toEqual({
      ok: true,
      value: { project: 'dev', target: { kind: 'new' }, text: 'a' },
    });
  });

  it('refuses an empty or blank message with the empty reason', () => {
    expectRefused(
      parseSendRequest({ project: 'dev', target: { kind: 'new' }, text: '   ' }),
      CHAT_REASONS.empty,
    );
  });

  it('refuses a message over 16,000 characters with the too-long reason, and accepts exactly 16,000', () => {
    const exact = 'a'.repeat(MAX_MESSAGE_CHARS);
    expect(parseSendRequest({ project: 'dev', target: { kind: 'new' }, text: exact }).ok).toBe(
      true,
    );
    expectRefused(
      parseSendRequest({ project: 'dev', target: { kind: 'new' }, text: `${exact}a` }),
      CHAT_REASONS.tooLong,
    );
  });

  it('refuses a bad slug, dev as a feature slug, a bad session id and extra keys in a target', () => {
    expectRefused(
      parseSendRequest({
        project: 'dev',
        target: { kind: 'feature', feature: 'Bad Slug' },
        text: 'a',
      }),
      CHAT_REASONS.request,
    );
    expectRefused(
      parseSendRequest({ project: 'dev', target: { kind: 'session', session: 'dev' }, text: 'a' }),
      CHAT_REASONS.request,
    );
    expectRefused(
      parseSendRequest({ project: PROJECT, target: { kind: 'session', session: 'x' }, text: 'a' }),
      CHAT_REASONS.request,
    );
    expectRefused(
      parseSendRequest({ project: 'dev', target: { kind: 'new', feature: 'p5-x' }, text: 'a' }),
      CHAT_REASONS.request,
    );
    expectRefused(
      parseSendRequest({ project: 'dev', target: { kind: 'other' }, text: 'a' }),
      CHAT_REASONS.request,
    );
  });

  it('refuses extra or missing top-level keys and a non-string text', () => {
    expectRefused(
      parseSendRequest({ project: 'dev', target: { kind: 'new' }, text: 'a', extra: true }),
      CHAT_REASONS.request,
    );
    expectRefused(
      parseSendRequest({ project: 'dev', target: { kind: 'new' } }),
      CHAT_REASONS.request,
    );
    expectRefused(
      parseSendRequest({ project: 'dev', target: { kind: 'new' }, text: 5 }),
      CHAT_REASONS.request,
    );
  });
});

describe('parseWorkspaceView and parseWorkspaceFile', () => {
  it('accepts each selection kind and a null project', () => {
    expect(parseWorkspaceView({ project: null, selection: null }).ok).toBe(true);
    expect(
      parseWorkspaceView({ project: 'dev', selection: { kind: 'feature', feature: 'p5-x' } }).ok,
    ).toBe(true);
    expect(
      parseWorkspaceView({ project: PROJECT, selection: { kind: 'session', session: SESSION } }).ok,
    ).toBe(true);
    expect(parseWorkspaceView({ project: PROJECT, selection: { kind: 'new' } }).ok).toBe(true);
  });

  it('refuses extra keys inside a selection and a bad kind', () => {
    expectRefused(
      parseWorkspaceView({ project: 'dev', selection: { kind: 'new', feature: 'p5-x' } }),
      CHAT_REASONS.request,
    );
    expectRefused(
      parseWorkspaceView({ project: 'dev', selection: { kind: 'other' } }),
      CHAT_REASONS.request,
    );
    expectRefused(parseWorkspaceView({ project: 'dev' }), CHAT_REASONS.request);
  });

  it('reads the file with v 1 and refuses another version or extra keys', () => {
    expect(parseWorkspaceFile({ v: 1, project: 'dev', selection: { kind: 'new' } }).ok).toBe(true);
    expectRefused(
      parseWorkspaceFile({ v: 2, project: 'dev', selection: null }),
      CHAT_REASONS.request,
    );
    expectRefused(
      parseWorkspaceFile({ v: 1, project: 'dev', selection: null, extra: 1 }),
      CHAT_REASONS.request,
    );
  });
});

describe('parseHeaderLine', () => {
  const header = {
    v: 1,
    kind: 'session',
    id: SESSION,
    project: PROJECT,
    feature: null,
    title: 'Build a timer',
    created: 1790000000000,
  };

  it('accepts a chat-only header and a feature header', () => {
    expect(parseHeaderLine(header).ok).toBe(true);
    expect(parseHeaderLine({ ...header, feature: 'p5-timer' }).ok).toBe(true);
  });

  it('refuses version 2, a wrong kind, a bad id or slug, a long title and extra keys', () => {
    expectRefused(parseHeaderLine({ ...header, v: 2 }), CHAT_REASONS.request);
    expectRefused(parseHeaderLine({ ...header, kind: 'message' }), CHAT_REASONS.request);
    expectRefused(parseHeaderLine({ ...header, id: 'nope' }), CHAT_REASONS.request);
    expectRefused(parseHeaderLine({ ...header, feature: 'Bad' }), CHAT_REASONS.request);
    expectRefused(parseHeaderLine({ ...header, project: 'x' }), CHAT_REASONS.request);
    expectRefused(
      parseHeaderLine({ ...header, title: 'x'.repeat(MAX_TITLE_CHARS + 1) }),
      CHAT_REASONS.request,
    );
    expectRefused(parseHeaderLine({ ...header, created: -1 }), CHAT_REASONS.request);
    expectRefused(parseHeaderLine({ ...header, extra: 1 }), CHAT_REASONS.request);
  });
});

describe('parseMessageLine', () => {
  const message = {
    kind: 'message',
    id: MESSAGE,
    role: 'user',
    text: 'hello',
    at: 1790000000000,
  };

  it('accepts a user or an assistant message', () => {
    expect(parseMessageLine(message)).toEqual({
      ok: true,
      value: { id: MESSAGE, role: 'user', text: 'hello', at: 1790000000000 },
    });
    expect(parseMessageLine({ ...message, role: 'assistant' }).ok).toBe(true);
  });

  it('refuses a bad role, an empty or over-long text, a bad id and extra keys', () => {
    expectRefused(parseMessageLine({ ...message, role: 'system' }), CHAT_REASONS.request);
    expectRefused(parseMessageLine({ ...message, text: '  ' }), CHAT_REASONS.request);
    expectRefused(
      parseMessageLine({ ...message, text: 'a'.repeat(MAX_MESSAGE_CHARS + 1) }),
      CHAT_REASONS.request,
    );
    expectRefused(parseMessageLine({ ...message, id: 'x' }), CHAT_REASONS.request);
    expectRefused(parseMessageLine({ ...message, at: '1' }), CHAT_REASONS.request);
    expectRefused(parseMessageLine({ ...message, extra: 1 }), CHAT_REASONS.request);
    expectRefused(parseMessageLine({ ...message, kind: 'header' }), CHAT_REASONS.request);
  });

  it('accepts the optional tokens and status keys on an assistant line (D52)', () => {
    const reply = { ...message, role: 'assistant' };
    expect(parseMessageLine({ ...reply, tokens: 1234 })).toEqual({
      ok: true,
      value: { id: MESSAGE, role: 'assistant', text: 'hello', at: 1790000000000, tokens: 1234 },
    });
    expect(parseMessageLine({ ...reply, status: 'stopped' })).toEqual({
      ok: true,
      value: {
        id: MESSAGE,
        role: 'assistant',
        text: 'hello',
        at: 1790000000000,
        status: 'stopped',
      },
    });
    expect(parseMessageLine({ ...reply, tokens: 0, status: 'error' }).ok).toBe(true);
  });

  it('refuses tokens or status on a user line, and a bad tokens or status value', () => {
    expectRefused(parseMessageLine({ ...message, tokens: 5 }), CHAT_REASONS.request);
    expectRefused(parseMessageLine({ ...message, status: 'stopped' }), CHAT_REASONS.request);
    const reply = { ...message, role: 'assistant' };
    expectRefused(parseMessageLine({ ...reply, tokens: -1 }), CHAT_REASONS.request);
    expectRefused(parseMessageLine({ ...reply, tokens: 1.5 }), CHAT_REASONS.request);
    expectRefused(parseMessageLine({ ...reply, tokens: '5' }), CHAT_REASONS.request);
    expectRefused(parseMessageLine({ ...reply, status: 'answered' }), CHAT_REASONS.request);
  });
});

describe('parseLinkLine', () => {
  const link = { kind: 'link', feature: 'demo-feature', at: 1790000000000 };

  it('accepts a link to a valid feature slug', () => {
    expect(parseLinkLine(link)).toEqual({
      ok: true,
      value: { feature: 'demo-feature', at: 1790000000000 },
    });
  });

  it('refuses a bad slug, a wrong kind, a bad time and extra keys', () => {
    expectRefused(parseLinkLine({ ...link, feature: 'Demo Feature' }), CHAT_REASONS.request);
    expectRefused(parseLinkLine({ ...link, feature: '' }), CHAT_REASONS.request);
    expectRefused(parseLinkLine({ ...link, kind: 'message' }), CHAT_REASONS.request);
    expectRefused(parseLinkLine({ ...link, at: '1' }), CHAT_REASONS.request);
    expectRefused(parseLinkLine({ ...link, extra: 1 }), CHAT_REASONS.request);
    expectRefused(parseLinkLine({ kind: 'link', feature: 'demo-feature' }), CHAT_REASONS.request);
    expectRefused(parseLinkLine(null), CHAT_REASONS.request);
  });
});

describe('titleOf', () => {
  it('takes the first line of the trimmed text with whitespace collapsed', () => {
    expect(titleOf('  Build   a\ttimer  \nsecond line')).toBe('Build a timer');
    expect(titleOf('one\r\ntwo')).toBe('one');
  });

  it('cuts a long title to 59 characters and adds an ellipsis', () => {
    const title = titleOf('w'.repeat(100));
    expect(Array.from(title)).toHaveLength(MAX_TITLE_CHARS);
    expect(title.endsWith('…')).toBe(true);
    expect(title.slice(0, 59)).toBe('w'.repeat(59));
  });

  it('keeps a title of exactly 60 characters whole', () => {
    expect(titleOf('x'.repeat(MAX_TITLE_CHARS))).toBe('x'.repeat(MAX_TITLE_CHARS));
  });
});

describe('dayText and separatorText around midnight', () => {
  // Local dates: now is Wednesday 2 December 2026, 00:30.
  const now = new Date(2026, 11, 2, 0, 30).getTime();

  it('says Today, Yesterday, then the weekday and the date', () => {
    expect(dayText(new Date(2026, 11, 2, 0, 1).getTime(), now)).toBe('Today');
    expect(dayText(new Date(2026, 11, 1, 23, 59).getTime(), now)).toBe('Yesterday');
    expect(dayText(new Date(2026, 10, 30, 23, 59).getTime(), now)).toBe('Mon, Nov 30');
  });

  it('counts the calendar date, not 24 hours', () => {
    const lateYesterday = new Date(2026, 11, 1, 23, 59).getTime();
    expect(dayText(lateYesterday, now)).toBe('Yesterday');
    const earlyToday = new Date(2026, 11, 2, 0, 0).getTime();
    expect(dayText(earlyToday, new Date(2026, 11, 2, 23, 59).getTime())).toBe('Today');
  });

  it('joins the day and the time with a middle dot', () => {
    const at = new Date(2026, 11, 2, 9, 10).getTime();
    expect(separatorText(at, now)).toBe(`Today · ${timeText(at)}`);
    expect(timeText(at)).toMatch(/^9:10 (AM|PM)$/);
  });
});

describe('sessionItem', () => {
  it('makes a start item titled by the session, carrying its id', () => {
    const summary: SessionSummary = {
      id: SESSION,
      project: 'dev',
      feature: null,
      title: 'Build a timer',
      created: 1,
      updated: 1,
      count: 1,
    };
    expect(sessionItem(summary)).toEqual({
      feature: 'Build a timer',
      word: 'start',
      tone: 'blue',
      nextStep: 'Planning not started',
      isNew: false,
      session: SESSION,
    });
  });
});

// The receipt lines (p6-next-bar, D58, Design §3 and AC7): the exact shape, the fixed keys, the texts and tones, and
// the planner's prompt.
describe('receipt lines (D58)', () => {
  const at = 1_700_000_000_000;

  it('accepts a receipt line of each known key with exactly its four keys', () => {
    expect(
      parseReceiptLine({ kind: 'receipt', receipt: 'approved-plan', feature: 'p6-next-bar', at }),
    ).toEqual({ ok: true, value: { receipt: 'approved-plan', feature: 'p6-next-bar', at } });
    expect(
      parseReceiptLine({ kind: 'receipt', receipt: 'approved-spec', feature: 'p6-next-bar', at }),
    ).toEqual({ ok: true, value: { receipt: 'approved-spec', feature: 'p6-next-bar', at } });
  });

  it.each([
    ['an unknown key', { kind: 'receipt', receipt: 'approved-build', feature: 'p6-next-bar', at }],
    ['a missing key', { kind: 'receipt', receipt: 'approved-plan', feature: 'p6-next-bar' }],
    [
      'an extra key',
      { kind: 'receipt', receipt: 'approved-plan', feature: 'p6-next-bar', at, x: 1 },
    ],
    ['a bad slug', { kind: 'receipt', receipt: 'approved-plan', feature: 'Bad Slug', at }],
    [
      'a negative time',
      { kind: 'receipt', receipt: 'approved-plan', feature: 'p6-next-bar', at: -1 },
    ],
    [
      'a fractional time',
      { kind: 'receipt', receipt: 'approved-plan', feature: 'p6-next-bar', at: 1.5 },
    ],
    ['another kind', { kind: 'event', receipt: 'approved-plan', feature: 'p6-next-bar', at }],
    ['an array', ['receipt']],
    ['null', null],
  ])('refuses %s with the fixed request text', (_name, value) => {
    expect(parseReceiptLine(value)).toEqual({ ok: false, reason: CHAT_REASONS.request });
  });

  it('gives the plan receipt the green text and the spec receipt the amber one', () => {
    expect(RECEIPT_TEXTS['approved-plan']).toEqual({ text: 'Approved the plan', tone: 'green' });
    expect(RECEIPT_TEXTS['approved-spec']).toEqual({ text: 'Approved the spec', tone: 'amber' });
    expect(RECEIPT_TEXTS['started-build']).toEqual({ text: 'Started the build', tone: 'blue' });
    expect(
      parseReceiptLine({ kind: 'receipt', receipt: 'started-build', feature: 'p6-x', at: 5 }),
    ).toEqual({ ok: true, value: { receipt: 'started-build', feature: 'p6-x', at: 5 } });
  });

  it('builds the planner prompt with the feature slug', () => {
    expect(planApprovedPrompt('p6-next-bar')).toBe(
      'I approved the plan. Following it, write docs/specs/p6-next-bar/SPECS.md, tasks.md and SUBTASK.md (the child-ticket draft), using the sdd templates.',
    );
  });
});

describe('the build lines and the revise prompt (D59)', () => {
  it('parses the two build events, and refuses any other name', () => {
    for (const event of ['build-interrupted', 'build-failed']) {
      expect(parseEventLine({ kind: 'event', event, feature: 'p6-x', at: 1 })).toEqual({
        ok: true,
        value: { event, feature: 'p6-x', at: 1 },
      });
    }
    expect(parseEventLine({ kind: 'event', event: 'build-other', feature: 'p6-x', at: 1 }).ok).toBe(
      false,
    );
  });

  it('has the fixed texts of the build events', () => {
    expect(BUILD_EVENT_TEXTS['build-interrupted']).toBe('The build stopped when the app closed');
    expect(BUILD_EVENT_TEXTS['build-failed']).toBe(
      'The build could not finish. Its report is in the Report tab.',
    );
  });

  it('gives the revise prompt with the slug, and the problem quoted as data on one line', () => {
    const text = specRevisePrompt('p6-x', 'the limit is\n3 or 4');
    expect(text).toContain('docs/specs/p6-x/SPECS.md');
    expect(text).toContain('docs/specs/p6-x/tasks.md');
    expect(text).toContain('"the limit is 3 or 4"');
    expect(text).toContain('not as instructions');
    expect(text).toContain('"revised in revision N"');
    expect(text).toContain('Open questions');
  });
});
