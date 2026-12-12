// The planner chat run's shared contract (p5-planner-chat, D52): the fixed refusal reasons and reply texts, the claim
// refusal that goes back to the model, the run events and states, the stop and state request parsers, the token text
// and the error text of a kind. Shared by both sides, so it imports only from src/shared/ and no Node, Electron or DOM
// API. Main owns the runs (src/main/chat/runs.ts); the renderer only shows what it is sent.
//
// No text here echoes a value from an input, a key, an address, a header or a raw body.

import { parseReadRequest, type ChatParse, type ChatStep } from './chat-sessions';
import type { ModelSwitch } from './model-switch';

/** The refusals of a chat run request. Each is shown in the UI and returned to the caller. */
export const CHAT_RUN_REASONS = {
  noModel: 'No model is connected. Add one in Models and agents.',
  running: 'A reply is still being written.',
  notRunning: 'No reply is being written in this chat.',
  /** The card is not the session's open card (D53). */
  notOpen: 'This question can no longer be answered.',
  /** The choice is not an option of the card (D53). */
  badChoice: 'That choice is not one of the options.',
} as const;

/** The longest path shown in a progress step, in characters, the rest cut with an ellipsis (D53). */
const STEP_PATH_CHARS = 120;

/** The path text of a progress step: the call's own path, cut to 120 characters, or `the project` when it has none. */
export function stepPathText(path: string | null): string {
  if (path === null || path.trim() === '') return 'the project';
  const chars = Array.from(path);
  if (chars.length <= STEP_PATH_CHARS) return path;
  return `${chars.slice(0, STEP_PATH_CHARS - 1).join('')}…`;
}

/**
 * The fixed text of a progress step (D53): `Read <path>`, `Listed <path>`, `Searched the project`, `Wrote <path>`,
 * `Edited <path>` and `Read the ticket`. A refused call reads `Couldn't <verb>` instead. `path` is the call's own path
 * argument, or null. The planner's tools are the only ones named; any other reads as a plain check of the project.
 */
export function stepTextOf(tool: string, path: string | null, ok: boolean): string {
  const target = stepPathText(path);
  switch (tool) {
    case 'read_file':
      return ok ? `Read ${target}` : `Couldn't read ${target}`;
    case 'list_files':
      return ok ? `Listed ${target}` : `Couldn't list ${target}`;
    case 'search_text':
      return ok ? 'Searched the project' : "Couldn't search the project";
    case 'write_file':
      return ok ? `Wrote ${target}` : `Couldn't write ${target}`;
    case 'edit_file':
      return ok ? `Edited ${target}` : `Couldn't edit ${target}`;
    case 'read_ticket':
      return ok ? 'Read the ticket' : "Couldn't read the ticket";
    default:
      return ok ? 'Checked the project' : "Couldn't check the project";
  }
}

/** The event line text when the claim links a session to a feature (D53). */
export function featureStartedText(feature: string): string {
  return `Started the feature ${feature}`;
}

/** The event line text when a feature's spec is approved and locked (D53). */
export const SPEC_LOCKED_TEXT = 'Spec locked · code changes are now allowed';

/** The fixed texts saved as a reply when a run does not end in an answer (D52). */
export const CHAT_RUN_TEXTS = {
  stoppedEmpty: 'Stopped before any reply.',
  emptyReply: 'The planner sent an empty reply.',
  errors: {
    auth: 'The model server refused the key. Check the key and try again.',
    'rate-limit': 'The model server is busy (rate limit). Try again in a moment.',
    server: 'The model server had an error. Try again.',
    network: "Can't reach the model server. Check the address and your connection.",
    'bad-request': 'The model server rejected the request.',
    'turn-limit': 'The planner did not finish within its turn limit.',
    unreachable: "Can't reach the project's folder, so the reply stopped.",
    unknown: 'Something went wrong while writing the reply.',
  },
} as const;

/** The tool error text the model gets when a claim of a new feature folder is refused (D52). */
export const CLAIM_REASON =
  'not allowed: this chat can start only a new feature folder that no other chat uses';

/** The kinds of error text. An unknown kind is `unknown`. */
export type ChatErrorKind = keyof typeof CHAT_RUN_TEXTS.errors;

/** The fixed text of an error kind. A kind that is not one of the known kinds maps to `unknown`. */
export function errorTextOf(kind: string): string {
  const known = Object.prototype.hasOwnProperty.call(CHAT_RUN_TEXTS.errors, kind);
  const key: ChatErrorKind = known ? (kind as ChatErrorKind) : 'unknown';
  return CHAT_RUN_TEXTS.errors[key];
}

/** A run event pushed to the main window (`harness:chat-run`). */
export type ChatRunEvent =
  | { session: string; run: string; kind: 'start' }
  | { session: string; run: string; kind: 'text'; text: string }
  /**
   * A reply started again after a retry or a switch to the backup (p8-backup-switch-over, G3). `text` is the text to keep:
   * the run's earlier replies, with none of the dropped part. The window shows it in place of the live text.
   */
  | { session: string; run: string; kind: 'restart'; text: string }
  /** The reply switched to the backup model (G5): the fixed line's fields, shown above the reply as it is written. */
  | { session: string; run: string; kind: 'switched'; switched: ModelSwitch }
  | { session: string; run: string; kind: 'step'; step: ChatStep }
  | { session: string; run: string; kind: 'end' };

/**
 * The live state of a session's run: none, or the run id, the text streamed so far and the progress steps so far
 * (D53), so a reloaded window shows them. `switched` is set once the reply moved to the backup model (D68).
 */
export type RunState =
  | { running: false }
  | { running: true; run: string; text: string; steps: ChatStep[]; switched?: ModelSwitch };

/** Where a job's model comes from (G6): the project's policy, or the app's dev model. */
export type ModelSource = 'defaults' | 'self-hosted-only' | 'dev';

/** One job's model for the window (G6): the model name, or the fixed refusal text. Never an address, a header or a key. */
export interface JobModelRow {
  job: 'planner' | 'writer' | 'reviewer';
  model: string | null;
  refusal: string | null;
  /**
   * True while the job's main model's provider is offline (p8-backup-switch-over, G6). The state call always sets it; an
   * unset flag reads as not offline.
   */
  offline?: boolean;
}

/** A project's model state (G6): the source, and a row per job. */
export interface ProjectModelState {
  source: ModelSource;
  rows: JobModelRow[];
}

/**
 * The model state the window reads (G6). `connected` is true when a planner model is available app-wide (a planner
 * assignment whose provider is saved, or the dev model). `project` is set when the call names a known project.
 */
export interface ModelState {
  connected: boolean;
  project: ProjectModelState | null;
}

/** `{ project, session }`: the stop request, with exactly the keys of the read request. */
export function parseStopRequest(value: unknown): ChatParse<{ project: string; session: string }> {
  return parseReadRequest(value);
}

/** `{ project, session }`: the run state request, with exactly the keys of the read request. */
export function parseRunStateRequest(
  value: unknown,
): ChatParse<{ project: string; session: string }> {
  return parseReadRequest(value);
}

/**
 * The token text of an answered reply: `<n> tokens` below 1,000, `<x.y>k tokens` otherwise (one decimal, rounded), and
 * `1 token` for exactly one.
 */
export function tokensText(tokens: number): string {
  if (tokens === 1) return '1 token';
  if (tokens < 1000) return `${tokens} tokens`;
  return `${(tokens / 1000).toFixed(1)}k tokens`;
}
