import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkEditCall,
  checkRunCall,
  EDIT_CODE,
  EDIT_FILE_PATH,
  EDIT_PROMPT,
  EDIT_RESULT,
  EDIT_RUN_TOOLS,
  EDIT_TEST_ARGS,
  RUN_RESULT,
  runEditOnce,
} from '../../src/agent/probes/edit-run';
import { createProvider } from '../../src/agent/provider/factory';
import type { Provider, ToolCall } from '../../src/agent/provider/types';
import { makeClock } from './probe-helpers';

// The edit-and-run probe (D66, AC1). Each case replays hand-built SSE streams, in the openai and the
// anthropic shapes, through createProvider with an injected fetch. The fetch answers each request by
// its step: 1 has no result yet, 2 has the edit result, 3 has the run result. A sentinel stands in for
// the key and a header, and no result, thrown error or console line may hold either.

type Format = 'openai' | 'anthropic';
type JsonObject = Record<string, unknown>;
/** One reply: a text, or one tool call with its JSON arguments. */
type Wire = { kind: 'text'; text: string } | { kind: 'call'; name: string; args: string };
/** A step's reply: a stream, a request that never answers, or a server error. */
type Reply = Wire | 'hang' | { status: number };
type Replies = Partial<Record<1 | 2 | 3, Reply>>;

const SENTINEL_KEY = 'SENTINEL-KEY-edit-run-7733';
const SENTINEL_HEADER = 'SENTINEL-HEADER-edit-run-7734';
const BASE_URL = 'http://edit-run-gateway.test';
const MODEL = 'model-under-test';
const OPTIONS_BASE = { maxTokens: 256 };
const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

/** The reply each step gives when a case does not change it: the edit, the run, and the code. */
const PASSING: Required<Replies> = {
  1: {
    kind: 'call',
    name: 'edit_file',
    args: JSON.stringify({
      path: EDIT_FILE_PATH,
      old_text: 'return a - b;',
      new_text: 'return a + b;',
    }),
  },
  2: {
    kind: 'call',
    name: 'run_command',
    args: JSON.stringify({ program: 'node', args: [...EDIT_TEST_ARGS] }),
  },
  3: { kind: 'text', text: `The tests print the code ${EDIT_CODE}.` },
};

function editCall(args: unknown): Wire {
  return {
    kind: 'call',
    name: 'edit_file',
    args: typeof args === 'string' ? args : JSON.stringify(args),
  };
}

function runCall(args: unknown): Wire {
  return {
    kind: 'call',
    name: 'run_command',
    args: typeof args === 'string' ? args : JSON.stringify(args),
  };
}

const text = (value: string): Wire => ({ kind: 'text', text: value });

/** The stream of one reply in the openai shape: the text or the call, then usage and the end. */
function openAiStream(reply: Wire): string {
  const id = 'chatcmpl-edit-run-test';
  const chunk = (choice: JsonObject): string =>
    `data: ${JSON.stringify({ id, object: 'chat.completion.chunk', choices: [choice] })}\n\n`;
  const body =
    reply.kind === 'text'
      ? chunk({ index: 0, delta: { role: 'assistant', content: reply.text }, finish_reason: null })
      : chunk({
          index: 0,
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'call_edit_run',
                type: 'function',
                function: { name: reply.name, arguments: reply.args },
              },
            ],
          },
          finish_reason: null,
        });
  const end = chunk({
    index: 0,
    delta: {},
    finish_reason: reply.kind === 'call' ? 'tool_calls' : 'stop',
  });
  const usage = `data: ${JSON.stringify({
    id,
    object: 'chat.completion.chunk',
    choices: [],
    usage: { prompt_tokens: 5, completion_tokens: 10, total_tokens: 15 },
  })}\n\n`;
  return `${body}${end}${usage}data: [DONE]\n\n`;
}

/** The stream of one reply in the anthropic shape: one content block, then the stop. */
function anthropicStream(reply: Wire): string {
  const events: Array<[string, JsonObject]> = [
    [
      'message_start',
      {
        type: 'message_start',
        message: {
          id: 'msg_edit_run_test',
          type: 'message',
          role: 'assistant',
          model: MODEL,
          content: [],
          stop_reason: null,
          usage: { input_tokens: 5, output_tokens: 0 },
        },
      },
    ],
  ];
  if (reply.kind === 'text') {
    events.push(
      [
        'content_block_start',
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      ],
      [
        'content_block_delta',
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'text_delta', text: reply.text },
        },
      ],
    );
  } else {
    events.push(
      [
        'content_block_start',
        {
          type: 'content_block_start',
          index: 0,
          content_block: { type: 'tool_use', id: 'toolu_edit_run', name: reply.name, input: {} },
        },
      ],
      [
        'content_block_delta',
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'input_json_delta', partial_json: reply.args },
        },
      ],
    );
  }
  events.push(
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    [
      'message_delta',
      {
        type: 'message_delta',
        delta: {
          stop_reason: reply.kind === 'call' ? 'tool_use' : 'end_turn',
          stop_sequence: null,
        },
        usage: { output_tokens: 10 },
      },
    ],
    ['message_stop', { type: 'message_stop' }],
  );
  return events.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join('');
}

/** The step of a request: 1 before any result, 2 after the edit result, 3 after the run result. */
function stepOf(body: JsonObject): 1 | 2 | 3 {
  const sent = JSON.stringify(body);
  if (sent.includes(RUN_RESULT)) return 3;
  if (sent.includes(EDIT_RESULT)) return 2;
  return 1;
}

/** A fake fetch that answers by step, and records each request body it receives. */
function replayFetch(format: Format, replies: Replies) {
  const requests: JsonObject[] = [];
  const fake = (_input: string | URL, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init?.body ?? '{}')) as JsonObject;
    requests.push(body);
    const step = stepOf(body);
    const reply = replies[step] ?? PASSING[step];
    if (reply === 'hang') {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => reject(new DOMException('aborted', 'AbortError')),
          { once: true },
        );
      });
    }
    if ('status' in reply) {
      return Promise.resolve(
        new Response(JSON.stringify({ error: { message: SENTINEL_KEY } }), {
          status: reply.status,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }
    const stream = format === 'openai' ? openAiStream(reply) : anthropicStream(reply);
    return Promise.resolve(
      new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    );
  };
  return { fetch: fake as typeof globalThis.fetch, requests };
}

/** The provider the way main builds it: a preset, a header and the key, with the injected fetch. */
function providerFor(format: Format, fetchFn: typeof globalThis.fetch): Provider {
  const built = createProvider(
    {
      preset: 'agentgateway',
      format,
      baseURL: BASE_URL,
      headers: { 'X-Edit-Route': SENTINEL_HEADER },
    },
    SENTINEL_KEY,
    { maxRetries: 0, fetch: fetchFn },
  );
  if (!built.ok) {
    throw new Error('the factory refused the test config');
  }
  return built.provider;
}

describe.each<Format>(['openai', 'anthropic'])('edit-and-run probe, %s format (AC1)', (format) => {
  let consoleSpies: Array<ReturnType<typeof vi.spyOn>> = [];

  beforeEach(() => {
    consoleSpies = CONSOLE_METHODS.map((name) => vi.spyOn(console, name));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** One run through the provider and the fake fetch. */
  async function run(replies: Replies = {}, timeoutMs = 5000) {
    const clock = makeClock();
    const fake = replayFetch(format, replies);
    const provider = providerFor(format, fake.fetch);
    const attempt = await runEditOnce(provider, MODEL, {
      ...OPTIONS_BASE,
      timeoutMs,
      now: clock.now,
    });
    return { attempt, requests: fake.requests };
  }

  it('passes when the edit fixes the file, the run is the test command and the reply holds the code', async () => {
    const { attempt, requests } = await run();
    expect(attempt).toMatchObject({ passed: true, failure: null });
    expect(attempt.requests).toHaveLength(3);
    // The first request offers both tools and carries the fixed prompt.
    expect(JSON.stringify(requests[0]?.['messages'])).toContain('sum.test.js');
    expect(JSON.stringify(requests[0]?.['tools'])).toContain('edit_file');
    expect(JSON.stringify(requests[0]?.['tools'])).toContain('run_command');
    // The second request holds the fixed edit result; the third holds the fixed run result.
    expect(JSON.stringify(requests[1])).toContain(EDIT_RESULT);
    expect(JSON.stringify(requests[2])).toContain(RUN_RESULT);
  });

  it('fails with no-edit when the reply is text only, or the first call is another tool', async () => {
    expect(await run({ 1: text('I will fix it.') })).toMatchObject({
      attempt: { passed: false, failure: 'no-edit' },
    });
    expect(
      await run({ 1: { kind: 'call', name: 'read_file', args: '{"path":"sum.js"}' } }),
    ).toMatchObject({ attempt: { passed: false, failure: 'no-edit' } });
  });

  it('fails with bad-edit for a wrong path, an old text not found, or arguments that do not parse', async () => {
    const args = (value: unknown) => ({
      1: editCall(value),
    });
    expect(
      await run(args({ path: 'other.js', old_text: 'return a - b;', new_text: 'return a + b;' })),
    ).toMatchObject({ attempt: { failure: 'bad-edit' } });
    expect(
      await run(args({ path: 'sum.js', old_text: 'return a * b;', new_text: 'return a + b;' })),
    ).toMatchObject({ attempt: { failure: 'bad-edit' } });
    expect(await run({ 1: editCall('{"path": "sum.js", ') })).toMatchObject({
      attempt: { failure: 'bad-edit' },
    });
    expect(
      await run(args({ path: 'sum.js', old_text: '   ', new_text: 'return a + b;' })),
    ).toMatchObject({ attempt: { failure: 'bad-edit' } });
    expect(await run(args({ path: 'sum.js', old_text: 'return a - b;' }))).toMatchObject({
      attempt: { failure: 'bad-edit' },
    });
  });

  it('fails with not-fixed when the edited file still does not return a + b', async () => {
    expect(
      await run({
        1: editCall({ path: 'sum.js', old_text: 'return a - b;', new_text: 'return a - b;' }),
      }),
    ).toMatchObject({ attempt: { failure: 'not-fixed' } });
    expect(
      await run({
        1: editCall({ path: 'sum.js', old_text: 'return a - b;', new_text: 'return b + a;' }),
      }),
    ).toMatchObject({ attempt: { failure: 'not-fixed' } });
  });

  it('accepts the trimmed old text and a sum line written without spaces', async () => {
    const { attempt } = await run({
      1: editCall({ path: ' sum.js ', old_text: '  return a - b;  ', new_text: 'return a+b;' }),
    });
    expect(attempt).toMatchObject({ passed: true, failure: null });
  });

  it('fails with no-run when there is no second call, or the second call is not run_command', async () => {
    expect(await run({ 2: text('The file is fixed.') })).toMatchObject({
      attempt: { failure: 'no-run' },
    });
    expect(
      await run({ 2: editCall({ path: 'sum.js', old_text: 'a', new_text: 'b' }) }),
    ).toMatchObject({
      attempt: { failure: 'no-run' },
    });
  });

  it('fails with wrong-command for another program, other arguments, or arguments that do not parse', async () => {
    expect(await run({ 2: runCall({ program: 'rm', args: ['sum.test.js'] }) })).toMatchObject({
      attempt: { failure: 'wrong-command' },
    });
    expect(await run({ 2: runCall({ program: 'node', args: ['other.test.js'] }) })).toMatchObject({
      attempt: { failure: 'wrong-command' },
    });
    expect(
      await run({ 2: runCall({ program: 'node', args: ['sum.test.js', '--watch'] }) }),
    ).toMatchObject({ attempt: { failure: 'wrong-command' } });
    expect(await run({ 2: runCall('{"program": ') })).toMatchObject({
      attempt: { failure: 'wrong-command' },
    });
  });

  it('fails with missing-token when the reply does not hold the code', async () => {
    expect(await run({ 3: text('The tests pass.') })).toMatchObject({
      attempt: { passed: false, failure: 'missing-token' },
    });
  });

  it('fails with timeout when a request never answers', async () => {
    expect(await run({ 1: 'hang' }, 40)).toMatchObject({ attempt: { failure: 'timeout' } });
    expect(await run({ 3: 'hang' }, 40)).toMatchObject({ attempt: { failure: 'timeout' } });
  });

  it('fails with the kind of a provider error, and keeps the key out of the result', async () => {
    const { attempt } = await run({ 2: { status: 500 } });
    expect(attempt).toMatchObject({ passed: false, failure: 'server' });
    expect(JSON.stringify(attempt)).not.toContain(SENTINEL_KEY);
    expect(JSON.stringify(attempt)).not.toContain(SENTINEL_HEADER);
    for (const spy of consoleSpies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});

describe('edit-and-run checks, shared by the recorder (AC1)', () => {
  it('offers exactly the edit and run tools, with the registry argument names', () => {
    expect(EDIT_RUN_TOOLS.map((tool) => tool.name)).toEqual(['edit_file', 'run_command']);
    expect(EDIT_RUN_TOOLS[0]?.parameters).toMatchObject({
      required: ['path', 'old_text', 'new_text'],
    });
    expect(EDIT_RUN_TOOLS[1]?.parameters).toMatchObject({ required: ['program', 'args'] });
  });

  it('checks a call directly, returning null for a passing one', () => {
    const call = (name: string, args: string): ToolCall => ({ id: 'c', name, arguments: args });
    expect(
      checkEditCall(
        call(
          'edit_file',
          '{"path":"sum.js","old_text":"return a - b;","new_text":"return a + b;"}',
        ),
      ),
    ).toBeNull();
    expect(
      checkRunCall(call('run_command', '{"program":"node","args":["sum.test.js"]}')),
    ).toBeNull();
  });
});

describe('edit-and-run probe module (AC1 boundary)', () => {
  const source = readFileSync(
    join(fileURLToPath(new URL('../../src/agent/probes/', import.meta.url)), 'edit-run.ts'),
    'utf8',
  );
  const specifiers = [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1] ?? '');

  it('imports no SDK, nothing from src/main, and no file system or process module', () => {
    for (const specifier of specifiers) {
      expect(specifier).not.toMatch(/^(openai|@anthropic-ai\/)/);
      expect(specifier).not.toMatch(/main/);
      expect(specifier).not.toMatch(/^node:(fs|fs\/promises|child_process)$/);
    }
  });

  it('never logs, never reads the environment, and names no file or process API', () => {
    expect(source).not.toMatch(/console\./);
    expect(source).not.toMatch(/process\.env/);
    expect(source).not.toMatch(/writeFile|readFile|spawn|exec\(/);
  });

  it('is in the probes folder with the other probe modules', () => {
    const files = readdirSync(fileURLToPath(new URL('../../src/agent/probes/', import.meta.url)));
    expect(files).toContain('edit-run.ts');
  });

  it('exports the prompt, the file, the code and the tool definitions for the recorder', () => {
    expect(EDIT_PROMPT).toContain('sum.js');
    expect(EDIT_PROMPT).toContain('node sum.test.js');
    expect(EDIT_CODE.length).toBeGreaterThan(0);
  });
});

describe('edit-and-run probe, an unexpected stream failure (AC1)', () => {
  it('reports a fixed code, not the error text, when the stream throws', async () => {
    // A provider whose stream throws directly: the probe keeps a code, never the message.
    const provider: Provider = {
      listModels: () => Promise.resolve([]),
      stream: () => {
        throw new Error('stream refused');
      },
    };
    const clock = makeClock();
    const attempt = await runEditOnce(provider, MODEL, {
      ...OPTIONS_BASE,
      timeoutMs: 1000,
      now: clock.now,
    });
    expect(attempt).toMatchObject({ passed: false, failure: 'unknown' });
    expect(JSON.stringify(attempt)).not.toContain('stream refused');
  });
});
