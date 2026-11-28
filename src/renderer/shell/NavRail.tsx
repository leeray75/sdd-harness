import { useId, type ReactNode } from 'react';
import './NavRail.css';

// The app's left rail (p4-projects-screen, D46). Real buttons. Projects is the current page; the other three
// come in later phases, so they are disabled with the reason as their title and a screen-reader description.

interface RailItem {
  id: 'workspace' | 'builds' | 'projects' | 'models';
  label: string;
  icon: ReactNode;
  current: boolean;
}

const ITEMS: readonly RailItem[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    current: false,
    icon: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  },
  {
    id: 'builds',
    label: 'Builds',
    current: false,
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
    current: true,
    icon: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  },
  {
    id: 'models',
    label: 'Models',
    current: false,
    icon: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </>
    ),
  },
];

const LATER = 'Comes in a later phase';

function RailButton({ item }: { item: RailItem }) {
  const descriptionId = useId();
  const icon = (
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
  );
  if (item.current) {
    return (
      <button type="button" className="nav-rail__item nav-rail__item--current" aria-current="page">
        {icon}
        <span>{item.label}</span>
      </button>
    );
  }
  return (
    <>
      <button
        type="button"
        className="nav-rail__item"
        disabled
        title={LATER}
        aria-describedby={descriptionId}
      >
        {icon}
        <span>{item.label}</span>
      </button>
      <span id={descriptionId} className="sr-only">
        {LATER}
      </span>
    </>
  );
}

export interface NavRailProps {
  /** The app version, shown muted at the foot of the rail. */
  version: string;
}

export function NavRail({ version }: NavRailProps) {
  return (
    <nav aria-label="Main" className="nav-rail">
      {ITEMS.map((item) => (
        <RailButton key={item.id} item={item} />
      ))}
      <span className="nav-rail__version">
        <span data-testid="app-version">{version}</span>
      </span>
    </nav>
  );
}
