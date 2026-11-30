import type { ReactNode } from 'react';

export interface NextBarProps {
  /** The bold line, for example "Next: choose the folder". */
  title: string;
  /** The line under it, when the step has one. */
  text?: string;
  /** The buttons of the step, and the reason a primary action is disabled, when there is one. */
  children: ReactNode;
}

/** The Next bar at the foot of each step (Design §3). Its actions are real buttons passed in as children. */
export function NextBar({ title, text, children }: NextBarProps) {
  return (
    <div role="region" aria-label="Next action" className="add-next">
      <span className="add-next__icon" aria-hidden="true">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
      <span className="add-next__text">
        <span className="add-next__kicker">Next</span>
        <span className="add-next__title">{title}</span>
        {text === undefined ? null : <span className="add-next__line">{text}</span>}
      </span>
      <span className="add-next__actions">{children}</span>
    </div>
  );
}
