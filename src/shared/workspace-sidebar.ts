// The Workspace sidebar's shared model (p5-workspace-shell, D50): the items of In progress and History, the
// search filter, and the fixed texts of the read-only state. Shared by both sides, so it imports only from
// src/shared/ and no Node, Electron or DOM API. The renderer derives every sidebar text from the overview
// (src/shared/project-overview.ts) with these functions. No derived text contains a node id: the feature slug is
// the only value inserted into a text.

import type { OpenFeature, ProjectOverview } from './project-overview';
import type { RoundLimit } from './project-rules';
import type { PathId } from './workflow';

/** One In progress item: the feature's name, its word and tone, and its next step (Design §3). */
export interface SidebarItem {
  feature: string;
  word: string;
  tone: 'blue' | 'amber';
  nextStep: string;
  /** True only for the one unsaved New feature item. */
  isNew: boolean;
  /** The chat session's id, for a chat-only session's item (p5-chat-sessions, D51); absent for a feature. */
  session?: string;
}

/** One History item: the feature's name and the date text `shipped · <date>` shows. */
export interface HistoryItem {
  feature: string;
  date: string;
}

/** The New feature item: unsaved, selected by the button, and dropped when the project changes (Design §5). */
export const NEW_FEATURE_ITEM: SidebarItem = {
  feature: 'New feature',
  word: 'start',
  tone: 'blue',
  nextStep: 'Pick where it comes from',
  isNew: true,
};

/** The banner text of an unreachable selected project. */
export const READ_ONLY_TEXT = "Can't reach the folder. Read-only until it reconnects.";

/** The reason New feature gives when the project is unreachable (its title and sr-only description). */
export const NEW_FEATURE_READ_ONLY_REASON =
  "The project's folder can't be reached. Reconnect to start a feature.";

/** The word, tone and next step of an open feature (Design §3 table). The bracket text applies when round is null. */
function stepOf(
  feature: OpenFeature,
  roundLimit: RoundLimit,
): Pick<SidebarItem, 'word' | 'tone' | 'nextStep'> {
  const round = feature.round;
  switch (feature.node as PathId) {
    case 'spec-drafted':
      return { word: 'needs you', tone: 'amber', nextStep: 'Approve the spec' };
    case 'spec-changed':
      return { word: 'needs you', tone: 'amber', nextStep: 'Spec edited, approve again' };
    case 'spec-approved':
      return { word: 'ready', tone: 'blue', nextStep: 'Start the build' };
    case 'implementing':
      return {
        word: 'building',
        tone: 'blue',
        nextStep: round === null ? 'Building' : `Build round ${round} of ${roundLimit}`,
      };
    case 'reviewing':
      return {
        word: 'building',
        tone: 'blue',
        nextStep: round === null ? 'Reviewing' : `Review round ${round} of ${roundLimit}`,
      };
    case 'paused':
      return { word: 'needs you', tone: 'amber', nextStep: 'Build paused, spec problem' };
    case 'build-done':
      return { word: 'needs you', tone: 'amber', nextStep: 'Review the result' };
    case 'plan-approved':
      return { word: 'planning', tone: 'blue', nextStep: 'Plan approved, spec next' };
    default:
      // planning, and idle or closed, which main never sends as open features (Design §4).
      return { word: 'planning', tone: 'blue', nextStep: 'Planning with you' };
  }
}

/** The In progress item of an open feature (Design §3 table). */
export function featureItem(feature: OpenFeature, roundLimit: RoundLimit): SidebarItem {
  return { feature: feature.feature, ...stepOf(feature, roundLimit), isNew: false };
}

/** The open features of a project as items, newest newestMtime first. A tie keeps folder order. */
export function inProgressItems(project: ProjectOverview): SidebarItem[] {
  return [...project.open]
    .sort((a, b) => b.newestMtime - a.newestMtime)
    .map((feature) => featureItem(feature, project.roundLimit));
}

const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * The date text of a History item: the short weekday when now - closedAt is under 6 days (a future closedAt
 * included), else the short month and the day. Local calendar; the English names are fixed here.
 */
export function shippedDateText(closedAt: number, now: number): string {
  const date = new Date(closedAt);
  if (now - closedAt < 6 * DAY_MS) return WEEKDAYS[date.getDay()] ?? '';
  return `${MONTHS[date.getMonth()] ?? ''} ${date.getDate()}`;
}

/** The History items of a project, newest closedAt first, each with its date text. */
export function historyItems(project: ProjectOverview, now: number): HistoryItem[] {
  return [...project.history]
    .sort((a, b) => b.closedAt - a.closedAt)
    .map((item) => ({ feature: item.feature, date: shippedDateText(item.closedAt, now) }));
}

/**
 * The items whose feature name contains the trimmed query, case-insensitively. An empty query keeps every item.
 * Works for both lists.
 */
export function filterByName<T extends { feature: string }>(
  items: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...items];
  return items.filter((item) => item.feature.toLowerCase().includes(needle));
}
