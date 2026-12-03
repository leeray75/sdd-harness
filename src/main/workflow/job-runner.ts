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
import type { ToolRunner } from '../agent/router';
import type { Environment } from '../env/types';
import type { PolicyContext } from '../policy/context';
import { checkToolCall } from '../policy/gate';
import { makeRuleEvent, type RuleEvent } from '../policy/rule-event';

/** The jobs a request can name: the build loop's two and the planner (D52). */
export type JobRunJob = 'writer' | 'reviewer' | 'planner';

/** One request to a job: its task text and the job's history so far. */
export interface JobRunRequest {
  job: JobRunJob;
  task: string;
  history: Message[];
  /** Receives each streamed text chunk, in order (D52). */
  onText?: (text: string) => void;
  /** Stops the run when set (D52). */
  signal?: AbortSignal;
}

/**
 * A run's outcome. On success the text, the streamed text and the usage of the run. On failure the reason (for the log
 * and the build loop), the kind (the ProviderError kind, `turn-limit`, or `unknown`), the text that arrived before the
 * failure, and the usage when the run got that far.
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
  };
  const toolRunner =
    options.toolRunner ??
    makeToolRunner(options.env, options.root, {
      commandCheck: options.contextNow().commandCheck,
      onRuleEvent: emit,
    });
  return async (request) => {
    let streamed = '';
    const onText = (text: string): void => {
      streamed += text;
      request.onText?.(text);
    };
    const callTool: CallTool = async (name, args) => {
      if (options.beforeGate !== undefined) {
        const claim = await options.beforeGate({ job: request.job, tool: name, args });
        if (!claim.ok) {
          emit(makeRuleEvent({ job: request.job, tool: name, args }, false, claim.reason));
          return { ok: false, reason: claim.reason };
        }
      }
      const decision = checkToolCall({ job: request.job, tool: name, args }, options.contextNow());
      emit(decision.event);
      if (!decision.allow) {
        return { ok: false, reason: decision.reason };
      }
      return toolRunner({ job: request.job, tool: name, args });
    };
    try {
      const result = await runAgentLoop({
        provider: options.provider,
        model: options.model,
        job: request.job,
        prompt: request.task,
        callTool,
        onText,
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
