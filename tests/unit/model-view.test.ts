// The window's model derivations (p8-routing-and-self-hosted-only, G7, AC7). The banner shows and hides as the state
// changes; the chip and the send refusal read the planner's row; a job with no row blocks nothing. The card is tested in
// model-view-card.test.tsx.

import { describe, expect, it } from 'vitest';
import {
  CHAT_RUN_REASONS,
  type ModelState,
  type ProjectModelState,
} from '../../src/shared/chat-run';
import {
  bannerShown,
  chipModelText,
  MODEL_READY_TEXT,
  modelReasonOf,
  NO_MODEL_TEXT,
  rowOf,
  startReasonOf,
} from '../../src/shared/model-view';
import { SELF_HOSTED_REFUSAL } from '../../src/shared/self-hosted-only';

const ready: ProjectModelState = {
  source: 'defaults',
  rows: [
    { job: 'planner', model: 'plan-m', refusal: null },
    { job: 'writer', model: 'write-m', refusal: null },
    { job: 'reviewer', model: null, refusal: SELF_HOSTED_REFUSAL },
  ],
};

describe('the banner follows the state (G7, AC7)', () => {
  it('shows while no model is connected, and hides once one is, as the state changes', () => {
    const none: ModelState = { connected: false, project: null };
    const connected: ModelState = { connected: true, project: null };
    expect(bannerShown(null)).toBe(false);
    expect(bannerShown(none)).toBe(true);
    expect(bannerShown(connected)).toBe(false);
    expect(bannerShown(none)).toBe(true);
  });
});

describe('the chip and the send refusal read the planner row (G7, AC7)', () => {
  it('says Model ready with a model, and the row refusal without one', () => {
    const state: ModelState = { connected: true, project: ready };
    expect(chipModelText(modelReasonOf(rowOf(state, 'planner')))).toBe(MODEL_READY_TEXT);
    const refused: ModelState = {
      connected: true,
      project: {
        source: 'self-hosted-only',
        rows: [
          { job: 'planner', model: null, refusal: SELF_HOSTED_REFUSAL },
          { job: 'writer', model: null, refusal: null },
          { job: 'reviewer', model: null, refusal: null },
        ],
      },
    };
    expect(modelReasonOf(rowOf(refused, 'planner'))).toBe(SELF_HOSTED_REFUSAL);
    expect(modelReasonOf(rowOf(refused, 'writer'))).toBe(NO_MODEL_TEXT);
  });

  it('blocks nothing when there is no row (not read yet, or no project)', () => {
    expect(modelReasonOf(rowOf(null, 'planner'))).toBeNull();
    expect(modelReasonOf(rowOf({ connected: true, project: null }, 'planner'))).toBeNull();
  });

  it('the New feature screen reads the no-model refusal as the start cards wording', () => {
    const noModel = { job: 'planner' as const, model: null, refusal: CHAT_RUN_REASONS.noModel };
    expect(startReasonOf(noModel)).toBe(NO_MODEL_TEXT);
    const refused = { job: 'planner' as const, model: null, refusal: SELF_HOSTED_REFUSAL };
    expect(startReasonOf(refused)).toBe(SELF_HOSTED_REFUSAL);
    expect(startReasonOf({ job: 'planner', model: 'm', refusal: null })).toBeNull();
  });
});
