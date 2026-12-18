// The action menu's entries and their filter (p9-accessibility, G3, AC3). Pure: no React, no window. The menu (ActionMenu.tsx)
// draws what this gives, and App.tsx runs an entry with the functions it already has (setPage, openWizard, openWorkspace and the
// Workspace command). An entry does exactly what its button or shortcut does today. No entry is a human-only action (D3), and
// nothing typed in the menu is run as a command (D11): the field only filters this list.

import type { ProjectsOverview } from './project-overview';

/** The pages an entry can go to. The Workspace is the first; Projects is the Projects home. */
export type ActionPage = 'workspace' | 'builds' | 'projects' | 'models';

/** The tab of Models and agents an entry opens (the same tabs as the page's own). */
export type ActionTab = 'providers' | 'usage';

/**
 * What an entry does when it runs. App.tsx maps each kind onto the calls it already makes: `page` is setPage (and setModelsTab
 * for a tab); `switcher` and `new-feature` are the Workspace command with setPage('workspace'), as the shortcuts are; `add-project`
 * is openWizard; `open` is openWorkspace on the project and feature.
 */
export type ActionRun =
  | { kind: 'page'; page: ActionPage; tab?: ActionTab }
  | { kind: 'switcher' }
  | { kind: 'new-feature' }
  | { kind: 'add-project' }
  | { kind: 'export-pilot-report' }
  | { kind: 'check-updates' }
  | { kind: 'open'; projectId: string; feature: string };

export interface ActionEntry {
  /** Unique within one list. */
  id: string;
  /** The text the entry shows, and the text the filter matches. */
  label: string;
  /** The shortcut the entry shows beside it, or null for none. */
  shortcut: string | null;
  run: ActionRun;
}

/** The platform facts the entries need. */
export interface ActionMenuFacts {
  /** True on macOS, where the shortcut modifier is Cmd and not Ctrl. */
  mac: boolean;
  /** The project the Workspace shows, or null. */
  projectId: string | null;
  /**
   * The projects overview the menu read, or null while it is being read or when the read failed. With null the features are not
   * known: the fixed entries show, and the features are left out.
   */
  overview: ProjectsOverview | null;
}

const COMMAND = '⌘';

/** The shortcut text of a Ctrl (or Cmd on macOS) combination, as the menu shows it (the same keys as App's listener). */
export function shortcutText(key: string, mac: boolean): string {
  return mac ? `${COMMAND}${key.toUpperCase()}` : `Ctrl+${key.toUpperCase()}`;
}

/** The project the Workspace shows, from the overview, or null when it is not in the overview. */
function projectIn(facts: ActionMenuFacts) {
  if (facts.overview === null || facts.projectId === null) return null;
  return facts.overview.projects.find((project) => project.id === facts.projectId) ?? null;
}

/**
 * The entries in the menu's order: the pages, New feature, Switch project, Add project, then one "Open <feature>" for each open
 * feature of the project in view, in the overview's order.
 *
 * New feature and Switch project are left out when there are no projects (when the overview says so). New feature is also left
 * out when the project in view is unreachable.
 */
export function actionEntries(facts: ActionMenuFacts): ActionEntry[] {
  const noProjects = facts.overview !== null && facts.overview.projects.length === 0;
  const inView = projectIn(facts);
  const unreachable = inView !== null && inView.state === 'unreachable';
  const entries: ActionEntry[] = [
    {
      id: 'go-workspace',
      label: 'Go to Workspace',
      shortcut: null,
      run: { kind: 'page', page: 'workspace' },
    },
    {
      id: 'go-builds',
      label: 'Go to Builds',
      shortcut: null,
      run: { kind: 'page', page: 'builds' },
    },
    {
      id: 'go-projects',
      label: 'Go to Projects',
      shortcut: null,
      run: { kind: 'page', page: 'projects' },
    },
    {
      id: 'go-models',
      label: 'Go to Models and agents',
      shortcut: null,
      run: { kind: 'page', page: 'models', tab: 'providers' },
    },
    {
      id: 'go-usage',
      label: 'Go to Usage and budgets',
      shortcut: null,
      run: { kind: 'page', page: 'models', tab: 'usage' },
    },
  ];
  if (!noProjects && !unreachable) {
    entries.push({
      id: 'new-feature',
      label: 'New feature',
      shortcut: shortcutText('n', facts.mac),
      run: { kind: 'new-feature' },
    });
  }
  if (!noProjects) {
    entries.push({
      id: 'switch-project',
      label: 'Switch project',
      shortcut: shortcutText('p', facts.mac),
      run: { kind: 'switcher' },
    });
  }
  entries.push({
    id: 'add-project',
    label: 'Add project',
    shortcut: null,
    run: { kind: 'add-project' },
  });
  // The pilot report export runs the same save as the Usage and budgets tab's button (p9-pilot-metrics, AC11).
  entries.push({
    id: 'export-pilot-report',
    label: 'Export pilot report',
    shortcut: null,
    run: { kind: 'export-pilot-report' },
  });
  // The on-demand update check (p9-auto-update, AC7): its result shows in the status line.
  entries.push({
    id: 'check-updates',
    label: 'Check for updates',
    shortcut: null,
    run: { kind: 'check-updates' },
  });
  if (inView !== null) {
    for (const open of inView.open) {
      entries.push({
        id: `open:${open.feature}`,
        label: `Open ${open.feature}`,
        shortcut: null,
        run: { kind: 'open', projectId: inView.id, feature: open.feature },
      });
    }
  }
  return entries;
}

/**
 * The entries whose label contains the query, in any case. A blank query (or one of only spaces) keeps them all. The query is a
 * filter only: it never runs anything.
 */
export function filterEntries(entries: readonly ActionEntry[], query: string): ActionEntry[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...entries];
  return entries.filter((entry) => entry.label.toLowerCase().includes(needle));
}
