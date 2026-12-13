import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createProvider } from '../../src/agent/provider/factory';
import { ProviderError, type StreamEvent } from '../../src/agent/provider/types';

// A connection that breaks off while a reply streams (p8-backup-switch-over, G2, G3): the adapters report it as a `network`
// failure, so the switch retries it and tells the loop to drop the part that arrived. The server is a local one on
// 127.0.0.1 that sends one event and then destroys the socket. No other host is reached.

let server: Server | null = null;

afterEach(async () => {
  if (server !== null) {
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    server = null;
  }
});

async function brokenServer(body: string): Promise<string> {
  server = createServer((req, res) => {
    req.resume();
    res.writeHead(200, { 'content-type': 'text/event-stream', connection: 'keep-alive' });
    res.write(body);
    setTimeout(() => res.destroy(), 50);
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', () => resolve()));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const OPENAI_FIRST =
  'data: {"id":"c","object":"chat.completion.chunk","created":1,"model":"m","choices":[{"index":0,"delta":{"role":"assistant","content":"Half "},"finish_reason":null}]}\n\n';
const ANTHROPIC_FIRST =
  'event: message_start\ndata: {"type":"message_start","message":{"id":"m","type":"message","role":"assistant","content":[],"model":"m","stop_reason":null,"usage":{"input_tokens":1,"output_tokens":1}}}\n\n' +
  'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n' +
  'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Half "}}\n\n';

describe('a stream that breaks off is a network failure', () => {
  for (const [format, first] of [
    ['openai', OPENAI_FIRST],
    ['anthropic', ANTHROPIC_FIRST],
  ] as const) {
    it(`${format}: the text that arrived is kept in the events, then the failure is network`, async () => {
      const base = await brokenServer(first);
      const built = createProvider(
        { preset: 'other', format, baseURL: format === 'openai' ? `${base}/v1` : base },
        'key',
        { maxRetries: 0 },
      );
      if (!built.ok) throw new Error('the factory refused the config');
      const events: StreamEvent[] = [];
      let failure: unknown = null;
      try {
        for await (const event of built.provider.stream({
          model: 'm',
          messages: [{ role: 'user', text: 'hi' }],
          tools: [],
        })) {
          events.push(event);
        }
      } catch (error) {
        failure = error;
      }
      expect(events.some((event) => event.type === 'text')).toBe(true);
      expect(failure).toBeInstanceOf(ProviderError);
      expect((failure as ProviderError).kind).toBe('network');
    });
  }
});
