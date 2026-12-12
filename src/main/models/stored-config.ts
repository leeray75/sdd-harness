// The config a saved provider is built with (p8-routing-and-self-hosted-only, moved from calls.ts, D65, D66). A hosted
// provider uses its vendor's official address and format; a server uses its stored preset, format, address and header
// values. The key is not part of the config: it is passed on its own, in memory only. Shared by the probes and the
// calls (calls.ts) and by routing (routing.ts), so both build a saved provider the same way. Main only; no Node import.

import type { ServerConfig } from '../../agent/provider/factory';
import { HOSTED_VENDORS } from '../../shared/add-server';
import type { ModelProvider } from '../../shared/models-overview';

/** The config of a saved provider (D65, D66): a hosted vendor's official address, or a server's stored address and headers. */
export function configOfStored(provider: ModelProvider): ServerConfig {
  if (provider.kind === 'hosted') {
    const official = HOSTED_VENDORS[provider.vendor];
    return { preset: 'other', format: official.format, baseURL: official.address };
  }
  return {
    preset: provider.preset,
    format: provider.format,
    baseURL: provider.address,
    headers: { ...provider.headers },
  };
}
