// Agent loop (D23, D32). Asks a Provider for one model reply per turn. Each request carries the
// run's job: its system prompt and the tools that job advertises. Tool calls run through an
// injected callTool, and each result goes back to the model. It imports no SDK: the provider
// adapters own the wire formats. It never reads the environment, never logs, and never sees the
// key. The caller's job decides what the model may ask for; main's gate decides what runs.
//
// Unparseable arguments, non-object arguments and a throwing callTool go back to the model as
// tool error text, never thrown.

import type { JobId } from '../shared/agent-protocol';
import { JOB_PROMPTS, jobToolDefinitions } from './jobs';
import {
  ProviderError,
  type Message,
  type Provider,
  type StreamEvent,
  type ToolCall,
  type Usage,
} from './provider/types';

/** Most model requests one run makes. Tool calls in the last allowed reply are not run. */
export const MAX_TURNS = 4;

/** What the tool runner reports back: the output, or why the call did not complete. */
export type ToolCallOutcome = { ok: true; output: string } | { ok: false; reason: string };

/** Runs one tool call. The caller decides whether it is allowed (main checks it). */
export type CallTool = (name: string, args: Record<string, unknown>) => Promise<ToolCallOutcome>;

export interface LoopInput {
  provider: Provider;
  model: string;
  /** The job this run does. Its system prompt and advertised tools come from the job table. */
  job: JobId;
  prompt: string;
  callTool: CallTool;
  /** Receives each streamed text chunk, in order. */
  onText: (text: string) => void;
  /**
   * Called when a reply restarts (p8-backup-switch-over, G3). The argument is the text to keep: the text of the run's
   * earlier replies, with none of the dropped reply. A caller that shows the streamed text sets it to this value.
   */
  onRestart?: (kept: string) => void;
  /** Most model requests this run makes. A value below 1 or not an integer means MAX_TURNS. */
  maxTurns?: number;
  /** Earlier messages of the same job's conversation, sent before the prompt. Not changed. */
  history?: Message[];
  /**
   * Stops the run (D52). It is passed to provider.stream, and the loop checks it before each turn, after each
   * streamed reply and after each tool call. Once it is set the run throws ProviderError('aborted').
   */
  signal?: AbortSignal;
}

export interface LoopUsage {
  /** The usage of each model request, in order. null for a turn that sent no usage event. */
  perTurn: (Usage | null)[];
  /** The sum over the turns that sent usage, or null when no turn sent usage. */
  total: Usage | null;
}

/** The tool that asks the user a question and ends the reply (p5-chat-blocks, D53). */
const ASK_USER = 'ask_user';

/** The tool error of a second `ask_user` call in one reply. It is not run. */
const ONE_QUESTION = 'tool error: only one question per reply';

export interface LoopResult {
  /**
   * 'answered': a reply had no tool call. 'turn-limit': MAX_TURNS replies were used. 'asked': an `ask_user` call ran
   * with ok, so the run ends with no further request (D53).
   */
  stopped: 'answered' | 'turn-limit' | 'asked';
  /** The parsed arguments of the first `ask_user` call that ran ok. Set only when stopped is 'asked'. */
  asked?: Record<string, unknown>;
  /** Model requests made. */
  turns: number;
  /** Text of the last reply. */
  text: string;
  /** Every text chunk of the run, joined in order, across all turns (D52). */
  streamed: string;
  usage: LoopUsage;
  /**
   * The run's full message list: the history, the prompt, the assistant turns and the tool
   * results. Passed back as the next run's history to continue the conversation.
   */
  messages: Message[];
}

interface Reply {
  text: string;
  calls: ToolCall[];
  usage: Usage | null;
}

/**
 * Streams one reply. Text goes to onText as it arrives; tool calls and usage are collected. A `restart` event drops this
 * reply's text, tool calls and usage so far and calls `restarted`; the earlier replies are not touched.
 */
async function streamReply(
  input: LoopInput,
  messages: Message[],
  restarted: () => void,
): Promise<Reply> {
  const stream = input.provider.stream(
    {
      model: input.model,
      system: JOB_PROMPTS[input.job].system,
      messages: [...messages],
      tools: jobToolDefinitions(input.job),
    },
    input.signal,
  );
  let text = '';
  const calls: ToolCall[] = [];
  let usage: Usage | null = null;
  try {
    for await (const event of stream) {
      switch (event.type) {
        case 'text':
          if (event.text !== '') {
            text += event.text;
            input.onText(event.text);
          }
          break;
        case 'tool-call':
          calls.push({ id: event.id, name: event.name, arguments: event.arguments });
          break;
        case 'usage':
          usage = toUsage(event);
          break;
        case 'done':
          break;
        case 'restart':
          text = '';
          calls.length = 0;
          usage = null;
          restarted();
          break;
      }
    }
  } catch (error) {
    // A stream that fails after Stop is the stop, whatever the adapter threw (D52).
    if (input.signal?.aborted) {
      throw new ProviderError('aborted');
    }
    throw error;
  }
  return { text, calls, usage };
}

/** Throws ProviderError('aborted') once the run's signal is set (D52). */
function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new ProviderError('aborted');
  }
}

/** Copies the counts of a usage event, leaving out the event type and absent cache counts. */
function toUsage(event: Extract<StreamEvent, { type: 'usage' }>): Usage {
  const usage: Usage = { inputTokens: event.inputTokens, outputTokens: event.outputTokens };
  if (event.cacheReadTokens !== undefined) {
    usage.cacheReadTokens = event.cacheReadTokens;
  }
  if (event.cacheWriteTokens !== undefined) {
    usage.cacheWriteTokens = event.cacheWriteTokens;
  }
  return usage;
}

/** What one tool call came to: the text sent back, whether it ran ok, and its parsed arguments when they were an object. */
interface CallResult {
  content: string;
  ok: boolean;
  args: Record<string, unknown> | null;
}

/** Runs one tool call and returns the text to send back as the tool message, with its outcome. */
async function runCall(callTool: CallTool, call: ToolCall): Promise<CallResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(call.arguments);
  } catch {
    return { content: 'tool error: the arguments were not valid JSON', ok: false, args: null };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { content: 'tool error: the arguments must be a JSON object', ok: false, args: null };
  }
  const args = parsed as Record<string, unknown>;
  let outcome: ToolCallOutcome;
  try {
    outcome = await callTool(call.name, args);
  } catch {
    return { content: 'tool error: the tool could not run', ok: false, args };
  }
  if (outcome.ok) return { content: outcome.output, ok: true, args };
  return { content: `tool error: ${outcome.reason}`, ok: false, args };
}

/** Adds the counts of one turn to the running total. Cache counts appear once any turn sends them. */
export function addUsage(total: Usage | null, turn: Usage | null): Usage | null {
  if (turn === null) {
    return total;
  }
  if (total === null) {
    return { ...turn };
  }
  const sum: Usage = {
    inputTokens: total.inputTokens + turn.inputTokens,
    outputTokens: total.outputTokens + turn.outputTokens,
  };
  const cacheRead = (total.cacheReadTokens ?? 0) + (turn.cacheReadTokens ?? 0);
  if (total.cacheReadTokens !== undefined || turn.cacheReadTokens !== undefined) {
    sum.cacheReadTokens = cacheRead;
  }
  const cacheWrite = (total.cacheWriteTokens ?? 0) + (turn.cacheWriteTokens ?? 0);
  if (total.cacheWriteTokens !== undefined || turn.cacheWriteTokens !== undefined) {
    sum.cacheWriteTokens = cacheWrite;
  }
  return sum;
}

/** The turn cap of a run: a positive integer as given, otherwise MAX_TURNS. */
function turnCap(maxTurns: number | undefined): number {
  return maxTurns !== undefined && Number.isInteger(maxTurns) && maxTurns >= 1
    ? maxTurns
    : MAX_TURNS;
}

/**
 * Runs the loop: the history, then one user prompt, up to the turn cap of model requests, tool
 * calls run in between. With no history and no cap, the requests are the same as before.
 */
export async function runAgentLoop(input: LoopInput): Promise<LoopResult> {
  const cap = turnCap(input.maxTurns);
  const messages: Message[] = [...(input.history ?? []), { role: 'user', text: input.prompt }];
  const perTurn: (Usage | null)[] = [];
  let total: Usage | null = null;
  let text = '';
  let streamed = '';
  const usageOf = (): LoopUsage => ({ perTurn: [...perTurn], total });
  for (let turn = 1; turn <= cap; turn++) {
    throwIfAborted(input.signal);
    // `streamed` holds the earlier replies only until this one ends, so it is the text a restart keeps.
    const reply = await streamReply(input, messages, () => input.onRestart?.(streamed));
    throwIfAborted(input.signal);
    text = reply.text;
    streamed += reply.text;
    perTurn.push(reply.usage);
    total = addUsage(total, reply.usage);
    if (reply.calls.length === 0) {
      messages.push({ role: 'assistant', text: reply.text, toolCalls: [] });
      return { stopped: 'answered', turns: turn, text, streamed, usage: usageOf(), messages };
    }
    if (turn === cap) {
      break;
    }
    messages.push({ role: 'assistant', text: reply.text, toolCalls: reply.calls });
    // The first ask_user call that runs ok ends the run after this reply's calls (D53). A later ask_user call in the
    // same reply is refused with a tool error and not run.
    let asked: Record<string, unknown> | null = null;
    let askSeen = false;
    for (const call of reply.calls) {
      let result: CallResult;
      if (call.name === ASK_USER && askSeen) {
        result = { content: ONE_QUESTION, ok: false, args: null };
      } else {
        result = await runCall(input.callTool, call);
        if (call.name === ASK_USER) {
          askSeen = true;
          if (result.ok && asked === null) asked = result.args;
        }
      }
      messages.push({ role: 'tool', toolCallId: call.id, content: result.content });
      throwIfAborted(input.signal);
    }
    if (asked !== null) {
      return { stopped: 'asked', asked, turns: turn, text, streamed, usage: usageOf(), messages };
    }
  }
  return { stopped: 'turn-limit', turns: cap, text, streamed, usage: usageOf(), messages };
}
