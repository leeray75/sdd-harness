// The chat session store (p5-chat-sessions, D51). Main owns the chat sessions: one append-only JSON-lines file per
// session under `sessions/<projectId>/<sessionId>.jsonl`, and the Workspace's saved view in `workspace.json`, both in
// the app-data folder. Main only, with no Electron import: the folder, the id maker, the clock, the logger and the
// two file seams are all injected, so tests use a temp folder.
//
// A bad line is skipped and counted, never fatal, and it is logged with the file name and a count only. Message text
// is never logged. Every write runs through a queue: sends run one at a time (so a feature has one session, and the
// messages keep their order), and appends to one session run one at a time. A failed write changes nothing in memory.

import { promises as fs, type Dirent } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  BUILD_EVENT_NAMES,
  CHAT_REASONS,
  MAX_MESSAGE_CHARS,
  MAX_SESSION_BYTES,
  MAX_SESSION_MESSAGES,
  SESSION_FILE_VERSION,
  isSessionId,
  openCardOf,
  type CarryLine,
  carryLineText,
  parseAnswerLine,
  parseAskCard,
  parseCarryLine,
  parseEventLine,
  parseHeaderLine,
  parseLinkLine,
  isReceiptKey,
  parseMessageLine,
  parseReceiptLine,
  parseStepsValue,
  parseSwitchValue,
  parseWorkspaceFile,
  parseWorkspaceView,
  titleOf,
  type AskCard,
  type ChatItem,
  type ChatMessage,
  type ChatReplyStatus,
  type ChatStep,
  type EventName,
  type HeaderLine,
  type ReceiptKey,
  type SendRequest,
  type SendResult,
  type SessionSummary,
  type SessionView,
  type WorkspaceView,
} from '../../shared/chat-sessions';
import { CHAT_RUN_REASONS } from '../../shared/chat-run';
import { isProjectId } from '../../shared/human-actions';
import type { ModelSwitch } from '../../shared/model-switch';
import {
  START_REASONS,
  parseStartLine,
  startTitleOf,
  type StartLine,
} from '../../shared/start-flow';
import { isFeatureSlug } from '../../shared/spec-docs';
import { localEnvironment } from '../env';
import type { Logger } from '../log';
import { writeFileAtomic } from '../tools/atomic-write';

/** The folder under app data that holds one folder per project, each with its session files. */
const SESSIONS_DIR = 'sessions';

/** The Workspace's saved view. */
const WORKSPACE_FILE = 'workspace.json';

const SESSION_SUFFIX = '.jsonl';

/** The queue key of every send: one send at a time, so a feature has one session and the order holds. */
const SENDS_KEY = 'sends';

/** The view before anything is saved, and the view of an invalid file. */
const EMPTY_VIEW: WorkspaceView = { project: null, selection: null };

export interface SessionStoreOptions {
  /** The app-data folder. Sessions and the view live under it. */
  rootDir: string;
  /** Makes a new id: a lowercase UUID in the app. Used for sessions and messages. */
  newId: () => string;
  /** The clock, in milliseconds since the epoch. */
  now: () => number;
  logger: Logger;
  /** Replaces the append, for tests. Default: fs.appendFile in UTF-8. */
  appendFile?: (path: string, data: string) => Promise<void>;
  /** Replaces the whole-file read, for tests. Default: fs.readFile. */
  readFile?: (path: string) => Promise<Buffer>;
}

export type StoreResult = { ok: true } | { ok: false; reason: string };

export interface SessionStore {
  /** Reads every session file and the view. Called once at start; a bad file is skipped, never fatal. */
  load(): Promise<void>;
  /** The project's sessions, newest `updated` first. */
  listForProject(project: string): SessionSummary[];
  /** The session linked to this feature slug, the newest when several are, or null. */
  findByFeature(project: string, feature: string): SessionSummary | null;
  /** Every session linked to a feature, of every project, removed ones included (p9 G6): the usage page's feature rows. */
  linkedSessions(): SessionSummary[];
  /** The session's view, or the refusal (`noSession`). */
  read(project: string, session: string): SessionView | { ok: false; reason: string };
  /**
   * Appends a user message. `reachable` is main's own check of the project; false refuses with `unreachable`. A
   * feature target without a session creates one; a new target creates a chat-only session. With `answersCard` (the
   * session's open card, D53), an answer line with the message's id is written after the message, in the same write.
   * Refuses with `notOpen` when that card is not the session's open card.
   */
  send(
    request: SendRequest,
    reachable: boolean,
    answersCard?: string,
    carry?: CarryLine,
  ): Promise<SendResult>;
  /**
   * Appends an answer to the session's open card (D53): a click (`choice`, the option's index) or a typed answer
   * (`message`, the id of a user message of the session). Refuses with `noSession`, `notOpen` for a card that is not
   * open, `badChoice` for an index out of range, and `save` for a failed write.
   */
  answer(project: string, session: string, answer: CardAnswer): Promise<StoreResult>;
  /**
   * Appends one event line (D53): `feature-started` or `spec-locked`, for a feature slug. Refuses with `noSession`
   * for an unknown session, and with `save` for a bad feature or a failed write.
   */
  event(
    project: string,
    session: string,
    event: { event: EventName; feature: string },
  ): Promise<StoreResult>;
  /**
   * Appends one receipt line (D58): `approved-plan` or `approved-spec`, for a feature slug. Refuses with `noSession`
   * for an unknown session, and with `save` for a bad key or feature or a failed write.
   */
  receipt(
    project: string,
    session: string,
    receipt: { receipt: ReceiptKey; feature: string },
  ): Promise<StoreResult>;
  /** The saved view. A missing or invalid file reads as an empty view. */
  getView(): WorkspaceView;
  /** Saves the view whole. A failed save leaves the view as it was. */
  setView(view: WorkspaceView): Promise<StoreResult>;
  /**
   * Saves one assistant reply as one line (D52). The text is trimmed and cut to MAX_MESSAGE_CHARS. Refuses with `noSession`
   * for an unknown session, and with `save` for an empty text, a failed write or a session that is full.
   */
  appendAssistant(project: string, session: string, reply: AssistantReply): Promise<StoreResult>;
  /**
   * Links a chat-only session to a feature by one link line (D52). Runs in the store-wide send queue. Refuses with
   * `noSession` for an unknown session, and with `save` for a bad slug, a session already linked, a feature another
   * session of the project holds, a full file or a failed write.
   */
  link(project: string, session: string, feature: string): Promise<StoreResult>;
  /**
   * Creates a chat-only session for a start (D55): its header, then its start line, and for pasted text the text as a
   * user message, in one append. Refuses with `create` when the session cannot be saved, `save` when the append fails,
   * `full` past the limits, and START_REASONS.request for a bad line. Nothing is written for a refusal. With `carry`
   * (D61), the carry line is written before the start line, in the same append.
   */
  createStartedSession(
    project: string,
    line: StartLine,
    carry?: CarryLine,
  ): Promise<StartCreateResult>;
}

/** The result of a start: the new session's summary, or the fixed reason it was refused. */
export type StartCreateResult =
  { ok: true; session: SessionSummary } | { ok: false; reason: string };

/** An answer to an open card (D53): the option's index, or the id of the typed user message. */
export type CardAnswer = { card: string; choice: number } | { card: string; message: string };

/** One session in memory: its header, its messages and what its file holds. */
interface Entry {
  id: string;
  project: string;
  feature: string | null;
  title: string;
  created: number;
  messages: ChatMessage[];
  /** Messages, answers and events in file order (D53). `messages` is the message lines of this list. */
  items: ChatItem[];
  /** Lines skipped when the file was read. */
  skipped: number;
  /** The file's size in bytes, as it is on disk. */
  bytes: number;
  /** The file's path. */
  file: string;
  /** True once the file is known to end with a newline, so an append starts on a new line. */
  tailChecked: boolean;
}

function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

function errorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return 'error';
}

/**
 * The JSON line of a message, with the newline that ends it. The keys of D51, and `tokens` and `status` (D52) when the
 * message carries them.
 */
function messageLine(message: ChatMessage): string {
  const line: Record<string, unknown> = {
    kind: 'message',
    id: message.id,
    role: message.role,
    text: message.text,
    at: message.at,
  };
  if (message.tokens !== undefined) line['tokens'] = message.tokens;
  if (message.cost !== undefined) line['cost'] = message.cost;
  if (message.unpriced !== undefined) line['unpriced'] = message.unpriced;
  if (message.status !== undefined) line['status'] = message.status;
  if (message.steps !== undefined) line['steps'] = message.steps;
  if (message.ask !== undefined) line['ask'] = message.ask;
  if (message.switched !== undefined) line['switched'] = message.switched;
  return `${JSON.stringify(line)}\n`;
}

/** The JSON line of a link (D52), with the newline that ends it. */
function linkLine(feature: string, at: number): string {
  return `${JSON.stringify({ kind: 'link', feature, at })}\n`;
}

/** The JSON line of an answer (D53), with the newline that ends it: the option's index, or the typed message's id. */
function answerLine(answer: CardAnswer, at: number): string {
  const line: Record<string, unknown> = { kind: 'answer', card: answer.card, at };
  if ('choice' in answer) line['choice'] = answer.choice;
  else line['message'] = answer.message;
  return `${JSON.stringify(line)}\n`;
}

/** The JSON line of an event (D53), with the newline that ends it. */
function eventLine(event: EventName, feature: string, at: number): string {
  return `${JSON.stringify({ kind: 'event', event, feature, at })}\n`;
}

/** The JSON line of a receipt (D58), with the newline that ends it. */
function receiptLine(receipt: ReceiptKey, feature: string, at: number): string {
  return `${JSON.stringify({ kind: 'receipt', receipt, feature, at })}\n`;
}

/** The JSON line of a start (D55), with the newline that ends it: the keys of its way, and nothing else. */
function startLineText(line: StartLine): string {
  const record: Record<string, unknown> = { kind: 'start', way: line.way, at: line.at };
  if (line.way === 'ticket') {
    record['ticket'] = line.ticket;
    record['title'] = line.title;
  } else if (line.way === 'file') {
    record['path'] = line.path;
  } else {
    record['text'] = line.text;
  }
  return `${JSON.stringify(record)}\n`;
}

/** The `kind` of a parsed line, or undefined when it has none. */
function kindOfLine(parsed: unknown): unknown {
  return typeof parsed === 'object' && parsed !== null
    ? (parsed as Record<string, unknown>)['kind']
    : undefined;
}

/** A reply after its checks: the trimmed text and the optional tokens, status, steps and card. */
interface CheckedReply {
  text: string;
  tokens?: number;
  cost?: number;
  unpriced?: number;
  status?: ChatReplyStatus;
  steps?: ChatStep[];
  ask?: AskCard;
  switched?: ModelSwitch;
}

/** The assistant reply the runs save (D52): its text, and its tokens or its stop or error status (D53: steps and card). */
export interface AssistantReply {
  text: string;
  /** The tokens of an answered reply: the sum of its input, output and cache counts. */
  tokens?: number;
  /** The cost of the reply's priced requests in billionths of a dollar, and its tokens with no price (p9 G7). */
  cost?: number;
  unpriced?: number;
  /** Set on a reply that was stopped or failed. */
  status?: ChatReplyStatus;
  /** The progress steps, 1 to 31 (D53). */
  steps?: ChatStep[];
  /** The question card of a reply that asked the user. It has no status (D53). */
  ask?: AskCard;
  /** Set when the reply was written after a switch to the backup model (G5). Checked like a stored line. */
  switched?: ModelSwitch;
}

/** Counts the lines of a text that are not blank. */
function countLines(text: string): number {
  return text.split('\n').filter((line) => line.trim() !== '').length;
}

/** The newest time of a session: its newest message's `at`, else its creation. */
function updatedOf(entry: Entry): number {
  const last = entry.messages[entry.messages.length - 1];
  return last === undefined ? entry.created : last.at;
}

function summaryOf(entry: Entry): SessionSummary {
  return {
    id: entry.id,
    project: entry.project,
    feature: entry.feature,
    title: entry.title,
    created: entry.created,
    updated: updatedOf(entry),
    count: entry.messages.length,
  };
}

export function createSessionStore(options: SessionStoreOptions): SessionStore {
  const { rootDir, newId, now, logger } = options;
  const sessionsDir = join(rootDir, SESSIONS_DIR);
  const viewFile = join(rootDir, WORKSPACE_FILE);
  const appendText =
    options.appendFile ?? ((path: string, data: string) => fs.appendFile(path, data, 'utf8'));
  const readWhole = options.readFile ?? ((path: string) => fs.readFile(path));

  const sessions = new Map<string, Entry>();
  let view: WorkspaceView = EMPTY_VIEW;

  // One queue per key. A key's tasks run in the order they were added, one at a time.
  const queues = new Map<string, Promise<unknown>>();
  function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
    const run = (queues.get(key) ?? Promise.resolve()).then(task);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    queues.set(key, tail);
    void tail.then(() => {
      if (queues.get(key) === tail) queues.delete(key);
    });
    return run;
  }

  /** The file path of a session. */
  function fileOf(project: string, id: string): string {
    return join(sessionsDir, project, `${id}${SESSION_SUFFIX}`);
  }

  /**
   * Reads one session file. A header that is missing, malformed, of another version, or for another id or project
   * skips the whole file. Each other bad line is skipped and counted. The skips are logged by file name only.
   */
  async function loadFile(project: string, name: string): Promise<void> {
    const id = name.slice(0, -SESSION_SUFFIX.length);
    const file = fileOf(project, id);
    let buffer: Buffer;
    try {
      buffer = await readWhole(file);
    } catch (error) {
      logger.error(`${name}: could not be read (${errorCode(error)})`);
      return;
    }
    const cut = Math.min(buffer.length, MAX_SESSION_BYTES);
    let skipped = buffer.length > cut ? countLines(buffer.subarray(cut).toString('utf8')) : 0;
    const lines = buffer.subarray(0, cut).toString('utf8').split('\n');

    let header: HeaderLine | null = null;
    let headerSeen = false;
    let headerFeature: string | null = null;
    let feature: string | null = null;
    const messages: ChatMessage[] = [];
    const items: ChatItem[] = [];
    // The cards of the file so far, by id; the cards answered so far; and the user messages so far (D53).
    const cards = new Map<string, AskCard>();
    const answered = new Set<string>();
    const userIds = new Set<string>();
    for (const line of lines) {
      if (line.trim() === '') continue;
      let parsed: unknown;
      let valid = true;
      try {
        parsed = JSON.parse(line);
      } catch {
        valid = false;
      }
      if (!headerSeen) {
        headerSeen = true;
        const checked = valid ? parseHeaderLine(parsed) : null;
        if (
          checked === null ||
          !checked.ok ||
          checked.value.id !== id ||
          checked.value.project !== project
        ) {
          logger.error(`${name}: skipped (header)`);
          return;
        }
        header = checked.value;
        headerFeature = header.feature;
        feature = headerFeature;
        continue;
      }
      const kind = kindOfLine(parsed);
      if (kind === 'carry') {
        // A carry line (D61) is only the first item of the file; one anywhere else is skipped and counted.
        const carry = valid ? parseCarryLine(parsed) : null;
        if (carry === null || !carry.ok || items.length > 0) {
          skipped++;
          continue;
        }
        items.push({ kind: 'carry', ...carry.value });
        continue;
      }
      if (kind === 'start') {
        // A start line (D55) is only the first item of the file, or the second after a carry line (D61); one anywhere
        // else is skipped and counted.
        const start = valid ? parseStartLine(parsed) : null;
        const afterCarry = items.length === 1 && items[0]?.kind === 'carry';
        if (start === null || !start.ok || (items.length > 0 && !afterCarry)) {
          skipped++;
          continue;
        }
        items.push({ kind: 'start', line: start.value });
        continue;
      }
      if (kind === 'link') {
        // A link (D52) sets the feature when the header has none; the last valid one wins. Otherwise it is skipped.
        const link = valid ? parseLinkLine(parsed) : null;
        if (link === null || !link.ok || headerFeature !== null) {
          skipped++;
        } else {
          feature = link.value.feature;
        }
        continue;
      }
      if (kind === 'answer') {
        // An answer (D53) needs an earlier card that no answer holds, an index in range or a user message written before.
        const answer = valid ? parseAnswerLine(parsed) : null;
        const card = answer?.ok ? cards.get(answer.value.card) : undefined;
        const fits =
          answer?.ok === true &&
          card !== undefined &&
          !answered.has(card.id) &&
          ('choice' in answer.value
            ? answer.value.choice < card.options.length
            : userIds.has(answer.value.message));
        if (answer?.ok !== true || !fits) {
          skipped++;
          continue;
        }
        answered.add(card.id);
        items.push({ kind: 'answer', ...answer.value });
        continue;
      }
      if (kind === 'event') {
        const event = valid ? parseEventLine(parsed) : null;
        if (event === null || !event.ok) {
          skipped++;
          continue;
        }
        items.push({ kind: 'event', ...event.value });
        continue;
      }
      if (kind === 'receipt') {
        // A receipt (D58) is a fixed key, a slug and a time; anything else is skipped and counted, as the others are.
        const receipt = valid ? parseReceiptLine(parsed) : null;
        if (receipt === null || !receipt.ok) {
          skipped++;
          continue;
        }
        items.push({ kind: 'receipt', ...receipt.value });
        continue;
      }
      const message = valid ? parseMessageLine(parsed) : null;
      if (message === null || !message.ok || messages.length >= MAX_SESSION_MESSAGES) {
        skipped++;
        continue;
      }
      const value = message.value;
      // Each card id is unique in the session; a repeated one is skipped (D53).
      if (value.ask !== undefined) {
        if (cards.has(value.ask.id)) {
          skipped++;
          continue;
        }
        cards.set(value.ask.id, value.ask);
      }
      if (value.role === 'user') userIds.add(value.id);
      messages.push(value);
      items.push({ kind: 'message', message: value });
    }
    if (header === null) {
      logger.error(`${name}: skipped (header)`);
      return;
    }
    if (skipped > 0) logger.error(`${name}: skipped ${skipped} line(s)`);
    sessions.set(id, {
      id,
      project,
      feature,
      title: header.title,
      created: header.created,
      messages,
      items,
      skipped,
      bytes: buffer.length,
      file,
      tailChecked: false,
    });
  }

  /** Lists one project's folder: each `<uuid>.jsonl` is loaded; anything else is ignored or logged. */
  async function loadProject(project: string): Promise<void> {
    let entries: Dirent[];
    try {
      entries = await fs.readdir(join(sessionsDir, project), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(SESSION_SUFFIX)) continue;
      const id = entry.name.slice(0, -SESSION_SUFFIX.length);
      if (!isSessionId(id)) {
        logger.error(`${entry.name}: skipped (not a session file)`);
        continue;
      }
      await loadFile(project, entry.name);
    }
  }

  /** Reads workspace.json. A missing or invalid file leaves the empty view. */
  async function loadView(): Promise<void> {
    let text: string;
    try {
      text = (await readWhole(viewFile)).toString('utf8');
    } catch {
      view = EMPTY_VIEW;
      return;
    }
    try {
      const checked = parseWorkspaceFile(JSON.parse(text));
      if (checked.ok) {
        view = checked.value;
        return;
      }
    } catch {
      // Not JSON: handled below with the other invalid cases.
    }
    logger.error(`${WORKSPACE_FILE}: is not valid; the view starts empty`);
    view = EMPTY_VIEW;
  }

  /**
   * Makes sure the file ends with a newline before the first append in this process. A line cut off by a crash then
   * never merges with the next line.
   */
  async function checkTail(entry: Entry): Promise<void> {
    if (entry.tailChecked) return;
    const handle = await fs.open(entry.file, 'r');
    try {
      const { size } = await handle.stat();
      if (size > 0) {
        const last = Buffer.alloc(1);
        await handle.read(last, 0, 1, size - 1);
        if (last[0] !== 0x0a) await appendText(entry.file, '\n');
      }
    } finally {
      await handle.close();
    }
    entry.tailChecked = true;
  }

  /**
   * Writes one line to the session's file, after the tail check, then runs `after` in the same queue step, so the
   * memory and the file change together. Serialized per session. Resolves false when the write failed.
   */
  function appendLine(entry: Entry, line: string, after: () => void): Promise<boolean> {
    return enqueue(entry.id, async () => {
      try {
        await checkTail(entry);
        await appendText(entry.file, line);
      } catch {
        return false;
      }
      after();
      return true;
    });
  }

  /** Writes one message line to the session's file and adds the message to memory. */
  function appendMessage(entry: Entry, message: ChatMessage, line: string): Promise<boolean> {
    return appendLine(entry, line, () => {
      entry.messages.push(message);
      entry.items.push({ kind: 'message', message });
      entry.bytes += Buffer.byteLength(line, 'utf8');
    });
  }

  /** The reply's text (trimmed, cut to MAX_MESSAGE_CHARS) and its checked tokens and status, or null when refused. */
  function checkReply(reply: AssistantReply): CheckedReply | null {
    const text = Array.from(reply.text.trim()).slice(0, MAX_MESSAGE_CHARS).join('').trim();
    // A reply that asks may have no text: its card is its content (D53). Any other reply needs text.
    if (text === '' && reply.ask === undefined) return null;
    const checked: CheckedReply = { text };
    if (reply.tokens !== undefined) {
      if (!Number.isSafeInteger(reply.tokens) || reply.tokens < 0) return null;
      checked.tokens = reply.tokens;
      // The cost and the unpriced tokens belong to an answered reply that has its tokens (p9 G7).
      for (const key of ['cost', 'unpriced'] as const) {
        const figure = reply[key];
        if (figure === undefined) continue;
        if (!Number.isSafeInteger(figure) || figure < 0) return null;
        checked[key] = figure;
      }
    }
    if (reply.status !== undefined) {
      if (reply.status !== 'stopped' && reply.status !== 'error') return null;
      checked.status = reply.status;
    }
    if (reply.steps !== undefined) {
      const steps = parseStepsValue(reply.steps);
      if (!steps.ok) return null;
      checked.steps = steps.value;
    }
    if (reply.ask !== undefined) {
      // A reply that asks never has a status: a stopped or failed run saves no card (D53).
      if (reply.status !== undefined) return null;
      const ask = parseAskCard(reply.ask);
      if (!ask.ok) return null;
      checked.ask = ask.value;
    }
    if (reply.switched !== undefined) {
      const switched = parseSwitchValue(reply.switched);
      if (!switched.ok) return null;
      checked.switched = switched.value;
    }
    return checked;
  }

  /**
   * Creates a session file with its header, through the atomic write. The session is in memory only when the file was
   * written. Returns null when it was not.
   */
  async function createSession(
    project: string,
    feature: string | null,
    title: string,
  ): Promise<Entry | null> {
    const id = newId();
    if (!isSessionId(id)) return null;
    const created = now();
    const file = fileOf(project, id);
    const header = {
      v: SESSION_FILE_VERSION,
      kind: 'session',
      id,
      project,
      feature,
      title,
      created,
    };
    try {
      await fs.mkdir(dirname(file), { recursive: true });
      const written = await writeFileAtomic(
        localEnvironment().files,
        file,
        Buffer.from(`${JSON.stringify(header)}\n`, 'utf8'),
      );
      if (!written.ok) return null;
    } catch {
      return null;
    }
    const entry: Entry = {
      id,
      project,
      feature,
      title,
      created,
      messages: [],
      items: [],
      skipped: 0,
      bytes: Buffer.byteLength(`${JSON.stringify(header)}\n`, 'utf8'),
      file,
      tailChecked: true,
    };
    sessions.set(id, entry);
    return entry;
  }

  /** Removes a session whose first message could not be saved, so no empty file is left behind. */
  async function dropSession(entry: Entry): Promise<void> {
    sessions.delete(entry.id);
    try {
      await fs.rm(entry.file, { force: true });
    } catch {
      // Nothing more can be done. A header-only file that is left behind loads as an empty chat.
    }
  }

  /** The session of a project with this id, or undefined. */
  function owned(project: string, id: string): Entry | undefined {
    const entry = sessions.get(id);
    return entry !== undefined && entry.project === project ? entry : undefined;
  }

  /** The question card of the session with this id, from its reply line, or undefined. */
  function openCardAsk(entry: Entry, id: string): AskCard | undefined {
    for (const item of entry.items) {
      if (item.kind === 'message' && item.message.ask?.id === id) return item.message.ask;
    }
    return undefined;
  }

  /** True when a user message of the session has this id (a typed answer points at it, D53). */
  function isUserMessageOf(entry: Entry, id: string): boolean {
    return entry.messages.some((message) => message.role === 'user' && message.id === id);
  }

  /** Creates a chat-only session for a start (D55), through the send queue. See SessionStore.createStartedSession. */
  async function createStarted(
    project: string,
    line: StartLine,
    carry?: CarryLine,
  ): Promise<StartCreateResult> {
    const checked = parseStartLine(line);
    if (!checked.ok) return fail(START_REASONS.request);
    const start = checked.value;
    const made = await createSession(project, null, startTitleOf(start));
    if (made === null) return fail(CHAT_REASONS.create);
    const at = start.at;
    // A carry line (D61) comes first, before the start line and any pasted message.
    let text = (carry === undefined ? '' : carryLineText(carry)) + startLineText(start);
    let message: ChatMessage | null = null;
    if (start.way === 'paste') {
      message = { id: newId(), role: 'user', text: start.text, at };
      if (!isSessionId(message.id)) {
        await dropSession(made);
        return fail(CHAT_REASONS.save);
      }
      text += messageLine(message);
    }
    const full = checkLimits(made, text);
    if (full !== null) {
      await dropSession(made);
      return fail(full);
    }
    const saved = await appendLine(made, text, () => {
      if (carry !== undefined) made.items.push({ kind: 'carry', ...carry });
      made.items.push({ kind: 'start', line: start });
      if (message !== null) {
        made.messages.push(message);
        made.items.push({ kind: 'message', message });
      }
      made.bytes += Buffer.byteLength(text, 'utf8');
    });
    if (!saved) {
      logger.error(`chat: a start for session ${made.id} could not be saved`);
      await dropSession(made);
      return fail(CHAT_REASONS.save);
    }
    return { ok: true, session: summaryOf(made) };
  }

  /** The session of a project linked to this feature, the newest when several are. */
  function linkedTo(project: string, feature: string): Entry | undefined {
    let best: Entry | undefined;
    for (const entry of sessions.values()) {
      if (entry.project !== project || entry.feature !== feature) continue;
      if (best === undefined || updatedOf(entry) > updatedOf(best)) best = entry;
    }
    return best;
  }

  /** The refusal of a send that would pass the session's message or byte limit, or null when it fits. */
  function checkLimits(entry: Entry, line: string): string | null {
    if (entry.messages.length >= MAX_SESSION_MESSAGES) return CHAT_REASONS.full;
    if (entry.bytes + Buffer.byteLength(line, 'utf8') > MAX_SESSION_BYTES) return CHAT_REASONS.full;
    return null;
  }

  /** Resolves the target of a send to a session, creating it when the target asks for one. */
  async function resolveTarget(
    request: SendRequest,
  ): Promise<{ ok: true; entry: Entry; created: boolean } | { ok: false; reason: string }> {
    const target = request.target;
    if (target.kind === 'session') {
      const entry = owned(request.project, target.session);
      return entry === undefined
        ? fail(CHAT_REASONS.noSession)
        : { ok: true, entry, created: false };
    }
    if (target.kind === 'feature') {
      const existing = linkedTo(request.project, target.feature);
      if (existing !== undefined) return { ok: true, entry: existing, created: false };
      const made = await createSession(request.project, target.feature, target.feature);
      return made === null ? fail(CHAT_REASONS.create) : { ok: true, entry: made, created: true };
    }
    const made = await createSession(request.project, null, titleOf(request.text));
    return made === null ? fail(CHAT_REASONS.create) : { ok: true, entry: made, created: true };
  }

  return {
    load: async () => {
      sessions.clear();
      view = EMPTY_VIEW;
      await enqueue('load', async () => {
        let projects: Dirent[];
        try {
          projects = await fs.readdir(sessionsDir, { withFileTypes: true });
        } catch {
          projects = [];
        }
        for (const folder of projects) {
          if (!folder.isDirectory()) continue;
          if (!isProjectId(folder.name)) {
            logger.error(`${folder.name}: skipped (not a project folder)`);
            continue;
          }
          await loadProject(folder.name);
        }
        await loadView();
      });
    },

    listForProject: (project) => {
      const found = [...sessions.values()].filter((entry) => entry.project === project);
      return found.map(summaryOf).sort((a, b) => b.updated - a.updated || b.created - a.created);
    },

    findByFeature: (project, feature) => {
      const entry = linkedTo(project, feature);
      return entry === undefined ? null : summaryOf(entry);
    },

    linkedSessions: () =>
      [...sessions.values()].map(summaryOf).filter((summary) => summary.feature !== null),

    read: (project, session) => {
      const entry = owned(project, session);
      if (entry === undefined) return { ok: false, reason: CHAT_REASONS.noSession };
      const messages = entry.messages.map((message) => ({ ...message }));
      const items: ChatItem[] = entry.items.map((item) =>
        item.kind === 'message' ? { kind: 'message', message: { ...item.message } } : { ...item },
      );
      return {
        summary: summaryOf(entry),
        messages,
        items,
        openCard: openCardOf(items),
        skipped: entry.skipped,
      };
    },

    send: (request, reachable, answersCard, carry) =>
      enqueue(SENDS_KEY, async (): Promise<SendResult> => {
        try {
          if (!reachable) return fail(CHAT_REASONS.unreachable);
          const resolved = await resolveTarget(request);
          if (!resolved.ok) return resolved;
          const { entry } = resolved;
          const message: ChatMessage = {
            id: newId(),
            role: 'user',
            text: request.text,
            at: now(),
          };
          if (!isSessionId(message.id)) return fail(CHAT_REASONS.save);
          // With a card, the message answers it (D53): the answer line follows the message in the same write.
          if (answersCard !== undefined) {
            if (resolved.created || openCardOf(entry.items) !== answersCard) {
              return fail(CHAT_RUN_REASONS.notOpen);
            }
          }
          const line = messageLine(message);
          const answerText =
            answersCard === undefined
              ? ''
              : answerLine({ card: answersCard, message: message.id }, message.at);
          // A carry (D61) goes first in a session this send creates, in the same write as the message.
          const carryText = carry !== undefined && resolved.created ? carryLineText(carry) : '';
          const written = carryText + line + answerText;
          const full = checkLimits(entry, written);
          if (full !== null) return fail(full);
          const saved = await appendLine(entry, written, () => {
            if (carryText !== '' && carry !== undefined)
              entry.items.push({ kind: 'carry', ...carry });
            entry.messages.push(message);
            entry.items.push({ kind: 'message', message });
            if (answersCard !== undefined) {
              entry.items.push({
                kind: 'answer',
                card: answersCard,
                at: message.at,
                message: message.id,
              });
            }
            entry.bytes += Buffer.byteLength(written, 'utf8');
          });
          if (!saved) {
            logger.error(`chat: a message to session ${entry.id} could not be saved`);
            if (resolved.created) await dropSession(entry);
            return fail(CHAT_REASONS.save);
          }
          return { ok: true, session: summaryOf(entry), message };
        } catch {
          return fail(CHAT_REASONS.save);
        }
      }),

    appendAssistant: async (project, session, reply) => {
      try {
        const entry = owned(project, session);
        if (entry === undefined) return fail(CHAT_REASONS.noSession);
        const checked = checkReply(reply);
        if (checked === null) return fail(CHAT_REASONS.save);
        const message: ChatMessage = {
          id: newId(),
          role: 'assistant',
          text: checked.text,
          at: now(),
        };
        if (checked.tokens !== undefined) message.tokens = checked.tokens;
        if (checked.cost !== undefined) message.cost = checked.cost;
        if (checked.unpriced !== undefined) message.unpriced = checked.unpriced;
        if (checked.status !== undefined) message.status = checked.status;
        if (checked.steps !== undefined) message.steps = checked.steps;
        if (checked.switched !== undefined) message.switched = checked.switched;
        if (checked.ask !== undefined) {
          // A card id is unique in the session (D53); a repeated id is refused.
          const id = checked.ask.id;
          const repeated = entry.items.some(
            (item) => item.kind === 'message' && item.message.ask?.id === id,
          );
          if (repeated) return fail(CHAT_REASONS.save);
          message.ask = checked.ask;
        }
        if (!isSessionId(message.id)) return fail(CHAT_REASONS.save);
        const line = messageLine(message);
        const saved =
          checkLimits(entry, line) === null && (await appendMessage(entry, message, line));
        if (!saved) {
          logger.error(`chat: a reply to session ${entry.id} could not be saved`);
          return fail(CHAT_REASONS.save);
        }
        return { ok: true };
      } catch {
        return fail(CHAT_REASONS.save);
      }
    },

    createStartedSession: (project, line, carry) =>
      enqueue(SENDS_KEY, async (): Promise<StartCreateResult> => {
        try {
          return await createStarted(project, line, carry);
        } catch {
          return fail(CHAT_REASONS.create);
        }
      }),

    link: (project, session, feature) =>
      enqueue(SENDS_KEY, async (): Promise<StoreResult> => {
        try {
          const entry = owned(project, session);
          if (entry === undefined) return fail(CHAT_REASONS.noSession);
          if (!isFeatureSlug(feature) || entry.feature !== null) return fail(CHAT_REASONS.save);
          if (linkedTo(project, feature) !== undefined) return fail(CHAT_REASONS.save);
          const line = linkLine(feature, now());
          if (entry.bytes + Buffer.byteLength(line, 'utf8') > MAX_SESSION_BYTES) {
            return fail(CHAT_REASONS.save);
          }
          const saved = await appendLine(entry, line, () => {
            entry.feature = feature;
            entry.bytes += Buffer.byteLength(line, 'utf8');
          });
          if (!saved) {
            logger.error(`chat: a link for session ${entry.id} could not be saved`);
            return fail(CHAT_REASONS.save);
          }
          return { ok: true };
        } catch {
          return fail(CHAT_REASONS.save);
        }
      }),

    answer: (project, session, answer) =>
      enqueue(SENDS_KEY, async (): Promise<StoreResult> => {
        try {
          const entry = owned(project, session);
          if (entry === undefined) return fail(CHAT_REASONS.noSession);
          // Only the session's open card can be answered (D53), and the choice must be one of its options.
          const open = openCardOf(entry.items);
          if (open === null || open !== answer.card) return fail(CHAT_RUN_REASONS.notOpen);
          const card = openCardAsk(entry, open);
          if (card === undefined) return fail(CHAT_RUN_REASONS.notOpen);
          if ('choice' in answer) {
            const inRange =
              Number.isSafeInteger(answer.choice) &&
              answer.choice >= 0 &&
              answer.choice < card.options.length;
            if (!inRange) return fail(CHAT_RUN_REASONS.badChoice);
          } else if (!isUserMessageOf(entry, answer.message)) {
            return fail(CHAT_REASONS.save);
          }
          const at = now();
          const line = answerLine(answer, at);
          const bytesFull = entry.bytes + Buffer.byteLength(line, 'utf8') > MAX_SESSION_BYTES;
          if (bytesFull) return fail(CHAT_REASONS.full);
          const item: ChatItem =
            'choice' in answer
              ? { kind: 'answer', card: answer.card, at, choice: answer.choice }
              : { kind: 'answer', card: answer.card, at, message: answer.message };
          const saved = await appendLine(entry, line, () => {
            entry.items.push(item);
            entry.bytes += Buffer.byteLength(line, 'utf8');
          });
          if (!saved) {
            logger.error(`chat: an answer to session ${entry.id} could not be saved`);
            return fail(CHAT_REASONS.save);
          }
          return { ok: true };
        } catch {
          return fail(CHAT_REASONS.save);
        }
      }),

    event: (project, session, event) =>
      enqueue(SENDS_KEY, async (): Promise<StoreResult> => {
        try {
          const entry = owned(project, session);
          if (entry === undefined) return fail(CHAT_REASONS.noSession);
          const names: readonly string[] = ['feature-started', 'spec-locked', ...BUILD_EVENT_NAMES];
          if (!names.includes(event.event) || !isFeatureSlug(event.feature)) {
            return fail(CHAT_REASONS.save);
          }
          const at = now();
          const line = eventLine(event.event, event.feature, at);
          const bytesFull = entry.bytes + Buffer.byteLength(line, 'utf8') > MAX_SESSION_BYTES;
          if (bytesFull) return fail(CHAT_REASONS.full);
          const saved = await appendLine(entry, line, () => {
            entry.items.push({ kind: 'event', event: event.event, feature: event.feature, at });
            entry.bytes += Buffer.byteLength(line, 'utf8');
          });
          if (!saved) {
            logger.error(`chat: an event for session ${entry.id} could not be saved`);
            return fail(CHAT_REASONS.save);
          }
          return { ok: true };
        } catch {
          return fail(CHAT_REASONS.save);
        }
      }),

    receipt: (project, session, receipt) =>
      enqueue(SENDS_KEY, async (): Promise<StoreResult> => {
        try {
          const entry = owned(project, session);
          if (entry === undefined) return fail(CHAT_REASONS.noSession);
          if (!isReceiptKey(receipt.receipt) || !isFeatureSlug(receipt.feature)) {
            return fail(CHAT_REASONS.save);
          }
          const at = now();
          const line = receiptLine(receipt.receipt, receipt.feature, at);
          const bytesFull = entry.bytes + Buffer.byteLength(line, 'utf8') > MAX_SESSION_BYTES;
          if (bytesFull) return fail(CHAT_REASONS.full);
          const saved = await appendLine(entry, line, () => {
            entry.items.push({
              kind: 'receipt',
              receipt: receipt.receipt,
              feature: receipt.feature,
              at,
            });
            entry.bytes += Buffer.byteLength(line, 'utf8');
          });
          if (!saved) {
            logger.error(`chat: a receipt for session ${entry.id} could not be saved`);
            return fail(CHAT_REASONS.save);
          }
          return { ok: true };
        } catch {
          return fail(CHAT_REASONS.save);
        }
      }),

    getView: () => ({ ...view }),

    setView: (next) =>
      enqueue('view', async (): Promise<StoreResult> => {
        const checked = parseWorkspaceView(next);
        if (!checked.ok) return fail(CHAT_REASONS.request);
        const text = `${JSON.stringify({
          v: SESSION_FILE_VERSION,
          project: checked.value.project,
          selection: checked.value.selection,
        })}\n`;
        try {
          await fs.mkdir(rootDir, { recursive: true });
          const written = await writeFileAtomic(
            localEnvironment().files,
            viewFile,
            Buffer.from(text, 'utf8'),
          );
          if (!written.ok) return fail(CHAT_REASONS.save);
        } catch {
          return fail(CHAT_REASONS.save);
        }
        view = checked.value;
        return { ok: true };
      }),
  };
}
