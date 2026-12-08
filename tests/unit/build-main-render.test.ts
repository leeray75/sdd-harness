// The Builds page's main column rendered to static markup (p7-rounds-agents-issues, AC1, AC2, AC3, AC5, AC7): each card state,
// the issues table with its header cells, the files flags, and the CSS rules (tokens only, reduced motion, a focus ring).
// The container's effects are not run here; the e2e covers them.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  AgentCards,
  FilesChanged,
  IssuesTable,
  RoundCards,
} from '../../src/renderer/builds/BuildMain';
import { BuildsView, type BuildsViewProps } from '../../src/renderer/builds/BuildsPage';
import { buildsBarHandlers } from '../../src/renderer/builds/builds-bar';
import { CHAT_REASONS } from '../../src/shared/chat-sessions';
import { NextBarView } from '../../src/renderer/workspace/NextBar';
import { buildMainOf, type BuildMain } from '../../src/shared/build-main';
import { nextBarOf } from '../../src/shared/next-bar';
import type { LineCount } from '../../src/shared/bridge';

const LEDGER = `# Build ledger: demo

state: running
revision: 1
resume on approve: no
current round: 2 of 3, in revision 1
phase: reviewing
Writer: Qwen3 Coder 30B · gpu-box    Reviewer: Claude Sonnet 5.5

## Revision 1, round 1 (ISSUES)

Failing criteria: AC6

| Finding | Severity | Location | Implementor decision | Reasoning | Action | Problem |
| --- | --- | --- | --- | --- | --- | --- |
| R1-1 | major | src/realtime/socket.ts:41 | ACCEPT | done | fixed | socket retried once at AC6 |
| R1-2 | minor | tests/auth/logout.test.ts | REJECT | no | none | a \\| b |
`;

const CHANGES = `| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/auth/routes.ts | edited | the route | T1 |
| src/ui/AccountMenu.tsx | edited | the menu | T2 |
| src/gone.ts | created | a file git does not show | T3 |
| src/img.png | created | an image | T4 |
`;

const COUNTS: LineCount[] = [
  { path: 'src/auth/routes.ts', added: 38, removed: 0, binary: false },
  { path: 'src/ui/AccountMenu.tsx', added: 22, removed: 3, binary: false },
  { path: 'src/img.png', added: 0, removed: 0, binary: true },
  { path: 'src/extra.ts', added: 5, removed: 0, binary: false },
];

function mainOf(): BuildMain {
  return buildMainOf({
    ledgerText: LEDGER,
    changesText: CHANGES,
    feature: 'demo',
    lineCounts: COUNTS,
  });
}

describe('the review round cards (AC1)', () => {
  it('draws the finished round, the live round with now and its phase, and the dashed later round', () => {
    const markup = renderToStaticMarkup(createElement(RoundCards, { rounds: mainOf().rounds }));
    expect(markup).toContain('Review rounds');
    expect(markup).toContain('up to 3; the app stops at 3');
    expect(markup).toContain('Found issues · 2 findings');
    expect(markup).toContain('Round 2 · now');
    expect(markup).toContain('reviewing code');
    expect(markup).toContain('build-main__round--live');
    expect(markup).toContain('aria-current="step"');
    expect(markup).toContain('build-main__round--later');
    expect(markup).toContain('Runs only if round 2 finds issues.');
  });
});

describe('the agent cards (AC2)', () => {
  it('draws each job with its model, its status word, its allowed chips and its denied chips', () => {
    const markup = renderToStaticMarkup(createElement(AgentCards, { agents: mainOf().agents }));
    expect(markup).toContain('Writes code');
    expect(markup).toContain('Reviews code');
    expect(markup).toContain('Reads big files');
    expect(markup).toContain('Qwen3 Coder 30B · gpu-box');
    expect(markup).toContain('Claude Sonnet 5.5');
    expect(markup).toContain('not used');
    // The reviewer is checking, the writer is waiting, the reader is idle: each word is text in the chip.
    expect(markup).toContain('>checking<');
    expect(markup).toContain('>waiting<');
    expect(markup).toContain('>idle<');
    expect(markup).toContain('build-main__chip--allowed">read files<');
    expect(markup).toContain('build-main__chip--denied">no edits<');
    expect(markup).toContain('build-main__chip--denied">no network<');
  });

  it('draws the spinner ring only on a live agent, marked as decoration', () => {
    const markup = renderToStaticMarkup(createElement(AgentCards, { agents: mainOf().agents }));
    expect(markup.match(/build-main__ring/g)?.length).toBe(1);
    expect(markup).toContain('<span class="build-main__ring" aria-hidden="true"></span>');
  });
});

describe('the issues table (AC3)', () => {
  it('is a real table with header cells, one row per issue, and the status as text', () => {
    const markup = renderToStaticMarkup(createElement(IssuesTable, { issues: mainOf().issues }));
    expect(markup).toContain('<table');
    expect(markup.match(/<th scope="col">/g)?.length).toBe(4);
    expect(markup).toContain('Issue</th>');
    expect(markup).toContain('Criterion</th>');
    expect(markup).toContain('Where</th>');
    expect(markup).toContain('Status</th>');
    expect(markup).toContain('socket retried once at AC6');
    expect(markup).toContain('>AC6<');
    // R1-1 was accepted and round 2 is live: checking. R1-2 was rejected.
    expect(markup).toContain('build-main__chip--checking">checking<');
    expect(markup).toContain('build-main__chip--rejected">rejected<');
    expect(markup).toContain('>a | b<');
  });

  it('says not recorded for an issue with no problem text, and gives an empty row with no issues', () => {
    const old = buildMainOf({
      ledgerText:
        'state: running\nrevision: 1\ncurrent round: 1 of 3, in revision 1\nphase: implementing\n\n## Revision 1, round 1 (ISSUES)\n\n| Finding | Severity | Location | Implementor decision | Reasoning | Action |\n| --- | --- | --- | --- | --- | --- |\n| R1-1 | major | src/a.ts:3 | ACCEPT | r | a |\n',
      changesText: null,
      feature: 'demo',
      lineCounts: null,
    });
    expect(renderToStaticMarkup(createElement(IssuesTable, { issues: old.issues }))).toContain(
      'not recorded',
    );
    const none = renderToStaticMarkup(createElement(IssuesTable, { issues: [] }));
    expect(none).toContain('No issues found in this revision yet.');
  });
});

describe('the files changed (AC5)', () => {
  it('draws the summary, the counts, the binary row and the flags in words', () => {
    const markup = renderToStaticMarkup(createElement(FilesChanged, { files: mainOf().files }));
    expect(markup).toContain('differs from git');
    expect(markup).toContain('+38');
    expect(markup).toContain('+22');
    expect(markup).toContain('−3');
    expect(markup).toContain('binary');
    expect(markup).toContain('not in git');
    expect(markup).toContain('not in changes.md');
  });

  it('says not checked against git and shows the dash when git gives no counts', () => {
    const unchecked = buildMainOf({
      ledgerText: null,
      changesText: CHANGES,
      feature: 'demo',
      lineCounts: null,
    });
    const markup = renderToStaticMarkup(createElement(FilesChanged, { files: unchecked.files }));
    expect(markup).toContain('not checked against git');
    expect(markup).toContain('>—<');
  });
});

describe('the page Next bar and the Workspace bar for the same input (AC6, G6)', () => {
  const noop = (): void => undefined;
  const noopOutcome = (): Promise<{ ok: true }> => Promise.resolve({ ok: true });

  // The bar's handlers, all no-ops: the markup is what the test compares.
  const handlers = {
    onStop: noopOutcome,
    onApprovePlan: noopOutcome,
    onApproveSpec: noopOutcome,
    onAskForChanges: noop,
    onStartBuild: noopOutcome,
    onNotNow: noop,
    onSeeEverySteps: noop,
    onPause: noopOutcome,
    onContinue: noopOutcome,
    onRevise: noopOutcome,
    onStopBuild: noopOutcome,
    onApproveResult: noopOutcome,
    onMarkDone: noopOutcome,
    onNotYet: noop,
    onCopyTicket: noopOutcome,
    onStartNextFeature: noopOutcome,
    onOpenPullRequest: noopOutcome,
  };

  it('draws the same sentence, explanation and buttons on the page as in the Workspace', () => {
    const bar = nextBarOf({
      screen: 'feature',
      node: 'build-done',
      running: false,
      questionOpen: false,
      hasSession: true,
      readOnly: false,
      noModel: false,
      build: {
        live: true,
        interrupted: false,
        pausedBy: null,
        pauseRequested: false,
        revisionsLeft: 2,
        round: 2,
        limit: 3,
      },
      ship: null,
      pushed: false,
      hasRepo: true,
      buildLive: true,
    });
    const workspace = renderToStaticMarkup(
      createElement(NextBarView, { bar, focusOnAmber: false, ...handlers }),
    );
    const props: BuildsViewProps = {
      feature: 'demo',
      node: 'build-done',
      ticket: '',
      opensIssue: false,
      branch: null,
      tasks: { rows: [], done: 0, total: 0, rounds: null, specVersion: null, issuesLeft: 0 },
      nextBar: createElement(NextBarView, { bar, focusOnAmber: false, ...handlers }),
      ledgerText: '# Build ledger: demo\n',
      unreachable: false,
      loaded: true,
      refusal: null,
      ledgerOpen: false,
      onBackToChat: noop,
      onOpenTicket: noop,
      onOpenLedger: noop,
      onCloseLedger: noop,
    };
    const page = renderToStaticMarkup(createElement(BuildsView, props));
    expect(workspace).toContain(bar.sentence);
    expect(page).toContain(workspace);
  });
});

describe('the Builds page bar handlers: the return-to-chat buttons (G6, revision 1)', () => {
  it('sends Ask for changes, Start next feature, Not now and Not yet back to the chat', async () => {
    let back = 0;
    let ledger = 0;
    const handlers = buildsBarHandlers({
      target: null,
      commitMessage: null,
      onBackToChat: () => {
        back += 1;
      },
      onOpenLedger: () => {
        ledger += 1;
      },
    });
    handlers.onAskForChanges();
    handlers.onNotNow();
    handlers.onNotYet();
    expect(back).toBe(3);
    expect(await handlers.onStartNextFeature()).toEqual({ ok: true });
    expect(back).toBe(4);
    handlers.onSeeEverySteps();
    expect(ledger).toBe(1);
    expect(back).toBe(4);
  });

  it('refuses an action that needs a feature when none is in view, without calling the app', async () => {
    const handlers = buildsBarHandlers({
      target: null,
      commitMessage: null,
      onBackToChat: () => undefined,
      onOpenLedger: () => undefined,
    });
    expect(await handlers.onMarkDone()).toEqual({ ok: false, reason: CHAT_REASONS.request });
  });
});

describe('the page with its main column and its Next bar (G6)', () => {
  it('draws the main column, and the Next bar it is given below it', () => {
    const props: BuildsViewProps = {
      feature: 'demo',
      node: 'reviewing',
      ticket: '',
      opensIssue: false,
      branch: 'feat/demo',
      tasks: { rows: [], done: 0, total: 0, rounds: null, specVersion: null, issuesLeft: 0 },
      main: mainOf(),
      nextBar: createElement('div', { 'data-testid': 'page-next-bar' }, 'Next bar'),
      ledgerText: LEDGER,
      unreachable: false,
      loaded: true,
      refusal: null,
      ledgerOpen: false,
      onBackToChat: () => undefined,
      onOpenTicket: () => undefined,
      onOpenLedger: () => undefined,
      onCloseLedger: () => undefined,
    };
    const markup = renderToStaticMarkup(createElement(BuildsView, props));
    expect(markup).toContain('Review rounds');
    expect(markup).toContain('data-testid="page-next-bar"');
    expect(markup.indexOf('Files changed')).toBeLessThan(markup.indexOf('page-next-bar'));
  });
});
