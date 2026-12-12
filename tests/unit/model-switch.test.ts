import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createActivityRecorder } from '../../src/main/activity/recorder';
import { createSessionStore } from '../../src/main/sessions/store';
import {
  appText,
  lineOf,
  parseActivityRecord,
  parseAppEvent,
  type ActivityRecord,
  type AppEvent,
} from '../../src/shared/build-activity';
import { renderLedger, renderSummary, type BuildState } from '../../src/shared/build-docs';
import { parseMessageLine, parseSwitchValue } from '../../src/shared/chat-sessions';
import {
  CAUSE_WORDS,
  MODEL_NAME_MAX_CHARS,
  SWITCH_CAUSES,
  activitySwitchText,
  backupModelText,
  chatSwitchText,
  cleanModelName,
  cleanSwitch,
  isModelName,
  parseBackupModelText,
} from '../../src/shared/model-switch';
import { parseLedger } from '../../src/shared/spec-docs';

// The saying of a switch (p8-backup-switch-over, G5, AC5): the texts for the four causes, reading them back, refusing a bad
// record, and reading a session file and a ledger from before this work.

const ID = '11111111-2222-4333-8444-555555555555';

describe('the fixed texts for the four causes', () => {
  const expected = {
    network: "can't be reached",
    server: 'had a server error',
    'rate-limit': 'is too busy',
    auth: 'refused the key',
  } as const;

  it('names the four causes with their fixed words', () => {
    expect(CAUSE_WORDS).toEqual(expected);
    expect([...SWITCH_CAUSES]).toEqual(['network', 'server', 'rate-limit', 'auth']);
  });

  for (const cause of SWITCH_CAUSES) {
    it(`${cause}: the chat line and the activity line read as the spec words`, () => {
      const info = { main: 'qwen-main', backup: 'claude-bak', cause };
      expect(chatSwitchText(info)).toBe(
        `Switched to the backup model claude-bak: qwen-main ${expected[cause]}`,
      );
      expect(activitySwitchText('writer', info)).toBe(
        `writer switched to the backup model claude-bak: qwen-main ${expected[cause]}`,
      );
      const record: ActivityRecord = {
        kind: 'app',
        at: '2026-12-12T10:00:00.000Z',
        job: null,
        event: { kind: 'model-switched', job: 'reviewer', ...info },
      };
      const line = lineOf(record);
      expect(line.text).toBe(
        `reviewer switched to the backup model claude-bak: qwen-main ${expected[cause]}`,
      );
      expect(line.actor).toBe('app');
    });
  }
});

describe('the activity record (G5)', () => {
  const event: AppEvent = {
    kind: 'model-switched',
    job: 'writer',
    main: 'a-main',
    backup: 'a-backup',
    cause: 'server',
  };

  it('reads back whole from the stored JSON', () => {
    const stored = JSON.parse(
      JSON.stringify({ kind: 'app', at: '2026-12-12T10:00:00Z', job: null, event }),
    );
    expect(parseActivityRecord(stored)).toEqual({
      kind: 'app',
      at: '2026-12-12T10:00:00Z',
      job: null,
      event,
    });
    expect(parseAppEvent(JSON.parse(JSON.stringify(event)))).toEqual(event);
    expect(appText(event).tone).toBe('app');
  });

  it('refuses a bad record: a bad job, cause, name or an extra field', () => {
    const bad: unknown[] = [
      { ...event, job: 'planner' },
      { ...event, job: 'reader' },
      { ...event, cause: 'bad-request' },
      { ...event, cause: 'timeout' },
      { ...event, main: '' },
      { ...event, main: 'x'.repeat(MODEL_NAME_MAX_CHARS + 1) },
      { ...event, backup: 'two\nlines' },
      { ...event, backup: ' padded ' },
      { ...event, main: 5 },
      { ...event, extra: 'http://secret.example' },
      { kind: 'model-switched', job: 'writer', main: 'a', backup: 'b' },
    ];
    for (const value of bad) expect(parseAppEvent(value)).toBeNull();
  });

  it('the recorder cleans and bounds the names before a line is stored', () => {
    const stored: ActivityRecord[] = [];
    const recorder = createActivityRecorder({
      now: () => new Date('2026-12-12T10:00:00Z'),
      sink: (r) => stored.push(r),
    });
    recorder.app({
      kind: 'model-switched',
      job: 'writer',
      main: `bad\nname\u0007 ${'x'.repeat(200)}`,
      backup: 'ok',
      cause: 'network',
    });
    const record = stored[0];
    if (record?.kind !== 'app' || record.event.kind !== 'model-switched')
      throw new Error('no record');
    expect(isModelName(record.event.main)).toBe(true);
    expect(Array.from(record.event.main).length).toBeLessThanOrEqual(MODEL_NAME_MAX_CHARS);
    expect(parseActivityRecord(JSON.parse(JSON.stringify(record)))).not.toBeNull();
  });
});

describe('cleaning a model name', () => {
  it('makes control characters, line breaks and runs of space one space, and trims', () => {
    expect(cleanModelName('  a\r\nb\t\tc\u0000d  ')).toBe('a b c d');
  });

  it('cuts a long name to 80 characters with an ellipsis, by code point', () => {
    const cut = cleanModelName('é'.repeat(300));
    expect(Array.from(cut)).toHaveLength(MODEL_NAME_MAX_CHARS);
    expect(cut.endsWith('…')).toBe(true);
    expect(isModelName(cut)).toBe(true);
  });

  it('gives a fixed name for an empty one, and always passes isModelName', () => {
    expect(cleanModelName('\n\t ')).toBe('unnamed model');
    for (const raw of ['', 'plain', 'x y', 'Reviewer: z', 'q (backup for r)']) {
      expect(isModelName(cleanModelName(raw))).toBe(true);
    }
  });

  it('keeps the ledger readable: no Reviewer: label and no backup-for marker inside a name', () => {
    expect(cleanModelName('Reviewer: sneaky')).toBe('Reviewer sneaky');
    expect(cleanModelName('m (backup for x)')).toBe('m (backup of x)');
    expect(cleanSwitch({ main: 'a\nb', backup: 'c', cause: 'auth' })).toEqual({
      main: 'a b',
      backup: 'c',
      cause: 'auth',
    });
  });
});

describe('the chat line saved with a reply (G5)', () => {
  const line = (extra: Record<string, unknown>) => ({
    kind: 'message',
    id: ID,
    role: 'assistant',
    text: 'Hello.',
    at: 1700000000000,
    ...extra,
  });
  const switched = { main: 'm-main', backup: 'm-bak', cause: 'rate-limit' };

  it('reads a reply with its switch, and an older line with none', () => {
    const parsed = parseMessageLine(line({ switched }));
    expect(parsed).toEqual({
      ok: true,
      value: { id: ID, role: 'assistant', text: 'Hello.', at: 1700000000000, switched },
    });
    const old = parseMessageLine(line({}));
    expect(old.ok).toBe(true);
    if (old.ok) expect(old.value).not.toHaveProperty('switched');
    const withTokens = parseMessageLine(line({ tokens: 5, status: 'stopped', switched }));
    expect(withTokens.ok).toBe(true);
  });

  it('refuses a malformed switch like any other bad line', () => {
    const bad: unknown[] = [
      { ...switched, cause: 'bad-request' },
      { ...switched, extra: 1 },
      { main: 'a', backup: 'b' },
      { ...switched, main: '' },
      { ...switched, backup: 'x'.repeat(81) },
      { ...switched, main: 'line\nbreak' },
      'text',
      null,
      [],
    ];
    for (const value of bad) {
      expect(parseSwitchValue(value).ok).toBe(false);
      expect(parseMessageLine(line({ switched: value })).ok).toBe(false);
    }
  });

  it('refuses a switch on a user line', () => {
    expect(parseMessageLine({ ...line({ switched }), role: 'user' }).ok).toBe(false);
  });
});

describe('the session store keeps a switch, across a reload', () => {
  let appData: string;

  beforeEach(async () => {
    appData = await fs.mkdtemp(join(tmpdir(), 'sdd-switch-sessions-'));
  });

  afterEach(async () => {
    await fs.rm(appData, { recursive: true, force: true });
  });

  const PROJECT = '11111111-2222-4333-8444-555555555555';
  const makeStore = () =>
    createSessionStore({
      rootDir: appData,
      newId: () => randomUUID(),
      now: () => Date.now(),
      logger: { info: () => undefined, error: () => undefined },
    });

  it('saves the switch with the reply, shows it after a reload, and refuses a bad one', async () => {
    const store = makeStore();
    await store.load();
    const sent = await store.send({ project: PROJECT, target: { kind: 'new' }, text: 'Hi' }, true);
    if (!sent.ok) throw new Error(sent.reason);
    const session = sent.session.id;
    const switched = { main: 'm-main', backup: 'm-bak', cause: 'network' as const };
    expect(await store.appendAssistant(PROJECT, session, { text: 'Reply.', switched })).toEqual({
      ok: true,
    });
    const bad = await store.appendAssistant(PROJECT, session, {
      text: 'Bad.',
      switched: { ...switched, cause: 'bad-request' as never },
    });
    expect(bad.ok).toBe(false);

    const reloaded = makeStore();
    await reloaded.load();
    const view = reloaded.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.messages[1]).toMatchObject({ text: 'Reply.', switched });
    expect(view.skipped).toBe(0);
  });

  it('reads a session file from before this work, and skips a line with a malformed switch', async () => {
    const store = makeStore();
    await store.load();
    const sent = await store.send({ project: PROJECT, target: { kind: 'new' }, text: 'Hi' }, true);
    if (!sent.ok) throw new Error(sent.reason);
    const session = sent.session.id;
    await store.appendAssistant(PROJECT, session, { text: 'Old reply.' });
    const file = join(appData, 'sessions', PROJECT, `${session}.jsonl`);
    await fs.mkdir(dirname(file), { recursive: true });
    const badLine = JSON.stringify({
      kind: 'message',
      id: randomUUID(),
      role: 'assistant',
      text: 'Tampered.',
      at: Date.now(),
      switched: { main: 'a', backup: 'b', cause: 'nope' },
    });
    await fs.appendFile(file, `${badLine}\n`);

    const reloaded = makeStore();
    await reloaded.load();
    const view = reloaded.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.messages.map((message) => message.text)).toEqual(['Hi', 'Old reply.']);
    expect(view.messages[1]).not.toHaveProperty('switched');
    expect(view.skipped).toBe(1);
  });
});

describe('the ledger and the report name the model in use (G5)', () => {
  const state = (writer: string, reviewer: string): BuildState => ({
    feature: 'p8-demo',
    ticket: 'T-1',
    date: '2026-12-12',
    state: 'running',
    outcome: null,
    revision: 1,
    resumeOnApprove: false,
    round: 1,
    limit: 3,
    phase: 'implementing',
    pausedBy: '',
    models: { writer, reviewer },
    entries: [],
    specProblems: [],
    carried: [],
    openIssues: [],
  });

  it('writes "<backup> (backup for <main>)" and the parser reads it back whole, for both jobs', () => {
    const text = backupModelText('claude-bak', 'qwen-main');
    expect(text).toBe('claude-bak (backup for qwen-main)');
    const both = parseLedger(renderLedger(state(text, backupModelText('r-bak', 'r-main'))));
    expect(both.models).toEqual({
      writer: 'claude-bak (backup for qwen-main)',
      reviewer: 'r-bak (backup for r-main)',
    });
    const writerOnly = parseLedger(renderLedger(state(text, 'plain-reviewer')));
    expect(writerOnly.models).toEqual({ writer: text, reviewer: 'plain-reviewer' });
    const reviewerOnly = parseLedger(renderLedger(state('plain-writer', text)));
    expect(reviewerOnly.models).toEqual({ writer: 'plain-writer', reviewer: text });
    expect(parseBackupModelText(text)).toEqual({ backup: 'claude-bak', main: 'qwen-main' });
    expect(parseBackupModelText('plain-model')).toBeNull();
  });

  it('round-trips a name with a colon or spaces, and the report carries the same text', () => {
    const text = backupModelText('org/model:8b', 'Qwen 3 Next');
    const ledger = parseLedger(renderLedger(state(text, 'r')));
    expect(ledger.models.writer).toBe(text);
    expect(parseBackupModelText(ledger.models.writer)).toEqual({
      backup: 'org/model:8b',
      main: 'Qwen 3 Next',
    });
    expect(renderSummary(state(text, 'r'), null)).toContain(`Models: writer ${text}, reviewer r`);
  });

  it('reads a ledger from before this work, with plain model names', () => {
    const old = [
      '# Build ledger: p8-demo',
      '',
      'state: running',
      'revision: 1',
      'resume on approve: no',
      'current round: 1 of 3, in revision 1',
      'phase: reviewing',
      'paused by: none',
      'Writer: old-writer    Reviewer: old-reviewer',
      'Turn caps: writer 24, reviewer 24',
    ].join('\n');
    expect(parseLedger(old).models).toEqual({ writer: 'old-writer', reviewer: 'old-reviewer' });
  });
});
