# Summary Report: p7-tasks-panel

Ticket: none   Date: 2026-12-07
Outcome: Clean
Review rounds: 2 of 3 in revision 1 (none in revision 0, which paused after Mode 1); revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The Builds page replaces the placeholder (G1). Its header has Back to chat, the "<Feature> · build" title, the ticket chip, a branch chip, the stage stepper and a Build ledger button. It has a main-column placeholder for rows 2 to 4, and a side panel with the Tasks panel and the facts (Rounds, Spec version). The branch chip shows the project's current branch at every node: main now reads it in every documents read, through the git module (revision 1). See every step opens the page, Back to chat returns to the feature's chat, and the rail's Builds shows the Workspace's selected feature (G2).

The Tasks panel draws all six row states from a pure derivation, `src/shared/build-tasks.ts` (G3, G5). A task is done only once a review round of its revision follows the step that completed it (G4, F5). The Workspace's Tasks tab now shares the same rows, the reviewer-confirmed count and the All / Open switch (G7). The page redraws on the documents watch and the build push (G8).

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/build-tasks.ts | created | The pure task-state derivation (six states, the done rule, Now and its worker, paused reasons, Issue left, up next, counts, facts) and `buildTasksOfDocs`, shared by the page and the Tasks tab | T1, T2, T5 |
| tests/unit/build-tasks.test.ts | created | Unit tests for every state, the done rule (a tick without a round, a Mode 2 fix, a second revision, a change round), the reasons, Issue left, up next and the counts | T1, T5 |
| src/renderer/workspace/TasksRows.tsx | edited | Reworked into the shared Tasks panel: six states, the All / Open toggle group (`aria-pressed`), the progress bar and the footnote | T2 |
| src/renderer/workspace/TasksRows.css | created | The rows' styles, tokens only; the spinner stops under `prefers-reduced-motion` | T2 |
| src/renderer/workspace/DocumentsPane.css | edited | Removed the old `.docs-task*` rules, which TasksRows.css replaces | T2 |
| src/renderer/workspace/DocumentsPane.tsx | edited | The Tasks tab uses `buildTasksOfDocs`, with the reviewer-confirmed count | T2, T5 |
| tests/unit/tasks-rows-render.test.ts | created | Render test of each row state, the labels, the count, the progressbar, the switch and the footnote | T2 |
| tests/unit/documents-pane.test.ts | edited | The Tasks tab's count is the reviewer-confirmed one | T5 |
| src/renderer/builds/BuildsPage.tsx | created | The Builds page (view and container); the branch chip from `docs.branch`; the ledger reader keyed to the open feature (R1-2) | T3, T4, T9 |
| src/renderer/builds/BuildsPage.css | created | The page layout, facts and empty state; tokens only | T3 |
| tests/unit/builds-page-render.test.ts | created | Render tests of the page view, the empty states and the helpers | T3 |
| src/renderer/App.tsx | edited | `BuildsPage` replaces the placeholder; the app holds the Builds target, See every step opens the page, and Back to chat returns | T3, T4 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Reports the selected feature; See every step opens the Builds page; its own ledger reader is removed | T4 |
| src/shared/bridge.ts | edited | `FeatureDocs.branch: string \| null`; no IPC call added or renamed | T9 |
| src/main/workflow/feature-docs.ts | edited | `currentBranchOf` reads `env.git.currentBranch` at every node; null on a failed, detached or throwing read | T9 |
| tests/unit/feature-docs-branch.test.ts | created | Unit tests of the branch read (branch, detached, failure, throw, not a repository) | T9 |
| tests/e2e/build-view.spec.ts | created | e2e of the page: empty states, See every step, the ledger reader, the done rule with the 1440 by 900 capture, Paused, the 2 s Now update, the branch chip; typechecked, runs on CI | T6 |
| tests/e2e/build-start.spec.ts | edited | Test (c): See every step opens the page, then the Build ledger button opens the reader | T4 |
| tests/e2e/workspace.spec.ts | edited | The rail's Builds expects the page's empty state | T4 |
| tsconfig.node.json | edited | Excludes the new render tests from the node program | T2, T3 |
| tsconfig.web.json | edited | Includes the new render tests in the web program | T2, T3 |
| CHANGELOG.md | edited | `## [Unreleased]` entry for the Builds page, the Tasks panel, the done rule, the navigation and the branch chip | T8 |
| docs/design-notes.md | edited | §6 and §7 "Built so far (p7-tasks-panel)" paragraphs and the "Kept differences from the Build design (p7-tasks-panel)" list | T7, T8 |
| docs/workflow-engine.md | edited | A "Build view and Tasks panel" section and the branch read | T8 |
| CLAUDE.md | edited | The reading list names the Build view section, `build-tasks.ts`, `BuildsPage.tsx` and `TasksRows.tsx` | T8 |
| docs/phases/phase-07-build-view.md | edited | The Tasks panel's source is the ledger, and the done rule is the reviewer's confirmation | T8 |
| docs/phases/phase-07-progress.md | edited | The follow-ups from this build | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p7-tasks-panel/PLAN.md | created | The approved plan | — |
| docs/specs/p7-tasks-panel/SPECS.md | created | The spec, revised once (revision 1) | — |
| docs/specs/p7-tasks-panel/SUBTASK.md | created | The child-ticket draft (not published; tracker none) | — |
| docs/specs/p7-tasks-panel/tasks.md | created | T1–T9; T3 is unticked, waiting for the manual `pnpm dev` look | all |
| docs/specs/p7-tasks-panel/build-ledger.md | created | The build ledger | — |
| docs/specs/p7-tasks-panel/changes.md | created | The implementor's file list | — |
| docs/specs/p7-tasks-panel/SUMMARY.md | created | This report | — |

Git matches `changes.md`. The only other entry is the untracked `bash.exe.stackdump`, which predates the build and is not part of the work (R1-1).

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `App.tsx` and `WorkspaceScreen.tsx` handle the navigation. `BuildsPage.tsx` has the header, the chips (the branch from `currentBranchOf`), the stepper, the ledger reader and the empty states. Covered by `feature-docs-branch.test.ts`, `builds-page-render.test.ts`, and e2e `build-view.spec.ts` (CI). |
| AC2 | Met | `TasksRows.tsx` draws the six states; `build-tasks.test.ts` and `tasks-rows-render.test.ts`; e2e (CI) for Done, Now, To do and Paused |
| AC3 | Met | `completionOf` / `confirmerOf` in `build-tasks.ts`; unit tests include a Mode 2 fix and a second revision; e2e (CI) |
| AC4 | Met statically | The page reloads on `featureDocs.onChanged` and `build.onChanged`; the 2 s e2e runs on CI |
| AC5 | Met | `DocumentsPane.tsx` uses `buildTasksOfDocs` and the shared rows; `documents-pane.test.ts` updated |
| AC6 | Met | Tokens-only CSS, real buttons, the `aria-pressed` toggle group, text labels per state, spinner off under reduced motion |
| AC7 | Partly open | typecheck, lint, format:check and `pnpm test` pass (3228 passed, 69 skipped). The e2e is left to CI (revision 1). The 1440 by 900 capture was compared with Build.png in the revision 0 e2e run, but the T3 `pnpm dev` look has not been done. |
| AC8 | Met | CHANGELOG, design-notes §6 and §7, workflow-engine.md, CLAUDE.md, the phase 7 doc and the progress file. README, PRD and workflow.md were checked and are not stale. |

## Needs a runtime check

- T3: a `pnpm dev` look at the Builds page for a feature with a ledger and without one, and the layout against Build.png.
- The 2 s update on slow environments (WSL, SSH), now that each documents read also reads git.
- That the Workspace's documents watch stays active while the Builds page is shown (the page relies on it).
- The full e2e suite on CI, including the new `build-view.spec.ts` and its branch-chip check (it needs git on the runners, as add-project already does).

## Review ledger

Covers every revision, copied from `docs/specs/p7-tasks-panel/build-ledger.md`.

### Revision 0

Implementation in Mode 1 (T1–T8); paused on a spec problem before any review round.

### Revision 1, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | bash.exe.stackdump:1 | REJECT | The file predates the build; the brief says leave it alone; keeping it out of the commit is the commit step's job | None |
| R1-2 | minor (optional) | src/renderer/builds/BuildsPage.tsx:250 | ACCEPT | Correct about the code (not reachable today, but cheap) | Reader state keyed as `ledgerKey`; a target change closes it |

### Revision 1, round 2 (PASS)

No findings. The R1-2 fix was confirmed, and the R1-1 rejection was accepted.

## Spec revisions

- **Revision 1 (implementor, Mode 1): no source for the branch chip during a build.** G1 and AC1 named a branch chip, but the branch was read only at build-done and closed.
  - The user chose **Revise the spec**: main reads the current branch in every documents read, through the git module (T9 added; T3, T6 and T8 reopened).
  - Also recorded in revision 1: the Issue left text may come from SUMMARY.md (G5), and the e2e runs on CI, not locally (AC7), at the user's request.

## Rejected findings

- R1-1 (`bash.exe.stackdump`): rejected. The file predates the build and is untracked. The commit stages explicit paths, so it is not committed. The reviewer accepted the rejection.

## Open issues

- T3 is not ticked. Its code is done, and render tests and typecheck pass. Its check is a manual `pnpm dev` look, which needs a visible window and was not done.
- The full e2e has not run on the final tree. It runs on CI after the push. The last local full run (revision 0) was 101 passed and 2 failed (the two tests updated for the new behaviour, which were re-run green). A second run was stopped at the user's request after 76 passing tests.

## Git state

feature/p7-tasks-panel; approved; committed and pushed in the commit that adds this report.

## Next steps

1. Optionally, look at the page in `pnpm dev`. If it is right, T3 can be ticked.
2. Approve, commit and push. CI then runs the full e2e. Or request changes, or choose not yet.
