// The host guard (p8-routing-and-self-hosted-only, G4, AC3). An allowed origin reaches the real fetch with redirects
// refused; any other origin (host, port or scheme) is refused with the fixed text and the real fetch is never called.
// The allowed set is the private servers' origins, and a non-private server's origin is not in it.

import { describe, expect, it, vi } from 'vitest';
import { createHostGuard } from '../../src/main/models/host-guard';
import { GUARD_REFUSAL, privateOrigins, originOf } from '../../src/shared/self-hosted-only';
import type { ModelProvider } from '../../src/shared/models-overview';

const ALLOWED = 'http://127.0.0.1:8013';

function fakeFetch() {
  return vi.fn(async (...args: [unknown, unknown?]) => {
    void args;
    return new Response('ok', { status: 200 });
  });
}

describe('createHostGuard (G4, AC3)', () => {
  it('sends a string, a URL and a Request to an allowed origin, with redirect error', async () => {
    const real = fakeFetch();
    const guard = createHostGuard([ALLOWED], real as unknown as typeof fetch);
    await guard(`${ALLOWED}/v1/chat/completions`, { method: 'POST' });
    await guard(new URL(`${ALLOWED}/v1/models`));
    await guard(new Request(`${ALLOWED}/v1/messages`, { method: 'POST' }));
    expect(real).toHaveBeenCalledTimes(3);
    for (const call of real.mock.calls) {
      const init = call[1] as RequestInit | undefined;
      expect(init?.redirect).toBe('error');
    }
  });

  it('refuses another host, another port and another scheme with the fixed text, and never calls the real fetch', async () => {
    const real = fakeFetch();
    const onBlocked = vi.fn();
    const guard = createHostGuard([ALLOWED], real as unknown as typeof fetch, { onBlocked });
    const others = [
      'http://192.168.1.20:8013/v1/models',
      'http://127.0.0.1:9999/v1/models',
      'https://127.0.0.1:8013/v1/models',
      'https://api.openai.com/v1/models',
      'not a url',
    ];
    for (const url of others) {
      await expect(guard(url)).rejects.toThrow(GUARD_REFUSAL);
    }
    await expect(guard(new Request('https://api.anthropic.com/v1/messages'))).rejects.toThrow(
      GUARD_REFUSAL,
    );
    expect(real).not.toHaveBeenCalled();
    expect(onBlocked).toHaveBeenCalledTimes(others.length + 1);
  });

  it('the refusal holds no address', async () => {
    const guard = createHostGuard([ALLOWED], fakeFetch() as unknown as typeof fetch);
    const secretHost = 'secret-host.example.test';
    const error = await guard(`https://${secretHost}:7443/v1/models`).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toBe(GUARD_REFUSAL);
    expect(message).not.toContain(secretHost);
    expect(message).not.toContain('7443');
  });

  it('refuses everything when the allowed list is empty', async () => {
    const real = fakeFetch();
    const guard = createHostGuard([], real as unknown as typeof fetch);
    await expect(guard(ALLOWED)).rejects.toThrow(GUARD_REFUSAL);
    expect(real).not.toHaveBeenCalled();
  });
});

describe('the allowed origins (G4, AC3)', () => {
  const server = (name: string, address: string, isPrivate: boolean): ModelProvider =>
    ({
      id: name,
      name,
      kind: 'server',
      preset: 'other',
      format: 'openai',
      address,
      headers: {},
      private: isPrivate,
      hasKey: false,
      lastCheck: null,
      probes: {},
    }) as unknown as ModelProvider;

  it('holds the origins of the private servers only', () => {
    const providers: ModelProvider[] = [
      server('a', 'http://127.0.0.1:8013/v1', true),
      server('b', 'http://10.0.0.5:4100', false),
      server('c', 'https://gpu.example.test:443/', true),
      server('d', 'http://127.0.0.1:8013', true),
    ];
    expect(privateOrigins(providers)).toEqual([
      'http://127.0.0.1:8013',
      'https://gpu.example.test',
    ]);
  });

  it('a non-private server origin is not in the set', () => {
    const providers: ModelProvider[] = [server('b', 'http://10.0.0.5:4100', false)];
    expect(privateOrigins(providers)).not.toContain(originOf('http://10.0.0.5:4100'));
    expect(privateOrigins(providers)).toEqual([]);
  });

  it('originOf keeps scheme, host and port, and gives null for other schemes', () => {
    expect(originOf('http://127.0.0.1:8013/v1/models')).toBe('http://127.0.0.1:8013');
    expect(originOf('ftp://127.0.0.1/x')).toBeNull();
    expect(originOf('nonsense')).toBeNull();
  });
});
