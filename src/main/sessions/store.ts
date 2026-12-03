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
  CHAT_REASONS,
  MAX_MESSAGE_CHARS,
  MAX_SESSION_BYTES,
  MAX_SESSION_MESSAGES,
  SESSION_FILE_VERSION,
  isSessionId,
  parseHeaderLine,
  parseLinkLine,
  parseMessageLine,
  parseWorkspaceFile,
  parseWorkspaceView,
  titleOf,
  type ChatMessage,
  type ChatReplyStatus,
  type HeaderLine,
  type SendRequest,
  type SendResult,
  type SessionSummary,
  type SessionView,
  type WorkspaceView,
} from '../../shared/chat-sessions';
import { isProjectId } from '../../shared/human-actions';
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
  /** The session's view, or the refusal (`noSession`). */
  read(project: string, session: string): SessionView | { ok: false; reason: string };
  /**
   * Appends a user message. `reachable` is main's own check of the project; false refuses with `unreachable`. A
   * feature target without a session creates one; a new target creates a chat-only session.
   */
  send(request: SendRequest, reachable: boolean): Promise<SendResult>;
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
}

/** One session in memory: its header, its messages and what its file holds. */
interface Entry {
  id: string;
  project: string;
  feature: string | null;
  title: string;
  created: number;
  messages: ChatMessage[];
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
  if (message.status !== undefined) line['status'] = message.status;
  return `${JSON.stringify(line)}\n`;
}

/** The JSON line of a link (D52), with the newline that ends it. */
function linkLine(feature: string, at: number): string {
  return `${JSON.stringify({ kind: 'link', feature, at })}\n`;
}

/** The `kind` of a parsed line, or undefined when it has none. */
function kindOfLine(parsed: unknown): unknown {
  return typeof parsed === 'object' && parsed !== null
    ? (parsed as Record<string, unknown>)['kind']
    : undefined;
}

/** A reply after its checks: the trimmed text and the optional tokens and status. */
interface CheckedReply {
  text: string;
  tokens?: number;
  status?: ChatReplyStatus;
}

/** The assistant reply the runs save (D52): its text, and its tokens or its stop or error status. */
export interface AssistantReply {
  text: string;
  /** Input plus output tokens of an answered reply. */
  tokens?: number;
  /** Set on a reply that was stopped or failed. */
  status?: ChatReplyStatus;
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
      if (kindOfLine(parsed) === 'link') {
        // A link (D52) sets the feature when the header has none; the last valid one wins. Otherwise it is skipped.
        const link = valid ? parseLinkLine(parsed) : null;
        if (link === null || !link.ok || headerFeature !== null) {
          skipped++;
        } else {
          feature = link.value.feature;
        }
        continue;
      }
      const message = valid ? parseMessageLine(parsed) : null;
      if (message === null || !message.ok || messages.length >= MAX_SESSION_MESSAGES) {
        skipped++;
        continue;
      }
      messages.push(message.value);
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
      entry.bytes += Buffer.byteLength(line, 'utf8');
    });
  }

  /** The reply's text (trimmed, cut to MAX_MESSAGE_CHARS) and its checked tokens and status, or null when refused. */
  function checkReply(reply: AssistantReply): CheckedReply | null {
    const text = Array.from(reply.text.trim()).slice(0, MAX_MESSAGE_CHARS).join('').trim();
    if (text === '') return null;
    const checked: CheckedReply = { text };
    if (reply.tokens !== undefined) {
      if (!Number.isSafeInteger(reply.tokens) || reply.tokens < 0) return null;
      checked.tokens = reply.tokens;
    }
    if (reply.status !== undefined) {
      if (reply.status !== 'stopped' && reply.status !== 'error') return null;
      checked.status = reply.status;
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

    read: (project, session) => {
      const entry = owned(project, session);
      if (entry === undefined) return { ok: false, reason: CHAT_REASONS.noSession };
      return {
        summary: summaryOf(entry),
        messages: entry.messages.map((message) => ({ ...message })),
        skipped: entry.skipped,
      };
    },

    send: (request, reachable) =>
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
          const line = messageLine(message);
          const full = checkLimits(entry, line);
          if (full !== null) return fail(full);
          const saved = await appendMessage(entry, message, line);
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
        if (checked.status !== undefined) message.status = checked.status;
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
