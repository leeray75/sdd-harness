# Tasks: p9-auto-update

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Dependency and feed config.** Add `electron-updater` to `dependencies` (pnpm, lockfile updated). Set `owner: leeray75` and `repo: sdd-harness` in `electron-builder.yml` `publish`, keeping `releaseType: draft`. Add the unit test that only `src/main/update/` imports `electron-updater` (AC1). **Check:** `pnpm install --frozen-lockfile` and `pnpm test` pass.
- [x] **T2 — Pure rules.** Write `src/shared/app-update.ts`:
  - the install mode;
  - the states;
  - the fixed texts;
  - notes to plain text;
  - the semver check and the release URL;
  - the timing constants.

  Add the unit tests in `tests/unit/` (AC2). **Check:** `pnpm test` passes, including the new tests.
- [x] **T3 — Settings store.** Write `src/main/update/settings.ts` (`update-settings.json`, through the local environment's files, with the bad-file rename), with unit tests (AC4). **Check:** `pnpm test` passes, and `tests/unit/env-boundary.test.ts` still passes.
- [x] **T4 — Updater wrapper and calls.** Write `src/main/update/updater.ts`, with an injected updater and timers, the AC3 options and the event-to-state mapping. Write `src/main/update/calls.ts`, with the AC5 calls, the push, the sender check, the restart refusal and the open-release guard. Wire them in `src/main/index.ts`:
  - the real `autoUpdater` only in packaged runs;
  - the signed state detected on macOS;
  - the fake updater only in an unpackaged run selected through the test-data path.

  Add `window.harness.update` to the preload and its types. Add unit tests with a fake. **Check:** `pnpm typecheck` and `pnpm test` pass.
- [x] **T5 — Update bar and What's new.** Write `src/renderer/shell/UpdateBar.tsx` (and its CSS, tokens only) and the What's new modal. Add them to the shell. Dismiss lasts until a newer version. Announce state changes (AC6). **Check:** `pnpm typecheck` and `pnpm lint` pass.
- [x] **T6 — Action menu and Updates section.** Add the "Check for updates" entry to `src/shared/action-menu.ts` and handle it in `ActionMenu.tsx`, with the result in the status line. Add the Updates section to `UsagePage.tsx` (AC7). Update the action-menu unit tests. **Check:** `pnpm test` passes.
- [x] **T7 — E2E.** Add the fake-updater e2e spec (AC8): the ready bar and Restart, the available bar and Open release page, What's new, the checkbox and the menu entry. Add the bar and the dialog to the axe scan. **Check:** `pnpm e2e` passes (CI runs it on all three OSes).
- [x] **T8 — Release workflow artifacts.** Add `release/*.yml` and `release/*.blockmap` to the dry-run installer artifact paths in `.github/workflows/release.yml`. Leave the checksums step on installers only (AC9). **Check:** the workflow file reads as AC9, and `isInstallerName` tests still pass.
- [x] **T9 — Docs.** Write D75 in `docs/decisions.md` and the new `docs/pilot-checklist.md`. Update these:
  - `docs/releasing.md`;
  - the PRD Updates row note;
  - `CHANGELOG.md` under `## [Unreleased]`;
  - `CLAUDE.md`;
  - `README.md`;
  - the phase doc's Definition of done;
  - the progress file's follow-ups (AC10).

  **Check:** `pnpm format:check` passes, and each named doc mentions the update work.
