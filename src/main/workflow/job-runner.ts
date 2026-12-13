// The job runner of the build loop (p3-build-loop, D37) and of the planner chat (p5-planner-chat, D52). It runs one
// writer, reviewer or planner request through the agent loop, with the job's own history, and checks every tool call in
// the main process before it runs (D4). The gate decides what may run, and the tool runner runs it inside the project
// root. The runner never runs git: the tool registry has no git tool, and run_command goes through the D31 allowlist.
// Its only model access is the injected provider.

import { describeError } from '../../agent/errors';
import { runAgentLoop, type CallTool, type LoopUsage } from '../../agent/loop';
import { ProviderError, type Message, type Provider } from '../../agent/provider/types';
import { TURN_CAPS } from '../../shared/build-docs';
import { makeToolRunner } from '../agent/host';
import { checkRunCommandArgs } from '../../shared/tools';
import type { ActivityRecorder } from '../activity/recorder';
import type { DetectedCommands } from '../commands/detect';
import type { TicketSource } from '../tools/read-ticket';
import type { ToolRunner, ToolRunResult } from '../agent/router';
import type { Environment } from '../env/types';
import { isTestForm } from '../policy/command-allowlist';
import type { PolicyContext } from '../policy/context';
import { checkToolCall } from '../policy/gate';
import { makeRuleEvent, type DecisionEvent, type RuleEvent } from '../policy/rule-event';

/** The jobs a request can name: the build loop's two and the planner (D52). */
export type JobRunJob = 'writer' | 'reviewer' | 'planner';

/** One request to a job: its task text and the job's history so far. */
export interface JobRunRequest {
  job: JobRunJob;
  task: string;
  history: Message[];
  /** Receives each streamed text chunk, in order (D52). */
  onText?: (text: string) => void;
  /**
   * Called when a reply restarts after a retry or a switch (p8-backup-switch-over, G3), with the text to keep: the earlier
   * replies' text. The runner's own streamed copy is set to it first. A throw is caught.
   */
  onRestart?: (kept: string) => void;
  /** Stops the run when set (D52). */
  signal?: AbortSignal;
  /**
   * Receives each tool call after its gate decision (D53): the tool, the call's own path argument or null, and whether
   * the gate let it run. A refused call comes with allowed false. `ask_user` is not reported. A throw is caught.
   */
  onToolCall?: (call: ToolCallStep) => void;
}

/** One tool call as the step report sees it (D53). */
export interface ToolCallStep {
  tool: string;
  /** The call's own `path` argument, when it is a string; otherwise null. */
  path: string | null;
  /** False when the gate or the before-gate check refused the call. */
  allowed: boolean;
}

/**
 * A run's outcome. On success the text, the streamed text and the usage of the run. A run that ends with an
 * `ask_user` call (D53) is a success with `stopped: 'asked'` and the call's parsed arguments. On failure the reason
 * (for the log and the build loop), the kind (the ProviderError kind, `turn-limit`, or `unknown`), the text that
 * arrived before the failure, and the usage when the run got that far.
 */
export type JobRunResult =
  | {
      ok: true;
      text: string;
      streamed: string;
      messages: Message[];
      usage: LoopUsage;
      stopped: 'answered';
    }
  | {
      ok: true;
      text: string;
      streamed: string;
      messages: Message[];
      usage: LoopUsage;
      stopped: 'asked';
      asked: Record<string, unknown>;
    }
  | {
      ok: false;
      reason: string;
      kind: string;
      streamed: string;
      usage: LoopUsage | null;
    };

/** Runs one request. It never throws: a failure comes back as `ok: false`. */
export type JobRunner = (request: JobRunRequest) => Promise<JobRunResult>;

/** The gate's first check, run before checkToolCall for each tool call (D52). */
export type BeforeGate = (call: {
  job: JobRunJob;
  tool: string;
  args: Record<string, unknown>;
}) => Promise<{ ok: true } | { ok: false; reason: string }>;

export interface JobRunnerOptions {
  /** The project's environment (D41). The tools and the command runner reach the project only through it. */
  env: Environment;
  /** The project root. Tools work only inside it. */
  root: string;
  provider: Provider;
  model: string;
  /** The policy context for each call, read at the moment of the call. */
  contextNow: () => PolicyContext;
  /** Runs an allowed call. Unset means makeToolRunner for the root, with the context's command check. */
  toolRunner?: ToolRunner;
  /** Where read_ticket reads from (D54). Unset means the default source, which says none is configured. */
  ticketSource?: TicketSource;
  /** Overrides the turn caps (TURN_CAPS). For tests only. */
  maxTurns?: number;
  /**
   * Receives every rule event: the gate's decision for each call, allowed or denied, and the revert
   * and network events of run_command (D30, D31). Unset means none are reported. A throw is caught.
   */
  onRuleEvent?: (event: RuleEvent) => void;
  /**
   * Runs before the gate for each tool call (D52). A refusal goes back to the model as the tool error, without a gate
   * check, and is logged as a rule event with its reason. contextNow is read after it returns.
   */
  beforeGate?: BeforeGate;
  /**
   * Receives the build's activity (p7-activity-log, D62): each tool call after its gate decision (a refusal at once, an
   * allowed call after it ran), and each revert and proxy-only network event. Unset means none is recorded, as for the
   * planner chat. A throw is caught.
   */
  activity?: ActivityRecorder;
  /** The project's detected commands (D31), for the test flag of run_command in the activity log. Unset means no flag. */
  detected?: DetectedCommands;
}

/** The first line run_command writes for a run that passed: its statusLine for exit code 0 (run-command.ts). */
const PASSING_STATUS_LINE = 'exit code 0';

/**
 * The passed flag of one command call (p7-activity-log, revision 1, D62). True only when the tool result is ok and its
 * first output line is run_command's own status line for exit code 0. A non-zero exit, a time-out, a signal, and a call
 * that could not start are all false. Only this boolean is kept: the rest of the output is not read.
 */
export function commandPassed(result: ToolRunResult): boolean {
  if (!result.ok) return false;
  const firstLine = result.output.split('\n', 1)[0];
  return firstLine === PASSING_STATUS_LINE;
}

/** The kind of a failed run: a ProviderError's kind, else `unknown`. */
function kindOf(error: unknown): string {
  return error instanceof ProviderError ? error.kind : 'unknown';
}

/** Builds the job runner for one project root and one provider. */
export function createInProcessJobRunner(options: JobRunnerOptions): JobRunner {
  // A throwing callback must not fail the run (p3-ship): the event is dropped instead.
  const emit = (event: RuleEvent): void => {
    try {
      options.onRuleEvent?.(event);
    } catch {
      // The log is best effort; the call's own outcome does not depend on it.
    }
    // The activity keeps reverts and proxy-only network events. A gate decision is recorded as its tool call (below).
    if (event.kind !== 'rule') {
      try {
        options.activity?.rule(event);
      } catch {
        // The activity is best effort, as the log is.
      }
    }
  };
  /** The test flag of a run_command call (D31): true when it matches a detected test form; undefined without the forms. */
  const testFlagOf = (name: string, args: Record<string, unknown>): boolean | undefined => {
    if (name !== 'run_command' || options.detected === undefined) return undefined;
    const checked = checkRunCommandArgs(args);
    return checked.ok
      ? isTestForm(options.detected, checked.args.program, checked.args.args)
      : false;
  };
  const toolRunner =
    options.toolRunner ??
    makeToolRunner(options.env, options.root, {
      commandCheck: options.contextNow().commandCheck,
      onRuleEvent: emit,
      ticketSource: options.ticketSource,
    });
  return async (request) => {
    let streamed = '';
    const onText = (text: string): void => {
      streamed += text;
      request.onText?.(text);
    };
    // A reply that restarts drops its own part of the streamed copy (G3); the earlier replies stay.
    const onRestart = (kept: string): void => {
      streamed = kept;
      try {
        request.onRestart?.(kept);
      } catch {
        // The window's text is best effort; the run does not depend on it.
      }
    };
    // A throwing step report must not fail the run (D53), as with the rule events.
    const report = (name: string, args: Record<string, unknown>, allowed: boolean): void => {
      if (request.onToolCall === undefined || name === 'ask_user') return;
      const path = typeof args['path'] === 'string' ? args['path'] : null;
      try {
        request.onToolCall({ tool: name, path, allowed });
      } catch {
        // The step is best effort; the call's own outcome does not depend on it.
      }
    };
    // The activity record of one call (D62): a refusal at once, an allowed call after it ran (its passed flag is the
    // command's status line, see commandPassed). The planner's calls and ask_user are not recorded. A throw is caught.
    const recordCall = (
      name: string,
      args: Record<string, unknown>,
      target: DecisionEvent['target'],
      allowed: boolean,
      extra: { reason?: string; passed?: boolean },
    ): void => {
      if (options.activity === undefined || request.job === 'planner' || name === 'ask_user')
        return;
      const test = testFlagOf(name, args);
      try {
        options.activity.tool({
          job: request.job,
          tool: name,
          target,
          allowed,
          ...(allowed ? {} : { reason: extra.reason }),
          ...(test === undefined ? {} : { test }),
          ...(name === 'run_command' && extra.passed !== undefined ? { passed: extra.passed } : {}),
        });
      } catch {
        // The activity is best effort, as the log is.
      }
    };
    const callTool: CallTool = async (name, args) => {
      if (options.beforeGate !== undefined) {
        const claim = await options.beforeGate({ job: request.job, tool: name, args });
        if (!claim.ok) {
          const event = makeRuleEvent({ job: request.job, tool: name, args }, false, claim.reason);
          emit(event);
          report(name, args, false);
          recordCall(name, args, event.target, false, { reason: claim.reason });
          return { ok: false, reason: claim.reason };
        }
      }
      const decision = checkToolCall({ job: request.job, tool: name, args }, options.contextNow());
      emit(decision.event);
      report(name, args, decision.allow);
      if (!decision.allow) {
        recordCall(name, args, decision.event.target, false, { reason: decision.reason });
        return { ok: false, reason: decision.reason };
      }
      const result = await toolRunner({ job: request.job, tool: name, args });
      recordCall(name, args, decision.event.target, true, { passed: commandPassed(result) });
      return result;
    };
    try {
      const result = await runAgentLoop({
        provider: options.provider,
        model: options.model,
        job: request.job,
        prompt: request.task,
        callTool,
        onText,
        onRestart,
        maxTurns: options.maxTurns ?? TURN_CAPS[request.job],
        history: request.history,
        signal: request.signal,
      });
      if (result.stopped === 'turn-limit') {
        return {
          ok: false,
          reason: `the ${request.job} did not finish within its turn limit`,
          kind: 'turn-limit',
          streamed,
          usage: result.usage,
        };
      }
      if (result.stopped === 'asked' && result.asked !== undefined) {
        return {
          ok: true,
          text: result.text,
          streamed: result.streamed,
          messages: result.messages,
          usage: result.usage,
          stopped: 'asked',
          asked: result.asked,
        };
      }
      return {
        ok: true,
        text: result.text,
        streamed: result.streamed,
        messages: result.messages,
        usage: result.usage,
        stopped: 'answered',
      };
    } catch (error) {
      return {
        ok: false,
        reason: describeError(error),
        kind: kindOf(error),
        streamed,
        usage: null,
      };
    }
  };
}
