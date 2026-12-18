---
status: approved
ticket:
---

# p9-auto-update

## Problem

The PRD's Updates row asks for "auto-update with release notes", and row 6 (D74) now builds installers into GitHub Releases. Today the installed app never learns that a newer version exists. A pilot user would have to watch the releases page and reinstall by hand. Unsigned macOS builds can't update in place, and a deb could only update through a password prompt, so those builds need a safe "a new version is available" path instead. The pilot also has no single list of the steps to run it end to end.

## Goals

- **G1:** A packaged app checks the public GitHub Releases of `leeray75/sdd-harness` for a newer published, non-prerelease version: at start, every 6 hours, and on demand. No token is needed.
- **G2:** Windows NSIS and the Linux AppImage download the update in the background and offer "Restart to update". The update also installs on quit.
- **G3:** macOS while unsigned, a deb, and any other Linux install say that a new version is available and open its release page. macOS updates in place by itself once its build is signed.
- **G4:** The release notes of the new version can be read in the app as plain text.
- **G5:** The automatic check is on by default and can be turned off. "Check for updates" is in the action menu.
- **G6:** A pilot checklist document lists the steps to run the pilot. The decision (D75) and the docs are recorded.

## Non-goals

- Signing any build, or updating an unsigned macOS build in place.
- Updating a deb in place (pkexec).
- A beta or prerelease channel, rollback, or delta-update tuning.
- An in-app pilot checklist.
- Publishing a release: the user publishes the draft by hand (D74).
- A real update from version N to N+1 in this build: it needs two published releases, and it is a step of the pilot checklist done after the merge.

## Acceptance criteria

- **AC1:** `electron-updater` is a dependency and only `src/main/update/` imports it. A unit test fails if any other file under `src/` imports it. `electron-builder.yml` `publish` names `owner: leeray75` and `repo: sdd-harness`, and keeps `releaseType: draft`.
- **AC2:** The pure module `src/shared/app-update.ts` has unit tests for each of these:
  - **The install mode.** It is `in-place` on Windows, on Linux when running as an AppImage, and on macOS when the app is signed. It is `notify` on unsigned macOS, a deb or any other Linux install, and whenever the signing state is unknown.
  - **The update states:** idle, checking, none, available, downloading with percent, ready, and error.
  - **The fixed texts.** These are:
    - "Version `<v>` is ready. Restart to update."
    - "Version `<v>` is available."
    - "SDD Harness is up to date (`<v>`)."
    - "Couldn't check for updates."
    - "Updates are checked in installed builds only."
  - **Notes to plain text.** Tags are stripped, entities decoded and block ends become line breaks. The text is capped at 20,000 characters. A missing or non-string value becomes "No release notes."
  - **The release page URL.** It is `https://github.com/leeray75/sdd-harness/releases/tag/v<version>`, and only for a version that passes a strict semver check. Any other version gives no URL.
  - **The timing.** The first check is 10 seconds after start, then every 6 hours.
- **AC3:** The updater wrapper `src/main/update/updater.ts` works behind an injected updater interface with injected timers, and sets these options:
  - `autoDownload` is on only in `in-place` mode.
  - `allowPrerelease` is false.
  - `autoInstallOnAppQuit` is on in `in-place` mode.

  The wrapper maps the updater's events to the AC2 states. It never logs a URL query, a header or a token. An unpackaged run never checks and reports the "installed builds only" text. Unit tests with a fake updater cover the mapping, the two modes, the disabled auto check and the unpackaged run.
- **AC4:** The settings store `src/main/update/settings.ts` keeps `update-settings.json` in app data as `{ "version": 1, "autoCheck": true }`. It goes through the local environment's files, as the other app-data stores do, and does not import `node:fs`. A missing file reads as the default. A bad file is renamed aside as `update-settings.json.corrupt-<timestamp>` and the default is used. Turning the auto check off stops the timer, and turning it on starts it. Unit tests cover these.
- **AC5:** The calls in `src/main/update/calls.ts` are:
  - `harness:update-state`;
  - `harness:update-check`;
  - `harness:update-restart`;
  - `harness:update-open-release`;
  - `harness:update-set-auto-check`;
  - the push `harness:update-changed`.

  Each call rejects an untrusted sender, as the other channels do (D46). Restart calls `quitAndInstall` only in the ready state, and refuses with a fixed text in any other state. Open release opens only the AC2 URL for the version on offer. The window reaches the calls through `window.harness.update`. Unit tests cover the sender check, the restart refusal and the open-release guard.
- **AC6:** The shell shows `UpdateBar`, styled like the usage warning bar with design tokens only, in two states:
  - **Ready:** the ready text, Restart to update, What's new and Dismiss.
  - **Available:** the available text, Open release page, What's new and Dismiss.

  Dismiss hides the bar until a newer version is offered. What's new opens a modal with the plain-text notes in a scroll area, focus trapped, and Escape closing it. No HTML from the notes is ever rendered. Each state change goes through the polite announcer (D72).
- **AC7:** The action menu has a "Check for updates" entry, and its result shows in the status line. The Usage page has an "Updates" section with these items:
  - the current version;
  - the time of the last check, or "Not checked yet";
  - a real checkbox labelled "Check for updates automatically";
  - a Check now button.
- **AC8:** The e2e suite runs the app with a fake updater, selected only in an unpackaged run through the test-data path, so no test reaches GitHub. It checks:
  - the ready bar and Restart;
  - the available bar and Open release page;
  - the What's new dialog;
  - the Updates section's checkbox;
  - the action-menu entry.

  The axe scan (`tests/e2e/accessibility.spec.ts`) covers the bar and the dialog with no violations.
- **AC9:** The release workflow's dry-run artifacts also keep `release/*.yml` and `release/*.blockmap`, so a dry run shows the update files. `SHA256SUMS.txt` still lists installers only.
- **AC10:** These docs are updated in the same change:
  - D75 in `docs/decisions.md`.
  - The new `docs/pilot-checklist.md`, with these steps:
    - cut a release;
    - check `SHA256SUMS.txt`;
    - install and first run on each OS, including opening an unsigned build;
    - take the two-week baseline (`docs/pilot-metrics.md`);
    - update from N to N+1 on Windows and AppImage;
    - check that macOS and the deb show "available";
    - export the metrics report.
  - `docs/releasing.md`: the update files on the release, and that only a published release is seen by installed apps.
  - The PRD Updates row note.
  - `CHANGELOG.md` under `## [Unreleased]`.
  - `CLAUDE.md`: the read-before-planning list names D75, the update modules and the checklist.
  - `README.md`: updates.
  - The phase doc's Definition of done.
  - The progress file's follow-ups.

## Open questions

- None.
