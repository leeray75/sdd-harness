// The fake updater for the e2e suite (p9-auto-update, AC8). It is selected only in an unpackaged run, through the test-data
// folder (HARNESS_USER_DATA, D46): when `update-fake.json` is in that folder, the app uses this fake in place of the real
// updater, so no test reaches GitHub. A packaged app never reads the file. The file holds the scenario, the install mode
// and the version, and the fake reports them through the same events the real updater uses.

import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { localEnvironment } from '../env';
import { isStrictSemver, type InstallMode } from '../../shared/app-update';
import type { UpdaterEventName, UpdaterLike } from './updater';

/** The fixture's name in the test-data folder. */
export const FAKE_UPDATE_FILE_NAME = 'update-fake.json';

/** What the fake reports on a check: nothing new, a version on offer, a version downloaded, or an error. */
export type FakeScenario = 'none' | 'available' | 'ready' | 'error';

export interface FakeUpdateConfig {
  scenario: FakeScenario;
  mode: InstallMode;
  version: string;
  /** The notes as the release gives them (HTML); the app turns them to plain text. */
  notes: string;
}

const SCENARIOS: readonly FakeScenario[] = ['none', 'available', 'ready', 'error'];
const MODES: readonly InstallMode[] = ['in-place', 'notify'];

/** A fixture from its text, or null when it is not a fixture the fake accepts (a version that is not strict semver is refused). */
export function fakeConfigOf(text: string): FakeUpdateConfig | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const raw = parsed as Record<string, unknown>;
  const scenario = raw['scenario'];
  const mode = raw['mode'];
  const version = raw['version'];
  const notes = raw['notes'];
  if (!SCENARIOS.includes(scenario as FakeScenario)) return null;
  if (!MODES.includes(mode as InstallMode)) return null;
  if (!isStrictSemver(version)) return null;
  return {
    scenario: scenario as FakeScenario,
    mode: mode as InstallMode,
    version,
    notes: typeof notes === 'string' ? notes : '',
  };
}

/** The fixture in the test-data folder, or null when there is none. A packaged app never reads it. */
export async function readFakeUpdateConfig(
  userData: string,
  packaged: boolean,
): Promise<FakeUpdateConfig | null> {
  if (packaged) return null;
  try {
    const text = (
      await localEnvironment().files.readFile(join(userData, FAKE_UPDATE_FILE_NAME))
    ).toString('utf8');
    return fakeConfigOf(text);
  } catch {
    return null;
  }
}

/**
 * The fake updater for a fixture. A check emits the events the scenario gives: `none` reports nothing new, `available`
 * offers the version, `ready` offers and downloads it, and `error` fails. Installing does nothing, so the e2e app stays
 * open for the test.
 */
export function createFakeUpdater(config: FakeUpdateConfig): UpdaterLike {
  const emitter = new EventEmitter();
  const info = { version: config.version, releaseNotes: config.notes };
  const script = (): Array<[UpdaterEventName, unknown]> => {
    switch (config.scenario) {
      case 'none':
        return [
          ['checking-for-update', undefined],
          ['update-not-available', info],
        ];
      case 'available':
        return [
          ['checking-for-update', undefined],
          ['update-available', info],
        ];
      case 'ready':
        return [
          ['checking-for-update', undefined],
          ['update-available', info],
          ['download-progress', { percent: 50 }],
          ['update-downloaded', info],
        ];
      case 'error':
        return [
          ['checking-for-update', undefined],
          ['error', new Error('fake updater: error')],
        ];
    }
  };
  return {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    allowPrerelease: false,
    logger: null,
    on(event, listener) {
      emitter.on(event, listener);
    },
    checkForUpdates() {
      for (const [event, payload] of script()) {
        emitter.emit(event, payload);
      }
      return Promise.resolve(null);
    },
    quitAndInstall() {
      // The e2e app stays open: installing is a no-op here.
    },
  };
}
