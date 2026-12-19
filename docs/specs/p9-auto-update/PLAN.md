# Plan: p9-auto-update

Ticket: none (Phase 9 row 7, planned without a ticket)
Status: approved
Date: 2026-12-18

## Objective

The packaged app checks the public GitHub Releases of `leeray75/sdd-harness` for a newer published version, and shows its release notes. Builds that can update themselves download in the background and offer "Restart to update". Today those are Windows NSIS and the Linux AppImage. Unsigned macOS and the deb can't update in place, so they only say that a new version is available and open its release page. The check is on by default, with a switch to turn it off and a "Check for updates" entry in the action menu. A pilot checklist document lists the steps to run the pilot end to end. This answers the PRD NFR row "Updates: auto-update with release notes" and finishes the "Signed builds and auto-update" scope of the phase. It is recorded as D75.

## Scope

- **In:**
  - **Dependency:** `electron-updater` (electron-builder's updater). Only `src/main/update/` imports it.
  - **Feed config:** `electron-builder.yml` `publish` gets an explicit `owner: leeray75` and `repo: sdd-harness`. The packaged `app-update.yml` and the release page link then don't depend on the git remote. The release workflow already uploads `latest.yml`, `latest-mac.yml`, `latest-linux.yml` and the blockmaps with `--publish always`. The plan checks this, and the dry-run artifacts keep the update files too, so the next dry run shows them. `SHA256SUMS.txt` stays installers only.
  - **Pure rules, `src/shared/app-update.ts`:**
    - **Install mode** from the platform facts: `in-place` for Windows, and for Linux when running as an AppImage (`APPIMAGE` set). `notify` for macOS while the build is unsigned, and for a deb or any other Linux install. "Signed" is read from the packaged app at runtime: on macOS, the app's code signature is present and has a team id. When the macOS secrets are set later, macOS becomes `in-place` with no code change.
    - **The update states:** idle, checking, none, available (notify), downloading (with percent), ready (in-place), error.
    - **The fixed texts.** Bar for ready: "Version `<v>` is ready. Restart to update." Bar for available: "Version `<v>` is available." Error line: "Couldn't check for updates." Up-to-date line: "SDD Harness is up to date (`<v>`)."
    - **Release notes:** the HTML GitHub returns becomes plain text. Tags are stripped, entities decoded, block ends become line breaks, and the text is capped at 20,000 characters. No HTML is ever rendered. The notes come from the network, so they are data, never instructions.
    - **The release page URL:** built only from the fixed owner/repo and a version that passes a strict semver check (`https://github.com/leeray75/sdd-harness/releases/tag/v<version>`). Nothing else is ever opened.
    - **Check interval:** at start (after a 10-second delay) and every 6 hours while the app runs.
  - **Main, `src/main/update/`:**
    - `updater.ts` wraps `autoUpdater` behind an injected interface so tests use a fake. It sets `autoDownload` per install mode, leaves `allowPrerelease` false (only published, non-prerelease releases; drafts are never seen) and turns on `autoInstallOnAppQuit` for in-place. Its logger goes to the app's own log without any URL query or header.
    - `settings.ts` keeps `update-settings.json` in app data (`{ version: 1, autoCheck: true }`) through the local environment's files, as the usage settings do. A bad file is renamed aside and the default is used.
    - `calls.ts` holds the calls `harness:update-state`, `harness:update-check`, `harness:update-restart`, `harness:update-open-release` and `harness:update-set-auto-check`, plus the push `harness:update-changed`. Each checks the sender as the other channels do (D46). Restart calls `quitAndInstall` only in the ready state. Open release opens only the URL the pure rule builds.
    - An unpackaged run never checks; its state is idle with the reason "Updates are checked in installed builds only". E2E points the app at a fake updater through the existing test-data path, so no test reaches GitHub.
  - **Window:**
    - `src/renderer/shell/UpdateBar.tsx` is a slim bar in the shell, styled like the usage warning bar: the text, then Restart to update (in place) or Open release page (notify), then What's new, then Dismiss. Dismiss hides it until the next version. Status changes go through the announcer (D72).
    - The What's new dialog is a modal like the existing ones, with the plain-text notes in a scroll area and focus trapped.
    - The action menu gets the "Check for updates" entry. Its result shows in the status line.
    - The Usage page gets a small "Updates" section, near the Pilot section, with the current version, the last check time, "Check for updates automatically" (a real checkbox) and Check now.
  - **Docs:** D75 (`docs/decisions.md`); new `docs/pilot-checklist.md` (cut a release, check `SHA256SUMS.txt`, install and first run on each OS, open an unsigned build, take the two-week baseline (`docs/pilot-metrics.md`), check that the update from N to N+1 works on Windows and AppImage and that macOS and deb show "available", export the metrics report); `docs/releasing.md` (the update files on the release, and that publishing the draft is what makes installed apps see the update); the PRD Updates row note; CHANGELOG; CLAUDE.md (read-before-planning list: D75 and the update modules); README (updates); the phase doc's Definition of done; the progress file's follow-ups.
- **Out:**
  - Signing anything, or updating unsigned macOS in place.
  - Updating the deb in place (pkexec).
  - Delta-update tuning.
  - A beta or prerelease channel.
  - Rolling back an update.
  - An in-app pilot checklist.
  - Publishing a release (the user does that by hand).
  - The real N to N+1 run, which needs two published releases. It is a step in the pilot checklist, done by the user after merge.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, base | `p9-auto-update`, branch `feature/p9-auto-update` from `main` (carries the two unpushed close commits of row 6) | — |
| Update flow (user) | Check at start and every 6 hours, download in the background, bar "Version X is ready" with Restart to update and What's new; installs on quit if not restarted | Ask before download; manual check only |
| Which builds update in place (user) | Windows NSIS and Linux AppImage in place; macOS (while unsigned) and deb notify only, with a button that opens the release page; macOS turns in-place by itself once signed | Also deb in place through pkexec |
| Opt-out (user) | On by default, with a "Check for updates automatically" switch saved in app data, plus "Check for updates" in the action menu | Always on |
| Pilot checklist (user) | A document, `docs/pilot-checklist.md` | The document plus an in-app list |
| Feed (default) | Public GitHub Releases, no token in the app (the progress file's row 7 note); only published, non-prerelease releases | A custom feed server |
| Release notes rendering (default) | Plain text from the release body's HTML, capped, never rendered as HTML | Render the HTML; a Markdown subset |
| Where the switch lives (default) | A small "Updates" section on the Usage page, beside the Pilot section (the app has no settings page) | A new settings page |
| Owner/repo (default) | Set explicitly in `electron-builder.yml` `publish` and one shared constant | Inferred from the git remote |
| How it is tested (default) | Unit tests for the pure rules, the settings store and the calls with a fake updater; an e2e test of the bar and the dialog with a fake updater; no test reaches GitHub. The real N to N+1 update is a pilot-checklist step | A live update test in CI |

## Approach

1. **The pure module**, `src/shared/app-update.ts`: the install mode, the states, the texts, notes to plain text, the release URL and semver check, the interval. Unit tests.
2. **The settings store**, `src/main/update/settings.ts`, with unit tests (bad file, default, save).
3. **The updater wrapper** and the calls, `src/main/update/updater.ts` and `calls.ts`, behind an injected updater, with the timers injected. Wired in `src/main/index.ts` for packaged runs only, and to a fake in e2e. Unit tests with a fake.
4. **Preload and bridge:** `window.harness.update`.
5. **Window:** `UpdateBar`, the What's new dialog, the action menu entry (`src/shared/action-menu.ts`), and the Updates section on `UsagePage.tsx`. Component and e2e tests, including the axe scan for the new dialog and bar.
6. **Config:** `electron-builder.yml` owner/repo. The release workflow's dry-run artifact paths include `*.yml` and `*.blockmap`, so the next dry run shows the update files.
7. **Docs** as listed in Scope.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| No updater exists yet | `grep -rn "autoUpdater\|electron-updater" src` finds nothing; `package.json` has no `electron-updater` |
| Releases publish to GitHub as drafts with `--publish always` on a tag | `electron-builder.yml` `publish: provider: github, releaseType: draft`; `release.yml` passes `--publish "$PUBLISH"` |
| The macOS zip exists for macOS updates | `electron-builder.yml` mac targets dmg and zip, arm64 and x64 |
| `SHA256SUMS.txt` already leaves out update files | `scripts/release/release.ts:105` `isInstallerName`: "the blockmap and update files are not installers" |
| The dry-run artifacts hold installers only | `release.yml` upload paths list `release/*.exe` … `release/*.deb` |
| No `repository` field to infer owner/repo from | `package.json` has no `repository` or `homepage` |
| The action menu and Usage page are the places to extend | `src/shared/action-menu.ts` (entries incl. `export-pilot-report`); `UsagePage.tsx:468` renders `PilotSection` |
| Unsigned macOS can't update in place | D74 consequences; progress file row 6 follow-up |
| The app's external opener exists | `src/main/index.ts:1356` `openExternal: (url) => shell.openExternal(url)` |

## Risks

- **electron-updater may not report the HTML release notes the same way on every provider path.** The notes rule treats a missing value or a list as "No release notes"; a unit test covers both.
- **The real update is not testable in CI.** The fake updater covers the app's side. The first real update is a pilot-checklist step, and its result goes in the progress file.
- **Detecting a signed macOS build at runtime could be wrong.** If it is unsure, the rule falls back to notify, which is always safe. It is unit tested with both inputs.
- **Squirrel.Mac refuses an unsigned zip.** Notify mode never asks it to download, so it never fails.
- **The window bundle must not import `electron-updater`.** The env-boundary test style can check that only `src/main/update/` imports it.

## Open questions

None.
