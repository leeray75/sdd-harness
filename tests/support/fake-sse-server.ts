// A local fake of an OpenAI-format model server for the planner chat e2e (p5-planner-chat, D52). It listens on
// 127.0.0.1 only and answers POST /v1/chat/completions from a queue of fixture files under tests/fixtures/chat/. The
// fallback answers until a queued answer is served; after that each request repeats the last answer. A reply can wait
// between chunks or answer with a status code. It never reaches the network, and it never echoes a request's headers or
// key into its replies. A test-only helper: not in the app build.

import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

// The e2e suite loads this file as CommonJS (Playwright), so the folder comes from __dirname.
const FIXTURES = join(__dirname, '..', 'fixtures', 'chat');

/** One answer: a fixture file (openai SSE), an optional wait between its events, or a status code with no stream. */
export interface FakeReply {
  /** A file name under tests/fixtures/chat/. */
  file?: string;
  /** Milliseconds to wait before each event. Default 0. */
  chunkDelayMs?: number;
  /** When set, the answer is this HTTP status with a small JSON error body, and no stream. */
  status?: number;
  /**
   * When set, the answer breaks off: after this many events it waits `breakDelayMs` and then destroys the connection, so
   * the reply stops half way (p8-backup-switch-over, AC8).
   */
  breakAfterEvents?: number;
  /** Milliseconds to wait before a break. Default 0. */
  breakDelayMs?: number;
}

/** One request the server received: its path and its parsed JSON body (null when it is not JSON). */
export interface FakeRequest {
  method: string;
  path: string;
  body: unknown;
}

export interface FakeSseServer {
  /** The base address, for example http://127.0.0.1:49152. */
  readonly url: string;
  /** Every request in order. */
  readonly requests: FakeRequest[];
  /** Adds answers to the queue, served in order. */
  enqueue(...replies: FakeReply[]): void;
  /** Stops the server and closes its open connections. */
  close(): Promise<void>;
}

/** Splits a fixture into its events: each block of text between blank lines, with its newlines. */
function eventsOf(file: string): string[] {
  const text = readFileSync(join(FIXTURES, file), 'utf8');
  return text
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter((block) => block !== '')
    .map((block) => `${block}\n\n`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Parses a request body as JSON, or returns null. */
function parseBody(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** Reads the whole request body as text. */
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Starts the fake server on 127.0.0.1 with a free port. `fallback` answers once the queue is empty. */
export async function startFakeSseServer(fallback: FakeReply): Promise<FakeSseServer> {
  const queue: FakeReply[] = [];
  const requests: FakeRequest[] = [];
  const sockets = new Set<ServerResponse>();
  let last: FakeReply = fallback;

  async function answer(res: ServerResponse, reply: FakeReply): Promise<void> {
    if (reply.status !== undefined) {
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'the fake server answers with a status' } }));
      return;
    }
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    const delay = reply.chunkDelayMs ?? 0;
    let sent = 0;
    for (const event of eventsOf(reply.file ?? 'hello.sse')) {
      if (res.destroyed) return;
      if (reply.breakAfterEvents !== undefined && sent >= reply.breakAfterEvents) {
        await sleep(reply.breakDelayMs ?? 0);
        res.destroy();
        return;
      }
      if (delay > 0) await sleep(delay);
      if (res.destroyed) return;
      res.write(event);
      sent += 1;
    }
    res.end();
  }

  const server: Server = createServer((req, res) => {
    sockets.add(res);
    res.on('close', () => sockets.delete(res));
    void (async () => {
      const raw = await readBody(req);
      const path = req.url ?? '';
      requests.push({ method: req.method ?? '', path, body: parseBody(raw) });
      if (req.method !== 'POST' || path !== '/v1/chat/completions') {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
        return;
      }
      const next = queue.shift();
      const reply = next ?? last;
      if (next !== undefined) last = next;
      await answer(res, reply);
    })();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    enqueue(...replies: FakeReply[]) {
      queue.push(...replies);
    },
    close() {
      for (const res of sockets) res.destroy();
      return new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
