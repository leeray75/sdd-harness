import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSessionStore, type SessionStore } from '../../src/main/sessions/store';
import { START_REASONS, type StartLine } from '../../src/shared/start-flow';

// The session store's start lines (p5-new-feature-flow, D55, Design §3): a start line is written and read back, it is
// the first item only, and a paste writes its bubble in the same append.

const PROJECT = '11111111-2222-4333-8444-555555555555';

function idOf(n: number): string {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

let root: string;
let logs: string[];
let counter: number;

function makeStore(): SessionStore {
  return createSessionStore({
    rootDir: root,
    newId: () => idOf(++counter),
    now: () => 1790000000000 + counter * 1000,
    logger: {
      info: (message) => logs.push(message),
      error: (message) => logs.push(message),
    },
  });
}

function sessionFile(id: string): string {
  return join(root, 'sessions', PROJECT, `${id}.jsonl`);
}

const TICKET: StartLine = {
  kind: 'start',
  way: 'ticket',
  ticket: 7,
  title: 'Fix login',
  at: 1790000000500,
};
const FILE: StartLine = { kind: 'start', way: 'file', path: 'docs/idea.md', at: 1790000000500 };
const PASTE: StartLine = {
  kind: 'start',
  way: 'paste',
  text: 'The spec\nline two',
  at: 1790000000500,
};

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'sdd-start-'));
  logs = [];
  counter = 0;
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('createStartedSession', () => {
  it('writes a chat-only header and the start line, and reads the line back after a restart', async () => {
    const store = makeStore();
    const made = await store.createStartedSession(PROJECT, TICKET);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.session.feature).toBeNull();
    expect(made.session.title).toBe('#7 Fix login');
    expect(made.session.count).toBe(0);

    const text = await fs.readFile(sessionFile(made.session.id), 'utf8');
    const lines = text
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toEqual({
      kind: 'start',
      way: 'ticket',
      ticket: 7,
      title: 'Fix login',
      at: 1790000000500,
    });

    const restarted = makeStore();
    await restarted.load();
    const view = restarted.read(PROJECT, made.session.id);
    if (!('items' in view)) throw new Error('the session should be read');
    expect(view.items).toEqual([{ kind: 'start', line: TICKET }]);
    expect(view.messages).toEqual([]);
    expect(view.skipped).toBe(0);
  });

  it('writes a file start with its path as the title, and a paste with its bubble in one append', async () => {
    const store = makeStore();
    const file = await store.createStartedSession(PROJECT, FILE);
    expect(file.ok && file.session.title).toBe('docs/idea.md');

    const paste = await store.createStartedSession(PROJECT, PASTE);
    if (!paste.ok) throw new Error('the paste should be saved');
    expect(paste.session.title).toBe('The spec');
    expect(paste.session.count).toBe(1);

    const restarted = makeStore();
    await restarted.load();
    const view = restarted.read(PROJECT, paste.session.id);
    if (!('items' in view)) throw new Error('the session should be read');
    expect(view.items[0]).toEqual({ kind: 'start', line: PASTE });
    expect(view.items[1]).toMatchObject({
      kind: 'message',
      message: { role: 'user', text: 'The spec\nline two' },
    });
    expect(view.messages).toHaveLength(1);
  });

  it('refuses a bad start line before any write', async () => {
    const store = makeStore();
    const bad = { kind: 'start', way: 'file', path: '../x.md', at: 1 } as unknown as StartLine;
    const result = await store.createStartedSession(PROJECT, bad);
    expect(result).toEqual({ ok: false, reason: START_REASONS.request });
    await expect(fs.readdir(join(root, 'sessions'))).rejects.toThrow();
  });

  it('refuses a start when the file cannot be written, and writes nothing', async () => {
    const store = createSessionStore({
      rootDir: root,
      newId: () => idOf(++counter),
      now: () => 1790000000000,
      logger: { info: () => undefined, error: (message) => logs.push(message) },
      appendFile: async () => {
        throw new Error('disk full');
      },
    });
    const result = await store.createStartedSession(PROJECT, PASTE);
    expect(result.ok).toBe(false);
    expect(store.listForProject(PROJECT)).toEqual([]);
  });
});

describe('reading a start line', () => {
  it('skips and counts a start line that is not the first item, and a bad one', async () => {
    const id = idOf(900);
    const header = JSON.stringify({
      v: 1,
      kind: 'session',
      id,
      project: PROJECT,
      feature: null,
      title: 'A chat',
      created: 1790000000000,
    });
    const message = JSON.stringify({
      kind: 'message',
      id: idOf(901),
      role: 'user',
      text: 'hello',
      at: 1790000001000,
    });
    const start = JSON.stringify(TICKET);
    const badStart = JSON.stringify({ kind: 'start', way: 'file', path: '../a.md', at: 1 });
    await fs.mkdir(join(root, 'sessions', PROJECT), { recursive: true });
    await fs.writeFile(
      sessionFile(id),
      [header, message, start, badStart].join('\n') + '\n',
      'utf8',
    );

    const store = makeStore();
    await store.load();
    const view = store.read(PROJECT, id);
    if (!('items' in view)) throw new Error('the session should be read');
    expect(view.items.map((item) => item.kind)).toEqual(['message']);
    expect(view.skipped).toBe(2);
    expect(logs.some((line) => line.includes('skipped 2 line(s)'))).toBe(true);
  });

  it('keeps a start line that is the first line after the header', async () => {
    const id = idOf(950);
    const header = JSON.stringify({
      v: 1,
      kind: 'session',
      id,
      project: PROJECT,
      feature: null,
      title: 'The spec',
      created: 1790000000000,
    });
    await fs.mkdir(join(root, 'sessions', PROJECT), { recursive: true });
    await fs.writeFile(
      sessionFile(id),
      [header, JSON.stringify(PASTE), JSON.stringify(TICKET)].join('\n') + '\n',
      'utf8',
    );
    const store = makeStore();
    await store.load();
    const view = store.read(PROJECT, id);
    if (!('items' in view)) throw new Error('the session should be read');
    expect(view.items).toEqual([{ kind: 'start', line: PASTE }]);
    expect(view.skipped).toBe(1);
  });
});
