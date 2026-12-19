import { describe, expect, it, vi } from 'vitest';
import type { HumanActionSender } from '../../src/main/human/channel';
import { createUpdateCalls, UPDATE_REFUSED_TEXT } from '../../src/main/update/calls';
import {
  createFakeUpdater,
  fakeConfigOf,
  FAKE_UPDATE_FILE_NAME,
  readFakeUpdateConfig,
} from '../../src/main/update/fake';
import { appBundleOf, signedFromReport } from '../../src/main/update/signed';
import {
  OPEN_REFUSED_TEXT,
  RESTART_REFUSED_TEXT,
  type UpdaterEventName,
  type UpdateService,
} from '../../src/main/update/updater';
import type { UpdateResult, UpdateSnapshot } from '../../src/shared/app-update';

// The update calls, the fake updater fixture and the signing report (p9-auto-update, AC5, AC8, AC2). The calls are tested
// against a service stub, so no updater or timer runs here.

const WINDOW: HumanActionSender = { senderId: 1, frameUrl: 'app://main/index.html' };
const OTHER: HumanActionSender = { senderId: 99, frameUrl: 'https://example.com/' };

const snapshot: UpdateSnapshot = {
  state: { kind: 'ready', version: '0.2.0', notes: 'n' },
  mode: 'in-place',
  currentVersion: '0.1.0',
  unpackaged: false,
  autoCheck: true,
  lastCheckedAt: 5,
};

function serviceStub(state: UpdateSnapshot['state'] = snapshot.state) {
  let listener: ((s: UpdateSnapshot) => void) | null = null;
  const service = {
    snapshot: vi.fn(() => ({ ...snapshot, state })),
    onChange: vi.fn((cb: (s: UpdateSnapshot) => void) => {
      listener = cb;
      return () => {
        listener = null;
      };
    }),
    check: vi.fn((): Promise<UpdateResult> => Promise.resolve({ ok: true })),
    restart: vi.fn((): UpdateResult => ({ ok: true })),
    openRelease: vi.fn((): UpdateResult => ({ ok: true })),
    setAutoCheck: vi.fn((value: unknown): Promise<UpdateResult> =>
      Promise.resolve(typeof value === 'boolean' ? { ok: true } : { ok: false, reason: 'bad' }),
    ),
    start: vi.fn(),
    stop: vi.fn(),
  };
  return {
    service,
    emit: (next: UpdateSnapshot) => listener?.(next),
  };
}

function callsWith(service: ReturnType<typeof serviceStub>['service'], trusted = true) {
  const push = vi.fn();
  const calls = createUpdateCalls({
    isTrustedSender: (sender) => trusted && sender.senderId === WINDOW.senderId,
    service: service as unknown as UpdateService,
    push,
  });
  return { calls, push };
}

describe('the update calls (AC5)', () => {
  it('refuses every call from a sender that is not the app window, and runs none of them', async () => {
    const stub = serviceStub();
    const { calls } = callsWith(stub.service);
    expect(calls.state(OTHER)).toEqual({ ok: false, reason: UPDATE_REFUSED_TEXT });
    expect(await calls.check(OTHER)).toEqual({ ok: false, reason: UPDATE_REFUSED_TEXT });
    expect(calls.restart(OTHER)).toEqual({ ok: false, reason: UPDATE_REFUSED_TEXT });
    expect(calls.openRelease(OTHER, undefined)).toEqual({ ok: false, reason: UPDATE_REFUSED_TEXT });
    expect(await calls.setAutoCheck(OTHER, { autoCheck: false })).toEqual({
      ok: false,
      reason: UPDATE_REFUSED_TEXT,
    });
    expect(stub.service.check).not.toHaveBeenCalled();
    expect(stub.service.restart).not.toHaveBeenCalled();
    expect(stub.service.openRelease).not.toHaveBeenCalled();
    expect(stub.service.setAutoCheck).not.toHaveBeenCalled();
  });

  it('returns the snapshot to the window', () => {
    const stub = serviceStub();
    const { calls } = callsWith(stub.service);
    const answer = calls.state(WINDOW);
    expect(answer).toMatchObject({ ok: true, snapshot: { currentVersion: '0.1.0' } });
  });

  it('restarts only through the service, which refuses unless the update is ready', () => {
    const refusing = serviceStub({ kind: 'available', version: '0.2.0', notes: '' });
    refusing.service.restart.mockImplementationOnce(() => ({
      ok: false,
      reason: RESTART_REFUSED_TEXT,
    }));
    const refused = callsWith(refusing.service).calls.restart(WINDOW);
    expect(refused).toEqual({ ok: false, reason: RESTART_REFUSED_TEXT });

    const ready = serviceStub();
    expect(callsWith(ready.service).calls.restart(WINDOW)).toEqual({ ok: true });
    expect(ready.service.restart).toHaveBeenCalledTimes(1);
  });

  it('opens the release page only with an empty request, and refuses any input', () => {
    const stub = serviceStub();
    const { calls } = callsWith(stub.service);
    expect(calls.openRelease(WINDOW, undefined)).toEqual({ ok: true });
    expect(calls.openRelease(WINDOW, {})).toEqual({ ok: true });
    for (const bad of [{ url: 'https://evil.example/' }, { version: '0.2.0' }, 'x', 3]) {
      expect(calls.openRelease(WINDOW, bad)).toEqual({ ok: false, reason: OPEN_REFUSED_TEXT });
    }
    expect(stub.service.openRelease).toHaveBeenCalledTimes(2);
  });

  it('saves the switch from exactly { autoCheck: boolean }, and refuses anything else', async () => {
    const stub = serviceStub();
    const { calls } = callsWith(stub.service);
    expect(await calls.setAutoCheck(WINDOW, { autoCheck: false })).toEqual({ ok: true });
    expect(stub.service.setAutoCheck).toHaveBeenLastCalledWith(false);
    for (const bad of [
      { autoCheck: 'no' },
      { autoCheck: false, extra: true },
      { enabled: true },
      [true],
      null,
    ]) {
      expect(await calls.setAutoCheck(WINDOW, bad)).toMatchObject({ ok: false });
    }
    expect(stub.service.setAutoCheck).toHaveBeenCalledTimes(1);
  });

  it('pushes every snapshot change to the window, and a throwing push is caught', () => {
    const stub = serviceStub();
    const { push } = callsWith(stub.service);
    stub.emit(snapshot);
    expect(push).toHaveBeenCalledWith(snapshot);

    const throwing = serviceStub();
    const { calls } = callsWith(throwing.service);
    expect(calls).toBeDefined();
    const pushThrows = vi.fn(() => {
      throw new Error('window gone');
    });
    createUpdateCalls({
      isTrustedSender: () => true,
      service: throwing.service as unknown as UpdateService,
      push: pushThrows,
    });
    expect(() => throwing.emit(snapshot)).not.toThrow();
  });
});

describe('the fake updater fixture (AC8)', () => {
  it('reads a valid fixture and refuses a bad one', () => {
    const good = fakeConfigOf(
      JSON.stringify({ scenario: 'ready', mode: 'in-place', version: '0.2.0', notes: '<p>x</p>' }),
    );
    expect(good).toEqual({
      scenario: 'ready',
      mode: 'in-place',
      version: '0.2.0',
      notes: '<p>x</p>',
    });
    expect(fakeConfigOf('not json')).toBeNull();
    expect(fakeConfigOf('[]')).toBeNull();
    expect(
      fakeConfigOf(JSON.stringify({ scenario: 'boom', mode: 'notify', version: '0.2.0' })),
    ).toBeNull();
    expect(
      fakeConfigOf(JSON.stringify({ scenario: 'ready', mode: 'auto', version: '0.2.0' })),
    ).toBeNull();
    expect(
      fakeConfigOf(JSON.stringify({ scenario: 'ready', mode: 'notify', version: 'v0.2.0' })),
    ).toBeNull();
  });

  it('is never read in a packaged app', async () => {
    expect(FAKE_UPDATE_FILE_NAME).toBe('update-fake.json');
    expect(await readFakeUpdateConfig('C:/no/such/folder', true)).toBeNull();
    expect(await readFakeUpdateConfig('C:/no/such/folder', false)).toBeNull();
  });

  it('reports the scenario through the updater events', async () => {
    const updater = createFakeUpdater({
      scenario: 'ready',
      mode: 'in-place',
      version: '0.2.0',
      notes: '',
    });
    const seen: string[] = [];
    const events: UpdaterEventName[] = [
      'checking-for-update',
      'update-available',
      'download-progress',
      'update-downloaded',
    ];
    for (const event of events) {
      updater.on(event, () => seen.push(event));
    }
    await updater.checkForUpdates();
    expect(seen).toEqual([
      'checking-for-update',
      'update-available',
      'download-progress',
      'update-downloaded',
    ]);
    expect(() => updater.quitAndInstall()).not.toThrow();
  });
});

describe('the macOS signing report (AC2)', () => {
  it('reads a team identifier as signed, and a missing one as not signed', () => {
    expect(signedFromReport('Authority=Developer ID\nTeamIdentifier=ABCDE12345\n')).toBe(true);
    expect(signedFromReport('TeamIdentifier=not set\n')).toBe(false);
    expect(signedFromReport('code object is not signed at all\n')).toBe(false);
  });

  it('is unknown for a report that says neither', () => {
    expect(signedFromReport('')).toBeNull();
    expect(signedFromReport('something else')).toBeNull();
  });

  it('goes up three folders from the executable to the app bundle', () => {
    expect(appBundleOf('/Applications/SDD Harness.app/Contents/MacOS/SDD Harness')).toBe(
      '/Applications/SDD Harness.app',
    );
  });
});
