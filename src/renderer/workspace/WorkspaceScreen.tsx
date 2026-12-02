import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { createLatestGate } from '../projects/view';
import type { Page } from '../shell/NavRail';
import type { ProjectOverview, ProjectsOverview } from '../../shared/project-overview';
import {
  historyItems,
  inProgressItems,
  NEW_FEATURE_ITEM,
  READ_ONLY_TEXT,
  type SidebarItem,
} from '../../shared/workspace-sidebar';
import { Sidebar, type Selection } from './Sidebar';
import './Workspace.css';

// The Workspace page (D50, p5-workspace-shell, Design §5): the sidebar beside a main column. The main column has the
// read-only banner of an unreachable project, the header with the selected feature's name, and an empty chat region
// (its content comes in p5-chat-sessions). The page reads the overview the Projects screen reads (D46).

/** The state the selection is kept in. It belongs to one project: a change of project clears it (Design §5). */
interface ViewState {
  projectId: string | null;
  selection: Selection;
  /** True once the New feature item has been added for this project (it is unsaved, Design §5). */
  newItem: boolean;
}

/** The project the page starts on: the first connected project in overview order, else the first, else none. */
function defaultProjectId(projects: readonly ProjectOverview[]): string | null {
  return projects.find((project) => project.state === 'connected')?.id ?? projects[0]?.id ?? null;
}

/** The kept project when it is still listed, else the default (the same rule when the selected one leaves). */
function resolveProjectId(
  projects: readonly ProjectOverview[],
  kept: string | null,
): string | null {
  if (kept !== null && projects.some((project) => project.id === kept)) return kept;
  return defaultProjectId(projects);
}

/**
 * A command sent to the Workspace from outside it: the shortcuts (Ctrl/Cmd+P and N, Design §7) and Continue planning
 * or New feature on the Projects screen (Design §8). Each command is a new object, so the page applies it once.
 */
export type WorkspaceCommand =
  | { kind: 'switcher' }
  | { kind: 'new-feature' }
  | { kind: 'open'; projectId: string; feature: string | null };

export interface WorkspaceScreenProps {
  /** Switches the page: All projects opens Projects, Models & settings opens Models. */
  onNavigate: (page: Page) => void;
  /** Opens the Add project wizard on the Projects page. */
  onAddProject: () => void;
  /** Reports the title bar's breadcrumb: the project's name and location, or `Workspace` with no project. */
  onLocation: (parts: readonly string[]) => void;
  /** The last command sent to the page, or null. */
  command: WorkspaceCommand | null;
}

export function WorkspaceScreen({
  onNavigate,
  onAddProject,
  onLocation,
  command,
}: WorkspaceScreenProps) {
  const [overview, setOverview] = useState<ProjectsOverview | null>(null);
  const [view, setView] = useState<ViewState>({ projectId: null, selection: null, newItem: false });
  const [query, setQuery] = useState('');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const gate = useRef(createLatestGate());

  /** Asks for the overview. Only the newest request may write the screen, so an older answer never wins. */
  const load = useCallback(() => {
    const request = gate.current.next();
    window.harness.projects.list().then(
      (next) => {
        if (gate.current.isLatest(request)) setOverview(next);
      },
      () => {
        // The last overview stays on screen.
      },
    );
  }, []);

  useEffect(() => {
    load();
    return window.harness.projects.onChanged(load);
  }, [load]);

  // Derived state. A project change, or a feature that left both lists, clears the selection by construction.
  const projects = overview?.projects ?? [];
  const activeId = resolveProjectId(projects, view.projectId);
  const project = projects.find((candidate) => candidate.id === activeId) ?? null;
  const sameProject = project !== null && view.projectId === activeId;
  const openItems: SidebarItem[] = project === null ? [] : inProgressItems(project);
  const history = project === null || overview === null ? [] : historyItems(project, overview.now);
  const newItem = sameProject && view.newItem;
  const inProgress = newItem ? [NEW_FEATURE_ITEM, ...openItems] : openItems;
  let selection: Selection = sameProject ? view.selection : null;
  if (selection?.kind === 'new' && !newItem) selection = null;
  if (selection?.kind === 'feature') {
    const kept = selection.feature;
    const listed =
      openItems.some((item) => item.feature === kept) ||
      history.some((item) => item.feature === kept);
    if (!listed) selection = null;
  }

  const unreachable = project !== null && project.state === 'unreachable';
  const newFeatureEnabled = project !== null && !unreachable;

  // The title bar follows the project (Design §2).
  const locationKey = project === null ? '' : `${project.name}\n${project.location}`;
  useEffect(() => {
    onLocation(locationKey === '' ? ['Workspace'] : locationKey.split('\n'));
  }, [locationKey, onLocation]);

  /** A project pick clears the feature selection and the New feature item (Design §5). */
  function pickProject(projectId: string) {
    setView({ projectId, selection: null, newItem: false });
    setRefusal(null);
  }

  function select(next: Selection) {
    setView({ projectId: activeId, selection: next, newItem });
  }

  /** New feature adds the one unsaved item and selects it; pressing it again selects the same item. */
  function startNew() {
    if (!newFeatureEnabled || activeId === null) return;
    setView({ projectId: activeId, selection: { kind: 'new' }, newItem: true });
  }

  /** Reconnect is the gesture-checked action, called from the click. A refusal is shown in the banner. */
  async function reconnect() {
    if (project === null) return;
    setRefusal(null);
    setBusy(true);
    const result = await window.harness.projects.action({
      action: 'reconnect',
      project: project.id,
    });
    setBusy(false);
    if (!result.ok) setRefusal(result.reason);
  }

  /** Applies one command: the switcher opens, New feature is started, or a project and feature is opened. */
  function applyCommand(next: WorkspaceCommand) {
    if (next.kind === 'switcher') {
      if (project !== null) setSwitcherOpen(true);
      return;
    }
    if (next.kind === 'new-feature') {
      startNew();
      return;
    }
    const target = projects.find((candidate) => candidate.id === next.projectId);
    if (target === undefined) return;
    setRefusal(null);
    setSwitcherOpen(false);
    if (next.feature !== null) {
      setView({
        projectId: target.id,
        selection: { kind: 'feature', feature: next.feature },
        newItem: false,
      });
      return;
    }
    // New feature on a card: the new item is selected only when the project is reachable (Design §8).
    const reachable = target.state === 'connected';
    setView({
      projectId: target.id,
      selection: reachable ? { kind: 'new' } : null,
      newItem: reachable,
    });
  }

  // A command is applied once, during render (the React pattern for a prop change), so the page never paints the
  // state before the command. It waits until the overview has loaded, since a command needs the projects.
  const [applied, setApplied] = useState<WorkspaceCommand | null>(null);
  if (command !== applied && overview !== null) {
    setApplied(command);
    if (command !== null) applyCommand(command);
  }

  const title =
    selection === null
      ? 'Pick a feature or start a new one'
      : selection.kind === 'new'
        ? NEW_FEATURE_ITEM.feature
        : selection.feature;

  return (
    <div className="workspace">
      <Sidebar
        projects={projects}
        project={project}
        switcherOpen={switcherOpen}
        onSwitcherOpenChange={setSwitcherOpen}
        onPickProject={pickProject}
        onReconnect={() => void reconnect()}
        onAllProjects={() => onNavigate('projects')}
        onAddProject={onAddProject}
        onModels={() => onNavigate('models')}
        inProgress={inProgress}
        history={history}
        selection={selection}
        onSelect={select}
        newFeatureEnabled={newFeatureEnabled}
        onNewFeature={startNew}
        query={query}
        onQueryChange={setQuery}
      />
      <div className="workspace__main">
        {project === null ? (
          <div className="workspace__empty">
            <p className="workspace__empty-text">No projects yet</p>
            <Button variant="primary" onClick={onAddProject}>
              Add project
            </Button>
          </div>
        ) : (
          <>
            {unreachable ? (
              <div className="workspace__banner">
                <p className="workspace__banner-text">{READ_ONLY_TEXT}</p>
                <Button
                  variant="secondary"
                  size="small"
                  disabled={busy}
                  onClick={() => void reconnect()}
                >
                  Reconnect
                </Button>
                {refusal === null ? null : (
                  <p role="alert" className="workspace__alert">
                    {refusal}
                  </p>
                )}
              </div>
            ) : null}
            <header className="workspace__header">
              <h1 className="workspace__title">{title}</h1>
            </header>
            <section role="region" aria-label="Chat" className="workspace__chat" />
          </>
        )}
      </div>
    </div>
  );
}
