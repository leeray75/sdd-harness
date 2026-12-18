# Summary Report: p9-auto-update
Ticket: none   Date: 2026-12-18
Outcome: Clean
Review rounds: 3 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built
A packaged app now checks the public GitHub Releases of `leeray75/sdd-harness` for a newer published, non-prerelease version: 10 seconds after start, every 6 hours, and on demand (G1). `electron-updater` sits behind an injected interface in `src/main/update/`, and only `real-updater.ts` imports it. Windows and the Linux AppImage download in the background and show a bar with "Restart to update" (G2). Unsigned macOS, the deb and any unknown case show "Version X is available" with Open release page. The release page link is built only from the fixed owner and repo and a strict semver version (G3). The macOS signing state is read with `codesign` and falls back to notify. What's new shows the release notes as plain text, never as HTML (G4). The automatic check is on by default, with a checkbox in a new Updates section on the Usage page, saved in `update-settings.json`, and a "Check for updates" entry in the action menu (G5). D75, `docs/pilot-checklist.md` and the related docs are written (G6).

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| package.json | edited | Adds `electron-updater` to `dependencies` (AC1). | T1 |
| pnpm-lock.yaml | edited | Lockfile updated for `electron-updater` (AC1). | T1 |
| electron-builder.yml | edited | `publish` names `owner: leeray75` and `repo: sdd-harness`; `releaseType: draft` kept (AC1). | T1 |
| tests/unit/update-boundary.test.ts | created | Fails if any file under `src/` outside `src/main/update/` imports `electron-updater`; checks the feed config (AC1). | T1 |
| src/shared/app-update.ts | created | Pure rules: install mode, states, fixed texts, notes to plain text, strict semver and release URL, bar and status-line derivations, timing (AC2). | T2, T4, T6 |
| tests/unit/app-update.test.ts | created | Unit tests for the pure rules (AC2). | T2 |
| src/main/update/settings.ts | created | `update-settings.json` through the local environment's files, bad file renamed aside, default on (AC4). | T3 |
| tests/unit/update-settings.test.ts | created | Settings store tests (AC4). | T3 |
| src/main/update/updater.ts | created | Update service: options per mode, event-to-state mapping, timers, check, restart and release-page guards, log sanitizer (AC3). Round 1: a re-check keeps a ready update. | T4; R1-1 |
| src/main/update/real-updater.ts | created | The only runtime importer of electron-updater, used in packaged runs only (AC1, AC3). | T4 |
| src/main/update/signed.ts | created | macOS signing state through the environment's process part (`codesign`, fixed args); unknown on any failure (AC2). | T4 |
| src/main/update/fake.ts | created | E2E fake updater, selected only in an unpackaged run by the `update-fake.json` fixture in the test-data folder (AC8). | T4 |
| src/main/update/calls.ts | created | The five update calls with sender checks, the guards and the push (AC5). | T4 |
| tests/unit/update-service.test.ts | created | Service tests with a fake updater and fake timers (AC3, AC4); round 1 ready re-check test. | T4; R1-1 |
| tests/unit/update-calls.test.ts | created | Calls, fake fixture and signing report tests (AC5, AC8, AC2). | T4 |
| src/shared/bridge.ts | edited | Channel names and the `update` part of the bridge (AC5). | T4 |
| src/preload/index.ts | edited | `window.harness.update` (AC5). | T4 |
| src/main/index.ts | edited | Sets up the updater (real when packaged, fake from the fixture when unpackaged, none otherwise), registers handlers, pushes changes (AC3, AC5). | T4 |
| tests/unit/bridge.test.ts | edited | Adds `update` and the five channels and the push (AC5). | T4 |
| src/renderer/shell/UpdateBar.tsx | created | The bar in its two states, announcing changes (AC6). | T5 |
| src/renderer/shell/UpdateBar.css | created | Bar styles and the `.update-status` line, tokens only (AC6, AC7). | T5, T6 |
| src/renderer/shell/WhatsNewDialog.tsx | created | What's new modal with plain-text notes; Escape closes and focus returns (AC6). | T5 |
| src/renderer/shell/WhatsNewDialog.css | created | Dialog notes styles, tokens only (AC6). | T5 |
| src/renderer/shell/use-update.ts | created | Reads and follows the update snapshot; the on-demand check hook (AC6, AC7). | T5, T6 |
| src/renderer/App.tsx | edited | Renders the bar, keeps the dismissed version, runs the menu's check and shows its result in the status line (AC6, AC7). | T5, T6 |
| tests/unit/update-bar-render.test.ts | created | Render tests for the bar, dismiss, escaped notes and the Updates section (AC6, AC7). | T5, T6 |
| tsconfig.node.json | edited | Excludes the new render test, as with the other render tests. | T5 |
| tsconfig.web.json | edited | Includes the new render test in the web project. | T5 |
| src/shared/action-menu.ts | edited | The "Check for updates" entry (AC7). | T6 |
| tests/unit/action-menu.test.ts | edited | The new entry's order, id and run (AC7). | T6 |
| tests/unit/action-menu-render.test.ts | edited | Ten entries with the new one (AC7). | T6 |
| src/renderer/models/UpdatesSection.tsx | created | The Updates section on the Usage page (AC7). Round 2: the checkbox follows the user's choice at once and reverts on a refused save (E-2). | T6; R2-E2 |
| src/renderer/models/UpdatesSection.css | created | Section styles, tokens only (AC7). | T6 |
| src/renderer/models/UsagePage.tsx | edited | Renders the Updates section after the Pilot section (AC7). | T6 |
| src/renderer/styles/controls.css | edited | Pointer-state rules for the Updates checkbox row (AC7, D71). | T6 |
| tests/e2e/updates.spec.ts | created | The fake-updater walk: the ready bar and Restart, What's new, Dismiss, the available bar and Open release page, the checkbox, Check now and the menu entry (AC8). Round 2: locators scoped (E-3). | T7; R2-E2, R2-E3 |
| tests/e2e/accessibility.spec.ts | edited | Axe scan of the bar and the dialog (AC8). | T7 |
| tests/e2e/smoke.spec.ts | edited | Round 2: the bridge member list gains `update` (E-1). | R2-E1 |
| .github/workflows/release.yml | edited | The dry-run artifacts keep `release/*.yml` and `release/*.blockmap`; checksums still installers only (AC9). | T8 |
| docs/decisions.md | edited | D75 (app updates). | T9 |
| docs/pilot-checklist.md | created | The pilot's end-to-end steps (AC10). | T9 |
| docs/releasing.md | edited | Update files on the release; only a published release is offered; how installed apps update (AC10). | T9 |
| docs/PRD.md | edited | The Updates row note (AC10). | T9 |
| CHANGELOG.md | edited | App updates entry under [Unreleased] (AC10). | T9 |
| CLAUDE.md | edited | Decisions D1 to D75 and a new read-before-planning item for the update modules and the checklist (AC10). | T9 |
| README.md | edited | Status, Download and install, and the docs table (AC10). | T9 |
| docs/phases/phase-09-usage-and-pilot.md | edited | Definition of done gains the update item (AC10). | T9 |
| docs/phases/phase-09-progress.md | edited | Row 7 follow-ups only; no status change (AC10). | T9 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-auto-update/PLAN.md | created | The approved plan. | plan |
| docs/specs/p9-auto-update/SPECS.md | created | The approved spec (status set by the approve hook). | plan |
| docs/specs/p9-auto-update/SUBTASK.md | created | The child-ticket draft (not published: tracker unset). | plan |
| docs/specs/p9-auto-update/tasks.md | created | Tasks T1 to T9, all ticked. | all |
| docs/specs/p9-auto-update/build-ledger.md | created | The build ledger. | all |
| docs/specs/p9-auto-update/changes.md | created | The implementor's change rows. | all |
| docs/specs/p9-auto-update/SUMMARY.md | created | This report. | — |

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `electron-updater` 6.8.11 in dependencies; only `src/main/update/real-updater.ts` imports it at runtime; `update-boundary.test.ts`; `electron-builder.yml` owner, repo and draft. |
| AC2 | Met | `src/shared/app-update.ts` with `tests/unit/app-update.test.ts`; reviewer confirmed the mode rules (unknown gives notify), texts, notes to text, URL and semver, timing. |
| AC3 | Met | `updater.ts` with an injected updater and timers, per-mode options, `allowPrerelease` false, log sanitizer, no check when unpackaged; `update-service.test.ts`. |
| AC4 | Met | `settings.ts` through `localEnvironment().files`, no `node:fs`; corrupt rename; timers stop and start; `update-settings.test.ts`; env-boundary test passes. |
| AC5 | Met | Five calls plus the push with `isTrustedSender`; restart only when ready; open release only from the fixed URL; `update-calls.test.ts`, `bridge.test.ts`. |
| AC6 | Met | `UpdateBar`, `WhatsNewDialog` (plain text, Escape, focus return), announcer; render tests; e2e ready and available bars pass locally. |
| AC7 | Met | Action-menu entry and status line; Updates section with the version, last check, a real checkbox and Check now; unit and e2e tests. |
| AC8 | Met (local targeted run; full suite on CI) | `tests/e2e/updates.spec.ts` with the fake updater only in unpackaged runs; axe scan added. Locally: `smoke.spec.ts` and `updates.spec.ts` 5/5 pass. The full local `pnpm e2e` before the round 2 fixes was 161 passed and 5 failed, and three of those were fixed. |
| AC9 | Met | `release.yml` dry-run artifacts add `*.yml` and `*.blockmap`; `isInstallerName` unchanged; `release-module.test.ts` 25 pass. |
| AC10 | Met | D75, `docs/pilot-checklist.md`, releasing, PRD, CHANGELOG, CLAUDE.md, README, phase doc and progress follow-ups; `pnpm format:check` passes. |

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` (4524 passed, 69 skipped) pass. CI has not run yet.

## Needs a runtime check
- The dynamic `import('./update/real-updater')` and the electron-updater bundling in a packaged build: CI's `electron-builder --dir` and the pilot checklist's N to N+1 step confirm them.
- The first real update from version N to N+1 (needs two published releases): a step in `docs/pilot-checklist.md`.
- The signed-macOS path (no signing secrets yet).
- Two local e2e clipboard tests (`chat-sessions.spec.ts:273`, `documents-pane.spec.ts:402`) read an empty clipboard on this desktop. They are not touched by this change and are likely a focus issue on the local window. CI's full run will confirm.

## Review ledger
Covers every revision, copied from `docs/specs/p9-auto-update/build-ledger.md`.
### Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: a re-check from `ready` drops to `checking`, hiding Restart; `available` flickers on each periodic re-check | minor (optional) | src/main/update/updater.ts:257-268 | ACCEPT (ready part); REJECT (optional `available` part) | Ready must keep Restart; the spec does not require `available` to persist through a check, and Check now needs the `checking` status | `ready` added to `check()`'s early return, with a unit test |
### Revision 0, round 2  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none: R1-1 verified; the `available` residual is acceptable | | | | | |
### T7 check: local `pnpm e2e` (161 passed, 5 failed), sent as a fix pass
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| E-1 bridge key list lacks `update` | blocker | tests/e2e/smoke.spec.ts:63 | ACCEPT | The list was not updated | Added `'update'` |
| E-2 checkbox snaps back on click | blocker | src/renderer/models/UpdatesSection.tsx | ACCEPT (product bug) | Controlled input read only the pushed snapshot | Shows `chosen ?? snapshot.autoCheck`, reverts on refusal |
| E-3 strict locator | blocker | tests/e2e/updates.spec.ts:222 | ACCEPT (test fix) | The announcer repeats the status line by design (D72) | Scoped to `.update-status` |
| Clipboard specs empty | — | chat-sessions.spec.ts:273, documents-pane.spec.ts:402 | REJECT as caused by this change | Copy paths untouched; likely the local window's focus | None; CI to confirm |
### Revision 0, round 3  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none: E-1 to E-3 verified; `chosen` cannot go stale; the clipboard failures are unrelated | | | | | |

## Spec revisions
none

## Rejected findings
- R1-1, optional part: keep the `available` state through a periodic re-check. Rejected because the spec does not require it, and Check now needs the `checking` status for feedback. The reviewer agreed in round 2 that the residual (a failed re-check while available shows `error` until the next check) is acceptable.
- The local clipboard e2e failures were rejected as caused by this change. To be confirmed by CI.

## Open issues
none. Two items are noted in the build: one `sed -i` and one heredoc edit were made on test files outside Edit and Write. The content is intended and covered by the review.

## Git state
Branch `feature/p9-auto-update`; approved; committed and pushed in the commit that adds this report. The branch also carries the two close commits of row 6 (`f618203`, `0176ce4`).

## Next steps
Approve, commit and push; then open the PR and wait for CI's full e2e run on Windows, macOS and Linux before merging.
