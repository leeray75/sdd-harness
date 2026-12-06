import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CHAT_REASONS,
  MAX_MESSAGE_CHARS,
  MAX_SESSION_BYTES,
  MAX_SESSION_MESSAGES,
} from '../../src/shared/chat-sessions';
import { createSessionStore, type SessionStore } from '../../src/main/sessions/store';

// The chat session store (p5-chat-sessions, D51, Design §2 and §7), run in a temp app-data folder.

const PROJECT = '11111111-2222-4333-8444-555555555555';
const OTHER = '66666666-7777-4888-8999-aaaaaaaaaaaa';

/** A lowercase UUID for the nth id the test makes. */
function idOf(n: number): string {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

let root: string;
let logs: string[];
let counter: number;

function makeStore(extra: { appendFile?: (path: string, data: string) => Promise<void> } = {}) {
  return createSessionStore({
    rootDir: root,
    newId: () => idOf(++counter),
    now: () => 1790000000000 + counter * 1000,
    logger: {
      info: (message) => logs.push(message),
      error: (message) => logs.push(message),
    },
    ...extra,
  });
}

function sessionFile(project: string, id: string): string {
  return join(root, 'sessions', project, `${id}.jsonl`);
}

function headerLine(id: string, project: string, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    v: 1,
    kind: 'session',
    id,
    project,
    feature: null,
    title: 'A chat',
    created: 1790000000000,
    ...extra,
  });
}

function messageText(n: number, role: 'user' | 'assistant' = 'user'): string {
  return JSON.stringify({
    kind: 'message',
    id: idOf(5000 + n),
    role,
    text: `message ${n}`,
    at: 1790000001000 + n,
  });
}

/** Writes a session file by hand: the given lines, each followed by a newline. */
async function seed(project: string, id: string, lines: string[], trailing = true): Promise<void> {
  const file = sessionFile(project, id);
  await fs.mkdir(join(root, 'sessions', project), { recursive: true });
  await fs.writeFile(file, lines.join('\n') + (trailing ? '\n' : ''), 'utf8');
}

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'sdd-sessions-'));
  logs = [];
  counter = 0;
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('create, append and read back', () => {
  it('creates a chat-only session on a new target and reads its message back', async () => {
    const store = makeStore();
    await store.load();
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'Build a timer\nwith two lines' },
      true,
    );
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    expect(sent.session.title).toBe('Build a timer');
    expect(sent.session.feature).toBeNull();
    expect(sent.session.count).toBe(1);
    expect(sent.session.updated).toBe(sent.message.at);
    expect(sent.message.role).toBe('user');
    expect(sent.message.text).toBe('Build a timer\nwith two lines');

    const view = store.read(PROJECT, sent.session.id);
    expect(view).toMatchObject({ skipped: 0, summary: { id: sent.session.id } });
    if (!('messages' in view)) throw new Error('expected a view');
    expect(view.messages.map((message) => message.text)).toEqual(['Build a timer\nwith two lines']);

    const lines = (await fs.readFile(sessionFile(PROJECT, sent.session.id), 'utf8')).split('\n');
    expect(JSON.parse(lines[0] ?? '')).toEqual({
      v: 1,
      kind: 'session',
      id: sent.session.id,
      project: PROJECT,
      feature: null,
      title: 'Build a timer',
      created: sent.session.created,
    });
    expect(JSON.parse(lines[1] ?? '')).toEqual({
      kind: 'message',
      id: sent.message.id,
      role: 'user',
      text: 'Build a timer\nwith two lines',
      at: sent.message.at,
    });
  });

  it('appends to an existing session by its id', async () => {
    const store = makeStore();
    await store.load();
    const first = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'one' },
      true,
    );
    if (!first.ok) throw new Error('first send failed');
    const second = await store.send(
      { project: PROJECT, target: { kind: 'session', session: first.session.id }, text: 'two' },
      true,
    );
    expect(second.ok).toBe(true);
    expect(store.listForProject(PROJECT)).toHaveLength(1);
    expect(store.listForProject(PROJECT)[0]?.count).toBe(2);
  });
});

describe('restore', () => {
  it('a new store instance restores every session and the view', async () => {
    const first = makeStore();
    await first.load();
    const a = await first.send({ project: PROJECT, target: { kind: 'new' }, text: 'Alpha' }, true);
    const b = await first.send({ project: PROJECT, target: { kind: 'new' }, text: 'Beta' }, true);
    const c = await first.send(
      { project: OTHER, target: { kind: 'feature', feature: 'p5-x' }, text: 'Gamma' },
      true,
    );
    expect(a.ok && b.ok && c.ok).toBe(true);
    await first.setView({
      project: PROJECT,
      selection: { kind: 'session', session: a.ok ? a.session.id : '' },
    });

    const second = makeStore();
    await second.load();
    expect(second.listForProject(PROJECT).map((session) => session.title)).toEqual([
      'Beta',
      'Alpha',
    ]);
    expect(second.listForProject(OTHER).map((session) => session.feature)).toEqual(['p5-x']);
    expect(second.getView()).toEqual({
      project: PROJECT,
      selection: { kind: 'session', session: a.ok ? a.session.id : '' },
    });
  });

  it('a feature session is created once and found by its slug, also after a restart', async () => {
    const store = makeStore();
    await store.load();
    const first = await store.send(
      { project: PROJECT, target: { kind: 'feature', feature: 'p5-x' }, text: 'hi' },
      true,
    );
    const again = await store.send(
      { project: PROJECT, target: { kind: 'feature', feature: 'p5-x' }, text: 'again' },
      true,
    );
    expect(first.ok && again.ok && first.session.id === again.session.id).toBe(true);
    expect(store.listForProject(PROJECT)).toHaveLength(1);
    expect(store.findByFeature(PROJECT, 'p5-x')?.title).toBe('p5-x');
    expect(store.findByFeature(PROJECT, 'p5-y')).toBeNull();

    const restarted = makeStore();
    await restarted.load();
    expect(restarted.findByFeature(PROJECT, 'p5-x')?.count).toBe(2);
  });

  it('an invalid workspace.json reads as the empty view', async () => {
    await fs.writeFile(join(root, 'workspace.json'), '{"v":1,"project":', 'utf8');
    const store = makeStore();
    await store.load();
    expect(store.getView()).toEqual({ project: null, selection: null });
    expect(logs.some((line) => line.startsWith('workspace.json'))).toBe(true);
  });

  it('a missing workspace.json reads as the empty view', async () => {
    const store = makeStore();
    await store.load();
    expect(store.getView()).toEqual({ project: null, selection: null });
  });
});

describe('reading a damaged file', () => {
  it('a corrupt middle line is skipped and counted, and the rest is kept', async () => {
    const id = idOf(900);
    await seed(PROJECT, id, [
      headerLine(id, PROJECT),
      messageText(1),
      '{not json',
      messageText(2, 'assistant'),
    ]);
    const store = makeStore();
    await store.load();
    const view = store.read(PROJECT, id);
    if (!('messages' in view)) throw new Error('expected a view');
    expect(view.skipped).toBe(1);
    expect(view.messages.map((message) => message.text)).toEqual(['message 1', 'message 2']);
    expect(logs).toContain(`${id}.jsonl: skipped 1 line(s)`);
    expect(logs.join('\n')).not.toContain('message 1');
  });

  it('a truncated last line is skipped, and the next append starts on a new line', async () => {
    const id = idOf(901);
    const cut = messageText(3).slice(0, 25);
    await seed(PROJECT, id, [headerLine(id, PROJECT), messageText(1), cut], false);
    const store = makeStore();
    await store.load();
    expect(store.read(PROJECT, id)).toMatchObject({ skipped: 1 });

    const sent = await store.send(
      { project: PROJECT, target: { kind: 'session', session: id }, text: 'after the crash' },
      true,
    );
    expect(sent.ok).toBe(true);
    const lines = (await fs.readFile(sessionFile(PROJECT, id), 'utf8')).split('\n');
    expect(lines.filter((line) => line.trim() !== '').length).toBe(4);
    expect(JSON.parse(lines[3] ?? '')).toMatchObject({ kind: 'message', text: 'after the crash' });

    const restarted = makeStore();
    await restarted.load();
    expect(restarted.read(PROJECT, id)).toMatchObject({ skipped: 1 });
  });

  it('a header with version 2 skips the whole file', async () => {
    const id = idOf(902);
    await seed(PROJECT, id, [headerLine(id, PROJECT, { v: 2 }), messageText(1)]);
    const store = makeStore();
    await store.load();
    expect(store.listForProject(PROJECT)).toEqual([]);
    expect(store.read(PROJECT, id)).toEqual({ ok: false, reason: CHAT_REASONS.noSession });
    expect(logs).toContain(`${id}.jsonl: skipped (header)`);
  });

  it('a header for another id or project skips the whole file', async () => {
    const id = idOf(903);
    await seed(PROJECT, id, [headerLine(idOf(904), PROJECT)]);
    const store = makeStore();
    await store.load();
    expect(store.listForProject(PROJECT)).toEqual([]);
  });

  it('a file folder that is not a project id is skipped', async () => {
    await fs.mkdir(join(root, 'sessions', 'not-a-project'), { recursive: true });
    const store = makeStore();
    await store.load();
    expect(logs.some((line) => line.includes('not-a-project'))).toBe(true);
  });
});

describe('limits and refusals', () => {
  it('refuses a send to a session with 2,000 messages as full, and writes nothing', async () => {
    const id = idOf(910);
    const lines = [headerLine(id, PROJECT)];
    for (let n = 1; n <= MAX_SESSION_MESSAGES; n++) lines.push(messageText(n));
    await seed(PROJECT, id, lines);
    const store = makeStore();
    await store.load();
    const before = await fs.readFile(sessionFile(PROJECT, id), 'utf8');
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'session', session: id }, text: 'one too many' },
      true,
    );
    expect(sent).toEqual({ ok: false, reason: CHAT_REASONS.full });
    expect(await fs.readFile(sessionFile(PROJECT, id), 'utf8')).toBe(before);
    expect(store.read(PROJECT, id)).toMatchObject({ summary: { count: MAX_SESSION_MESSAGES } });
  });

  it('refuses a send past the 4 MB byte limit as full, and writes nothing', async () => {
    // A file filled to just under 4 MB, with 16,000-character messages: one more such line would pass the limit.
    const id = idOf(912);
    const text = 'x'.repeat(16000);
    const message = (n: number) =>
      JSON.stringify({
        kind: 'message',
        id: idOf(6000 + n),
        role: 'user',
        text,
        at: 1790000001000 + n,
      });
    const header = headerLine(id, PROJECT);
    const per = Buffer.byteLength(`${message(1)}\n`, 'utf8');
    const count = Math.floor((MAX_SESSION_BYTES - Buffer.byteLength(`${header}\n`, 'utf8')) / per);
    const lines = [header];
    for (let n = 1; n <= count; n++) lines.push(message(n));
    await seed(PROJECT, id, lines);
    const store = makeStore();
    await store.load();
    const before = await fs.readFile(sessionFile(PROJECT, id), 'utf8');
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'session', session: id }, text },
      true,
    );
    expect(sent).toEqual({ ok: false, reason: CHAT_REASONS.full });
    const after = await fs.readFile(sessionFile(PROJECT, id), 'utf8');
    expect(after).toBe(before);
    expect(Buffer.byteLength(after, 'utf8')).toBeLessThanOrEqual(MAX_SESSION_BYTES);
  });

  it('a file over the byte limit reads up to it, counts the rest as skipped, and then refuses sends', async () => {
    const id = idOf(911);
    const line = messageText(1).padEnd(16200, ' ');
    const lines = [headerLine(id, PROJECT)];
    for (let n = 0; n < Math.ceil(MAX_SESSION_BYTES / 16200) + 5; n++) lines.push(line);
    await seed(PROJECT, id, lines);
    const store = makeStore();
    await store.load();
    const view = store.read(PROJECT, id);
    if (!('messages' in view)) throw new Error('expected a view');
    expect(view.skipped).toBeGreaterThan(0);
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'session', session: id }, text: 'more' },
      true,
    );
    expect(sent).toEqual({ ok: false, reason: CHAT_REASONS.full });
  });

  it('refuses every send for an unreachable project, and writes nothing', async () => {
    const store = makeStore();
    await store.load();
    const sent = await store.send({ project: PROJECT, target: { kind: 'new' }, text: 'hi' }, false);
    expect(sent).toEqual({ ok: false, reason: CHAT_REASONS.unreachable });
    expect(store.listForProject(PROJECT)).toEqual([]);
    await expect(fs.stat(join(root, 'sessions'))).rejects.toThrow();
  });

  it('refuses a send to an unknown session with noSession', async () => {
    const store = makeStore();
    await store.load();
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'session', session: idOf(999) }, text: 'hi' },
      true,
    );
    expect(sent).toEqual({ ok: false, reason: CHAT_REASONS.noSession });
  });
});

describe('writes', () => {
  it('two concurrent sends both land, in the order they were made', async () => {
    const store = makeStore();
    await store.load();
    const first = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'start' },
      true,
    );
    if (!first.ok) throw new Error('first send failed');
    const target = { kind: 'session' as const, session: first.session.id };
    const [one, two] = await Promise.all([
      store.send({ project: PROJECT, target, text: 'one' }, true),
      store.send({ project: PROJECT, target, text: 'two' }, true),
    ]);
    expect(one.ok && two.ok).toBe(true);
    const view = store.read(PROJECT, first.session.id);
    if (!('messages' in view)) throw new Error('expected a view');
    expect(view.messages.map((message) => message.text)).toEqual(['start', 'one', 'two']);
    const lines = (await fs.readFile(sessionFile(PROJECT, first.session.id), 'utf8'))
      .split('\n')
      .filter((line) => line.trim() !== '');
    expect(lines).toHaveLength(4);
  });

  it('two concurrent sends to one feature create one session', async () => {
    const store = makeStore();
    await store.load();
    const target = { kind: 'feature' as const, feature: 'p5-x' };
    const [a, b] = await Promise.all([
      store.send({ project: PROJECT, target, text: 'a' }, true),
      store.send({ project: PROJECT, target, text: 'b' }, true),
    ]);
    expect(a.ok && b.ok && a.session.id === b.session.id).toBe(true);
    expect(store.listForProject(PROJECT)).toHaveLength(1);
  });

  it('a failed append through the seam leaves the session unchanged and refuses with save', async () => {
    let fail = false;
    const store = makeStore({
      appendFile: async (path, data) => {
        if (fail) throw new Error('disk full');
        await fs.appendFile(path, data, 'utf8');
      },
    });
    await store.load();
    const first = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'kept' },
      true,
    );
    if (!first.ok) throw new Error('first send failed');
    const before = store.read(PROJECT, first.session.id);
    fail = true;
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'session', session: first.session.id }, text: 'lost' },
      true,
    );
    expect(sent).toEqual({ ok: false, reason: CHAT_REASONS.save });
    expect(store.read(PROJECT, first.session.id)).toEqual(before);
    expect(logs.join('\n')).not.toContain('lost');
  });

  it('a failed first append to a new session removes its file and refuses with save', async () => {
    const store = makeStore({
      appendFile: async () => {
        throw new Error('disk full');
      },
    });
    await store.load();
    const sent = await store.send({ project: PROJECT, target: { kind: 'new' }, text: 'hi' }, true);
    expect(sent).toEqual({ ok: false, reason: CHAT_REASONS.save });
    expect(store.listForProject(PROJECT)).toEqual([]);
    expect(await fs.readdir(join(root, 'sessions', PROJECT))).toEqual([]);
  });

  it('setView saves the view, and a view that fails the parser is refused', async () => {
    const store = makeStore();
    await store.load();
    expect(await store.setView({ project: PROJECT, selection: { kind: 'new' } })).toEqual({
      ok: true,
    });
    expect(store.getView()).toEqual({ project: PROJECT, selection: { kind: 'new' } });
    const bad = await store.setView({
      project: 'not a project',
      selection: null,
    } as unknown as Parameters<SessionStore['setView']>[0]);
    expect(bad).toEqual({ ok: false, reason: CHAT_REASONS.request });
  });
});

describe('what a written line holds', () => {
  it('no secret-looking key appears, and each line has exactly the keys of D51', async () => {
    const store = makeStore();
    await store.load();
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'hello there' },
      true,
    );
    if (!sent.ok) throw new Error('send failed');
    const lines = (await fs.readFile(sessionFile(PROJECT, sent.session.id), 'utf8'))
      .split('\n')
      .filter((line) => line.trim() !== '');
    const [header, message] = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(Object.keys(header ?? {}).sort()).toEqual(
      ['v', 'kind', 'id', 'project', 'feature', 'title', 'created'].sort(),
    );
    expect(Object.keys(message ?? {}).sort()).toEqual(['kind', 'id', 'role', 'text', 'at'].sort());
    expect(lines.join('\n')).not.toMatch(/secret|password|apiKey|api_key|token/i);
  });
});

describe('assistant replies and links (D52)', () => {
  /** A new chat-only session with one user message; returns its id. */
  async function newChat(store: SessionStore): Promise<string> {
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'Plan a login page.' },
      true,
    );
    if (!sent.ok) throw new Error(`send refused: ${sent.reason}`);
    return sent.session.id;
  }

  it('saves an answered reply with its tokens, and restores it after a restart', async () => {
    const store = makeStore();
    await store.load();
    const session = await newChat(store);
    expect(
      await store.appendAssistant(PROJECT, session, { text: '  Hello there.  ', tokens: 1234 }),
    ).toEqual({ ok: true });
    const again = makeStore();
    await again.load();
    const view = again.read(PROJECT, session);
    expect(view).toMatchObject({ messages: [{ role: 'user' }, { role: 'assistant' }] });
    const reply = 'summary' in view ? view.messages[1] : undefined;
    expect(reply).toEqual({
      id: expect.any(String),
      role: 'assistant',
      text: 'Hello there.',
      at: expect.any(Number),
      tokens: 1234,
    });
    expect(Object.keys(reply ?? {})).not.toContain('status');
  });

  it('saves a stopped and an error reply with their status, and no tokens', async () => {
    const store = makeStore();
    await store.load();
    const session = await newChat(store);
    expect(
      await store.appendAssistant(PROJECT, session, { text: 'Part of', status: 'stopped' }),
    ).toEqual({ ok: true });
    expect(
      await store.appendAssistant(PROJECT, session, {
        text: 'Something went wrong',
        status: 'error',
      }),
    ).toEqual({ ok: true });
    const again = makeStore();
    await again.load();
    const view = again.read(PROJECT, session);
    expect('summary' in view && view.messages.slice(1).map((m) => m.status)).toEqual([
      'stopped',
      'error',
    ]);
    expect('summary' in view && view.messages[1]).not.toHaveProperty('tokens');
  });

  it('refuses an unknown session, an empty text, and a bad tokens or status value, and writes nothing', async () => {
    const store = makeStore();
    await store.load();
    const session = await newChat(store);
    expect(await store.appendAssistant(PROJECT, idOf(999), { text: 'x' })).toEqual({
      ok: false,
      reason: CHAT_REASONS.noSession,
    });
    for (const reply of [
      { text: '   ' },
      { text: 'x', tokens: -1 },
      { text: 'x', tokens: 1.5 },
      { text: 'x', status: 'answered' as 'stopped' },
    ]) {
      expect(await store.appendAssistant(PROJECT, session, reply)).toEqual({
        ok: false,
        reason: CHAT_REASONS.save,
      });
    }
    expect(store.read(PROJECT, session)).toMatchObject({ summary: { count: 1 } });
  });

  it('cuts a reply longer than MAX_MESSAGE_CHARS to that length', async () => {
    const store = makeStore();
    await store.load();
    const session = await newChat(store);
    expect(
      await store.appendAssistant(PROJECT, session, { text: 'a'.repeat(MAX_MESSAGE_CHARS + 5) }),
    ).toEqual({ ok: true });
    const view = store.read(PROJECT, session);
    expect('summary' in view && view.messages[1]?.text.length).toBe(MAX_MESSAGE_CHARS);
  });

  it('refuses the reply of a full session, and writes nothing', async () => {
    const lines = [headerLine(idOf(1), PROJECT)];
    for (let n = 0; n < MAX_SESSION_MESSAGES; n++) lines.push(messageText(n));
    await seed(PROJECT, idOf(1), lines);
    const store = makeStore();
    await store.load();
    expect(await store.appendAssistant(PROJECT, idOf(1), { text: 'late' })).toEqual({
      ok: false,
      reason: CHAT_REASONS.save,
    });
    expect(store.read(PROJECT, idOf(1))).toMatchObject({
      summary: { count: MAX_SESSION_MESSAGES },
    });
    expect(logs.some((line) => line.includes('could not be saved'))).toBe(true);
  });

  it('a failed append leaves the reply out of memory and refuses with save', async () => {
    const seeded = makeStore();
    await seeded.load();
    const session = await newChat(seeded);
    const failing = makeStore({
      appendFile: () => Promise.reject(new Error('disk full')),
    });
    await failing.load();
    expect(await failing.appendAssistant(PROJECT, session, { text: 'lost' })).toEqual({
      ok: false,
      reason: CHAT_REASONS.save,
    });
    expect(failing.read(PROJECT, session)).toMatchObject({ summary: { count: 1 } });
    expect(logs.join('\n')).not.toContain('lost');
  });

  it('a link sets the feature, the summary reports it, and it is found after a restart', async () => {
    const store = makeStore();
    await store.load();
    const session = await newChat(store);
    expect(await store.link(PROJECT, session, 'demo-feature')).toEqual({ ok: true });
    expect(store.listForProject(PROJECT)[0]?.feature).toBe('demo-feature');
    expect(store.findByFeature(PROJECT, 'demo-feature')?.id).toBe(session);
    const text = await fs.readFile(sessionFile(PROJECT, session), 'utf8');
    expect(text).toMatch(/"kind":"link","feature":"demo-feature","at":\d+\}\n$/);
    const again = makeStore();
    await again.load();
    expect(again.listForProject(PROJECT)[0]?.feature).toBe('demo-feature');
    expect(again.read(PROJECT, session)).toMatchObject({ summary: { count: 1 }, skipped: 0 });
  });

  it('refuses a second link, a bad slug, a feature another session holds, and an unknown session', async () => {
    const store = makeStore();
    await store.load();
    const first = await newChat(store);
    const second = await newChat(store);
    expect(await store.link(PROJECT, first, 'alpha')).toEqual({ ok: true });
    expect(await store.link(PROJECT, first, 'beta')).toEqual({
      ok: false,
      reason: CHAT_REASONS.save,
    });
    expect(await store.link(PROJECT, second, 'alpha')).toEqual({
      ok: false,
      reason: CHAT_REASONS.save,
    });
    expect(await store.link(PROJECT, second, 'Bad Slug')).toEqual({
      ok: false,
      reason: CHAT_REASONS.save,
    });
    expect(await store.link(PROJECT, idOf(999), 'gamma')).toEqual({
      ok: false,
      reason: CHAT_REASONS.noSession,
    });
    expect(store.findByFeature(PROJECT, 'alpha')?.id).toBe(first);
  });

  it('skips a link line in a session whose header already has a feature, and counts it', async () => {
    const id = idOf(1);
    await seed(PROJECT, id, [
      headerLine(id, PROJECT, { feature: 'alpha' }),
      '{"kind":"link","feature":"beta","at":1790000000000}',
      messageText(1),
    ]);
    const store = makeStore();
    await store.load();
    expect(store.read(PROJECT, id)).toMatchObject({
      summary: { feature: 'alpha', count: 1 },
      skipped: 1,
    });
    expect(logs.join('\n')).toContain('skipped 1 line(s)');
  });

  it('a link line in an unlinked session sets the feature, the last valid one wins', async () => {
    const id = idOf(1);
    await seed(PROJECT, id, [
      headerLine(id, PROJECT),
      '{"kind":"link","feature":"alpha","at":1790000000000}',
      '{"kind":"link","feature":"Bad Slug","at":1790000000000}',
      '{"kind":"link","feature":"beta","at":1790000000000}',
      messageText(1),
    ]);
    const store = makeStore();
    await store.load();
    expect(store.read(PROJECT, id)).toMatchObject({
      summary: { feature: 'beta', count: 1 },
      skipped: 1,
    });
  });
});

describe('questions, answers, steps and events (p5-chat-blocks, D53)', () => {
  const CARD = '99999999-8888-4777-8666-555555555555';
  const CARD2 = '99999999-8888-4777-8666-444444444444';
  const MSG = '77777777-6666-4555-8444-333333333333';
  const ask = {
    id: CARD,
    kind: 'choice' as const,
    question: 'Which path?',
    options: [{ label: 'Plain' }, { label: 'Detailed', detail: 'More work' }],
    recommended: 1,
    index: 1,
    total: 2,
  };

  /** A new chat-only session with one user message, returns its id. */
  async function newChat(store: SessionStore): Promise<string> {
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'Plan a login page.' },
      true,
    );
    if (!sent.ok) throw new Error(`send refused: ${sent.reason}`);
    return sent.session.id;
  }

  /** A reply that asks, saved through the store. */
  async function askReply(store: SessionStore, session: string, extra = {}) {
    return store.appendAssistant(PROJECT, session, {
      text: 'Here is my plan.',
      steps: [{ text: 'Read docs/a.md', ok: true }],
      ask,
      ...extra,
    });
  }

  it('saves a reply with its card and steps, and restores them, with the card open', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    expect(await askReply(store, id)).toEqual({ ok: true });
    const view = store.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.openCard).toBe(CARD);
    const reply = view.messages[view.messages.length - 1];
    expect(reply?.ask).toEqual(ask);
    expect(reply?.steps).toEqual([{ text: 'Read docs/a.md', ok: true }]);
    expect(reply?.status).toBeUndefined();

    const again = makeStore();
    await again.load();
    expect(again.read(PROJECT, id)).toMatchObject({ openCard: CARD });
  });

  it('saves a reply that asks with empty text, and refuses a card with a status', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    expect(await askReply(store, id, { text: '' })).toEqual({ ok: true });
    expect(await askReply(store, id, { status: 'stopped', ask: { ...ask, id: CARD2 } })).toEqual({
      ok: false,
      reason: CHAT_REASONS.save,
    });
  });

  it('refuses a card id that a reply of the session already has', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    expect((await askReply(store, id)).ok).toBe(true);
    expect((await askReply(store, id)).ok).toBe(false);
  });

  it('a click answer saves an answer line, closes the card, and restores after a restart', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    await askReply(store, id);
    expect(await store.answer(PROJECT, id, { card: CARD, choice: 1 })).toEqual({ ok: true });
    const view = store.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.openCard).toBeNull();
    expect(view.items.at(-1)).toMatchObject({ kind: 'answer', card: CARD, choice: 1 });

    const again = makeStore();
    await again.load();
    const restored = again.read(PROJECT, id);
    if (!('summary' in restored)) throw new Error('expected a view');
    expect(restored.openCard).toBeNull();
    expect(restored.items.at(-1)).toMatchObject({ kind: 'answer', card: CARD, choice: 1 });
  });

  it('refuses an answer for a card that is not open, a bad choice, and a message that is not the user', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    const before = await fs.readFile(sessionFile(PROJECT, id), 'utf8');
    expect(await store.answer(PROJECT, id, { card: CARD, choice: 0 })).toEqual({
      ok: false,
      reason: 'This question can no longer be answered.',
    });
    await askReply(store, id);
    expect(await store.answer(PROJECT, id, { card: CARD, choice: 2 })).toEqual({
      ok: false,
      reason: 'That choice is not one of the options.',
    });
    expect(await store.answer(PROJECT, id, { card: CARD, choice: -1 })).toEqual({
      ok: false,
      reason: 'That choice is not one of the options.',
    });
    expect(await store.answer(PROJECT, id, { card: CARD, message: MSG })).toEqual({
      ok: false,
      reason: CHAT_REASONS.save,
    });
    expect(await store.answer('no-such-project', id, { card: CARD, choice: 0 })).toEqual({
      ok: false,
      reason: CHAT_REASONS.noSession,
    });
    const after = await fs.readFile(sessionFile(PROJECT, id), 'utf8');
    expect(after.split('\n').filter((line) => line.includes('"kind":"answer"'))).toHaveLength(0);
    expect(before.length).toBeLessThan(after.length);
  });

  it('a second answer to the same card is refused, and writes nothing', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    await askReply(store, id);
    expect((await store.answer(PROJECT, id, { card: CARD, choice: 0 })).ok).toBe(true);
    const size = (await fs.readFile(sessionFile(PROJECT, id), 'utf8')).length;
    expect(await store.answer(PROJECT, id, { card: CARD, choice: 1 })).toEqual({
      ok: false,
      reason: 'This question can no longer be answered.',
    });
    expect((await fs.readFile(sessionFile(PROJECT, id), 'utf8')).length).toBe(size);
  });

  it('a typed message to an open card writes the user line and the answer line together', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    await askReply(store, id);
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'session', session: id }, text: 'My own way.' },
      true,
      CARD,
    );
    expect(sent.ok).toBe(true);
    const lines = (await fs.readFile(sessionFile(PROJECT, id), 'utf8')).trim().split('\n');
    const last = JSON.parse(lines[lines.length - 1] ?? '{}') as Record<string, unknown>;
    const before = JSON.parse(lines[lines.length - 2] ?? '{}') as Record<string, unknown>;
    expect(before).toMatchObject({ kind: 'message', role: 'user', text: 'My own way.' });
    expect(last).toMatchObject({ kind: 'answer', card: CARD });
    expect(last['message']).toBe(before['id']);

    const view = store.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.openCard).toBeNull();
  });

  it('a send with a card that is not open is refused with notOpen, and writes nothing', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    const size = (await fs.readFile(sessionFile(PROJECT, id), 'utf8')).length;
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'session', session: id }, text: 'Hi.' },
      true,
      CARD,
    );
    expect(sent).toEqual({ ok: false, reason: 'This question can no longer be answered.' });
    expect((await fs.readFile(sessionFile(PROJECT, id), 'utf8')).length).toBe(size);
  });

  it('an event line is saved in file order, restored after a restart, and a bad one is refused', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    expect(
      await store.event(PROJECT, id, { event: 'feature-started', feature: 'p5-chat-blocks' }),
    ).toEqual({ ok: true });
    expect(await store.event(PROJECT, id, { event: 'spec-locked', feature: 'Bad Slug' })).toEqual({
      ok: false,
      reason: CHAT_REASONS.save,
    });
    const again = makeStore();
    await again.load();
    const view = again.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.items.at(-1)).toMatchObject({
      kind: 'event',
      event: 'feature-started',
      feature: 'p5-chat-blocks',
    });
  });

  it('restores every block after a restart: the steps, the answered cards and the receipts', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    await askReply(store, id);
    await store.answer(PROJECT, id, { card: CARD, choice: 0 });
    await store.appendAssistant(PROJECT, id, {
      text: 'Next.',
      ask: { ...ask, id: CARD2, question: 'Second?' },
    });
    const again = makeStore();
    await again.load();
    const view = again.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.openCard).toBe(CARD2);
    expect(view.items.filter((item) => item.kind === 'answer')).toHaveLength(1);
    expect(view.messages.find((message) => message.ask?.id === CARD)?.steps).toHaveLength(1);
  });

  it('skips and counts a bad answer, a second answer, an unknown card and a bad event on load', async () => {
    const id = idOf(9001);
    await seed(PROJECT, id, [
      headerLine(id, PROJECT),
      JSON.stringify({ kind: 'message', id: MSG, role: 'user', text: 'hi', at: 1 }),
      JSON.stringify({
        kind: 'message',
        id: idOf(9002),
        role: 'assistant',
        text: 'Q',
        at: 2,
        ask,
      }),
      JSON.stringify({ kind: 'answer', card: CARD, at: 3, choice: 0 }),
      JSON.stringify({ kind: 'answer', card: CARD, at: 4, choice: 1 }),
      JSON.stringify({ kind: 'answer', card: CARD2, at: 5, choice: 0 }),
      JSON.stringify({ kind: 'answer', card: CARD, at: 6, choice: 9 }),
      JSON.stringify({ kind: 'event', event: 'other', feature: 'p5-x', at: 7 }),
    ]);
    const store = makeStore();
    await store.load();
    const view = store.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.items.filter((item) => item.kind === 'answer')).toHaveLength(1);
    expect(view.skipped).toBe(4);
    expect(view.openCard).toBeNull();
  });

  it('skips and counts a repeated card id and a bad card on load, and an answer that points at a missing message', async () => {
    const id = idOf(9003);
    await seed(PROJECT, id, [
      headerLine(id, PROJECT),
      JSON.stringify({ kind: 'message', id: idOf(9004), role: 'assistant', text: 'Q', at: 2, ask }),
      JSON.stringify({ kind: 'message', id: idOf(9005), role: 'assistant', text: 'Q', at: 3, ask }),
      JSON.stringify({
        kind: 'message',
        id: idOf(9006),
        role: 'assistant',
        text: 'Q',
        at: 4,
        ask: { ...ask, id: CARD2, options: [{ label: 'only' }] },
      }),
      JSON.stringify({ kind: 'answer', card: CARD, at: 5, message: MSG }),
    ]);
    const store = makeStore();
    await store.load();
    const view = store.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.messages).toHaveLength(1);
    expect(view.skipped).toBe(3);
    expect(view.openCard).toBe(CARD);
  });

  it('does not count answer and event lines toward the message limit', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    await askReply(store, id);
    for (let n = 0; n < 5; n++) {
      expect((await store.event(PROJECT, id, { event: 'spec-locked', feature: 'p5-x' })).ok).toBe(
        true,
      );
    }
    const view = store.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    expect(view.messages).toHaveLength(2);
    expect(view.items.filter((item) => item.kind === 'event')).toHaveLength(5);
  });

  it('a receipt line (D58) is saved in file order, restored after a restart, and a bad one is refused', async () => {
    const store = makeStore();
    await store.load();
    const id = await newChat(store);
    expect(
      await store.receipt(PROJECT, id, { receipt: 'approved-plan', feature: 'p6-next-bar' }),
    ).toEqual({ ok: true });
    expect(
      await store.receipt(PROJECT, id, { receipt: 'approved-spec', feature: 'p6-next-bar' }),
    ).toEqual({ ok: true });
    expect(
      await store.receipt(PROJECT, id, {
        receipt: 'approved-build' as never,
        feature: 'p6-next-bar',
      }),
    ).toEqual({ ok: false, reason: CHAT_REASONS.save });
    expect(
      await store.receipt(PROJECT, id, { receipt: 'approved-plan', feature: 'Bad Slug' }),
    ).toEqual({ ok: false, reason: CHAT_REASONS.save });
    expect(
      await store.receipt(PROJECT, idOf(999), { receipt: 'approved-plan', feature: 'p6-next-bar' }),
    ).toEqual({ ok: false, reason: CHAT_REASONS.noSession });
    const again = makeStore();
    await again.load();
    const view = again.read(PROJECT, id);
    if (!('summary' in view)) throw new Error('expected a view');
    const receipts = view.items.filter((item) => item.kind === 'receipt');
    expect(receipts).toEqual([
      expect.objectContaining({
        kind: 'receipt',
        receipt: 'approved-plan',
        feature: 'p6-next-bar',
      }),
      expect.objectContaining({
        kind: 'receipt',
        receipt: 'approved-spec',
        feature: 'p6-next-bar',
      }),
    ]);
  });
});
