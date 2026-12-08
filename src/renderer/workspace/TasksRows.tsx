import { useState, type ReactNode } from 'react';
import type { BuildTaskRow, BuildTasks, TaskState } from '../../shared/build-tasks';
import './TasksRows.css';

// The Tasks panel (p7-tasks-panel, F5, design-notes §6 "Tasks panel"): the count "n of m done", a green progress bar, the
// All / Open switch (Open hides the done rows) and one row per task, drawn from buildTasksOf (src/shared/build-tasks.ts). It
// is shared by the Builds page's side panel and the Workspace's Tasks tab. Each row has its id in mono and a text label or
// chip for its state, so the state is never colour alone. The spinner of a Now row stops under prefers-reduced-motion. The
// switch is kept in this component's memory and is not saved.

/** The text of each state: the visible chip, or, for the states without one, the label a screen reader reads. */
export const TASK_STATE_TEXT: Readonly<Record<TaskState, string>> = {
  done: 'Done',
  now: 'Now',
  paused: 'Paused',
  issue: 'Issue left',
  proposed: 'Proposed',
  todo: 'To do',
};

/** The footnote under the rows (the design's words). */
export const TASKS_FOOTNOTE = 'From tasks.md · ticks off as the reviewer confirms each task.';

export interface TasksRowsProps {
  tasks: BuildTasks;
  /** Draws the "Tasks" heading above the count (the Builds page); the Workspace's tab has its own name and leaves it out. */
  heading?: boolean;
}

/** The icon in a row's circle. Its shape, with the label, tells the state apart from the others. */
function Mark({ state }: { state: TaskState }): ReactNode {
  if (state === 'done') {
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
  if (state === 'now') {
    return (
      <svg
        className="task-row__spinner"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M21 12a9 9 0 1 1-6.2-8.6" />
      </svg>
    );
  }
  if (state === 'paused') {
    return (
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M9 6v12M15 6v12" />
      </svg>
    );
  }
  if (state === 'issue') {
    return (
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 7v6M12 17v.5" />
      </svg>
    );
  }
  if (state === 'proposed') {
    return (
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 6v12M6 12h12" />
      </svg>
    );
  }
  return null;
}

/** The chip or the text on the right of a row, for its state. */
function sideOf(row: BuildTaskRow, issuesLeft: number): ReactNode {
  switch (row.state) {
    case 'done':
      return row.confirmedBy === null ? null : (
        <span className="task-row__meta">{row.confirmedBy}</span>
      );
    case 'now':
      return <span className="task-row__chip task-row__chip--accent">{TASK_STATE_TEXT.now}</span>;
    case 'paused':
      return <span className="task-row__chip task-row__chip--amber">{TASK_STATE_TEXT.paused}</span>;
    case 'issue':
      return (
        <span className="task-row__chip task-row__chip--amber">
          {issuesLeft === 1 ? '1 issue left' : `${issuesLeft} issues left`}
        </span>
      );
    case 'proposed':
      return (
        <span className="task-row__chip task-row__chip--accent">{TASK_STATE_TEXT.proposed}</span>
      );
    case 'todo':
      return row.upNext ? <span className="task-row__meta">up next</span> : null;
  }
}

function TaskItem({ row, issuesLeft }: { row: BuildTaskRow; issuesLeft: number }): ReactNode {
  const hiddenLabel = row.state === 'done' || row.state === 'todo';
  return (
    <li
      className={`task-row task-row--${row.state}`}
      aria-current={row.state === 'now' ? 'step' : undefined}
    >
      <div className="task-row__line">
        <span className="task-row__mark" aria-hidden="true">
          <Mark state={row.state} />
        </span>
        {hiddenLabel ? <span className="sr-only">{TASK_STATE_TEXT[row.state]}</span> : null}
        {row.id === '' ? null : <span className="task-row__id">{row.id}</span>}
        <span className="task-row__title">{row.title}</span>
        {sideOf(row, issuesLeft)}
      </div>
      {row.note === null ? null : <p className="task-row__note">{row.note}</p>}
    </li>
  );
}

export function TasksRows({ tasks, heading = false }: TasksRowsProps): ReactNode {
  // All shows every row; Open hides the done rows. The choice is the component's, and is not saved.
  const [openOnly, setOpenOnly] = useState(false);
  const percent = tasks.total === 0 ? 0 : Math.round((tasks.done / tasks.total) * 100);
  const countText = `${tasks.done} of ${tasks.total} done`;
  return (
    <div className="tasks-rows">
      <div className="tasks-rows__head">
        {heading ? <h2 className="tasks-rows__heading">Tasks</h2> : null}
        <span className="tasks-rows__count">{countText}</span>
        <span className="tasks-rows__spacer" />
        <div role="group" aria-label="Show" className="tasks-rows__switch">
          <button
            type="button"
            className="tasks-rows__choice"
            aria-pressed={!openOnly}
            onClick={() => setOpenOnly(false)}
          >
            All
          </button>
          <button
            type="button"
            className="tasks-rows__choice"
            aria-pressed={openOnly}
            onClick={() => setOpenOnly(true)}
          >
            Open
          </button>
        </div>
      </div>
      <div
        role="progressbar"
        aria-label="Tasks done"
        aria-valuemin={0}
        aria-valuemax={tasks.total}
        aria-valuenow={tasks.done}
        aria-valuetext={countText}
        className="tasks-rows__bar"
      >
        <span className="tasks-rows__fill" style={{ width: `${percent}%` }} />
      </div>
      <ol className="tasks-rows__list">
        {tasks.rows.map((row, index) =>
          openOnly && row.state === 'done' ? null : (
            <TaskItem key={index} row={row} issuesLeft={tasks.issuesLeft} />
          ),
        )}
      </ol>
      <p className="tasks-rows__foot">{TASKS_FOOTNOTE}</p>
    </div>
  );
}
