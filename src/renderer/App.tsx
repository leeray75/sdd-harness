import { useEffect, useState } from 'react';
import { Gallery } from './Gallery';
import { AddProjectWizard } from './projects/add/AddProjectWizard';
import { ProjectsScreen } from './projects/ProjectsScreen';
import { BuildsPage, type BuildsTarget } from './builds/BuildsPage';
import { NavRail, type Page } from './shell/NavRail';
import { NoProvidersBanner } from './shell/NoProvidersBanner';
import { ModelsPage } from './models/ModelsPage';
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
  // Whether a chat model is connected (D52). Read once; null until the answer arrives. A failed read reads as none.
  const [modelConfigured, setModelConfigured] = useState<boolean | null>(null);
  // The model's name, for the Who does what card (D59). Null when none is connected or the read failed.
  const [modelName, setModelName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    window.harness.sessions.modelState().then(
      (state) => {
        if (active) {
          setModelConfigured(state.configured);
          setModelName(state.model);
        }
      },
      () => {
        if (active) setModelConfigured(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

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

  // One keydown listener on the window (Design §7). Ctrl, or Cmd on macOS, with no Alt or Shift: P opens the
  // project switcher, N starts a New feature. Both switch to the Workspace from any page. A key pressed in a text
  // field still works, since both combinations type nothing.
  useEffect(() => {
    const modifier = window.harness.platform === 'darwin' ? 'metaKey' : 'ctrlKey';
    function onKeyDown(event: KeyboardEvent) {
      if (!event[modifier] || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key !== 'p' && key !== 'n') return;
      event.preventDefault();
      setPage('workspace');
      setCommand(key === 'p' ? { kind: 'switcher' } : { kind: 'new-feature' });
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
        <main className={page === 'workspace' ? 'app-main app-main--flush' : 'app-main'}>
          {modelConfigured === false ? (
            <NoProvidersBanner onOpenModels={() => setPage('models')} />
          ) : null}
          <div className={page === 'workspace' ? 'app-page' : 'app-page app-page--hidden'}>
            <WorkspaceScreen
              onNavigate={setPage}
              onAddProject={openWizard}
              onLocation={setWorkspaceLocation}
              command={command}
              noModel={modelConfigured === false}
              modelName={modelName}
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
              noModel={modelConfigured === false}
              onBackToChat={() => {
                if (buildTarget === null) setPage('workspace');
                else openWorkspace(buildTarget.projectId, buildTarget.feature);
              }}
            />
          ) : null}
          {page === 'models' ? <ModelsPage onCrumb={setModelsCrumb} /> : null}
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
      </div>
    </>
  );
}
