import { describe, expect, it, vi } from 'vitest';
import { ProviderError } from '../../src/agent/provider/types';
import type { Message, Provider, StreamEvent } from '../../src/agent/provider/types';
import { localEnvironment } from '../../src/main/env';
import { createInProcessJobRunner, type JobRunner } from '../../src/main/workflow/job-runner';
import { DEFAULT_POLICY_CONTEXT, type PolicyContext } from '../../src/main/policy/context';
import type { ToolRunner } from '../../src/main/agent/router';
import type { RuleEvent } from '../../src/main/policy/rule-event';
import { TURN_CAPS } from '../../src/shared/build-docs';
import { createScriptedProvider, type ScriptedTurn } from '../support/scripted-provider';

const ROOT = '/project-root';
const MODEL = 'test-model';

const approved: PolicyContext = { ...DEFAULT_POLICY_CONTEXT, feature: 'f', spec: 'approved' };
const beforeApproval: PolicyContext = { ...DEFAULT_POLICY_CONTEXT, feature: 'f', spec: 'none' };

const READ = (path: string): ScriptedTurn => ({
  toolCalls: [{ name: 'read_file', args: { path } }],
});

function runnerWith(
  provider: Provider,
  options: {
    contextNow?: () => PolicyContext;
    toolRunner?: ToolRunner;
    maxTurns?: number;
  } = {},
): JobRunner {
  return createInProcessJobRunner({
    env: localEnvironment(),
    root: ROOT,
    provider,
    model: MODEL,
    contextNow: options.contextNow ?? (() => approved),
    ...(options.toolRunner === undefined ? {} : { toolRunner: options.toolRunner }),
    ...(options.maxTurns === undefined ? {} : { maxTurns: options.maxTurns }),
  });
}

const okTool = (): ToolRunner =>
  vi.fn<ToolRunner>(async () => ({ ok: true as const, output: 'file text' }));

describe('createInProcessJobRunner: tool calls', () => {
  it('sends an allowed call to the tool runner and returns its output to the model', async () => {
    const provider = createScriptedProvider({
      writer: [READ('notes.txt'), { text: 'Done.' }],
      reviewer: [],
    });
    const toolRunner = okTool();
    const result = await runnerWith(provider, { toolRunner })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(toolRunner).toHaveBeenCalledTimes(1);
    expect(toolRunner).toHaveBeenCalledWith({
      job: 'writer',
      tool: 'read_file',
      args: { path: 'notes.txt' },
    });
    expect(provider.requests[1]?.messages.at(-1)).toEqual({
      role: 'tool',
      toolCallId: 'call_1',
      content: 'file text',
    });
    expect(result).toMatchObject({ ok: true, text: 'Done.', stopped: 'answered' });
  });

  it('denies a gated call before the tool runner, and returns the gate reason to the model', async () => {
    const provider = createScriptedProvider({
      writer: [
        { toolCalls: [{ name: 'write_file', args: { path: 'src/a.ts', content: 'x' } }] },
        { text: 'Stopped.' },
      ],
      reviewer: [],
    });
    const toolRunner = okTool();
    await runnerWith(provider, { toolRunner, contextNow: () => beforeApproval })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(toolRunner).not.toHaveBeenCalled();
    expect(provider.requests[1]?.messages.at(-1)).toEqual({
      role: 'tool',
      toolCallId: 'call_1',
      content:
        'tool error: not allowed: source files can be edited only after the spec is approved',
    });
  });

  it('denies a run_command of git commit, and nothing runs', async () => {
    const provider = createScriptedProvider({
      writer: [
        {
          toolCalls: [
            { name: 'run_command', args: { program: 'git', args: ['commit', '-m', 'x'] } },
          ],
        },
        { text: 'Stopped.' },
      ],
      reviewer: [],
    });
    const toolRunner = okTool();
    await runnerWith(provider, { toolRunner })({ job: 'writer', task: 'Implement.', history: [] });
    expect(toolRunner).not.toHaveBeenCalled();
    const tool = provider.requests[1]?.messages.at(-1);
    expect(tool).toMatchObject({ role: 'tool', toolCallId: 'call_1' });
    expect(tool && 'content' in tool ? tool.content : '').toMatch(/^tool error: /);
  });

  it('does not run the tool when the call is denied by the default command check', async () => {
    const provider = createScriptedProvider({
      writer: [
        { toolCalls: [{ name: 'run_command', args: { program: 'git', args: ['push'] } }] },
        { text: 'Stopped.' },
      ],
      reviewer: [],
    });
    const runCommand = vi.fn<ToolRunner>(async () => ({ ok: true as const, output: '' }));
    await runnerWith(provider, { toolRunner: runCommand })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(runCommand).not.toHaveBeenCalled();
  });

  it('gives the reviewer no write tools', async () => {
    const provider = createScriptedProvider({
      writer: [],
      reviewer: [
        { toolCalls: [{ name: 'write_file', args: { path: 'src/a.ts', content: 'x' } }] },
        { text: 'Reviewed.' },
      ],
    });
    const toolRunner = okTool();
    await runnerWith(provider, { toolRunner })({
      job: 'reviewer',
      task: 'Review.',
      history: [],
    });
    expect(toolRunner).not.toHaveBeenCalled();
  });
});

describe('createInProcessJobRunner: history and results', () => {
  it('sends the history before the task and returns the messages for the next round', async () => {
    const history: Message[] = [
      { role: 'user', text: 'Round one.' },
      { role: 'assistant', text: 'Reply one.', toolCalls: [] },
    ];
    const provider = createScriptedProvider({ writer: [{ text: 'Reply two.' }], reviewer: [] });
    const result = await runnerWith(provider)({ job: 'writer', task: 'Round two.', history });
    expect(provider.requests[0]?.messages).toEqual([
      ...history,
      { role: 'user', text: 'Round two.' },
    ]);
    expect(result).toMatchObject({
      ok: true,
      messages: [
        ...history,
        { role: 'user', text: 'Round two.' },
        { role: 'assistant', text: 'Reply two.', toolCalls: [] },
      ],
    });
  });

  it('uses the writer and reviewer turn caps by default (40 and 20)', async () => {
    expect(TURN_CAPS).toEqual({ writer: 40, reviewer: 20, planner: 16 });
    const toolRunner = okTool();
    const writerTurns = Array.from({ length: 40 }, () => READ('a.txt'));
    const writerProvider = createScriptedProvider({ writer: writerTurns, reviewer: [] });
    const writer = await runnerWith(writerProvider, { toolRunner })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(writerProvider.requests).toHaveLength(40);
    expect(writer).toMatchObject({
      ok: false,
      reason: 'the writer did not finish within its turn limit',
    });

    const reviewerTurns = Array.from({ length: 20 }, () => READ('a.txt'));
    const reviewerProvider = createScriptedProvider({ writer: [], reviewer: reviewerTurns });
    const reviewer = await runnerWith(reviewerProvider, { toolRunner })({
      job: 'reviewer',
      task: 'Review.',
      history: [],
    });
    expect(reviewerProvider.requests).toHaveLength(20);
    expect(reviewer).toMatchObject({
      ok: false,
      reason: 'the reviewer did not finish within its turn limit',
    });
  });
});

describe('createInProcessJobRunner: failures', () => {
  it('returns a turn-limit failure when the reply at the cap still asks for a tool', async () => {
    const provider = createScriptedProvider({
      writer: [READ('a.txt'), READ('a.txt'), READ('a.txt')],
      reviewer: [],
    });
    const toolRunner = okTool();
    const result = await runnerWith(provider, { toolRunner, maxTurns: 2 })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'the writer did not finish within its turn limit',
      kind: 'turn-limit',
      streamed: '',
    });
    expect(provider.requests).toHaveLength(2);
  });

  it('returns the provider error message, and the message holds no key', async () => {
    const error = new ProviderError('server', 500);
    const failing: Provider = {
      listModels: () => Promise.resolve([]),
      stream(): AsyncIterable<StreamEvent> {
        throw error;
      },
    };
    const result = await runnerWith(failing)({ job: 'writer', task: 'Implement.', history: [] });
    expect(result).toEqual({
      ok: false,
      reason: error.message,
      kind: 'server',
      streamed: '',
      usage: null,
    });
    expect(JSON.stringify(result)).not.toMatch(/sk-|key|authorization/i);
  });

  it('returns a failure, not a throw, when the script is exhausted', async () => {
    const provider = createScriptedProvider({ writer: [], reviewer: [] });
    const result = await runnerWith(provider)({ job: 'writer', task: 'Implement.', history: [] });
    expect(result.ok).toBe(false);
    expect(provider.requests).toHaveLength(0);
  });
});

describe('createInProcessJobRunner: rule events (AC6)', () => {
  /** A runner with an onRuleEvent sink, and the events it received. */
  function runnerWithSink(
    provider: Provider,
    contextNow: () => PolicyContext,
    onRuleEvent?: (e: RuleEvent) => void,
  ) {
    return createInProcessJobRunner({
      env: localEnvironment(),
      root: ROOT,
      provider,
      model: MODEL,
      contextNow,
      toolRunner: okTool(),
      ...(onRuleEvent === undefined ? {} : { onRuleEvent }),
    });
  }

  it('sends one allow event per allowed call, with the target', async () => {
    const provider = createScriptedProvider({
      writer: [READ('notes.txt'), READ('other.txt'), { text: 'Done.' }],
      reviewer: [],
    });
    const events: RuleEvent[] = [];
    const result = await runnerWithSink(
      provider,
      () => approved,
      (e) => events.push(e),
    )({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(result).toMatchObject({ ok: true, stopped: 'answered' });
    expect(events).toEqual([
      {
        kind: 'rule',
        decision: 'allow',
        job: 'writer',
        tool: 'read_file',
        target: 'notes.txt',
        reason: 'allowed',
      },
      {
        kind: 'rule',
        decision: 'allow',
        job: 'writer',
        tool: 'read_file',
        target: 'other.txt',
        reason: 'allowed',
      },
    ]);
  });

  it('sends a deny event for a denied call, and the tool runner is not called', async () => {
    const provider = createScriptedProvider({
      writer: [
        { toolCalls: [{ name: 'write_file', args: { path: 'src/a.ts', content: 'x' } }] },
        { text: 'Stopped.' },
      ],
      reviewer: [],
    });
    const events: RuleEvent[] = [];
    const toolRunner = okTool();
    const runner = createInProcessJobRunner({
      env: localEnvironment(),
      root: ROOT,
      provider,
      model: MODEL,
      contextNow: () => beforeApproval,
      toolRunner,
      onRuleEvent: (e) => events.push(e),
    });
    await runner({ job: 'writer', task: 'Implement.', history: [] });
    expect(toolRunner).not.toHaveBeenCalled();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'rule',
      decision: 'deny',
      job: 'writer',
      tool: 'write_file',
      target: 'src/a.ts',
    });
  });

  it('a throwing callback does not fail the run, and the calls still run', async () => {
    const provider = createScriptedProvider({
      writer: [READ('notes.txt'), { text: 'Done.' }],
      reviewer: [],
    });
    const toolRunner = okTool();
    const runner = createInProcessJobRunner({
      env: localEnvironment(),
      root: ROOT,
      provider,
      model: MODEL,
      contextNow: () => approved,
      toolRunner,
      onRuleEvent: () => {
        throw new Error('sink failed');
      },
    });
    const result = await runner({ job: 'writer', task: 'Implement.', history: [] });
    expect(result).toMatchObject({ ok: true, text: 'Done.', stopped: 'answered' });
    expect(toolRunner).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when no callback is given', async () => {
    const provider = createScriptedProvider({
      writer: [READ('notes.txt'), { text: 'Done.' }],
      reviewer: [],
    });
    const result = await runnerWithSink(
      provider,
      () => approved,
    )({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(result).toMatchObject({ ok: true, stopped: 'answered' });
  });
});

describe('createInProcessJobRunner: planner, streaming, stop and the claim hook (D52)', () => {
  const CLAIM =
    'not allowed: this chat can start only a new feature folder that no other chat uses';

  it('runs the planner job with its own prompt, and returns the streamed text', async () => {
    const provider = createScriptedProvider({ planner: [{ text: 'Planning.' }] });
    const chunks: string[] = [];
    const result = await runnerWith(provider)({
      job: 'planner',
      task: 'Plan a login page.',
      history: [],
      onText: (text) => chunks.push(text),
    });
    expect(provider.requests[0]?.job).toBe('planner');
    expect(chunks).toEqual(['Planning.']);
    expect(result).toMatchObject({
      ok: true,
      text: 'Planning.',
      streamed: 'Planning.',
      stopped: 'answered',
    });
    expect(result.ok && result.usage).toEqual({ perTurn: [null], total: null });
  });

  it('keeps the planner turn cap at TURN_CAPS.planner (16)', () => {
    expect(TURN_CAPS.planner).toBe(16);
  });

  it('stops within the run when the signal is set, returning kind aborted and the partial text', async () => {
    const provider = createScriptedProvider({ planner: [{ text: 'partial ', hold: true }] });
    const controller = new AbortController();
    const chunks: string[] = [];
    const pending = runnerWith(provider)({
      job: 'planner',
      task: 'Plan.',
      history: [],
      onText: (text) => chunks.push(text),
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 10);
    const result = await pending;
    expect(result).toMatchObject({ ok: false, kind: 'aborted', streamed: 'partial ', usage: null });
    expect(chunks.join('')).toBe('partial ');
  });

  it('returns the provider error kind, with the text that arrived before it', async () => {
    const provider = createScriptedProvider({
      planner: [{ text: 'some ', error: 'rate-limit', status: 429 }],
    });
    const result = await runnerWith(provider)({ job: 'planner', task: 'Plan.', history: [] });
    expect(result).toMatchObject({ ok: false, kind: 'rate-limit', streamed: 'some ', usage: null });
  });

  it('returns kind unknown for a failure that is not a provider error', async () => {
    const provider = createScriptedProvider({ planner: [] });
    const result = await runnerWith(provider)({ job: 'planner', task: 'Plan.', history: [] });
    expect(result).toMatchObject({ ok: false, kind: 'unknown', streamed: '' });
  });

  it('returns kind turn-limit with the usage of the run when the last reply still asks for a tool', async () => {
    const provider = createScriptedProvider({
      writer: [{ ...READ('a.txt'), usage: { inputTokens: 3, outputTokens: 2 } }],
    });
    const result = await runnerWith(provider, { maxTurns: 1, toolRunner: okTool() })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(result).toMatchObject({ ok: false, kind: 'turn-limit', streamed: '' });
    expect(result.ok === false && result.usage?.total).toEqual({ inputTokens: 3, outputTokens: 2 });
  });

  it('a beforeGate refusal goes back to the model, is logged, and the gate is not checked', async () => {
    const provider = createScriptedProvider({
      planner: [READ('notes.txt'), { text: 'Noted.' }],
    });
    const toolRunner = okTool();
    const contextNow = vi.fn(() => approved);
    const events: RuleEvent[] = [];
    const beforeGate = vi.fn(async () => ({ ok: false as const, reason: CLAIM }));
    const runner = createInProcessJobRunner({
      env: localEnvironment(),
      root: ROOT,
      provider,
      model: MODEL,
      contextNow,
      toolRunner,
      onRuleEvent: (e) => events.push(e),
      beforeGate,
    });
    const result = await runner({ job: 'planner', task: 'Plan.', history: [] });
    expect(beforeGate).toHaveBeenCalledWith({
      job: 'planner',
      tool: 'read_file',
      args: { path: 'notes.txt' },
    });
    expect(toolRunner).not.toHaveBeenCalled();
    expect(contextNow).not.toHaveBeenCalled();
    expect(provider.requests[1]?.messages.at(-1)).toEqual({
      role: 'tool',
      toolCallId: 'call_1',
      content: `tool error: ${CLAIM}`,
    });
    expect(events).toEqual([
      expect.objectContaining({
        kind: 'rule',
        decision: 'deny',
        job: 'planner',
        tool: 'read_file',
        reason: CLAIM,
      }),
    ]);
    expect(result).toMatchObject({ ok: true, stopped: 'answered' });
  });

  it('a beforeGate pass lets the gate decide, and the call runs when the gate allows it', async () => {
    const provider = createScriptedProvider({ planner: [READ('notes.txt'), { text: 'Done.' }] });
    const toolRunner = okTool();
    const runner = createInProcessJobRunner({
      env: localEnvironment(),
      root: ROOT,
      provider,
      model: MODEL,
      contextNow: () => approved,
      toolRunner,
      beforeGate: async () => ({ ok: true }),
    });
    await runner({ job: 'planner', task: 'Plan.', history: [] });
    expect(toolRunner).toHaveBeenCalledTimes(1);
  });
});
