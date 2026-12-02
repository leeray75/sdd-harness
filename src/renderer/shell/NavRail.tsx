import type { ReactNode } from 'react';
import './NavRail.css';

// The app's left rail (D50, p5-workspace-shell). Four real buttons, all enabled, in the order Workspace, Builds,
// Projects, Models. The current page's button has aria-current="page". The rail shows on every page except the
// Workspace at 1024 px and wider, where the Workspace sidebar takes its place (Shell.css, WorkspaceScreen.css).

/** The four pages of the app (D50). */
export type Page = 'workspace' | 'builds' | 'projects' | 'models';

interface RailItem {
  id: Page;
  label: string;
  icon: ReactNode;
}

const ITEMS: readonly RailItem[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    icon: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  },
  {
    id: 'builds',
    label: 'Builds',
    icon: (
      <>
        <path d="M4 7h16M4 12h10M4 17h6" />
        <path d="M16 14l4 3-4 3z" />
      </>
    ),
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  },
  {
    id: 'models',
    label: 'Models',
    icon: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </>
    ),
  },
];

function RailButton({
  item,
  current,
  onNavigate,
}: {
  item: RailItem;
  current: boolean;
  onNavigate: (page: Page) => void;
}) {
  return (
    <button
      type="button"
      className={current ? 'nav-rail__item nav-rail__item--current' : 'nav-rail__item'}
      aria-current={current ? 'page' : undefined}
      onClick={() => onNavigate(item.id)}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        {item.icon}
      </svg>
      <span>{item.label}</span>
    </button>
  );
}

export interface NavRailProps {
  /** The page shown now; its button is the current one. */
  current: Page;
  /** Called with the page a button names. */
  onNavigate: (page: Page) => void;
  /** The app version, shown muted at the foot of the rail. */
  version: string;
}

export function NavRail({ current, onNavigate, version }: NavRailProps) {
  // On the Workspace the rail is hidden at 1024 px and wider, where the sidebar takes its place (NavRail.css).
  const className = current === 'workspace' ? 'nav-rail nav-rail--workspace' : 'nav-rail';
  return (
    <nav aria-label="Main" className={className}>
      {ITEMS.map((item) => (
        <RailButton
          key={item.id}
          item={item}
          current={item.id === current}
          onNavigate={onNavigate}
        />
      ))}
      <span className="nav-rail__version">
        <span data-testid="app-version">{version}</span>
      </span>
    </nav>
  );
}
