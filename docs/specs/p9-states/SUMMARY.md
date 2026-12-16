# Summary Report: p9-states

Ticket: none Date: 2026-12-16
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

Every live control now reacts to the pointer by the rules of section 9, and a disabled one does not. A first load shows still skeleton bars after 200 ms and never an empty text. Projects and the Workspace tell "not read yet", "failed" and "read" apart, so "No projects yet" shows only when it is true.

Buttons that start work show a spinner and can't be started twice. Projects and the Workspace share one No projects card, and Builds has the Workspace's red banner with Reconnect. A document tab pulses once with its whole ring visible.

The scroll bars are dark, the Workspace fills its column, the bars above the pages line up with the page, and the budget word is "Near the limit". D71 records the defaults.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/renderer/styles/base.css | edited | Dark colour scheme and scroll bar colours | T1 |
| src/renderer/styles/controls.css | created | The hover and pressed rules of every control without one of its own | T7 |
| src/renderer/main.tsx | edited | Loads `controls.css` | T7 |
| src/renderer/App.tsx | edited | Builds gets its own main class, for the bars' edges | T1 |
| src/renderer/shell/Shell.css | edited | The Workspace's no-padding rule applies; the bars' margins | T1 |
| src/renderer/shell/UsageWarningBar.css | edited | The budget bar's margins | T1 |
| src/renderer/shell/NavRail.css | edited | Hover rule moved to `controls.css` | T7 |
| src/renderer/titlebar.css | edited | Hover rules moved to `controls.css` | T7 |
| src/renderer/Gallery.tsx | edited | The new States section | T10 |
| src/renderer/Gallery.css | edited | Its styles | T10 |
| src/renderer/components/Button.tsx | edited | The `busy` prop | T3 |
| src/renderer/components/Button.css | edited | The spinner; no hover or press while busy | T3, T7 |
| src/renderer/components/Skeleton.tsx | created | The skeleton | T2 |
| src/renderer/components/Skeleton.css | created | Its shapes and the 200 ms wait | T2 |
| src/renderer/components/NoProjectsCard.tsx | created | The shared No projects card | T4 |
| src/renderer/components/NoProjectsCard.css | created | Its styles | T4 |
| src/renderer/components/UnreachableBanner.tsx | created | The shared red banner with Reconnect | T4 |
| src/renderer/components/UnreachableBanner.css | created | Its styles | T4 |
| src/renderer/components/LoadFailed.tsx | created | The failed line with Try again | T5 |
| src/renderer/components/LoadFailed.css | created | Its styles | T5 |
| src/renderer/projects/ProjectsScreen.tsx | edited | The three load states, the shared card | T4, T5 |
| src/renderer/projects/ProjectsScreen.css | edited | Parts moved out; the page no longer pulls over a bar | T1, T4, T5 |
| src/renderer/projects/ProjectCard.tsx | edited | Busy Reconnect that always ends | T3 |
| src/renderer/projects/ProjectMenu.css | edited | Hover rules moved to `controls.css` | T7 |
| src/renderer/projects/view.ts | edited | Filter labels with no count; the "The action failed." text | T5 |
| src/renderer/projects/add/FolderStep.tsx | edited | Busy Check again | T3 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Load states of the projects and the chat, the shared banner, busy Reconnect | T4, T5, T6 |
| src/renderer/workspace/ProjectlessMain.tsx | created | The main column with no project: skeleton, failed line or card | T5 |
| src/renderer/workspace/Sidebar.tsx | edited | Skeleton rows; "No projects yet" only after a good read | T3, T5 |
| src/renderer/workspace/ProjectSwitcher.tsx | edited | Busy Reconnect | T3 |
| src/renderer/workspace/Workspace.css | edited | No forced height; parts and hover rules moved out | T1, T4, T7 |
| src/renderer/workspace/ChatView.tsx | edited | Skeleton, and the failed read with Try again | T6 |
| src/renderer/workspace/DocumentsPane.tsx | edited | Skeleton and a blank head before the first read; the pulse's time | T6, T8 |
| src/renderer/workspace/DocumentsPane.css | edited | One pulse, with room for its ring | T8 |
| src/renderer/workspace/StartScreen.tsx | edited | Three skeletons; busy Refresh | T3, T6 |
| src/renderer/workspace/StartScreen.css | edited | Hover rule moved to `controls.css` | T7 |
| src/renderer/builds/BuildsPage.tsx | edited | Skeleton, red banner with Reconnect, the other failed reads' text | T4, T6 |
| src/renderer/builds/BuildsPage.css | edited | Fills the space under a bar with no extra scroll bar | T1 |
| src/renderer/builds/ActivityLog.css | edited | Hover rule moved to `controls.css` | T7 |
| src/renderer/models/ModelsPage.tsx | edited | Skeleton | T6 |
| src/renderer/models/ModelsPage.css | edited | An unused rule removed | T6 |
| src/renderer/models/UsagePage.tsx | edited | Skeleton | T6 |
| src/renderer/models/TestAssign.tsx | edited | Skeleton; busy Test | T3, T6 |
| src/renderer/models/AddServerWizard.tsx | edited | Busy Test connection | T3 |
| src/renderer/models/AddProviderDialog.tsx | edited | Busy Test connection | T3 |
| src/shared/projects-load.ts | created | The three load states, as pure functions | T5 |
| src/shared/builds-reconnect.ts | created | When Builds shows the banner, and what a Reconnect leads to | T4 |
| src/shared/documents-pane.ts | edited | When the pane is loading, and its text | T6 |
| src/shared/usage-page.ts | edited | "Near the limit" | T9 |
| tests/e2e/states.spec.ts | created | The walks and captures of AC13 | T11 |
| tests/e2e/projects-screen.spec.ts | edited | A locator limited to the Projects page | T11 |
| tests/e2e/usage-budgets.spec.ts | edited | The level word | T9 |
| tests/unit/states-layout-css.test.ts | created | AC10, the rule order, the bars' margins | T1 |
| tests/unit/skeleton.test.ts | created | AC5 | T2 |
| tests/unit/skeleton-css.test.ts | created | AC5 | T2 |
| tests/unit/button-busy.test.ts | created | AC6 | T3 |
| tests/unit/button-busy-css.test.ts | created | AC6, and each place of G5 | T3 |
| tests/unit/shared-card-banner-render.test.ts | created | AC7, AC8 | T4 |
| tests/unit/builds-reconnect.test.ts | created | AC8 | T4 |
| tests/unit/projects-load-render.test.ts | created | AC3 | T5 |
| tests/unit/first-loads-render.test.ts | created | AC4 | T6 |
| tests/unit/control-states.test.ts | created | AC1 | T7 |
| tests/unit/selected-states-css.test.ts | created | AC2 | T7 |
| tests/unit/documents-pulse-css.test.ts | created | AC9 | T8 |
| tests/unit/gallery-states-render.test.ts | created | The gallery's new parts | T10 |
| tests/unit/builds-page-render.test.ts | edited | Expects the banner | T4 |
| tests/unit/usage-page.test.ts | edited | The level word; 99% | T9 |
| tests/unit/usage-page-render.test.ts | edited | The level word | T9 |
| tsconfig.web.json, tsconfig.node.json | edited | The new render tests belong to the web side | T3 to T6, T10 |
| CHANGELOG.md | edited | Entries under Unreleased | T13 |
| CLAUDE.md | edited | D1 to D71 and the new files | T13 |
| docs/decisions.md | edited | D71 | T13 |
| docs/design-notes.md | edited | Sections 6 and 9; the level word | T13 |
| docs/PRD.md | edited | What is built; the level word | T13 |
| docs/phases/phase-09-progress.md | edited | D71; the row 3 notes settled; one note for row 4 | T13 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-states/PLAN.md | created | The approved plan | planning |
| docs/specs/p9-states/SPECS.md | created | The approved spec, revision 1 | planning |
| docs/specs/p9-states/SUBTASK.md | created | The ticket draft (not published) | planning |
| docs/specs/p9-states/tasks.md | created | The tasks, all ticked | all |
| docs/specs/p9-states/build-ledger.md | created | The build's ledger | build |
| docs/specs/p9-states/changes.md | created | The implementor's notes per file | build |
| docs/specs/p9-states/SUMMARY.md | created | This report | build |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | met | `control-states.test.ts` |
| AC2 | met | `control-states.test.ts`, `selected-states-css.test.ts`, and the pointer walk in `states.spec.ts` |
| AC3 | met | `projects-load-render.test.ts` |
| AC4 | met | `first-loads-render.test.ts` |
| AC5 | met | `skeleton.test.ts`, `skeleton-css.test.ts`; the bars' opacity was also measured in the running app (0 before 200 ms, then 1) |
| AC6 | met | `button-busy.test.ts`, `button-busy-css.test.ts` |
| AC7 | met | `shared-card-banner-render.test.ts` and the no projects walk |
| AC8 | met | The unreachable walk covers the banner and a refused Reconnect. A good Reconnect is covered by `builds-reconnect.test.ts` only, not by a run against a real server |
| AC9 | met | `documents-pulse-css.test.ts` |
| AC10 | met | `states-layout-css.test.ts`, and dark scroll bars in the captures |
| AC11 | met | The two layout walks in `states.spec.ts` |
| AC12 | met | `usage-page.test.ts`; the old word is left in D70, closed specs, and the D71 and changelog lines that say it was replaced |
| AC13 | met here, CI to come | `states.spec.ts` passes and the captures were looked at. CI on the three systems runs with the pull request |
| AC14 | met | The docs in the table above |
| AC15 | met | All four commands pass: 227 test files, 4226 passed, 69 skipped |

**Last full e2e run on this computer:** 126 passed, 2 skipped, 2 failed. The two failures are the copy to clipboard tests (`chat-sessions.spec.ts:231`, `documents-pane.spec.ts:361`). The screen was locked during the runs, and Windows then refuses the clipboard. This work did not change the copy code. CI shows whether they pass.

## Needs a runtime check

- A good Reconnect against a real server: the banner goes and the build shows again.
- The pulse of a tab that turns amber, by eye. It lasts 0.6 s.
- The two clipboard tests, in CI or with the screen unlocked.

## Review ledger

Covers every revision, copied from `docs/specs/p9-states/build-ledger.md`.

### Before round 1 (found by the orchestrator in the e2e runs and the captures)

Fixed before the first review: pointer rules that took the red from the offline Models button, the fill from selected cards and the look of the open tab, and that changed disabled rows; menu items with no visible hover; 34 px above the bars in place of 12; a needless scroll bar on Builds with a bar above it; "Nothing yet" in the documents pane during its first read; and wrong locators and waits in the new tests.

### Revision 1, round 1 (ISSUES: 3 minor)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 the selected switcher option has no hover or press look | minor | `src/renderer/styles/controls.css:196` | ACCEPT | It had no rule of its own | Rules and a check added |
| R1-2 the chat can show "No messages yet." before the session list is read | minor | `src/renderer/workspace/WorkspaceScreen.tsx:360` | ACCEPT | No session is known until the list is read | It now counts as loading |
| R1-3 Reconnect stays busy for good if its call rejects | minor | `src/renderer/builds/BuildsPage.tsx:433`, and the same in `WorkspaceScreen.tsx` and `ProjectCard.tsx` | ACCEPT | The call can reject | The flag always clears, and "The action failed." shows |
| L1 (orchestrator) a blank facts row stays in the documents pane | minor | `src/renderer/workspace/DocumentsPane.tsx` | ACCEPT | The placeholder rows shared a key | Keys by position |
| L2 (orchestrator) Builds says "No build yet" for a feature it could not read | minor | `src/renderer/builds/BuildsPage.tsx` | ACCEPT | A failed read is not a missing build | Only the banner or the failed line shows |

### Revision 1, round 2 (PASS)

No findings. One optional note, a doubled comment in `src/renderer/projects/view.ts`, was merged by the orchestrator.

## Spec revisions

- **Revision 1:** the spec gave no text for a Builds read that fails with no reason. The user chose to revise it. The text is "The build could not be read." (G7, AC8).

## Rejected findings

none

## Open issues

none in this work. Two notes:

- The Builds page's side panel floats inside the page's padding, where the design draws it at full height. It is from before this work and is written down for row 4.
- `next-bar.spec.ts` failed once for timing in one full run and once by a worker crash (code 3221226505) in another. It passed when run again and in the last full run. The same crash code was seen in a unit test file in earlier work.

## Git state

Branch `feature/p9-states`; approved; committed and pushed in the commit that adds this report.

## Next steps

Merge the pull request once CI is green on every job, then close the spec.
