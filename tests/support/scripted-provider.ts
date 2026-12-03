// A scripted provider for the build-loop and chat tests (p3-build-loop, D37; p5-planner-chat, D52). It replays canned
// turns, one per request, so the whole loop runs with no network. It picks the job from each request's system prompt
// (the writer, reviewer or planner prompt), records every request, and throws when a job has no turns left. A turn can
// throw a ProviderError of a given kind, or hold a stalled stream until the run's signal is set. It honours the signal:
// once it is set, it yields nothing more and throws ProviderError('aborted'). It lives under tests/, so it is not in
// the app build.

import { JOB_PROMPTS } from '../../src/agent/jobs';
import {
  ProviderError,
  type Message,
  type ModelInfo,
  type Provider,
  type ProviderErrorKind,
  type ProviderRequest,
  type StreamEvent,
  type ToolDefinition,
} from '../../src/agent/provider/types';

/** The jobs the scripted provider knows: the build loop's two, and the planner (D52). */
export type ScriptedJob = 'writer' | 'reviewer' | 'planner';

/**
 * One canned model reply: its text, then its tool calls, then done. `error` throws a ProviderError of that kind after the
 * text. `hold` stops after the text and waits until the run's signal is set, then throws ProviderError('aborted') (a
 * stalled stream, for the Stop tests); without a signal it ends the reply.
 */
export interface ScriptedTurn {
  text?: string;
  toolCalls?: { name: string; args: Record<string, unknown> }[];
  /** Usage sent with the reply, as input and output tokens. */
  usage?: { inputTokens: number; outputTokens: number };
  error?: ProviderErrorKind;
  status?: number;
  hold?: boolean;
}

/** One request the provider received: its job, messages and advertised tools. */
export interface ScriptedRequest {
  job: ScriptedJob;
  messages: Message[];
  tools: ToolDefinition[];
}

export interface ScriptedProvider extends Provider {
  /** Every request in order, with a copy of its messages and tools. */
  readonly requests: ScriptedRequest[];
}

function jobOf(system: string | undefined): ScriptedJob {
  if (system === JOB_PROMPTS.writer.system) {
    return 'writer';
  }
  if (system === JOB_PROMPTS.reviewer.system) {
    return 'reviewer';
  }
  if (system === JOB_PROMPTS.planner.system) {
    return 'planner';
  }
  throw new Error('script has no job for this system prompt');
}

/** Waits until the signal is set. With no signal there is nothing to wait for, so it returns at once. */
function untilAborted(signal: AbortSignal | undefined): Promise<void> {
  if (signal === undefined || signal.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    signal.addEventListener('abort', () => resolve(), { once: true });
  });
}

async function* eventsOf(
  turn: ScriptedTurn,
  signal: AbortSignal | undefined,
): AsyncGenerator<StreamEvent> {
  const check = (): void => {
    if (signal?.aborted) {
      throw new ProviderError('aborted');
    }
  };
  if (turn.text !== undefined && turn.text !== '') {
    check();
    yield { type: 'text', text: turn.text };
  }
  if (turn.error !== undefined) {
    check();
    throw new ProviderError(turn.error, turn.status);
  }
  if (turn.hold === true) {
    await untilAborted(signal);
    check();
  }
  const calls = turn.toolCalls ?? [];
  for (const [index, call] of calls.entries()) {
    check();
    yield {
      type: 'tool-call',
      id: `call_${index + 1}`,
      name: call.name,
      arguments: JSON.stringify(call.args),
    };
  }
  check();
  if (turn.usage !== undefined) {
    yield {
      type: 'usage',
      inputTokens: turn.usage.inputTokens,
      outputTokens: turn.usage.outputTokens,
    } as StreamEvent;
  }
  yield { type: 'done', stopReason: calls.length > 0 ? 'tool-use' : 'end' };
}

/** A provider that replays each job's script in order. Each job has its own turns. */
export function createScriptedProvider(
  script: Partial<Record<ScriptedJob, ScriptedTurn[]>>,
): ScriptedProvider {
  const next: Record<ScriptedJob, number> = { writer: 0, reviewer: 0, planner: 0 };
  const requests: ScriptedRequest[] = [];
  return {
    requests,
    listModels(): Promise<ModelInfo[]> {
      return Promise.resolve([]);
    },
    stream(request: ProviderRequest, signal?: AbortSignal): AsyncIterable<StreamEvent> {
      const job = jobOf(request.system);
      const turn = (script[job] ?? [])[next[job]];
      if (turn === undefined) {
        throw new Error(`script exhausted for ${job}`);
      }
      next[job] += 1;
      requests.push({
        job,
        messages: structuredClone(request.messages),
        tools: structuredClone(request.tools),
      });
      return eventsOf(turn, signal);
    },
  };
}
