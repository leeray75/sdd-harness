# Changes: p9-same-model-review

One row per file touched in the build (Mode 1). No file was deleted or moved. `SPECS.md` and the other sdd plugin files were not touched.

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
| docs/specs/p9-same-model-review/tasks.md | edited | Ticked T1 to T7 after each check passed. | T1, T2, T3, T4, T5, T6, T7 |
| docs/specs/p9-same-model-review/changes.md | created | This file. | T1 to T7 |
