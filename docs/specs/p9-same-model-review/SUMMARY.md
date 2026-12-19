# Summary Report: p9-same-model-review
Ticket: none   Date: 2026-12-19
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

One model can now do both Writes code and Reviews code, also when it is the only tested model (G1). A different model is still suggested first for Reviews code, and a checkbox, "Use the same model as Writes code", picks the writer's model instead (G2). The amber "Must differ from the writer" warning is gone; a plain note says that a different model gives a more independent review (G3). A new unit test proves that a build with one model in both jobs uses two runners, each with its own backup switch (G4). D76 and the docs are recorded (G5).

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/test-assign.ts | edited | The reviewer's suggestion falls back to the writer's model when no other model qualifies (reason "No model here passed Use tools"); `writerModelOf`, `qualifiesToReview` and `testAssignPlanOf` give the one Reviews code result that the card and Save and use both read; the checkbox text is added; the old "never the writer's" comments are updated. | T1 |
| src/shared/models-overview.ts | edited | `SAME_MODEL_NOTE` holds the note text once (shared with the step, no import cycle); the reviewer's usual note is "Needs tools to read code and run tests"; the "Must differ from the writer" warning is removed; the plain note shows after the warnings when the reviewer is the writer's model. | T1, T2 |
| tests/unit/test-assign.test.ts | edited | Replaces the old "never the writer's model" case with the fallback; adds the AC1, AC2, AC4, AC5 and AC6 cases (one model, two models, writer ticked and unticked with a saved writer, checkbox on, off and hidden, a writer model that does not qualify, a removed provider, Save and use). | T1 |
| tests/unit/models-overview.test.ts | edited | The note list and the reviewer tests now expect the plain same-model note (not a warning), the warnings that still come first, and the usual reviewer note. | T2 |
| src/renderer/models/TestAssign.tsx | edited | The Reviews code card gets the checkbox "Use the same model as Writes code" (shown only when offered, off by default, stays shown once ticked) and the note in the checkbox's accessible description; the step's state holds the checkbox; cards, lines and Save and use all read `testAssignPlanOf`. | T3 |
| src/renderer/models/TestAssign.css | edited | Classes for the checkbox label and the note, using existing tokens only. | T3 |
| src/renderer/styles/controls.css | edited | Hover and pressed rules for the new checkbox label, which the control-states test requires of every label checkbox (found by the T7 full run). | T3 |
| tests/unit/test-assign-step.test.ts | edited | Card fields for the checkbox and the note; render tests for the checkbox shown or hidden, its ticked state, the note as plain text, and the note in the checkbox's description. | T3 |
| tests/unit/first-loads-render.test.ts | edited | The step's view props gain `onSameTick`, so the typecheck passes. | T3 |
| tests/unit/build-switch.test.ts | edited | The build helper gains a `sameModel` option and records each runner; a new case runs one model in both jobs, checks two runners, one switch for the writer only, and the ledger naming the model for both jobs. No build code changed. | T4 |
| tests/e2e/models.spec.ts | edited | The whole flow ticks Reviews code for its one tested model, checks the note in the checkbox's description, and sees the model and the note in the Reviews code row of Who does what; the writer row locator is anchored so it does not match the note. Not run locally (asked first). | T5 |
| docs/decisions.md | edited | D76 added after D75 (Outcome, Why, Date, Options considered, Leaves out, Consequences); a "Revised by D76" pointer added at the end of D66, which is not rewritten. | T6 |
| CHANGELOG.md | edited | An entry under `## [Unreleased]` for the same-model review. | T6 |
| docs/workflow-engine.md | edited | The Test and assign rules describe the writer's model, the qualifying rule, the checkbox, the note and `testAssignPlanOf`. | T6 |
| docs/design-notes.md | edited | The "Must differ from the writer" wording is a kept difference (D76), and the checkbox and note are described under the Test and assign part. | T6 |
| docs/PRD.md | edited | A "Built so far, continued" paragraph for `p9-same-model-review` (D76) after the Phase 8 paragraph. | T6 |
| README.md | edited | A status sentence for row 8; the docs table's range is now D1–D76. | T6 |
| CLAUDE.md | edited | The decision range is D1–D76; the Test and assign entry names `testAssignPlanOf` and D76. | T6 |
| docs/phases/phase-09-usage-and-pilot.md | edited | An in-scope bullet for row 8. | T6 |
| docs/phases/phase-09-progress.md | edited | Row 8 added (in progress, SUMMARY link, commit "—"); the Status column is widened so "in progress" fits, and the done rows are realigned; a D76 line in "Decisions added". | T6 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-same-model-review/PLAN.md | created | The approved plan. | planning |
| docs/specs/p9-same-model-review/SPECS.md | created | The approved spec. | planning |
| docs/specs/p9-same-model-review/SUBTASK.md | created | The ticket draft, not published (no tracker is set up). | planning |
| docs/specs/p9-same-model-review/tasks.md | edited | Ticked T1 to T7 after each check passed. | T1, T2, T3, T4, T5, T6, T7 |
| docs/specs/p9-same-model-review/changes.md | created | This file. | T1 to T7 |
| docs/specs/p9-same-model-review/build-ledger.md | created | The build's ledger. | build |
| docs/specs/p9-same-model-review/SUMMARY.md | created | This report. | build |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `testAssignPlanOf` falls back to the writer's model; unit tests for one model and for Save and use |
| AC2 | Met | `writerModelOf` and `suggestionsOf`; unit tests with Writes code ticked and unticked |
| AC3 | Met | New reason text; a search of `src/` finds no old text |
| AC4 | Met | `sameOffered` and `sameOn`; render tests for the checkbox shown, hidden and ticked |
| AC5 | Met | The note is in the Reviews code checkbox's `aria-describedby`; render test |
| AC6 | Met | The card and Save and use both read `testAssignPlanOf`; unit tests for each listed case |
| AC7 | Met | `warningOf` and `whoDoesWhat`; unit tests for the order and for the note not being a warning |
| AC8 | Met | New case in `tests/unit/build-switch.test.ts`; no build code changed |
| AC9 | Written, not run | `tests/e2e/models.spec.ts`; typechecked and linted only, CI runs it |
| AC10 | Met | D76, the pointer in D66, and the docs listed above |
| AC11 | Met | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test`: 4539 passed, 69 skipped (run by the implementor). The orchestrator reran the five affected unit files: 103 passed |

## Needs a runtime check

- The extended whole-flow e2e test has not been run. CI runs it on Windows, macOS and Linux. The reviewer traced its locators against the seeded data and expects it to pass; the orchestrator confirmed that the job title is the first cell of each Who does what row.
- The new checkbox has not been looked at in the running app.

## Review ledger

### Revision 0, round 1  (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

## Spec revisions

none

## Rejected findings

none

## Open issues

none

## Git state

Branch `feature/p9-same-model-review`; approved; committed and pushed in the commit that adds this report. The branch also carries three earlier docs commits from local `main` (`b8297f1`, `c6530fb`, `1af58f8`).

## Next steps

Approve, commit and push; or request changes; or not yet.
