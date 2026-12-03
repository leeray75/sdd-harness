// The chat model before phase 8 (p5-planner-chat, D52). Main works it out once, when it starts: a packaged app has no
// model; an unpackaged run uses the dev spike config (chooseSpikeProvider) with the agentgateway key from the secret
// store when the preset needs one. Pure apart from its inputs: the environment, the store and the logger are passed in.
// It never logs the reason text of chooseSpikeProvider, an address, a header or a key: each refusal is one fixed cause.

import type { Provider } from '../../agent/provider/types';
import { chooseSpikeProvider, SPIKE_DEFAULT_PRESET } from '../../agent/spike-provider';
import type { Logger } from '../log';
import { SPIKE_KEY_NAME } from '../agent/model-key';
import type { SecretStore } from '../secrets/store';

export interface ChatModelInput {
  /** True for a packaged app: there is no chat model. */
  packaged: boolean;
  /** Main's own environment; only the HARNESS_SPIKE_* values are read. */
  env: Readonly<Record<string, string | undefined>>;
  store: Pick<SecretStore, 'read'>;
  logger: Logger;
}

/** The resolved chat model: the adapter and the model name it sends. */
export type ChatModel = { ok: true; provider: Provider; model: string } | { ok: false };

/** Logs the one fixed cause of "no model" and returns the refusal. */
function none(logger: Logger, cause: string): ChatModel {
  logger.info(`chat model: none (${cause})`);
  return { ok: false };
}

/** The chat model of this run. See the file header for the rules. */
export function resolveChatModel(input: ChatModelInput): ChatModel {
  const { env, store, logger } = input;
  if (input.packaged) {
    return none(logger, 'packaged');
  }
  const preset = (env['HARNESS_SPIKE_PRESET'] ?? '').trim() || SPIKE_DEFAULT_PRESET;
  let key: string | null = null;
  if (preset === SPIKE_DEFAULT_PRESET) {
    try {
      key = store.read(SPIKE_KEY_NAME);
    } catch {
      // The store's error text is not logged: it may echo what it was reading.
      return none(logger, 'secret store unreadable');
    }
    if (key === null) {
      return none(logger, 'no agentgateway key');
    }
  }
  const choice = chooseSpikeProvider(
    {
      preset: env['HARNESS_SPIKE_PRESET'],
      provider: env['HARNESS_SPIKE_PROVIDER'],
      model: env['HARNESS_SPIKE_MODEL'],
      baseURL: env['HARNESS_SPIKE_BASE_URL'],
      headers: env['HARNESS_SPIKE_HEADERS'],
    },
    key,
  );
  if (!choice.ok) {
    return none(logger, 'spike config refused');
  }
  return { ok: true, provider: choice.provider, model: choice.model };
}
