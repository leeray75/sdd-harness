# The Build view page and its Tasks panel, with tasks done only after the reviewer confirms them

**Parent:** none: no parent chosen
**Spec:** docs/specs/p7-tasks-panel/SPECS.md
**Repo and base branch:** sdd-harness, base `main`, feature branch `feature/p7-tasks-panel`

## Context

The Builds page is a placeholder, so the app has no detailed build screen (F5). The Workspace's Tasks tab counts a task as done as soon as the writer ticks it, but F5 requires reviewer confirmation and a current task and worker that update within 2 s. This work builds the Builds page with its header and side panel, and a Tasks panel with every row state. The Workspace's Tasks tab shares that panel, driven by a pure derivation over tasks.md and the build ledger.

## Required work

- T1 Task state derivation
- T2 Shared Tasks rows
- T3 Builds page
- T4 Navigation and live data
- T5 Workspace Tasks tab
- T6 e2e
- T7 Design check
- T8 Docs

## Acceptance criteria

- **AC1:** See every step, on the build card and on the Next bar, opens the Builds page for that feature, and Back to chat returns to the Workspace with that feature's chat selected. The rail's Builds shows the Workspace's selected feature. The page shows the title, the ticket and branch chips and the stage stepper. Its Build ledger button opens the ledger in the reader. With no selected feature, or a feature with no ledger, the page shows an empty state that points back to the Workspace (e2e).
- **AC2:** The Tasks panel shows "n of m done", the progress bar (a `progressbar` with its values), the All / Open switch (Open hides Done rows) and the footnote. It draws Done, Now, Paused, Issue left, Proposed and To do as design-notes §6 describes, each with its id in mono and a text chip or label for its state. The derivation has unit tests for every state. The e2e checks the states that a build with the fake model reaches: Done, Now, To do with "up next", and Paused after Pause.
- **AC3 (F5):** A task is marked done only after the reviewer confirms it. A task that is ticked in tasks.md, or listed as completed, but has no later review round of its revision is not done, in the Builds page and in the Workspace's Tasks tab. This is covered by unit tests, including a Mode 2 fix and a second revision, and by the e2e during a build.
- **AC4 (F5):** The current task and its worker update within 2 seconds of a change to tasks.md or the build ledger, on the Builds page (e2e).
- **AC5:** The Workspace's Tasks tab draws the same rows, states, count and All / Open switch as the Builds page's Tasks panel. The documents-pane tests are updated to match.
- **AC6:** The page and the panel use design tokens only (no ad-hoc hex), real `button` elements, and an All / Open switch that is a labelled toggle group with `aria-pressed`. Status is never shown by colour alone. Spinners stop under `prefers-reduced-motion`. Focus is visible on every control (WCAG 2.2 AA).
- **AC7:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass, and `pnpm e2e` passes locally. A 1440 by 900 capture of the Builds page during a build is compared with Build.png, and the differences kept are listed in design-notes §7.
- **AC8 (docs):** On the feature branch, in the build:
  - a CHANGELOG.md entry under `## [Unreleased]`;
  - design-notes §6 "Tasks panel" and §7 "Build run (page 2)" updated, with a "Kept differences from the Build design (p7-tasks-panel)" list;
  - `docs/workflow-engine.md` describing the derivation and where the page reads from;
  - CLAUDE.md's reading list naming `src/shared/build-tasks.ts` and the Builds page;
  - every other doc the work makes stale (README.md, docs/PRD.md, docs/workflow.md, the phase 7 doc);
  - the phase 7 progress file's follow-ups.

## Out of scope

- Round cards, agent cards, the issues table, files changed and the page's Next bar (p7-rounds-agents-issues).
- The activity log (p7-activity-log).
- The spec-problem pause and round-limit screens, the suggested spec diff, and where proposed tasks come from (p7-decision-screens).
- Elapsed and Cost in the facts: the app does not time or price a build (phase 8 covers cost).
- The measured value against the limit on an Issue left row: the ledger does not record it.
- "fixed in round n": a finding is not tied to a task, so the row shows the round that confirmed it.
- A list of builds to pick from on the Builds page.
- Any change to the build engine, the ledger format or the IPC calls.

## Links

- Plan: docs/specs/p7-tasks-panel/PLAN.md
- Spec and tasks: docs/specs/p7-tasks-panel/SPECS.md, docs/specs/p7-tasks-panel/tasks.md
