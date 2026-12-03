import { describe, expect, it, vi } from 'vitest';
import { runAgentLoop, type CallTool } from '../../src/agent/loop';
import type { Provider, ProviderRequest, StreamEvent } from '../../src/agent/provider/types';

// The ask_user stop of the agent loop (p5-chat-blocks, D53): a valid ask_user that runs ok ends the run after the
// reply's calls, a second one in the same reply is refused, and an ask_user in the last allowed reply is not run.

const PROMPT = 'Plan the feature.';
const ASK = { kind: 'choice', question: 'Which path?', options: ['Plain', 'Detailed'] };

/** A provider that replays scripted replies, one per request, and records each request. */
function replaying(replies: StreamEvent[][]): { provider: Provider; requests: ProviderRequest[] } {
  const requests: ProviderRequest[] = [];
  const provider: Provider = {
    listModels() {
      return Promise.resolve([]);
    },
    stream(request) {
      requests.push(structuredClone(request));
      const events = replies[Math.min(requests.length - 1, replies.length - 1)] ?? [];
      return (async function* () {
        for (const event of events) yield event;
      })();
    },
  };
  return { provider, requests };
}

function calls(...list: Array<{ name: string; args: unknown; id?: string }>): StreamEvent[] {
  return [
    ...list.map((call, at): StreamEvent => ({
      type: 'tool-call',
      id: call.id ?? `call_${at}`,
      name: call.name,
      arguments: JSON.stringify(call.args),
    })),
    { type: 'done', stopReason: 'tool-use' },
  ];
}

const ANSWERED: StreamEvent[] = [
  { type: 'text', text: 'Thanks.' },
  { type: 'done', stopReason: 'end' },
];

function run(
  provider: Provider,
  callTool: CallTool,
  maxTurns?: number,
): ReturnType<typeof runAgentLoop> {
  return runAgentLoop({
    provider,
    model: 'test-model',
    job: 'planner',
    prompt: PROMPT,
    callTool,
    onText: () => undefined,
    ...(maxTurns === undefined ? {} : { maxTurns }),
  });
}

describe('runAgentLoop: the ask_user stop (D53)', () => {
  it('ends the run as asked after a valid ask_user that ran ok, with its parsed arguments', async () => {
    const { provider, requests } = replaying([calls({ name: 'ask_user', args: ASK })]);
    const callTool = vi.fn<CallTool>(() => Promise.resolve({ ok: true, output: 'asked' }));
    const result = await run(provider, callTool);
    expect(result.stopped).toBe('asked');
    expect(result.asked).toEqual(ASK);
    expect(result.turns).toBe(1);
    expect(requests).toHaveLength(1);
    expect(callTool).toHaveBeenCalledWith('ask_user', ASK);
  });

  it('makes no further request after the asking reply, even with text after the call', async () => {
    const { provider, requests } = replaying([
      calls({ name: 'read_file', args: { path: 'a.md' } }, { name: 'ask_user', args: ASK }),
      ANSWERED,
    ]);
    const callTool: CallTool = vi.fn(() => Promise.resolve({ ok: true as const, output: 'x' }));
    const result = await run(provider, callTool);
    expect(result.stopped).toBe('asked');
    expect(requests).toHaveLength(1);
  });

  it('runs the other calls of the asking reply, in order, before it stops', async () => {
    const { provider } = replaying([
      calls(
        { name: 'list_files', args: {} },
        { name: 'ask_user', args: ASK },
        { name: 'read_file', args: { path: 'b.md' } },
      ),
    ]);
    const names: string[] = [];
    const callTool: CallTool = (name) => {
      names.push(name);
      return Promise.resolve({ ok: true, output: 'ok' });
    };
    const result = await run(provider, callTool);
    expect(names).toEqual(['list_files', 'ask_user', 'read_file']);
    expect(result.stopped).toBe('asked');
  });

  it('refuses a second ask_user in the same reply with the fixed tool error, and does not run it', async () => {
    const other = { kind: 'pick', question: 'Second?', options: ['x'] };
    const { provider } = replaying([
      calls({ name: 'ask_user', args: ASK, id: 'a' }, { name: 'ask_user', args: other, id: 'b' }),
    ]);
    const callTool = vi.fn<CallTool>(() => Promise.resolve({ ok: true, output: 'asked' }));
    const result = await run(provider, callTool);
    expect(callTool).toHaveBeenCalledTimes(1);
    expect(callTool).toHaveBeenCalledWith('ask_user', ASK);
    expect(result.asked).toEqual(ASK);
    const second = result.messages.find((m) => m.role === 'tool' && m.toolCallId === 'b');
    expect(second).toEqual({
      role: 'tool',
      toolCallId: 'b',
      content: 'tool error: only one question per reply',
    });
  });

  it('keeps going when the ask_user call did not run ok', async () => {
    const { provider, requests } = replaying([calls({ name: 'ask_user', args: ASK }), ANSWERED]);
    const callTool = vi.fn<CallTool>(() =>
      Promise.resolve({ ok: false as const, reason: 'denied' }),
    );
    const result = await run(provider, callTool);
    expect(result.stopped).toBe('answered');
    expect(requests).toHaveLength(2);
  });

  it('asks on a later reply after an earlier tool call, counted in turns', async () => {
    const { provider } = replaying([
      calls({ name: 'read_file', args: { path: 'a.md' } }),
      calls({ name: 'ask_user', args: ASK }),
    ]);
    const callTool: CallTool = () => Promise.resolve({ ok: true, output: 'x' });
    const result = await run(provider, callTool);
    expect(result.stopped).toBe('asked');
    expect(result.turns).toBe(2);
  });

  it('does not run an ask_user call in the last allowed reply, as with any call', async () => {
    const { provider } = replaying([calls({ name: 'ask_user', args: ASK })]);
    const callTool = vi.fn<CallTool>(() => Promise.resolve({ ok: true, output: 'asked' }));
    const result = await run(provider, callTool, 1);
    expect(result.stopped).toBe('turn-limit');
    expect(callTool).not.toHaveBeenCalled();
  });

  it('leaves the answered and turn-limit results as they were', async () => {
    const { provider } = replaying([ANSWERED]);
    const result = await run(provider, () => Promise.resolve({ ok: true, output: '' }));
    expect(result.stopped).toBe('answered');
    expect(result.asked).toBeUndefined();
  });
});
