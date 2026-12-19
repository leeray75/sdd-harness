import { describe, expect, it } from 'vitest';
import {
  actionEntries,
  filterEntries,
  shortcutText,
  type ActionEntry,
  type ActionMenuFacts,
} from '../../src/shared/action-menu';
import type {
  OpenFeature,
  ProjectOverview,
  ProjectsOverview,
} from '../../src/shared/project-overview';

// The action menu's entries (p9-accessibility, G3, AC3): their order, the entries left out, the shortcut texts on both platforms,
// and the filter. No entry is a human-only action, and nothing is run by typing.

function feature(name: string): OpenFeature {
  return {
    feature: name,
    node: 'implementing',
    stage: 'build',
    round: null,
    newestMtime: 1,
    ticket: '',
  } as unknown as OpenFeature;
}

function project(id: string, over: Partial<ProjectOverview> = {}): ProjectOverview {
  return {
    id,
    name: `Project ${id}`,
    kind: 'local',
    location: `/work/${id}`,
    state: 'connected',
    removable: true,
    open: [],
    closed: [],
    ...over,
  } as unknown as ProjectOverview;
}

function overviewOf(projects: ProjectOverview[]): ProjectsOverview {
  return { projects, now: 0 } as ProjectsOverview;
}

function labelsOf(entries: readonly ActionEntry[]): string[] {
  return entries.map((entry) => entry.label);
}

const ALPHA = project('alpha', { open: [feature('login'), feature('billing')] });
const BETA = project('beta', { state: 'unreachable', open: [feature('search')] });

function factsOf(over: Partial<ActionMenuFacts> = {}): ActionMenuFacts {
  return { mac: false, projectId: 'alpha', overview: overviewOf([ALPHA, BETA]), ...over };
}

describe('the entries and their order (G3, AC3)', () => {
  it('lists the pages, then New feature, Switch project and Add project, then the open features in view', () => {
    expect(labelsOf(actionEntries(factsOf()))).toEqual([
      'Go to Workspace',
      'Go to Builds',
      'Go to Projects',
      'Go to Models and agents',
      'Go to Usage and budgets',
      'New feature',
      'Switch project',
      'Add project',
      'Export pilot report',
      'Check for updates',
      'Open login',
      'Open billing',
    ]);
  });

  it('gives Check for updates no shortcut and the check-updates run (p9-auto-update, AC7)', () => {
    const entry = actionEntries(factsOf()).find((candidate) => candidate.id === 'check-updates');
    expect(entry).toEqual({
      id: 'check-updates',
      label: 'Check for updates',
      shortcut: null,
      run: { kind: 'check-updates' },
    });
    expect(filterEntries(actionEntries(factsOf()), 'updates').map((e) => e.id)).toEqual([
      'check-updates',
    ]);
  });

  it('opens the open features of the project in view only, in the overview order', () => {
    const opens = actionEntries(factsOf({ projectId: 'beta' }))
      .filter((entry) => entry.run.kind === 'open')
      .map((entry) => entry.label);
    expect(opens).toEqual(['Open search']);
  });

  it('gives no open entry when the project in view is not in the overview', () => {
    const entries = actionEntries(factsOf({ projectId: null }));
    expect(entries.some((entry) => entry.run.kind === 'open')).toBe(false);
  });

  it('gives each entry a unique id', () => {
    const ids = actionEntries(factsOf()).map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('runs the pages with their tab, as the page buttons do', () => {
    const byId = new Map(actionEntries(factsOf()).map((entry) => [entry.id, entry]));
    expect(byId.get('go-models')?.run).toEqual({ kind: 'page', page: 'models', tab: 'providers' });
    expect(byId.get('go-usage')?.run).toEqual({ kind: 'page', page: 'models', tab: 'usage' });
    expect(byId.get('go-workspace')?.run).toEqual({ kind: 'page', page: 'workspace' });
  });

  it('runs an open entry with its project and feature', () => {
    const open = actionEntries(factsOf()).find((entry) => entry.label === 'Open billing');
    expect(open?.run).toEqual({ kind: 'open', projectId: 'alpha', feature: 'billing' });
  });

  it('has no entry that is a human-only action (D3): no approve, mark done, commit or push', () => {
    const text = actionEntries(factsOf())
      .map((entry) => entry.label.toLowerCase())
      .join('|');
    expect(text).not.toMatch(/approve|done|commit|push|merge|ship/);
  });
});

describe('the entries left out (G3, AC3)', () => {
  it('leaves New feature and Switch project out when there are no projects', () => {
    const labels = labelsOf(actionEntries(factsOf({ projectId: null, overview: overviewOf([]) })));
    expect(labels).not.toContain('New feature');
    expect(labels).not.toContain('Switch project');
    expect(labels).toContain('Add project');
    expect(labels).toContain('Go to Workspace');
  });

  it('leaves New feature out when the project in view is unreachable, and keeps Switch project', () => {
    const labels = labelsOf(actionEntries(factsOf({ projectId: 'beta' })));
    expect(labels).not.toContain('New feature');
    expect(labels).toContain('Switch project');
    expect(labels).toContain('Open search');
  });

  it('keeps the fixed entries with a failed or pending read (the overview is null), and no features', () => {
    const labels = labelsOf(actionEntries(factsOf({ overview: null })));
    expect(labels).toContain('New feature');
    expect(labels).toContain('Switch project');
    expect(labels).toContain('Add project');
    expect(labels.some((label) => label.startsWith('Open '))).toBe(false);
  });
});

describe('the shortcut texts (G3, AC3)', () => {
  it('shows Ctrl+N and Ctrl+P off macOS, and the Command sign on macOS', () => {
    expect(shortcutText('n', false)).toBe('Ctrl+N');
    expect(shortcutText('p', false)).toBe('Ctrl+P');
    expect(shortcutText('n', true)).toBe('⌘N');
    expect(shortcutText('p', true)).toBe('⌘P');
  });

  it('puts the shortcut on New feature and Switch project only', () => {
    const off = actionEntries(factsOf({ mac: false }));
    expect(off.find((entry) => entry.label === 'New feature')?.shortcut).toBe('Ctrl+N');
    expect(off.find((entry) => entry.label === 'Switch project')?.shortcut).toBe('Ctrl+P');
    const shortcuts = off.filter((entry) => entry.shortcut !== null).map((entry) => entry.label);
    expect(shortcuts).toEqual(['New feature', 'Switch project']);
    const mac = actionEntries(factsOf({ mac: true }));
    expect(mac.find((entry) => entry.label === 'New feature')?.shortcut).toBe('⌘N');
    expect(mac.find((entry) => entry.label === 'Switch project')?.shortcut).toBe('⌘P');
  });
});

describe('the filter (G3, AC3)', () => {
  const entries = actionEntries(factsOf());

  it('keeps every entry for a blank query', () => {
    expect(filterEntries(entries, '')).toHaveLength(entries.length);
    expect(filterEntries(entries, '   ')).toHaveLength(entries.length);
  });

  it('matches the label in any case', () => {
    expect(labelsOf(filterEntries(entries, 'BUILDS'))).toEqual(['Go to Builds']);
    expect(labelsOf(filterEntries(entries, 'builds'))).toEqual(['Go to Builds']);
  });

  it('matches a part of the label, and ignores the spaces around the query', () => {
    expect(labelsOf(filterEntries(entries, '  open  '))).toEqual(['Open login', 'Open billing']);
    expect(labelsOf(filterEntries(entries, 'usage'))).toEqual(['Go to Usage and budgets']);
  });

  it('gives no entry for a query that matches none', () => {
    expect(filterEntries(entries, 'zzz')).toEqual([]);
  });

  it('keeps the menu order', () => {
    expect(labelsOf(filterEntries(entries, 'go to'))).toEqual([
      'Go to Workspace',
      'Go to Builds',
      'Go to Projects',
      'Go to Models and agents',
      'Go to Usage and budgets',
    ]);
  });

  it('does not match the shortcut text, which is not the entry text', () => {
    expect(filterEntries(entries, 'ctrl')).toEqual([]);
  });
});
