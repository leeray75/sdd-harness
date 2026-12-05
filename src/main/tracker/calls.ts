// The GitHub Issues tracker's IPC handlers (p5-tracker-read, D54). Each one checks the sender first: only the app's
// own window may call it, and any other sender gets a fixed refusal with no effect. Then it checks the request's
// shape. The token arrives once, in saveToken, and goes straight to the service; no handler returns it, and no push
// carries it. A repository change tells the Projects screen through projectsChanged (D46). Main only.

import type { HumanActionSender } from '../human/channel';
import type { Logger } from '../log';
import { isFeatureSlug } from '../../shared/spec-docs';
import {
  TRACKER_TEXTS,
  issueNumberFor,
  type IssueListItem,
  type TrackerResult,
  type TrackerStatus,
  type TrackerText,
} from '../../shared/tracker';
import type { TrackerService } from './service';

export interface TrackerCallsDeps {
  service: TrackerService;
  /** True only for the app's own window (the same check the human-only channel uses). */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** Called after a project's repository changed, so the Projects screen reloads. */
  projectsChanged: () => void;
  /**
   * The SPECS.md ticket of a feature of a project, read from the overview (D56). Null when the project or the feature
   * is unknown. Never rejects in practice; a rejection is refused like any other failure.
   */
  ticketOf: (projectId: string, feature: string) => Promise<string | null>;
  /** Opens a URL in the user's browser. The app passes shell.openExternal (D56). */
  openExternal: (url: string) => Promise<void>;
  logger: Pick<Logger, 'info' | 'error'>;
}

export interface TrackerCalls {
  status(sender: HumanActionSender, raw: unknown): Promise<TrackerStatus>;
  saveToken(sender: HumanActionSender, raw: unknown): Promise<TrackerResult<{ login: string }>>;
  removeToken(sender: HumanActionSender): Promise<TrackerResult<null>>;
  setRepo(sender: HumanActionSender, raw: unknown): Promise<TrackerResult<TrackerStatus>>;
  listIssues(sender: HumanActionSender, raw: unknown): Promise<TrackerResult<IssueListItem[]>>;
  openTicket(sender: HumanActionSender, raw: unknown): Promise<TrackerResult<null>>;
}

/** The URL a GitHub issue opens at, checked once more before it is opened (D56, step 7). */
const ISSUE_URL_PATTERN =
  /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\/issues\/[1-9][0-9]{0,9}$/;

/** The outcome key of a fixed text, for a log line: the TRACKER_TEXTS key, never the text. */
function outcomeKeyOf(reason: TrackerText): string {
  const entry = Object.entries(TRACKER_TEXTS).find(([, text]) => text === reason);
  return entry === undefined ? 'unknown' : entry[0];
}

/** The project and the feature of an open-ticket request, or null when its shape is wrong (no extra keys). */
function openTicketRequest(raw: unknown): { projectId: string; feature: string } | null {
  if (!isRecord(raw)) return null;
  const keys = Object.keys(raw).sort();
  if (keys.length !== 2 || keys[0] !== 'feature' || keys[1] !== 'projectId') return null;
  const projectId = raw['projectId'];
  const feature = raw['feature'];
  if (typeof projectId !== 'string' || !PROJECT_ID_PATTERN.test(projectId)) return null;
  if (!isFeatureSlug(feature)) return null;
  return { projectId, feature };
}

/** The status a refused or malformed status request gets: nothing is known, nothing is read. */
const NOTHING_KNOWN: TrackerStatus = {
  connected: false,
  login: null,
  repo: null,
  repoSource: null,
  originRepo: null,
};

/** A project id: a lowercase UUID, or the dev project's id. Anything else is refused. */
const PROJECT_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The project id of a request object, or null when it is missing or not a project id. */
function projectIdOf(raw: unknown): string | null {
  if (!isRecord(raw)) return null;
  const id = raw['projectId'];
  return typeof id === 'string' && PROJECT_ID_PATTERN.test(id) ? id : null;
}

/** A refusal of a call that cannot reach the service. */
function refused<T>(): TrackerResult<T> {
  return { ok: false, reason: TRACKER_TEXTS.unexpected };
}

export function createTrackerCalls(deps: TrackerCallsDeps): TrackerCalls {
  const { service } = deps;

  return {
    async status(sender, raw) {
      if (!deps.isTrustedSender(sender)) return NOTHING_KNOWN;
      if (raw === undefined) return service.status();
      if (typeof raw !== 'string' || !PROJECT_ID_PATTERN.test(raw)) return NOTHING_KNOWN;
      return service.status(raw);
    },

    async saveToken(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused();
      return service.saveToken(raw);
    },

    async removeToken(sender) {
      if (!deps.isTrustedSender(sender)) return refused();
      return service.removeToken();
    },

    async setRepo(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused();
      const projectId = projectIdOf(raw);
      if (projectId === null || !isRecord(raw)) return refused();
      const repo = raw['repo'];
      if (repo !== null && typeof repo !== 'string') {
        return { ok: false, reason: TRACKER_TEXTS.badRepoText };
      }
      const result = await service.setRepo(projectId, repo);
      if (result.ok) deps.projectsChanged();
      return result;
    },

    async listIssues(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused();
      const projectId = projectIdOf(raw);
      if (projectId === null) return refused();
      return service.listIssues(projectId);
    },

    async openTicket(sender, raw) {
      const result = await openTicketCall(sender, raw);
      const key = result.ok ? 'ok' : outcomeKeyOf(result.reason);
      if (result.ok) deps.logger.info(`tracker openTicket: ${key}`);
      else deps.logger.error(`tracker openTicket: ${key}`);
      return result;
    },
  };

  /**
   * Opens a feature's GitHub issue (D56), in the steps of p6-stepper-and-header: the sender, the request's shape, the
   * ticket from the overview, the project's repository, the issue number for that repository, the URL and its pattern,
   * then the opener. The renderer sends only the project and the feature; no URL or ticket text comes from it.
   */
  async function openTicketCall(
    sender: HumanActionSender,
    raw: unknown,
  ): Promise<TrackerResult<null>> {
    if (!deps.isTrustedSender(sender)) return refused();
    const request = openTicketRequest(raw);
    if (request === null) return refused();
    try {
      const ticket = await deps.ticketOf(request.projectId, request.feature);
      if (ticket === null || ticket === '') return { ok: false, reason: TRACKER_TEXTS.noTicket };
      const repo = await service.repoOf(request.projectId);
      if (repo === null) return { ok: false, reason: TRACKER_TEXTS.noRepo };
      const number = issueNumberFor(ticket, repo);
      if (number === null) return { ok: false, reason: TRACKER_TEXTS.noTicket };
      const url = `https://github.com/${repo}/issues/${number}`;
      if (!ISSUE_URL_PATTERN.test(url)) return refused();
      await deps.openExternal(url);
      return { ok: true, value: null };
    } catch {
      return refused();
    }
  }
}
