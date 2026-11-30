// The human-only actions (D3) and their request and result shapes. Shared by both sides, so it
// must not import Node, Electron or DOM APIs. Main's channel (src/main/human/channel.ts) checks
// every request with parseHumanActionRequest before it looks at a gesture (D33).
//
// The reasons returned by the guard are fixed text: they never echo a value from the request.

import { type ProjectRules, parseRules } from './project-rules';

/** The five actions that exist only as UI actions: a user gesture in the app's window (D3, D33). */
export const HUMAN_ACTION_IDS = [
  'approve-spec',
  'approve-result',
  'mark-done',
  'change-rules',
  'edit-approved-spec',
] as const;

export type HumanActionId = (typeof HUMAN_ACTION_IDS)[number];

/**
 * The four actions that name a feature: their request carries a feature slug (D33). `change-rules` is not among
 * them: a rules change names no feature, so it has its own request (ChangeRulesRequest, p4-add-project-wizard, D47).
 */
export type FeatureActionId = Exclude<HumanActionId, 'change-rules'>;

/** Longest feature slug, in characters. */
export const MAX_FEATURE_LENGTH = 64;

/** A feature slug: lowercase letters and digits, joined by single dashes. */
export const FEATURE_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * The id of the dev project: the spike root in an unpackaged run (p4-project-store, D40). It cannot
 * clash with a project id, because those are UUIDs.
 */
export const DEV_PROJECT_ID = 'dev';

/** A project id: a lowercase UUID, as the project store makes them (D40). */
export const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The payload a feature action carries: which action, for which project (D40), and for which feature.
 * The project is `dev` or a project id from the store.
 */
export interface HumanActionRequest {
  action: FeatureActionId;
  project: string;
  feature: string;
}

/**
 * The payload of the rules change (p4-add-project-wizard, D47): which project, and its new rules. The rules are the
 * checked result of parseRules, with the defaults filled in. The dev project has no stored rules, so it is refused.
 */
export interface ChangeRulesRequest {
  action: 'change-rules';
  project: string;
  rules: ProjectRules;
}

/** Any request the human-only channel accepts. */
export type HumanRequest = HumanActionRequest | ChangeRulesRequest;

/** True when `value` is `dev` or a lowercase project UUID. */
export function isProjectId(value: unknown): value is string {
  return typeof value === 'string' && (value === DEV_PROJECT_ID || PROJECT_ID_PATTERN.test(value));
}

/**
 * Why a request was refused. `untrusted-sender`: not the app's window. `invalid`: the guard failed.
 * `refused`: a registered handler declined, with its own fixed reason (p3-spec-lock, D36).
 */
export type HumanActionRefusal =
  'untrusted-sender' | 'invalid' | 'no-gesture' | 'not-available' | 'refused';

export type HumanActionResult =
  { ok: true } | { ok: false; code: HumanActionRefusal; reason: string };

/** Outcome of the guard: the checked request, or the fixed reason it was refused. */
export type HumanActionParse = { ok: true; request: HumanRequest } | { ok: false; reason: string };

/** True when `value` is one of the five human action ids. */
export function isHumanActionId(value: unknown): value is HumanActionId {
  return typeof value === 'string' && (HUMAN_ACTION_IDS as readonly string[]).includes(value);
}

/** True when `value` is one of the four feature action ids (every id but change-rules). */
function isFeatureActionId(value: unknown): value is FeatureActionId {
  return isHumanActionId(value) && value !== 'change-rules';
}

function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

/**
 * Checks a feature action received over IPC. It must have exactly the keys `action`, `project` and `feature`, an id
 * from the four feature actions, a project that is `dev` or a project id, and a feature slug of at most 64 characters.
 */
function parseFeatureRequest(record: Record<string, unknown>, keys: string[]): HumanActionParse {
  if (keys.length !== 3 || keys[0] !== 'action' || keys[1] !== 'feature' || keys[2] !== 'project') {
    return fail('the request must have exactly the fields action, project and feature');
  }
  const action = record['action'];
  if (!isFeatureActionId(action)) {
    return fail(`action must be one of ${HUMAN_ACTION_IDS.join(', ')}`);
  }
  const project = record['project'];
  if (!isProjectId(project)) {
    return fail('project must be dev or a project id');
  }
  const feature = record['feature'];
  if (
    typeof feature !== 'string' ||
    feature.length > MAX_FEATURE_LENGTH ||
    !FEATURE_SLUG_PATTERN.test(feature)
  ) {
    return fail(
      `feature must be a lowercase slug of letters, digits and single dashes, at most ${MAX_FEATURE_LENGTH} characters`,
    );
  }
  return { ok: true, request: { action, project, feature } };
}

/**
 * Checks a rules change received over IPC. It must have exactly the keys `action`, `project` and `rules`; the project
 * must be a project id other than `dev`; and the rules must pass parseRules, which gives the full rules.
 */
function parseChangeRulesRequest(
  record: Record<string, unknown>,
  keys: string[],
): HumanActionParse {
  if (keys.length !== 3 || keys[0] !== 'action' || keys[1] !== 'project' || keys[2] !== 'rules') {
    return fail('the request must have exactly the fields action, project and rules');
  }
  const project = record['project'];
  if (!isProjectId(project)) {
    return fail('project must be dev or a project id');
  }
  if (project === DEV_PROJECT_ID) {
    return fail('the dev project has no stored rules');
  }
  const rules = parseRules(record['rules']);
  if (!rules.ok) return fail(rules.reason);
  return { ok: true, request: { action: 'change-rules', project, rules: rules.rules } };
}

/**
 * Checks a value received over IPC. It must be a plain object. The `change-rules` action has its own exact shape
 * (parseChangeRulesRequest). Every other action must have exactly the keys `action`, `project` and `feature`, a
 * feature id, a project that is `dev` or a project id, and a feature slug. Nothing else is accepted, and no reason
 * echoes a value from the request.
 */
export function parseHumanActionRequest(value: unknown): HumanActionParse {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return fail('the request must be an object');
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    return fail('the request must be a plain object');
  }
  const keys = Object.keys(value).sort();
  const record = value as Record<string, unknown>;
  if (record['action'] === 'change-rules') {
    return parseChangeRulesRequest(record, keys);
  }
  return parseFeatureRequest(record, keys);
}
