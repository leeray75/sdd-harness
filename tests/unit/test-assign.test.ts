import { describe, expect, it } from 'vitest';
import {
  assignmentChangesOf,
  cardLineOf,
  goodForOf,
  modelNameOf,
  suggestionsOf,
  SUGGESTION_REASONS,
  testAssignPlanOf,
  type TestedModel,
} from '../../src/shared/test-assign';
import type { Assignments, ModelProbeSummary, ModelRef } from '../../src/shared/models-overview';
import { READER_CONTEXT_FLOOR, SAME_MODEL_NOTE } from '../../src/shared/models-overview';

// The derivation of step 3 (p8-test-and-assign, G6, AC6). Each rule is checked on its own, with the cases the
// acceptance criteria name: the reviewer never getting the writer's model, an unknown context window, an unknown
// speed, a job with no model, and a job already using the suggestion.

const AT = '2026-12-11T10:00:00.000Z';
const TESTED = 'p-tested';
const OTHER = 'p-other';
const PROVIDERS = [
  { id: TESTED, name: 'gpu-box' },
  { id: OTHER, name: 'lab-box' },
];

function summaryOf(overrides: Partial<ModelProbeSummary> = {}): ModelProbeSummary {
  return {
    model: 'm',
    at: AT,
    chat: 'passed',
    toolUse: 'passed',
    editRun: 'passed',
    contextWindow: 128000,
    tokensPerSecond: 40,
    ...overrides,
  };
}

function tested(
  model: string,
  overrides: Partial<ModelProbeSummary> = {},
  provider = TESTED,
): TestedModel {
  return { ref: { provider, model }, summary: summaryOf({ model, ...overrides }) };
}

function ref(model: string, provider = TESTED): ModelRef {
  return { provider, model };
}

const EMPTY_SLOT = { model: null, backup: null };
const NONE: Assignments = {
  planner: { ...EMPTY_SLOT },
  writer: { ...EMPTY_SLOT },
  reviewer: { ...EMPTY_SLOT },
  reader: { ...EMPTY_SLOT },
};

describe('goodForOf (G6, AC6)', () => {
  it('gives the four labels by the fixed rule', () => {
    expect(goodForOf(summaryOf())).toBe('writing code');
    expect(goodForOf(summaryOf({ editRun: 'failed' }))).toBe('reviewing');
    expect(goodForOf(summaryOf({ editRun: 'unreliable' }))).toBe('reviewing');
    expect(goodForOf(summaryOf({ toolUse: 'failed', editRun: 'failed' }))).toBe('chat only');
    expect(goodForOf(summaryOf({ chat: 'failed', toolUse: 'passed' }))).toBe('not usable');
  });
});

describe('suggestionsOf (G6, AC6)', () => {
  it('suggests the fastest model that qualifies, and a tie goes to the tested order', () => {
    const suggestions = suggestionsOf(
      [
        tested('slow', { tokensPerSecond: 10 }),
        tested('first-tie', { tokensPerSecond: 50 }),
        tested('second-tie', { tokensPerSecond: 50 }),
      ],
      PROVIDERS,
    );
    expect(suggestions.writer.ref).toEqual(ref('first-tie'));
  });

  it('counts an unknown speed as the slowest', () => {
    const suggestions = suggestionsOf(
      [tested('unknown', { tokensPerSecond: null }), tested('slow', { tokensPerSecond: 1 })],
      PROVIDERS,
    );
    expect(suggestions.writer.ref).toEqual(ref('slow'));
  });

  it('falls back to the writer model for the reviewer when no other model qualifies (D76)', () => {
    const suggestions = suggestionsOf([tested('only', { tokensPerSecond: 40 })], PROVIDERS);
    expect(suggestions.writer.ref).toEqual(ref('only'));
    expect(suggestions.reviewer.ref).toEqual(ref('only'));

    const noUseTools = suggestionsOf(
      [tested('chat-only', { toolUse: 'failed', editRun: 'failed' })],
      PROVIDERS,
    );
    expect(noUseTools.reviewer).toEqual({ ref: null, reason: 'No model here passed Use tools' });
  });

  it('gives the reviewer the fastest qualifying model that is not the writer model (D76)', () => {
    const pair = suggestionsOf(
      [
        tested('fast', { tokensPerSecond: 90 }),
        tested('review-only', { editRun: 'failed', tokensPerSecond: 30 }),
      ],
      PROVIDERS,
    );
    expect(pair.writer.ref).toEqual(ref('fast'));
    expect(pair.reviewer.ref).toEqual(ref('review-only'));
    expect(pair.reviewer.ref).not.toEqual(pair.writer.ref);
  });

  it('gives each job its fixed reason when no tested model qualifies', () => {
    const suggestions = suggestionsOf(
      [tested('chat-only', { toolUse: 'failed', editRun: 'failed', contextWindow: 8000 })],
      PROVIDERS,
    );
    expect(suggestions.writer).toEqual({
      ref: null,
      reason: 'No model here passed all three tests',
    });
    expect(suggestions.planner).toEqual({
      ref: null,
      reason: 'No model here passed all planning tests',
    });
    expect(suggestions.reader).toEqual({ ref: null, reason: SUGGESTION_REASONS.reader });
    expect(suggestions.reviewer).toEqual({ ref: null, reason: 'No model here passed Use tools' });
  });

  it('treats an unknown context window as fitting the planner and the reader', () => {
    const suggestions = suggestionsOf(
      [tested('unknown-window', { contextWindow: null })],
      PROVIDERS,
    );
    expect(suggestions.planner.ref).toEqual(ref('unknown-window'));
    expect(suggestions.reader.ref).toEqual(ref('unknown-window'));
  });

  it('keeps the planner and the reader off a window known to be under 64k, and puts 64,000 on the line', () => {
    expect(READER_CONTEXT_FLOOR).toBe(64000);
    const small = suggestionsOf([tested('small', { contextWindow: 63999 })], PROVIDERS);
    expect(small.planner).toEqual({ ref: null, reason: SUGGESTION_REASONS.planner });
    expect(small.reader).toEqual({ ref: null, reason: SUGGESTION_REASONS.reader });
    const edge = suggestionsOf([tested('edge', { contextWindow: 64000 })], PROVIDERS);
    expect(edge.planner.ref).toEqual(ref('edge'));
    expect(edge.reader.ref).toEqual(ref('edge'));
  });

  it('does not suggest a model whose provider is no longer saved', () => {
    const suggestions = suggestionsOf([tested('gone', {}, 'p-removed')], PROVIDERS);
    expect(suggestions.writer.ref).toBeNull();
  });
});

describe('the job card lines (G6, AC6)', () => {
  const suggestion = { ref: ref('fast'), reason: null } as const;

  it('says what the suggestion replaces, and that the old model becomes the backup', () => {
    expect(cardLineOf(suggestion, ref('old'), PROVIDERS, TESTED)).toBe(
      'fast · replaces old, which becomes the backup',
    );
  });

  it('says no model is set yet, or that the suggestion is already used', () => {
    expect(cardLineOf(suggestion, null, PROVIDERS, TESTED)).toBe(
      'fast · no model is set for this job yet',
    );
    expect(cardLineOf(suggestion, ref('fast'), PROVIDERS, TESTED)).toBe(
      'fast · already used for this job',
    );
  });

  it("names a model from another provider with that provider's name", () => {
    expect(modelNameOf(ref('fast', OTHER), PROVIDERS, TESTED)).toBe('fast · lab-box');
    expect(modelNameOf(ref('fast', 'p-gone'), PROVIDERS, TESTED)).toBe('fast');
    expect(cardLineOf(suggestion, ref('old', OTHER), PROVIDERS, TESTED)).toBe(
      'fast · replaces old · lab-box, which becomes the backup',
    );
  });

  it("says the current model can't be the backup when it hasn't passed Use tools (revision 1)", () => {
    expect(cardLineOf(suggestion, ref('old'), PROVIDERS, TESTED, true)).toBe(
      "fast · replaces old, which can't be the backup because it hasn't passed Use tools",
    );
    expect(cardLineOf(suggestion, null, PROVIDERS, TESTED, true)).toBe(
      'fast · no model is set for this job yet',
    );
  });

  it('shows the fixed reason for a job with no suggestion', () => {
    expect(
      cardLineOf(
        { ref: null, reason: 'No model here passed all three tests' },
        null,
        PROVIDERS,
        TESTED,
      ),
    ).toBe('No model here passed all three tests');
  });
});

describe('assignmentChangesOf (G6, AC6)', () => {
  const suggestions = suggestionsOf(
    [tested('fast', { tokensPerSecond: 90 }), tested('slow', { tokensPerSecond: 10 })],
    PROVIDERS,
  );

  it('gives the model and the backup for a job with a model, and the model alone for a job with none', () => {
    const assignments: Assignments = {
      ...NONE,
      writer: { model: ref('old'), backup: ref('older') },
      reviewer: { model: null, backup: null },
    };
    const passedOld = [tested('old', { toolUse: 'passed' })];
    expect(
      assignmentChangesOf(['writer', 'reviewer'], suggestions, assignments, passedOld),
    ).toEqual([
      { job: 'writer', slot: 'model', ref: ref('fast') },
      { job: 'writer', slot: 'backup', ref: ref('old') },
      { job: 'reviewer', slot: 'model', ref: ref('slow') },
    ]);
  });

  it("changes only the model slot for a writer or reviewer whose previous model hasn't passed Use tools (revision 1)", () => {
    const assignments: Assignments = {
      ...NONE,
      writer: { model: ref('untested-old'), backup: ref('older') },
      reviewer: { model: ref('failed-old'), backup: null },
    };
    const previous = [tested('failed-old', { toolUse: 'failed' })];
    expect(assignmentChangesOf(['writer', 'reviewer'], suggestions, assignments, previous)).toEqual(
      [
        { job: 'writer', slot: 'model', ref: ref('fast') },
        { job: 'reviewer', slot: 'model', ref: ref('slow') },
      ],
    );
    // With no tests at all, the previous writer model is not known to have passed: the backup is kept.
    expect(assignmentChangesOf(['writer'], suggestions, assignments)).toEqual([
      { job: 'writer', slot: 'model', ref: ref('fast') },
    ]);
  });

  it('keeps the backup for a planner or reader, whatever the previous model passed', () => {
    const assignments: Assignments = {
      ...NONE,
      planner: { model: ref('old'), backup: ref('older') },
    };
    const planner = suggestionsOf([tested('fast', { contextWindow: 128000 })], PROVIDERS);
    expect(assignmentChangesOf(['planner'], planner, assignments)).toEqual([
      { job: 'planner', slot: 'model', ref: ref('fast') },
      { job: 'planner', slot: 'backup', ref: ref('old') },
    ]);
  });

  it('gives no change for a job already using the suggestion, and none for an unticked job', () => {
    const assignments: Assignments = { ...NONE, writer: { model: ref('fast'), backup: null } };
    expect(assignmentChangesOf(['writer'], suggestions, assignments)).toEqual([]);
    expect(assignmentChangesOf([], suggestions, NONE)).toEqual([]);
  });

  it('gives no change for a job with no suggestion', () => {
    const none = suggestionsOf([], PROVIDERS);
    expect(assignmentChangesOf(['writer', 'planner'], none, NONE)).toEqual([]);
  });
});

/** The writer's saved model, as the assignments the plan reads. */
function savedWriter(model: ModelRef | null): Pick<Assignments, 'writer'> {
  return { writer: { model, backup: null } };
}

describe('testAssignPlanOf: the Reviews code choice (D76, AC1, AC2, AC4, AC5, AC6)', () => {
  it('AC1: with one tested model that passed all three, the reviewer suggests it and both jobs save it', () => {
    const only = [tested('only', { tokensPerSecond: 40 })];
    const plan = testAssignPlanOf(only, PROVIDERS, savedWriter(null), true, false);
    expect(plan.suggestions.reviewer).toEqual({ ref: ref('only'), reason: null });
    expect(plan.sameOffered).toBe(false);
    expect(plan.note).toBe(true);
    expect(assignmentChangesOf(['writer', 'reviewer'], plan.suggestions, NONE, only)).toEqual([
      { job: 'writer', slot: 'model', ref: ref('only') },
      { job: 'reviewer', slot: 'model', ref: ref('only') },
    ]);
  });

  it('AC2: with two qualifying models the reviewer is not the writer model, and it follows Writes code', () => {
    const pair = [
      tested('fast', { tokensPerSecond: 90 }),
      tested('review-only', { editRun: 'failed', tokensPerSecond: 30 }),
    ];
    const ticked = testAssignPlanOf(pair, PROVIDERS, savedWriter(null), true, false);
    expect(ticked.writerModel).toEqual(ref('fast'));
    expect(ticked.suggestions.reviewer.ref).toEqual(ref('review-only'));

    // Unticked, with no saved writer, the writer model is the writer's suggestion, still the fastest.
    const unticked = testAssignPlanOf(pair, PROVIDERS, savedWriter(null), false, false);
    expect(unticked.writerModel).toEqual(ref('fast'));
    expect(unticked.suggestions.reviewer.ref).toEqual(ref('review-only'));

    // A saved writer that differs from the suggestion: unticked, it is the writer model, so the reviewer moves.
    const saved = testAssignPlanOf(pair, PROVIDERS, savedWriter(ref('review-only')), false, false);
    expect(saved.writerModel).toEqual(ref('review-only'));
    expect(saved.suggestions.reviewer.ref).toEqual(ref('fast'));
    expect(saved.sameOffered).toBe(true);

    // Ticked, the writer model is its suggestion, and the reviewer moves back to the other model.
    const savedTicked = testAssignPlanOf(
      pair,
      PROVIDERS,
      savedWriter(ref('review-only')),
      true,
      false,
    );
    expect(savedTicked.writerModel).toEqual(ref('fast'));
    expect(savedTicked.suggestions.reviewer.ref).toEqual(ref('review-only'));
  });

  it('AC4: the checkbox is off by default, shows when it can change the choice, and picks the writer model', () => {
    const pair = [
      tested('fast', { tokensPerSecond: 90 }),
      tested('review-only', { editRun: 'failed', tokensPerSecond: 30 }),
    ];
    const off = testAssignPlanOf(pair, PROVIDERS, savedWriter(null), true, false);
    expect(off.sameOffered).toBe(true);
    expect(off.sameOn).toBe(false);
    expect(off.suggestions.reviewer.ref).toEqual(ref('review-only'));
    expect(off.note).toBe(false);

    const on = testAssignPlanOf(pair, PROVIDERS, savedWriter(null), true, true);
    expect(on.sameOn).toBe(true);
    expect(on.suggestions.reviewer.ref).toEqual(ref('fast'));
    expect(on.note).toBe(true);
    // The box stays visible once ticked: it compares with the first suggestion, not the final model.
    expect(on.sameOffered).toBe(true);
  });

  it('AC4: the checkbox is hidden when the writer model does not qualify, and its state then has no effect', () => {
    const pair = [
      tested('fast', { tokensPerSecond: 90 }),
      tested('review-only', { editRun: 'failed', tokensPerSecond: 30 }),
      tested('weak', { toolUse: 'failed', editRun: 'failed', tokensPerSecond: 99 }),
    ];
    const hidden = testAssignPlanOf(pair, PROVIDERS, savedWriter(ref('weak')), false, true);
    expect(hidden.writerModel).toEqual(ref('weak'));
    expect(hidden.sameOffered).toBe(false);
    expect(hidden.sameOn).toBe(false);
    expect(hidden.suggestions.reviewer.ref).toEqual(ref('fast'));
    expect(hidden.note).toBe(false);
  });

  it('AC4: the checkbox is hidden when the writer model is already the first suggestion', () => {
    const only = [tested('only', { tokensPerSecond: 40 })];
    const hidden = testAssignPlanOf(only, PROVIDERS, savedWriter(null), true, true);
    expect(hidden.sameOffered).toBe(false);
    expect(hidden.sameOn).toBe(false);
    expect(hidden.suggestions.reviewer.ref).toEqual(ref('only'));
    expect(hidden.note).toBe(true);
  });

  it('AC5: the note shows exactly when the model Reviews code would save is the writer model', () => {
    expect(SAME_MODEL_NOTE).toBe(
      'Same model as Writes code. A different model gives a more independent review.',
    );
    const pair = [
      tested('fast', { tokensPerSecond: 90 }),
      tested('review-only', { editRun: 'failed', tokensPerSecond: 30 }),
    ];
    expect(testAssignPlanOf(pair, PROVIDERS, savedWriter(null), true, false).note).toBe(false);
    expect(testAssignPlanOf(pair, PROVIDERS, savedWriter(null), true, true).note).toBe(true);
    const none = testAssignPlanOf([], PROVIDERS, savedWriter(null), true, true);
    expect(none.suggestions.reviewer.ref).toBeNull();
    expect(none.note).toBe(false);
  });

  it('AC6: a removed provider is not a qualifying writer model, so the checkbox is hidden', () => {
    const pair = [
      tested('fast', { tokensPerSecond: 90 }),
      tested('review-only', { editRun: 'failed', tokensPerSecond: 30 }),
    ];
    const gone = testAssignPlanOf(
      pair,
      PROVIDERS,
      savedWriter(ref('gone', 'p-removed')),
      false,
      true,
    );
    expect(gone.writerModel).toEqual(ref('gone', 'p-removed'));
    expect(gone.sameOffered).toBe(false);
    expect(gone.suggestions.reviewer.ref).toEqual(ref('fast'));
    expect(gone.note).toBe(false);
  });

  it('AC6: the choice Save and use sends is the one the card shows', () => {
    const pair = [
      tested('fast', { tokensPerSecond: 90 }),
      tested('review-only', { editRun: 'failed', tokensPerSecond: 30 }),
    ];
    const plan = testAssignPlanOf(pair, PROVIDERS, savedWriter(null), true, true);
    expect(assignmentChangesOf(['writer', 'reviewer'], plan.suggestions, NONE, pair)).toEqual([
      { job: 'writer', slot: 'model', ref: ref('fast') },
      { job: 'reviewer', slot: 'model', ref: ref('fast') },
    ]);
  });
});
