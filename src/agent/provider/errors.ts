// Maps the SDK errors from both adapters to ProviderError (AC4). The SDK error messages can
// echo headers, URLs and the key, so the mapping keeps only the kind and the status. Each
// adapter's errors are checked by their own class, because the two SDKs are separate packages.

import {
  APIConnectionError as AnthropicConnectionError,
  APIError as AnthropicAPIError,
  APIUserAbortError as AnthropicAbortError,
} from '@anthropic-ai/sdk';
import {
  APIConnectionError as OpenAIConnectionError,
  APIError as OpenAIAPIError,
  APIUserAbortError as OpenAIAbortError,
} from 'openai';
import { ProviderError, type ProviderErrorKind } from './types';

/** The kind for an HTTP status: auth for 401 and 403, rate-limit for 429, otherwise 4xx and 5xx. */
export function kindForStatus(status: number): ProviderErrorKind {
  if (status === 401 || status === 403) {
    return 'auth';
  }
  if (status === 429) {
    return 'rate-limit';
  }
  if (status >= 400 && status < 500) {
    return 'bad-request';
  }
  if (status >= 500 && status < 600) {
    return 'server';
  }
  return 'unknown';
}

/** True for a fetch or DOM abort that the SDK did not wrap. */
function isAbortLike(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/** The socket and connection codes of a body that was cut off or a server that went away (Node and undici). */
const CONNECTION_CODES: ReadonlySet<string> = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ECONNABORTED',
  'EPIPE',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
]);

/**
 * True for a connection that failed while a reply was being read (p8-backup-switch-over, G2, G3): undici ends a body that
 * the server cut off with `TypeError: terminated`, and the SDKs pass that through unwrapped, so it is told apart by its
 * name and message or by a socket code on it or on its cause. Only the code and the name are read, never a message's
 * contents beyond that match.
 */
function isConnectionLost(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === 'TypeError' && /^(terminated|fetch failed)$/i.test(error.message)) return true;
  const own = (error as { code?: unknown }).code;
  const cause = (error as { cause?: unknown }).cause;
  const inner =
    typeof cause === 'object' && cause !== null ? (cause as { code?: unknown }).code : undefined;
  return [own, inner].some((code) => typeof code === 'string' && CONNECTION_CODES.has(code));
}

/** Converts any error from an adapter's SDK call into a ProviderError. Pure. */
export function toProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderError) {
    return error;
  }
  if (error instanceof OpenAIAbortError || error instanceof AnthropicAbortError) {
    return new ProviderError('aborted');
  }
  if (isAbortLike(error)) {
    return new ProviderError('aborted');
  }
  if (error instanceof OpenAIConnectionError || error instanceof AnthropicConnectionError) {
    // Covers timeouts too: the timeout classes extend the connection error.
    return new ProviderError('network');
  }
  if (error instanceof OpenAIAPIError || error instanceof AnthropicAPIError) {
    const status = typeof error.status === 'number' ? error.status : undefined;
    if (status === undefined) {
      return new ProviderError('unknown');
    }
    return new ProviderError(kindForStatus(status), status);
  }
  if (isConnectionLost(error)) {
    return new ProviderError('network');
  }
  return new ProviderError('unknown');
}
