// The GitHub Issues tracker's shared contract (p5-tracker-read, D54). Pure: no Node, Electron or DOM
// import, so the main process and the renderer may both use it. It holds the limits, the parsers of a
// repository, an origin remote and a ticket id, the fixed texts every tracker failure answers with, and
// the result types. The client is src/main/tracker/github.ts; the service that uses it is
// src/main/tracker/service.ts. Nothing here connects to anything, and no text here holds a token.

/** The most open issues one list returns (D54). */
export const MAX_ISSUES = 50;
/** The most characters of an issue body that the ticket source returns, before the frame. */
export const MAX_BODY_CHARS = 20000;
/** The longest token the app accepts, in characters. */
export const MAX_TOKEN_LENGTH = 255;
/** How long one request to the tracker may take, in milliseconds. */
export const REQUEST_TIMEOUT_MS = 15000;
/** The longest issue title a list item carries, in characters. */
export const MAX_TITLE_CHARS = 512;
/** The most labels an issue list item carries. */
export const MAX_LABELS = 20;
/** The longest label a list item carries, in characters. */
export const MAX_LABEL_CHARS = 50;

/** The owner part of a repository: GitHub's owner rule, letters, digits and hyphens, 1 to 39 characters. */
const OWNER_PATTERN = /^[A-Za-z0-9-]{1,39}$/;
/** The name part of a repository: letters, digits, dots, underscores and hyphens, 1 to 100 characters. */
const NAME_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;
/** A positive ticket number with no leading zero. */
const TICKET_ID_PATTERN = /^#?([1-9][0-9]*)$/;
/** The first id that is not a valid issue number (2^31). */
const ID_LIMIT = 2 ** 31;
/** The repository part of a github.com origin, after the host: `owner/name` with an optional `.git`. */
const ORIGIN_PATH_PATTERN = /^\/?([^/?#@\s]+)\/([^/?#@\s]+?)(?:\.git)?\/?$/;

/** An owner and a name of a GitHub repository. */
export interface RepoRef {
  owner: string;
  name: string;
}

/** Reads `owner/name` (trimmed) into its two parts, or returns null. */
export function parseRepo(text: string): RepoRef | null {
  if (typeof text !== 'string') return null;
  const parts = text.trim().split('/');
  if (parts.length !== 2) return null;
  const [owner, name] = parts as [string, string];
  if (!OWNER_PATTERN.test(owner)) return null;
  if (!NAME_PATTERN.test(name) || name === '.' || name === '..') return null;
  return { owner, name };
}

/**
 * The owner and name of a github.com origin remote, in https form (`https://github.com/o/n(.git)`), or
 * ssh form (`git@github.com:o/n(.git)` and `ssh://git@github.com/o/n(.git)`). Any other host, scheme or
 * shape gives null. A URL with user information other than the ssh user `git` gives null, so a token in
 * the URL is never read or returned.
 */
export function repoFromOrigin(url: string): RepoRef | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  let path: string | null = null;
  const https = /^https:\/\/github\.com(\/.*)$/i.exec(trimmed);
  const sshUrl = /^ssh:\/\/git@github\.com(\/.*)$/i.exec(trimmed);
  const scpLike = /^git@github\.com:(.*)$/i.exec(trimmed);
  if (https) path = https[1] ?? null;
  else if (sshUrl) path = sshUrl[1] ?? null;
  else if (scpLike) path = `/${scpLike[1] ?? ''}`;
  if (path === null) return null;
  const match = ORIGIN_PATH_PATTERN.exec(path);
  if (!match) return null;
  return parseRepo(`${match[1] ?? ''}/${match[2] ?? ''}`);
}

/** A ticket id as the planner writes it: `123` or `#123`. Returns the number, or null. */
export function parseTicketId(text: string): number | null {
  if (typeof text !== 'string') return null;
  const match = TICKET_ID_PATTERN.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isSafeInteger(value) && value < ID_LIMIT ? value : null;
}

/** An issue number as the D56 pattern reads it: 1 to 10 digits, no leading zero. */
const ISSUE_NUMBER_PATTERN = /^[1-9][0-9]{0,9}$/;
/** A ticket written as `<owner>/<name>#<ref>`, with no whitespace and one `#` before the reference. */
const QUALIFIED_TICKET_PATTERN = /^([^/#\s]+)\/([^#\s]+)#(\S+)$/;

/**
 * The issue number a SPECS.md `ticket` names in the given repository (p6-stepper-and-header, D56). It accepts `<n>`,
 * `#<n>` and `<owner>/<name>#<n>`, where the owner and the name equal `repo` (case-insensitive). The ticket is trimmed
 * first. Any other text, another repository, a null repo or a number that does not fit the rule gives null.
 */
export function issueNumberFor(ticket: string, repo: string | null): number | null {
  if (typeof ticket !== 'string' || typeof repo !== 'string') return null;
  const named = parseRepo(repo);
  if (named === null) return null;
  const value = ticket.trim();
  const qualified = QUALIFIED_TICKET_PATTERN.exec(value);
  if (qualified) {
    const [, owner = '', name = '', ref = ''] = qualified;
    const same =
      owner.toLowerCase() === named.owner.toLowerCase() &&
      name.toLowerCase() === named.name.toLowerCase();
    if (!same || !ISSUE_NUMBER_PATTERN.test(ref)) return null;
    return Number(ref);
  }
  const bare = value.startsWith('#') ? value.slice(1) : value;
  return ISSUE_NUMBER_PATTERN.test(bare) ? Number(bare) : null;
}

/** The fixed texts of every tracker failure. None holds a token, a header, a URL or a body. */
export const TRACKER_TEXTS = {
  noToken: "GitHub is not connected. Add a token from the project's menu.",
  badToken: "GitHub did not accept the token. Replace it from the project's menu.",
  noRepo: "This project has no GitHub repository. Set one from the project's menu.",
  noAccess: "The repository was not found, or the token can't read it.",
  notFound: "There is no issue with this number in the project's repository.",
  isPullRequest: 'This number is a pull request, not an issue.',
  rateLimited: "GitHub's rate limit was reached. Try again in a few minutes.",
  offline: 'GitHub could not be reached. Check the connection and try again.',
  unexpected: 'GitHub sent an answer the app could not read.',
  badId: 'A ticket id is an issue number, such as 123 or #123.',
  badRepoText: 'A repository is written as owner/name.',
  badTokenText: 'The token must be 1 to 255 characters with no spaces or line breaks.',
  unreachable: "The project's environment can't be reached.",
  removeNotice: 'Removing the token disconnects GitHub for every project.',
  noTicket: 'This feature has no GitHub issue to open.',
} as const;

/** One of the fixed tracker texts. A failed TrackerResult always carries one of these. */
export type TrackerText = (typeof TRACKER_TEXTS)[keyof typeof TRACKER_TEXTS];

/** Whether the connection has a token, who it belongs to, and which repository the project reads. */
export interface TrackerStatus {
  connected: boolean;
  login: string | null;
  repo: string | null;
  repoSource: 'set' | 'origin' | null;
  originRepo: string | null;
}

/** One open issue in a list: no body, no pull requests. */
export interface IssueListItem {
  number: number;
  title: string;
  labels: string[];
  updatedAt: string;
}

/** The result of a tracker call: a value, or one fixed text. */
export type TrackerResult<T> = { ok: true; value: T } | { ok: false; reason: TrackerText };
