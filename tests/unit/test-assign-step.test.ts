import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ModelsView } from '../../src/renderer/models/ModelsPage';
import {
  TestAssignView,
  type JobCardView,
  type TestAssignViewProps,
} from '../../src/renderer/models/TestAssign';
import {
  contextText,
  initialTicks,
  PICK_HINT,
  PICK_LIMIT,
  RESULTS_NOTE,
  changesToSave,
  goodToneOf,
  resultRowsOf,
  rowOrderAfter,
  runQueueOf,
  speedText,
  tickDisabled,
  toggleTick,
} from '../../src/renderer/models/test-assign-view';
import type { ModelProbeSummary, ModelsSnapshot } from '../../src/shared/models-overview';
import { suggestionsOf } from '../../src/shared/test-assign';

// The Test and assign step (p8-test-and-assign, G7, AC7, AC8). The view is rendered to static markup in known states, and
// the step's rules (the cap, the texts, the rows) are tested as plain functions. The clicks themselves (Save and use, Back,
// the tests running in order) are covered by the models e2e, which goes through the whole flow (AC10).

const SUMMARY: ModelProbeSummary = {
  model: 'qwen3-coder-30b-a3b',
  at: '2026-12-11T10:00:00.000Z',
  chat: 'passed',
  toolUse: 'passed',
  editRun: 'passed',
  contextWindow: 128000,
  tokensPerSecond: 41.4,
};

const MODELS = ['qwen3-coder-30b-a3b', 'gpt-oss-120b', 'llama-3.3-70b-instruct'];

function noop(): void {
  return undefined;
}

function propsOf(overrides: Partial<TestAssignViewProps> = {}): TestAssignViewProps {
  return {
    name: 'gpu-box',
    fromWizard: true,
    listing: {
      ok: true,
      latencyMs: 380,
      models: MODELS.map((id) => ({ id, contextWindow: null })),
    },
    models: MODELS,
    ticked: [...MODELS],
    running: false,
    rows: [],
    anyTested: false,
    cards: [],
    saving: false,
    refusal: null,
    onToggle: noop,
    onTest: noop,
    onRetry: noop,
    onJobTick: noop,
    onSameTick: noop,
    onSave: noop,
    onBack: noop,
    ...overrides,
  };
}

function markupOf(overrides: Partial<TestAssignViewProps> = {}): string {
  return renderToStaticMarkup(createElement(TestAssignView, propsOf(overrides)));
}

/** A card, with its job, its title and its line. */
function card(overrides: Partial<JobCardView> & Pick<JobCardView, 'job'>): JobCardView {
  return {
    title: 'Writes code',
    disabled: false,
    ticked: false,
    line: 'x · no model is set for this job yet',
    sameBox: false,
    sameTicked: false,
    note: null,
    ...overrides,
  };
}

describe('the title row and the step pills (G7, AC7)', () => {
  it('shows the wizard title, the latency subtitle and the three pills, with step 3 current, from the wizard', () => {
    const html = markupOf();
    expect(html).toContain('Add a self-hosted server');
    expect(html).toContain('gpu-box answered in 380 ms. Here is what each model can do.');
    expect(html).toContain('Test and assign');
    expect(html).toContain('aria-current="step"');
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Steps"');
  });

  it("shows the provider's name as the title, and no step pills, from a provider card", () => {
    const html = markupOf({ fromWizard: false });
    expect(html).toContain('<h1');
    expect(html).toContain('>gpu-box<');
    expect(html).not.toContain('aria-label="Steps"');
    expect(html).not.toContain('Add a self-hosted server');
  });
});

describe('the model picker (G7, AC7)', () => {
  it('ticks every model at five or fewer', () => {
    expect(initialTicks(MODELS)).toEqual(MODELS);
    expect(initialTicks(['a', 'b', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c', 'd', 'e']);
    const html = markupOf();
    expect(html.match(/checked=""/g)).toHaveLength(MODELS.length);
  });

  it('caps the ticks at five: the sixth box is disabled with the hint, and an unticked model cannot be added', () => {
    const six = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];
    expect(initialTicks(six)).toEqual([]);
    const five = six.slice(0, PICK_LIMIT);
    expect(toggleTick(five, 'm6')).toEqual(five);
    expect(tickDisabled(five, 'm6')).toBe(true);
    expect(tickDisabled(five, 'm1')).toBe(false);
    expect(toggleTick(five, 'm1')).toEqual(five.filter((model) => model !== 'm1'));

    const html = markupOf({ models: six, ticked: five });
    expect(html).toContain(PICK_HINT);
    expect(html).toContain('Test up to 5 models at a time');
    expect(html.match(/checked=""/g)).toHaveLength(PICK_LIMIT);
    expect(html).toContain('disabled=""');
  });

  it('shows the fixed listing failure text with a Try again button', () => {
    const html = markupOf({ listing: { ok: false, reason: 'The server refused the key.' } });
    expect(html).toContain('role="alert"');
    expect(html).toContain('The server refused the key.');
    expect(html).toContain('Try again');
    expect(html).not.toContain('Test results');
  });
});

describe('the results table (G7, AC7)', () => {
  const rows = resultRowsOf(
    [
      'qwen3-coder-30b-a3b',
      'gpt-oss-120b',
      'llama-3.3-70b-instruct',
      'running-model',
      'waiting-model',
    ],
    (model) =>
      model === 'qwen3-coder-30b-a3b'
        ? SUMMARY
        : model === 'gpt-oss-120b'
          ? {
              ...SUMMARY,
              model,
              chat: 'passed',
              toolUse: 'passed',
              editRun: 'unreliable',
              contextWindow: null,
              tokensPerSecond: null,
            }
          : model === 'llama-3.3-70b-instruct'
            ? {
                ...SUMMARY,
                model,
                toolUse: 'failed',
                editRun: 'failed',
                contextWindow: 32768,
                tokensPerSecond: 18,
              }
            : undefined,
    {},
    'running-model',
    ['waiting-model'],
  );

  it('has the seven columns, the status words, the context and speed texts, the chips and the note', () => {
    const html = markupOf({ rows, anyTested: true });
    for (const column of [
      'Model',
      'Chat',
      'Use tools',
      'Edit a file and run tests',
      'Context',
      'Speed',
      'Good for',
    ]) {
      expect(html).toContain(`>${column}<`);
    }
    expect(html).toContain('3 small tasks per model');
    expect(html).toContain('>passed<');
    expect(html).toContain('>unreliable<');
    expect(html).toContain('>failed<');
    expect(html).toContain('128k');
    expect(html).toContain('41 tok/s');
    expect(html).toContain('32k');
    expect(html).toContain('18 tok/s');
    expect(html).toContain('writing code');
    expect(html).toContain('chat only');
    expect(html).toContain('reviewing');
    expect(html).toContain(RESULTS_NOTE.replace(/"/g, '&quot;').replace(/'/g, '&#x27;'));
  });

  it('shows testing… for the row running now, waiting for a queued one, and a dash for unknown context and speed', () => {
    const html = markupOf({ rows, anyTested: true });
    expect(html).toContain('testing…');
    expect(html).toContain('waiting');
    expect(contextText(null)).toBe('—');
    expect(speedText(null)).toBe('—');
    expect(html).toContain('—');
  });

  it('shows a failed call with its fixed text in the row', () => {
    const failed = resultRowsOf(
      ['m1'],
      () => undefined,
      { m1: 'The server did not answer in time.' },
      null,
      [],
    );
    const html = markupOf({ rows: failed });
    expect(html).toContain('The server did not answer in time.');
  });
});

describe('the job cards (G7, AC7)', () => {
  it('are shown once a model has been tested, unticked by default, and a disabled card gives its reason', () => {
    expect(markupOf({ anyTested: false })).not.toContain('Use these models for');
    const html = markupOf({
      anyTested: true,
      cards: [
        card({ job: 'writer', line: 'qwen3-coder-30b-a3b · no model is set for this job yet' }),
        card({
          job: 'planner',
          title: 'Plans and chats',
          disabled: true,
          line: 'No model here passed all planning tests',
        }),
      ],
    });
    expect(html).toContain('Use these models for');
    expect(html).toContain('you can change this later');
    expect(html).toContain('No model here passed all planning tests');
    expect(html).toContain('qwen3-coder-30b-a3b · no model is set for this job yet');
    // The writer card's box is unticked; the disabled planner card's box is disabled.
    const writerBox = html.slice(html.indexOf('Writes code'), html.indexOf('Writes code') + 200);
    expect(writerBox).not.toContain('checked=""');
    const plannerBox = html.slice(
      html.indexOf('Plans and chats') - 200,
      html.indexOf('Plans and chats'),
    );
    expect(plannerBox).toContain('disabled=""');
  });
});

describe('Save and use on a writer whose previous model is untested (revision 1, AC7)', () => {
  const PROVIDER = '22222222-2222-4222-8222-222222222222';
  const suggestions = suggestionsOf(
    [{ ref: { provider: PROVIDER, model: 'probe-model' }, summary: SUMMARY }],
    [{ id: PROVIDER }],
  );
  const assignments = {
    planner: { model: null, backup: null },
    writer: {
      model: { provider: 'p-old', model: 'untested-old' },
      backup: { provider: 'p-old', model: 'older' },
    },
    reviewer: { model: null, backup: null },
    reader: { model: null, backup: null },
  };
  const ticks = { planner: false, writer: true, reviewer: false, reader: false };

  it('sends the model slot only, so the backup is kept and no refusal is sent', () => {
    expect(
      changesToSave(
        ['writer', 'reviewer', 'planner', 'reader'],
        ticks,
        suggestions,
        assignments,
        [],
      ),
    ).toEqual([
      { job: 'writer', slot: 'model', ref: { provider: PROVIDER, model: 'probe-model' } },
    ]);
  });

  it('shows the card line that says why the old model is not kept as the backup', () => {
    const html = markupOf({
      anyTested: true,
      cards: [
        card({
          job: 'writer',
          line: "probe-model · replaces untested-old · old-box, which can't be the backup because it hasn't passed Use tools",
        }),
      ],
    });
    expect(html).toContain(
      'which can&#x27;t be the backup because it hasn&#x27;t passed Use tools',
    );
  });
});

describe('the Next bar (G7, AC7)', () => {
  it('says the provider is ready, names what it saves, and offers Save and use and Back', () => {
    const html = markupOf();
    expect(html).toContain('gpu-box is ready');
    expect(html).toContain('Who does what');
    expect(html).toContain('Save and use');
    expect(html).toContain('Back');
  });

  it('shows a refusal in the bar as its fixed text', () => {
    const html = markupOf({
      refusal: "this model did not pass Use tools, so it can't write or review code",
    });
    expect(html).toContain('role="alert"');
    expect(html).toContain('did not pass Use tools');
  });
});

describe('the derivation helpers of the step (G7)', () => {
  it('runs the ticked models in the listing order, at most the limit', () => {
    const models = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(runQueueOf(models, ['f', 'a', 'c'])).toEqual(['a', 'c', 'f']);
    expect(runQueueOf(models, models)).toHaveLength(PICK_LIMIT);
  });

  it('keeps the rows already there and adds the newly queued ones after them', () => {
    expect(rowOrderAfter(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('draws the context and speed texts with thousands and whole tokens per second', () => {
    expect(contextText(128000)).toBe('128k');
    expect(contextText(32768)).toBe('32k');
    expect(speedText(41.4)).toBe('41 tok/s');
    expect(speedText(null)).toBe('—');
  });
});

describe('the Good for chip tones (user change, design Models3Test)', () => {
  it('draws writing code and reviewing green, chat only plain, and not usable red', () => {
    expect(goodToneOf('writing code')).toBe('ok');
    expect(goodToneOf('reviewing')).toBe('ok');
    expect(goodToneOf('chat only')).toBe('plain');
    expect(goodToneOf('not usable')).toBe('bad');
  });

  it('gives each row chip its tone class, with the label text', () => {
    const html = markupOf({
      anyTested: true,
      rows: resultRowsOf(
        ['m1', 'm2'],
        (model) =>
          model === 'm1' ? SUMMARY : { ...SUMMARY, model, toolUse: 'failed', editRun: 'failed' },
        {},
        null,
        [],
      ),
    });
    expect(html).toContain('test-assign__good test-assign__good--ok');
    expect(html).toContain('test-assign__good test-assign__good--plain');
    expect(html).toContain('>chat only<');
  });
});

describe('the provider card opens step 3 (AC8)', () => {
  it('gives each card a Test models button, hosted or server', () => {
    const snapshot: ModelsSnapshot = {
      providers: [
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
          lastCheck: null,
          probes: [],
        },
        {
          kind: 'hosted',
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Anthropic',
          vendor: 'anthropic',
          format: 'anthropic',
          hasKey: true,
          lastCheck: null,
          probes: [],
        },
      ],
      assignments: {
        planner: { model: null, backup: null },
        writer: { model: null, backup: null },
        reviewer: { model: null, backup: null },
        reader: { model: null, backup: null },
      },
    };
    const html = renderToStaticMarkup(
      createElement(ModelsView, {
        state: { snapshot, failed: false },
        onTest: noop,
      }),
    );
    expect(html).toContain('Test models for gpu-box');
    expect(html).toContain('Test models for Anthropic');
    expect(html.match(/>Test models</g)).toHaveLength(2);
  });
});

describe('the Reviews code card: the same-model checkbox and the note (D76, AC4, AC5)', () => {
  const SAME_NOTE = 'Same model as Writes code. A different model gives a more independent review.';
  const reviewer = (overrides: Partial<JobCardView> = {}) =>
    card({
      job: 'reviewer',
      title: 'Reviews code',
      line: 'probe-model · no model is set for this job yet',
      ...overrides,
    });

  it('shows the checkbox, off, only when the card offers it, with its real label', () => {
    const offered = markupOf({
      anyTested: true,
      cards: [reviewer({ sameBox: true })],
    });
    expect(offered).toContain('Use the same model as Writes code');
    expect(offered).toContain('type="checkbox"');
    const label = offered.indexOf('Use the same model as Writes code');
    expect(offered.slice(label - 120, label)).not.toContain('checked=""');
    const hidden = markupOf({ anyTested: true, cards: [reviewer({ sameBox: false })] });
    expect(hidden).not.toContain('Use the same model as Writes code');
  });

  it('draws the checkbox ticked after it is ticked, and keeps it on the card', () => {
    const html = markupOf({
      anyTested: true,
      cards: [reviewer({ sameBox: true, sameTicked: true, note: SAME_NOTE })],
    });
    expect(html).toContain('Use the same model as Writes code');
    const sameBox = html.slice(html.indexOf('Use the same model as Writes code') - 200);
    expect(sameBox).toContain('checked=""');
  });

  it('shows the note as plain text, not an alert, and makes it part of the Reviews code checkbox description', () => {
    const html = markupOf({
      anyTested: true,
      cards: [reviewer({ note: SAME_NOTE })],
    });
    expect(html).toContain(SAME_NOTE.replace(/'/g, '&#x27;'));
    expect(html).toContain('class="test-assign__note"');
    expect(html).not.toContain('test-assign__alert');
    const noteId = /<span id="([^"]+)" class="test-assign__note">/.exec(html)?.[1];
    const lineId = /<span id="([^"]+)" class="test-assign__line">/.exec(html)?.[1];
    expect(noteId).toBeDefined();
    expect(lineId).toBeDefined();
    expect(html).toContain(`aria-describedby="${lineId} ${noteId}"`);
  });

  it('shows no note and no checkbox for a card that has neither', () => {
    const html = markupOf({ anyTested: true, cards: [reviewer()] });
    expect(html).not.toContain('test-assign__note');
    expect(html).not.toContain('Use the same model as Writes code');
  });
});
