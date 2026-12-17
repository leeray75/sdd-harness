# Summary Report: p9-accessibility

Ticket: none Date: 2026-12-17
Outcome: Clean
Review rounds: 3 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The accessibility gaps against section 10 of the design notes and WCAG 2.2 AA are closed. Every control shows its focus, and a page change no longer loses it. Ctrl/Cmd+K opens an action menu over any page, and no shortcut acts behind a dialog. The bars and status lines are read through one announcer that is always on the page, and the Activity log and the chat read only what is new. The last spinner stops under reduced motion, every field has an edge of at least 3:1, and the Builds side panel is full height, as the design draws it. An axe-core scan of the pages and dialogs is now part of the e2e suite.

## Files changed

`changes.md` has the reason for every file. Here they are grouped. It was compared with git: the only row git does not show is `src/renderer/shell/Announcer.tsx`, which was created and removed in this build.

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| `src/shared/action-menu.ts`, `src/renderer/shell/ActionMenu.tsx`, `ActionMenu.css`, `modal-open.ts` | created | The action menu, its entries and filter, and the rule for open dialogs | T6, T7 |
| `src/renderer/shell/announcer.ts`, `AnnouncerRegion.tsx`, `StatusLine.tsx` | created | The one polite region, its queue, and the visible line that uses it | T4 |
| `src/renderer/App.tsx` | edited | The focus after a page change, the menu and its shortcut, the announcer | T2, T4, T7, T9 |
| `src/renderer/shell/{NoProvidersBanner,UsageWarningBar}.tsx`, `src/renderer/components/Skeleton.tsx`, `src/renderer/workspace/{WorkspaceScreen,DocumentsPane,ShippedCard}.tsx`, `src/renderer/models/{AddServerWizard,AddProviderDialog}.tsx`, `src/renderer/projects/add/ServerDialog.tsx` | edited | Their messages go through the announcer or the dialog's own region | T4, T8 |
| `src/renderer/builds/{ActivityLog,BuildsPage}.tsx`, `src/renderer/workspace/ChatView.tsx` | edited | The logs read only what is new; the chat can be scrolled with the keyboard | T4, T5, T8 |
| `src/renderer/workspace/DocReader.tsx`, `src/renderer/projects/{TrackerDialog,ProjectMenu}.tsx` | edited | The scan's findings about names and references | T8 |
| `src/renderer/builds/BuildsPage.css`, `src/renderer/shell/Shell.css` | edited | The side panel at full height, the bars at 28 px, the main area's ring | T2, T9 |
| `src/renderer/styles/{tokens,controls}.css`, `src/shared/tokens.ts`, and the CSS files of the fields (`AddProject`, `AddServerWizard`, `Dialog`, `UsagePage`, `ChatBlocks`, `ReviewResultCard`, `StartScreen`, `Workspace`, `Chat`) | edited | `border/field`, its hover, the two focus rings, the still spinner | T1, T2, T3 |
| `package.json`, `pnpm-lock.yaml`, `tsconfig.node.json`, `tsconfig.web.json` | edited | `axe-core` as a dev dependency; the new render tests | T7, T10 |
| `tests/e2e/accessibility.spec.ts` and 12 unit test files | created | The scan, the focus, the menu, the announcer, the logs, motion, contrast and layout | T1 to T10 |
| 5 e2e and 7 unit test files | edited | They read the new roles, borders and insets | T1 to T10 |
| `docs/accessibility-checks.md` | created | The steps for a person with a screen reader | T12 |
| `docs/decisions.md`, `docs/design-notes.md`, `CHANGELOG.md`, `CLAUDE.md`, `README.md`, `docs/phases/phase-05-progress.md`, `docs/phases/phase-09-progress.md` | edited | D72 and every doc the work made stale | T12 |

Workflow files (group 2): `PLAN.md`, `SPECS.md`, `SUBTASK.md`, `tasks.md`, `build-ledger.md`, `changes.md` and this report, all created in `docs/specs/p9-accessibility/`.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | met | `focus-ring.test.ts`; the e2e reads both rings; captures |
| AC2 | met | e2e: rail and sidebar with the keyboard |
| AC3 | met | `action-menu.test.ts`, `action-menu-render.test.ts`; the e2e's keyboard walk |
| AC4 | met | e2e: behind a dialog and behind the reader |
| AC5 | met | `announcer.test.ts` and the render tests; e2e for both bars, from an empty region |
| AC6 | met | `log-regions.test.ts`; e2e for the Activity log and the chat's list |
| AC7 | met | `reduced-motion.test.ts`; e2e during a build and during a reply, with a check without reduced motion that shows the test can fail |
| AC8 | met | `field-border.test.ts`, `tokens.test.ts` |
| AC9 | met | `accessibility.spec.ts`: no violation on the pages and dialogs it names |
| AC10 | met | e2e measures with no bar, with a bar, and at 1024 by 680; `builds-side-panel-css.test.ts` |
| AC11 | met | Seven captures looked at; Builds compared with `Build.png`. One fault found and fixed (the menu's position) |
| AC12 | met | The docs above; no living doc says the old thing |
| AC13 | met locally, CI open | Unit tests 4354 passed, 69 skipped; typecheck, lint and format clean. Local e2e on Windows: 152 passed, 2 skipped (macOS only), 2 failed (below); the two tests added after that run pass too. CI runs after the push |

## Needs a runtime check

- **A person with a screen reader.** The tests prove that each text arrives in a region that was already on the page. Nobody has listened to Narrator, NVDA or VoiceOver yet. `docs/accessibility-checks.md` has the 20 steps.
- **The two clipboard tests** (`chat-sessions.spec.ts` and `documents-pane.spec.ts` (f)) read an empty clipboard on this computer because its screen was locked during every run. They failed the same way before, on a locked screen, and passed unlocked. This change does not touch copying. CI checks them.
- Both bars shown together above Builds was not measured; one bar was.

## Review ledger

### Before round 1

The first version passed every unit test, and the run in the app found more. The full list, O1 to O13, is in `build-ledger.md`. In the app: the menu at the window's left edge, no reopening straight after Esc, messages read from a hidden page, the first line of an empty Activity log not read, a type setting that was too loose, a duplicate name, and a still pointer that took the menu's active option. In the tests: missing coverage and wrong steps. All were fixed.

### Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | `AddProviderDialog.tsx`: an empty region adds a 12 px gap | ACCEPT | The form is a flex column with a gap | The region is hidden from view |
| O14 | minor | `docs/accessibility-checks.md`, `docs/design-notes.md` | ACCEPT | Four steps did not match the code; a note was missing | Rewritten and added |
| O15 | minor | `ActionMenu.tsx`: a text selection released outside closes the menu | ACCEPT | It gives a click on the dialog | It closes only when the press also started outside |

### Revision 0, round 2 (PASS)

No findings. O15 and R1-1 were also checked in the running app.

### Revision 0, round 3 (PASS)

No findings. It covered O16: the scan left out the Projects and Workspace dialogs, so two tests were added (no app code). All 28 accessibility tests pass.

## Spec revisions

none

## Rejected findings

none

## Open issues

none. Two small differences from the spec's text: the region's file is `AnnouncerRegion.tsx`, because `Announcer.tsx` and `announcer.ts` are one name on Windows and macOS; and "Copied" in the documents pane keeps its own region, which is on the page before its text.

## Git state

approved; committed and pushed in the commit that adds this report

## Next steps

Approve, commit and push; or request changes; or not yet.
