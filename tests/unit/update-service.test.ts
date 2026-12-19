import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  CHECK_INTERVAL_MS,
  FIRST_CHECK_DELAY_MS,
  type PlatformFacts,
  type UpdateSnapshot,
} from '../../src/shared/app-update';
import {
  createUpdateService,
  OPEN_REFUSED_TEXT,
  RESTART_REFUSED_TEXT,
  sanitizeUpdateLog,
  sanitizedLogger,
  type UpdaterEventName,
  type UpdaterLike,
  type UpdateService,
} from '../../src/main/update/updater';
import type { UpdateSettingsStore } from '../../src/main/update/settings';

// The update service with a fake updater and the default timers, run under fake timers (p9-auto-update, AC2, AC3, AC4).
// No test reaches the network: the fake reports the events, and openExternal is a spy.

const WIN: PlatformFacts = { platform: 'win32', appImage: false, signed: null };
const UNSIGNED_MAC: PlatformFacts = { platform: 'darwin', appImage: false, signed: false };

interface FakeUpdater extends UpdaterLike {
  emit(event: UpdaterEventName, payload?: unknown): void;
  checkForUpdates: Mock<() => Promise<unknown>>;
  quitAndInstall: Mock<() => void>;
}

function fakeUpdater(): FakeUpdater {
  const handlers = new Map<string, (payload?: unknown) => void>();
  return {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    allowPrerelease: true,
    logger: null,
    on(event, listener) {
      handlers.set(event, listener);
    },
    emit(event, payload) {
      handlers.get(event)?.(payload);
    },
    checkForUpdates: vi.fn((): Promise<unknown> => Promise.resolve(null)),
    quitAndInstall: vi.fn((): void => undefined),
  };
}

function memorySettings(initial = true): UpdateSettingsStore & { value: () => boolean } {
  let current = initial;
  return {
    autoCheck: () => current,
    value: () => current,
    load: () => Promise.resolve(),
    setAutoCheck: (raw: unknown) => {
      if (typeof raw !== 'boolean') return Promise.resolve({ ok: false, reason: 'bad' });
      current = raw;
      return Promise.resolve({ ok: true });
    },
  };
}

function quietLog(): {
  info: Mock<(message: string) => void>;
  error: Mock<(message: string) => void>;
} {
  return {
    info: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  };
}

interface Harness {
  service: UpdateService;
  updater: FakeUpdater | null;
  settings: ReturnType<typeof memorySettings>;
  openExternal: Mock<(url: string) => void>;
  log: ReturnType<typeof quietLog>;
}

function make(
  options: { updater?: boolean; facts?: PlatformFacts; autoCheck?: boolean } = {},
): Harness {
  const updater = options.updater === false ? null : fakeUpdater();
  const settings = memorySettings(options.autoCheck ?? true);
  const openExternal = vi.fn<(url: string) => void>();
  const log = quietLog();
  const service = createUpdateService({
    updater,
    facts: options.facts ?? WIN,
    currentVersion: '0.1.0',
    settings,
    openExternal,
    now: () => 1_000,
    log,
  });
  return { service, updater, settings, openExternal, log };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the updater options (AC3)', () => {
  it('sets autoDownload and autoInstallOnAppQuit on in-place only, and keeps prereleases off', () => {
    const win = make({ facts: WIN });
    win.service.start();
    expect(win.updater?.autoDownload).toBe(true);
    expect(win.updater?.autoInstallOnAppQuit).toBe(true);
    expect(win.updater?.allowPrerelease).toBe(false);

    const mac = make({ facts: UNSIGNED_MAC });
    mac.service.start();
    expect(mac.updater?.autoDownload).toBe(false);
    expect(mac.updater?.autoInstallOnAppQuit).toBe(false);
    expect(mac.updater?.allowPrerelease).toBe(false);
  });

  it('sends the updater log through the sanitizer', () => {
    const win = make();
    win.service.start();
    win.updater?.logger?.info(
      'GET https://example.com/a.yml?token=abc123 Authorization: Bearer xyz',
    );
    expect(win.log.info).toHaveBeenCalledWith(
      'GET https://example.com/a.yml Authorization: [redacted] xyz',
    );
  });
});

describe('the event mapping (AC3)', () => {
  it('maps a notify-mode offer to available, with the notes as plain text', () => {
    const { service, updater } = make({ facts: UNSIGNED_MAC });
    service.start();
    updater?.emit('checking-for-update');
    expect(service.snapshot().state).toEqual({ kind: 'checking' });
    updater?.emit('update-available', {
      version: '0.2.0',
      releaseNotes: '<h2>New</h2><p>Fixes &amp; more</p>',
    });
    expect(service.snapshot().state).toEqual({
      kind: 'available',
      version: '0.2.0',
      notes: 'New\nFixes & more',
    });
    expect(service.snapshot().lastCheckedAt).toBe(1_000);
  });

  it('maps an in-place offer to downloading, then ready, with the percent kept in range', () => {
    const { service, updater } = make({ facts: WIN });
    service.start();
    updater?.emit('update-available', { version: '0.2.0', releaseNotes: null });
    expect(service.snapshot().state).toEqual({ kind: 'downloading', version: '0.2.0', percent: 0 });
    updater?.emit('download-progress', { percent: 42.4 });
    expect(service.snapshot().state).toEqual({
      kind: 'downloading',
      version: '0.2.0',
      percent: 42,
    });
    updater?.emit('download-progress', { percent: 250 });
    expect(service.snapshot().state).toMatchObject({ kind: 'downloading', percent: 100 });
    updater?.emit('update-downloaded', { version: '0.2.0', releaseNotes: ['a list'] });
    expect(service.snapshot().state).toEqual({
      kind: 'ready',
      version: '0.2.0',
      notes: 'No release notes.',
    });
  });

  it('maps no update to none, and an error to error', () => {
    const { service, updater } = make();
    service.start();
    updater?.emit('update-not-available', {});
    expect(service.snapshot().state).toEqual({ kind: 'none' });
    updater?.emit('error', new Error('network'));
    expect(service.snapshot().state).toEqual({ kind: 'error' });
  });

  it('treats a version that is not strict semver as an error and never offers it', () => {
    const { service, updater } = make({ facts: UNSIGNED_MAC });
    service.start();
    updater?.emit('update-available', { version: 'v0.2.0', releaseNotes: '' });
    expect(service.snapshot().state).toEqual({ kind: 'error' });
  });

  it('pushes each change to the listeners, and stops them when asked', () => {
    const { service, updater } = make();
    const seen: UpdateSnapshot[] = [];
    const stop = service.onChange((snapshot) => seen.push(snapshot));
    service.start();
    updater?.emit('update-not-available', {});
    expect(seen.map((s) => s.state.kind)).toEqual(['none']);
    stop();
    updater?.emit('error', new Error('x'));
    expect(seen).toHaveLength(1);
  });
});

describe('timing and the automatic check (AC2, AC3, AC4)', () => {
  it('checks 10 seconds after start and then every 6 hours', () => {
    const { service, updater } = make();
    // Each check finishes with "no update", so the next automatic check is not held back by a check still running.
    const finished = updater ?? fakeUpdater();
    finished.checkForUpdates.mockImplementation(() => {
      finished.emit('update-not-available', {});
      return Promise.resolve(null);
    });
    service.start();
    expect(updater?.checkForUpdates).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FIRST_CHECK_DELAY_MS - 1);
    expect(updater?.checkForUpdates).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(updater?.checkForUpdates).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(CHECK_INTERVAL_MS);
    expect(updater?.checkForUpdates).toHaveBeenCalledTimes(2);
    service.stop();
  });

  it('starts no timer when the automatic check is off, and starts one when it is turned on', async () => {
    const { service, updater } = make({ autoCheck: false });
    service.start();
    vi.advanceTimersByTime(CHECK_INTERVAL_MS * 2);
    expect(updater?.checkForUpdates).not.toHaveBeenCalled();

    expect(await service.setAutoCheck(true)).toEqual({ ok: true });
    vi.advanceTimersByTime(FIRST_CHECK_DELAY_MS);
    expect(updater?.checkForUpdates).toHaveBeenCalledTimes(1);
    service.stop();
  });

  it('stops the timer when the automatic check is turned off', async () => {
    const { service, updater, settings } = make();
    service.start();
    expect(await service.setAutoCheck(false)).toEqual({ ok: true });
    expect(settings.value()).toBe(false);
    vi.advanceTimersByTime(CHECK_INTERVAL_MS * 3);
    expect(updater?.checkForUpdates).not.toHaveBeenCalled();
  });

  it('refuses a switch value that is not a boolean, and changes nothing', async () => {
    const { service, updater } = make();
    service.start();
    expect(await service.setAutoCheck('yes')).toEqual({ ok: false, reason: 'bad' });
    vi.advanceTimersByTime(FIRST_CHECK_DELAY_MS);
    expect(updater?.checkForUpdates).toHaveBeenCalledTimes(1);
    service.stop();
  });

  it('does not repeat a check that is already running', async () => {
    const { service, updater } = make();
    service.start();
    expect(await service.check()).toEqual({ ok: true });
    expect(await service.check()).toEqual({ ok: true });
    expect(updater?.checkForUpdates).toHaveBeenCalledTimes(1);
    service.stop();
  });

  it('keeps an update that is already ready when a re-check runs (AC5)', async () => {
    const { service, updater } = make({ facts: WIN });
    service.start();
    updater?.emit('update-available', { version: '0.2.0', releaseNotes: '' });
    updater?.emit('update-downloaded', { version: '0.2.0', releaseNotes: '' });
    expect(service.snapshot().state).toEqual({
      kind: 'ready',
      version: '0.2.0',
      notes: 'No release notes.',
    });
    expect(await service.check()).toEqual({ ok: true });
    expect(updater?.checkForUpdates).not.toHaveBeenCalled();
    expect(service.snapshot().state).toEqual({
      kind: 'ready',
      version: '0.2.0',
      notes: 'No release notes.',
    });
    expect(service.restart()).toEqual({ ok: true });
    service.stop();
  });

  it('maps a check that throws to error', async () => {
    const { service, updater } = make();
    updater?.checkForUpdates.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    service.start();
    await service.check();
    expect(service.snapshot().state).toEqual({ kind: 'error' });
  });
});

describe('the unpackaged run (AC3)', () => {
  it('never checks and reports the installed-builds-only text', async () => {
    const { service, log } = make({ updater: false });
    service.start();
    vi.advanceTimersByTime(CHECK_INTERVAL_MS);
    expect(service.snapshot()).toMatchObject({ unpackaged: true, state: { kind: 'idle' } });
    expect(await service.check()).toEqual({
      ok: false,
      reason: 'Updates are checked in installed builds only.',
    });
    expect(log.info).not.toHaveBeenCalled();
  });

  it('still saves the switch, so the Updates section works in an unpackaged run', async () => {
    const { service, settings } = make({ updater: false });
    expect(await service.setAutoCheck(false)).toEqual({ ok: true });
    expect(settings.value()).toBe(false);
  });
});

describe('restart and the release page (AC5)', () => {
  it('quits and installs only in the ready state', () => {
    const { service, updater } = make({ facts: WIN });
    service.start();
    expect(service.restart()).toEqual({ ok: false, reason: RESTART_REFUSED_TEXT });
    updater?.emit('update-available', { version: '0.2.0', releaseNotes: '' });
    expect(service.restart()).toEqual({ ok: false, reason: RESTART_REFUSED_TEXT });
    expect(updater?.quitAndInstall).not.toHaveBeenCalled();
    updater?.emit('update-downloaded', { version: '0.2.0', releaseNotes: '' });
    expect(service.restart()).toEqual({ ok: true });
    expect(updater?.quitAndInstall).toHaveBeenCalledTimes(1);
  });

  it('opens only the release page of the version on offer', () => {
    const { service, updater, openExternal } = make({ facts: UNSIGNED_MAC });
    service.start();
    expect(service.openRelease()).toEqual({ ok: false, reason: OPEN_REFUSED_TEXT });
    expect(openExternal).not.toHaveBeenCalled();

    updater?.emit('update-available', { version: '0.2.0', releaseNotes: '' });
    expect(service.openRelease()).toEqual({ ok: true });
    expect(openExternal).toHaveBeenCalledWith(
      'https://github.com/leeray75/sdd-harness/releases/tag/v0.2.0',
    );
  });

  it('refuses to open a page in the error state', () => {
    const { service, updater, openExternal } = make({ facts: UNSIGNED_MAC });
    service.start();
    updater?.emit('error', new Error('x'));
    expect(service.openRelease()).toEqual({ ok: false, reason: OPEN_REFUSED_TEXT });
    expect(openExternal).not.toHaveBeenCalled();
  });
});

describe('the log sanitizer (AC3)', () => {
  it('drops URL queries and fragments and redacts header and token values', () => {
    expect(sanitizeUpdateLog('https://h.example/x.yml?X-Amz=1&sig=2#frag ok')).toBe(
      'https://h.example/x.yml ok',
    );
    expect(sanitizeUpdateLog('private-token: ghp_secret')).toBe('private-token: [redacted]');
    expect(sanitizeUpdateLog('plain line')).toBe('plain line');
  });

  it('the logger it builds writes sanitized lines to the app log', () => {
    const log = quietLog();
    const logger = sanitizedLogger(log);
    logger.warn('https://h.example/a?token=1');
    expect(log.error).toHaveBeenCalledWith('https://h.example/a');
  });
});
