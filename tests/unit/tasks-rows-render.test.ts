// The Tasks panel's rows (p7-tasks-panel, AC2, AC5, AC6), rendered to static markup: one row of each of the six states with
// its label, the count, the progressbar values, the All / Open group with aria-pressed, and the footnote. The renderer has no
// DOM test environment, so these checks read the markup.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TASKS_FOOTNOTE, TasksRows } from '../../src/renderer/workspace/TasksRows';
import type { BuildTaskRow, BuildTasks } from '../../src/shared/build-tasks';

function row(overrides: Partial<BuildTaskRow> & Pick<BuildTaskRow, 'id' | 'state'>): BuildTaskRow {
  return {
    title: `Title of ${overrides.id}`,
    confirmedBy: null,
    note: null,
    upNext: false,
    ...overrides,
  };
}

const TASKS: BuildTasks = {
  rows: [
    row({ id: 'T1', state: 'done', confirmedBy: 'round 1' }),
    row({ id: 'T2', state: 'now', note: 'Writer is writing code' }),
    row({ id: 'T3', state: 'paused', note: 'Paused by you' }),
    row({ id: 'T4', state: 'issue', note: 'F1: problem F1' }),
    row({ id: 'T5', state: 'todo', upNext: true }),
    row({ id: '', title: 'Add a guard', state: 'proposed' }),
  ],
  done: 1,
  total: 5,
  rounds: { current: 1, limit: 3 },
  specVersion: 2,
  issuesLeft: 1,
};

function render(tasks: BuildTasks, heading = false): string {
  return renderToStaticMarkup(createElement(TasksRows, { tasks, heading }));
}

describe('TasksRows (Design §6, Tasks panel)', () => {
  it('draws one row of each state, with its id and its text label or chip', () => {
    const markup = render(TASKS);
    expect(markup).toContain('task-row--done');
    expect(markup).toContain('task-row--now');
    expect(markup).toContain('task-row--paused');
    expect(markup).toContain('task-row--issue');
    expect(markup).toContain('task-row--proposed');
    expect(markup).toContain('task-row--todo');
    expect(markup).toContain('>Now<');
    expect(markup).toContain('>Paused<');
    expect(markup).toContain('>1 issue left<');
    expect(markup).toContain('>Proposed<');
    expect(markup).toContain('>up next<');
    expect(markup).toContain('>T1<');
    expect(markup).toContain('>round 1<');
    expect(markup).toContain('Writer is writing code');
    expect(markup).toContain('Paused by you');
    expect(markup).toContain('F1: problem F1');
    expect(markup).toContain('Add a guard');
  });

  it('says the count, and fills the progress bar as a progressbar with its values', () => {
    const markup = render(TASKS);
    expect(markup).toContain('1 of 5 done');
    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-valuemax="5"');
    expect(markup).toContain('aria-valuenow="1"');
    expect(markup).toContain('width:20%');
  });

  it('draws the All / Open switch as a labelled group of two toggle buttons, All pressed at first', () => {
    const markup = render(TASKS);
    expect(markup).toContain('role="group" aria-label="Show"');
    expect(markup).toMatch(/aria-pressed="true"[^>]*>All</);
    expect(markup).toMatch(/aria-pressed="false"[^>]*>Open</);
    expect(markup.match(/<button/g)).toHaveLength(2);
  });

  it('ends with the footnote, and shows the heading only when asked for it', () => {
    expect(render(TASKS)).toContain(TASKS_FOOTNOTE);
    expect(render(TASKS)).not.toContain('<h2');
    expect(render(TASKS, true)).toContain('>Tasks</h2>');
  });

  it('gives a text label to the states without a chip, for screen readers', () => {
    const markup = render(TASKS);
    expect(markup).toContain('class="sr-only">Done<');
    expect(markup).toContain('class="sr-only">To do<');
  });

  it('never draws a spinner outside a Now row', () => {
    const markup = render({ ...TASKS, rows: [row({ id: 'T1', state: 'todo' })] });
    expect(markup).not.toContain('task-row__spinner');
  });
});
