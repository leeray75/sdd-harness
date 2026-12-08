# Plan: Build view page and Tasks panel (p7-tasks-panel)

Ticket: (none, vibe planning)
Status: approved
Date: 2026-12-07

## Objective

Phase 7, row 1 (F5). The Builds page is a placeholder today. It becomes the detailed build screen for the feature selected in the Workspace. It has a header (Back to chat, the "<Feature> · build" title, the ticket and branch chips, and the stage stepper), a main column that rows 2 to 4 fill, and a side panel. The side panel starts with a to-do style Tasks panel drawn from tasks.md and the build ledger, in the six row states of design-notes §6. F5 requires that a task is marked done only after the reviewer confirms it, and that the current task and its worker update within 2 s.

## Scope

- **In:**
  - The Builds page in place of `PlaceholderPage`: Back to chat, the title, the ticket and branch chips, the reused `StageStepper`, a "Build ledger" button that opens the ledger in the reader, a main-column placeholder for rows 2 to 4, the side panel, and a plain empty state.
  - Navigation: See every step (the build card and the Next bar) opens the Builds page for that feature. Back to chat returns to the Workspace with that feature's chat. The rail's Builds shows the Workspace's selected feature.
  - The Tasks panel: "Tasks", "n of m done", an All / Open switch, a green progress bar, and the six row states. Ids in mono. The footnote "From tasks.md · ticks off as the reviewer confirms each task."
  - A pure derivation in `src/shared` (the task states from the tasks.md text, the ledger text and the build facts), with unit tests for every state.
  - The facts column: Rounds "n of limit" and Spec "locked · v<revision + 1>".
  - The Workspace documents pane's Tasks tab draws the same rows and states, and gains the All / Open switch.
  - Live updates within 2 s through the existing feature-docs watch and the build's change push.
  - Docs: CHANGELOG, design-notes §6 and §7 (kept differences), workflow-engine.md, CLAUDE.md, the phase doc and the progress file.
- **Out:**
  - Round cards, agent cards, the issues table, files changed and the page's Next bar (p7-rounds-agents-issues).
  - The activity log (p7-activity-log).
  - The spec-problem pause and round-limit screens, the suggested spec diff, and where proposed rows come from (p7-decision-screens). The Proposed state is built and unit-tested here, fed by an input that stays empty until row 4.
  - Elapsed and Cost in the facts column: the app neither times nor prices a build (as in the build card). Phase 8 covers cost.
  - Any engine, ledger-format or IPC change.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, repo, base branch | `p7-tasks-panel`, this repo, base `main`, branch `feature/p7-tasks-panel` | none (set by the phase plan) |
| What counts as the reviewer confirming a task | A task is done once the writer has ticked it in tasks.md, or its implementation entry listed it as completed, **and** a review round of the same revision is recorded after that entry, whatever the verdict. The round shown is that first covering round ("round n"). | Ticked plus a later PASS round only (no task ticks off until the build is clean) |
| When a row shows Issue left | When the build has ended with "Open issues remain", each task still not done is an amber "Issue left" row. Its chip is "n issues left" (n is the last review's findings), with the first open issue's text. The measured value and the limit are not recorded, so that is a kept difference. | Build only the style here and let row 4 decide which row shows it |
| What See every step does | It opens the Builds page. The page has a "Build ledger" button that opens the same reader as before. | Page only, with no ledger in the app |
| Which build the rail's Builds shows | The feature selected in the Workspace, when it has a build. Otherwise an empty state that points back to the Workspace. | A list of the project's builds to pick from |

Defaults stated, not asked:

- **Now:** the first task not done, while the ledger is running. Its line names the worker from the ledger's phase: "Writer is writing code" while implementing, "Reviewer is checking it" while reviewing.
- **Paused:** that same row while the ledger is paused. Its reason is "Paused by you" for a user pause. For a spec problem, it is the last open problem's text from the ledger's "Spec problems" section.
- **To do:** the first to-do row after Now (or the first open row when nothing is Now) says "up next".
- **All / Open:** Open hides Done rows. The choice is kept in the renderer's memory per page and is not saved.
- **"n of m done"** counts only reviewer-confirmed tasks, so it can be lower than the tasks.md tick count. The Workspace Tasks tab uses the same count.
- **The spec version** is v<revision + 1> from the ledger's `revision:` line. The lock file has no version number.

## Approach

1. **Derivation (`src/shared/build-tasks.ts`, new).** Parse the ledger's sections (`## Implementation, revision r (Mode m)` with its "Tasks completed" list, `## Revision r, round n (VERDICT)`, `## Spec problems`) and combine them with `taskRowsOf` (tasks.md) and the ledger header (`parseLedger`: state, revision, round, limit, phase, paused by, outcome). The result per row: state (`done | now | paused | issue | proposed | todo`), the id, the title, the round that confirmed it, the worker line or reason, and the "up next" flag. It also gives the count, the total and the facts. A `proposed` input (task titles) stays empty until row 4. Unit tests cover every state, the done rule (ticked but not yet reviewed is not done; a new revision's tasks wait for that revision's round), the paused reasons, Issue left, "up next" and the counts.
2. **Shared rows component.** `TasksRows.tsx` draws the six states, with the All / Open toggle group, from design-notes §6 and Build.dc.html's values. It uses tokens only, and every state carries a text chip or label (status is never colour alone). The spinner stops under `prefers-reduced-motion`.
3. **Builds page (`src/renderer/builds/BuildsPage.tsx` and its CSS, new).** It uses the header and stepper from the Workspace pieces, the main-column placeholder, the side panel with the Tasks panel and the facts, the Build ledger button that opens the reader, and the empty state. `App.tsx` replaces the Builds `PlaceholderPage`. The Workspace tells the app its selected project and feature. See every step and Back to chat switch the page.
4. **Workspace Tasks tab.** The documents pane's Tasks tab uses the same derivation and rows.
5. **Live update.** The page reads the same feature documents and listens to the same doc watch and the build-changed push as the Workspace, so a tasks.md or ledger change redraws within 2 s.
6. **Tests.** Unit tests for the derivation. e2e (with the fake model server, as in `build-start.spec.ts`): See every step opens the page; Back to chat returns; the empty state; the Done, Now and To do states, and Paused after Pause, drawn during a build; the 2 s update of Now after a tasks.md or ledger change. A 1440 by 900 capture is compared with Build.png.
7. **Docs.** CHANGELOG `## [Unreleased]`; design-notes §6 "Tasks panel" and §7 "Build run (page 2)", with a "Kept differences from the Build design (p7-tasks-panel)" list (no Elapsed or Cost, no measured value, "round n" rather than "fixed in round n"); workflow-engine.md (the derivation, where the page reads from); CLAUDE.md's reading list; the phase 7 progress file's follow-ups.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The Builds page is a placeholder today | `src/renderer/App.tsx:146` renders `<PlaceholderPage title="Builds" />` |
| The window already has the ledger text and the parsed ledger | `src/shared/bridge.ts:94-98` (`FeatureBuild.ledger`, `ledgerText`); `src/main/workflow/feature-docs.ts:110-111` |
| The ledger lists each implementation's completed tasks, then the rounds in order | `src/shared/build-docs.ts:91-105` (`- Tasks completed:`) and `:131-137` (`## Revision r, round n (VERDICT)`) |
| tasks.md rows (id, title, done) are already parsed | `src/shared/documents-pane.ts:290` `taskRowsOf` |
| The ledger header gives state, revision, round, limit, phase and paused by | `src/shared/spec-docs.ts:267-287` `LedgerFile` |
| See every step opens the ledger in the reader today | `src/renderer/workspace/WorkspaceScreen.tsx:1041`; `BuildCard.tsx:31`, `NextBar.tsx:37` |
| The rail already has a Builds page id | `src/renderer/shell/NavRail.tsx:9` (`'builds'`) |
| The Tasks rows show only done and to do today | `src/renderer/workspace/TasksRows.tsx:4-6` |
| The app does not time or price a build | design-notes §7 "Kept differences from the build design" (no time and cost line) |

## Risks

- **The writer may tick tasks.md without listing a task in its report, or the reverse.** The rule accepts either signal. Unit tests cover both.
- **A Mode 2 fix records no implementation entry.** A task ticked during a fix is confirmed by the next round, which the rule already handles; unit-tested.
- **The 2 s update on the Builds page depends on the page sharing the Workspace's watch.** If the page mounts its own reader, the e2e on the update time shows it.
- **Changing the Tasks tab's count to reviewer-confirmed tasks changes existing documents-pane e2e expectations.** Those tests are updated in the same change.

## Open questions

- (none)
