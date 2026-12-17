import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ProjectsView, type ProjectsViewProps } from '../../src/renderer/projects/ProjectsScreen';
import { ProjectlessMain } from '../../src/renderer/workspace/ProjectlessMain';
import { Sidebar, type SidebarProps } from '../../src/renderer/workspace/Sidebar';
import { DEFAULT_RULES } from '../../src/shared/project-rules';
import type { ProjectOverview, ProjectsOverview } from '../../src/shared/project-overview';
import {
  keptAfterFailure,
  noProjectsShown,
  PROJECTS_LOAD_TEXTS,
  projectsLoadOf,
} from '../../src/shared/projects-load';

// The project list's first load (p9-states, T5, G3, AC3): the three states apart, on Projects and on the Workspace. A later
// failure keeps the list. "No projects yet" and a zero count show only after a good read with no projects.

const NOW = new Date(2026, 11, 16, 12).getTime();

function project(overrides: Partial<ProjectOverview> = {}): ProjectOverview {
  return {
    id: '0b6f2c1e-8d4a-4f3b-9c2d-1a2b3c4d5e6f',
    name: 'Alpha',
    kind: 'local',
    location: '/repos/alpha',
    state: 'connected',
    removable: true,
    roundLimit: 3,
    rules: { ...DEFAULT_RULES },
    open: [],
    shipped: [],
    history: [],
    ...overrides,
  };
}

const GOOD: ProjectsOverview = { projects: [project()], now: NOW };
const EMPTY: ProjectsOverview = { projects: [], now: NOW };
const noop = (): void => undefined;

function viewProps(overrides: Partial<ProjectsViewProps> = {}): ProjectsViewProps {
  return {
    overview: null,
    failed: false,
    filter: 'all',
    onFilter: noop,
    onTryAgain: noop,
    onAddProject: noop,
    onOpenWorkspace: noop,
    ...overrides,
  };
}

function sidebarProps(overrides: Partial<SidebarProps> = {}): SidebarProps {
  return {
    projects: [],
    project: null,
    switcherOpen: false,
    onSwitcherOpenChange: noop,
    onPickProject: noop,
    onReconnect: noop,
    onAllProjects: noop,
    onAddProject: noop,
    onModels: noop,
    inProgress: [],
    history: [],
    selection: null,
    onSelect: noop,
    newFeatureEnabled: false,
    onNewFeature: noop,
    query: '',
    onQueryChange: noop,
    ...overrides,
  };
}

describe('the three load states (G3)', () => {
  it('is waiting before any answer, failed after a first failure, and read after an answer', () => {
    expect(projectsLoadOf(null, false)).toBe('waiting');
    expect(projectsLoadOf(null, true)).toBe('failed');
    expect(projectsLoadOf(GOOD, false)).toBe('read');
    expect(projectsLoadOf(GOOD, true)).toBe('read');
  });

  it('keeps the list under an alert only after a later failure', () => {
    expect(keptAfterFailure(GOOD, true)).toBe(true);
    expect(keptAfterFailure(GOOD, false)).toBe(false);
    expect(keptAfterFailure(null, true)).toBe(false);
  });

  it('shows "No projects yet" only after a good read with no projects', () => {
    expect(noProjectsShown(EMPTY)).toBe(true);
    expect(noProjectsShown(null)).toBe(false);
    expect(noProjectsShown(GOOD)).toBe(false);
  });
});

describe('Projects draws each state (AC3)', () => {
  it('before the first read: skeletons, filters with no counts, and no zero or empty text', () => {
    const html = renderToStaticMarkup(createElement(ProjectsView, viewProps()));
    expect(html).toContain('skeleton');
    expect(html).toContain(PROJECTS_LOAD_TEXTS.waiting);
    expect(html).toMatch(/aria-pressed="true"[^>]*>All<\/button>/);
    expect(html).not.toMatch(/ \d+<\/button>/);
    expect(html).not.toContain('No projects yet');
    expect(html).not.toContain('Nothing needs you right now.');
    expect(html).not.toContain('projects__alert');
  });

  it('after a failed first read: the alert with Try again, and no "No projects yet"', () => {
    const html = renderToStaticMarkup(createElement(ProjectsView, viewProps({ failed: true })));
    expect(html).toMatch(
      /role="alert" class="load-failed__text">The projects could not be loaded\.</,
    );
    expect(html).toContain('>Try again</button>');
    expect(html).not.toContain('No projects yet');
    expect(html).not.toContain('Nothing needs you right now.');
    expect(html).not.toContain('skeleton');
  });

  it('after a later failure: the last projects stay under the alert', () => {
    const html = renderToStaticMarkup(
      createElement(ProjectsView, viewProps({ overview: GOOD, failed: true })),
    );
    expect(html).toContain('The projects could not be loaded.');
    expect(html).toContain('>Try again</button>');
    expect(html).toContain('Alpha');
    expect(html).not.toContain('No projects yet');
  });

  it('after a good read with no projects: the card and the zero counts', () => {
    const html = renderToStaticMarkup(createElement(ProjectsView, viewProps({ overview: EMPTY })));
    expect(html).toContain('No projects yet');
    expect(html).toContain('Nothing needs you right now.');
    expect(html).toMatch(/>All 0<\/button>/);
    expect(html).toContain('class="no-projects projects__empty"');
  });

  it('keeps the heading role of the empty card and its Add project button', () => {
    const html = renderToStaticMarkup(createElement(ProjectsView, viewProps({ overview: EMPTY })));
    expect(html).toMatch(/<h2 id="[^"]+" class="no-projects__title">No projects yet<\/h2>/);
    expect(html).toContain('>Add project</button>');
  });
});

describe('the Workspace main column draws each state (AC3)', () => {
  it('skeleton while waiting, the alert with Try again after a failed first read, and the card after a good empty read', () => {
    const waiting = renderToStaticMarkup(
      createElement(ProjectlessMain, {
        projectsLoad: 'waiting',
        onAddProject: noop,
        onTryAgain: noop,
      }),
    );
    expect(waiting).toContain('skeleton');
    expect(waiting).not.toContain('No projects yet');

    const failed = renderToStaticMarkup(
      createElement(ProjectlessMain, {
        projectsLoad: 'failed',
        onAddProject: noop,
        onTryAgain: noop,
      }),
    );
    expect(failed).toContain('The projects could not be loaded.');
    expect(failed).toContain('>Try again</button>');
    expect(failed).not.toContain('No projects yet');

    const read = renderToStaticMarkup(
      createElement(ProjectlessMain, {
        projectsLoad: 'read',
        onAddProject: noop,
        onTryAgain: noop,
      }),
    );
    expect(read).toContain('No projects yet');
    expect(read).toContain('class="no-projects workspace__empty"');
  });

  it('wires Try again to the read it is given', () => {
    const onTryAgain = vi.fn();
    const element = ProjectlessMain({
      projectsLoad: 'failed',
      onAddProject: noop,
      onTryAgain,
    }) as ReactElement<{ onTryAgain: () => void }>;
    element.props.onTryAgain();
    expect(onTryAgain).toHaveBeenCalledOnce();
  });
});

describe('the Workspace sidebar draws each state (AC3)', () => {
  it('waiting: skeleton rows and no "No projects yet"', () => {
    const html = renderToStaticMarkup(
      createElement(Sidebar, sidebarProps({ projectsLoad: 'waiting' })),
    );
    expect(html).toContain('skeleton');
    expect(html).not.toContain('No projects yet');
  });

  it('failed: nothing in place of the list, and no "No projects yet"', () => {
    const html = renderToStaticMarkup(
      createElement(Sidebar, sidebarProps({ projectsLoad: 'failed' })),
    );
    expect(html).not.toContain('No projects yet');
    expect(html).not.toContain('skeleton');
  });

  it('read with no projects: the short version', () => {
    const html = renderToStaticMarkup(
      createElement(Sidebar, sidebarProps({ projectsLoad: 'read' })),
    );
    expect(html).toContain('No projects yet');
  });
});
