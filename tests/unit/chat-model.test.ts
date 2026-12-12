import { describe, expect, it } from 'vitest';
import { resolveDevModel, type DevModelInput } from '../../src/main/chat/model';
import type { SecretStore } from '../../src/main/secrets/store';

// The chat model before phase 8 (p5-planner-chat, D52, Design §1): packaged, the unpackaged spike config, and each
// fixed cause of "no model". No log line holds the key or the address.

const KEY = 'SENTINEL-KEY-do-not-leak-7731';
const ADDRESS = 'http://127.0.0.1:4999';

function storeWith(value: string | null | 'throw'): Pick<SecretStore, 'read'> {
  return {
    read: () => {
      if (value === 'throw') throw new Error(`cannot read ${KEY}`);
      return value;
    },
  };
}

function input(
  env: Record<string, string | undefined>,
  store: Pick<SecretStore, 'read'>,
  packaged = false,
): { logs: string[]; input: DevModelInput } {
  const logs: string[] = [];
  const logger = { info: (m: string) => logs.push(m), error: (m: string) => logs.push(m) };
  return { logs, input: { packaged, env, store, logger } };
}

describe('resolveDevModel (D52, renamed in D67)', () => {
  it('has no model in a packaged app, whatever the environment and the key', () => {
    const made = input(
      { HARNESS_SPIKE_PRESET: 'vllm', HARNESS_SPIKE_BASE_URL: ADDRESS },
      storeWith(KEY),
      true,
    );
    expect(resolveDevModel(made.input)).toEqual({ ok: false });
    expect(made.logs).toEqual(['chat model: none (packaged)']);
  });

  it('uses the spike config of an unpackaged run with the agentgateway key', () => {
    const made = input(
      {
        HARNESS_SPIKE_PRESET: 'agentgateway',
        HARNESS_SPIKE_BASE_URL: ADDRESS,
        HARNESS_SPIKE_PROVIDER: 'openai',
        HARNESS_SPIKE_MODEL: 'fake',
      },
      storeWith(KEY),
    );
    const model = resolveDevModel(made.input);
    expect(model).toMatchObject({ ok: true, model: 'fake' });
    expect(made.logs).toEqual([]);
  });

  it('has no model for the default preset with no address, and logs the spike config refusal', () => {
    const made = input({}, storeWith(KEY));
    expect(resolveDevModel(made.input)).toEqual({ ok: false });
    expect(made.logs).toEqual(['chat model: none (spike config refused)']);
  });

  it('has no model for agentgateway when the store has no key', () => {
    const made = input(
      { HARNESS_SPIKE_PRESET: 'agentgateway', HARNESS_SPIKE_BASE_URL: ADDRESS },
      storeWith(null),
    );
    expect(resolveDevModel(made.input)).toEqual({ ok: false });
    expect(made.logs).toEqual(['chat model: none (no agentgateway key)']);
  });

  it('has no model when the secret store throws, and does not log its text', () => {
    const made = input(
      { HARNESS_SPIKE_PRESET: 'agentgateway', HARNESS_SPIKE_BASE_URL: ADDRESS },
      storeWith('throw'),
    );
    expect(resolveDevModel(made.input)).toEqual({ ok: false });
    expect(made.logs).toEqual(['chat model: none (secret store unreadable)']);
  });

  it('has a model for vllm with no key, since that preset needs none', () => {
    const made = input(
      { HARNESS_SPIKE_PRESET: 'vllm', HARNESS_SPIKE_BASE_URL: ADDRESS },
      storeWith(null),
    );
    expect(resolveDevModel(made.input)).toMatchObject({
      ok: true,
      model: 'qwen3.8-flash-next-nothink',
    });
    expect(made.logs).toEqual([]);
  });

  it('refuses a spike config the factory refuses, with the fixed cause only', () => {
    const made = input(
      {
        HARNESS_SPIKE_PRESET: 'vllm',
        HARNESS_SPIKE_BASE_URL: ADDRESS,
        HARNESS_SPIKE_PROVIDER: 'nope',
      },
      storeWith(null),
    );
    expect(resolveDevModel(made.input)).toEqual({ ok: false });
    expect(made.logs).toEqual(['chat model: none (spike config refused)']);
  });

  it('no log line holds the key or the address', () => {
    const cases = [
      input(
        { HARNESS_SPIKE_PRESET: 'agentgateway', HARNESS_SPIKE_BASE_URL: ADDRESS },
        storeWith(KEY),
      ),
      input(
        {
          HARNESS_SPIKE_PRESET: 'vllm',
          HARNESS_SPIKE_BASE_URL: ADDRESS,
          HARNESS_SPIKE_PROVIDER: 'nope',
        },
        storeWith(KEY),
      ),
      input(
        { HARNESS_SPIKE_PRESET: 'agentgateway', HARNESS_SPIKE_BASE_URL: ADDRESS },
        storeWith('throw'),
      ),
    ];
    for (const made of cases) {
      resolveDevModel(made.input);
      for (const line of made.logs) {
        expect(line).not.toContain(KEY);
        expect(line).not.toContain(ADDRESS);
      }
    }
  });
});
