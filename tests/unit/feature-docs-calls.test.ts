// The documents pane's IPC handlers (p6-documents-pane, D57, AC8): src/main/workflow/feature-docs-calls.ts. Every refusal
// is a fixed DOC_TEXTS text; the sender and the exact request shape are checked; the Story sources (ticket, file, paste,
// first message, none) are covered; a file path outside the root is refused; the watch lifecycle is checked through a
// recording createWatcher; and the log lines hold no path and no text.

import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import type { Environment } from '../../src/main/env/types';
import type { HumanActionSender } from '../../src/main/human/channel';
import {
  createFeatureDocsCalls,
  type FeatureDocsCallsDeps,
  type ProjectConnection,
} from '../../src/main/workflow/feature-docs-calls';
import type {
  FeatureDocsWatcher,
  FeatureDocsWatcherOptions,
} from '../../src/main/workflow/feature-docs';
import { DOC_TEXTS } from '../../src/shared/documents-pane';
import type { SessionView } from '../../src/shared/chat-sessions';
import type { TrackerTicket } from '../../src/main/tracker/service';
import { TRACKER_TEXTS } from '../../src/shared/tracker';

const TRUSTED: HumanActionSender = { senderId: 1, frameUrl: 'app://main/index.html' };
const OTHER: HumanActionSender = { senderId: 2, frameUrl: 'https://example.com/' };
const SESSION = '0f8c2a6e-1b3d-4c5e-8f70-123456789abc';
const PROJECT = 'p1';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-feature-docs-calls-'));
  await mkdir(join(root, 'docs', 'specs', 'p6-demo'), { recursive: true });
  await writeFile(join(root, 'docs', 'specs', 'p6-demo', 'PLAN.md'), 'Status: approved\n');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

interface Harness {
  calls: ReturnType<typeof createFeatureDocsCalls>;
  logs: string[];
  pushes: { projectId: string; feature: string }[];
  created: { options: FeatureDocsWatcherOptions; closed: { count: number } }[];
  states: Map<string, ProjectConnection | null>;
  ticket: TrackerTicket;
  session: SessionView | { ok: false; reason: string };
  setState(projectId: string, state: ProjectConnection | null): void;
}

/** The calls with fake collaborators: the local environment on the temp root, and a recording watcher factory. */
function harnessOf(
  options: { ticket?: TrackerTicket; session?: SessionView | { ok: false; reason: string } } = {},
): Harness {
  const logs: string[] = [];
  const pushes: { projectId: string; feature: string }[] = [];
  const created: Harness['created'] = [];
  const states = new Map<string, ProjectConnection | null>([[PROJECT, 'connected']]);
  const harness: Harness = {
    calls: undefined as unknown as ReturnType<typeof createFeatureDocsCalls>,
    logs,
    pushes,
    created,
    states,
    ticket: options.ticket ?? { ok: false, reason: TRACKER_TEXTS.noToken },
    session: options.session ?? viewOf([], []),
    setState(projectId, state) {
      states.set(projectId, state);
    },
  };
  const env: Environment = localEnvironment();
  const deps: FeatureDocsCallsDeps = {
    isTrustedSender: (sender) => sender.senderId === TRUSTED.senderId,
    stateOf: (projectId) => states.get(projectId) ?? null,
    environmentOf: (projectId) => (states.get(projectId) === 'connected' ? env : null),
    rootOf: (projectId) => (states.get(projectId) === 'connected' ? root : null),
    approvalOf: async () => 'none',
    ticketSource: () => ({ read: async () => harness.ticket }),
    readSession: () => harness.session,
    push: (event) => {
      pushes.push(event);
    },
    logger: {
      info: (message) => logs.push(message),
      error: (message) => logs.push(message),
    },
    createWatcher: (watchOptions): FeatureDocsWatcher => {
      const closed = { count: 0 };
      created.push({ options: watchOptions, closed });
      return {
        refresh: async () => undefined,
        close: () => {
          closed.count += 1;
        },
      };
    },
  };
  harness.calls = createFeatureDocsCalls(deps);
  return harness;
}

/** A session view: its items and messages, as the store gives them. */
function viewOf(items: SessionView['items'], messages: SessionView['messages']): SessionView {
  return {
    summary: {
      id: SESSION,
      project: PROJECT,
      feature: null,
      title: 't',
      created: 0,
      updated: 0,
      count: messages.length,
    },
    messages,
    items,
    openCard: null,
    skipped: 0,
  };
}

const REQUEST = { projectId: PROJECT, feature: 'p6-demo' };

describe('harness:feature-docs (read)', () => {
  it('reads one feature for the trusted window, with its documents', async () => {
    const h = harnessOf();
    const result = await h.calls.read(TRUSTED, REQUEST);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.docs?.files['PLAN.md'].text).toBe('Status: approved\n');
  });

  it('refuses a sender that is not the window with the request text', async () => {
    const h = harnessOf();
    expect(await h.calls.read(OTHER, REQUEST)).toEqual({ ok: false, reason: DOC_TEXTS.request });
  });

  it.each([
    ['an extra key', { ...REQUEST, extra: 1 }],
    ['a missing key', { projectId: PROJECT }],
    ['a bad project id', { projectId: 'Bad Project', feature: 'p6-demo' }],
    ['a bad feature slug', { projectId: PROJECT, feature: '../escape' }],
    ['a value that is not an object', 'p6-demo'],
    ['an array', [PROJECT, 'p6-demo']],
  ])('refuses %s with the request text', async (_label, raw) => {
    const h = harnessOf();
    expect(await h.calls.read(TRUSTED, raw)).toEqual({ ok: false, reason: DOC_TEXTS.request });
  });

  it('refuses a project that is not known with the request text', async () => {
    const h = harnessOf();
    expect(await h.calls.read(TRUSTED, { projectId: 'nope', feature: 'p6-demo' })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
  });

  it('answers an unconnected project with the unreachable text', async () => {
    const h = harnessOf();
    h.setState(PROJECT, 'unreachable');
    expect(await h.calls.read(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: DOC_TEXTS.unreachable,
    });
  });
});

describe('harness:feature-docs-watch', () => {
  it('watches the feature for the window, and a null request stops it', async () => {
    const h = harnessOf();
    expect(await h.calls.watch(TRUSTED, REQUEST)).toEqual({ ok: true });
    expect(h.created).toHaveLength(1);
    expect(h.created[0]?.options.feature).toBe('p6-demo');
    expect(await h.calls.watch(TRUSTED, null)).toEqual({ ok: true });
    expect(h.created[0]?.closed.count).toBe(1);
  });

  it('a new watch replaces the old one', async () => {
    const h = harnessOf();
    await h.calls.watch(TRUSTED, REQUEST);
    await h.calls.watch(TRUSTED, { projectId: PROJECT, feature: 'p6-other' });
    expect(h.created).toHaveLength(2);
    expect(h.created[0]?.closed.count).toBe(1);
    expect(h.created[1]?.closed.count).toBe(0);
  });

  it('refuses a bad sender, a bad shape and an unknown project with the request text', async () => {
    const h = harnessOf();
    expect(await h.calls.watch(OTHER, REQUEST)).toEqual({ ok: false, reason: DOC_TEXTS.request });
    expect(await h.calls.watch(TRUSTED, { projectId: PROJECT })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
    expect(await h.calls.watch(TRUSTED, { projectId: 'nope', feature: 'p6-demo' })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
  });

  it('closes on a removed project, and on an unreachable state, and arms and pushes on the way back', async () => {
    const h = harnessOf();
    await h.calls.watch(TRUSTED, REQUEST);
    h.calls.stateChanged(PROJECT, 'unreachable');
    expect(h.created[0]?.closed.count).toBe(1);
    h.calls.stateChanged(PROJECT, 'connected');
    expect(h.created).toHaveLength(2);
    expect(h.pushes).toEqual([{ projectId: PROJECT, feature: 'p6-demo' }]);
    h.calls.projectRemoved(PROJECT);
    expect(h.created[1]?.closed.count).toBe(1);
  });

  it('closes the watch when the window closes, and a change pushes the pair', async () => {
    const h = harnessOf();
    await h.calls.watch(TRUSTED, REQUEST);
    h.created[0]?.options.onChange();
    expect(h.pushes).toEqual([{ projectId: PROJECT, feature: 'p6-demo' }]);
    h.calls.close();
    expect(h.created[0]?.closed.count).toBe(1);
  });

  it('does not arm a watch for an unreachable project until it connects', async () => {
    const h = harnessOf();
    h.setState(PROJECT, 'unreachable');
    expect(await h.calls.watch(TRUSTED, REQUEST)).toEqual({ ok: true });
    expect(h.created).toHaveLength(0);
  });
});

describe('harness:story-source (D57)', () => {
  it('refuses a bad sender, a bad shape, a bad session id, and an unknown project', async () => {
    const h = harnessOf();
    expect(await h.calls.storySource(OTHER, { projectId: PROJECT, sessionId: SESSION })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
    expect(await h.calls.storySource(TRUSTED, { projectId: PROJECT })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
    expect(await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: 'nope' })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
    expect(await h.calls.storySource(TRUSTED, { projectId: 'nope', sessionId: SESSION })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
  });

  it('gives the pasted text of a paste start', async () => {
    const h = harnessOf({
      session: viewOf(
        [{ kind: 'start', line: { kind: 'start', way: 'paste', text: 'the spec', at: 5 } }],
        [],
      ),
    });
    const result = await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION });
    expect(result).toMatchObject({ ok: true, story: { kind: 'paste', text: 'the spec' } });
  });

  it('gives the ticket title and body of a ticket start', async () => {
    const h = harnessOf({
      ticket: {
        ok: true,
        title: 'Add the pane',
        body: 'Body text',
        state: 'open',
        labels: [],
        url: 'https://x',
      },
      session: viewOf(
        [
          {
            kind: 'start',
            line: { kind: 'start', way: 'ticket', ticket: 12, title: 'Add the pane', at: 5 },
          },
        ],
        [],
      ),
    });
    const result = await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION });
    expect(result).toMatchObject({
      ok: true,
      story: { kind: 'ticket', title: '#12 Add the pane', text: 'Body text' },
    });
  });

  it('gives the start title with a note when the ticket cannot be read', async () => {
    const reason = TRACKER_TEXTS.noToken;
    const h = harnessOf({
      ticket: { ok: false, reason },
      session: viewOf(
        [
          {
            kind: 'start',
            line: { kind: 'start', way: 'ticket', ticket: 12, title: 'Add the pane', at: 5 },
          },
        ],
        [],
      ),
    });
    const result = await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION });
    expect(result).toMatchObject({
      ok: true,
      story: { kind: 'ticket', title: '#12 Add the pane', text: '', note: reason },
    });
  });

  it('reads a file start through the environment, inside the root', async () => {
    await mkdir(join(root, 'notes'), { recursive: true });
    await writeFile(join(root, 'notes', 'brief.md'), '# Brief\n');
    const h = harnessOf({
      session: viewOf(
        [{ kind: 'start', line: { kind: 'start', way: 'file', path: 'notes/brief.md', at: 5 } }],
        [],
      ),
    });
    const result = await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION });
    expect(result).toMatchObject({
      ok: true,
      story: { kind: 'file', title: 'brief.md', text: '# Brief\n' },
    });
  });

  it('refuses a file path outside the project root', async () => {
    const h = harnessOf({
      session: viewOf(
        [{ kind: 'start', line: { kind: 'start', way: 'file', path: '../secret.md', at: 5 } }],
        [],
      ),
    });
    expect(await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
  });

  it('gives a missing file as unreadable, with its fixed note', async () => {
    const h = harnessOf({
      session: viewOf(
        [{ kind: 'start', line: { kind: 'start', way: 'file', path: 'notes/none.md', at: 5 } }],
        [],
      ),
    });
    const result = await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION });
    expect(result).toMatchObject({
      ok: true,
      story: { kind: 'file', text: '', note: DOC_TEXTS.unreadable },
    });
  });

  it('gives the first user message when there is no start line', async () => {
    const h = harnessOf({
      session: viewOf(
        [],
        [
          { id: 'a', role: 'assistant', text: 'hello', at: 1 },
          { id: 'b', role: 'user', text: 'the first question', at: 2 },
        ],
      ),
    });
    const result = await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION });
    expect(result).toMatchObject({
      ok: true,
      story: { kind: 'message', text: 'the first question' },
    });
  });

  it('gives none when the session has no message', async () => {
    const h = harnessOf({ session: viewOf([], []) });
    expect(await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION })).toEqual({
      ok: true,
      story: { kind: 'none' },
    });
  });

  it('refuses a session the store does not have', async () => {
    const h = harnessOf({ session: { ok: false, reason: 'no chat with this id' } });
    expect(await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION })).toEqual({
      ok: false,
      reason: DOC_TEXTS.request,
    });
  });
});

describe('the logs (AC8)', () => {
  it('name outcomes only: no path, no document text, no pasted text', async () => {
    const h = harnessOf({
      session: viewOf(
        [{ kind: 'start', line: { kind: 'start', way: 'paste', text: 'SECRET PASTE', at: 5 } }],
        [],
      ),
    });
    await h.calls.read(TRUSTED, REQUEST);
    await h.calls.watch(TRUSTED, REQUEST);
    await h.calls.storySource(TRUSTED, { projectId: PROJECT, sessionId: SESSION });
    await h.calls.read(OTHER, REQUEST);
    expect(h.logs.length).toBeGreaterThan(0);
    for (const line of h.logs) {
      expect(line).not.toContain(root);
      expect(line).not.toContain('Status: approved');
      expect(line).not.toContain('SECRET PASTE');
    }
  });
});
