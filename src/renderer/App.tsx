import { useEffect, useState } from 'react';
import { Gallery } from './Gallery';
import { ProjectsScreen } from './projects/ProjectsScreen';
import { NavRail } from './shell/NavRail';
import { TitleBar } from './TitleBar';
import './shell/Shell.css';

export function App() {
  // Main appends #gallery to the URL only under `pnpm dev` or with HARNESS_GALLERY=1.
  const showGallery = window.location.hash === '#gallery';
  const [version, setVersion] = useState<string>('loading');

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

  // The shell: the title bar, then the left rail and the active screen. Projects is the home page (D46).
  return (
    <>
      <TitleBar />
      <div className="app-shell">
        <NavRail version={version} />
        <main className="app-main">
          <ProjectsScreen />
        </main>
      </div>
    </>
  );
}
