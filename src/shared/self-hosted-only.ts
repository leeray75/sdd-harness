// Self-hosted only (p8-routing-and-self-hosted-only, D67). Pure: no Node, Electron or DOM import, so main and the window
// may both use it. It holds the fixed texts of the two self-hosted-only checks, the origin of an address, the allowed
// origins (the private servers' origins) and the policy a project's file gives to routing. Texts never hold an address,
// a header or a key.

import type { ModelProvider } from './models-overview';
import type { ModelPolicy } from './project-rules';

/** The refusal of a job whose model is not on a private server (G3). */
export const SELF_HOSTED_REFUSAL =
  "This project is set to self-hosted only, and the model for this job isn't on a private server. Mark the server private or choose another model in Models and agents.";

/** The refusal of a model whose provider is gone or cannot be built (G1). */
export const UNREACHABLE_MODEL_REFUSAL =
  "The model for this job can't be reached. Check it in Models and agents.";

/** The error the host guard raises for a request outside the allowed origins (G4). */
export const GUARD_REFUSAL =
  'Self-hosted only: a request to a host outside the private servers was blocked.';

/** The origin (scheme, host and port) of an http or https address; null for anything else. */
export function originOf(address: string): string | null {
  try {
    const url = new URL(address.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** The origins of the addresses of every server marked private, sorted and without repeats (G4). */
export function privateOrigins(providers: readonly ModelProvider[]): string[] {
  const origins = new Set<string>();
  for (const provider of providers) {
    if (provider.kind !== 'server' || !provider.private) continue;
    const origin = originOf(provider.address);
    if (origin !== null) origins.add(origin);
  }
  return [...origins].sort();
}

/** True when a saved provider may be used under Self-hosted only: a server marked private (G3). */
export function isPrivateProvider(provider: ModelProvider): boolean {
  return provider.kind === 'server' && provider.private;
}

/**
 * The policy routing applies. Custom is not built yet (G7), so a project file that holds it is treated as Use my
 * defaults.
 */
export function routingPolicyOf(policy: ModelPolicy): 'defaults' | 'self-hosted-only' {
  return policy === 'self-hosted-only' ? 'self-hosted-only' : 'defaults';
}
