# Changes: p9-auto-update

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| package.json | edited | Adds `electron-updater` to `dependencies` (AC1). | T1 |
| pnpm-lock.yaml | edited | Lockfile updated for `electron-updater` (AC1). | T1 |
| electron-builder.yml | edited | `publish` names `owner: leeray75` and `repo: sdd-harness`; `releaseType: draft` kept (AC1). | T1 |
| tests/unit/update-boundary.test.ts | created | Fails if any file under `src/` outside `src/main/update/` imports `electron-updater`; checks the feed config (AC1). | T1 |
| docs/specs/p9-auto-update/tasks.md | edited | Ticks T1 through T5 after their checks passed. | T1, T2, T3, T4, T5 |
| src/shared/app-update.ts | created | Pure rules: install mode, states, fixed texts, notes to plain text, strict semver and release URL, bar and status-line derivations, last-check text, timing constants (AC2). The `UpdateResult` and `UpdateStateAnswer` types were added in T4 for the bridge and the calls. | T2, T4, T6 |
| tests/unit/app-update.test.ts | created | Unit tests for the pure rules (AC2). | T2 |
| src/main/update/settings.ts | created | `update-settings.json` store through the local environment's files, bad file renamed aside, default on (AC4). | T3 |
| tests/unit/update-settings.test.ts | created | Unit tests for the settings store: default, save, refusal, save failure, bad file (AC4). | T3 |
| src/main/update/updater.ts | created | Update service behind an injected updater and timers: options per mode, event-to-state mapping, timers, check, restart and release-page guards, log sanitizer (AC3). Round 1: a re-check no longer replaces a ready update, so the Restart offer stays (AC5). | T4; R1-1, round 1 |
| src/main/update/real-updater.ts | created | Adapts electron-updater to the service's interface; the one runtime importer of electron-updater, packaged runs only (AC1, AC3). | T4 |
| src/main/update/signed.ts | created | macOS signing state through the environment's process part (`codesign`); unknown on any failure (AC2). | T4 |
| src/main/update/fake.ts | created | E2E fake updater, selected only in an unpackaged run by the `update-fake.json` fixture in the test-data folder (AC8). | T4 |
| src/main/update/calls.ts | created | The five update calls with the sender check, the restart and release-page guards, and the push (AC5). | T4 |
| tests/unit/update-service.test.ts | created | Unit tests for the service with a fake updater and fake timers (AC3, AC4). Round 1: adds a test that a re-check keeps a ready update (AC5). | T4; R1-1, round 1 |
| tests/unit/update-calls.test.ts | created | Unit tests for the calls, the fake fixture and the signing report (AC5, AC8, AC2). | T4 |
| src/shared/bridge.ts | edited | Channel names for the five calls and the push; `update` part of `HarnessBridge` (AC5). | T4 |
| src/preload/index.ts | edited | `window.harness.update` bridge (AC5). | T4 |
| src/main/index.ts | edited | Sets up the updater before the window (real in packaged, fake from the fixture in unpackaged, none otherwise), registers the handlers, pushes the change (AC3, AC5). | T4 |
| tests/unit/bridge.test.ts | edited | Adds `update` to the expected member list and a test of the five update channels and the push (AC5). | T4 |
| src/renderer/shell/UpdateBar.tsx | created | The update bar in its two states, with Restart to update or Open release page, What's new, Dismiss; announces each change of its sentence (AC6). | T5 |
| src/renderer/shell/UpdateBar.css | created | The bar's styles, styled like the usage warning bar, with tokens only (AC6). The `.update-status` line for the menu's result was added in T6. | T5, T6 |
| src/renderer/shell/WhatsNewDialog.tsx | created | What's new: a native modal with the plain-text notes in a scroll area; Escape closes it and focus returns (AC6). | T5 |
| src/renderer/shell/WhatsNewDialog.css | created | The dialog's notes area styles, tokens only (AC6). | T5 |
| src/renderer/shell/use-update.ts | created | Reads the update snapshot at start and follows each pushed change (AC6); the on-demand check hook for the menu and the Updates section (AC7). | T5, T6 |
| src/renderer/App.tsx | edited | Renders the update bar above the page, next to the usage bar, keeps the dismissed version (AC6); runs the menu's Check for updates and shows its result in the status line (AC7). | T5, T6 |
| tests/unit/update-bar-render.test.ts | created | Render tests for the bar's two states, the dismiss rule, the escaped plain-text notes, the notes of a state (AC6, AC2), and the Updates section's controls and last-check line (AC7). | T5, T6 |
| tsconfig.node.json | edited | Excludes the new render test, which imports `.tsx` components, as the other render tests are. | T5 |
| tsconfig.web.json | edited | Includes the new render test in the web project, as the other render tests are. | T5 |
| src/shared/action-menu.ts | edited | Adds the `check-updates` run and the "Check for updates" entry after Export pilot report (AC7). | T6 |
| tests/unit/action-menu.test.ts | edited | Adds the new entry to the expected order, and a test of its id, shortcut and run (AC7). | T6 |
| tests/unit/action-menu-render.test.ts | edited | Counts and lists the menu's ten entries with the new one (AC7). | T6 |
| src/renderer/models/UpdatesSection.tsx | created | The Updates section on the Usage page: version, last check, the automatic-check checkbox and Check now, with the result in a status line (AC7). Round 2: the checkbox shows the chosen value at once and reverts only if the save is refused, so it no longer snaps back until main's push (E-2). | T6; R2-E2, round 2 |
| tests/e2e/smoke.spec.ts | edited | Round 2 (E-1): the expected bridge member list gains `update`, which the bridge has carried since T3. | R2-E1, round 2 |
| src/renderer/models/UpdatesSection.css | created | The section's row and checkbox-label styles, tokens only (AC7). | T6 |
| src/renderer/models/UsagePage.tsx | edited | Renders the Updates section after the Pilot section (AC7). | T6 |
| src/renderer/styles/controls.css | edited | Adds the hover and press rules of the Updates checkbox row, which the pointer-state test requires in this file (AC7). | T6 |
| tests/e2e/updates.spec.ts | created | Round 2 (E-2, E-3): the menu-error check reads the `.update-status` line, not the announcer's copy, and the "up to date" check is scoped to the section. Passes locally with the targeted run. The fake-updater e2e walk: the ready bar with Restart, What's new as text, Dismiss, the available bar with Open release page (the address is recorded, nothing opens), the Updates checkbox, Check now and the menu entry (AC8). Its check is `pnpm e2e`, run by CI. | T7; R2-E2, R2-E3, round 2 |
| tests/e2e/accessibility.spec.ts | edited | Adds an axe scan of the update bar and the What's new dialog (AC8). Run by CI with the e2e suite. | T7 |
| .github/workflows/release.yml | edited | The dry-run artifact step keeps `release/*.yml` and `release/*.blockmap` with the installers; the checksum step still lists installers only (AC9). | T8 |
| docs/specs/p9-auto-update/tasks.md | edited | Ticks T6 and T8 after their checks passed, and T9 after the format check and the unit suite passed; T7 stays open until CI runs `pnpm e2e`. | T6, T8, T9 |
| docs/decisions.md | edited | Adds D75 (app updates), in the D74 format, with the decision, why, date, alternatives, what is left out and consequences. | T9 |
| docs/pilot-checklist.md | created | The pilot's end-to-end steps in order (release, checksums, first run on each OS, baseline, the N to N+1 update on Windows and the AppImage, the "available" check on macOS and the deb, the metrics report) (AC10). | T9 |
| docs/releasing.md | edited | Lists the update files on the release, says an update is offered only once the draft is published, adds the dry-run artifact note, and replaces the Auto-update section with how installed apps update (D75). | T9 |
| docs/PRD.md | edited | The Updates row notes what is built (D74, D75) and that signing is still to come. Prettier formatting applied to the row. | T9 |
| CHANGELOG.md | edited | Adds the App updates entry under [Unreleased] (Added). | T9 |
| CLAUDE.md | edited | Read-before-planning list: decisions now D1 to D75, and a new item 10 for D75, the update modules and the pilot checklist. | T9 |
| README.md | edited | Status paragraph, the Download and install section, and the docs table gain the update and checklist notes. Prettier formatting applied to the file. | T9 |
| docs/phases/phase-09-usage-and-pilot.md | edited | Definition of done gains the update item (D75). | T9 |
| docs/phases/phase-09-progress.md | edited | Follow-ups only: a row 7 block (the real N to N+1 update, the CI-run e2e, the macOS signing read, the release notes rule, the unpublished-draft case). Row status is not changed. | T9 |
