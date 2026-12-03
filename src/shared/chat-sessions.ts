// The chat sessions' shared contract (p5-chat-sessions, D51): the types, the limits, the fixed refusal reasons, the
// parsers of every IPC request and of the files' lines, the title and the date texts, and the sidebar item of a
// chat-only session. Main owns the sessions (src/main/sessions/store.ts); the renderer only shows what it reads.
// Shared by both sides, so it imports only from src/shared/ and no Node, Electron or DOM API.
//
// No parser echoes a value from its input in its reason. Every reason is one of CHAT_REASONS.

import { isProjectId } from './human-actions';
import type { SidebarItem } from './workspace-sidebar';
import { isFeatureSlug } from './spec-docs';

/** Longest message text, in characters, after trimming (D51). */
export const MAX_MESSAGE_CHARS = 16000;

/** Most messages in one session (D51). */
export const MAX_SESSION_MESSAGES = 2000;

/** Largest session file, in bytes (D51). */
export const MAX_SESSION_BYTES = 4 * 1024 * 1024;

/** Longest session title, in characters (D51). A longer title is cut to 59 characters and an ellipsis is added. */
export const MAX_TITLE_CHARS = 60;

/** The file version this module reads and writes. */
export const SESSION_FILE_VERSION = 1;

/** A lowercase UUID: a session id or a message id (randomUUID makes them lowercase). */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type ChatRole = 'user' | 'assistant';

/** How a saved assistant reply ended, when it did not get an answer: stopped by the user, or failed (D52). */
export type ChatReplyStatus = 'stopped' | 'error';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  /** Milliseconds since the epoch. */
  at: number;
  /** Input plus output tokens of an answered assistant reply (D52). */
  tokens?: number;
  /** Set on an assistant reply that was stopped or failed; absent on an answered one (D52). */
  status?: ChatReplyStatus;
}

export interface SessionSummary {
  id: string;
  project: string;
  /** The spec feature the session is linked to, or null for a chat-only session. */
  feature: string | null;
  title: string;
  created: number;
  /** The newest message's `at`, else `created`. */
  updated: number;
  count: number;
}

export interface SessionView {
  summary: SessionSummary;
  messages: ChatMessage[];
  /** Lines of the file that were skipped when it was read. */
  skipped: number;
}

export type WorkspaceSelection =
  | { kind: 'feature'; feature: string }
  | { kind: 'session'; session: string }
  | { kind: 'new' }
  | null;

/** The Workspace's saved view: the project and the selection (workspace.json, D51). */
export interface WorkspaceView {
  project: string | null;
  selection: WorkspaceSelection;
}

export type SendTarget =
  { kind: 'session'; session: string } | { kind: 'feature'; feature: string } | { kind: 'new' };

export interface SendRequest {
  project: string;
  target: SendTarget;
  text: string;
}

export type SendResult =
  { ok: true; session: SessionSummary; message: ChatMessage } | { ok: false; reason: string };

/** A parser's outcome: the checked value, or the fixed reason it was refused. */
export type ChatParse<T> = { ok: true; value: T } | { ok: false; reason: string };

/** The fixed refusal reasons. None echoes a value from the input. */
export const CHAT_REASONS = {
  request: 'the request is not valid',
  empty: 'the message is empty',
  tooLong: 'the message is longer than 16,000 characters',
  full: 'this chat is full; start a new feature to continue',
  noProject: 'no project with this id',
  noSession: 'no chat with this id',
  unreachable: "Can't reach the folder. Read-only until it reconnects.",
  save: 'the message could not be saved',
  create: 'the session could not be saved',
} as const;

function refuse(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

/** The record when `value` is a plain object (not an array, not a class instance); otherwise null. */
function plainRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;
  return value as Record<string, unknown>;
}

/** True when the record has exactly these keys, no more and no fewer. */
function hasExactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(record).sort();
  const wanted = [...keys].sort();
  return own.length === wanted.length && own.every((key, at) => key === wanted[at]);
}

/** True for a lowercase UUID string. */
export function isSessionId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

/** True for a whole, non-negative millisecond time. */
function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** The length of a string in characters (code points). */
function charLength(text: string): number {
  return Array.from(text).length;
}

/** A message's trimmed text: 1 to MAX_MESSAGE_CHARS characters, or the reason it is refused. */
function checkText(value: unknown): ChatParse<string> {
  if (typeof value !== 'string') return refuse(CHAT_REASONS.request);
  const trimmed = value.trim();
  if (trimmed === '') return refuse(CHAT_REASONS.empty);
  if (charLength(trimmed) > MAX_MESSAGE_CHARS) return refuse(CHAT_REASONS.tooLong);
  return { ok: true, value: trimmed };
}

/** `{ project }`: the list request. */
export function parseListRequest(value: unknown): ChatParse<{ project: string }> {
  const record = plainRecord(value);
  if (record === null || !hasExactKeys(record, ['project'])) return refuse(CHAT_REASONS.request);
  if (!isProjectId(record['project'])) return refuse(CHAT_REASONS.request);
  return { ok: true, value: { project: record['project'] } };
}

/** `{ project, session }`: the read request. */
export function parseReadRequest(value: unknown): ChatParse<{ project: string; session: string }> {
  const record = plainRecord(value);
  if (record === null || !hasExactKeys(record, ['project', 'session'])) {
    return refuse(CHAT_REASONS.request);
  }
  if (!isProjectId(record['project']) || !isSessionId(record['session'])) {
    return refuse(CHAT_REASONS.request);
  }
  return { ok: true, value: { project: record['project'], session: record['session'] } };
}

/** The target of a send: exactly one of the three kinds, with its own keys. */
function parseTarget(value: unknown): ChatParse<SendTarget> {
  const record = plainRecord(value);
  if (record === null) return refuse(CHAT_REASONS.request);
  if (record['kind'] === 'session') {
    if (!hasExactKeys(record, ['kind', 'session']) || !isSessionId(record['session'])) {
      return refuse(CHAT_REASONS.request);
    }
    return { ok: true, value: { kind: 'session', session: record['session'] } };
  }
  if (record['kind'] === 'feature') {
    if (!hasExactKeys(record, ['kind', 'feature']) || !isFeatureSlug(record['feature'])) {
      return refuse(CHAT_REASONS.request);
    }
    return { ok: true, value: { kind: 'feature', feature: record['feature'] } };
  }
  if (record['kind'] === 'new') {
    if (!hasExactKeys(record, ['kind'])) return refuse(CHAT_REASONS.request);
    return { ok: true, value: { kind: 'new' } };
  }
  return refuse(CHAT_REASONS.request);
}

/**
 * `{ project, target, text }`: the send request. The text is trimmed; it must be 1 to 16,000 characters. A feature
 * target must pass isFeatureSlug. The checked text is the trimmed one.
 */
export function parseSendRequest(value: unknown): ChatParse<SendRequest> {
  const record = plainRecord(value);
  if (record === null || !hasExactKeys(record, ['project', 'target', 'text'])) {
    return refuse(CHAT_REASONS.request);
  }
  if (!isProjectId(record['project'])) return refuse(CHAT_REASONS.request);
  const target = parseTarget(record['target']);
  if (!target.ok) return target;
  const text = checkText(record['text']);
  if (!text.ok) return text;
  return {
    ok: true,
    value: { project: record['project'], target: target.value, text: text.value },
  };
}

/** A selection: null, or exactly one of the three kinds with its own keys. */
function parseSelection(value: unknown): ChatParse<WorkspaceSelection> {
  if (value === null) return { ok: true, value: null };
  const record = plainRecord(value);
  if (record === null) return refuse(CHAT_REASONS.request);
  if (record['kind'] === 'feature') {
    if (!hasExactKeys(record, ['kind', 'feature']) || !isFeatureSlug(record['feature'])) {
      return refuse(CHAT_REASONS.request);
    }
    return { ok: true, value: { kind: 'feature', feature: record['feature'] } };
  }
  if (record['kind'] === 'session') {
    if (!hasExactKeys(record, ['kind', 'session']) || !isSessionId(record['session'])) {
      return refuse(CHAT_REASONS.request);
    }
    return { ok: true, value: { kind: 'session', session: record['session'] } };
  }
  if (record['kind'] === 'new') {
    if (!hasExactKeys(record, ['kind'])) return refuse(CHAT_REASONS.request);
    return { ok: true, value: { kind: 'new' } };
  }
  return refuse(CHAT_REASONS.request);
}

/**
 * `{ project, selection }`: the workspace view, for setView and for the body of workspace.json. The project is null or
 * a project id; the selection is null or one of the three kinds.
 */
export function parseWorkspaceView(value: unknown): ChatParse<WorkspaceView> {
  const record = plainRecord(value);
  if (record === null || !hasExactKeys(record, ['project', 'selection'])) {
    return refuse(CHAT_REASONS.request);
  }
  const project = record['project'];
  if (project !== null && !isProjectId(project)) return refuse(CHAT_REASONS.request);
  const selection = parseSelection(record['selection']);
  if (!selection.ok) return selection;
  return { ok: true, value: { project, selection: selection.value } };
}

/**
 * The whole of workspace.json: `{ v: 1, project, selection }`. The version must be 1; the rest is parseWorkspaceView.
 */
export function parseWorkspaceFile(value: unknown): ChatParse<WorkspaceView> {
  const record = plainRecord(value);
  if (record === null || !hasExactKeys(record, ['v', 'project', 'selection'])) {
    return refuse(CHAT_REASONS.request);
  }
  if (record['v'] !== SESSION_FILE_VERSION) return refuse(CHAT_REASONS.request);
  return parseWorkspaceView({ project: record['project'], selection: record['selection'] });
}

/** The header line's checked fields, without the version and the kind. */
export interface HeaderLine {
  id: string;
  project: string;
  feature: string | null;
  title: string;
  created: number;
}

/**
 * Line 1 of a session file: `{"v":1,"kind":"session","id","project","feature","title","created"}`. The version must be 1
 * and the title at most MAX_TITLE_CHARS characters.
 */
export function parseHeaderLine(value: unknown): ChatParse<HeaderLine> {
  const record = plainRecord(value);
  const keys = ['v', 'kind', 'id', 'project', 'feature', 'title', 'created'];
  if (record === null || !hasExactKeys(record, keys)) return refuse(CHAT_REASONS.request);
  if (record['v'] !== SESSION_FILE_VERSION || record['kind'] !== 'session') {
    return refuse(CHAT_REASONS.request);
  }
  const feature = record['feature'];
  const title = record['title'];
  if (
    !isSessionId(record['id']) ||
    !isProjectId(record['project']) ||
    (feature !== null && !isFeatureSlug(feature)) ||
    typeof title !== 'string' ||
    charLength(title) > MAX_TITLE_CHARS ||
    !isTime(record['created'])
  ) {
    return refuse(CHAT_REASONS.request);
  }
  return {
    ok: true,
    value: {
      id: record['id'],
      project: record['project'],
      feature,
      title,
      created: record['created'],
    },
  };
}

/** True when the record's keys are the required ones, plus any of the optional ones and no others. */
function hasKeysWithOptional(
  record: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
): boolean {
  const own = Object.keys(record);
  const allowed = (key: string) => required.includes(key) || optional.includes(key);
  return required.every((key) => own.includes(key)) && own.every(allowed);
}

/**
 * A later line of a session file: `{"kind":"message","id","role","text","at"[,"tokens"][,"status"]}` (D52). The text is
 * 1 to 16,000 characters after trimming, and the role is `user` or `assistant`. `tokens` (a non-negative safe integer)
 * and `status` (`stopped` or `error`) are optional and are allowed only on an assistant line; a user line that carries
 * either is refused.
 */
export function parseMessageLine(value: unknown): ChatParse<ChatMessage> {
  const record = plainRecord(value);
  const required = ['kind', 'id', 'role', 'text', 'at'];
  if (record === null || !hasKeysWithOptional(record, required, ['tokens', 'status'])) {
    return refuse(CHAT_REASONS.request);
  }
  const role = record['role'];
  if (record['kind'] !== 'message' || (role !== 'user' && role !== 'assistant')) {
    return refuse(CHAT_REASONS.request);
  }
  if (typeof record['id'] !== 'string' || !UUID_PATTERN.test(record['id'])) {
    return refuse(CHAT_REASONS.request);
  }
  if (!isTime(record['at'])) return refuse(CHAT_REASONS.request);
  const text = checkText(record['text']);
  if (!text.ok) return refuse(CHAT_REASONS.request);
  const message: ChatMessage = { id: record['id'], role, text: text.value, at: record['at'] };
  if ('tokens' in record || 'status' in record) {
    if (role !== 'assistant') return refuse(CHAT_REASONS.request);
  }
  if ('tokens' in record) {
    if (!isTime(record['tokens'])) return refuse(CHAT_REASONS.request);
    message.tokens = record['tokens'];
  }
  if ('status' in record) {
    const status = record['status'];
    if (status !== 'stopped' && status !== 'error') return refuse(CHAT_REASONS.request);
    message.status = status;
  }
  return { ok: true, value: message };
}

/** A link line of a session file: `{"kind":"link","feature","at"}` (D52). */
export interface LinkLine {
  feature: string;
  /** Milliseconds since the epoch. */
  at: number;
}

/** A link line: the kind is `link`, the feature passes isFeatureSlug, and `at` is a whole, non-negative time. */
export function parseLinkLine(value: unknown): ChatParse<LinkLine> {
  const record = plainRecord(value);
  if (record === null || !hasExactKeys(record, ['kind', 'feature', 'at'])) {
    return refuse(CHAT_REASONS.request);
  }
  if (record['kind'] !== 'link' || !isFeatureSlug(record['feature']) || !isTime(record['at'])) {
    return refuse(CHAT_REASONS.request);
  }
  return { ok: true, value: { feature: record['feature'], at: record['at'] } };
}

/**
 * The title of a session: the first line of the trimmed text with its whitespace collapsed. A title longer than
 * MAX_TITLE_CHARS is cut to 59 characters and an ellipsis is added.
 */
export function titleOf(text: string): string {
  const firstLine = text.trim().split(/[\r\n]/)[0] ?? '';
  const collapsed = firstLine.replace(/\s+/g, ' ').trim();
  const chars = Array.from(collapsed);
  if (chars.length <= MAX_TITLE_CHARS) return collapsed;
  return `${chars.slice(0, MAX_TITLE_CHARS - 1).join('')}…`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** The time of a message, for example `9:10 AM`, in the local time zone with en-US hour and minute. */
export function timeText(at: number): string {
  // The locale may put a no-break or narrow no-break space before AM and PM; `\s` covers both, so they become plain spaces.
  return new Date(at)
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    .replace(/\s/g, ' ');
}

/** The local calendar day number of a time: whole days since the epoch, from the local date. */
function localDayNumber(at: number): number {
  const date = new Date(at);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

/**
 * The day text of a time against now, by the local calendar date: `Today`, `Yesterday`, or `Mon, Nov 30` otherwise.
 */
export function dayText(at: number, now: number): string {
  const days = localDayNumber(now) - localDayNumber(at);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const date = new Date(at);
  return `${WEEKDAYS[date.getDay()] ?? ''}, ${MONTHS[date.getMonth()] ?? ''} ${date.getDate()}`;
}

/** The date separator of a message: `<dayText> · <timeText>`. */
export function separatorText(at: number, now: number): string {
  return `${dayText(at, now)} · ${timeText(at)}`;
}

/**
 * The In progress item of a chat-only session (Design §3): titled by the session, `start`, `Planning not started`. It
 * carries the session id, so the selection can name it.
 */
export function sessionItem(summary: SessionSummary): SidebarItem {
  return {
    feature: summary.title,
    word: 'start',
    tone: 'blue',
    nextStep: 'Planning not started',
    isNew: false,
    session: summary.id,
  };
}

/**
 * The feature row of a session linked to a feature (D52): titled by the feature, `start`, `Planning in progress`. It
 * carries the session id, so the selection stays on the chat. A chat-only session has no row here (null).
 */
export function linkedSessionItem(summary: SessionSummary): SidebarItem | null {
  if (summary.feature === null) return null;
  return {
    feature: summary.feature,
    word: 'start',
    tone: 'blue',
    nextStep: 'Planning in progress',
    isNew: false,
    session: summary.id,
  };
}
