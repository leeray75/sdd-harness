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
        →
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
