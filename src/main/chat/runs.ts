// The planner chat runs (p5-planner-chat, D52). A user message starts one planner run in the main process (D39). The
// reply streams to the window by push, and is saved once when the run ends: answered, stopped, or failed with a fixed
// text. Every tool call goes through the gate (D1, D4). In a chat-only session, the planner's first write of a planning
// file in a new docs/specs/<slug>/ folder links the session to <slug> (the claim hook). Main owns the state; nothing here
// reads a key, an address, a header or a raw body, and nothing logs message text.

import type { Provider, Message } from '../../agent/provider/types';
import { classifyPath } from '../policy/path-areas';
import {
  CHAT_RUN_REASONS,
  CHAT_RUN_TEXTS,
  CLAIM_REASON,
  errorTextOf,
  type ChatRunEvent,
  type RunState,
} from '../../shared/chat-run';
import { CHAT_REASONS, type ChatMessage, type ChatReplyStatus } from '../../shared/chat-sessions';
import { isFeatureSlug } from '../../shared/spec-docs';
import { createAppJobRunner, type AppJobRunnerOptions } from '../workflow/app-runner';
import { approvalOf } from '../workflow/spec-lock';
import type { BeforeGate, JobRunResult } from '../workflow/job-runner';
import type { Environment } from '../env/types';
import { specStateOf, type LiveSpec, type SpecState } from '../policy/context';
import type { RuleLogger } from '../policy/rule-event';
import type { SessionStore } from '../sessions/store';
import type { Approval } from '../../shared/spec-detect';

/** The chat model the runs use: the adapter and the model name (model.ts). */
export interface ChatRunModel {
  provider: Provider;
  model: string;
}

/** The most messages of the session sent as history before the new one (D52). */
const HISTORY_LIMIT = 50;

/** The planning files a claim may create, in lower case as the gate classifies them. */
const CLAIM_NAME_EXCLUDED = 'changes.md';

/** The planner's tools that write a file. */
const WRITE_TOOLS: ReadonlySet<string> = new Set(['write_file', 'edit_file']);

export interface ChatRunsOptions {
  /** The resolved chat model, or null when there is none (every start is refused with noModel). */
  model: ChatRunModel | null;
  /** The session store. A run saves its reply and links a claimed session through it. */
  store: SessionStore;
  /** The project's environment (D41), or null for an unknown or unreachable project. */
  environmentOf(projectId: string): Environment | null;
  /** The project's root, or null for an unknown or unreachable project. */
  rootOf(projectId: string): string | null;
  /** The approval of a feature (spec-lock). Defaults to spec-lock's approvalOf. */
  approvalOf?: (env: Environment, root: string, feature: string | null) => Promise<Approval>;
  /** Receives every rule event, and the failure lines of a run (`chat run: <kind>`). */
  logRule: RuleLogger;
  /** Receives each run event, for the window (`harness:chat-run`). */
  push(event: ChatRunEvent): void;
  /** Makes a run id. */
  ids: () => string;
  /** The clock. */
  now: () => number;
}

export type ChatRunStart = { ok: true } | { ok: false; reason: string };

export interface ChatRuns {
  /** Starts the planner for the session's last message. Returns at once; the run goes on in the background. */
  start(project: string, session: string): ChatRunStart;
  /** Stops the session's run. Refuses with notRunning when there is none. */
  stop(project: string, session: string): ChatRunStart;
  /** The session's live state: none, or the run id and the text so far. */
  state(project: string, session: string): RunState;
  /** True while the session has a run. */
  isRunning(project: string, session: string): boolean;
  /** Aborts every run of the project; each one saves the unreachable text. */
  abortProject(projectId: string): void;
}

/** What the claim hook answers: the call may go on to the gate, or it is refused with a reason. */
type GateVerdict = Awaited<ReturnType<BeforeGate>>;

/** One run in memory. */
interface Run {
  id: string;
  project: string;
  session: string;
  controller: AbortController;
  /** The text streamed so far. */
  text: string;
  /** Stop was pressed. */
  stopped: boolean;
  /** The project went unreachable. */
  unreachable: boolean;
}

/** The live values the gate reads for one run: the open feature and its spec state (D36). */
interface Live {
  feature: string | null;
  spec: SpecState;
}

/** The reply a run saves: its text, and its tokens or its status. */
interface Reply {
  text: string;
  tokens?: number;
  status?: ChatReplyStatus;
}

function refuse(reason: string): ChatRunStart {
  return { ok: false, reason };
}

/** True for a file that is not there: ENOENT or ENOTDIR. */
function isMissing(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/** The history entry of one saved message: its text, and no tool turns (D52). */
function historyOf(message: ChatMessage): Message {
  if (message.role === 'user') return { role: 'user', text: message.text };
  return { role: 'assistant', text: message.text, toolCalls: [] };
}

export function createChatRuns(options: ChatRunsOptions): ChatRuns {
  const { model, store, logRule, push } = options;
  const approvalOfFeature = options.approvalOf ?? approvalOf;
  const runs = new Map<string, Run>();
  // Claims run one at a time, so two sessions cannot both claim one slug (D52).
  let claims: Promise<unknown> = Promise.resolve();

  function queued<T>(task: () => Promise<T>): Promise<T> {
    const next = claims.then(task);
    claims = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  /** Reads the approval of the live feature into `live`. A read that throws fails closed (locked). */
  async function refreshLive(env: Environment, root: string, live: Live): Promise<void> {
    try {
      live.spec = specStateOf(await approvalOfFeature(env, root, live.feature));
    } catch {
      live.spec = 'locked';
    }
  }

  /** True when docs/specs/<slug> is not there (the folder is new), by the environment's stat. */
  async function folderMissing(env: Environment, root: string, slug: string): Promise<boolean> {
    try {
      await env.files.stat(env.path.join(root, 'docs', 'specs', slug));
      return false;
    } catch (error) {
      return isMissing(error);
    }
  }

  /**
   * The claim (D52): a planner write of a planning file in a new folder links the session to that slug. Refused with
   * CLAIM_REASON when a check fails; with CHAT_REASONS.save when the link write fails for another reason.
   */
  function claim(
    run: Run,
    env: Environment,
    root: string,
    live: Live,
    slug: string,
    name: string,
  ): Promise<GateVerdict> {
    return queued(async () => {
      if (live.feature !== null) {
        await refreshLive(env, root, live);
        return { ok: true as const };
      }
      const checked =
        name !== CLAIM_NAME_EXCLUDED &&
        isFeatureSlug(slug) &&
        (await folderMissing(env, root, slug));
      if (!checked || store.findByFeature(run.project, slug) !== null) {
        return { ok: false as const, reason: CLAIM_REASON };
      }
      const linked = await store.link(run.project, run.session, slug);
      if (!linked.ok) {
        const held = store.findByFeature(run.project, slug) !== null;
        return { ok: false as const, reason: held ? CLAIM_REASON : CHAT_REASONS.save };
      }
      live.feature = slug;
      await refreshLive(env, root, live);
      return { ok: true as const };
    });
  }

  /** The claim hook, called before each tool call (D52). Only a planner write of a file under docs/specs/<slug>/ is a claim. */
  const beforeGateFor =
    (run: Run, env: Environment, root: string, live: Live): BeforeGate =>
    async (call) => {
      // The approval is read again for every call, so a spec approved mid-run is seen at once (D36).
      await refreshLive(env, root, live);
      const path = call.args['path'];
      if (call.job !== 'planner' || !WRITE_TOOLS.has(call.tool) || typeof path !== 'string') {
        return { ok: true };
      }
      if (live.feature !== null) return { ok: true };
      const area = classifyPath(path);
      if (area.kind !== 'spec-doc') return { ok: true };
      return claim(run, env, root, live, area.feature, area.name);
    };

  /** Runs the planner for one message and returns the reply to save (D52, the run's step 3 and 4). */
  async function answer(
    run: Run,
    prompt: string,
    history: Message[],
    feature: string | null,
  ): Promise<Reply> {
    const env = options.environmentOf(run.project);
    const root = options.rootOf(run.project);
    if (env === null || root === null || model === null) {
      logRule.error('chat run: unreachable');
      return { text: CHAT_RUN_TEXTS.errors.unreachable, status: 'error' };
    }
    const live: Live = { feature, spec: 'none' };
    await refreshLive(env, root, live);
    const runnerOptions: AppJobRunnerOptions = {
      env,
      root,
      provider: model.provider,
      model: model.model,
      live: (): LiveSpec => ({ feature: live.feature, spec: live.spec }),
      log: logRule,
      beforeGate: beforeGateFor(run, env, root, live),
    };
    const runner = await createAppJobRunner(runnerOptions);
    const result: JobRunResult = await runner({
      job: 'planner',
      task: prompt,
      history,
      onText: (text) => {
        run.text += text;
        push({ session: run.session, run: run.id, kind: 'text', text });
      },
      signal: run.controller.signal,
    });
    if (result.ok) {
      const streamed = result.streamed.trim() !== '' ? result.streamed : result.text;
      if (streamed.trim() === '') return { text: CHAT_RUN_TEXTS.emptyReply, status: 'error' };
      if (result.usage.total === null) return { text: streamed };
      const { inputTokens, outputTokens } = result.usage.total;
      return { text: streamed, tokens: inputTokens + outputTokens };
    }
    if (run.unreachable) {
      return { text: CHAT_RUN_TEXTS.errors.unreachable, status: 'error' };
    }
    if (run.stopped && result.kind === 'aborted') {
      const streamed =
        result.streamed.trim() === '' ? CHAT_RUN_TEXTS.stoppedEmpty : result.streamed;
      return { text: streamed, status: 'stopped' };
    }
    logRule.error(`chat run: ${result.kind}`);
    return { text: errorTextOf(result.kind), status: 'error' };
  }

  /** Runs one message from start to end: streams, saves once, pushes the end and removes the run. Never rejects. */
  async function execute(
    run: Run,
    prompt: string,
    history: Message[],
    feature: string | null,
  ): Promise<void> {
    try {
      push({ session: run.session, run: run.id, kind: 'start' });
      let reply: Reply;
      try {
        reply = await answer(run, prompt, history, feature);
      } catch {
        logRule.error('chat run: unknown');
        reply = { text: errorTextOf('unknown'), status: 'error' };
      }
      const saved = await store.appendAssistant(run.project, run.session, reply);
      if (!saved.ok) {
        logRule.error('chat run: the reply could not be saved');
      }
      push({ session: run.session, run: run.id, kind: 'end' });
    } finally {
      runs.delete(run.session);
    }
  }

  return {
    start(project, session) {
      if (model === null) return refuse(CHAT_RUN_REASONS.noModel);
      if (runs.has(session)) return refuse(CHAT_RUN_REASONS.running);
      const view = store.read(project, session);
      if (!('summary' in view)) return refuse(view.reason);
      const messages = view.messages;
      const last = messages[messages.length - 1];
      if (last === undefined || last.role !== 'user') return refuse(CHAT_REASONS.request);
      const history = messages.slice(0, -1).slice(-HISTORY_LIMIT).map(historyOf);
      const run: Run = {
        id: options.ids(),
        project,
        session,
        controller: new AbortController(),
        text: '',
        stopped: false,
        unreachable: false,
      };
      runs.set(session, run);
      void execute(run, last.text, history, view.summary.feature);
      return { ok: true };
    },

    stop(project, session) {
      const run = runs.get(session);
      if (run === undefined || run.project !== project) return refuse(CHAT_RUN_REASONS.notRunning);
      run.stopped = true;
      run.controller.abort();
      return { ok: true };
    },

    state(project, session) {
      const run = runs.get(session);
      if (run === undefined || run.project !== project) return { running: false };
      return { running: true, run: run.id, text: run.text };
    },

    isRunning(project, session) {
      const run = runs.get(session);
      return run !== undefined && run.project === project;
    },

    abortProject(projectId) {
      for (const run of runs.values()) {
        if (run.project !== projectId) continue;
        run.unreachable = true;
        run.controller.abort();
      }
    },
  };
}
