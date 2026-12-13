import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runAgentLoop } from '../../src/agent/loop';
import type { Provider, ProviderRequest, StreamEvent, Usage } from '../../src/agent/provider/types';
import { createChatRuns } from '../../src/main/chat/runs';
import { localEnvironment } from '../../src/main/env';
import type { ToolRunner } from '../../src/main/agent/router';
import { DEFAULT_POLICY_CONTEXT } from '../../src/main/policy/context';
import { createSessionStore } from '../../src/main/sessions/store';
import { createInProcessJobRunner } from '../../src/main/workflow/job-runner';
import type { ChatRunEvent } from '../../src/shared/chat-run';

// The restart event (p8-backup-switch-over, G3, AC3): a reply that breaks off half way and starts again. The loop, the job
// runner and the chat run drop the text, the tool calls and the usage of the broken part, keep the earlier replies, and no
// tool call runs twice. The streams here are scripted by hand: the switch itself is tested in failover.test.ts.

const text = (value: string): StreamEvent => ({ type: 'text', text: value });
const call = (id: string, path: string): StreamEvent => ({
  type: 'tool-call',
  id,
  name: 'read_file',
  arguments: JSON.stringify({ path }),
});
const usage = (inputTokens: number, outputTokens: number): StreamEvent => ({
  type: 'usage',
  inputTokens,
  outputTokens,
});
const done: StreamEvent = { type: 'done', stopReason: 'end' };
const restart: StreamEvent = { type: 'restart' };

/** A provider that replays one list of events per request, and records each request. */
function replaying(replies: StreamEvent[][]): { provider: Provider; requests: ProviderRequest[] } {
  const requests: ProviderRequest[] = [];
  const provider: Provider = {
    listModels: () => Promise.resolve([]),
    stream(request) {
      requests.push(structuredClone(request));
      const events = replies[requests.length - 1] ?? [];
      return (async function* () {
        for (const event of events) yield event;
      })();
    },
  };
  return { provider, requests };
}

describe('the loop and a restart', () => {
  it('keeps only the new reply, and tells the caller the text to keep', async () => {
    const { provider } = replaying([[text('half a sen'), restart, text('A whole reply.'), done]]);
    const chunks: string[] = [];
    const kept: string[] = [];
    const result = await runAgentLoop({
      provider,
      model: 'm',
      job: 'planner',
      prompt: 'hi',
      callTool: async () => ({ ok: true, output: '' }),
      onText: (chunk) => chunks.push(chunk),
      onRestart: (text) => kept.push(text),
    });
    expect(result.text).toBe('A whole reply.');
    expect(result.streamed).toBe('A whole reply.');
    expect(kept).toEqual(['']);
    expect(chunks).toEqual(['half a sen', 'A whole reply.']);
    expect(result.messages.at(-1)).toEqual({
      role: 'assistant',
      text: 'A whole reply.',
      toolCalls: [],
    });
  });

  it('keeps the earlier replies of the run, and drops the tool calls and usage of the broken part', async () => {
    const callTool = vi.fn(async () => ({ ok: true as const, output: 'file text' }));
    const { provider } = replaying([
      // Turn 1 is a whole reply with one tool call.
      [text('Reading. '), call('c1', 'a.txt'), usage(10, 5), done],
      // Turn 2 breaks off after a tool call and a usage count, then starts again.
      [
        text('bro'),
        call('c2', 'dropped.txt'),
        usage(99, 99),
        restart,
        text('Done.'),
        usage(20, 6),
        done,
      ],
    ]);
    const kept: string[] = [];
    const result = await runAgentLoop({
      provider,
      model: 'm',
      job: 'planner',
      prompt: 'hi',
      callTool,
      onText: () => undefined,
      onRestart: (text) => kept.push(text),
    });
    expect(kept).toEqual(['Reading. ']);
    expect(result.streamed).toBe('Reading. Done.');
    expect(result.text).toBe('Done.');
    expect(result.turns).toBe(2);
    // The tool call of the broken part never ran, and the earlier one ran once.
    expect(callTool).toHaveBeenCalledTimes(1);
    expect(callTool).toHaveBeenCalledWith('read_file', { path: 'a.txt' });
    expect(result.usage.perTurn).toEqual([
      { inputTokens: 10, outputTokens: 5 },
      { inputTokens: 20, outputTokens: 6 },
    ]);
    expect(result.usage.total).toEqual({ inputTokens: 30, outputTokens: 11 } satisfies Usage);
  });

  it('a restart with no text drops the tool calls and keeps nothing of the part', async () => {
    const callTool = vi.fn(async () => ({ ok: true as const, output: 'x' }));
    const { provider } = replaying([[call('c1', 'dropped.txt'), restart, text('Fine.'), done]]);
    const result = await runAgentLoop({
      provider,
      model: 'm',
      job: 'planner',
      prompt: 'hi',
      callTool,
      onText: () => undefined,
    });
    expect(callTool).not.toHaveBeenCalled();
    expect(result).toMatchObject({ stopped: 'answered', text: 'Fine.', streamed: 'Fine.' });
  });
});

describe('the job runner and a restart', () => {
  it('sets its own streamed copy to the text to keep, and passes the restart on', async () => {
    const toolRunner = vi.fn<ToolRunner>(async () => ({ ok: true as const, output: 'file text' }));
    const { provider } = replaying([
      [text('One. '), call('c1', 'a.txt'), done],
      [text('half'), restart, text('Two.'), done],
    ]);
    const runner = createInProcessJobRunner({
      env: localEnvironment(),
      root: '/project-root',
      provider,
      model: 'm',
      contextNow: () => ({ ...DEFAULT_POLICY_CONTEXT, feature: 'f', spec: 'approved' }),
      toolRunner,
    });
    const chunks: string[] = [];
    const kept: string[] = [];
    const result = await runner({
      job: 'planner',
      task: 'Plan.',
      history: [],
      onText: (chunk) => chunks.push(chunk),
      onRestart: (text) => kept.push(text),
    });
    expect(kept).toEqual(['One. ']);
    expect(chunks.join('')).toBe('One. halfTwo.');
    expect(result).toMatchObject({ ok: true, streamed: 'One. Two.', text: 'Two.' });
    expect(toolRunner).toHaveBeenCalledTimes(1);
  });

  it('a failed run after a restart reports only the text that was kept and the new part', async () => {
    const failing: Provider = {
      listModels: () => Promise.resolve([]),
      stream: () =>
        (async function* () {
          yield text('broken');
          yield restart;
          yield text('again');
          throw new Error('stream failed');
        })(),
    };
    const runner = createInProcessJobRunner({
      env: localEnvironment(),
      root: '/project-root',
      provider: failing,
      model: 'm',
      contextNow: () => ({ ...DEFAULT_POLICY_CONTEXT, feature: 'f', spec: 'approved' }),
    });
    const result = await runner({ job: 'planner', task: 'Plan.', history: [] });
    expect(result).toMatchObject({ ok: false, streamed: 'again' });
  });
});

describe('the chat run and a restart', () => {
  const PROJECT = '11111111-2222-4333-8444-555555555555';
  let appData: string;
  let projectRoot: string;

  beforeEach(async () => {
    appData = await fs.mkdtemp(join(tmpdir(), 'sdd-restart-app-'));
    projectRoot = await fs.mkdtemp(join(tmpdir(), 'sdd-restart-project-'));
    await fs.mkdir(join(projectRoot, 'docs', 'specs'), { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(appData, { recursive: true, force: true });
    await fs.rm(projectRoot, { recursive: true, force: true });
  });

  it('pushes a restart with the text to keep, and saves a reply with none of the broken part', async () => {
    const { provider } = replaying([
      [text('The broken par'), restart, text('A whole reply.'), done],
    ]);
    const store = createSessionStore({
      rootDir: appData,
      newId: () => randomUUID(),
      now: () => Date.now(),
      logger: { info: () => undefined, error: () => undefined },
    });
    await store.load();
    const pushes: ChatRunEvent[] = [];
    const runs = createChatRuns({
      resolve: async () => ({ ok: true, provider, model: 'fake', providerId: null, source: 'dev' }),
      store,
      environmentOf: () => localEnvironment(),
      rootOf: () => projectRoot,
      logRule: { info: () => undefined, error: () => undefined, warn: () => undefined },
      push: (event) => pushes.push(event),
      ids: () => randomUUID(),
      now: () => Date.now(),
    });
    const sent = await store.send(
      { project: PROJECT, target: { kind: 'new' }, text: 'Plan a login page.' },
      true,
    );
    if (!sent.ok) throw new Error(sent.reason);
    const session = sent.session.id;
    expect(await runs.start(PROJECT, session)).toEqual({ ok: true });
    const end = Date.now() + 2000;
    while (runs.isRunning(PROJECT, session)) {
      if (Date.now() > end) throw new Error('timed out waiting');
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(pushes.map((event) => event.kind)).toEqual(['start', 'text', 'restart', 'text', 'end']);
    expect(pushes[2]).toMatchObject({ kind: 'restart', text: '', session });
    // The window rebuilds the live text from the pushes: the restart's text, then the new chunks.
    let live = '';
    for (const event of pushes) {
      if (event.kind === 'text') live += event.text;
      if (event.kind === 'restart') live = event.text;
    }
    expect(live).toBe('A whole reply.');
    const view = store.read(PROJECT, session);
    if (!('summary' in view)) throw new Error(view.reason);
    expect(view.messages[1]?.text).toBe('A whole reply.');
    expect(JSON.stringify(view.messages)).not.toContain('The broken par');
  });
});
