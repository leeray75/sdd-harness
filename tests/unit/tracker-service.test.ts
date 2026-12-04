// The tracker service (p5-tracker-read, D54): src/main/tracker/service.ts. The secret store and the project
// lookup are in-memory fakes, the environment is a fake with a controllable connection and origin, and the
// GitHub client is the real one aimed at the local fake server, so no test reaches the real API. The leak test
// sends a known token through every error path and checks that no result and no log line holds it.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Environment } from '../../src/main/env/types';
import { createGithubClient } from '../../src/main/tracker/github';
import {
  createTrackerService,
  GITHUB_SECRET,
  type TrackerProjects,
  type TrackerService,
} from '../../src/main/tracker/service';
import type { Project } from '../../src/main/projects/store';
import type { SecretStore } from '../../src/main/secrets/store';
import { DEFAULT_RULES } from '../../src/shared/project-rules';
import { MAX_BODY_CHARS, TRACKER_TEXTS } from '../../src/shared/tracker';
import { startFakeGithubServer, type FakeGithubServer } from '../support/fake-github-server';

const TOKEN = 'github_pat_LeakCheckToken0123456789';
const PROJECT_ID = '11111111-1111-4111-8111-111111111111';

let server: FakeGithubServer;
let entries: Map<string, string>;
let lines: string[];
let projectMap: Map<string, Project>;
let origin: string | null | 'fail';
let state: 'connected' | 'unreachable';
let saveFails: boolean;

function project(extra: Partial<Project> = {}): Project {
  return {
    id: PROJECT_ID,
    name: 'Widgets',
    environment: { kind: 'local' },
    root: '/repo',
    rules: DEFAULT_RULES,
    ...extra,
  };
}

function secrets(): Pick<SecretStore, 'read' | 'save' | 'delete' | 'listNames'> {
  return {
    read: (name) => entries.get(name) ?? null,
    save: (name, value) => {
      if (saveFails) throw new Error('secure storage is unavailable, so the secret was not saved');
      entries.set(name, value);
    },
    delete: (name) => entries.delete(name),
    listNames: () => [...entries.keys()].sort(),
  };
}

function projects(): TrackerProjects {
  return {
    get: (id) => projectMap.get(id) ?? null,
    setTrackerRepo: async (id, repo) => {
      const current = projectMap.get(id);
      if (current === undefined) return { ok: false, reason: 'no project' };
      const next: Project = { ...current };
      if (repo === null) delete next.tracker;
      else next.tracker = { repo };
      projectMap.set(id, next);
      return { ok: true, project: next };
    },
  };
}

function fakeEnv(): Environment {
  return {
    connection: { state: () => state },
    git: {
      originUrl: async () =>
        origin === 'fail' ? { ok: false, code: 'failed' } : { ok: true, value: origin },
    },
  } as unknown as Environment;
}

function service(): TrackerService {
  return createTrackerService({
    secrets: secrets(),
    client: createGithubClient({ baseUrl: server.url, fetch: globalThis.fetch, timeoutMs: 2000 }),
    projects: projects(),
    envFor: () => fakeEnv(),
    logger: {
      info: (message) => lines.push(message),
      error: (message) => lines.push(message),
    },
  });
}

beforeEach(async () => {
  server = await startFakeGithubServer();
  entries = new Map();
  lines = [];
  projectMap = new Map([[PROJECT_ID, project()]]);
  origin = 'https://github.com/acme/widgets.git';
  state = 'connected';
  saveFails = false;
});

afterEach(async () => {
  await server.close();
});

describe('saveToken and removeToken', () => {
  it('refuses a token of the wrong shape without calling GitHub', async () => {
    const tracker = service();
    for (const token of ['', 'has space', 'tab\there', 'line\nbreak', 'x'.repeat(256), 42]) {
      expect(await tracker.saveToken(token)).toEqual({
        ok: false,
        reason: TRACKER_TEXTS.badTokenText,
      });
    }
    expect(server.requests).toHaveLength(0);
    expect(entries.size).toBe(0);
  });

  it('refuses a token GitHub does not accept, and stores nothing', async () => {
    server.route('/user', { status: 401 });
    const tracker = service();
    expect(await tracker.saveToken(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.badToken });
    expect(entries.size).toBe(0);
    expect((await tracker.status()).connected).toBe(false);
  });

  it('stores an accepted token as the github secret and keeps the login', async () => {
    server.route('/user', { json: { login: 'octo-cat' } });
    const tracker = service();
    expect(await tracker.saveToken(TOKEN)).toEqual({ ok: true, value: { login: 'octo-cat' } });
    expect(entries.get(GITHUB_SECRET)).toBe(TOKEN);
    expect(tracker.tokenStored()).toBe(true);
    const status = await tracker.status();
    expect(status.connected).toBe(true);
    expect(status.login).toBe('octo-cat');
    expect(server.requests.filter((request) => request.path === '/user')).toHaveLength(1);
  });

  it('answers unexpected and writes nothing when secure storage refuses the save', async () => {
    server.route('/user', { json: { login: 'octo-cat' } });
    saveFails = true;
    const tracker = service();
    expect(await tracker.saveToken(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.unexpected });
    expect(entries.size).toBe(0);
    expect(lines.some((line) => line.includes('secure storage refused'))).toBe(true);
  });

  it('removes the token and forgets the login', async () => {
    server.route('/user', { json: { login: 'octo-cat' } });
    const tracker = service();
    await tracker.saveToken(TOKEN);
    expect(await tracker.removeToken()).toEqual({ ok: true, value: null });
    expect(entries.has(GITHUB_SECRET)).toBe(false);
    expect((await tracker.status()).connected).toBe(false);
    expect(await tracker.listIssues(PROJECT_ID)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.noToken,
    });
  });
});

describe('status and the repository', () => {
  it('uses the origin of a github.com remote when no repository is set', async () => {
    const status = await service().status(PROJECT_ID);
    expect(status).toEqual({
      connected: false,
      login: null,
      repo: 'acme/widgets',
      repoSource: 'origin',
      originRepo: 'acme/widgets',
    });
  });

  it('uses the override first, and keeps the origin for display', async () => {
    projectMap.set(PROJECT_ID, project({ tracker: { repo: 'other/repo' } }));
    const status = await service().status(PROJECT_ID);
    expect(status.repo).toBe('other/repo');
    expect(status.repoSource).toBe('set');
    expect(status.originRepo).toBe('acme/widgets');
  });

  it('gives no repository for a non-github origin, and noRepo when listing', async () => {
    origin = 'https://gitlab.com/acme/widgets.git';
    const tracker = service();
    expect((await tracker.status(PROJECT_ID)).repo).toBeNull();
    server.route('/user', { json: { login: 'octo-cat' } });
    await tracker.saveToken(TOKEN);
    expect(await tracker.listIssues(PROJECT_ID)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.noRepo,
    });
  });

  it('answers unreachable with no local fallback when the environment is down', async () => {
    state = 'unreachable';
    server.route('/user', { json: { login: 'octo-cat' } });
    const tracker = service();
    await tracker.saveToken(TOKEN);
    expect(await tracker.listIssues(PROJECT_ID)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unreachable,
    });
    expect(server.requests.some((request) => request.path.startsWith('/repos/'))).toBe(false);
  });

  it('uses the override even when the environment is down', async () => {
    state = 'unreachable';
    projectMap.set(PROJECT_ID, project({ tracker: { repo: 'acme/widgets' } }));
    server.route('/user', { json: { login: 'octo-cat' } });
    const tracker = service();
    await tracker.saveToken(TOKEN);
    server.route('/repos/acme/widgets/issues', { json: [] });
    expect(await tracker.listIssues(PROJECT_ID)).toEqual({ ok: true, value: [] });
  });

  it('sets a repository from owner/name, clears it with null or blank, and refuses other text', async () => {
    const tracker = service();
    expect(await tracker.setRepo(PROJECT_ID, 'nope')).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.badRepoText,
    });
    expect(projectMap.get(PROJECT_ID)?.tracker).toBeUndefined();

    const set = await tracker.setRepo(PROJECT_ID, ' Acme/Gadgets ');
    expect(set.ok).toBe(true);
    expect(projectMap.get(PROJECT_ID)?.tracker).toEqual({ repo: 'Acme/Gadgets' });

    await tracker.setRepo(PROJECT_ID, '   ');
    expect(projectMap.get(PROJECT_ID)?.tracker).toBeUndefined();
    await tracker.setRepo(PROJECT_ID, 'acme/gadgets');
    await tracker.setRepo(PROJECT_ID, null);
    expect(projectMap.get(PROJECT_ID)?.tracker).toBeUndefined();
  });
});

describe('listIssues', () => {
  it('lists the open issues assigned to the token login in the repository', async () => {
    server.route('/user', { json: { login: 'octo-cat' } });
    server.route('/repos/acme/widgets/issues', {
      json: [
        {
          number: 9,
          title: 'Newest',
          labels: [{ name: 'bug' }],
          updated_at: '2026-12-02T00:00:00Z',
        },
        {
          number: 8,
          title: 'A pull',
          labels: [],
          updated_at: '2026-12-01T00:00:00Z',
          pull_request: {},
        },
      ],
    });
    const tracker = service();
    await tracker.saveToken(TOKEN);
    const result = await tracker.listIssues(PROJECT_ID);
    expect(result).toEqual({
      ok: true,
      value: [{ number: 9, title: 'Newest', labels: ['bug'], updatedAt: '2026-12-02T00:00:00Z' }],
    });
    expect(server.requests.at(-1)?.query).toContain('assignee=octo-cat');
  });

  it('answers the text of a bad token from the login check', async () => {
    server.route('/user', { json: { login: 'octo-cat' } });
    const tracker = service();
    await tracker.saveToken(TOKEN);
    server.route('/user', { status: 401 });
    entries.set(GITHUB_SECRET, `${TOKEN}-changed`);
    const tracker2 = service();
    expect(await tracker2.listIssues(PROJECT_ID)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.badToken,
    });
  });
});

describe('ticketSource', () => {
  const issuePath = '/repos/acme/widgets/issues/7';

  beforeEach(() => {
    entries.set(GITHUB_SECRET, TOKEN);
  });

  it('reads #7 and 7 from the project repository, with the metadata', async () => {
    server.route(issuePath, {
      json: {
        title: 'Fix it',
        body: 'Details',
        state: 'open',
        labels: [{ name: 'bug' }],
        html_url: 'https://github.com/acme/widgets/issues/7',
      },
    });
    const source = service().ticketSource(PROJECT_ID);
    for (const id of ['#7', '7']) {
      expect(await source.read(id)).toEqual({
        ok: true,
        title: 'Fix it',
        body: 'Details',
        state: 'open',
        labels: ['bug'],
        url: 'https://github.com/acme/widgets/issues/7',
      });
    }
  });

  it('refuses another id shape, a pull request and a missing issue with fixed texts', async () => {
    const source = service().ticketSource(PROJECT_ID);
    expect(await source.read('ABC-1')).toEqual({ ok: false, reason: TRACKER_TEXTS.badId });
    server.route(issuePath, { status: 404 });
    expect(await source.read('7')).toEqual({ ok: false, reason: TRACKER_TEXTS.notFound });
    server.route(issuePath, {
      json: { title: 'PR', body: '', state: 'open', labels: [], html_url: 'u', pull_request: {} },
    });
    expect(await source.read('7')).toEqual({ ok: false, reason: TRACKER_TEXTS.isPullRequest });
  });

  it('cuts a body past 20,000 characters with its note', async () => {
    server.route(issuePath, {
      json: {
        title: 'Long',
        body: 'b'.repeat(MAX_BODY_CHARS + 500),
        state: 'open',
        labels: [],
        html_url: 'https://github.com/acme/widgets/issues/7',
      },
    });
    const result = await service().ticketSource(PROJECT_ID).read('7');
    if (!result.ok) throw new Error('expected a ticket');
    expect(result.body.startsWith('b'.repeat(MAX_BODY_CHARS) + '\n')).toBe(true);
    expect(result.body.endsWith('[issue body cut at 20,000 characters]')).toBe(true);
  });

  it('answers no token, and an unknown project, as fixed texts, never a throw', async () => {
    entries.clear();
    expect(await service().ticketSource(PROJECT_ID).read('7')).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.noToken,
    });
    expect(await service().ticketSource('unknown-id').read('7')).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
  });
});

describe('leaks', () => {
  it('never puts the token in a result or a log line, on any error path', async () => {
    const replies = [
      { status: 401, raw: `{"message":"bad ${TOKEN}"}` },
      { status: 500, raw: `Authorization: Bearer ${TOKEN}` },
      { status: 403, headers: { 'x-ratelimit-remaining': '0' }, raw: TOKEN },
      { raw: `{"login": "${TOKEN}"` },
      { json: { login: TOKEN } },
    ];
    const results: unknown[] = [];
    const tracker = service();
    for (const reply of replies) {
      server.route('/user', reply);
      results.push(await tracker.saveToken(TOKEN));
      server.route('/repos/acme/widgets/issues/7', reply);
      entries.set(GITHUB_SECRET, TOKEN);
      results.push(await tracker.ticketSource(PROJECT_ID).read('7'));
      results.push(await tracker.listIssues(PROJECT_ID));
      results.push(await tracker.status(PROJECT_ID));
    }
    const everything = JSON.stringify(results) + lines.join('\n');
    expect(everything).not.toContain(TOKEN);
  });
});
