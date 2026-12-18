// The updater wrapper (p9-auto-update, G1 to G3, AC3). The service below works behind an injected updater and injected
// timers, so the unit tests run a fake. The real updater (electron-updater) is adapted in real-updater.ts, the one file
// under src/ that imports it (AC1); this file imports no runtime module of it.
//
// The service maps the updater's events to the pure states in src/shared/app-update.ts and sets the updater's options from
// the install mode: `autoDownload` only in `in-place`, `allowPrerelease` always false (only published, non-prerelease
// releases are seen; drafts never are), and `autoInstallOnAppQuit` only in `in-place`. An unpackaged run has no updater: it
// never checks and reports the fixed text. The updater's log lines pass through `sanitizeUpdateLog`, which drops URL
// queries, headers and tokens.

import {
  CHECK_INTERVAL_MS,
  FIRST_CHECK_DELAY_MS,
  installModeOf,
  isStrictSemver,
  notesToText,
  UNPACKAGED_TEXT,
  type InstallMode,
  type PlatformFacts,
  type UpdateResult,
  type UpdateSnapshot,
  type UpdateState,
  offeredVersionOf,
  releasePageUrl,
} from '../../shared/app-update';
import type { UpdateSettingsResult, UpdateSettingsStore } from './settings';

/** The events the updater reports, the names electron-updater uses. */
export type UpdaterEventName =
  | 'checking-for-update'
  | 'update-available'
  | 'update-not-available'
  | 'download-progress'
  | 'update-downloaded'
  | 'error';

/** The part of electron-updater the service uses. The real one is adapted below; the tests pass a fake. */
export interface UpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowPrerelease: boolean;
  logger: {
    info(message?: unknown): void;
    warn(message?: unknown): void;
    error(message?: unknown): void;
  } | null;
  on(event: UpdaterEventName, listener: (payload?: unknown) => void): void;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(): void;
}

/** The clocks the service uses, injected so the tests can run them. */
export interface UpdateTimers {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export const DEFAULT_TIMERS: UpdateTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

/** The updater's events with the fields the service reads. Anything else in a payload is ignored. */
interface UpdateInfoLike {
  version?: unknown;
  releaseNotes?: unknown;
}

/**
 * The log line of the updater with each URL query and fragment, and each header or token value, removed. The line keeps
 * its words, so the log still says what happened.
 */
export function sanitizeUpdateLog(text: string): string {
  return text
    .replace(/(https?:\/\/[^\s?#"'<>]+)[?#][^\s"'<>]*/gi, '$1')
    .replace(
      /\b(authorization|cookie|token|private-token|x-[\w-]*token)\b(\s*[:=]\s*)\S+/gi,
      '$1$2[redacted]',
    );
}

/** The updater's logger: each line goes through the sanitizer before it reaches the app's log (AC3). */
export function sanitizedLogger(log: {
  info(message: string): void;
  error(message: string): void;
}): NonNullable<UpdaterLike['logger']> {
  const clean = (message: unknown): string => sanitizeUpdateLog(String(message));
  return {
    info: (message) => log.info(clean(message)),
    warn: (message) => log.error(clean(message)),
    error: (message) => log.error(clean(message)),
  };
}

export interface UpdateServiceOptions {
  /** The updater, or null for an unpackaged run that has none: nothing is checked. */
  updater: UpdaterLike | null;
  /** The platform facts the install mode is read from. */
  facts: PlatformFacts;
  /** The app's version now. */
  currentVersion: string;
  settings: Pick<UpdateSettingsStore, 'autoCheck' | 'setAutoCheck'>;
  /** Opens a URL in the browser. Only the release page reaches it. */
  openExternal: (url: string) => unknown;
  /** The clock, in milliseconds since the epoch. */
  now: () => number;
  timers?: UpdateTimers;
  /** The main log. The updater's lines reach it through the sanitizer. */
  log: { info(message: string): void; error(message: string): void };
}

export interface UpdateService {
  /** Sets the updater's options and starts the timers when the check is on. Nothing runs in an unpackaged run. */
  start(): void;
  /** The state the window shows now. */
  snapshot(): UpdateSnapshot;
  /** Calls the listener after each change of the snapshot. Returns the function that stops it. */
  onChange(listener: (snapshot: UpdateSnapshot) => void): () => void;
  /** Checks now, on demand. A check that is already running is not repeated. */
  check(): Promise<UpdateResult>;
  /** Quits and installs, only in the ready state (AC5). */
  restart(): UpdateResult;
  /** Opens the release page of the version on offer, only in the ready or available state (AC5). */
  openRelease(): UpdateResult;
  /** Saves the automatic check and starts or stops its timer (G5, AC4). */
  setAutoCheck(value: unknown): Promise<UpdateSettingsResult>;
  /** Stops the timers. */
  stop(): void;
}

/** The fixed texts the service refuses with. The calls pass them on unchanged. */
export const RESTART_REFUSED_TEXT = 'Restart is offered only when an update is ready.';
export const OPEN_REFUSED_TEXT = 'The release page is offered only for a version on offer.';

export function createUpdateService(options: UpdateServiceOptions): UpdateService {
  const { updater, facts, currentVersion, settings, log } = options;
  const timers = options.timers ?? DEFAULT_TIMERS;
  const unpackaged = updater === null;
  const mode: InstallMode = installModeOf(facts);
  let state: UpdateState = { kind: 'idle' };
  let lastCheckedAt: number | null = null;
  let firstTimer: unknown = null;
  let intervalTimer: unknown = null;
  const listeners = new Set<(snapshot: UpdateSnapshot) => void>();

  function snapshot(): UpdateSnapshot {
    return {
      state,
      mode,
      currentVersion,
      unpackaged,
      autoCheck: settings.autoCheck(),
      lastCheckedAt,
    };
  }

  function emit(): void {
    const current = snapshot();
    for (const listener of listeners) {
      try {
        listener(current);
      } catch {
        // A listener that fails does not stop the others or the updater.
      }
    }
  }

  function setState(next: UpdateState, finished = false): void {
    state = next;
    if (finished) lastCheckedAt = options.now();
    emit();
  }

  function notesOf(info: UpdateInfoLike): string {
    return notesToText(info.releaseNotes);
  }

  /** A version the updater names is shown only when it is strict semver; anything else is an error (AC2). */
  function versionOf(info: UpdateInfoLike): string | null {
    return isStrictSemver(info.version) ? info.version : null;
  }

  function onUpdaterEvent(event: UpdaterEventName, payload: unknown): void {
    const info = (typeof payload === 'object' && payload !== null ? payload : {}) as UpdateInfoLike;
    switch (event) {
      case 'checking-for-update':
        setState({ kind: 'checking' });
        return;
      case 'update-available': {
        const version = versionOf(info);
        if (version === null) {
          setState({ kind: 'error' }, true);
          return;
        }
        if (mode === 'in-place') {
          setState({ kind: 'downloading', version, percent: 0 });
        } else {
          setState({ kind: 'available', version, notes: notesOf(info) }, true);
        }
        return;
      }
      case 'update-not-available':
        setState({ kind: 'none' }, true);
        return;
      case 'download-progress': {
        if (state.kind !== 'downloading') return;
        const raw = (payload as { percent?: unknown } | undefined)?.percent;
        const percent = typeof raw === 'number' && Number.isFinite(raw) ? raw : state.percent;
        setState({
          kind: 'downloading',
          version: state.version,
          percent: Math.round(Math.min(100, Math.max(0, percent))),
        });
        return;
      }
      case 'update-downloaded': {
        const version = versionOf(info) ?? offeredVersionOf(state);
        if (version === null) {
          setState({ kind: 'error' }, true);
          return;
        }
        setState({ kind: 'ready', version, notes: notesOf(info) }, true);
        return;
      }
      case 'error':
        setState({ kind: 'error' }, true);
        return;
    }
  }

  function stopTimers(): void {
    if (firstTimer !== null) timers.clearTimeout(firstTimer);
    if (intervalTimer !== null) timers.clearInterval(intervalTimer);
    firstTimer = null;
    intervalTimer = null;
  }

  /** The automatic check: runs only while the switch is on. */
  function runAutoCheck(): void {
    if (!settings.autoCheck()) return;
    void check();
  }

  function startTimers(): void {
    if (unpackaged || firstTimer !== null || intervalTimer !== null) return;
    firstTimer = timers.setTimeout(() => {
      firstTimer = null;
      runAutoCheck();
      intervalTimer = timers.setInterval(runAutoCheck, CHECK_INTERVAL_MS);
    }, FIRST_CHECK_DELAY_MS);
  }

  async function check(): Promise<UpdateResult> {
    if (updater === null) return { ok: false, reason: UNPACKAGED_TEXT };
    // A check that is running, a download in progress, or an update already downloaded is kept as it is:
    // a re-check must not hide the Restart offer (AC5), and the downloaded update installs on quit anyway.
    if (state.kind === 'checking' || state.kind === 'downloading' || state.kind === 'ready') {
      return { ok: true };
    }
    setState({ kind: 'checking' });
    try {
      await updater.checkForUpdates();
    } catch {
      log.error('update: the check failed');
      setState({ kind: 'error' }, true);
    }
    return { ok: true };
  }

  return {
    start() {
      if (updater === null) return;
      updater.autoDownload = mode === 'in-place';
      updater.autoInstallOnAppQuit = mode === 'in-place';
      updater.allowPrerelease = false;
      updater.logger = sanitizedLogger(log);
      const events: UpdaterEventName[] = [
        'checking-for-update',
        'update-available',
        'update-not-available',
        'download-progress',
        'update-downloaded',
        'error',
      ];
      for (const event of events) {
        updater.on(event, (payload?: unknown) => onUpdaterEvent(event, payload));
      }
      if (settings.autoCheck()) startTimers();
    },

    snapshot,

    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    check,

    restart() {
      if (updater === null || state.kind !== 'ready') {
        return { ok: false, reason: RESTART_REFUSED_TEXT };
      }
      updater.quitAndInstall();
      return { ok: true };
    },

    openRelease() {
      const version = offeredVersionOf(state);
      const url = releasePageUrl(version);
      if (url === null) return { ok: false, reason: OPEN_REFUSED_TEXT };
      try {
        void Promise.resolve(options.openExternal(url)).catch(() => undefined);
      } catch {
        return { ok: false, reason: OPEN_REFUSED_TEXT };
      }
      return { ok: true };
    },

    async setAutoCheck(value) {
      const result = await settings.setAutoCheck(value);
      if (!result.ok) return result;
      if (settings.autoCheck()) {
        startTimers();
      } else {
        stopTimers();
      }
      emit();
      return result;
    },

    stop() {
      stopTimers();
    },
  };
}
