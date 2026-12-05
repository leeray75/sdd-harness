// A local fake of the GitHub REST API for the tracker tests and e2e (p5-tracker-read, D54). It listens on
// 127.0.0.1 only and answers GET requests from scripted routes, matched by path. Each request is recorded with
// its method, path, query and whether an Authorization header was present, never its value. A route can answer
// any status, add headers, send a raw body (for example malformed JSON), or hang (so the client's timeout runs).
// It never reaches the network, and it never echoes a request header into a reply. A test-only helper: not in
// the app build.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';

/** One scripted answer. A route with no body sends an empty answer with the status. */
export interface FakeGithubReply {
  /** The HTTP status. Default 200. */
  status?: number;
  /** A JSON body, sent as JSON. */
  json?: unknown;
  /** A raw body, sent as it is (for malformed answers). Used instead of `json` when set. */
  raw?: string;
  /** Extra response headers, for example rate-limit headers. */
  headers?: Record<string, string>;
  /** Never answer, so the client's timeout runs. */
  hang?: boolean;
}

/** One request the server received. `hasAuthorization` says only whether the header was there. */
export interface FakeGithubRequest {
  method: string;
  path: string;
  query: string;
  hasAuthorization: boolean;
}

export interface FakeGithubServer {
  /** The base address, for example http://127.0.0.1:49152. */
  readonly url: string;
  /** Every request in order. */
  readonly requests: FakeGithubRequest[];
  /** Sets the answer for a path (no query). A path with no route answers 404. */
  route(path: string, reply: FakeGithubReply): void;
  /** Stops the server and closes its open connections. */
  close(): Promise<void>;
}

/** The fallback answer for a path with no route. */
const NOT_SCRIPTED: FakeGithubReply = { status: 404, json: { message: 'Not Found' } };

export async function startFakeGithubServer(): Promise<FakeGithubServer> {
  const routes = new Map<string, FakeGithubReply>();
  const requests: FakeGithubRequest[] = [];
  const sockets = new Set<Socket>();

  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    requests.push({
      method: req.method ?? '',
      path: url.pathname,
      query: url.search.replace(/^\?/, ''),
      hasAuthorization: typeof req.headers['authorization'] === 'string',
    });
    const reply = routes.get(url.pathname) ?? NOT_SCRIPTED;
    if (reply.hang === true) return;
    const headers: Record<string, string> = { ...(reply.headers ?? {}) };
    let body = '';
    if (reply.raw !== undefined) {
      body = reply.raw;
      headers['content-type'] = 'application/json; charset=utf-8';
    } else if (reply.json !== undefined) {
      body = JSON.stringify(reply.json);
      headers['content-type'] = 'application/json; charset=utf-8';
    }
    res.writeHead(reply.status ?? 200, headers);
    res.end(body);
  });
  server.on('connection', (socket: Socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    route(path: string, reply: FakeGithubReply): void {
      routes.set(path, reply);
    },
    close(): Promise<void> {
      for (const socket of sockets) socket.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
