import { useEffect, useState } from 'react';
import { Gallery } from './Gallery';
import { AddProjectWizard } from './projects/add/AddProjectWizard';
import { ProjectsScreen } from './projects/ProjectsScreen';
import { NavRail } from './shell/NavRail';
import { TitleBar } from './TitleBar';
import './shell/Shell.css';

/** The screens of the shell. The wizard is a view of the Projects home, not a route (p4-add-project-wizard). */
type View = 'projects' | 'add';

/** The breadcrumb of the Projects home, shown in the title bar (p4-projects-design-match). */
const PROJECTS_LOCATION = ['Projects'] as const;

/** The breadcrumb of the wizard, shown in the title bar while it is open. */
const ADD_LOCATION = ['Projects', 'Add project'] as const;

export function App() {
  // Main appends #gallery to the URL only under `pnpm dev` or with HARNESS_GALLERY=1.
  const showGallery = window.location.hash === '#gallery';
  const [version, setVersion] = useState<string>('loading');
  const [view, setView] = useState<View>('projects');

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

  if (showGallery) {
    return (
      <>
        <TitleBar />
        <Gallery />
      </>
    );
  }

  // The shell: the title bar, then the left rail and the active screen. Projects is the home page (D46). Add project
  // opens the wizard in the same place; Cancel or a successful add returns to Projects.
  return (
    <>
      <TitleBar location={view === 'add' ? ADD_LOCATION : PROJECTS_LOCATION} />
      <div className="app-shell">
        <NavRail version={version} />
        <main className="app-main">
          {view === 'add' ? (
            <AddProjectWizard onDone={() => setView('projects')} />
          ) : (
            <ProjectsScreen onAddProject={() => setView('add')} />
          )}
        </main>
      </div>
    </>
  );
}
