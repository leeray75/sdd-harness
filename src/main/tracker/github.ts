// The GitHub Issues client (p5-tracker-read, D54). Three calls against the GitHub REST API: the token's
// login (GET /user), the open issues assigned to a login in one repository, and one issue. It runs in main
// only, through an injected fetch, so tests use a local fake server. Every answer becomes a value or one
// fixed text from TRACKER_TEXTS: the response body, the status text and any error message are never put in
// a result or a thrown error, so the token and the ticket text cannot leak through this module. It logs
// nothing. The shared contract is src/shared/tracker.ts.

import {
  MAX_ISSUES,
  MAX_LABELS,
  MAX_LABEL_CHARS,
  MAX_TITLE_CHARS,
  TRACKER_TEXTS,
  type IssueListItem,
  type RepoRef,
  type TrackerResult,
  type TrackerText,
} from '../../shared/tracker';

/** The default address of the GitHub REST API (github.com only, D54). */
export const GITHUB_API_URL = 'https://api.github.com';

/** The part of fetch the client uses. The app passes the global fetch; tests pass a fake. */
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface GithubClientOptions {
  /** The API address with no trailing slash, for example https://api.github.com. */
  baseUrl: string;
  fetch: FetchLike;
  /** How long one request may take, in milliseconds. */
  timeoutMs: number;
}

/** One issue read by number. `isPullRequest` is set when the number belongs to a pull request. */
export interface GithubIssue {
  title: string;
  body: string;
  state: string;
  labels: string[];
  url: string;
  isPullRequest: boolean;
}

export interface GithubClient {
  /** The login of the token's owner. */
  user(token: string): Promise<TrackerResult<string>>;
  /** The open issues assigned to a login in a repository, newest updated first, without pull requests. */
  listAssigned(
    token: string,
    repo: RepoRef,
    login: string,
  ): Promise<TrackerResult<IssueListItem[]>>;
  /** One issue of a repository, by number. */
  issue(token: string, repo: RepoRef, number: number): Promise<TrackerResult<GithubIssue>>;
}

/** Which call an answer is for; some statuses mean different things for each. */
type Call = 'user' | 'list' | 'issue';

/** A GitHub login: letters, digits and hyphens, up to 39 characters. */
const LOGIN_PATTERN = /^[A-Za-z0-9-]{1,39}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A text cut to a limit. */
function cut(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) : text;
}

/** The label names of an answer, or null when any label is not an object with a name. */
function labelNames(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const names: string[] = [];
  for (const label of value) {
    if (!isRecord(label) || typeof label['name'] !== 'string') return null;
    names.push(label['name']);
  }
  return names;
}

/** The fixed text for a failed answer, from its status and rate-limit headers. */
function failureText(response: Response, call: Call): TrackerText {
  const status = response.status;
  if (status === 401) return TRACKER_TEXTS.badToken;
  const limited =
    response.headers.get('x-ratelimit-remaining') === '0' ||
    response.headers.get('retry-after') !== null;
  if (status === 429 || (status === 403 && limited)) return TRACKER_TEXTS.rateLimited;
  if (status === 403) return TRACKER_TEXTS.noAccess;
  if (status === 404) {
    if (call === 'issue') return TRACKER_TEXTS.notFound;
    if (call === 'list') return TRACKER_TEXTS.noAccess;
  }
  return TRACKER_TEXTS.unexpected;
}

/** Parses a JSON answer. A body that cannot be read is offline; one that is not JSON is unexpected. */
async function readJson(response: Response): Promise<TrackerResult<unknown>> {
  let text: string;
  try {
    text = await response.text();
  } catch {
    return { ok: false, reason: TRACKER_TEXTS.offline };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: TRACKER_TEXTS.unexpected };
  }
}

/** The shape of one answer: the value it holds, or the fixed text it failed with. */
type Parsed<T> = TrackerResult<T>;

export function createGithubClient(options: GithubClientOptions): GithubClient {
  const base = options.baseUrl.replace(/\/+$/, '');

  /** One GET request. A transport failure, a timeout or an abort is offline; the error is not kept. */
  async function get(token: string, path: string, call: Call): Promise<Parsed<unknown>> {
    let response: Response;
    try {
      response = await options.fetch(`${base}${path}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'sdd-harness',
        },
        signal: AbortSignal.timeout(options.timeoutMs),
        redirect: 'error',
      });
    } catch {
      return { ok: false, reason: TRACKER_TEXTS.offline };
    }
    if (response.status !== 200) {
      return { ok: false, reason: failureText(response, call) };
    }
    return readJson(response);
  }

  async function user(token: string): Promise<TrackerResult<string>> {
    const answer = await get(token, '/user', 'user');
    if (!answer.ok) return answer;
    const login = isRecord(answer.value) ? answer.value['login'] : undefined;
    if (typeof login !== 'string' || !LOGIN_PATTERN.test(login)) {
      return { ok: false, reason: TRACKER_TEXTS.unexpected };
    }
    return { ok: true, value: login };
  }

  async function listAssigned(
    token: string,
    repo: RepoRef,
    login: string,
  ): Promise<TrackerResult<IssueListItem[]>> {
    const path =
      `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/issues` +
      `?state=open&assignee=${encodeURIComponent(login)}&sort=updated&direction=desc&per_page=${MAX_ISSUES}`;
    const answer = await get(token, path, 'list');
    if (!answer.ok) return answer;
    if (!Array.isArray(answer.value)) return { ok: false, reason: TRACKER_TEXTS.unexpected };
    const items: IssueListItem[] = [];
    for (const item of answer.value) {
      if (!isRecord(item)) return { ok: false, reason: TRACKER_TEXTS.unexpected };
      if ('pull_request' in item) continue;
      const names = labelNames(item['labels']);
      const number = item['number'];
      const title = item['title'];
      const updatedAt = item['updated_at'];
      if (
        typeof number !== 'number' ||
        !Number.isSafeInteger(number) ||
        number < 1 ||
        typeof title !== 'string' ||
        typeof updatedAt !== 'string' ||
        names === null
      ) {
        return { ok: false, reason: TRACKER_TEXTS.unexpected };
      }
      items.push({
        number,
        title: cut(title, MAX_TITLE_CHARS),
        labels: names.slice(0, MAX_LABELS).map((name) => cut(name, MAX_LABEL_CHARS)),
        updatedAt,
      });
      if (items.length === MAX_ISSUES) break;
    }
    return { ok: true, value: items };
  }

  async function issue(
    token: string,
    repo: RepoRef,
    number: number,
  ): Promise<TrackerResult<GithubIssue>> {
    const path = `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/issues/${number}`;
    const answer = await get(token, path, 'issue');
    if (!answer.ok) return answer;
    const item = answer.value;
    if (!isRecord(item)) return { ok: false, reason: TRACKER_TEXTS.unexpected };
    const names = labelNames(item['labels']);
    const title = item['title'];
    const body = item['body'];
    const state = item['state'];
    const url = item['html_url'];
    if (
      names === null ||
      typeof title !== 'string' ||
      (body !== null && typeof body !== 'string') ||
      typeof state !== 'string' ||
      typeof url !== 'string'
    ) {
      return { ok: false, reason: TRACKER_TEXTS.unexpected };
    }
    return {
      ok: true,
      value: {
        title,
        body: body ?? '',
        state,
        labels: names,
        url,
        isPullRequest: 'pull_request' in item,
      },
    };
  }

  return { user, listAssigned, issue };
}

/**
 * The address of the GitHub API for this run. HARNESS_GITHUB_API_URL, a test address, is read only in an
 * unpackaged run and only when it is an absolute http or https URL; anything else gives the default (D54).
 */
export function resolveGithubBaseUrl(
  env: Readonly<Record<string, string | undefined>>,
  isPackaged: boolean,
): string {
  if (isPackaged) return GITHUB_API_URL;
  const value = env['HARNESS_GITHUB_API_URL'];
  if (value === undefined || value.trim() === '') return GITHUB_API_URL;
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return value.trim().replace(/\/+$/, '');
    }
  } catch {
    // Not an absolute URL: the default is used below.
  }
  return GITHUB_API_URL;
}
