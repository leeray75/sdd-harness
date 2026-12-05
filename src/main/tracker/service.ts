// The GitHub Issues tracker service (p5-tracker-read, D54). It owns the app's one GitHub token, the login it
// belongs to, each project's repository and the calls the app makes: save and remove the token, read the
// status, set a project's repository, list the assigned issues, and read one issue for read_ticket. Main
// only. The token is read from the secret store `github` each time it is needed and kept nowhere else. Every
// result is a value or one fixed text from TRACKER_TEXTS; the logger gets the call and the outcome key only,
// never the token, the login, a repository, an issue or a URL.

import type { Logger } from '../log';
import type { Environment } from '../env/types';
import type { Project, ProjectResult } from '../projects/store';
import type { SecretStore } from '../secrets/store';
import {
  MAX_BODY_CHARS,
  MAX_TOKEN_LENGTH,
  TRACKER_TEXTS,
  parseRepo,
  parseTicketId,
  repoFromOrigin,
  type IssueListItem,
  type RepoRef,
  type TrackerResult,
  type TrackerStatus,
  type TrackerText,
} from '../../shared/tracker';
import { scanSpecFolders } from '../workflow/spec-folders';
import { ticketHasSpec } from '../../shared/start-flow';
import type { GithubClient } from './github';

/** The secret name the token is stored under (D54). */
export const GITHUB_SECRET = 'github';

/** Added to the body when it is cut (D54). */
export const BODY_CUT_NOTE = '[issue body cut at 20,000 characters]';

/** A ticket the planner reads: the issue's text and metadata, or the fixed text it failed with. */
export type TrackerTicket =
  | { ok: true; title: string; body: string; state: string; labels: string[]; url: string }
  | { ok: false; reason: TrackerText };

/** The parts of the project store the service uses. The app passes a lookup that includes the dev project. */
export interface TrackerProjects {
  get(id: string): Project | null;
  setTrackerRepo(id: string, repo: string | null): Promise<ProjectResult>;
}

export interface TrackerServiceDeps {
  secrets: Pick<SecretStore, 'read' | 'save' | 'delete' | 'listNames'>;
  client: GithubClient;
  projects: TrackerProjects;
  /** The project's environment, or null when the project is unknown or unreachable (D41, D43). */
  envFor: (projectId: string) => Environment | null;
  logger: Logger;
}

export interface TrackerService {
  /** Connection, login and repository of a project. Checks the login with GitHub when it is not known yet. */
  status(projectId?: string): Promise<TrackerStatus>;
  /** Whether a token is stored. Reads only the entry names: no network, no decryption. */
  tokenStored(): boolean;
  /** Checks the token with GitHub and stores it only when GitHub accepts it. */
  saveToken(token: unknown): Promise<TrackerResult<{ login: string }>>;
  /** Deletes the stored token and forgets the login. */
  removeToken(): Promise<TrackerResult<null>>;
  /** Sets the project's repository, or clears it with null or blank text. */
  setRepo(projectId: string, repo: string | null): Promise<TrackerResult<TrackerStatus>>;
  /** The open issues assigned to the token's login in the project's repository. */
  listIssues(projectId: string): Promise<TrackerResult<IssueListItem[]>>;
  /** The project's repository as `owner/name` (the override, else the origin), or null when there is none (D56). */
  repoOf(projectId: string): Promise<string | null>;
  /** The ticket source of one project, for read_ticket (D54). */
  ticketSource(projectId: string): { read(id: string): Promise<TrackerTicket> };
}

/** The project's origin repository: a repository, no repository on the origin, or the fixed text it failed with. */
type Origin = { ok: true; ref: RepoRef | null } | { ok: false; reason: TrackerText };

/** The project's repository override and its origin. */
interface RepoState {
  set: RepoRef | null;
  origin: Origin;
}

/** The repository a call uses, or the fixed text it failed with. */
type Picked = { ok: true; ref: RepoRef } | { ok: false; reason: TrackerText };

/** The outcome key of a fixed text, for a log line. Never the text itself. */
function keyOf(reason: TrackerText): string {
  const entry = Object.entries(TRACKER_TEXTS).find(([, text]) => text === reason);
  return entry === undefined ? 'unknown' : entry[0];
}

function repoText(ref: RepoRef): string {
  return `${ref.owner}/${ref.name}`;
}

/** The shape a token must have: 1 to 255 characters, no whitespace of any kind. */
function tokenShapeOk(token: unknown): token is string {
  return (
    typeof token === 'string' &&
    token.length >= 1 &&
    token.length <= MAX_TOKEN_LENGTH &&
    !/\s/.test(token)
  );
}

export function createTrackerService(deps: TrackerServiceDeps): TrackerService {
  const { secrets, client, projects, envFor, logger } = deps;
  /** The login of the stored token, when it is known. Cleared on save and remove. */
  let login: string | null = null;
  /** Counts each save and remove, so a login checked before one of them is not kept after it. */
  let generation = 0;

  /** Logs one call's outcome by its key only. */
  function logOutcome(call: string, reason: TrackerText | null): void {
    if (reason === null) logger.info(`tracker: ${call} ok`);
    else logger.error(`tracker: ${call} failed (${keyOf(reason)})`);
  }

  /** The stored token, or null when none is stored or it cannot be read. Never logged. */
  function readToken(): string | null {
    try {
      return secrets.read(GITHUB_SECRET);
    } catch {
      logger.error('tracker: the stored token could not be read');
      return null;
    }
  }

  /** The token's login: the known one, or the one GitHub gives for the token. */
  async function loginFor(token: string): Promise<TrackerResult<string>> {
    if (login !== null) return { ok: true, value: login };
    const started = generation;
    const checked = await client.user(token);
    if (checked.ok && started === generation) login = checked.value;
    return checked;
  }

  /** The origin repository of a project, read through its environment. Never a local fallback (D43). */
  async function originOf(project: Project): Promise<Origin> {
    let env: Environment | null;
    try {
      env = envFor(project.id);
      if (env === null || env.connection.state() === 'unreachable') {
        return { ok: false, reason: TRACKER_TEXTS.unreachable };
      }
      const origin = await env.git.originUrl(project.root);
      if (!origin.ok || origin.value === null) return { ok: true, ref: null };
      return { ok: true, ref: repoFromOrigin(origin.value) };
    } catch {
      return { ok: false, reason: TRACKER_TEXTS.unreachable };
    }
  }

  /** The override and the origin of a project. The override is used first and needs no environment. */
  async function repoStateOf(project: Project): Promise<RepoState> {
    const set = project.tracker === undefined ? null : parseRepo(project.tracker.repo);
    return { set, origin: await originOf(project) };
  }

  /** The repository a call reads: the override when set, else the origin (D54). */
  function pick(state: RepoState): Picked {
    if (state.set !== null) return { ok: true, ref: state.set };
    if (!state.origin.ok) return { ok: false, reason: state.origin.reason };
    if (state.origin.ref === null) return { ok: false, reason: TRACKER_TEXTS.noRepo };
    return { ok: true, ref: state.origin.ref };
  }

  function projectOf(id: string): Project | null {
    try {
      return projects.get(id);
    } catch {
      return null;
    }
  }

  async function status(projectId?: string): Promise<TrackerStatus> {
    const token = readToken();
    let connectedLogin: string | null = null;
    if (token !== null) {
      const checked = await loginFor(token);
      if (checked.ok) connectedLogin = checked.value;
      else logOutcome('status', checked.reason);
    }
    const result: TrackerStatus = {
      connected: token !== null && connectedLogin !== null,
      login: token !== null ? connectedLogin : null,
      repo: null,
      repoSource: null,
      originRepo: null,
    };
    if (projectId === undefined) return result;
    const project = projectOf(projectId);
    if (project === null) return result;
    const state = await repoStateOf(project);
    if (state.origin.ok && state.origin.ref !== null)
      result.originRepo = repoText(state.origin.ref);
    if (state.set !== null) {
      result.repo = repoText(state.set);
      result.repoSource = 'set';
    } else if (state.origin.ok && state.origin.ref !== null) {
      result.repo = repoText(state.origin.ref);
      result.repoSource = 'origin';
    }
    return result;
  }

  return {
    status,

    tokenStored(): boolean {
      try {
        return secrets.listNames().includes(GITHUB_SECRET);
      } catch {
        return false;
      }
    },

    async saveToken(token) {
      if (!tokenShapeOk(token)) {
        logOutcome('save token', TRACKER_TEXTS.badTokenText);
        return { ok: false, reason: TRACKER_TEXTS.badTokenText };
      }
      const checked = await client.user(token);
      if (!checked.ok) {
        logOutcome('save token', checked.reason);
        return { ok: false, reason: checked.reason };
      }
      try {
        secrets.save(GITHUB_SECRET, token);
      } catch {
        logger.error('tracker: the token was not saved, because secure storage refused it');
        return { ok: false, reason: TRACKER_TEXTS.unexpected };
      }
      generation += 1;
      login = checked.value;
      logOutcome('save token', null);
      return { ok: true, value: { login: checked.value } };
    },

    async removeToken() {
      try {
        secrets.delete(GITHUB_SECRET);
      } catch {
        logger.error('tracker: the token could not be removed');
        return { ok: false, reason: TRACKER_TEXTS.unexpected };
      }
      generation += 1;
      login = null;
      logOutcome('remove token', null);
      return { ok: true, value: null };
    },

    async setRepo(projectId, repo) {
      if (projectOf(projectId) === null) return { ok: false, reason: TRACKER_TEXTS.unexpected };
      let text: string | null = null;
      if (repo !== null && repo.trim() !== '') {
        const parsed = parseRepo(repo);
        if (parsed === null) {
          logOutcome('set repo', TRACKER_TEXTS.badRepoText);
          return { ok: false, reason: TRACKER_TEXTS.badRepoText };
        }
        text = repoText(parsed);
      }
      const saved = await projects.setTrackerRepo(projectId, text);
      if (!saved.ok) {
        logOutcome('set repo', TRACKER_TEXTS.unexpected);
        return { ok: false, reason: TRACKER_TEXTS.unexpected };
      }
      logOutcome('set repo', null);
      return { ok: true, value: await status(projectId) };
    },

    async listIssues(projectId) {
      const token = readToken();
      if (token === null) return fail('list issues', TRACKER_TEXTS.noToken);
      const project = projectOf(projectId);
      if (project === null) return fail('list issues', TRACKER_TEXTS.unexpected);
      const picked = pick(await repoStateOf(project));
      if (!picked.ok) return fail('list issues', picked.reason);
      const who = await loginFor(token);
      if (!who.ok) return fail('list issues', who.reason);
      const listed = await client.listAssigned(token, picked.ref, who.value);
      if (!listed.ok) return fail('list issues', listed.reason);
      const value = await withoutSpecced(project, picked.ref, listed.value);
      logOutcome('list issues', null);
      return { ok: true, value };
    },

    async repoOf(projectId) {
      const project = projectOf(projectId);
      if (project === null) return null;
      const picked = pick(await repoStateOf(project));
      return picked.ok ? repoText(picked.ref) : null;
    },

    ticketSource(projectId) {
      return {
        async read(id: string): Promise<TrackerTicket> {
          try {
            const number = parseTicketId(id);
            if (number === null) return ticketFail('read ticket', TRACKER_TEXTS.badId);
            const project = projectOf(projectId);
            if (project === null) return ticketFail('read ticket', TRACKER_TEXTS.unexpected);
            const token = readToken();
            if (token === null) return ticketFail('read ticket', TRACKER_TEXTS.noToken);
            const picked = pick(await repoStateOf(project));
            if (!picked.ok) return ticketFail('read ticket', picked.reason);
            const read = await client.issue(token, picked.ref, number);
            if (!read.ok) return ticketFail('read ticket', read.reason);
            if (read.value.isPullRequest) {
              return ticketFail('read ticket', TRACKER_TEXTS.isPullRequest);
            }
            const body =
              read.value.body.length > MAX_BODY_CHARS
                ? `${read.value.body.slice(0, MAX_BODY_CHARS)}\n${BODY_CUT_NOTE}`
                : read.value.body;
            logOutcome('read ticket', null);
            return {
              ok: true,
              title: read.value.title,
              body,
              state: read.value.state,
              labels: read.value.labels,
              url: read.value.url,
            };
          } catch {
            return ticketFail('read ticket', TRACKER_TEXTS.unexpected);
          }
        },
      };
    },
  };

  function fail<T>(call: string, reason: TrackerText): TrackerResult<T> {
    logOutcome(call, reason);
    return { ok: false, reason };
  }

  /**
   * The issues the New feature picker lists (D55): every issue except one that a SPECS.md of the project names by its
   * `ticket:`. The project is read through its environment, and the scan reads the folders only. When the scan fails,
   * the list is returned as it is, and the failure is logged without a path.
   */
  async function withoutSpecced(
    project: Project,
    repo: RepoRef,
    issues: IssueListItem[],
  ): Promise<IssueListItem[]> {
    try {
      const env = envFor(project.id);
      if (env === null || env.connection.state() === 'unreachable') {
        throw new Error('the environment is not reachable');
      }
      const folders = await scanSpecFolders(env, project.root);
      const tickets = folders
        .map((folder) => folder.parsed.specs.ticket)
        .filter((ticket) => ticket !== '');
      return issues.filter(
        (issue) => !tickets.some((ticket) => ticketHasSpec(ticket, issue.number, repo)),
      );
    } catch {
      logger.error('tracker: the spec folders could not be read, so the list is not filtered');
      return issues;
    }
  }

  function ticketFail(call: string, reason: TrackerText): TrackerTicket {
    logOutcome(call, reason);
    return { ok: false, reason };
  }
}
