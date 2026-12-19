import { useEffect, useRef, useState } from 'react';
import type { ModelState } from '../shared/chat-run';
import { bannerShown, jobRowOf, modelReasonOf, projectOf } from '../shared/model-view';
import { barShown, seenAfterDismiss, seenKeptFor, type BudgetWarning } from '../shared/usage-page';
import { createLatestGate } from './projects/view';
import { Gallery } from './Gallery';
import { AddProjectWizard } from './projects/add/AddProjectWizard';
import { ProjectsScreen } from './projects/ProjectsScreen';
import { BuildsPage, type BuildsTarget } from './builds/BuildsPage';
import { NavRail, type Page } from './shell/NavRail';
import { NoProvidersBanner } from './shell/NoProvidersBanner';
import { AnnouncerRegion } from './shell/AnnouncerRegion';
import { ActionMenu } from './shell/ActionMenu';
import { modalIsOpen } from './shell/modal-open';
import type { ActionEntry } from '../shared/action-menu';
import { ModelsPage, type ModelsTab } from './models/ModelsPage';
import { UsageWarningBar } from './shell/UsageWarningBar';
import { UpdateBar, updateNotesOf } from './shell/UpdateBar';
import { useUpdateCheck, useUpdateSnapshot } from './shell/use-update';
import { StatusLine } from './shell/StatusLine';
import { barOf } from '../shared/app-update';
import { exportPilotReport } from './shell/pilot-export';
import { TitleBar } from './TitleBar';
import { WorkspaceScreen, type WorkspaceCommand } from './workspace/WorkspaceScreen';
import './shell/Shell.css';

/** The views of the Projects page. The wizard is a view of the Projects page, not a route (p4-add-project-wizard). */
type ProjectsView = 'projects' | 'add';

/** The breadcrumb of the Projects home, shown in the title bar (p4-projects-design-match). */
const PROJECTS_LOCATION = ['Projects'] as const;

/** The breadcrumb of the wizard, shown in the title bar while it is open. */
const ADD_LOCATION = ['Projects', 'Add project'] as const;

/** The title bar's breadcrumb per page (p5-workspace-shell, Design §2). The Workspace's own is kept in state. */
const PAGE_LOCATION: Readonly<Record<Exclude<Page, 'projects' | 'workspace'>, readonly string[]>> =
  {
    builds: ['Builds'],
    models: ['Settings', 'Models and agents'],
  };

/** The main column's classes per page (p9-states, G10). The Workspace has no padding. The Builds page cancels its own padding in
   BuildsPage.css, and its bars sit in the main column's 28 px like the other pages' (p9-accessibility, G10). */
export function mainClassOf(page: Page): string {
  if (page === 'workspace') return 'app-main app-main--flush';
  return 'app-main';
}

export function App() {
  // Main appends #gallery to the URL only under `pnpm dev` or with HARNESS_GALLERY=1.
  const showGallery = window.location.hash === '#gallery';
  const [version, setVersion] = useState<string>('loading');
  // The page starts at Projects, the first page (D50).
  const [page, setPage] = useState<Page>('projects');
  const [projectsView, setProjectsView] = useState<ProjectsView>('projects');
  // The Workspace's breadcrumb, reported by the page: its project's name and location (Design §2).
  const [workspaceLocation, setWorkspaceLocation] = useState<readonly string[]>(['Workspace']);
  // The Models page's last crumb while its wizard or step 3 is open (p8-test-and-assign, design Models2Add and Models3Test).
  const [modelsCrumb, setModelsCrumb] = useState<string | null>(null);
  // The feature the Workspace has selected, which the Builds page shows (p7-tasks-panel, G2); null with none.
  const [buildTarget, setBuildTarget] = useState<BuildsTarget | null>(null);
  // The last command sent to the Workspace (the shortcuts, Design §7).
  const [command, setCommand] = useState<WorkspaceCommand | null>(null);
  // The model state (G6, G7): app-wide, and the rows of the project in view. Null until the first answer arrives.
  const [modelState, setModelState] = useState<ModelState | null>(null);
  // The project the Workspace shows (reported by the Workspace); its rows are read for it.
  const [projectId, setProjectId] = useState<string | null>(null);

  // Read again on mount, on each change of the project, on each models change and on each projects change, so the banner
  // The budget warnings (p9-usage-page-and-budgets, G8): read at start and pushed on each change. A read that a push has
  // overtaken is dropped, so an older answer never replaces a newer one. The bar's dismiss is kept here until restart.
  const [usageWarnings, setUsageWarnings] = useState<BudgetWarning[]>([]);
  const [usageSeen, setUsageSeen] = useState<ReadonlySet<string>>(() => new Set());
  const [modelsTab, setModelsTab] = useState<ModelsTab>('providers');
  // The app update (p9-auto-update, AC6): the snapshot is read at start and followed on each change. Dismiss keeps the
  // version it was pressed for, so the bar stays hidden until a newer version is offered.
  const updateSnapshot = useUpdateSnapshot();
  const [updateDismissed, setUpdateDismissed] = useState<string | null>(null);
  const updateBar = updateSnapshot === null ? null : barOf(updateSnapshot, updateDismissed);
  // The menu's Check for updates (AC7): its result shows in the status line below the bar.
  const menuCheck = useUpdateCheck(updateSnapshot);
  useEffect(() => {
    const gate = createLatestGate();
    const read = gate.next();
    window.harness.usage.warnings().then(
      (warnings) => {
        if (gate.isLatest(read)) {
          setUsageWarnings(warnings);
          setUsageSeen((prev) => seenKeptFor(prev, warnings));
        }
      },
      () => undefined,
    );
    return window.harness.usage.onWarningsChanged((warnings) => {
      gate.next();
      setUsageWarnings(warnings);
      setUsageSeen((prev) => seenKeptFor(prev, warnings));
    });
  }, []);

  // and the rows follow the store live (G7). A failed read reads as no connected model.
  useEffect(() => {
    let active = true;
    function read() {
      window.harness.sessions.modelState(projectId).then(
        (state) => {
          if (active) setModelState(state);
        },
        () => {
          if (active) setModelState({ connected: false, project: null });
        },
      );
    }
    read();
    const offModels = window.harness.models.onChanged(() => read());
    const offProjects = window.harness.projects.onChanged(() => read());
    return () => {
      active = false;
      offModels();
      offProjects();
    };
  }, [projectId]);

  // The Builds page's start is refused while the writer or the reviewer has no model (G7).
  const buildRefused =
    modelReasonOf(jobRowOf(projectOf(modelState), 'writer')) !== null ||
    modelReasonOf(jobRowOf(projectOf(modelState), 'reviewer')) !== null;

  useEffect(() => {
    let active = true;
    window.harness
      .getVersion()
      .then((v) => {
        if (active) setVersion(v);
      })
      .catch(() => {
        if (active) setVersion('unavailable');
      });
    return () => {
      active = false;
    };
  }, []);

  // A page change can take the focus away (the Workspace is hidden, not removed, and its rail and sidebar buttons go with it).
  // After the new page has drawn, the focus stays where it is if that element still shows; otherwise it goes to the main
  // area (p9-accessibility, G2). This effect runs after the child effects, so a control that focuses itself on mount wins.
  // The first run is the app's start, which leaves the focus alone.
  const mainRef = useRef<HTMLElement>(null);
  const shownRef = useRef<string | null>(null);
  useEffect(() => {
    const shown = `${page}/${projectsView}`;
    const previous = shownRef.current;
    shownRef.current = shown;
    if (previous === null || previous === shown) return;
    const active = document.activeElement;
    if (active !== null && active !== document.body && active.checkVisibility()) return;
    mainRef.current?.focus();
  }, [page, projectsView]);

  // The action menu (p9-accessibility, G3) is open. A ref so the one window listener reads the current value.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuOpenRef = useRef(false);
  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  // One keydown listener on the window (Design §7). Ctrl, or Cmd on macOS, with no Alt or Shift: P opens the
  // project switcher, N starts a New feature. Both switch to the Workspace from any page. A key pressed in a text
  // field still works, since both combinations type nothing. Ctrl/Cmd+K opens the action menu (G3); in its own menu it
  // closes it. None of the three acts while a modal dialog or the reader is open (G4).
  useEffect(() => {
    const modifier = window.harness.platform === 'darwin' ? 'metaKey' : 'ctrlKey';
    function onKeyDown(event: KeyboardEvent) {
      if (!event[modifier] || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key !== 'p' && key !== 'n' && key !== 'k') return;
      if (key === 'k') {
        // K toggles the menu. While another modal is open (not the menu), it does nothing. A menu the state still shows as
        // open, with no dialog open, is not in the way: K opens it again.
        if (modalIsOpen() && !menuOpenRef.current) return;
        event.preventDefault();
        setMenuOpen(!(menuOpenRef.current && modalIsOpen()));
        return;
      }
      if (modalIsOpen()) return;
      event.preventDefault();
      setPage('workspace');
      setCommand(key === 'p' ? { kind: 'switcher' } : { kind: 'new-feature' });
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /**
   * Runs an action-menu entry with the functions the app already has (G3). The menu closes first; the entry runs after it, so
   * the target's own focus (the switcher's list, the New feature screen) wins.
   */
  function runEntry(entry: ActionEntry) {
    setMenuOpen(false);
    const run = entry.run;
    switch (run.kind) {
      case 'page':
        if (run.tab !== undefined) setModelsTab(run.tab);
        setPage(run.page);
        return;
      case 'switcher':
        setPage('workspace');
        setCommand({ kind: 'switcher' });
        return;
      case 'new-feature':
        setPage('workspace');
        setCommand({ kind: 'new-feature' });
        return;
      case 'add-project':
        openWizard();
        return;
      case 'export-pilot-report':
        void exportPilotReport();
        return;
      case 'check-updates':
        menuCheck.check();
        return;
      case 'open':
        openWorkspace(run.projectId, run.feature);
        return;
    }
  }

  /** Opens the Add project wizard on the Projects page (Add project in the Workspace). */
  function openWizard() {
    setProjectsView('add');
    setPage('projects');
  }

  /** Opens the Workspace on a project, with the feature selected or the New feature item (Projects, Design §8). */
  function openWorkspace(projectId: string, feature: string | null) {
    setCommand({ kind: 'open', projectId, feature });
    setPage('workspace');
  }

  if (showGallery) {
    return (
      <>
        <TitleBar />
        <Gallery />
      </>
    );
  }

  const location =
    page === 'projects'
      ? projectsView === 'add'
        ? ADD_LOCATION
        : PROJECTS_LOCATION
      : page === 'workspace'
        ? workspaceLocation
        : page === 'builds' && buildTarget !== null
          ? ['Builds', buildTarget.feature]
          : page === 'models' && modelsCrumb !== null
            ? [...PAGE_LOCATION.models, modelsCrumb]
            : PAGE_LOCATION[page];

  // The shell: the title bar, then the left rail and the active page. Projects is the first page (D46). Add project
  // opens the wizard in the Projects page; Cancel or a successful add returns to Projects. The Workspace stays
  // mounted while another page shows, so its selection and its overview survive a page change.
  return (
    <>
      <TitleBar location={location} />
      <div className="app-shell">
        <NavRail current={page} onNavigate={setPage} version={version} />
        <main ref={mainRef} tabIndex={-1} className={mainClassOf(page)}>
          {bannerShown(modelState) ? (
            <NoProvidersBanner onOpenModels={() => setPage('models')} />
          ) : null}
          {barShown(usageWarnings, usageSeen) ? (
            <UsageWarningBar
              warnings={usageWarnings}
              onOpen={() => {
                setModelsTab('usage');
                setPage('models');
              }}
              onDismiss={() => setUsageSeen(seenAfterDismiss(usageWarnings, usageSeen))}
            />
          ) : null}
          {updateBar !== null && updateSnapshot !== null ? (
            <UpdateBar
              view={updateBar}
              notes={updateNotesOf(updateSnapshot.state) ?? ''}
              onDismiss={() => setUpdateDismissed(updateBar.version)}
            />
          ) : null}
          <StatusLine text={menuCheck.status} className="update-status" />
          <div className={page === 'workspace' ? 'app-page' : 'app-page app-page--hidden'}>
            <WorkspaceScreen
              onNavigate={setPage}
              onAddProject={openWizard}
              onLocation={setWorkspaceLocation}
              command={command}
              modelState={modelState}
              onProjectChange={setProjectId}
              onFeatureChange={setBuildTarget}
              onOpenBuilds={(target) => {
                setBuildTarget(target);
                setPage('builds');
              }}
            />
          </div>
          {page === 'builds' ? (
            <BuildsPage
              target={buildTarget}
              noModel={buildRefused}
              modelState={modelState}
              onBackToChat={() => {
                if (buildTarget === null) setPage('workspace');
                else openWorkspace(buildTarget.projectId, buildTarget.feature);
              }}
            />
          ) : null}
          {page === 'models' ? (
            <ModelsPage onCrumb={setModelsCrumb} tab={modelsTab} onTab={setModelsTab} />
          ) : null}
          {page === 'projects' && projectsView === 'add' ? (
            <AddProjectWizard onDone={() => setProjectsView('projects')} />
          ) : null}
          {page === 'projects' && projectsView === 'projects' ? (
            <ProjectsScreen
              onAddProject={() => setProjectsView('add')}
              onOpenWorkspace={openWorkspace}
            />
          ) : null}
        </main>
        <AnnouncerRegion />
        {menuOpen ? (
          <ActionMenu
            projectId={projectId}
            mac={window.harness.platform === 'darwin'}
            onClose={() => setMenuOpen(false)}
            onRun={runEntry}
          />
        ) : null}
      </div>
    </>
  );
}
