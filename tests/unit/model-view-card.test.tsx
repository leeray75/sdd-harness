// The Who does what card (p8-routing-and-self-hosted-only, G7, AC7). Each job shows its own model, or its refusal in its
// row; the subtitle names the source; Change stays disabled with its reason; Reads big files reads "Not used yet"; with no
// state read yet the rows say no model is connected.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WhoDoesWhatCard, WHO_DOES_WHAT_TEXTS } from '../../src/renderer/workspace/WhoDoesWhatCard';
import type { ProjectModelState } from '../../src/shared/chat-run';
import {
  CHANGE_MODELS_REASON,
  modelCellOf,
  NO_MODEL_TEXT,
  NOT_USED_YET_TEXT,
  SOURCE_SUBTITLE,
} from '../../src/shared/model-view';
import { SELF_HOSTED_REFUSAL } from '../../src/shared/self-hosted-only';

/** The text as React escapes it in markup (an apostrophe becomes &#x27;). */
function escaped(text: string): string {
  return text.replace(/'/g, '&#x27;');
}

const ready: ProjectModelState = {
  source: 'defaults',
  rows: [
    { job: 'planner', model: 'plan-m', refusal: null },
    { job: 'writer', model: 'write-m', refusal: null },
    { job: 'reviewer', model: null, refusal: SELF_HOSTED_REFUSAL },
  ],
};

function cardOf(models: ProjectModelState | null): string {
  return renderToStaticMarkup(createElement(WhoDoesWhatCard, { models }));
}

describe('the Who does what card (G7, AC7)', () => {
  it('shows each job its own model, or its refusal in its row', () => {
    const html = cardOf(ready);
    expect(html).toContain('write-m');
    expect(html).toContain(escaped(SELF_HOSTED_REFUSAL));
    expect(html).toContain(WHO_DOES_WHAT_TEXTS.jobs[0]);
    expect(html).toContain(WHO_DOES_WHAT_TEXTS.jobs[1]);
  });

  it('gives Reads big files the text "Not used yet"', () => {
    expect(cardOf(ready)).toContain(NOT_USED_YET_TEXT);
  });

  it('gives the subtitle per source', () => {
    expect(cardOf(ready)).toContain(escaped(SOURCE_SUBTITLE.defaults));
    expect(cardOf({ ...ready, source: 'self-hosted-only' })).toContain(
      SOURCE_SUBTITLE['self-hosted-only'],
    );
    expect(cardOf({ ...ready, source: 'dev' })).toContain(escaped(SOURCE_SUBTITLE.dev));
  });

  it('keeps Change disabled with the reason to change in Models and agents', () => {
    const html = cardOf(ready);
    expect(html).toContain(CHANGE_MODELS_REASON);
    const changeButton = html.match(/<button[^>]*>Change<\/button>/)?.[0] ?? '';
    expect(changeButton).toContain('disabled');
  });

  it('shows the no-model text when the state is not read yet', () => {
    expect(cardOf(null)).toContain(NO_MODEL_TEXT);
    expect(modelCellOf(null)).toBe(NO_MODEL_TEXT);
  });
});
