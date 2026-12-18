// The real updater (p9-auto-update, AC1). This is the one file under src/ that imports electron-updater. It adapts the
// library's autoUpdater to the small interface the service in updater.ts uses. It is created only for a packaged run (D75).

import { autoUpdater } from 'electron-updater';
import type { UpdaterEventName, UpdaterLike } from './updater';

/** The updater, adapted to the part the service uses. */
export function electronUpdater(): UpdaterLike {
  return {
    get autoDownload() {
      return autoUpdater.autoDownload;
    },
    set autoDownload(value: boolean) {
      autoUpdater.autoDownload = value;
    },
    get autoInstallOnAppQuit() {
      return autoUpdater.autoInstallOnAppQuit;
    },
    set autoInstallOnAppQuit(value: boolean) {
      autoUpdater.autoInstallOnAppQuit = value;
    },
    get allowPrerelease() {
      return autoUpdater.allowPrerelease;
    },
    set allowPrerelease(value: boolean) {
      autoUpdater.allowPrerelease = value;
    },
    get logger() {
      return autoUpdater.logger;
    },
    set logger(value) {
      autoUpdater.logger = value;
    },
    on(event: UpdaterEventName, listener: (payload?: unknown) => void) {
      autoUpdater.on(event, (payload?: unknown) => listener(payload));
    },
    checkForUpdates: () => autoUpdater.checkForUpdates(),
    quitAndInstall: () => autoUpdater.quitAndInstall(),
  };
}
