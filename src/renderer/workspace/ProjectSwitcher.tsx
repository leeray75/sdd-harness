import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../components/Button';
import {
  ENVIRONMENT_LABELS,
  UNREACHABLE_TEXT,
  type ProjectOverview,
} from '../../shared/project-overview';

// The project switcher at the top of the Workspace sidebar (p5-workspace-shell, Design §6): a trigger button, and a
// popover listbox with the projects, a Reconnect button for an unreachable current project, and All projects.

export interface ProjectSwitcherProps {
  /** Every project, in overview order. */
  projects: readonly ProjectOverview[];
  /** The selected project. */
  current: ProjectOverview;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (projectId: string) => void;
  /** Reconnects the current project (the gesture-checked action, called from the click). */
  onReconnect: () => void;
  /** A reconnect is running: the Reconnect button shows its spinner (p9-states, G5). */
  reconnecting?: boolean;
  /** Opens the Projects page. */
  onAllProjects: () => void;
}

/** The first letter of a name, upper-cased, for the project tile. */
function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase();
}

export function ProjectSwitcher({
  projects,
  current,
  open,
  onOpenChange,
  onPick,
  onReconnect,
  reconnecting = false,
  onAllProjects,
}: ProjectSwitcherProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // A click outside closes the popover and gives focus back to the trigger. It listens for the click, not the
  // mousedown: the browser moves focus to the clicked element after mousedown, which would take the focus back.
  useEffect(() => {
    if (!open) return;
    function isOutside(target: EventTarget | null): boolean {
      return !rootRef.current?.contains(target as Node);
    }
    function onClick(event: MouseEvent) {
      if (isOutside(event.target)) {
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    }
    // A press outside also closes it. A disabled control gets no click event (the New feature start cards are disabled
    // with no model), so the click alone would leave the popover open. The trigger takes focus on the next task, after
    // the browser has moved focus for the press.
    function onPointerDown(event: PointerEvent) {
      if (isOutside(event.target)) {
        onOpenChange(false);
        window.setTimeout(() => triggerRef.current?.focus(), 0);
      }
    }
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open, onOpenChange]);

  /** Closes the popover and gives focus back to the trigger (Esc, and after a pick). */
  function close() {
    onOpenChange(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="ws-switcher" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="ws-switcher__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        <span className="ws-switcher__tile" aria-hidden="true">
          {initialOf(current.name)}
        </span>
        <span className="ws-switcher__text">
          <span className="ws-switcher__name">{current.name}</span>
          <span className="ws-switcher__env">{ENVIRONMENT_LABELS[current.kind]}</span>
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M3 4.5L6 7.5L9 4.5M3 7.5L6 10.5L9 7.5" />
        </svg>
      </button>
      {open ? (
        <SwitcherPopover
          projects={projects}
          current={current}
          onPick={(projectId) => {
            onPick(projectId);
            close();
          }}
          onClose={close}
          onReconnect={onReconnect}
          reconnecting={reconnecting}
          onAllProjects={() => {
            onOpenChange(false);
            onAllProjects();
          }}
        />
      ) : null}
    </div>
  );
}

interface SwitcherPopoverProps {
  projects: readonly ProjectOverview[];
  current: ProjectOverview;
  onPick: (projectId: string) => void;
  onClose: () => void;
  onReconnect: () => void;
  reconnecting: boolean;
  onAllProjects: () => void;
}

/**
 * The popover. It mounts when the switcher opens, so its active option starts at the current project, and the listbox
 * takes focus on mount.
 */
function SwitcherPopover({
  projects,
  current,
  onPick,
  onClose,
  onReconnect,
  reconnecting,
  onAllProjects,
}: SwitcherPopoverProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const currentIndex = Math.max(
    0,
    projects.findIndex((project) => project.id === current.id),
  );
  const [active, setActive] = useState(currentIndex);

  useEffect(() => {
    listRef.current?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = projects.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        setActive((index) => Math.min(index + 1, last));
        break;
      case 'ArrowUp':
        setActive((index) => Math.max(index - 1, 0));
        break;
      case 'Home':
        setActive(0);
        break;
      case 'End':
        setActive(last);
        break;
      case 'Enter': {
        const chosen = projects[active];
        if (chosen !== undefined) onPick(chosen.id);
        break;
      }
      case 'Escape':
        onClose();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  const optionId = (index: number) => `${listId}-option-${index}`;
  const hasActive = projects[active] !== undefined;
  const currentUnreachable = current.state === 'unreachable';

  return (
    <div className="ws-switcher__popover">
      <div
        ref={listRef}
        id={listId}
        role="listbox"
        tabIndex={-1}
        aria-label="Projects"
        aria-activedescendant={hasActive ? optionId(active) : undefined}
        className="ws-switcher__list"
        onKeyDown={onKeyDown}
      >
        {projects.map((project, index) => (
          <div
            key={project.id}
            id={optionId(index)}
            role="option"
            aria-selected={project.id === current.id}
            className={
              index === active
                ? 'ws-switcher__option ws-switcher__option--active'
                : 'ws-switcher__option'
            }
            onMouseEnter={() => setActive(index)}
            onClick={() => onPick(project.id)}
          >
            <span className="ws-switcher__option-name">{project.name}</span>
            <span className="ws-switcher__option-env">{ENVIRONMENT_LABELS[project.kind]}</span>
            {project.state === 'unreachable' ? (
              <span className="ws-switcher__option-unreachable">{UNREACHABLE_TEXT}</span>
            ) : null}
          </div>
        ))}
      </div>
      <div className="ws-switcher__foot">
        {currentUnreachable ? (
          <Button variant="secondary" size="small" busy={reconnecting} onClick={onReconnect}>
            Reconnect
          </Button>
        ) : null}
        <Button variant="ghost" size="small" onClick={onAllProjects}>
          All projects
        </Button>
      </div>
    </div>
  );
}
