// The Projects screen's shared model (p4-projects-screen, D46): the overview a project list is built from, the
// pure derivations the cards and the side panel show, and the guard for the project action channel. Shared
// by both sides, so it imports only from src/shared/ and no Node, Electron or DOM API. Main builds the
// overview (src/main/projects/overview.ts); the renderer derives every text from it with these functions.
// No derived text contains a node id: the feature slug is the only value inserted into a text.

import { isProjectId } from './human-actions';
import type { ProjectRules, RoundLimit } from './project-rules';
import { type PathId, STAGE_IDS, type StageView, stageLabel, stageOf } from './workflow';

// ---------------------------------------------------------------------------------------------
// Environments, labels and filters
// ---------------------------------------------------------------------------------------------

export const ENVIRONMENT_KINDS = ['local', 'wsl', 'ssh', 'container'] as const;

export type EnvironmentKind = (typeof ENVIRONMENT_KINDS)[number];

export const ENVIRONMENT_LABELS: Readonly<Record<EnvironmentKind, string>> = {
  local: 'This computer',
  wsl: 'WSL',
  ssh: 'Server',
  container: 'Container',
};

/** The filter tab ids: every project, or one environment kind. */
export type ProjectFilter = 'all' | EnvironmentKind;

/** The filter tab labels, plural where the design has it. */
export const FILTER_LABELS: Readonly<Record<ProjectFilter, string>> = {
  all: 'All',
  local: 'This computer',
  wsl: 'WSL',
  ssh: 'Servers',
  container: 'Containers',
};

// ---------------------------------------------------------------------------------------------
// The overview: the facts main keeps for each project
// ---------------------------------------------------------------------------------------------

/** One open feature of a project: any node other than idle and closed. */
export interface OpenFeature {
  feature: string;
  node: PathId;
  stage: StageView;
  /** The ledger's current round while implementing or reviewing, null otherwise. */
  round: number | null;
  /** The newest modification time of the folder's known files, in ms. */
  newestMtime: number;
  /** The SPECS.md `ticket`, cleaned by ticketTextOf (p6-stepper-and-header, D56); '' when absent. */
  ticket: string;
}

/** A shipped feature: a closed folder whose SUMMARY.md is present. */
export interface ShippedFeature {
  feature: string;
  /** The SUMMARY.md modification time, in ms. */
  closedAt: number;
  /** The SPECS.md `ticket`, cleaned by ticketTextOf (p6-stepper-and-header, D56); '' when absent. */
  ticket: string;
}

/** The most characters of a ticket the overview keeps (p6-stepper-and-header). */
export const MAX_TICKET_CHARS = 64;

/**
 * The ticket an overview keeps: the SPECS.md `ticket` with its control characters removed, trimmed and cut to 64
 * characters (then trimmed again, so a cut never leaves a space at the end). '' for an absent value.
 */
export function ticketTextOf(value: string): string {
  // eslint-disable-next-line no-control-regex -- the control characters are what this removes
  const plain = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return Array.from(plain).slice(0, MAX_TICKET_CHARS).join('').trimEnd();
}

export interface ProjectOverview {
  id: string;
  name: string;
  kind: EnvironmentKind;
  /** The project root, or `<server name>:<root>` for an SSH project whose server is saved (locationOf). */
  location: string;
  state: 'connected' | 'unreachable';
  /** False for the dev project, which is not in the store. */
  removable: boolean;
  roundLimit: RoundLimit;
  /** The project's rules, so the Rules dialog shows the current values (p4-add-project-wizard, D47). */
  rules: ProjectRules;
  /** The open features, in folder order. */
  open: OpenFeature[];
  /** Closed features whose closedAt is within the last 7 days of the overview's `now`. */
  shipped: ShippedFeature[];
  /** Every closed feature whose SUMMARY.md is present, with no time window (p5-workspace-shell, D50). */
  history: ShippedFeature[];
}

export interface ProjectsOverview {
  projects: ProjectOverview[];
  now: number;
}

// ---------------------------------------------------------------------------------------------
// Decisions and the card
// ---------------------------------------------------------------------------------------------

/** The four nodes that wait for the user: a decision is needed before the feature can go on. */
export type DecisionNode = 'spec-drafted' | 'spec-changed' | 'paused' | 'build-done';

const DECISION_NODES: readonly DecisionNode[] = [
  'spec-drafted',
  'spec-changed',
  'paused',
  'build-done',
];

/** True for the four decision nodes. */
export function isDecision(node: PathId): node is DecisionNode {
  return (DECISION_NODES as readonly PathId[]).includes(node);
}

/** The reason every disabled action in this model gives (Design §1). */
export const LATER_REASON = 'Opens in the workspace in a later phase';

/** The state text of an unreachable project's card. */
export const UNREACHABLE_TEXT = "Can't reach the folder";

/** The newest first: the greatest newestMtime. A tie keeps the first one in the list. */
function newestFirst<T>(items: readonly T[], key: (item: T) => number): T[] {
  return [...items].sort((a, b) => key(b) - key(a));
}

/**
 * The open feature a card shows: the decision feature with the newest newestMtime when there is one, else the
 * newest open feature, else null.
 */
export function cardFeature(project: ProjectOverview): OpenFeature | null {
  const decisions = project.open.filter((feature) => isDecision(feature.node));
  const newestDecision = newestFirst(decisions, (feature) => feature.newestMtime)[0];
  if (newestDecision !== undefined) return newestDecision;
  return newestFirst(project.open, (feature) => feature.newestMtime)[0] ?? null;
}

/**
 * What an enabled card action does: Reconnect calls the project action, a workspace action opens the Workspace on
 * the project (with the feature selected, or the New feature item when feature is null), and `later` is disabled
 * (p5-workspace-shell, Design §8).
 */
export type CardActionTarget =
  { kind: 'reconnect' } | { kind: 'workspace'; feature: string | null } | { kind: 'later' };

/** One action on a card. `enabled` is false for every action a later phase wires (Design §1, §8). */
export interface CardAction {
  label: string;
  tone: 'decision' | 'normal';
  enabled: boolean;
  /** The reason the action is disabled, or '' for an enabled one. */
  reason: string;
  target: CardActionTarget;
}

/** What a card shows: its stage, the state text and its one action. */
export interface CardView {
  stage: StageView;
  stateText: string;
  action: CardAction;
}

function later(label: string, tone: CardAction['tone']): CardAction {
  return { label, tone, enabled: false, reason: LATER_REASON, target: { kind: 'later' } };
}

/** An enabled action that opens the Workspace on the project (Design §8). */
function opensWorkspace(
  label: string,
  tone: CardAction['tone'],
  feature: string | null,
): CardAction {
  return { label, tone, enabled: true, reason: '', target: { kind: 'workspace', feature } };
}

/** The label, the Needs you line and the decision action of each decision node. */
const DECISION_TEXT: Readonly<Record<DecisionNode, { line: string; action: string }>> = {
  'spec-drafted': { line: 'Approve the spec', action: 'Approve spec' },
  'spec-changed': { line: 'The spec changed since it was approved', action: 'Approve spec again' },
  paused: { line: 'Build paused for a spec problem', action: 'Decide' },
  'build-done': { line: 'Review the result', action: 'Review result' },
};

/** The round text of a building feature: `round <n> of <limit>`, or `building` when the round is unknown. */
function roundText(feature: OpenFeature, limit: RoundLimit): string {
  return feature.round === null ? 'building' : `round ${feature.round} of ${limit}`;
}

/** The card of a project (Design §1 table). The texts are fixed; the feature slug is the only inserted value. */
export function cardView(project: ProjectOverview): CardView {
  const feature = cardFeature(project);
  if (project.state === 'unreachable') {
    return {
      stage: feature === null ? stageOf('idle') : stageOf(feature.node),
      stateText: UNREACHABLE_TEXT,
      action: {
        label: 'Reconnect',
        tone: 'normal',
        enabled: true,
        reason: '',
        target: { kind: 'reconnect' },
      },
    };
  }
  if (feature === null) {
    return {
      stage: stageOf('idle'),
      stateText: 'Nothing in progress',
      action: opensWorkspace('New feature', 'normal', null),
    };
  }
  const f = feature.feature;
  const stage = stageOf(feature.node);
  switch (feature.node) {
    case 'spec-drafted':
      return {
        stage,
        stateText: `${f} · spec needs you`,
        action: later(DECISION_TEXT['spec-drafted'].action, 'decision'),
      };
    case 'spec-changed':
      return {
        stage,
        stateText: `${f} · spec changed since approval`,
        action: later(DECISION_TEXT['spec-changed'].action, 'decision'),
      };
    case 'paused':
      return {
        stage,
        stateText: `${f} · build paused, spec problem`,
        action: later(DECISION_TEXT.paused.action, 'decision'),
      };
    case 'build-done':
      return {
        stage,
        stateText: `${f} · result ready for review`,
        action: later(DECISION_TEXT['build-done'].action, 'decision'),
      };
    case 'implementing':
    case 'reviewing':
      return {
        stage,
        stateText: `${f} · ${roundText(feature, project.roundLimit)}`,
        action: later('Watch build', 'normal'),
      };
    case 'spec-approved':
      return {
        stage,
        stateText: `${f} · spec approved, build not started`,
        action: later('Start build', 'normal'),
      };
    case 'planning':
    case 'plan-approved':
      return {
        stage,
        stateText: `${f} · planning`,
        action: opensWorkspace('Continue planning', 'normal', f),
      };
    default:
      // idle and closed are never open features (Design §4); they read as no open feature.
      return {
        stage: stageOf('idle'),
        stateText: 'Nothing in progress',
        action: opensWorkspace('New feature', 'normal', null),
      };
  }
}

// ---------------------------------------------------------------------------------------------
// The side panel
// ---------------------------------------------------------------------------------------------

/** A feature of a connected project, with its project. */
interface ConnectedFeature {
  project: ProjectOverview;
  feature: OpenFeature;
}

/** The open features of the connected projects, in project order. Unreachable projects are left out. */
function connectedOpen(overview: ProjectsOverview): ConnectedFeature[] {
  return overview.projects
    .filter((project) => project.state === 'connected')
    .flatMap((project) => project.open.map((feature) => ({ project, feature })));
}

/** One Needs you item: a decision waiting on the user, with its project. */
export interface NeedsYouItem {
  projectId: string;
  /** `<project name> · <feature slug>`. */
  title: string;
  line: string;
  actionLabel: string;
}

/** One decision for each open decision feature of each connected project, newest first. */
export function needsYou(overview: ProjectsOverview): NeedsYouItem[] {
  const decisions = connectedOpen(overview).filter(({ feature }) => isDecision(feature.node));
  return newestFirst(decisions, ({ feature }) => feature.newestMtime).map(
    ({ project, feature }) => {
      const node = feature.node as DecisionNode;
      return {
        projectId: project.id,
        title: `${project.name} · ${feature.feature}`,
        line: DECISION_TEXT[node].line,
        actionLabel: DECISION_TEXT[node].action,
      };
    },
  );
}

/** One Running item: a feature being built or reviewed. */
export interface RunningItem {
  /** `<project name> · <feature slug>`. */
  title: string;
  line: string;
}

/** One item for each implementing or reviewing feature of each connected project, newest first. */
export function running(overview: ProjectsOverview): RunningItem[] {
  const building = connectedOpen(overview).filter(
    ({ feature }) => feature.node === 'implementing' || feature.node === 'reviewing',
  );
  return newestFirst(building, ({ feature }) => feature.newestMtime).map(({ project, feature }) => {
    const reviewing = feature.node === 'reviewing';
    const word = reviewing ? 'Review' : 'Build';
    const line =
      feature.round === null
        ? reviewing
          ? 'Reviewing'
          : 'Building'
        : `${word} round ${feature.round} of ${project.roundLimit}`;
    return { title: `${project.name} · ${feature.feature}`, line };
  });
}

/** One Shipped this week item. */
export interface ShippedItem {
  /** The feature slug. */
  title: string;
  projectName: string;
  closedAt: number;
}

/**
 * Every shipped feature of every project, unreachable projects included (their facts stay cached, Design §4),
 * newest first. The model already holds only the last 7 days.
 */
export function shippedThisWeek(overview: ProjectsOverview): ShippedItem[] {
  const shipped = overview.projects.flatMap((project) =>
    project.shipped.map((item) => ({ project, item })),
  );
  return newestFirst(shipped, ({ item }) => item.closedAt).map(({ project, item }) => ({
    title: item.feature,
    projectName: project.name,
    closedAt: item.closedAt,
  }));
}

// ---------------------------------------------------------------------------------------------
// The stage bar
// ---------------------------------------------------------------------------------------------

/** One segment of the six-segment stage bar. */
export type StageSegment = 'done' | 'current' | 'paused' | 'todo';

/** The index of a stage in the six stages, in order. */
function stageIndex(view: StageView): number {
  return STAGE_IDS.indexOf(view.stage);
}

/** Six segments: the stages before the current one are done; the current one is current, or paused. */
export function stageSegments(view: StageView): StageSegment[] {
  const current = stageIndex(view);
  return STAGE_IDS.map((_, index) => {
    if (index < current) return 'done';
    if (index === current) return view.paused ? 'paused' : 'current';
    return 'todo';
  });
}

/** The accessible name of the stage bar, for example `Stage: Spec, 3 of 6`. */
export function stageAriaLabel(view: StageView): string {
  return `Stage: ${stageLabel(view)}, ${stageIndex(view) + 1} of ${STAGE_IDS.length}`;
}

// ---------------------------------------------------------------------------------------------
// Filters and locations
// ---------------------------------------------------------------------------------------------

/** The number of projects under each filter. */
export type FilterCounts = Readonly<Record<ProjectFilter, number>>;

export function filterCounts(overview: ProjectsOverview): FilterCounts {
  const counts: Record<ProjectFilter, number> = {
    all: overview.projects.length,
    local: 0,
    wsl: 0,
    ssh: 0,
    container: 0,
  };
  for (const project of overview.projects) counts[project.kind] += 1;
  return counts;
}

/** The projects under a filter, in the overview's order (the store order, the dev project first). */
export function filterProjects(
  overview: ProjectsOverview,
  filter: ProjectFilter,
): ProjectOverview[] {
  return overview.projects.filter((project) => filter === 'all' || project.kind === filter);
}

/**
 * The location a card shows: the root, except for an SSH project whose saved server is found, which shows
 * `<server name>:<root>`. `serverName` is null when the server is not saved.
 */
export function locationOf(kind: EnvironmentKind, root: string, serverName: string | null): string {
  if (kind === 'ssh' && serverName !== null) return `${serverName}:${root}`;
  return root;
}

// ---------------------------------------------------------------------------------------------
// The project action guard (AC2)
// ---------------------------------------------------------------------------------------------

/** The three project actions (Design §2). */
export const PROJECT_ACTION_IDS = ['rename', 'remove', 'reconnect'] as const;

export type ProjectActionId = (typeof PROJECT_ACTION_IDS)[number];

export type ProjectActionRequest =
  | { action: 'rename'; project: string; name: string }
  | { action: 'remove' | 'reconnect'; project: string };

/** The refusal codes of a project action, the same names the human channel uses for its own refusals. */
export type ProjectActionRefusal = 'untrusted-sender' | 'invalid' | 'no-gesture' | 'refused';

export type ProjectActionResult =
  { ok: true } | { ok: false; code: ProjectActionRefusal; reason: string };

/** The longest name a rename request may carry, in characters. The store checks the real rule. */
export const MAX_ACTION_NAME_LENGTH = 200;

export type ProjectActionParse =
  { ok: true; request: ProjectActionRequest } | { ok: false; reason: string };

function failAction(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

function isProjectActionId(value: unknown): value is ProjectActionId {
  return typeof value === 'string' && (PROJECT_ACTION_IDS as readonly string[]).includes(value);
}

/**
 * Checks a project action received over IPC. It must be a plain object (its prototype is Object.prototype or
 * null) with exactly these keys: `action` and `project` for remove and reconnect; `action`, `name` and `project`
 * for rename. `action` must be one of the three, `project` must pass isProjectId, and `name` must be a string of
 * at most 200 characters. The reasons are fixed and never echo a value from the input.
 */
export function parseProjectActionRequest(value: unknown): ProjectActionParse {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return failAction('the request must be an object');
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    return failAction('the request must be a plain object');
  }
  const record = value as Record<string, unknown>;
  const action = record['action'];
  if (!isProjectActionId(action)) {
    return failAction(`action must be one of ${PROJECT_ACTION_IDS.join(', ')}`);
  }
  const expected = action === 'rename' ? ['action', 'name', 'project'] : ['action', 'project'];
  const keys = Object.keys(record).sort();
  if (keys.length !== expected.length || keys.some((key, i) => key !== expected[i])) {
    return failAction(`the request must have exactly the fields ${expected.join(', ')}`);
  }
  const project = record['project'];
  if (!isProjectId(project)) {
    return failAction('project must be dev or a project id');
  }
  if (action !== 'rename') {
    return { ok: true, request: { action, project } };
  }
  const name = record['name'];
  if (typeof name !== 'string' || name.length > MAX_ACTION_NAME_LENGTH) {
    return failAction(`name must be a string of at most ${MAX_ACTION_NAME_LENGTH} characters`);
  }
  return { ok: true, request: { action, project, name } };
}
