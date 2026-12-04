// The GitHub Issues client (p5-tracker-read, D54): src/main/tracker/github.ts. It runs against the local fake
// GitHub server, never the real API. A spy wraps fetch so the headers can be checked without reading the token
// back. The leak test sends a known token through every error path and checks no result holds it.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createGithubClient,
  GITHUB_API_URL,
  resolveGithubBaseUrl,
  type FetchLike,
  type GithubClient,
} from '../../src/main/tracker/github';
import { MAX_ISSUES, TRACKER_TEXTS } from '../../src/shared/tracker';
import { startFakeGithubServer, type FakeGithubServer } from '../support/fake-github-server';

const TOKEN = 'ghp_LeakCheckToken0123456789abcdef';
const REPO = { owner: 'acme', name: 'widgets' };

let server: FakeGithubServer;
let seenInits: RequestInit[];
let client: GithubClient;

const spyFetch: FetchLike = (url, init) => {
  seenInits.push(init);
  return fetch(url, init);
};

beforeEach(async () => {
  server = await startFakeGithubServer();
  seenInits = [];
  client = createGithubClient({ baseUrl: server.url, fetch: spyFetch, timeoutMs: 2000 });
});

afterEach(async () => {
  await server.close();
});

describe('user', () => {
  it('returns the login of the token owner', async () => {
    server.route('/user', { json: { login: 'octo-cat' } });
    expect(await client.user(TOKEN)).toEqual({ ok: true, value: 'octo-cat' });
  });

  it('maps a 401 to badToken', async () => {
    server.route('/user', { status: 401, json: { message: 'Bad credentials' } });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.badToken });
  });

  it('maps rate-limit answers to rateLimited, and other 403s to noAccess', async () => {
    server.route('/user', { status: 403, headers: { 'x-ratelimit-remaining': '0' } });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.rateLimited });
    server.route('/user', { status: 403, headers: { 'retry-after': '60' } });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.rateLimited });
    server.route('/user', { status: 429 });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.rateLimited });
    server.route('/user', { status: 403, json: {} });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.noAccess });
  });

  it('maps a server error, a missing login and a bad JSON answer to unexpected', async () => {
    server.route('/user', { status: 500 });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.unexpected });
    server.route('/user', { json: { login: 'not a login!' } });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.unexpected });
    server.route('/user', { json: { name: 'no login here' } });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.unexpected });
    server.route('/user', { raw: '{not json' });
    expect(await client.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.unexpected });
  });

  it('maps a hang past the timeout, and an unreachable address, to offline', async () => {
    const slow = createGithubClient({ baseUrl: server.url, fetch: spyFetch, timeoutMs: 200 });
    server.route('/user', { hang: true });
    expect(await slow.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.offline });
    const closed = await startFakeGithubServer();
    const address = closed.url;
    await closed.close();
    const gone = createGithubClient({ baseUrl: address, fetch: spyFetch, timeoutMs: 2000 });
    expect(await gone.user(TOKEN)).toEqual({ ok: false, reason: TRACKER_TEXTS.offline });
  });

  it('sends exactly the four headers, and the token only in Authorization', async () => {
    server.route('/user', { json: { login: 'octo-cat' } });
    await client.user(TOKEN);
    expect(seenInits).toHaveLength(1);
    const init = seenInits[0];
    expect(init?.method).toBe('GET');
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'sdd-harness',
    });
    expect(server.requests[0]?.hasAuthorization).toBe(true);
  });
});

describe('listAssigned', () => {
  const item = (number: number, extra: Record<string, unknown> = {}) => ({
    number,
    title: `Issue ${number}`,
    labels: [{ name: 'bug' }, { name: 'p1' }],
    updated_at: '2026-12-01T10:00:00Z',
    ...extra,
  });

  it('asks for the open issues of the login, newest first, with the page size of the cap', async () => {
    server.route('/repos/acme/widgets/issues', { json: [item(3)] });
    const result = await client.listAssigned(TOKEN, REPO, 'octo-cat');
    expect(result).toEqual({
      ok: true,
      value: [
        { number: 3, title: 'Issue 3', labels: ['bug', 'p1'], updatedAt: '2026-12-01T10:00:00Z' },
      ],
    });
    expect(server.requests[0]?.query).toBe(
      `state=open&assignee=octo-cat&sort=updated&direction=desc&per_page=${MAX_ISSUES}`,
    );
  });

  it('drops pull requests and caps the list at 50 issues', async () => {
    const items = [];
    for (let n = 1; n <= 60; n += 1) {
      items.push(n % 10 === 0 ? item(n, { pull_request: { url: 'x' } }) : item(n));
    }
    server.route('/repos/acme/widgets/issues', { json: items });
    const result = await client.listAssigned(TOKEN, REPO, 'octo-cat');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(MAX_ISSUES);
    expect(result.value.some((issue) => issue.number % 10 === 0)).toBe(false);
  });

  it('cuts a long title and keeps at most 20 labels of 50 characters', async () => {
    const labels = Array.from({ length: 25 }, (_, index) => ({
      name: `l${index}-${'x'.repeat(60)}`,
    }));
    server.route('/repos/acme/widgets/issues', {
      json: [item(4, { title: 'T'.repeat(700), labels })],
    });
    const result = await client.listAssigned(TOKEN, REPO, 'octo-cat');
    if (!result.ok) throw new Error('expected a list');
    expect(result.value[0]?.title).toHaveLength(512);
    expect(result.value[0]?.labels).toHaveLength(20);
    expect(result.value[0]?.labels.every((label) => label.length <= 50)).toBe(true);
  });

  it('encodes the repository path parts', async () => {
    server.route('/repos/acme/widgets/issues', { json: [] });
    await client.listAssigned(TOKEN, { owner: 'acme', name: 'widgets' }, 'octo-cat');
    expect(server.requests[0]?.path).toBe('/repos/acme/widgets/issues');
  });

  it('maps 404 on the list to noAccess, and a malformed item to unexpected', async () => {
    server.route('/repos/acme/widgets/issues', { status: 404 });
    expect(await client.listAssigned(TOKEN, REPO, 'octo-cat')).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.noAccess,
    });
    server.route('/repos/acme/widgets/issues', {
      json: [{ number: 'one', title: 'x', labels: [], updated_at: 'y' }],
    });
    expect(await client.listAssigned(TOKEN, REPO, 'octo-cat')).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
    server.route('/repos/acme/widgets/issues', { json: { not: 'a list' } });
    expect(await client.listAssigned(TOKEN, REPO, 'octo-cat')).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
  });
});

describe('issue', () => {
  const path = '/repos/acme/widgets/issues/7';

  it('reads the title, body, state, labels and url', async () => {
    server.route(path, {
      json: {
        title: 'Fix the thing',
        body: 'Steps to reproduce',
        state: 'open',
        labels: [{ name: 'bug' }],
        html_url: 'https://github.com/acme/widgets/issues/7',
      },
    });
    expect(await client.issue(TOKEN, REPO, 7)).toEqual({
      ok: true,
      value: {
        title: 'Fix the thing',
        body: 'Steps to reproduce',
        state: 'open',
        labels: ['bug'],
        url: 'https://github.com/acme/widgets/issues/7',
        isPullRequest: false,
      },
    });
  });

  it('turns a null body into an empty string and flags a pull request', async () => {
    server.route(path, {
      json: {
        title: 'A pull',
        body: null,
        state: 'open',
        labels: [],
        html_url: 'https://github.com/acme/widgets/pull/7',
        pull_request: { url: 'x' },
      },
    });
    const result = await client.issue(TOKEN, REPO, 7);
    expect(result).toEqual({
      ok: true,
      value: {
        title: 'A pull',
        body: '',
        state: 'open',
        labels: [],
        url: 'https://github.com/acme/widgets/pull/7',
        isPullRequest: true,
      },
    });
  });

  it('maps 404 to notFound, 403 to noAccess and a malformed answer to unexpected', async () => {
    server.route(path, { status: 404 });
    expect(await client.issue(TOKEN, REPO, 7)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.notFound,
    });
    server.route(path, { status: 403, json: {} });
    expect(await client.issue(TOKEN, REPO, 7)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.noAccess,
    });
    server.route(path, { json: { title: 1, body: 'x', state: 'open', labels: [], html_url: 'u' } });
    expect(await client.issue(TOKEN, REPO, 7)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
  });
});

describe('leaks', () => {
  it('never puts the token in a result, even when the answer echoes it', async () => {
    const replies = [
      { status: 401, raw: `{"message":"bad ${TOKEN}"}` },
      { status: 500, raw: `Authorization: Bearer ${TOKEN}` },
      { raw: `{"login": "${TOKEN}"` },
      { json: { login: TOKEN } },
      { status: 403, headers: { 'x-ratelimit-remaining': '0' }, raw: TOKEN },
    ];
    for (const reply of replies) {
      server.route('/user', reply);
      const result = await client.user(TOKEN);
      expect(JSON.stringify(result)).not.toContain(TOKEN);
    }
    server.route(`/repos/acme/widgets/issues/7`, { status: 404, raw: TOKEN });
    expect(JSON.stringify(await client.issue(TOKEN, REPO, 7))).not.toContain(TOKEN);
  });
});

describe('resolveGithubBaseUrl', () => {
  it('uses the test address only in an unpackaged run, and an absolute http or https URL', () => {
    expect(resolveGithubBaseUrl({ HARNESS_GITHUB_API_URL: 'http://127.0.0.1:9000/' }, false)).toBe(
      'http://127.0.0.1:9000',
    );
    expect(resolveGithubBaseUrl({ HARNESS_GITHUB_API_URL: 'https://ghe.example/api' }, false)).toBe(
      'https://ghe.example/api',
    );
  });

  it('ignores the variable when packaged, and gives the default for any other value', () => {
    expect(resolveGithubBaseUrl({ HARNESS_GITHUB_API_URL: 'http://127.0.0.1:9000' }, true)).toBe(
      GITHUB_API_URL,
    );
    for (const value of [undefined, '', '   ', 'not a url', 'file:///etc', 'ftp://x.example']) {
      expect(resolveGithubBaseUrl({ HARNESS_GITHUB_API_URL: value }, false)).toBe(GITHUB_API_URL);
    }
    expect(GITHUB_API_URL).toBe('https://api.github.com');
  });
});
