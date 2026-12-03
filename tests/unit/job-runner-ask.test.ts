import { describe, expect, it, vi } from 'vitest';
import type { Provider, StreamEvent } from '../../src/agent/provider/types';
import { localEnvironment } from '../../src/main/env';
import type { ToolRunner } from '../../src/main/agent/router';
import { DEFAULT_POLICY_CONTEXT, type PolicyContext } from '../../src/main/policy/context';
import { createInProcessJobRunner, type ToolCallStep } from '../../src/main/workflow/job-runner';

// The planner's step report and the asked result of the job runner (p5-chat-blocks, D53).

const ROOT = '/project-root';
const ASK = { kind: 'choice', question: 'Which path?', options: ['Plain', 'Detailed'] };
const approved: PolicyContext = { ...DEFAULT_POLICY_CONTEXT, feature: 'f', spec: 'approved' };

/** A provider that replays scripted replies, one per request. */
function replaying(replies: StreamEvent[][]): Provider {
  let requests = 0;
  return {
    listModels() {
      return Promise.resolve([]);
    },
    stream(): AsyncIterable<StreamEvent> {
      const events = replies[Math.min(requests, replies.length - 1)] ?? [];
      requests++;
      return (async function* () {
        for (const event of events) yield event;
      })();
    },
  };
}

function calls(...list: Array<{ name: string; args: unknown }>): StreamEvent[] {
  return [
    ...list.map((call, at): StreamEvent => ({
      type: 'tool-call',
      id: `call_${at}`,
      name: call.name,
      arguments: JSON.stringify(call.args),
    })),
    { type: 'done', stopReason: 'tool-use' },
  ];
}

const ANSWERED: StreamEvent[] = [
  { type: 'text', text: 'Done.' },
  { type: 'done', stopReason: 'end' },
];

const okRunner: ToolRunner = () => Promise.resolve({ ok: true, output: 'ok' });

function runnerWith(
  provider: Provider,
  options: {
    toolRunner?: ToolRunner;
    beforeGate?: Parameters<typeof createInProcessJobRunner>[0]['beforeGate'];
  } = {},
) {
  return createInProcessJobRunner({
    env: localEnvironment(),
    root: ROOT,
    provider,
    model: 'test-model',
    contextNow: () => approved,
    toolRunner: options.toolRunner ?? okRunner,
    ...(options.beforeGate === undefined ? {} : { beforeGate: options.beforeGate }),
  });
}

describe('job runner: onToolCall for each gate decision (D53)', () => {
  it('reports an allowed call with its own path, after the gate lets it through', async () => {
    const steps: ToolCallStep[] = [];
    const run = runnerWith(
      replaying([calls({ name: 'read_file', args: { path: 'docs/a.md' } }), ANSWERED]),
    );
    const result = await run({
      job: 'planner',
      task: 'Read it.',
      history: [],
      onToolCall: (step) => steps.push(step),
    });
    expect(result.ok).toBe(true);
    expect(steps).toEqual([{ tool: 'read_file', path: 'docs/a.md', allowed: true }]);
  });

  it('reports a refused call with allowed false, and the tool does not run', async () => {
    const steps: ToolCallStep[] = [];
    const toolRunner = vi.fn<ToolRunner>(() => Promise.resolve({ ok: true, output: 'x' }));
    const run = runnerWith(
      replaying([
        calls({ name: 'write_file', args: { path: 'src/a.ts', content: 'x' } }),
        ANSWERED,
      ]),
      {
        toolRunner,
        beforeGate: () => Promise.resolve({ ok: false, reason: 'not allowed: test refusal' }),
      },
    );
    await run({ job: 'planner', task: 't', history: [], onToolCall: (s) => steps.push(s) });
    expect(steps).toEqual([{ tool: 'write_file', path: 'src/a.ts', allowed: false }]);
    expect(toolRunner).not.toHaveBeenCalled();
  });

  it('reports a call with no string path as path null', async () => {
    const steps: ToolCallStep[] = [];
    const run = runnerWith(replaying([calls({ name: 'list_files', args: {} }), ANSWERED]));
    await run({ job: 'planner', task: 't', history: [], onToolCall: (s) => steps.push(s) });
    expect(steps).toEqual([{ tool: 'list_files', path: null, allowed: true }]);
  });

  it('does not report ask_user, and a throwing report does not fail the run', async () => {
    const seen = vi.fn<(step: ToolCallStep) => void>();
    const run = runnerWith(replaying([calls({ name: 'ask_user', args: ASK })]));
    await run({ job: 'planner', task: 't', history: [], onToolCall: seen });
    expect(seen).not.toHaveBeenCalled();

    const throwing = runnerWith(
      replaying([calls({ name: 'read_file', args: { path: 'a' } }), ANSWERED]),
    );
    const result = await throwing({
      job: 'planner',
      task: 't',
      history: [],
      onToolCall: () => {
        throw new Error('report failed');
      },
    });
    expect(result.ok).toBe(true);
  });
});

describe('job runner: the asked result (D53)', () => {
  it('returns ok with stopped asked and the parsed arguments of the ask_user call', async () => {
    const run = runnerWith(replaying([calls({ name: 'ask_user', args: ASK })]));
    const result = await run({ job: 'planner', task: 't', history: [] });
    expect(result.ok).toBe(true);
    if (!result.ok || result.stopped !== 'asked') throw new Error('expected an asked result');
    expect(result.asked).toEqual(ASK);
  });

  it('keeps an answered run as answered', async () => {
    const run = runnerWith(replaying([ANSWERED]));
    const result = await run({ job: 'planner', task: 't', history: [] });
    expect(result.ok && result.stopped).toBe('answered');
  });
});
