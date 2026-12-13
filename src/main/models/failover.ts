// The switch to a job's backup model (p8-backup-switch-over, G2, G3, D68). It wraps a job's main adapter and its backup in
// one Provider. Each request uses the wrapped model's own name, so the loop's model name does not matter here.
//
// What a failure of a request does on the main model (ProviderErrorKind):
//   network, server, rate-limit  waits 2 seconds, retries once, then switches if it fails again with any of these kinds
//                                or `auth`
//   auth                         switches at once, with no retry
//   bad-request, unknown, aborted ends the request with that error
// A request the host guard blocked is not retried and does not switch; it ends with its error. The guard's refusal reaches
// the SDK as a connection error, so it is told apart by the guard's own count of refused requests (`blocked`), which
// grows only when the guard refused something during the attempt.
//
// The switch lasts for the life of the wrapper: one per job of a build (change rounds included) and one per chat reply.
// With no backup the retry still happens, then the request ends with the error. On the backup a network, server or
// rate-limit failure gets the same single retry, and any failure left ends the request with the backup's error: there is
// no third model.
//
// A reply that already started (some event but a token report reached the caller) is dropped before a retry or a switch with one `restart`
// event (G3). Stop during the 2-second wait ends the request at once as `aborted`. The wait is injected, so tests do not
// sleep. Main only. Nothing here reads a key or an address, and no text of a failure is kept: only its kind.

import {
  ProviderError,
  type ModelInfo,
  type Provider,
  type ProviderErrorKind,
  type ProviderRequest,
  type StreamEvent,
} from '../../agent/provider/types';
import { cleanSwitch, isSwitchCause, type ModelSwitch } from '../../shared/model-switch';
import type { Health } from './health';

/** How long the switch waits before its one retry, in milliseconds (G2). */
export const RETRY_WAIT_MS = 2000;

/** One model the switch can send a request to. */
export interface FailoverTarget {
  provider: Provider;
  model: string;
  /** The saved provider's id, for the offline record; null for the dev model. */
  providerId: string | null;
  /** The number of requests the adapter's host guard has refused so far. Unset means no guard. */
  blocked?: () => number;
}

export interface FailoverOptions {
  main: FailoverTarget;
  /** The job's backup, or null (G1). */
  backup: FailoverTarget | null;
  /** The offline record (G4). Unset means none is kept. */
  health?: Pick<Health, 'markOffline' | 'clear'>;
  /** Waits `ms` before the retry. It must end at once when `signal` is aborted. Unset means a real timer. */
  wait?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Called once, when the job moves to the backup. The names are cleaned. A throw is caught. */
  onSwitch?: (info: ModelSwitch) => void;
}

/** The kinds that get the one retry on a model. */
const RETRIED: readonly ProviderErrorKind[] = ['network', 'server', 'rate-limit'];

/** The kinds that make a model offline once the retry has failed too (G4). */
const OFFLINE: readonly ProviderErrorKind[] = ['network', 'server'];

/** The real wait: a timer that ends at once when the signal is aborted. */
export function realWait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

/** What one attempt on one model came to: it finished, or it failed with a ProviderError and whether it had started. */
type Attempt =
  { ok: true } | { ok: false; error: ProviderError; started: boolean; blocked: boolean };

/** A ProviderError of any thrown value: a ProviderError as it is, anything else as `unknown`. */
function asProviderError(error: unknown): ProviderError {
  return error instanceof ProviderError ? error : new ProviderError('unknown');
}

/** The cause of a switch for a kind that makes one, or null. */
function causeOf(kind: ProviderErrorKind): ModelSwitch['cause'] | null {
  return isSwitchCause(kind) ? kind : null;
}

/** Wraps a job's main adapter and its backup in one Provider (G2). */
export function createFailover(options: FailoverOptions): Provider {
  const { main, backup, health } = options;
  const wait = options.wait ?? realWait;
  let switched = false;

  const clearOffline = (target: FailoverTarget): void => {
    if (target.providerId !== null) health?.clear(target.providerId);
  };
  const markOffline = (target: FailoverTarget): void => {
    if (target.providerId !== null) health?.markOffline(target.providerId);
  };

  /** One attempt on `target`: its events go to the caller as they come; a failure is returned, not thrown. */
  async function* attempt(
    target: FailoverTarget,
    request: ProviderRequest,
    signal: AbortSignal | undefined,
  ): AsyncGenerator<StreamEvent, Attempt> {
    const before = target.blocked?.() ?? 0;
    let started = false;
    try {
      for await (const event of target.provider.stream(
        { ...request, model: target.model },
        signal,
      )) {
        // A token report alone is not the start of a reply (p9-usage-tracking, G4), so it sends no `restart`.
        if (event.type !== 'usage') started = true;
        yield event;
      }
      return { ok: true };
    } catch (error) {
      // A stream that fails after Stop is the stop, whatever the adapter threw.
      const failure = signal?.aborted ? new ProviderError('aborted') : asProviderError(error);
      const blocked = (target.blocked?.() ?? 0) > before;
      return { ok: false, error: failure, started, blocked };
    }
  }

  /**
   * A request on one model with its single retry. Returns null when it finished, or the failure that is left after the
   * retry, or the failure that ends the request at once (a kind with no retry, a blocked request).
   */
  async function* onModel(
    target: FailoverTarget,
    request: ProviderRequest,
    signal: AbortSignal | undefined,
  ): AsyncGenerator<StreamEvent, Extract<Attempt, { ok: false }> | null> {
    const first: Attempt = yield* attempt(target, request, signal);
    if (first.ok) {
      clearOffline(target);
      return null;
    }
    if (first.blocked || !RETRIED.includes(first.error.kind)) return first;
    if (first.started) yield { type: 'restart' };
    await wait(RETRY_WAIT_MS, signal);
    if (signal?.aborted) return { ...first, error: new ProviderError('aborted') };
    const second: Attempt = yield* attempt(target, request, signal);
    if (second.ok) {
      clearOffline(target);
      return null;
    }
    if (!second.blocked && OFFLINE.includes(second.error.kind)) markOffline(target);
    return second;
  }

  /** True when a failure that is left on the main model hands the job to the backup. */
  const switches = (failure: Extract<Attempt, { ok: false }>): boolean =>
    !failure.blocked && causeOf(failure.error.kind) !== null;

  async function* stream(
    request: ProviderRequest,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent> {
    if (!switched) {
      // `auth` switches at once; onModel returns it with no retry because it is not a retried kind.
      const failure = yield* onModel(main, request, signal);
      if (failure === null) return;
      const cause = causeOf(failure.error.kind);
      if (backup === null || !switches(failure) || cause === null) throw failure.error;
      switched = true;
      if (failure.started) yield { type: 'restart' };
      try {
        options.onSwitch?.(cleanSwitch({ main: main.model, backup: backup.model, cause }));
      } catch {
        // The report of the switch is best effort; the request goes on.
      }
    }
    if (backup === null) throw new ProviderError('unknown');
    const failure = yield* onModel(backup, request, signal);
    if (failure !== null) throw failure.error;
  }

  return {
    stream,
    listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
      return (switched && backup !== null ? backup : main).provider.listModels(signal);
    },
  };
}
