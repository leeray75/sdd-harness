# Tasks: p7-decision-screens

Work in order. After each task, run its check, then tick the box.

**Local e2e runs:** the user has pre-approved targeted local runs (`pnpm e2e <spec files>`) until further notice. Run only the specs you changed, once per change, and report each run. If that approval is withdrawn, stop and report `NEEDS-E2E: <which specs and why>` instead.

- [x] **T1 — The spec-problem record.** Add `specText`, `source` and `suggestion` to `SpecProblem` (`src/shared/build-docs.ts`).
  - Fill them in `pauseOnProblem` (`src/main/workflow/build-loop.ts`): from the first reviewer spec-change finding, or from the tolerant parse of the writer's line (G1).
  - Render the sub-lines in `renderLedger`.
  - Add the reader in `src/shared/build-run.ts`. Keep `specProblemOf`'s behaviour.
  - Add the one sentence to each of the writer's and the reviewer's prompts.
  **Check:** unit tests in `tests/unit/build-run.test.ts`, `build-docs` and `build-loop` cover:
  - a reviewer finding;
  - a writer line with all three, with some, and with none;
  - the sub-line render;
  - an old ledger;
  - a stray sub-line.
- [x] **T2 — The approved copy (D63).** In the revise path of `resumeSpecProblem`, before the move, read `SPECS.md` and `tasks.md` through the environment and keep them as the revision base.
  - Clear the base on `approved()`, stop and finish.
  - Add `revisionBase` to `BuildStateResult` and return it from `state` only while `awaitingRevision()`.
  - A failed read gives null and one log line.
  **Check:** unit tests:
  - over the controller: the read happens before the move; the base is cleared on approval, stop and finish; a failed read;
  - over `build-calls`: null without a controller and outside a waiting revision.
- [x] **T3 — The derivation.** Add `src/shared/decision-screens.ts` (G3): the screen kind, the paused facts, the hint or diff, the proposed tasks and the round-limit facts. Move `CHOICE_TEXTS` to `src/shared/` (re-export it where it was used).
  **Check:** `pnpm test tests/unit/decision-screens.test.ts` covers:
  - each screen kind and null;
  - the fallbacks;
  - Revise disabled at no revisions;
  - the diff (change, equal, gap, too large, no base, line endings);
  - the proposed rows (new id, existing id, no id);
  - the limit rows with and without a `Failing criteria:` line.
- [x] **T4 — The spec-problem screen.** Add `SpecProblemScreen.tsx`, the suggested-change block and their CSS in `src/renderer/builds/` (G4).
  - Wire the choices through `next-bar-calls.ts`.
  - Feed the proposed tasks into the Tasks panel, with its note.
  - Draw the screen from `BuildsPage.tsx`.
  **Check:** render tests (banner, cards, radio group, disabled Revise with its reason, the waiting line, the −/+ markers) and a CSS tokens test pass.
- [x] **T5 — The round-limit screen.** Add `RoundLimitScreen.tsx` and its CSS (G4). Wire the three choices to the existing review actions, and draw it from `BuildsPage.tsx`.
  **Check:** render tests (round cards, banner, table, failing criteria, radio group, one and many issues) and the CSS test pass.
- [x] **T6 — e2e.** In `tests/e2e/build-view.spec.ts`, add:
  - **test (j):** a spec-problem pause shows the banner, the two cards and the three choices, and Stop the build ends the build;
  - **test (k):** a build at the round limit shows the open issue table and the three choices, and Not yet keeps the page.
  Add a fixture if needed. Take a 1440 by 900 capture of each.
  **Check:** `pnpm e2e tests/e2e/build-view.spec.ts` passes (locally only under the user's pre-approval, otherwise report NEEDS-E2E); CI runs it on all three OSes.
- [x] **T7 — The design check.** Compare the captures of the Build page, the pause and the limit with `Build.png`, `Build2Paused.png` and `Build3Limit.png`, and list every kept difference in design-notes §7 (G5). **Check:** §7 has a p7-decision-screens list naming each difference.
- [x] **T8 — Docs.**
  - D63 in `docs/decisions.md`.
  - CHANGELOG under `## [Unreleased]`.
  - design-notes §6.
  - `docs/workflow-engine.md`.
  - CLAUDE.md (D1–D63 and the reading list).
  - README.md.
  - The phase doc if stale, and the progress file's follow-ups.
  **Check:** each named doc mentions the change; `pnpm format:check` passes.
