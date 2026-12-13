import { describe, expect, it, vi } from 'vitest';
import {
  ProviderError,
  type Provider,
  type ProviderErrorKind,
  type ProviderRequest,
  type StreamEvent,
} from '../../src/agent/provider/types';
import { createFailover, realWait, RETRY_WAIT_MS } from '../../src/main/models/failover';
import { createHealth } from '../../src/main/models/health';
import type { ModelSwitch } from '../../src/shared/model-switch';

// The switch to the backup (p8-backup-switch-over, G2, AC2) and the offline record (G4, AC4). Fake adapters and an injected
// wait, so nothing sleeps and nothing reaches a network.

/** One scripted attempt: the events it yields, then optionally a failure of a kind. */
interface Attempt {
  events?: StreamEvent[];
  fail?: ProviderErrorKind;
}

const ok = (words: string): Attempt => ({
  events: [
    { type: 'text', text: words },
    { type: 'done', stopReason: 'end' },
  ],
});

/** A fake adapter that plays its attempts in order and records the model name of each request. */
function fake(attempts: Attempt[]): Provider & { models: string[] } {
  const models: string[] = [];
  return {
    models,
    listModels: () => Promise.resolve([]),
    stream(request: ProviderRequest) {
      models.push(request.model);
      const attempt = attempts[models.length - 1];
      return (async function* () {
        if (attempt === undefined) throw new Error('no attempt left');
        for (const event of attempt.events ?? []) yield event;
        if (attempt.fail !== undefined) throw new ProviderError(attempt.fail);
      })();
    },
  };
}

/** A stream that fails with the error on its first read, with no event before it. */
function failing(error: Error): AsyncIterable<StreamEvent> {
  return {
    [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(error) }),
  };
}

const REQUEST: ProviderRequest = { model: 'loop-model', messages: [], tools: [] };

/** Drains one request: the events it gave and the error it ended with, if any. */
async function run(
  provider: Provider,
  signal?: AbortSignal,
): Promise<{ events: StreamEvent[]; error: ProviderError | null }> {
  const events: StreamEvent[] = [];
  try {
    for await (const event of provider.stream(REQUEST, signal)) events.push(event);
    return { events, error: null };
  } catch (error) {
    return { events, error: error as ProviderError };
  }
}

const texts = (events: StreamEvent[]): string =>
  events.flatMap((event) => (event.type === 'text' ? [event.text] : [])).join('');

function setup(options: {
  main: Attempt[];
  backup?: Attempt[] | null;
  health?: ReturnType<typeof createHealth>;
  mainBlocked?: () => number;
}) {
  const main = fake(options.main);
  const backup =
    options.backup === null || options.backup === undefined ? null : fake(options.backup);
  const wait = vi.fn(async () => undefined);
  const switches: ModelSwitch[] = [];
  const provider = createFailover({
    main: {
      provider: main,
      model: 'main-m',
      providerId: 'prov-main',
      ...(options.mainBlocked === undefined ? {} : { blocked: options.mainBlocked }),
    },
    backup: backup === null ? null : { provider: backup, model: 'bak-m', providerId: 'prov-bak' },
    health: options.health,
    wait,
    onSwitch: (info) => switches.push(info),
  });
  return { provider, main, backup, wait, switches };
}

describe('the failure table on the main model (G2)', () => {
  for (const kind of ['network', 'server', 'rate-limit'] as const) {
    it(`${kind}: waits 2 seconds, retries once, then switches with the cause`, async () => {
      const s = setup({
        main: [{ fail: kind }, { fail: kind }],
        backup: [ok('from the backup')],
      });
      const result = await run(s.provider);
      expect(result.error).toBeNull();
      expect(texts(result.events)).toBe('from the backup');
      expect(s.main.models).toEqual(['main-m', 'main-m']);
      expect(s.backup?.models).toEqual(['bak-m']);
      expect(s.wait).toHaveBeenCalledTimes(1);
      expect(s.wait).toHaveBeenCalledWith(RETRY_WAIT_MS, undefined);
      expect(RETRY_WAIT_MS).toBe(2000);
      expect(s.switches).toEqual([{ main: 'main-m', backup: 'bak-m', cause: kind }]);
    });

    it(`${kind}: a retry that works means no switch`, async () => {
      const s = setup({ main: [{ fail: kind }, ok('second try')], backup: [ok('unused')] });
      const result = await run(s.provider);
      expect(texts(result.events)).toBe('second try');
      expect(s.backup?.models).toEqual([]);
      expect(s.switches).toEqual([]);
    });
  }

  it('auth: switches at once with no retry and no wait', async () => {
    const s = setup({ main: [{ fail: 'auth' }], backup: [ok('from the backup')] });
    const result = await run(s.provider);
    expect(texts(result.events)).toBe('from the backup');
    expect(s.main.models).toEqual(['main-m']);
    expect(s.wait).not.toHaveBeenCalled();
    expect(s.switches).toEqual([{ main: 'main-m', backup: 'bak-m', cause: 'auth' }]);
  });

  it('a retry that fails with auth switches, and the cause is the last failure', async () => {
    const s = setup({ main: [{ fail: 'network' }, { fail: 'auth' }], backup: [ok('b')] });
    await run(s.provider);
    expect(s.switches).toEqual([{ main: 'main-m', backup: 'bak-m', cause: 'auth' }]);
  });

  for (const kind of ['bad-request', 'unknown', 'aborted'] as const) {
    it(`${kind}: ends the request with that error, no retry and no switch`, async () => {
      const s = setup({ main: [{ fail: kind }], backup: [ok('unused')] });
      const result = await run(s.provider);
      expect(result.error?.kind).toBe(kind);
      expect(s.main.models).toEqual(['main-m']);
      expect(s.backup?.models).toEqual([]);
      expect(s.wait).not.toHaveBeenCalled();
      expect(s.switches).toEqual([]);
    });
  }

  it('a retry that fails with a kind that does not switch ends with that error', async () => {
    const s = setup({
      main: [{ fail: 'network' }, { fail: 'bad-request' }],
      backup: [ok('unused')],
    });
    const result = await run(s.provider);
    expect(result.error?.kind).toBe('bad-request');
    expect(s.backup?.models).toEqual([]);
  });

  it('a failure that is not a ProviderError counts as unknown and ends the request', async () => {
    const broken: Provider = {
      listModels: () => Promise.resolve([]),
      stream: () =>
        (async function* () {
          yield { type: 'text', text: 'x' } as StreamEvent;
          throw new Error('plain failure with https://secret.example in it');
        })(),
    };
    const provider = createFailover({
      main: { provider: broken, model: 'm', providerId: null },
      backup: null,
      wait: async () => undefined,
    });
    const result = await run(provider);
    expect(result.error).toBeInstanceOf(ProviderError);
    expect(result.error?.kind).toBe('unknown');
    expect(result.error?.message).not.toContain('secret.example');
  });
});

describe('the model name of each request (G2)', () => {
  it('sends the wrapped model its own name, whatever the request says', async () => {
    const s = setup({ main: [ok('a')], backup: [ok('b')] });
    await run(s.provider);
    expect(s.main.models).toEqual(['main-m']);
  });
});

describe('staying switched (G2)', () => {
  it('goes straight to the backup for the rest of the wrapper, and a new wrapper tries the main first', async () => {
    const s = setup({
      main: [{ fail: 'server' }, { fail: 'server' }],
      backup: [ok('one'), ok('two')],
    });
    await run(s.provider);
    const second = await run(s.provider);
    expect(texts(second.events)).toBe('two');
    expect(s.main.models).toHaveLength(2);
    expect(s.backup?.models).toEqual(['bak-m', 'bak-m']);
    expect(s.switches).toHaveLength(1);
    expect(s.wait).toHaveBeenCalledTimes(1);

    const fresh = setup({ main: [ok('main again')], backup: [ok('unused')] });
    expect(texts((await run(fresh.provider)).events)).toBe('main again');
  });
});

describe('no backup (G2)', () => {
  it('still retries once, then ends the request with the error', async () => {
    const s = setup({ main: [{ fail: 'network' }, { fail: 'network' }] });
    const result = await run(s.provider);
    expect(result.error?.kind).toBe('network');
    expect(s.main.models).toHaveLength(2);
    expect(s.wait).toHaveBeenCalledTimes(1);
  });

  it('auth with no backup ends at once', async () => {
    const s = setup({ main: [{ fail: 'auth' }] });
    const result = await run(s.provider);
    expect(result.error?.kind).toBe('auth');
    expect(s.wait).not.toHaveBeenCalled();
  });
});

describe('a failing backup (G2)', () => {
  it('retries once on the backup for network, server and rate-limit, then ends with the backup error', async () => {
    const s = setup({
      main: [{ fail: 'auth' }],
      backup: [{ fail: 'rate-limit' }, { fail: 'server' }],
    });
    const result = await run(s.provider);
    expect(result.error?.kind).toBe('server');
    expect(s.backup?.models).toEqual(['bak-m', 'bak-m']);
    expect(s.wait).toHaveBeenCalledTimes(1);
  });

  it('a backup that works on its retry finishes the request', async () => {
    const s = setup({ main: [{ fail: 'auth' }], backup: [{ fail: 'network' }, ok('late')] });
    const result = await run(s.provider);
    expect(texts(result.events)).toBe('late');
  });

  it('ends with the backup error at once for auth, bad-request, unknown and aborted: no third model', async () => {
    for (const kind of ['auth', 'bad-request', 'unknown', 'aborted'] as const) {
      const s = setup({ main: [{ fail: 'auth' }], backup: [{ fail: kind }] });
      const result = await run(s.provider);
      expect(result.error?.kind).toBe(kind);
      expect(s.backup?.models).toHaveLength(1);
      expect(s.wait).not.toHaveBeenCalled();
    }
  });
});

describe('a request the host guard blocked (G2)', () => {
  it('is not retried and does not switch, and does not make the provider offline', async () => {
    let refused = 0;
    const health = createHealth();
    const blockingMain: Provider = {
      listModels: () => Promise.resolve([]),
      stream: () => {
        refused += 1;
        return failing(new ProviderError('network'));
      },
    };
    const backup = fake([ok('unused')]);
    const wait = vi.fn(async () => undefined);
    const switches: ModelSwitch[] = [];
    const provider = createFailover({
      main: { provider: blockingMain, model: 'm', providerId: 'p1', blocked: () => refused },
      backup: { provider: backup, model: 'b', providerId: 'p2' },
      health,
      wait,
      onSwitch: (info) => switches.push(info),
    });
    const result = await run(provider);
    expect(result.error?.kind).toBe('network');
    expect(refused).toBe(1);
    expect(wait).not.toHaveBeenCalled();
    expect(backup.models).toEqual([]);
    expect(switches).toEqual([]);
    expect(health.isOffline('p1')).toBe(false);
  });

  it('a real connection failure on a guarded adapter still retries and switches', async () => {
    const s = setup({
      main: [{ fail: 'network' }, { fail: 'network' }],
      backup: [ok('b')],
      mainBlocked: () => 0,
    });
    const result = await run(s.provider);
    expect(texts(result.events)).toBe('b');
  });
});

describe('Stop during the wait (G2)', () => {
  it('ends the run at once as aborted, with no second try and no switch', async () => {
    const controller = new AbortController();
    const main = fake([{ fail: 'network' }, ok('never')]);
    const backup = fake([ok('never')]);
    const provider = createFailover({
      main: { provider: main, model: 'm', providerId: null },
      backup: { provider: backup, model: 'b', providerId: null },
      wait: async () => controller.abort(),
    });
    const result = await run(provider, controller.signal);
    expect(result.error?.kind).toBe('aborted');
    expect(main.models).toHaveLength(1);
    expect(backup.models).toEqual([]);
  });

  it('the real wait ends as soon as the signal is set', async () => {
    const controller = new AbortController();
    const started = Date.now();
    const waiting = realWait(60_000, controller.signal);
    controller.abort();
    await waiting;
    expect(Date.now() - started).toBeLessThan(1000);
    await realWait(60_000, controller.signal);
  });

  it('a failure after Stop is the stop, whatever the adapter threw', async () => {
    const controller = new AbortController();
    const s = setup({ main: [{ fail: 'server' }], backup: [ok('x')] });
    controller.abort();
    const result = await run(s.provider, controller.signal);
    expect(result.error?.kind).toBe('aborted');
    expect(s.switches).toEqual([]);
  });
});

describe('a reply that breaks off (G3)', () => {
  const partial: Attempt = { events: [{ type: 'text', text: 'half' }], fail: 'network' };

  it('sends one restart before the retry when part of the reply arrived', async () => {
    const s = setup({ main: [partial, ok('whole')], backup: [ok('unused')] });
    const result = await run(s.provider);
    expect(result.events.map((event) => event.type)).toEqual(['text', 'restart', 'text', 'done']);
  });

  it('sends one restart before the switch, and none more before the backup runs', async () => {
    const s = setup({
      main: [{ fail: 'auth', events: [{ type: 'text', text: 'half' }] }],
      backup: [ok('b')],
    });
    const result = await run(s.provider);
    expect(result.events.map((event) => event.type)).toEqual(['text', 'restart', 'text', 'done']);
  });

  it('sends a restart for each broken attempt: the first, then the second before the switch', async () => {
    const s = setup({ main: [partial, partial], backup: [ok('b')] });
    const result = await run(s.provider);
    expect(result.events.map((event) => event.type)).toEqual([
      'text',
      'restart',
      'text',
      'restart',
      'text',
      'done',
    ]);
  });

  it('sends no restart when nothing of the reply arrived', async () => {
    const s = setup({ main: [{ fail: 'network' }, { fail: 'network' }], backup: [ok('b')] });
    const result = await run(s.provider);
    expect(result.events.map((event) => event.type)).toEqual(['text', 'done']);
  });

  it('keeps the broken text when the request ends with the error (no restart)', async () => {
    const s = setup({ main: [{ events: [{ type: 'text', text: 'half' }], fail: 'bad-request' }] });
    const result = await run(s.provider);
    expect(result.events.map((event) => event.type)).toEqual(['text']);
    expect(result.error?.kind).toBe('bad-request');
  });

  it('does not count a token report alone as the start of a reply, so it sends no restart (p9 G4)', async () => {
    const usage: StreamEvent = { type: 'usage', inputTokens: 5, outputTokens: 0 };
    const s = setup({
      main: [{ events: [usage], fail: 'network' }, { fail: 'network' }],
      backup: [ok('b')],
    });
    const result = await run(s.provider);
    expect(result.events.map((event) => event.type)).toEqual(['usage', 'text', 'done']);
  });

  it('still sends the restart when text came before the token report', async () => {
    const usage: StreamEvent = { type: 'usage', inputTokens: 5, outputTokens: 1 };
    const s = setup({
      main: [{ events: [{ type: 'text', text: 'half' }, usage], fail: 'network' }, ok('whole')],
    });
    const result = await run(s.provider);
    expect(result.events.map((event) => event.type)).toEqual([
      'text',
      'usage',
      'restart',
      'text',
      'done',
    ]);
  });
});

describe('the offline record (G4, AC4)', () => {
  it('a request that still fails with network or server after the retry makes the provider offline', async () => {
    for (const kind of ['network', 'server'] as const) {
      const changes: number[] = [];
      const health = createHealth({ onChange: () => changes.push(1) });
      const s = setup({ main: [{ fail: kind }, { fail: kind }], backup: [ok('b')], health });
      await run(s.provider);
      expect(health.isOffline('prov-main')).toBe(true);
      expect(health.offline()).toEqual(['prov-main']);
      expect(changes).toHaveLength(1);
    }
  });

  it('rate-limit and auth do not make it offline', async () => {
    for (const fail of [
      [{ fail: 'rate-limit' as const }, { fail: 'rate-limit' as const }],
      [{ fail: 'auth' as const }],
    ]) {
      const health = createHealth();
      const s = setup({ main: fail, backup: [ok('b')], health });
      await run(s.provider);
      expect(health.isOffline('prov-main')).toBe(false);
    }
  });

  it('a first failure that the retry fixes does not make it offline', async () => {
    const health = createHealth();
    const s = setup({ main: [{ fail: 'network' }, ok('fine')], health });
    await run(s.provider);
    expect(health.offline()).toEqual([]);
  });

  it('a request to it that works clears it, and pushes once', async () => {
    const changes: number[] = [];
    const health = createHealth({ onChange: () => changes.push(1) });
    health.markOffline('prov-main');
    health.markOffline('prov-main');
    expect(changes).toHaveLength(1);
    const s = setup({ main: [ok('works')], health });
    await run(s.provider);
    expect(health.isOffline('prov-main')).toBe(false);
    expect(changes).toHaveLength(2);
    health.clear('prov-main');
    expect(changes).toHaveLength(2);
  });

  it('also marks the backup offline when its own request fails after the retry, and a start is never stopped by it', async () => {
    const health = createHealth();
    health.markOffline('prov-main');
    // A job whose main model is offline still tries it first.
    const s = setup({ main: [ok('main still tried first')], backup: [ok('unused')], health });
    const result = await run(s.provider);
    expect(texts(result.events)).toBe('main still tried first');
    expect(health.isOffline('prov-main')).toBe(false);

    const failing = setup({
      main: [{ fail: 'auth' }],
      backup: [{ fail: 'server' }, { fail: 'server' }],
      health,
    });
    await run(failing.provider);
    expect(health.isOffline('prov-bak')).toBe(true);
  });

  it('keeps no record for the dev model (no provider id), and a throwing push does not undo the record', async () => {
    const health = createHealth({
      onChange: () => {
        throw new Error('window gone');
      },
    });
    health.markOffline('x');
    expect(health.isOffline('x')).toBe(true);
    health.markOffline('');
    expect(health.offline()).toEqual(['x']);
    const dev = createFailover({
      main: {
        provider: fake([{ fail: 'network' }, { fail: 'network' }]),
        model: 'dev',
        providerId: null,
      },
      backup: null,
      health,
      wait: async () => undefined,
    });
    await run(dev);
    expect(health.offline()).toEqual(['x']);
  });
});

describe('listModels', () => {
  it('lists the models of the main adapter until the switch, then of the backup', async () => {
    const main: Provider = {
      listModels: () => Promise.resolve([{ id: 'main-list', contextWindow: null }]),
      stream: () => failing(new ProviderError('auth')),
    };
    const backup: Provider = {
      listModels: () => Promise.resolve([{ id: 'bak-list', contextWindow: null }]),
      stream: fake([ok('b')]).stream,
    };
    const provider = createFailover({
      main: { provider: main, model: 'm', providerId: null },
      backup: { provider: backup, model: 'b', providerId: null },
      wait: async () => undefined,
    });
    expect((await provider.listModels())[0]?.id).toBe('main-list');
    await run(provider);
    expect((await provider.listModels())[0]?.id).toBe('bak-list');
  });
});
