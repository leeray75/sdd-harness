// The Projects screen's view helpers (p4-projects-screen, D46): plain functions the components call, with no React
// and no DOM. The derivations are in src/shared/project-overview.ts; these are the texts and choices the screen adds
// on top: the filter labels with counts, the section headings, the shipped date, the card's tone, the menu's rules,
// and the rule that keeps a newer list response over an older one.

import {
  FILTER_LABELS,
  type CardView,
  type ProjectFilter,
  type ProjectOverview,
} from '../../shared/project-overview';

/** The reason a dev project's Rename and Remove are disabled (Design §7). */
export const DEV_PROJECT_REASON = 'This project comes from the dev settings';

/** The reason an unreachable project's Rename is disabled (Design §7). */
export const RECONNECT_FIRST_REASON = 'Reconnect first';

/** The refusal shown when a reconnect call itself fails (it did not answer), in the models' own wording (p9-states, R1-3). */
export const ACTION_FAILED_TEXT = 'The action failed.';

/** A filter tab's text: its label and its count, for example "This computer 2". With no count (the list is not read yet) the
    label alone, so no zero shows (p9-states, G3). */
export function filterLabel(filter: ProjectFilter, count: number | null): string {
  return count === null ? FILTER_LABELS[filter] : `${FILTER_LABELS[filter]} ${count}`;
}

/** A side panel heading: its title and its count, for example "Needs you · 2". */
export function sectionHeading(title: string, count: number): string {
  return `${title} · ${count}`;
}

/** The shipped date, for example "Nov 12" (en-US, month then day). */
export function formatShippedDate(closedAt: number): string {
  return new Date(closedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** The tone of a card: red when unreachable, amber for a decision, blue while a build runs, else neutral. */
export type CardTone = 'red' | 'amber' | 'running' | 'neutral';

export function cardTone(project: ProjectOverview, view: CardView): CardTone {
  if (project.state === 'unreachable') return 'red';
  if (view.action.tone === 'decision') return 'amber';
  if (view.action.label === 'Watch build') return 'running';
  return 'neutral';
}

/** Whether one menu item is enabled, and the reason when it is not. */
export interface MenuItemRule {
  enabled: boolean;
  reason: string;
}

/**
 * The card menu's rules. Rename is disabled for the dev project (it comes from the dev settings) and for an
 * unreachable project (reconnect first). Remove is disabled only for the dev project.
 */
export function menuRules(project: ProjectOverview): {
  rename: MenuItemRule;
  remove: MenuItemRule;
} {
  const devReason = project.removable ? null : DEV_PROJECT_REASON;
  const rename: MenuItemRule =
    devReason !== null
      ? { enabled: false, reason: devReason }
      : project.state === 'unreachable'
        ? { enabled: false, reason: RECONNECT_FIRST_REASON }
        : { enabled: true, reason: '' };
  const remove: MenuItemRule =
    devReason !== null ? { enabled: false, reason: devReason } : { enabled: true, reason: '' };
  return { rename, remove };
}

/** The reason the dev project's Rules is disabled: its rules come from the dev settings, not the store (D47). */
export const DEV_RULES_REASON = "The dev project's rules are fixed";

/**
 * The Rules item of the card menu (p4-add-project-wizard, D47). It is disabled for the dev project only, which is not in
 * the store. An unreachable project's rules can still be changed: they are stored, and its handlers follow them later.
 */
export function rulesRule(project: ProjectOverview): MenuItemRule {
  return project.removable
    ? { enabled: true, reason: '' }
    : { enabled: false, reason: DEV_RULES_REASON };
}

/**
 * The Tracker item of the card menu (p5-tracker-read, D54). It needs the project's environment, so an unreachable
 * project gets the reconnect reason (D43), as Rename does.
 */
export function trackerRule(project: ProjectOverview): MenuItemRule {
  return project.state === 'unreachable'
    ? { enabled: false, reason: RECONNECT_FIRST_REASON }
    : { enabled: true, reason: '' };
}

/**
 * Keeps the newest list request. Each request takes the next number; only the newest one may write the screen, so a
 * slow older response never replaces a newer one.
 */
export interface LatestGate {
  next(): number;
  isLatest(request: number): boolean;
}

export function createLatestGate(): LatestGate {
  let newest = 0;
  return {
    next() {
      newest += 1;
      return newest;
    },
    isLatest(request) {
      return request === newest;
    },
  };
}
