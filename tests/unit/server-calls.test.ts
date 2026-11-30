import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ConnectResult, SshTransport } from '../../src/main/env/ssh-transport';
import {
  createServerCalls,
  PROBE_EXPIRY_MS,
  type ServerCallsDeps,
} from '../../src/main/projects/server-calls';
import type { SshServer } from '../../src/main/projects/servers';

const TRUSTED = { senderId: 1, frameUrl: 'app://page' };
const OTHER = { senderId: 2, frameUrl: 'https://example.test/' };
const SERVER_ID = '6f1d2c3a-1111-4222-8333-944455556666';
const NEW_ID = '7a2e3d4b-2222-4333-8444-055566667777';
const NAME = 'Secret Build Box';
const HOST = 'build.internal.example';
const USER = 'deployer';
const KEY_PATH = '/home/deployer/.ssh/id_secret_key';
const SECRET = 'correct-horse-battery-staple';
const FP = `SHA256:${'A'.repeat(43)}`;
const FP2 = `SHA256:${'B'.repeat(43)}`;
const HOME = '/home/tester';
const NO_GESTURE = 'no user gesture in the app window just before the call';
const UNTRUSTED = 'the call did not come from the app window';
const CHECK_AGAIN = 'check the host key again before trusting it';
const UNREACHABLE = 'the server could not be reached; reconnect to try again';

/** A saved server, untrusted unless `hostKey` is given. */
function server(hostKey: string | null = null): SshServer {
  return {
    id: SERVER_ID,
    name: NAME,
    host: HOST,
    port: 22,
    user: USER,
    auth: { method: 'key', keyPath: KEY_PATH, hasPassphrase: true },
    hostKey,
  };
}

const ADD_BODY = {
  name: NAME,
  host: HOST,
  port: 22,
  user: USER,
  auth: { method: 'password' },
  secret: SECRET,
};

interface Harness {
  calls: ReturnType<typeof createServerCalls>;
  info: ReturnType<typeof vi.fn<(message: string) => void>>;
  error: ReturnType<typeof vi.fn<(message: string) => void>>;
  consume: ReturnType<typeof vi.fn<() => boolean>>;
  store: {
    add: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    trustHostKey: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };
  transports: Array<{ connects: number; closes: number }>;
  forgotten: string[];
  chooseKeyFile: ReturnType<typeof vi.fn<(path: string) => Promise<string | null>>>;
  clock: { t: number };
  lines: () => string[];
}

/**
 * Builds the calls over fakes. `script` holds one entry per connect, in order: a ConnectResult, or an Error the connect
 * throws. Each throwaway transport the calls make is recorded, so a test can see it was closed.
 */
function harness(
  options: {
    script?: Array<ConnectResult | Error>;
    saved?: SshServer | null;
    inUse?: boolean;
  } = {},
): Harness {
  const info = vi.fn<(message: string) => void>();
  const error = vi.fn<(message: string) => void>();
  const consume = vi.fn<() => boolean>(() => true);
  const script = [...(options.script ?? [])];
  const transports: Array<{ connects: number; closes: number }> = [];
  const forgotten: string[] = [];
  const clock = { t: 1_000_000 };
  let saved: SshServer | null = options.saved === undefined ? server() : options.saved;

  const store = {
    add: vi.fn(async (input: { name: string }, secret?: string) => {
      if (input.name === 'refuse me')
        return { ok: false, reason: 'the name must be refused by the store' };
      expect(secret).toBe(SECRET);
      return { ok: true, server: { ...server(), id: NEW_ID, name: input.name, hostKey: null } };
    }),
    get: vi.fn((id: string) => (saved !== null && id === saved.id ? { ...saved } : null)),
    trustHostKey: vi.fn(async (id: string, fingerprint: string) => {
      if (saved === null || id !== saved.id)
        return { ok: false, reason: 'no saved server with this id' };
      saved = { ...saved, hostKey: fingerprint };
      return { ok: true, server: { ...saved } };
    }),
    remove: vi.fn(async (id: string, inUse: (id: string) => boolean) => {
      if (saved === null || id !== saved.id)
        return { ok: false, reason: 'no saved server with this id' };
      if (inUse(id))
        return { ok: false, reason: 'a project uses this server, so it cannot be removed' };
      const removed = saved;
      saved = null;
      return { ok: true, server: removed };
    }),
  };

  const probeTransport = vi.fn((): SshTransport => {
    const record = { connects: 0, closes: 0 };
    transports.push(record);
    const transport = {
      connect: vi.fn(async (): Promise<ConnectResult> => {
        record.connects += 1;
        const next = script.shift();
        if (next === undefined) return { ok: false, code: 'unreachable' };
        if (next instanceof Error) throw next;
        return next;
      }),
      close: vi.fn(() => {
        record.closes += 1;
      }),
    };
    return transport as unknown as SshTransport;
  });

  const chooseKeyFile = vi.fn(async (): Promise<string | null> => KEY_PATH);

  const deps: ServerCallsDeps = {
    isTrustedSender: (sender) => sender.senderId === TRUSTED.senderId,
    tracker: { record: vi.fn(), consume },
    logger: { info, error },
    servers: store as unknown as ServerCallsDeps['servers'],
    probeTransport,
    projectsUsing: () => options.inUse === true,
    forgetTransport: (id) => {
      forgotten.push(id);
    },
    chooseKeyFile,
    homeDir: HOME,
    now: () => clock.t,
  };
  const calls = createServerCalls(deps);
  return {
    calls,
    info,
    error,
    consume,
    store,
    transports,
    forgotten,
    chooseKeyFile,
    clock,
    lines: () => [...info.mock.calls, ...error.mock.calls].map((call) => String(call[0])),
  };
}

describe('the order of the checks: sender, then guard, then gesture', () => {
  it('refuses an untrusted sender before the guard and the gesture', async () => {
    const h = harness();
    const result = await h.calls.add(OTHER, { name: '' });
    expect(result).toEqual({ ok: false, code: 'untrusted-sender', reason: UNTRUSTED });
    expect(h.consume).not.toHaveBeenCalled();
    expect(h.store.add).not.toHaveBeenCalled();
  });

  it('refuses a bad request before the gesture', async () => {
    const h = harness();
    const result = await h.calls.probe(TRUSTED, { server: 'nope' });
    expect(result).toMatchObject({ ok: false, code: 'invalid' });
    expect(h.consume).not.toHaveBeenCalled();
  });

  it('refuses a good request with no gesture, without acting', async () => {
    const h = harness();
    h.consume.mockReturnValue(false);
    expect(await h.calls.add(TRUSTED, ADD_BODY)).toEqual({
      ok: false,
      code: 'no-gesture',
      reason: NO_GESTURE,
    });
    expect(await h.calls.keyBrowse(TRUSTED, {})).toMatchObject({ code: 'no-gesture' });
    expect(h.store.add).not.toHaveBeenCalled();
    expect(h.chooseKeyFile).not.toHaveBeenCalled();
  });
});

describe('add', () => {
  it('saves an untrusted server and answers without the secret, host or user', async () => {
    const h = harness();
    const result = await h.calls.add(TRUSTED, ADD_BODY);
    expect(result).toEqual({ ok: true, server: { id: NEW_ID, name: NAME, trusted: false } });
    expect(JSON.stringify(result)).not.toContain(SECRET);
    expect(h.store.add).toHaveBeenCalledWith(
      { name: NAME, host: HOST, port: 22, user: USER, auth: { method: 'password' } },
      SECRET,
    );
    expect(h.lines()).toEqual(['ssh server add: accepted']);
  });

  it('answers the store refusal with its reason', async () => {
    const h = harness();
    const result = await h.calls.add(TRUSTED, { ...ADD_BODY, name: 'refuse me' });
    expect(result).toEqual({
      ok: false,
      code: 'refused',
      reason: 'the name must be refused by the store',
    });
    expect(h.error).toHaveBeenCalledWith('ssh server add: refused (refused)');
  });
});

describe('probe', () => {
  it('reports trusted for a connect that succeeds, and closes the transport', async () => {
    const h = harness({ saved: server(FP), script: [{ ok: true }] });
    expect(await h.calls.probe(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: true,
      outcome: { kind: 'trusted' },
    });
    expect(h.transports[0]).toEqual({ connects: 1, closes: 1 });
    expect(h.lines()).toEqual(['ssh server probe: accepted outcome=trusted']);
  });

  it('reports the offered fingerprint for an unknown host key', async () => {
    const h = harness({
      script: [{ ok: false, code: 'host-key-unknown', fingerprint: FP }],
    });
    expect(await h.calls.probe(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: true,
      outcome: { kind: 'fingerprint', fingerprint: FP },
    });
    expect(h.transports[0]?.closes).toBe(1);
  });

  it('reports changed for a changed host key', async () => {
    const h = harness({ script: [{ ok: false, code: 'host-key-changed', fingerprint: FP2 }] });
    expect(await h.calls.probe(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: true,
      outcome: { kind: 'changed' },
    });
  });

  it('maps each other failure to its reconnect reason', async () => {
    const h = harness({
      script: [
        { ok: false, code: 'auth-failed' },
        { ok: false, code: 'unsupported-system' },
      ],
    });
    expect(await h.calls.probe(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: true,
      outcome: { kind: 'failed', reason: 'the server refused the sign-in' },
    });
    expect(await h.calls.probe(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: true,
      outcome: { kind: 'failed', reason: 'the server is not a Linux or macOS system' },
    });
  });

  it('answers failed with the unreachable reason on a throw, and still closes', async () => {
    const h = harness({ script: [new TypeError('socket went away')] });
    expect(await h.calls.probe(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: true,
      outcome: { kind: 'failed', reason: UNREACHABLE },
    });
    expect(h.transports[0]?.closes).toBe(1);
    expect(h.lines()).toEqual(['ssh server probe: accepted outcome=failed error=TypeError']);
  });

  it('refuses a missing server', async () => {
    const h = harness({ saved: null });
    expect(await h.calls.probe(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: false,
      code: 'refused',
      reason: 'no saved server with this id',
    });
  });
});

describe('the probe map and trust', () => {
  it('trusts the fingerprint main just probed, then checks the sign-in', async () => {
    const h = harness({
      script: [{ ok: false, code: 'host-key-unknown', fingerprint: FP }, { ok: true }],
    });
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    const result = await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP });
    expect(result).toEqual({
      ok: true,
      server: { id: SERVER_ID, name: NAME, trusted: true },
      signIn: { ok: true },
    });
    expect(h.store.trustHostKey).toHaveBeenCalledWith(SERVER_ID, FP);
    expect(h.transports[1]).toEqual({ connects: 1, closes: 1 });
  });

  it('refuses a trust with no probe, a different fingerprint, or an expired probe', async () => {
    const h = harness({
      script: [{ ok: false, code: 'host-key-unknown', fingerprint: FP }],
    });
    const none = await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP });
    expect(none).toEqual({ ok: false, code: 'refused', reason: CHECK_AGAIN });

    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    const other = await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP2 });
    expect(other).toEqual({ ok: false, code: 'refused', reason: CHECK_AGAIN });

    h.clock.t += PROBE_EXPIRY_MS;
    const expired = await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP });
    expect(expired).toEqual({ ok: false, code: 'refused', reason: CHECK_AGAIN });
    expect(h.store.trustHostKey).not.toHaveBeenCalled();
  });

  it('keeps the probe fresh for just under five minutes', async () => {
    const h = harness({
      script: [{ ok: false, code: 'host-key-unknown', fingerprint: FP }, { ok: true }],
    });
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    h.clock.t += PROBE_EXPIRY_MS - 1;
    const result = await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP });
    expect(result).toMatchObject({ ok: true, signIn: { ok: true } });
  });

  it('a second probe replaces the first, so the first fingerprint no longer trusts', async () => {
    const h = harness({
      script: [
        { ok: false, code: 'host-key-unknown', fingerprint: FP },
        { ok: false, code: 'host-key-unknown', fingerprint: FP2 },
      ],
    });
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    expect(await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP })).toMatchObject({
      ok: false,
      reason: CHECK_AGAIN,
    });
    expect(await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP2 })).toMatchObject({
      ok: true,
    });
  });

  it('a changed result is never trusted, even with an earlier fingerprint', async () => {
    const h = harness({
      script: [
        { ok: false, code: 'host-key-unknown', fingerprint: FP },
        { ok: false, code: 'host-key-changed', fingerprint: FP },
      ],
    });
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    expect(await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP })).toMatchObject({
      ok: false,
      reason: CHECK_AGAIN,
    });
    expect(h.store.trustHostKey).not.toHaveBeenCalled();
  });

  it('keeps the pin when the sign-in check fails, with the reason', async () => {
    const h = harness({
      script: [
        { ok: false, code: 'host-key-unknown', fingerprint: FP },
        { ok: false, code: 'auth-failed' },
      ],
    });
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    const result = await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP });
    expect(result).toEqual({
      ok: true,
      server: { id: SERVER_ID, name: NAME, trusted: true },
      signIn: { ok: false, reason: 'the server refused the sign-in' },
    });
    expect(h.transports[1]?.closes).toBe(1);
    expect(h.lines()).toContain('ssh server trust: accepted signin=failed');
  });

  it('closes the sign-in transport after a throw and still reports the pin', async () => {
    const h = harness({
      script: [{ ok: false, code: 'host-key-unknown', fingerprint: FP }, new Error('no route')],
    });
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    const result = await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP });
    expect(result).toMatchObject({ ok: true, signIn: { ok: false, reason: UNREACHABLE } });
    expect(h.transports[1]?.closes).toBe(1);
    expect(h.lines()).toContain('ssh server trust: accepted signin=failed error=Error');
  });
});

describe('remove', () => {
  it('refuses a trusted server', async () => {
    const h = harness({ saved: server(FP) });
    expect(await h.calls.remove(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: false,
      code: 'refused',
      reason: 'a trusted server cannot be removed here',
    });
    expect(h.forgotten).toEqual([]);
  });

  it('refuses a server a project uses', async () => {
    const h = harness({ inUse: true });
    expect(await h.calls.remove(TRUSTED, { server: SERVER_ID })).toEqual({
      ok: false,
      code: 'refused',
      reason: 'a project uses this server, so it cannot be removed',
    });
    expect(h.forgotten).toEqual([]);
  });

  it('removes an untrusted, unused server and forgets its transport', async () => {
    const h = harness();
    expect(await h.calls.remove(TRUSTED, { server: SERVER_ID })).toEqual({ ok: true });
    expect(h.forgotten).toEqual([SERVER_ID]);
    expect(h.lines()).toEqual(['ssh server remove: accepted']);
  });
});

describe('keyBrowse', () => {
  it('opens the key dialog at the home folder .ssh, and answers the path', async () => {
    const h = harness();
    expect(await h.calls.keyBrowse(TRUSTED, {})).toEqual({ ok: true, path: KEY_PATH });
    expect(h.chooseKeyFile).toHaveBeenCalledWith(join(HOME, '.ssh'));
  });

  it('answers null when the dialog is cancelled', async () => {
    const h = harness();
    h.chooseKeyFile.mockResolvedValueOnce(null);
    expect(await h.calls.keyBrowse(TRUSTED, {})).toEqual({ ok: true, path: null });
  });
});

describe('one log line per call, with no server value', () => {
  it('writes one line for each call and none carries a value of the server', async () => {
    const h = harness({
      script: [
        { ok: false, code: 'host-key-unknown', fingerprint: FP },
        { ok: true },
        new Error('x'),
      ],
    });
    await h.calls.add(TRUSTED, ADD_BODY);
    await h.calls.probe(TRUSTED, { server: SERVER_ID });
    await h.calls.trust(TRUSTED, { server: SERVER_ID, fingerprint: FP });
    await h.calls.keyBrowse(TRUSTED, {});
    await h.calls.remove(OTHER, { server: SERVER_ID });
    const lines = h.lines();
    expect(lines).toHaveLength(5);
    for (const line of lines) {
      for (const value of [
        NAME,
        HOST,
        USER,
        KEY_PATH,
        SECRET,
        FP,
        FP2,
        SERVER_ID,
        NEW_ID,
        'secret',
      ]) {
        expect(line).not.toContain(value);
      }
    }
  });
});
