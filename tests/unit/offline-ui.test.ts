// The offline state in the window (p8-backup-switch-over, G6, G7, AC7): the model state's `offline` flag, the red agent card
// with its word, the Models button (one model, several, none, offline) and the provider card's red chip. Every red state
// shows its word as well as its colour; the stylesheets use tokens only; the button is a real button with a name.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AgentCards } from '../../src/renderer/builds/BuildMain';
import { ModelsButton } from '../../src/renderer/workspace/ModelsButton';
import { ModelsView } from '../../src/renderer/models/ModelsPage';
import type { ModelsState } from '../../src/renderer/models/view';
import type { JobModelRow, ModelState } from '../../src/shared/chat-run';
import { buildMainOf } from '../../src/shared/build-main';
import { modelsButtonOf, MODELS_NOT_SET_TEXT } from '../../src/shared/models-button';
import {
  connectedCount,
  providerCards,
  statusOf,
  type Assignments,
  type ModelsSnapshot,
  type SnapshotProvider,
} from '../../src/shared/models-overview';

// The model state's offline flag is tested with the state call, in model-state.test.ts (a node-side test).

// -- the agent card -----------------------------------------------------------------------------

const LEDGER = (state: string): string => `# Build ledger: demo

state: ${state}
revision: 1
resume on approve: no
current round: 1 of 3, in revision 1
phase: implementing
Writer: bak-m (backup for main-m)    Reviewer: review-m
`;

function agentsHtml(state: string, offline: { writer?: boolean; reviewer?: boolean }): string {
  const main = buildMainOf({
    ledgerText: LEDGER(state),
    changesText: null,
    feature: 'demo',
    lineCounts: null,
    offline,
  });
  return renderToStaticMarkup(createElement(AgentCards, { agents: main.agents }));
}

describe('the agent card (G6)', () => {
  it('turns red with the word "offline" while the build is not done, and shows the model in use', () => {
    const html = agentsHtml('running', { writer: true });
    expect(html).toContain('build-main__agent--offline');
    expect(html).toContain('>offline<');
    expect(html).toContain('bak-m (backup for main-m)');
    // Only the writer's card: the reviewer's card is not red.
    expect(html.match(/build-main__agent--offline/g)).toHaveLength(1);
  });

  it('is not red when the build is done, when no job is offline, or for the reader', () => {
    expect(agentsHtml('done', { writer: true, reviewer: true })).not.toContain('offline');
    expect(agentsHtml('running', {})).not.toContain('offline');
    const main = buildMainOf({
      ledgerText: LEDGER('running'),
      changesText: null,
      feature: 'demo',
      lineCounts: null,
      offline: { writer: true, reviewer: true },
    });
    expect(main.agents.map((agent) => [agent.job, agent.offline])).toEqual([
      ['writer', true],
      ['reviewer', true],
      ['reader', false],
    ]);
  });
});

// -- the Models button --------------------------------------------------------------------------

function stateOf(rows: Array<[JobModelRow['job'], string | null, boolean?]>): ModelState {
  return {
    connected: true,
    project: {
      source: 'defaults',
      rows: rows.map(([job, model, offline]) => ({
        job,
        model,
        refusal: model === null ? 'refused' : null,
        offline: offline ?? false,
      })),
    },
  };
}

describe('the Models button text (G7)', () => {
  it('shows the planner model alone when the writer and the reviewer use it too', () => {
    const view = modelsButtonOf(
      stateOf([
        ['planner', 'sonnet'],
        ['writer', 'sonnet'],
        ['reviewer', 'sonnet'],
      ]),
    );
    expect(view.text).toBe('Models: sonnet');
    expect(view.offline).toBe(false);
  });

  it('adds " + N more" for the other different models of the writer and the reviewer', () => {
    expect(
      modelsButtonOf(
        stateOf([
          ['planner', 'sonnet'],
          ['writer', 'qwen'],
          ['reviewer', 'qwen'],
        ]),
      ).text,
    ).toBe('Models: sonnet + 1 more');
    expect(
      modelsButtonOf(
        stateOf([
          ['planner', 'sonnet'],
          ['writer', 'qwen'],
          ['reviewer', 'llama'],
        ]),
      ).text,
    ).toBe('Models: sonnet + 2 more');
  });

  it('uses the first job that has a model when the planner has none, and counts the rest', () => {
    expect(
      modelsButtonOf(
        stateOf([
          ['planner', null],
          ['writer', 'qwen'],
          ['reviewer', 'llama'],
        ]),
      ).text,
    ).toBe('Models: qwen + 1 more');
    expect(
      modelsButtonOf(
        stateOf([
          ['planner', null],
          ['writer', null],
          ['reviewer', 'llama'],
        ]),
      ).text,
    ).toBe('Models: llama');
  });

  it('reads "Models: not set" with no model at all, and before the state is read', () => {
    expect(
      modelsButtonOf(
        stateOf([
          ['planner', null],
          ['writer', null],
          ['reviewer', null],
        ]),
      ),
    ).toMatchObject({ text: MODELS_NOT_SET_TEXT, notSet: true, offline: false });
    expect(modelsButtonOf(null).text).toBe(MODELS_NOT_SET_TEXT);
    expect(modelsButtonOf({ connected: false, project: null }).text).toBe(MODELS_NOT_SET_TEXT);
  });

  it('ends with " · offline" when any of the three jobs is offline, and the name says which', () => {
    const view = modelsButtonOf(
      stateOf([
        ['planner', 'sonnet'],
        ['writer', 'qwen', true],
        ['reviewer', 'qwen'],
      ]),
    );
    expect(view.text).toBe('Models: sonnet + 1 more · offline');
    expect(view.offline).toBe(true);
    expect(view.label).toContain('Offline: Writes code');
    expect(view.label).not.toContain('Reviews code');
    const planner = modelsButtonOf(
      stateOf([
        ['planner', 'sonnet', true],
        ['writer', 'sonnet'],
        ['reviewer', 'sonnet', true],
      ]),
    );
    expect(planner.label).toContain('Offline: Plans and chats, Reviews code');
  });
});

describe('the Models button as drawn (G7, WCAG 2.2 AA)', () => {
  const render = (state: ModelState | null): string =>
    renderToStaticMarkup(
      createElement(ModelsButton, { modelState: state, onOpen: () => undefined }),
    );

  it('is a real button with a name, and has no arrow and no popup', () => {
    const html = render(
      stateOf([
        ['planner', 'sonnet'],
        ['writer', 'sonnet'],
        ['reviewer', 'sonnet'],
      ]),
    );
    expect(html).toMatch(/^<button type="button"/);
    expect(html).toContain('aria-label="Models: sonnet. Opens Models and agents"');
    expect(html).not.toContain('aria-haspopup');
    expect(html).not.toContain('<svg');
    expect(html).toContain('models-button--ok');
  });

  it('turns red with its word when offline, and is muted when nothing is set', () => {
    const red = render(
      stateOf([
        ['planner', 'sonnet', true],
        ['writer', 'sonnet'],
        ['reviewer', 'sonnet'],
      ]),
    );
    expect(red).toContain('models-button--offline');
    expect(red).toContain('· offline');
    expect(render(null)).toContain('models-button--unset');
  });
});

// -- the provider card --------------------------------------------------------------------------

const NO_SLOT = { model: null, backup: null };
const NO_ASSIGNMENTS: Assignments = {
  planner: NO_SLOT,
  writer: NO_SLOT,
  reviewer: NO_SLOT,
  reader: NO_SLOT,
};

const snapshotProvider = (id: string, ok: boolean | null): SnapshotProvider =>
  ({
    kind: 'server',
    id,
    name: `Box ${id}`,
    format: 'openai',
    hasKey: false,
    lastCheck: ok === null ? null : { at: '2026-12-12T10:00:00Z', ok, models: [] },
    probes: [],
    preset: 'other',
    address: 'http://127.0.0.1:8013/v1',
    private: true,
    headerNames: [],
  }) as SnapshotProvider;

describe('the provider card (G6)', () => {
  it('shows the red "not reachable" chip while offline, whatever the last check says, and leaves it out of the count', () => {
    const providers = [
      snapshotProvider('a', true),
      snapshotProvider('b', true),
      snapshotProvider('c', null),
    ];
    expect(statusOf(providers[0] as SnapshotProvider)).toEqual({ status: 'online', tone: 'ok' });
    expect(statusOf(providers[0] as SnapshotProvider, true)).toEqual({
      status: 'not reachable',
      tone: 'bad',
    });
    // Offline wins over "not checked" as well.
    expect(statusOf(providers[2] as SnapshotProvider, true).tone).toBe('bad');
    const cards = providerCards(providers as never, ['a']);
    expect(cards.map((card) => [card.id, card.status, card.tone])).toEqual([
      ['a', 'not reachable', 'bad'],
      ['b', 'online', 'ok'],
      ['c', 'not checked', 'muted'],
    ]);
    expect(connectedCount(providers as never, ['a'])).toBe(1);
    expect(connectedCount(providers as never)).toBe(2);
    // The stored last check is not changed.
    expect(providers[0]?.lastCheck?.ok).toBe(true);
  });

  it('draws the chip with its words in the page, and the count follows', () => {
    const snapshot: ModelsSnapshot = {
      providers: [snapshotProvider('a', true), snapshotProvider('b', true)],
      assignments: NO_ASSIGNMENTS,
      offline: ['a'],
    };
    const state: ModelsState = { snapshot, failed: false };
    const html = renderToStaticMarkup(createElement(ModelsView, { state }));
    expect(html).toContain('not reachable');
    expect(html).toContain('online');
    expect(html).toContain('1 connected');
  });
});
