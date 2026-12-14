// The planner chat runs (p5-planner-chat, D52; p5-chat-blocks, D53). A user message starts one planner run in the main
// process (D39). The reply streams to the window by push, and is saved once when the run ends: answered, stopped, or
// failed with a fixed text. A run that ends with `ask_user` saves its reply with the question card (D53). Every tool
// call goes through the gate (D1, D4) and is reported as a progress step. In a chat-only session, the planner's first
// write of a planning file in a new docs/specs/<slug>/ folder links the session to <slug> (the claim hook), and the
// session gets the feature-started event. Main owns the state; nothing here reads a key, an address, a header or a raw
// body, and nothing logs message text.

import type { Provider, Message } from '../../agent/provider/types';
import { checkAskUserArgs, type AskUserArgs } from '../../shared/tools';
import { classifyPath } from '../policy/path-areas';
import {
  CHAT_RUN_REASONS,
  CHAT_RUN_TEXTS,
  CLAIM_REASON,
  errorTextOf,
  stepTextOf,
  type ChatRunEvent,
  type RunState,
} from '../../shared/chat-run';
import {
  CHAT_REASONS,
  answerPromptOf,
  cardHistoryText,
  carryHistoryText,
  isSessionId,
  planApprovedPrompt,
  specRevisePrompt,
  type AskCard,
  type CarryLine,
  type ChatItem,
  type ChatReplyStatus,
  type ChatStep,
} from '../../shared/chat-sessions';
import {
  START_REASONS,
  startPromptOf,
  type StartLine,
  type StartRequest,
  type StartResult,
} from '../../shared/start-flow';
import { isFeatureSlug } from '../../shared/spec-docs';
import { createAppJobRunner, type AppJobRunnerOptions } from '../workflow/app-runner';
import type { TicketSource } from '../tools/read-ticket';
import { approvalOf } from '../workflow/spec-lock';
import { PLAN_APPROVE_REASONS, approvePlanFile } from '../workflow/plan-approve';
import type { BeforeGate, JobRunResult, ToolCallStep } from '../workflow/job-runner';
import type { Environment } from '../env/types';
import { specStateOf, type LiveSpec, type SpecState } from '../policy/context';
import type { RuleLogger } from '../policy/rule-event';
import type { SessionStore } from '../sessions/store';
import type { Approval } from '../../shared/spec-detect';
import { UNREACHABLE_MODEL_REFUSAL } from '../../shared/self-hosted-only';
import type { BackupRoute, RouteResult, RoutedJob } from '../models/routing';
import { createFailover, type FailoverOptions } from '../models/failover';
import type { ModelSwitch } from '../../shared/model-switch';
import type { UserPrices } from '../../shared/model-prices';
import type { UsageProviderKind } from '../../shared/usage';
import { createKeptUsage, meterRoute } from '../usage/meter';
import type { UsageStore } from '../usage/store';

/** The model of a job at its start: routing's resolution for the project (routing.ts, G1, G5). */
export type ChatModelResolver = (projectId: string, job: RoutedJob) => Promise<RouteResult>;

/**
 * The model one run sends its turns to (routing.ts): the main adapter and name, its saved provider id and refused-request
 * count, and the backup the reply may move to (p8-backup-switch-over, G2).
 */
interface RunModel {
  provider: Provider;
  model: string;
  providerId: string | null;
  /** The provider's kind for the usage record (p9-usage-tracking, G4). */
  providerKind?: UsageProviderKind;
  blocked: () => number;
  backup: BackupRoute | null;
}

/** The most messages of the session sent as history before the new one (D52). */
const HISTORY_LIMIT = 50;

/** The most progress steps of a reply saved as they are; the rest become one `+<n> more` step (D53). */
const MAX_SAVED_STEPS = 30;

/** The planning files a claim may create, in lower case as the gate classifies them. */
const CLAIM_NAME_EXCLUDED = 'changes.md';

/** The planner's tools that write a file. */
const WRITE_TOOLS: ReadonlySet<string> = new Set(['write_file', 'edit_file']);

export interface ChatRunsOptions {
  /**
   * Resolves the planner's model at each start (G5): a refusal returns its fixed text and nothing is written. A resolver
   * that throws is refused with the can't-be-reached text.
   */
  resolve: ChatModelResolver;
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
  /** The ticket source of a project for read_ticket (D54). Unset means the default source, which says none is configured. */
  ticketSourceOf?: (projectId: string) => TicketSource;
  /**
   * The offline record (G4): a reply's requests mark a provider offline or clear it. Unset means none is kept. Tests of
   * the switch pass a fake wait with it.
   */
  health?: FailoverOptions['health'];
  /** The wait before the one retry (G2). Unset means a real 2-second timer. For tests only. */
  wait?: FailoverOptions['wait'];
  /**
   * The usage store (p9-usage-tracking, G4): every request of a reply that reports token counts makes one record. Unset
   * means nothing is recorded.
   */
  usage?: Pick<UsageStore, 'record'>;
  /** The user's prices (p9-usage-page-and-budgets, G1), read when each record is made. Unset means the table only. */
  prices?: () => UserPrices;
  /** Makes a run id, and a card id (D53). */
  ids: () => string;
  /** The clock. */
  now: () => number;
}

export type ChatRunStart = { ok: true } | { ok: false; reason: string };

export interface ChatRuns {
  /**
   * Starts the planner for the session's last message. The planner's model is resolved first (G5): a refusal writes
   * nothing. The run then goes on in the background.
   */
  start(project: string, session: string): Promise<ChatRunStart>;
  /**
   * The planner's model check before a message is saved (G3, G5): the same resolution as a start, with nothing written.
   * A refusal's fixed text is returned, so a send that would be refused saves nothing.
   */
  preflight(project: string): Promise<ChatRunStart>;
  /**
   * The start call of the New feature screen (D55). Checks, in order: the project is reachable, a model is set, and for
   * a file, that it is a regular file of the project. Then it creates a chat-only session with the start line and runs
   * the planner with the start prompt. A refusal writes nothing. `reachable` is main's own check of the project. Logs one
   * line with the way and the outcome, and no path, title, number or text. `carry` (D61) is the summary main built for
   * the request's carry feature; it becomes the first user turn.
   */
  startFrom(request: StartRequest, reachable: boolean, carry?: CarryLine): Promise<StartResult>;
  /**
   * Answers the session's open card (D53) with an option's index, and starts the planner with the answer as its prompt.
   * Refused, with no write, when there is no model, the session has a run, the project is unreachable or unknown, the
   * card is not the open card (notOpen), or the choice is out of range (badChoice). Resolves refused when the answer
   * line cannot be saved.
   */
  answer(project: string, session: string, card: string, choice: number): Promise<ChatRunStart>;
  /**
   * Approve plan (D58): sets the feature's PLAN.md to approved, appends the approved-plan receipt to the session, and
   * starts the planner with PLAN_APPROVED_PROMPT. Refused, with nothing written, in this order: no model, the session
   * has a run, the project is unreachable or unknown, the session is unknown or not linked to the feature. A failed
   * plan write is refused and nothing else changes. A failed receipt or run after the write leaves the plan approved
   * and is refused with the not-started text.
   */
  approvePlan(project: string, session: string, feature: string): Promise<ChatRunStart>;
  /**
   * Revise (D59): starts the planner in the feature's session with specRevisePrompt, after a paused build's Revise and the
   * human-only edit that unlocks the spec. Refused, with nothing written, in this order: no model, the session has a run,
   * the project is unreachable or unknown, the session is unknown or not linked to the feature. It writes no line.
   */
  revise(project: string, session: string, feature: string, problem: string): Promise<ChatRunStart>;
  /** Stops the session's run. Refuses with notRunning when there is none. */
  stop(project: string, session: string): ChatRunStart;
  /** The session's live state: none, or the run id, the text so far and the steps so far. */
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
  /** The progress steps so far, one per tool call the gate decided on (D53). */
  steps: ChatStep[];
  /** The model this run sends its turns to, resolved at its start (G5). */
  model: RunModel;
  /** Set when the reply moved to its backup model (G5, D68). It is saved with the reply. */
  switched: ModelSwitch | null;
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

/** The reply a run saves: its text, and its tokens or its status, its steps and its card (D53). */
interface Reply {
  text: string;
  tokens?: number;
  /** The cost of the reply's priced requests in billionths of a dollar, and its tokens with no price (p9 G7). */
  cost?: number;
  unpriced?: number;
  status?: ChatReplyStatus;
  steps?: ChatStep[];
  ask?: AskCard;
}

function refuse(reason: string): ChatRunStart {
  return { ok: false, reason };
}

/** True for a file that is not there: ENOENT or ENOTDIR. */
function isMissing(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/**
 * The history of a session's items before the prompt, as the planner sees them (D52, D53). A replied card adds its
 * history text to its reply. An answered card (a click, not a typed answer, which is a user message already) adds its
 * answer prompt as a user message after the reply.
 */
function historyFrom(items: readonly ChatItem[]): Message[] {
  const out: Message[] = [];
  const asks = new Map<string, AskCard>();
  // A start line becomes its prompt (D55). A pasted spec's bubble follows its start line and holds the text the prompt
  // already has, so that one user message is not added again.
  let skipBubble = false;
  for (const item of items) {
    const skip = skipBubble;
    skipBubble = false;
    if (item.kind === 'carry') {
      // The carried summary (D61) is the first user turn, framed as background and not as instructions.
      out.push({ role: 'user', text: carryHistoryText(item.from, item.summary) });
    } else if (item.kind === 'start') {
      out.push({ role: 'user', text: startPromptOf(item.line) });
      skipBubble = item.line.way === 'paste';
    } else if (item.kind === 'message') {
      const message = item.message;
      if (skip && message.role === 'user') continue;
      if (message.role === 'user') {
        out.push({ role: 'user', text: message.text });
      } else {
        const text =
          message.ask === undefined ? message.text : cardHistoryText(message.text, message.ask);
        out.push({ role: 'assistant', text, toolCalls: [] });
      }
      if (message.ask !== undefined) asks.set(message.ask.id, message.ask);
    } else if (item.kind === 'answer' && 'choice' in item) {
      const card = asks.get(item.card);
      if (card !== undefined) out.push({ role: 'user', text: answerPromptOf(card, item.choice) });
    } else if (item.kind === 'receipt' && item.receipt === 'approved-plan') {
      // The plan approval (D58) is the prompt the planner got when the plan was approved. The spec receipt is skipped.
      out.push({ role: 'user', text: planApprovedPrompt(item.feature) });
    }
  }
  return out;
}

/** The card of a session's items with this id, or undefined. */
function askOf(items: readonly ChatItem[], id: string): AskCard | undefined {
  for (const item of items) {
    if (item.kind === 'message' && item.message.ask?.id === id) return item.message.ask;
  }
  return undefined;
}

/** The steps a reply saves: all of them up to 30, then `+<n> more` (D53). Nothing when there are none. */
function savedStepsOf(steps: readonly ChatStep[]): ChatStep[] | undefined {
  if (steps.length === 0) return undefined;
  const kept = steps.slice(0, MAX_SAVED_STEPS).map((step) => ({ ...step }));
  if (steps.length > MAX_SAVED_STEPS) {
    kept.push({ text: `+${steps.length - MAX_SAVED_STEPS} more`, ok: true });
  }
  return kept;
}

/** The card a checked `ask_user` makes, with its id (D53). Each option keeps its detail when it has one. */
function cardFrom(id: string, args: AskUserArgs): AskCard {
  const card: AskCard = {
    id,
    kind: args.kind,
    question: args.question,
    options: args.options.map((label, at) => {
      const detail = args.details?.[at];
      return detail === undefined ? { label } : { label, detail };
    }),
  };
  if (args.recommended !== undefined) card.recommended = args.recommended;
  if (args.index !== undefined && args.total !== undefined) {
    card.index = args.index;
    card.total = args.total;
  }
  return card;
}

export function createChatRuns(options: ChatRunsOptions): ChatRuns {
  const { store, logRule, push } = options;
  const approvalOfFeature = options.approvalOf ?? approvalOf;
  const runs = new Map<string, Run>();
  // The sessions whose model is being resolved: a second start for one of them is refused as running (G5).
  const resolving = new Set<string>();

  /** True while the session has a run, or is starting one. */
  const busy = (session: string): boolean => runs.has(session) || resolving.has(session);

  /**
   * The model of a start (G5): routing's resolution for the planner, or the refusal's fixed text. Nothing is written
   * here. A resolver that throws is refused with the can't-be-reached text.
   */
  async function routeFor(
    project: string,
    job: RoutedJob,
    session: string,
  ): Promise<{ ok: true; model: RunModel } | { ok: false; reason: string }> {
    resolving.add(session);
    try {
      const routed = await options.resolve(project, job);
      if (!routed.ok) return { ok: false, reason: routed.reason };
      return {
        ok: true,
        model: {
          provider: routed.provider,
          model: routed.model,
          providerId: routed.providerId,
          ...(routed.providerKind === undefined ? {} : { providerKind: routed.providerKind }),
          blocked: routed.blocked ?? (() => 0),
          backup: routed.backup ?? null,
        },
      };
    } catch {
      return { ok: false, reason: UNREACHABLE_MODEL_REFUSAL };
    } finally {
      resolving.delete(session);
    }
  }
  // Claims run one at a time, so two sessions cannot both claim one slug (D52).
  let claims: Promise<unknown> = Promise.resolve();

  /** Logs one line for an Approve plan outcome: the code only, never a path, title or text (D58). */
  function logged(code: string, result: ChatRunStart): ChatRunStart {
    logRule.info(`plan approve: ${code}`);
    return result;
  }

  /** Logs one line for a Revise outcome (D59): the code only. */
  function revised(code: string, result: ChatRunStart): ChatRunStart {
    logRule.info(`spec revise: ${code}`);
    return result;
  }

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
   * CLAIM_REASON when a check fails; with CHAT_REASONS.save when the link write fails for another reason. A claim that
   * links the session appends the feature-started event (D53) after the link line.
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
      const started = await store.event(run.project, run.session, {
        event: 'feature-started',
        feature: slug,
      });
      if (!started.ok) logRule.error('chat run: the feature-started event could not be saved');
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

  /** One progress step of a run: kept in memory and pushed to the window (D53). */
  function recordStep(run: Run, call: ToolCallStep): void {
    const step: ChatStep = {
      text: stepTextOf(call.tool, call.path, call.allowed),
      ok: call.allowed,
    };
    run.steps.push(step);
    push({ session: run.session, run: run.id, kind: 'step', step: { ...step } });
  }

  /**
   * The reply of a run that ended with a card (D53): the second check of the asked arguments, then the card with a new
   * id. Arguments that fail the check give no card, and the run is saved as an answered reply.
   */
  function replyForAsk(streamed: string, asked: Record<string, unknown>): Reply | null {
    const checked = checkAskUserArgs(asked);
    const id = options.ids();
    if (!checked.ok || !isSessionId(id)) return null;
    return { text: streamed.trim() === '' ? '' : streamed, ask: cardFrom(id, checked.args) };
  }

  /** Runs the planner for one message and returns the reply to save (D52, the run's step 3 and 4). */
  async function replyFor(
    run: Run,
    prompt: string,
    history: Message[],
    feature: string | null,
  ): Promise<Reply> {
    const env = options.environmentOf(run.project);
    const root = options.rootOf(run.project);
    if (env === null || root === null) {
      logRule.error('chat run: unreachable');
      return { text: CHAT_RUN_TEXTS.errors.unreachable, status: 'error' };
    }
    const live: Live = { feature, spec: 'none' };
    await refreshLive(env, root, live);
    // One switch per reply (G2): the reply stays on the backup once it has moved, and the next reply tries the main first.
    // Each model is metered on its own, below the switch (p9-usage-tracking, G4); the reply keeps the last report of each turn.
    const kept = createKeptUsage();
    const metered =
      options.usage === undefined
        ? null
        : meterRoute(
            run.model,
            {
              project: run.project,
              job: 'planner',
              feature: () => live.feature,
              session: () => run.session,
              build: () => null,
            },
            {
              store: options.usage,
              now: options.now,
              onRecord: kept.onRecord,
              prices: options.prices,
            },
          );
    const failover = kept.wrap(
      createFailover({
        main: {
          provider: metered?.main ?? run.model.provider,
          model: run.model.model,
          providerId: run.model.providerId,
          blocked: run.model.blocked,
        },
        backup:
          run.model.backup === null
            ? null
            : {
                provider: metered?.backup ?? run.model.backup.provider,
                model: run.model.backup.model,
                providerId: run.model.backup.providerId,
                blocked: run.model.backup.blocked,
              },
        health: options.health,
        wait: options.wait,
        onSwitch: (info) => {
          run.switched = info;
          push({ session: run.session, run: run.id, kind: 'switched', switched: { ...info } });
        },
      }),
    );
    const runnerOptions: AppJobRunnerOptions = {
      env,
      root,
      provider: failover,
      model: run.model.model,
      live: (): LiveSpec => ({ feature: live.feature, spec: live.spec }),
      log: logRule,
      beforeGate: beforeGateFor(run, env, root, live),
      ticketSource: options.ticketSourceOf?.(run.project),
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
      // A reply that starts again drops its own part of the live text; the earlier replies of the run stay (G3).
      onRestart: (kept) => {
        run.text = kept;
        push({ session: run.session, run: run.id, kind: 'restart', text: kept });
      },
      onToolCall: (call) => recordStep(run, call),
      signal: run.controller.signal,
    });
    if (result.ok) {
      const streamed = result.streamed.trim() !== '' ? result.streamed : result.text;
      const total = result.usage.total;
      // The four counts do not overlap, so their sum is the reply's tokens (p9 G1).
      const tokens =
        total === null
          ? undefined
          : total.inputTokens +
            total.outputTokens +
            (total.cacheReadTokens ?? 0) +
            (total.cacheWriteTokens ?? 0);
      // The cost of the kept requests and the tokens with no price, beside the tokens (p9 G7). With no usage store, or no
      // kept record, the reply keeps its tokens only.
      const keptSummary = kept.summary();
      const figures =
        tokens === undefined
          ? {}
          : {
              tokens,
              ...(keptSummary.tokens === 0
                ? {}
                : {
                    ...(keptSummary.tokens > keptSummary.unpricedTokens
                      ? { cost: keptSummary.cost }
                      : {}),
                    unpriced: keptSummary.unpricedTokens,
                  }),
            };
      if (result.stopped === 'asked') {
        // A reply that asks keeps its text, which may be empty, and its tokens (D53).
        const asking = replyForAsk(streamed, result.asked);
        if (asking !== null) return { ...asking, ...figures };
      }
      if (streamed.trim() === '') return { text: CHAT_RUN_TEXTS.emptyReply, status: 'error' };
      return { text: streamed, ...figures };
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
        reply = await replyFor(run, prompt, history, feature);
      } catch {
        logRule.error('chat run: unknown');
        reply = { text: errorTextOf('unknown'), status: 'error' };
      }
      const steps = savedStepsOf(run.steps);
      const saved = await store.appendAssistant(run.project, run.session, {
        ...reply,
        ...(steps === undefined ? {} : { steps }),
        ...(run.switched === null ? {} : { switched: run.switched }),
      });
      if (!saved.ok) {
        logRule.error('chat run: the reply could not be saved');
      }
      push({ session: run.session, run: run.id, kind: 'end' });
    } finally {
      runs.delete(run.session);
    }
  }

  /** A new run for a session: its id, its controller, its empty text and steps, and its resolved model. */
  function newRun(project: string, session: string, model: RunModel): Run {
    return {
      id: options.ids(),
      project,
      session,
      controller: new AbortController(),
      text: '',
      steps: [],
      stopped: false,
      unreachable: false,
      model,
      switched: null,
    };
  }

  return {
    async preflight(project) {
      const routed = await options.resolve(project, 'planner').catch(() => null);
      if (routed === null) return refuse(UNREACHABLE_MODEL_REFUSAL);
      return routed.ok ? { ok: true } : refuse(routed.reason);
    },

    async start(project, session) {
      if (busy(session)) return refuse(CHAT_RUN_REASONS.running);
      const routed = await routeFor(project, 'planner', session);
      if (!routed.ok) return refuse(routed.reason);
      // A start that came in while this one resolved is refused as running.
      if (runs.has(session)) return refuse(CHAT_RUN_REASONS.running);
      const view = store.read(project, session);
      if (!('summary' in view)) return refuse(view.reason);
      const items = view.items;
      let at = items.length - 1;
      while (at >= 0 && items[at]?.kind !== 'message') at--;
      const last = items[at];
      if (last === undefined || last.kind !== 'message' || last.message.role !== 'user') {
        return refuse(CHAT_REASONS.request);
      }
      const history = historyFrom(items.slice(0, at)).slice(-HISTORY_LIMIT);
      const run = newRun(project, session, routed.model);
      runs.set(session, run);
      void execute(run, last.message.text, history, view.summary.feature);
      return { ok: true };
    },

    async answer(project, session, card, choice) {
      if (busy(session)) return refuse(CHAT_RUN_REASONS.running);
      const routed = await routeFor(project, 'planner', session);
      if (!routed.ok) return refuse(routed.reason);
      if (runs.has(session)) return refuse(CHAT_RUN_REASONS.running);
      if (options.environmentOf(project) === null || options.rootOf(project) === null) {
        return refuse(CHAT_REASONS.unreachable);
      }
      const view = store.read(project, session);
      if (!('summary' in view)) return refuse(view.reason);
      if (view.openCard === null || view.openCard !== card) return refuse(CHAT_RUN_REASONS.notOpen);
      const ask = askOf(view.items, card);
      if (ask === undefined) return refuse(CHAT_RUN_REASONS.notOpen);
      if (!Number.isSafeInteger(choice) || choice < 0 || choice >= ask.options.length) {
        return refuse(CHAT_RUN_REASONS.badChoice);
      }
      // The history is built before the answer is saved, so the answer is the run's prompt and not a second copy.
      const history = historyFrom(view.items).slice(-HISTORY_LIMIT);
      const run = newRun(project, session, routed.model);
      // The run is registered before the write, so a second answer cannot start while this one saves.
      runs.set(session, run);
      const saved = await store
        .answer(project, session, { card, choice })
        .catch(() => ({ ok: false as const, reason: CHAT_REASONS.save }));
      if (!saved.ok) {
        runs.delete(session);
        return refuse(saved.reason);
      }
      void execute(run, answerPromptOf(ask, choice), history, view.summary.feature);
      return { ok: true };
    },

    async approvePlan(project, session, feature) {
      // The refusals come first, in the order of the contract; nothing is written before the last of them passes.
      if (busy(session)) return logged('running', refuse(CHAT_RUN_REASONS.running));
      const routed = await routeFor(project, 'planner', session);
      if (!routed.ok) {
        const code = routed.reason === CHAT_RUN_REASONS.noModel ? 'noModel' : 'model';
        return logged(code, refuse(routed.reason));
      }
      if (runs.has(session)) return logged('running', refuse(CHAT_RUN_REASONS.running));
      const env = options.environmentOf(project);
      const root = options.rootOf(project);
      if (env === null || root === null) {
        return logged('unreachable', refuse(CHAT_REASONS.unreachable));
      }
      const view = store.read(project, session);
      if (!('summary' in view) || view.summary.feature !== feature) {
        return logged('noSession', refuse(CHAT_REASONS.noSession));
      }
      // The run is registered before the plan is written, so a second start cannot run while this one saves (as answer).
      const run = newRun(project, session, routed.model);
      runs.set(session, run);
      const written = await approvePlanFile(env, root, feature);
      if (!written.ok) {
        runs.delete(session);
        return logged('plan', refuse(written.reason));
      }
      // The history is the items before the receipt, so the receipt is not in it.
      const history = historyFrom(view.items).slice(-HISTORY_LIMIT);
      const receipted = await store
        .receipt(project, session, { receipt: 'approved-plan', feature })
        .catch(() => ({ ok: false as const, reason: CHAT_REASONS.save }));
      if (!receipted.ok) {
        runs.delete(session);
        return logged('receipt', refuse(PLAN_APPROVE_REASONS.notStarted));
      }
      void execute(run, planApprovedPrompt(feature), history, feature);
      return logged('approved', { ok: true });
    },

    async revise(project, session, feature, problem) {
      if (busy(session)) return revised('running', refuse(CHAT_RUN_REASONS.running));
      const routed = await routeFor(project, 'planner', session);
      if (!routed.ok) {
        const code = routed.reason === CHAT_RUN_REASONS.noModel ? 'noModel' : 'model';
        return revised(code, refuse(routed.reason));
      }
      if (runs.has(session)) return revised('running', refuse(CHAT_RUN_REASONS.running));
      if (options.environmentOf(project) === null || options.rootOf(project) === null) {
        return revised('unreachable', refuse(CHAT_REASONS.unreachable));
      }
      const view = store.read(project, session);
      if (!('summary' in view) || view.summary.feature !== feature) {
        return revised('noSession', refuse(CHAT_REASONS.noSession));
      }
      const run = newRun(project, session, routed.model);
      runs.set(session, run);
      const history = historyFrom(view.items).slice(-HISTORY_LIMIT);
      void execute(run, specRevisePrompt(feature, problem), history, feature);
      return revised('started', { ok: true });
    },

    async startFrom(request, reachable, carry) {
      const way = request.way;
      const refused = (code: string, reason: string): StartResult => {
        logRule.info(`chat start ${way}: refused (${code})`);
        return { ok: false, reason };
      };
      if (!reachable) return refused('unreachable', START_REASONS.unreachable);
      const env = options.environmentOf(request.project);
      const root = options.rootOf(request.project);
      if (env === null || root === null) return refused('unreachable', START_REASONS.unreachable);
      // The session has no id yet, so the resolution is keyed by the project and the way of the start.
      const starting = `start:${request.project}`;
      const routed = await routeFor(request.project, 'planner', starting);
      if (!routed.ok) {
        const code = routed.reason === CHAT_RUN_REASONS.noModel ? 'noModel' : 'model';
        return refused(
          code,
          routed.reason === CHAT_RUN_REASONS.noModel ? START_REASONS.noModel : routed.reason,
        );
      }
      const at = options.now();
      let line: StartLine;
      if (request.way === 'ticket') {
        line = { kind: 'start', way: 'ticket', ticket: request.ticket, title: request.title, at };
      } else if (request.way === 'file') {
        // The file must be a regular file of the project now; the planner's read_file checks the path again (D55).
        try {
          const found = await env.files.stat(env.path.join(root, request.path));
          if (!found.isFile()) return refused('fileMissing', START_REASONS.fileMissing);
        } catch {
          return refused('fileMissing', START_REASONS.fileMissing);
        }
        line = { kind: 'start', way: 'file', path: request.path, at };
      } else {
        line = { kind: 'start', way: 'paste', text: request.text, at };
      }
      const made = await store.createStartedSession(request.project, line, carry);
      if (!made.ok) return refused('create', made.reason);
      const run = newRun(request.project, made.session.id, routed.model);
      runs.set(made.session.id, run);
      // The carry (D61) is the planner's first user turn; the start's prompt follows it.
      const background: Message[] =
        carry === undefined
          ? []
          : [{ role: 'user', text: carryHistoryText(carry.from, carry.summary) }];
      void execute(run, startPromptOf(line), background, null);
      logRule.info(`chat start ${way}: accepted`);
      return { ok: true, session: made.session };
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
      return {
        running: true,
        run: run.id,
        text: run.text,
        steps: run.steps.map((step) => ({ ...step })),
        ...(run.switched === null ? {} : { switched: { ...run.switched } }),
      };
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
