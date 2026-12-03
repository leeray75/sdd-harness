import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CHAT_REASONS,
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
