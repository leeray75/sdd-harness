// The documents pane's IPC handlers (p6-documents-pane, D57): harness:feature-docs, harness:feature-docs-watch and
// harness:story-source, and the push of a watched folder's change. Each handler checks the sender first, then the exact
// shape of its request (no extra keys), then the project and the feature. A refusal is a fixed DOC_TEXTS text. The
// window keeps one watch: a new one replaces it, and the watch closes when its project is removed or unreachable, and is
// armed and pushed again when the project comes back. Logs name the outcome only, never a path or a text. Main only.

import type { HumanActionSender } from '../human/channel';
import type { Logger } from '../log';
import type { Environment } from '../env/types';
import type { Approval } from '../../shared/spec-detect';
import { isFeatureSlug } from '../../shared/spec-docs';
import { type ChatItem, type SessionView, UUID_PATTERN } from '../../shared/chat-sessions';
import { DOC_TEXTS } from '../../shared/documents-pane';
import type {
  FeatureDocsChanged,
  FeatureDocsResult,
  FeatureStory,
  StorySourceResult,
} from '../../shared/bridge';
import type { TrackerTicket } from '../tracker/service';
import { createFeatureDocsWatcher, type FeatureDocsWatcher, readFeatureDocs } from './feature-docs';
import { inspectSpecFile } from './spec-folders';

/** A project's connection state, as the registry reports it. */
export type ProjectConnection = 'connected' | 'unreachable';

export interface FeatureDocsCallsDeps {
  /** True only for the app's own window. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The registry's state of a project, or null when it is not known. */
  stateOf: (projectId: string) => ProjectConnection | null;
  /** The project's environment, or null when it is unreachable. */
  environmentOf: (projectId: string) => Environment | null;
  /** The project's root, or null when it is unreachable. */
  rootOf: (projectId: string) => string | null;
  /** The feature's approval, read from the project's lock file (D36). It may throw: the read is then `unchecked`. */
  approvalOf: (env: Environment, root: string, feature: string) => Promise<Approval>;
  /** The tracker's ticket source of a project, for a Story that came from GitHub. */
  ticketSource: (projectId: string) => { read(id: string): Promise<TrackerTicket> };
  /** The session store's read of one session, for the Story and its first message. */
  readSession: (
    projectId: string,
    sessionId: string,
  ) => SessionView | { ok: false; reason: string };
  /** Tells the window that a watched folder changed. */
  push: (event: FeatureDocsChanged) => void;
  /** True while a build controller is live for the feature (D59): the read's `build.live`. Unset means false. */
  buildLive?: (projectId: string, feature: string) => boolean;
  /** The project's commit format (D40), for the ship facts of a build-done or closed feature (D60). Unset takes the default. */
  commitFormatOf?: (projectId: string) => string | undefined;
  logger: Pick<Logger, 'info' | 'error'>;
  /** The watcher factory (the default is createFeatureDocsWatcher). */
  createWatcher?: typeof createFeatureDocsWatcher;
  /** The watcher's debounce, in milliseconds (the default is 150). */
  debounceMs?: number;
}

export interface FeatureDocsCalls {
  read(sender: HumanActionSender, raw: unknown): Promise<FeatureDocsResult>;
  watch(
    sender: HumanActionSender,
    raw: unknown,
  ): Promise<{ ok: true } | { ok: false; reason: string }>;
  storySource(sender: HumanActionSender, raw: unknown): Promise<StorySourceResult>;
  /** The registry reports a project's state; a watch of it is closed or armed and pushed. */
  stateChanged(projectId: string, state: ProjectConnection): void;
  /** The project was removed: its watch closes. */
  projectRemoved(projectId: string): void;
  /** A feature's build changed (D59): the watched feature's documents are read again by the window. */
  buildChanged(projectId: string, feature: string): void;
  /** The window closed: its watch closes. */
  close(): void;
}

/** A project id: a lowercase UUID, or the dev project's id. Anything else is refused. */
const PROJECT_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The values of a request with exactly the listed keys, or null when its keys differ or it is not a plain object. */
function exactRequest(raw: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!isRecord(raw)) return null;
  const found = Object.keys(raw).sort();
  const wanted = [...keys].sort();
  if (found.length !== wanted.length || found.some((key, index) => key !== wanted[index])) {
    return null;
  }
  return raw;
}

/** A project id and a feature slug from a request with exactly these two keys, or null. */
function projectFeatureOf(raw: unknown): { projectId: string; feature: string } | null {
  const request = exactRequest(raw, ['projectId', 'feature']);
  if (request === null) return null;
  const projectId = request['projectId'];
  const feature = request['feature'];
  if (typeof projectId !== 'string' || !PROJECT_ID_PATTERN.test(projectId)) return null;
  if (!isFeatureSlug(feature)) return null;
  return { projectId, feature };
}

/** The refusal of a call with a fixed text. */
function refused(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

export function createFeatureDocsCalls(deps: FeatureDocsCallsDeps): FeatureDocsCalls {
  const createWatcher = deps.createWatcher ?? createFeatureDocsWatcher;
  const debounceMs = deps.debounceMs ?? 150;

  // The one watch of the window: the wanted pair, and the watcher while the project is connected.
  let wanted: { projectId: string; feature: string } | null = null;
  let watcher: FeatureDocsWatcher | null = null;

  function stopWatcher(): void {
    const current = watcher;
    watcher = null;
    current?.close();
  }

  /** Arms the wanted feature's watcher when its project is connected; a closed or unreachable project gets none. */
  function startWatcher(): void {
    stopWatcher();
    const target = wanted;
    if (target === null) return;
    const env = deps.environmentOf(target.projectId);
    const root = deps.rootOf(target.projectId);
    if (env === null || root === null) return;
    watcher = createWatcher({
      env,
      root,
      feature: target.feature,
      debounceMs,
      onChange: () => deps.push({ projectId: target.projectId, feature: target.feature }),
    });
    // Re-arm at once: a folder that was not there yet, or a watch that failed, is watched now (D57).
    void watcher.refresh().catch(() => undefined);
  }

  /** The approval of a feature, or `unchecked` when it cannot be read. */
  async function approvalFor(env: Environment, root: string, feature: string): Promise<Approval> {
    try {
      return await deps.approvalOf(env, root, feature);
    } catch {
      return 'unchecked';
    }
  }

  return {
    async read(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused(DOC_TEXTS.request);
      const request = projectFeatureOf(raw);
      if (request === null) return refused(DOC_TEXTS.request);
      const state = deps.stateOf(request.projectId);
      if (state === null) return refused(DOC_TEXTS.request);
      const env = deps.environmentOf(request.projectId);
      const root = deps.rootOf(request.projectId);
      if (state !== 'connected' || env === null || root === null) {
        deps.logger.info('feature docs read: unreachable');
        return refused(DOC_TEXTS.unreachable);
      }
      try {
        const approval = await approvalFor(env, root, request.feature);
        const live = deps.buildLive?.(request.projectId, request.feature) ?? false;
        const commitFormat = deps.commitFormatOf?.(request.projectId);
        const docs = await readFeatureDocs(
          env,
          root,
          request.feature,
          approval,
          live,
          commitFormat,
        );
        deps.logger.info(`feature docs read: ${docs === null ? 'absent' : 'ok'}`);
        return { ok: true, docs };
      } catch {
        deps.logger.error('feature docs read: failed');
        return refused(DOC_TEXTS.request);
      }
    },

    async watch(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused(DOC_TEXTS.request);
      if (raw === null) {
        wanted = null;
        stopWatcher();
        deps.logger.info('feature docs watch: stopped');
        return { ok: true };
      }
      const request = projectFeatureOf(raw);
      if (request === null) return refused(DOC_TEXTS.request);
      if (deps.stateOf(request.projectId) === null) return refused(DOC_TEXTS.request);
      wanted = request;
      if (deps.stateOf(request.projectId) === 'connected') startWatcher();
      else stopWatcher();
      deps.logger.info('feature docs watch: set');
      return { ok: true };
    },

    async storySource(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused(DOC_TEXTS.request);
      const request = exactRequest(raw, ['projectId', 'sessionId']);
      if (request === null) return refused(DOC_TEXTS.request);
      const projectId = request['projectId'];
      const sessionId = request['sessionId'];
      if (typeof projectId !== 'string' || !PROJECT_ID_PATTERN.test(projectId)) {
        return refused(DOC_TEXTS.request);
      }
      if (typeof sessionId !== 'string' || !UUID_PATTERN.test(sessionId)) {
        return refused(DOC_TEXTS.request);
      }
      if (deps.stateOf(projectId) === null) return refused(DOC_TEXTS.request);
      const view = deps.readSession(projectId, sessionId);
      if (!('messages' in view)) return refused(DOC_TEXTS.request);
      try {
        const story = await storyOf(projectId, view);
        if (story === null) return refused(DOC_TEXTS.request);
        deps.logger.info(`story source: ${story.kind}`);
        return { ok: true, story };
      } catch {
        deps.logger.error('story source: failed');
        return refused(DOC_TEXTS.request);
      }
    },

    stateChanged(projectId, state) {
      if (wanted === null || wanted.projectId !== projectId) return;
      if (state === 'connected') {
        startWatcher();
        deps.push({ projectId, feature: wanted.feature });
      } else {
        stopWatcher();
      }
    },

    projectRemoved(projectId) {
      if (wanted === null || wanted.projectId !== projectId) return;
      wanted = null;
      stopWatcher();
    },

    buildChanged(projectId, feature) {
      if (wanted === null || wanted.projectId !== projectId || wanted.feature !== feature) return;
      deps.push({ projectId, feature });
    },

    close() {
      wanted = null;
      stopWatcher();
    },
  };

  /**
   * The Story of a session (D57): the start line's source, or the first user message when there is no start line. A
   * ticket is read through the tracker; a file through the environment, inside the project root only. Null for a file
   * path outside the root, which is refused.
   */
  async function storyOf(projectId: string, view: SessionView): Promise<FeatureStory | null> {
    const start = view.items.find(
      (item): item is Extract<ChatItem, { kind: 'start' }> => item.kind === 'start',
    );
    const at = Date.now();
    if (start === undefined) {
      const first = view.messages.find((message) => message.role === 'user');
      if (first === undefined) return { kind: 'none' };
      return { kind: 'message', title: '', text: first.text, at };
    }
    const line = start.line;
    if (line.way === 'paste') return { kind: 'paste', title: '', text: line.text, at };
    if (line.way === 'ticket') {
      const read = await deps.ticketSource(projectId).read(String(line.ticket));
      if (!read.ok) {
        return {
          kind: 'ticket',
          title: `#${line.ticket} ${line.title}`,
          text: '',
          at,
          note: read.reason,
        };
      }
      return { kind: 'ticket', title: `#${line.ticket} ${read.title}`, text: read.body, at };
    }
    return fileStory(projectId, line.path, at);
  }

  /** The Story of a file start: its path is checked to be inside the root, then read through the environment. */
  async function fileStory(
    projectId: string,
    path: string,
    at: number,
  ): Promise<FeatureStory | null> {
    const env = deps.environmentOf(projectId);
    const root = deps.rootOf(projectId);
    if (env === null || root === null) {
      return { kind: 'file', title: '', text: '', at, note: DOC_TEXTS.unreachable };
    }
    const resolved = env.path.resolve(root, path);
    const relative = env.path.relative(root, resolved);
    const first = relative.split(/[\\/]/)[0] ?? '';
    if (relative === '' || first === '..' || env.path.isAbsolute(relative)) return null;
    const inspected = await inspectSpecFile(env, resolved, true);
    const title = env.path.basename(resolved);
    if (inspected.file.state !== 'present' || inspected.text === null) {
      return { kind: 'file', title, text: '', at, note: DOC_TEXTS.unreadable };
    }
    return { kind: 'file', title, text: inspected.text, at };
  }
}
