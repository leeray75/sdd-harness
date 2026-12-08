---
status: approved
ticket:
---

# p7-tasks-panel: the Build view page and its Tasks panel

## Problem

The Builds page is a placeholder (`src/renderer/App.tsx`), so the app has no detailed build screen (F5, Build.dc.html). During a build, the Workspace's Tasks tab shows only done and to-do rows, and a task counts as done as soon as the writer ticks it in `tasks.md`. F5 requires that a task is marked done only after the reviewer confirms it, and that the current task and its worker are visible and update within 2 s. See every step opens only the raw build ledger.

## Goals

- **G1:** The Builds page shows the build of the feature selected in the Workspace. Its header has Back to chat, the title "<Feature> · build", the ticket and branch chips, the stage stepper and a Build ledger button. The branch chip shows the project's current branch at every node, while the build runs too: main reads it in the feature's documents read through the git module (`src/main/git/`) and the project's environment, and the chip is left out when git gives no branch. A main column holds a placeholder for the later rows, and a side panel holds the Tasks panel and the facts. With no build, the page shows an empty state.
- **G2:** See every step (the build card and the Next bar) opens the Builds page for that feature. Back to chat returns to that feature's chat in the Workspace. The rail's Builds shows the Workspace's selected feature.
- **G3:** The Tasks panel draws every row state of design-notes §6: Done, Now, Paused, Issue left, Proposed and To do. It has "n of m done", a green progress bar, an All / Open switch and the footnote "From tasks.md · ticks off as the reviewer confirms each task." The states come from a pure derivation in `src/shared/build-tasks.ts` over the tasks.md text, the ledger text and the ledger header.
- **G4:** A task is done once (a) the writer has ticked it in tasks.md, or an implementation entry of the ledger listed it as completed, and (b) a review round of the same revision is recorded after the entry or tick that completed it. The verdict of that round does not matter. The row shows the first such round ("round n").
- **G5:** Now is the first task not done while the ledger is running. Its line names the worker from the ledger's phase: "Writer is writing code" while implementing, "Reviewer is checking it" while reviewing. Paused is that same row while the build is paused, with the reason "Paused by you" or the last open spec problem's text. Issue left is each task still not done once the build has ended with "Open issues remain". Its chip says "n issues left", where n is the number of findings in the last review, and its line gives the first open issue's text (from SUMMARY.md's open issues, which the documents read already holds, else the last review's first finding). Proposed is drawn from a list of proposed tasks, which stays empty until p7-decision-screens. To do is the rest, and the first one after Now (or the first open row when nothing is Now) says "up next".
- **G6:** The facts under the panel are Rounds "n of limit" and Spec "locked · v<revision + 1>".
- **G7:** The Workspace documents pane's Tasks tab uses the same derivation, rows and All / Open switch, so both count only reviewer-confirmed tasks.
- **G8:** The current task and its worker update within 2 s of a change to tasks.md or the ledger, through the existing feature-docs watch and the build-changed push.

## Non-goals

- Round cards, agent cards, the issues table, files changed and the page's Next bar (p7-rounds-agents-issues).
- The activity log (p7-activity-log).
- The spec-problem pause and round-limit screens, the suggested spec diff, and where proposed tasks come from (p7-decision-screens).
- Elapsed and Cost in the facts: the app does not time or price a build (phase 8 covers cost).
- The measured value against the limit on an Issue left row: the ledger does not record it.
- "fixed in round n": a finding is not tied to a task, so the row shows the round that confirmed it.
- A list of builds to pick from on the Builds page.
- Any change to the build engine, the ledger format or the IPC calls. The documents read's result gains the branch (revision 1), but no call is added or renamed.

## Acceptance criteria

- **AC1:** See every step, on the build card and on the Next bar, opens the Builds page for that feature, and Back to chat returns to the Workspace with that feature's chat selected. The rail's Builds shows the Workspace's selected feature. The page shows the title, the ticket and branch chips and the stage stepper, and the branch chip shows the current branch while the build runs (unit test of the read, and e2e). Its Build ledger button opens the ledger in the reader. With no selected feature, or a feature with no ledger, the page shows an empty state that points back to the Workspace (e2e).
- **AC2:** The Tasks panel shows "n of m done", the progress bar (a `progressbar` with its values), the All / Open switch (Open hides Done rows) and the footnote. It draws Done, Now, Paused, Issue left, Proposed and To do as design-notes §6 describes, each with its id in mono and a text chip or label for its state. The derivation has unit tests for every state. The e2e checks the states that a build with the fake model reaches: Done, Now, To do with "up next", and Paused after Pause.
- **AC3 (F5):** A task is marked done only after the reviewer confirms it. A task that is ticked in tasks.md, or listed as completed, but has no later review round of its revision is not done, in the Builds page and in the Workspace's Tasks tab. This is covered by unit tests, including a Mode 2 fix and a second revision, and by the e2e during a build.
- **AC4 (F5):** The current task and its worker update within 2 seconds of a change to tasks.md or the build ledger, on the Builds page (e2e).
- **AC5:** The Workspace's Tasks tab draws the same rows, states, count and All / Open switch as the Builds page's Tasks panel. The documents-pane tests are updated to match.
- **AC6:** The page and the panel use design tokens only (no ad-hoc hex), real `button` elements, and an All / Open switch that is a labelled toggle group with `aria-pressed`. Status is never shown by colour alone. Spinners stop under `prefers-reduced-motion`. Focus is visible on every control (WCAG 2.2 AA).
- **AC7:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass locally. `pnpm e2e` passes on CI (Windows, macOS and Linux); it is not run locally, because its windows cover the user's desktop (revision 1). A 1440 by 900 capture of the Builds page during a build is compared with Build.png, and the differences kept are listed in design-notes §7.
- **AC8 (docs):** On the feature branch, in the build:
  - a CHANGELOG.md entry under `## [Unreleased]`;
  - design-notes §6 "Tasks panel" and §7 "Build run (page 2)" updated, with a "Kept differences from the Build design (p7-tasks-panel)" list;
  - `docs/workflow-engine.md` describing the derivation and where the page reads from;
  - CLAUDE.md's reading list naming `src/shared/build-tasks.ts` and the Builds page;
  - every other doc the work makes stale (README.md, docs/PRD.md, docs/workflow.md, the phase 7 doc);
  - the phase 7 progress file's follow-ups.

## Open questions

- 2026-12-07, revision 1: the branch chip while a build runs had no source (the branch was read only at build-done and closed). Decided: main reads the current branch in every documents read, through the git module and the environment (G1, AC1). Not taken: showing the chip only at build-done and closed; removing the chip.
- 2026-12-07, revision 1: the Issue left text may come from SUMMARY.md's open issues (G5), as the implementor built it.
- 2026-12-07, revision 1: the e2e runs on CI, not locally (AC7), at the user's request during the build.
