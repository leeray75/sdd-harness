import { useEffect, useId, useRef, type RefObject } from 'react';
import type { ProjectOverview } from '../../shared/project-overview';
import { menuRules, rulesRule, trackerRule, type MenuItemRule } from './view';
import './ProjectMenu.css';

export interface ProjectMenuProps {
  project: ProjectOverview;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The menu button. Focus returns to it on Escape or a click outside. */
  triggerRef: RefObject<HTMLButtonElement | null>;
  onRules: () => void;
  /** Opens the Connect GitHub Issues dialog for this project (D54). */
  onTracker: () => void;
  onRename: () => void;
  onRemove: () => void;
}

function MenuItem({
  label,
  rule,
  onSelect,
}: {
  label: string;
  rule: MenuItemRule;
  onSelect: () => void;
}) {
  const descriptionId = useId();
  if (!rule.enabled) {
    return (
      <>
        <button
          type="button"
          className="project-menu__item"
          disabled
          title={rule.reason}
          aria-describedby={descriptionId}
        >
          {label}
        </button>
        <span id={descriptionId} className="sr-only">
          {rule.reason}
        </span>
      </>
    );
  }
  return (
    <button type="button" className="project-menu__item" onClick={onSelect}>
      {label}
    </button>
  );
}

/** The card's menu of Rename and Remove. A popover: Escape or a click outside closes it, and focus returns to its button. */
export function ProjectMenu({
  project,
  open,
  onOpenChange,
  triggerRef,
  onRules,
  onTracker,
  onRename,
  onRemove,
}: ProjectMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const rules = menuRules(project);

  useEffect(() => {
    if (!open) return;
    const close = () => {
      onOpenChange(false);
      triggerRef.current?.focus();
    };
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onOpenChange, triggerRef]);

  return (
    <div className="project-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="project-menu__trigger"
        aria-label={`More actions for ${project.name}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => onOpenChange(!open)}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      {open ? (
        <div id={panelId} className="project-menu__panel">
          <MenuItem
            label="Rules…"
            rule={rulesRule(project)}
            onSelect={() => {
              onOpenChange(false);
              onRules();
            }}
          />
          <MenuItem
            label="Tracker…"
            rule={trackerRule(project)}
            onSelect={() => {
              onOpenChange(false);
              onTracker();
            }}
          />
          <MenuItem
            label="Rename"
            rule={rules.rename}
            onSelect={() => {
              onOpenChange(false);
              onRename();
            }}
          />
          <MenuItem
            label="Remove"
            rule={rules.remove}
            onSelect={() => {
              onOpenChange(false);
              onRemove();
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
