// The GitHub Issues tracker's IPC handlers (p5-tracker-read, D54). Each one checks the sender first: only the app's
// own window may call it, and any other sender gets a fixed refusal with no effect. Then it checks the request's
// shape. The token arrives once, in saveToken, and goes straight to the service; no handler returns it, and no push
// carries it. A repository change tells the Projects screen through projectsChanged (D46). Main only.

import type { HumanActionSender } from '../human/channel';
import {
  TRACKER_TEXTS,
  type IssueListItem,
  type TrackerResult,
  type TrackerStatus,
} from '../../shared/tracker';
import type { TrackerService } from './service';

export interface TrackerCallsDeps {
  service: TrackerService;
  /** True only for the app's own window (the same check the human-only channel uses). */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** Called after a project's repository changed, so the Projects screen reloads. */
  projectsChanged: () => void;
}

export interface TrackerCalls {
  status(sender: HumanActionSender, raw: unknown): Promise<TrackerStatus>;
  saveToken(sender: HumanActionSender, raw: unknown): Promise<TrackerResult<{ login: string }>>;
  removeToken(sender: HumanActionSender): Promise<TrackerResult<null>>;
  setRepo(sender: HumanActionSender, raw: unknown): Promise<TrackerResult<TrackerStatus>>;
  listIssues(sender: HumanActionSender, raw: unknown): Promise<TrackerResult<IssueListItem[]>>;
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
  };
}
