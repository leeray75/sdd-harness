// The Workspace header's stepper and lock chip (p6-stepper-and-header, AC1, AC2, AC4): src/shared/stage-stepper.ts.
// Every row of the current-stage table in Design §2 is checked, and so is the lock state of every path node.

import { describe, expect, it } from 'vitest';
import {
  LOCK_TEXTS,
  lockOf,
  type StepperInput,
  type StepperItem,
  stepperOf,
  STAGE_LINES,
} from '../../src/shared/stage-stepper';
import { EVENT_IDS, NODE_IDS, PATH_IDS, STAGE_IDS, STAGE_LABELS } from '../../src/shared/workflow';

/** The current item of a stepper, or null when none is current. */
function currentOf(items: StepperItem[]): StepperItem | null {
  const current = items.filter((item) => item.state === 'current');
  expect(current.length).toBeLessThanOrEqual(1);
  return current[0] ?? null;
}

/** The current stage and tone of a stepper, and the list of its states, for a compact table check. */
function summary(input: StepperInput) {
  const items = stepperOf(input);
  const current = currentOf(items);
  return {
    count: items.length,
    current: current === null ? null : current.stage,
    tone: current === null ? null : current.tone,
    status: current === null ? null : current.status,
  };
}

describe('stepperOf: the six items', () => {
  it('returns six items in the stage order, numbered 1 to 6, with the stage labels', () => {
    const items = stepperOf({ kind: 'new' });
    expect(items.map((item) => item.stage)).toEqual([...STAGE_IDS]);
    expect(items.map((item) => item.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(items.map((item) => item.label)).toEqual(STAGE_IDS.map((id) => STAGE_LABELS[id]));
  });

  it('always has six items, whatever the input', () => {
    const inputs: StepperInput[] = [
      { kind: 'new' },
      { kind: 'session', started: false, questionOpen: false },
      { kind: 'session', started: true, questionOpen: true },
      ...PATH_IDS.map((node) => ({ kind: 'feature' as const, node, questionOpen: false })),
    ];
    for (const input of inputs) expect(stepperOf(input)).toHaveLength(6);
  });
});

describe('stepperOf: the current stage and its tone (Design §2 table)', () => {
  it('new is Start, amber, waiting on you', () => {
    expect(summary({ kind: 'new' })).toEqual({
      count: 6,
      current: 'start',
      tone: 'amber',
      status: 'waiting on you',
    });
  });

  it('a session not started is Start, amber', () => {
    expect(summary({ kind: 'session', started: false, questionOpen: false })).toEqual({
      count: 6,
      current: 'start',
      tone: 'amber',
      status: 'waiting on you',
    });
  });

  it('a started session is Plan, blue, or amber while a question is open', () => {
    expect(summary({ kind: 'session', started: true, questionOpen: false })).toMatchObject({
      current: 'plan',
      tone: 'blue',
      status: 'in progress',
    });
    expect(summary({ kind: 'session', started: true, questionOpen: true })).toMatchObject({
      current: 'plan',
      tone: 'amber',
      status: 'waiting on you',
    });
  });

  const rows: Array<[StepperInput, string, string, string]> = [
    [{ kind: 'feature', node: 'idle', questionOpen: false }, 'start', 'amber', 'waiting on you'],
    [{ kind: 'feature', node: 'planning', questionOpen: false }, 'plan', 'blue', 'in progress'],
    [{ kind: 'feature', node: 'planning', questionOpen: true }, 'plan', 'amber', 'waiting on you'],
    [
      { kind: 'feature', node: 'plan-approved', questionOpen: false },
      'plan',
      'blue',
      'in progress',
    ],
    [
      { kind: 'feature', node: 'spec-drafted', questionOpen: false },
      'spec',
      'amber',
      'waiting on you',
    ],
    [
      { kind: 'feature', node: 'spec-changed', questionOpen: false },
      'spec',
      'amber',
      'waiting on you',
    ],
    [
      { kind: 'feature', node: 'spec-approved', questionOpen: false },
      'build',
      'amber',
      'waiting on you',
    ],
    [
      { kind: 'feature', node: 'implementing', questionOpen: false },
      'build',
      'blue',
      'in progress',
    ],
    [{ kind: 'feature', node: 'reviewing', questionOpen: false }, 'build', 'blue', 'in progress'],
    [{ kind: 'feature', node: 'paused', questionOpen: false }, 'build', 'amber', 'waiting on you'],
    [
      { kind: 'feature', node: 'build-done', questionOpen: false },
      'review',
      'amber',
      'waiting on you',
    ],
  ];
  for (const [input, stage, tone, status] of rows) {
    const label = input.kind === 'feature' ? input.node : input.kind;
    it(`${label} gives ${stage}, ${tone}, ${status}`, () => {
      expect(summary(input)).toMatchObject({ current: stage, tone, status });
    });
  }

  it('a closed feature has six done green items and no current one', () => {
    const items = stepperOf({ kind: 'feature', node: 'closed', questionOpen: false });
    expect(currentOf(items)).toBeNull();
    expect(items.every((item) => item.state === 'done' && item.tone === 'green')).toBe(true);
    expect(items.map((item) => item.status)).toEqual(STAGE_IDS.map((id) => STAGE_LINES[id]));
  });
});

describe('stepperOf: done and future items', () => {
  it('the stages before the current one are done and green, the later ones future and grey', () => {
    const items = stepperOf({ kind: 'feature', node: 'implementing', questionOpen: false });
    expect(items.map((item) => item.state)).toEqual([
      'done',
      'done',
      'done',
      'current',
      'future',
      'future',
    ]);
    expect(items.slice(0, 3).every((item) => item.tone === 'green')).toBe(true);
    expect(items.slice(4).every((item) => item.tone === 'grey')).toBe(true);
  });

  it('a done or future item keeps its fixed line', () => {
    const items = stepperOf({ kind: 'feature', node: 'spec-drafted', questionOpen: false });
    expect(items[0]?.status).toBe(STAGE_LINES.start);
    expect(items[1]?.status).toBe(STAGE_LINES.plan);
    expect(items[3]?.status).toBe(STAGE_LINES.build);
  });

  it('the fixed lines are the design lines', () => {
    expect(STAGE_LINES).toEqual({
      start: 'pick a source',
      plan: 'questions & plan',
      spec: 'you approve',
      build: 'code & review',
      review: 'you approve',
      done: 'ship & close',
    });
  });
});

describe('lockOf (AC2)', () => {
  const allowed = new Set(['spec-approved', 'implementing', 'reviewing', 'paused', 'build-done']);

  it('gives allowed for the five nodes after an approved spec, and locked for the other six path nodes', () => {
    for (const node of PATH_IDS) {
      expect(lockOf(node)).toBe(allowed.has(node) ? 'allowed' : 'locked');
    }
  });

  it('gives locked for null (a new item or a chat-only session)', () => {
    expect(lockOf(null)).toBe('locked');
  });

  it('has the two design texts', () => {
    expect(LOCK_TEXTS.allowed).toBe('Code changes allowed');
    expect(LOCK_TEXTS.locked).toBe('Code locked until a spec is approved');
  });
});

describe('no text names an id (AC1)', () => {
  it('no label, status or line contains a node id or an event id', () => {
    const inputs: StepperInput[] = [
      { kind: 'new' },
      { kind: 'session', started: true, questionOpen: true },
      ...PATH_IDS.map((node) => ({ kind: 'feature' as const, node, questionOpen: true })),
    ];
    const texts: string[] = [
      ...Object.values(LOCK_TEXTS),
      ...Object.values(STAGE_LINES),
      ...Object.values(STAGE_LABELS),
    ];
    for (const input of inputs) {
      for (const item of stepperOf(input)) texts.push(item.label, item.status);
    }
    const ids = [...NODE_IDS, ...EVENT_IDS];
    for (const text of texts) {
      for (const id of ids) expect(text.includes(id), `"${text}" contains ${id}`).toBe(false);
    }
  });
});
