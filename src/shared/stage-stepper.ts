// The stage stepper and the lock chip of the Workspace header (p6-stepper-and-header, Design §2). Pure: it imports
// only from src/shared/, and no Node, Electron or DOM API. It derives six items from what the screen shows: the New
// feature item, a chat-only session, or a feature's node from the engine (docs/design-notes.md §6, Stage stepper).
// No text here holds a node id or an event id: each text is fixed, and the stage labels are the plain-language ones.

import { type PathId, STAGE_IDS, STAGE_LABELS, type StageId, stageOf } from './workflow';

/** What the header shows: the New feature item, a chat-only session, or a feature at one node (D56 input). */
export type StepperInput =
  | { kind: 'new' }
  | { kind: 'session'; started: boolean; questionOpen: boolean }
  | { kind: 'feature'; node: PathId; questionOpen: boolean };

/** The colour of one item: a done one is green, a future one grey, the current one blue or amber. */
export type StepperTone = 'green' | 'blue' | 'amber' | 'grey';

/** One of the six stepper items, in stage order. `number` is 1 to 6. */
export interface StepperItem {
  stage: StageId;
  label: string;
  number: 1 | 2 | 3 | 4 | 5 | 6;
  state: 'done' | 'current' | 'future';
  tone: StepperTone;
  /** The text under the label: the fixed line, or `waiting on you` / `in progress` for the current item. */
  status: string;
}

/** The fixed line under each stage's label, shown while the stage is not the current one. */
export const STAGE_LINES: Readonly<Record<StageId, string>> = {
  start: 'pick a source',
  plan: 'questions & plan',
  spec: 'you approve',
  build: 'code & review',
  review: 'you approve',
  done: 'ship & close',
};

/** The status texts of the current item, by whether it waits on the user. */
const WAITING_TEXT = 'waiting on you';
const WORKING_TEXT = 'in progress';

/** The lock chip's text, by its state (Design §2). */
export const LOCK_TEXTS = {
  allowed: 'Code changes allowed',
  locked: 'Code locked until a spec is approved',
} as const;

/** Whether the code writer may change code. */
export type LockState = keyof typeof LOCK_TEXTS;

/** The nodes at which the spec is approved, so code changes are allowed. */
const ALLOWED_NODES: ReadonlySet<PathId> = new Set<PathId>([
  'spec-approved',
  'implementing',
  'reviewing',
  'paused',
  'build-done',
]);

/** The current position of the stepper: a stage (or none when the feature is closed) and whether it waits on the user. */
interface Current {
  closed: boolean;
  stage: StageId;
  waiting: boolean;
}

/** The current stage and its waiting flag for a path node (Design §2 table). */
function currentOfNode(node: PathId, questionOpen: boolean): Current {
  if (node === 'closed') return { closed: true, stage: 'done', waiting: false };
  const waiting = nodeWaits(node, questionOpen);
  return { closed: false, stage: stageOf(node).stage, waiting };
}

/** Whether a path node waits on the user. The planning node waits only while a question is open. */
function nodeWaits(node: PathId, questionOpen: boolean): boolean {
  switch (node) {
    case 'planning':
      return questionOpen;
    case 'plan-approved':
    case 'implementing':
    case 'reviewing':
      return false;
    case 'idle':
    case 'spec-drafted':
    case 'spec-changed':
    case 'spec-approved':
    case 'paused':
    case 'build-done':
    case 'closed':
      return true;
  }
}

/** The current position for each input (Design §2 table). */
function currentOf(input: StepperInput): Current {
  switch (input.kind) {
    case 'new':
      return { closed: false, stage: 'start', waiting: true };
    case 'session':
      return input.started
        ? { closed: false, stage: 'plan', waiting: input.questionOpen }
        : { closed: false, stage: 'start', waiting: true };
    case 'feature':
      return currentOfNode(input.node, input.questionOpen);
  }
}

/** The six stepper items, in stage order, for one input. A closed feature has six done items and no current one. */
export function stepperOf(input: StepperInput): StepperItem[] {
  const current = currentOf(input);
  const currentIndex = current.closed ? STAGE_IDS.length : STAGE_IDS.indexOf(current.stage);
  return STAGE_IDS.map((stage, index) => {
    const base = {
      stage,
      label: STAGE_LABELS[stage],
      number: (index + 1) as StepperItem['number'],
    };
    if (index < currentIndex || current.closed) {
      return { ...base, state: 'done', tone: 'green', status: STAGE_LINES[stage] };
    }
    if (index === currentIndex) {
      return {
        ...base,
        state: 'current',
        tone: current.waiting ? 'amber' : 'blue',
        status: current.waiting ? WAITING_TEXT : WORKING_TEXT,
      };
    }
    return { ...base, state: 'future', tone: 'grey', status: STAGE_LINES[stage] };
  });
}

/** The lock state of a feature's node, or of no node (a new item or a chat-only session), which is locked. */
export function lockOf(node: PathId | null): LockState {
  return node !== null && ALLOWED_NODES.has(node) ? 'allowed' : 'locked';
}
