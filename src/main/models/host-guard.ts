// The host guard (p8-routing-and-self-hosted-only, G4, D67). It wraps the fetch a provider adapter calls, for a project set
// to Self-hosted only. Every request is checked before it is sent: its URL's origin must be one of the allowed origins
// (the private servers'). A request to any other origin is refused with GUARD_REFUSAL and the real fetch is never
// called. An allowed request goes to the real fetch with `redirect: 'error'`, so a redirect is not followed. The error
// holds no address. Main only; no Node import.

import { GUARD_REFUSAL, originOf } from '../../shared/self-hosted-only';

export type FetchLike = typeof globalThis.fetch;

export interface HostGuardOptions {
  /** Called once for each refused request, with no address (the caller records a rule event). */
  onBlocked?: () => void;
}

/** The URL text of a fetch input: a string, a URL or a Request. Null for any other value. */
function hrefOf(input: unknown): string | null {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  if (typeof Request !== 'undefined' && input instanceof Request) return input.url;
  return null;
}

/**
 * Wraps `realFetch` so that only requests to the allowed origins are sent. `allowed` holds origins as `originOf` gives
 * them (scheme, host and port). An empty list refuses every request.
 */
export function createHostGuard(
  allowed: readonly string[],
  realFetch: FetchLike,
  options: HostGuardOptions = {},
): FetchLike {
  const origins = new Set(allowed);
  return (input, init) => {
    const href = hrefOf(input);
    const origin = href === null ? null : originOf(href);
    if (origin === null || !origins.has(origin)) {
      options.onBlocked?.();
      return Promise.reject(new Error(GUARD_REFUSAL));
    }
    return realFetch(input, { ...init, redirect: 'error' });
  };
}
