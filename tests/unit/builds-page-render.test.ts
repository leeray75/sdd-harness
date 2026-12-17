// The Builds page (p7-tasks-panel, AC1, AC2, AC6), rendered to static markup: the empty states, the header with its chips,
// the stage stepper, the Build ledger button, the Tasks panel and the facts. The container's effects (the reads and the
// pushes) are not run here; the e2e covers them.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BUILDS_TEXTS,
  BuildsView,
  buildsFactsOf,
  buildsTitleOf,
  type BuildsViewProps,
} from '../../src/renderer/builds/BuildsPage';
import { buildMainOf } from '../../src/shared/build-main';
import type { BuildTasks } from '../../src/shared/build-tasks';
import { DOC_TEXTS } from '../../src/shared/documents-pane';

const TASKS: BuildTasks = {
  rows: [
    { id: 'T1', title: 'First', state: 'done', confirmedBy: 'round 1', note: null, upNext: false },
    {
      id: 'T2',
      title: 'Second',
      state: 'now',
      confirmedBy: null,
      note: 'Writer is writing code',
      upNext: false,
    },
    { id: 'T3', title: 'Third', state: 'todo', confirmedBy: null, note: null, upNext: true },
  ],
  done: 1,
  total: 3,
  rounds: { current: 2, limit: 3 },
  specVersion: 2,
  issuesLeft: 0,
};

function viewOf(overrides: Partial<BuildsViewProps> = {}): BuildsViewProps {
  return {
    feature: 'demo',
    node: 'implementing',
    ticket: 'PROJ-482',
    opensIssue: false,
    branch: 'feat/demo',
    tasks: TASKS,
    ledgerText: '# Build ledger: demo\n',
    unreachable: false,
    loaded: true,
    refusal: null,
    ledgerOpen: false,
    onBackToChat: () => undefined,
    onOpenTicket: () => undefined,
    onOpenLedger: () => undefined,
    onCloseLedger: () => undefined,
    ...overrides,
  };
}

function render(props: BuildsViewProps): string {
  return renderToStaticMarkup(createElement(BuildsView, props));
}

describe('the Builds page header (G1)', () => {
  it('has Back to chat, the title, the ticket and branch chips and the stage stepper', () => {
    const markup = render(viewOf());
    expect(markup).toContain(BUILDS_TEXTS.back);
    expect(markup).toContain('<h1 class="builds-page__title">demo · build</h1>');
    expect(markup).toContain('PROJ-482');
    expect(markup).toContain('feat/demo');
    expect(markup).toContain('<ol aria-label="Progress"');
    expect(markup).toMatch(/aria-current="step"[^>]*>.*?Build/s);
  });

  it('shows the Build ledger button only when the ledger exists', () => {
    expect(render(viewOf())).toContain(`>${BUILDS_TEXTS.ledger}<`);
    expect(render(viewOf({ ledgerText: null, tasks: null }))).not.toContain(
      `>${BUILDS_TEXTS.ledger}<`,
    );
  });

  it('shows the refusal of the ticket chip as a status line, and an unreachable project as the red banner (p9-states, G7)', () => {
    const markup = render(
      viewOf({
        refusal: 'The ticket could not be opened.',
        unreachable: true,
        failure: DOC_TEXTS.unreachable,
      }),
    );
    // The refusal is a visible line; the announcer reads it, so the line has no live region of its own (p9 G5).
    expect(markup).not.toContain('role="status"');
    expect(markup).toContain('The ticket could not be opened.');
    expect(markup).toContain('unreachable-banner');
    expect(markup).toContain('>Reconnect</button>');
    expect(markup).not.toContain(DOC_TEXTS.unreachable.replace(/'/g, '&#x27;'));
  });

  it('draws the ticket as a button only when it opens the issue', () => {
    expect(render(viewOf({ opensIssue: true }))).toContain('aria-label="Open PROJ-482 on GitHub"');
    expect(render(viewOf({ opensIssue: false }))).not.toContain('Open PROJ-482 on GitHub');
  });
});

describe('the Builds page body (G3, G6)', () => {
  it('draws the Tasks panel with its heading, the count and the switch', () => {
    const markup = render(viewOf());
    expect(markup).toContain('>Tasks</h2>');
    expect(markup).toContain('1 of 3 done');
    expect(markup).toContain('role="group" aria-label="Show"');
    expect(markup).toContain('task-row--now');
  });

  it('draws the facts: Elapsed and Cost (a dash with no usage), Rounds "n of limit" and Spec "locked · v<n>"', () => {
    const markup = render(viewOf());
    expect(markup).toContain('<dt>Elapsed</dt><dd>—</dd><dt>Cost</dt><dd>—</dd><dt>Rounds</dt>');
    expect(markup).toContain('<dt>Rounds</dt><dd>2 of 3</dd>');
    expect(markup).toContain('<dt>Spec</dt><dd>locked · v2</dd>');
  });

  it('draws the main column (rounds, agents, issues, files) and no placeholder (p7-rounds-agents-issues)', () => {
    const main = buildMainOf({
      ledgerText: '# Build ledger: demo\n',
      changesText: null,
      feature: 'demo',
      lineCounts: null,
    });
    const markup = render(viewOf({ main }));
    expect(markup).toContain('Review rounds');
    expect(markup).toContain('Who is working');
    expect(markup).toContain('Issues found');
    expect(markup).toContain('Files changed');
    expect(markup).not.toContain('are added here');
  });

  it('draws the empty state that points back when there is no ledger', () => {
    const markup = render(viewOf({ ledgerText: null, tasks: null }));
    expect(markup).toContain(BUILDS_TEXTS.noBuild.heading);
    expect(markup).toContain(BUILDS_TEXTS.backToWorkspace);
    expect(markup).not.toContain('builds-page__side');
  });

  it('waits, drawing no body, until the first read has come back', () => {
    const markup = render(viewOf({ loaded: false, tasks: null, ledgerText: null }));
    expect(markup).not.toContain(BUILDS_TEXTS.noBuild.heading);
    expect(markup).not.toContain('builds-page__body');
  });

  it('draws the empty state that points back to the Workspace with no selected feature', () => {
    const markup = render(viewOf({ feature: null, tasks: null, ledgerText: null, branch: null }));
    expect(markup).toContain(BUILDS_TEXTS.noTarget.heading);
    expect(markup).toContain(BUILDS_TEXTS.backToWorkspace);
    expect(markup).not.toContain('<h1');
  });

  it('opens the Build ledger in the reader, titled as the file is', () => {
    const markup = render(viewOf({ ledgerOpen: true }));
    expect(markup).toContain('Build ledger');
    expect(markup).toContain('docs/specs/demo/build-ledger.md');
  });
});

describe('the page helpers', () => {
  it('titles the page "<Feature> · build"', () => {
    expect(buildsTitleOf('logout-button')).toBe('logout-button · build');
  });

  it('reads the facts with a dash for an unknown round or spec version', () => {
    expect(buildsFactsOf(TASKS)).toEqual({ rounds: '2 of 3', spec: 'locked · v2' });
    expect(buildsFactsOf({ ...TASKS, rounds: null, specVersion: null })).toEqual({
      rounds: '—',
      spec: '—',
    });
  });
});
