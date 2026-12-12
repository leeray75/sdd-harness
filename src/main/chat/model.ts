// The dev fallback model (p5-planner-chat, D52; renamed in p8-routing-and-self-hosted-only, D67). Main resolves it once,
// when it starts. It is used only by a job with no saved assignment (routing.ts), and only in an unpackaged run: a
// packaged app has no dev model. An unpackaged run reads the dev spike config (chooseSpikeProvider) with the agentgateway
// key from the secret store when the preset needs one. Pure apart from its inputs: the environment, the store and the
// logger are passed in. It never logs the reason text of chooseSpikeProvider, an address, a header or a key: each refusal
// is one fixed cause.

import type { Provider } from '../../agent/provider/types';
import { chooseSpikeProvider, SPIKE_DEFAULT_PRESET } from '../../agent/spike-provider';
import type { Logger } from '../log';
import { SPIKE_KEY_NAME } from '../agent/model-key';
import type { SecretStore } from '../secrets/store';

export interface DevModelInput {
  /** True for a packaged app: there is no dev model. */
  packaged: boolean;
  /** Main's own environment; only the HARNESS_SPIKE_* values are read. */
  env: Readonly<Record<string, string | undefined>>;
  store: Pick<SecretStore, 'read'>;
  logger: Logger;
}

/** The resolved dev model: the adapter and the model name it sends. */
export type DevModel = { ok: true; provider: Provider; model: string } | { ok: false };

/** Logs the one fixed cause of "no model" and returns the refusal. */
function none(logger: Logger, cause: string): DevModel {
  logger.info(`chat model: none (${cause})`);
  return { ok: false };
}

/** The dev fallback model of this run, resolved once at start. See the file header for the rules. */
export function resolveDevModel(input: DevModelInput): DevModel {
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
