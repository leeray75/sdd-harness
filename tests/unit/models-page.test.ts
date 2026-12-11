import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ModelsView } from '../../src/renderer/models/ModelsPage';
import {
  applyFailure,
  applySnapshot,
  EMPTY_MODELS_STATE,
  MODELS_TEXTS,
  type ModelsState,
} from '../../src/renderer/models/view';
import type { ModelsSnapshot } from '../../src/shared/models-overview';

// The Models page (p8-providers-overview, G4, T4): the view draws from a state, and the page's update applies a pushed
// payload (AC4's push half). The page is rendered to static markup; its effects are covered by the e2e.

const SNAPSHOT: ModelsSnapshot = {
  providers: [
    {
      kind: 'hosted',
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Anthropic',
      vendor: 'anthropic',
      format: 'anthropic',
      hasKey: true,
      lastCheck: {
        at: '2026-12-01T10:00:00.000Z',
        ok: true,
        models: [{ id: 'claude-sonnet-5-5', contextWindow: 200000 }],
      },
      probes: [],
    },
    {
      kind: 'server',
      id: '22222222-2222-4222-8222-222222222222',
      name: 'gpu-box',
      preset: 'vllm',
      address: 'http://gpu-box.lan:8000/v1',
      format: 'openai',
      headerNames: [],
      private: false,
      hasKey: false,
      lastCheck: { at: '2026-12-01T10:00:00.000Z', ok: false, models: [] },
      probes: [],
    },
  ],
  assignments: {
    planner: {
      model: { provider: '11111111-1111-4111-8111-111111111111', model: 'claude-sonnet-5-5' },
      backup: null,
    },
    writer: { model: null, backup: null },
    reviewer: { model: null, backup: null },
    reader: { model: null, backup: null },
  },
};

function markupOf(state: ModelsState): string {
  return renderToStaticMarkup(createElement(ModelsView, { state }));
}

describe('the page draws the design (G4)', () => {
  const html = markupOf({ snapshot: SNAPSHOT, failed: false });

  it('shows the title, the subtitle and the one tab', () => {
    expect(html).toContain('<h1');
    expect(html).toContain('Models and agents');
    expect(html).toContain(MODELS_TEXTS.subtitle);
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('Models and providers');
  });

  it('shows the connected count and a card per provider with its chip, address and facts', () => {
    expect(html).toContain('1 connected');
    expect(html).toContain('>connected<');
    expect(html).toContain('>not reachable<');
    expect(html).toContain('Anthropic');
    expect(html).toContain('1 model · API key');
    expect(html).toContain('http://gpu-box.lan:8000/v1');
    expect(html).toContain('vLLM · 0 models · self-hosted');
  });

  it('shows the add controls as enabled buttons, and a Remove button on each provider card (p8-add-server)', () => {
    const disabled = html.match(/<button[^>]*disabled[^>]*>/g) ?? [];
    expect(disabled).toHaveLength(0);
    expect(html).toContain(MODELS_TEXTS.addProvider);
    expect(html).toContain(MODELS_TEXTS.addServer);
    expect(html).toContain('aria-label="Remove Anthropic"');
    expect(html).toContain('aria-label="Remove gpu-box"');
  });

  it('shows the Who does what rows as a table, with the notes in order', () => {
    expect(html).toContain('<table');
    expect(html).toContain('Plans and chats');
    expect(html).toContain('claude-sonnet-5-5');
    expect(html).toContain('Choose a backup');
    expect(html).toContain('Choose a model');
    expect(html).toContain('models__note--warning');
  });

  it('shows the tools table with its qualifier texts and the check words', () => {
    expect(html).toContain('What each agent can do');
    expect(html).toContain('until you approve');
    expect(html).toContain('tests and build only');
    expect(html).toContain('only you');
    expect(html).toContain('>Yes<');
  });

  it('shows no key text and no secret name', () => {
    expect(html).not.toContain('provider-');
    expect(html).not.toMatch(/sk-/);
  });
});

describe('the page applies a pushed payload (AC4, the push half)', () => {
  it('replaces the held overview with a pushed one', () => {
    const before = applySnapshot(EMPTY_MODELS_STATE, SNAPSHOT);
    const pushed: ModelsSnapshot = {
      providers: [],
      assignments: SNAPSHOT.assignments,
    };
    const after = applySnapshot(before, pushed);
    expect(after.snapshot).toEqual(pushed);
    expect(after.failed).toBe(false);
    const html = markupOf(after);
    expect(html).toContain('0 connected');
    expect(html).not.toContain('gpu-box');
  });

  it('shows the pushed providers in the render that follows the push', () => {
    const html = markupOf(applySnapshot(EMPTY_MODELS_STATE, SNAPSHOT));
    expect(html).toContain('gpu-box');
    expect(html).toContain('1 connected');
  });

  it('keeps the held overview on a failed read and shows the failure', () => {
    const failed = applyFailure(applySnapshot(EMPTY_MODELS_STATE, SNAPSHOT));
    expect(failed.snapshot).toEqual(SNAPSHOT);
    const html = markupOf(failed);
    expect(html).toContain(MODELS_TEXTS.failed);
    expect(html).toContain('gpu-box');
  });

  it('shows the loading line, not the rows, before the first answer', () => {
    const html = markupOf(EMPTY_MODELS_STATE);
    expect(html).toContain(MODELS_TEXTS.loading);
    expect(html).not.toContain('Choose a model');
  });
});
