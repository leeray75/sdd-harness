import type { ReactNode } from 'react';
import type { TaskRow } from '../../shared/documents-pane';

// The Tasks tab's rows (p6-documents-pane, Design §5): the count "n of m done", a green progress bar, and one row per
// top-level task of tasks.md. A done row has a check and a struck title; a to-do row an open ring; the first to-do row also
// says "up next". Each row starts with its id in mono. The build states of phase 7 are not shown here (the spec's non-goals).

export interface TasksRowsProps {
  rows: readonly TaskRow[];
  /** The index of the first open row, or -1. */
  next: number;
  done: number;
  total: number;
}

function Check(): ReactNode {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

export function TasksRows({ rows, next, done, total }: TasksRowsProps): ReactNode {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="docs-tasks">
      <div className="docs-tasks__summary">
        <span className="docs-tasks__count">{`${done} of ${total} done`}</span>
        <div
          role="progressbar"
          aria-label="Tasks done"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          className="docs-tasks__bar"
        >
          <span className="docs-tasks__fill" style={{ width: `${percent}%` }} />
        </div>
      </div>
      <ul className="docs-tasks__rows">
        {rows.map((row, index) => (
          <li
            key={index}
            className={`docs-task${row.done ? ' docs-task--done' : ' docs-task--open'}`}
          >
            <span className="docs-task__mark" aria-hidden="true">
              {row.done ? <Check /> : null}
            </span>
            {row.id === '' ? null : <span className="docs-task__id">{row.id}</span>}
            <span className="docs-task__title">{row.title}</span>
            {index === next ? <span className="docs-task__next">up next</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
