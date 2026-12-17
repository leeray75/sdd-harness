import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type SyntheticEvent,
} from 'react';
import { actionEntries, filterEntries, type ActionEntry } from '../../shared/action-menu';
import type { ProjectsOverview } from '../../shared/project-overview';
import './ActionMenu.css';

// The action menu (p9-accessibility, G3): a native modal dialog named "Actions", with a search field (a combobox) over a list of
// actions (a listbox). Typing filters the list; the arrows, Home and End move the active option; Enter runs it; a click runs the
// one clicked. Esc, a click outside and Ctrl/Cmd+K (in App) close it. The menu is mounted while it is open: it opens with
// showModal and, when it goes, the focus goes back to the control that had it, unless the entry it ran moved the focus itself
// (the parent runs the entry after the menu is gone, so the target's own focus wins). It reads the projects once when it opens;
// the fixed entries show at once, and the features when that read ends. A failed read leaves the fixed entries.

/** The text when no action matches the search. */
export const NO_MATCH_TEXT = 'No actions match';

export interface ActionMenuProps {
  /** The project the Workspace shows, or null. */
  projectId: string | null;
  /** True on macOS, where the shortcuts are shown with the Command sign. */
  mac: boolean;
  /** Called when the menu closes without an entry: Esc, a click outside, or Ctrl/Cmd+K. */
  onClose: () => void;
  /** Called with the entry to run. The parent closes the menu and runs the entry. */
  onRun: (entry: ActionEntry) => void;
}

export function ActionMenu({ projectId, mac, onClose, onRun }: ActionMenuProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const baseId = useId();
  const inputId = `${baseId}-search`;
  const listId = `${baseId}-list`;
  const optionId = (index: number) => `${baseId}-option-${index}`;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [overview, setOverview] = useState<ProjectsOverview | null>(null);

  // The fixed entries show at once; the features arrive with the read. A failed read leaves them out.
  useEffect(() => {
    let live = true;
    window.harness.projects.list().then(
      (answer) => {
        if (live) setOverview(answer);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  // Open as a native modal, with the focus in the search field. Closing (the menu unmounts) closes the dialog and gives the focus
  // back to the control that had it when the menu opened.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    inputRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      if (opener.current?.isConnected) opener.current.focus();
    };
  }, []);

  const entries = useMemo(
    () => actionEntries({ mac, projectId, overview }),
    [mac, projectId, overview],
  );
  const shown = filterEntries(entries, query);
  const hasOptions = shown.length > 0;
  const current = Math.min(active, Math.max(shown.length - 1, 0));

  // The active option stays in view as the arrows move it.
  useEffect(() => {
    document.getElementById(`${baseId}-option-${current}`)?.scrollIntoView({ block: 'nearest' });
  }, [baseId, current, shown.length]);

  function choose(entry: ActionEntry) {
    onRun(entry);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.altKey) return;
    const last = shown.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActive(Math.min(current + 1, last));
        return;
      case 'ArrowUp':
        event.preventDefault();
        setActive(Math.max(current - 1, 0));
        return;
      case 'Home':
        event.preventDefault();
        setActive(0);
        return;
      case 'End':
        event.preventDefault();
        setActive(Math.max(last, 0));
        return;
      case 'Enter': {
        event.preventDefault();
        const entry = shown[current];
        if (entry !== undefined) choose(entry);
        return;
      }
      default:
        return;
    }
  }

  // A click on the dialog itself (the backdrop, outside the panel) closes the menu, when the press started there too (O15). A
  // press in the search field that is released outside the panel is a text selection, not a click on the backdrop.
  const pressedOnBackdrop = useRef(false);
  function onDialogPress(event: PointerEvent<HTMLDialogElement>) {
    pressedOnBackdrop.current = event.target === dialogRef.current;
  }
  function onDialogClick(event: MouseEvent<HTMLDialogElement>) {
    const started = pressedOnBackdrop.current;
    pressedOnBackdrop.current = false;
    if (started && event.target === dialogRef.current) onClose();
  }

  // Esc is handled by the state, not by the native close: the dialog's own close would close it a moment later, after a new
  // open (Ctrl/Cmd+K pressed at once), and undo that open. So `cancel` is stopped and the parent is told; the parent unmounts
  // the menu, and the cleanup below closes the dialog. The dialog's close event is not listened to.
  function onDialogCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      className="action-menu"
      aria-label="Actions"
      onCancel={onDialogCancel}
      onPointerDown={onDialogPress}
      onClick={onDialogClick}
    >
      <div className="action-menu__panel">
        <label htmlFor={inputId} className="action-menu__label">
          Search actions
        </label>
        <input
          id={inputId}
          ref={inputRef}
          type="text"
          role="combobox"
          className="action-menu__input"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={hasOptions}
          aria-controls={hasOptions ? listId : undefined}
          aria-activedescendant={hasOptions ? optionId(current) : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {/* Its own status region, in the dialog from the opening: the page behind a modal is silent (G5). */}
        <p role="status" className="action-menu__status">
          {hasOptions ? '' : NO_MATCH_TEXT}
        </p>
        {hasOptions ? (
          <ul id={listId} role="listbox" aria-label="Actions" className="action-menu__list">
            {shown.map((entry, index) => (
              <li
                key={entry.id}
                id={optionId(index)}
                role="option"
                aria-selected={index === current}
                className={
                  index === current
                    ? 'action-menu__option action-menu__option--active'
                    : 'action-menu__option'
                }
                onMouseMove={() => {
                  // A move of the pointer, not its mere presence: the arrows scroll the list under a still pointer.
                  if (index !== current) setActive(index);
                }}
                onClick={() => choose(entry)}
              >
                <span className="action-menu__text">{entry.label}</span>
                {entry.shortcut === null ? null : (
                  <kbd className="action-menu__shortcut">{entry.shortcut}</kbd>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </dialog>
  );
}
