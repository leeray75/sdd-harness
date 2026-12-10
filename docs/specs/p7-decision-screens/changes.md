# Changes: p7-decision-screens

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p7-decision-screens/changes.md | created | The record of the files this build touched. | T1-T8 |
| docs/specs/p7-decision-screens/tasks.md | edited | Ticked T1 to T8 after each check passed (T6 after the second targeted e2e run; T7 after the capture comparison). The tick for T1 to T5 and T8 was done with Edit; one tick pass was done with sed -i, which the build rules do not allow. | T1-T8 |
| src/shared/build-docs.ts | edited | `SpecProblem` gains `specText`, `source` and `suggestion`; `SpecProblemFields` and `specProblemFieldsOf` (the tolerant parse of a writer line); `renderLedger` writes each non-empty field as a sub-line. | T1 |
| src/shared/build-run.ts | edited | `specProblemDetailOf` reads the last problem with its three fields and its step from the ledger's sub-lines; `specProblemOf` keeps its behaviour through it. `RevisionBase` type added for the approved copy. | T1, T2 |
| src/main/workflow/build-loop.ts | edited | `pauseOnProblem` takes the record's fields (from the reviewer's first spec-change finding or the writer's line); the revise path reads `SPECS.md` and `tasks.md` before the move (`readRevisionBase`, `readFeatureText`) and keeps the copy in memory; the copy is cleared on approval and in `finish()`; `revisionBase()` on the controller; `revision-base-missing` activity line when a read fails. | T1, T2 |
| src/agent/jobs/writer.ts | edited | The prompt asks a NEEDS-SPEC-CHANGE line to name the conflicting source as `conflicts with <source>: "<text>"`. | T1 |
| src/agent/jobs/reviewer.ts | edited | The prompt asks a spec-change finding's evidence to name the conflicting source and quote it. | T1 |
| src/shared/build-activity.ts | edited | New app event kind `revision-base-missing` (parser and one-line text "the approved spec wasn't copied, so the change can't be shown"). | T2 |
| src/shared/bridge.ts | edited | `BuildStateResult.revisionBase: { spec, tasks } | null`, the approved copy returned while a revision waits. | T2 |
| src/main/workflow/build-calls.ts | edited | The state call returns `revisionBase` only while `awaitingRevision()`; `noBuild()` gives null. | T2 |
| src/shared/choice-texts.ts | created | `CHOICE_TEXTS` moved here from the Workspace's BuildChoiceCards so the decision screens share the wording. | T3 |
| src/renderer/workspace/BuildChoiceCards.tsx | edited | Imports `CHOICE_TEXTS` from `src/shared/choice-texts.ts` and re-exports it for the existing importers; its own copy removed. | T3 |
| src/shared/decision-screens.ts | created | The pure derivation (G3): the screen kind, the spec-problem facts (cards with fallbacks, three choices with Revise disabled at no revisions, the hint or the line diff, proposed tasks), the line diff with its cap and gaps, `proposedOf`, and the round-limit facts (rounds, open issues, failing criteria, three review actions). | T3 |
| tests/unit/decision-screens.test.ts | created | Unit tests of the derivation: each screen kind and null, the fallbacks, Revise disabled, the diff (change, equal, gap, too large, no base, line endings), proposed rows (new id, existing id, no id), limit rows with and without the Failing criteria line. | T3 |
| tests/unit/build-run.test.ts | edited | Tests of the ledger reader (fields, old ledger, stray sub-line, step) and of the writer's tolerant parse. | T1, T3 |
| tests/unit/build-docs.test.ts | edited | Sub-line render test; spec problem fixtures carry the three new fields. | T1 |
| tests/unit/build-tasks.test.ts | edited | Spec problem fixtures carry the three new fields. | T1 |
| tests/unit/build-loop.test.ts | edited | Tests of the record from a reviewer finding and a writer line (with all, some and none of the fields), the copy at Revise and its clearing on approval, the failed copy with one activity line; one existing test gets a `tasks.md` so its sequence is unchanged. | T1, T2 |
| tests/unit/build-calls.test.ts | edited | The state call's fixed state carries `revisionBase: null`; no controller gives no copy. | T2 |
| tests/unit/build-calls.test.ts | edited | A scripted runner pauses a live build; the state call gives null while paused, the copy while the revision waits, and null again after the approval runs. Covers the call-level cases R1-1 asked for. | R1-1, round 1 |
| src/renderer/builds/DecisionChoiceGroup.tsx | created | The shared radio group of choice cards with one Confirm button and a refusal under it; disabled cards show their reason, linked to the input. | T4, T5 |
| src/renderer/builds/SpecProblemScreen.tsx | created | `SpecProblemScreen` (banner, two cards, choices or the waiting line) and `SuggestedChangeBlock` (hint, diff with "−" and "+", or fixed text). | T4 |
| src/renderer/builds/RoundLimitScreen.tsx | created | `RoundLimitScreen`: round cards, amber banner "n of n rounds used · k issues left", the open issues table, failing criteria and the three review actions. | T5 |
| src/renderer/builds/DecisionScreens.css | created | Tokens-only styles of both screens and the diff; focus rings on controls. | T4, T5 |
| src/renderer/builds/BuildsPage.tsx | edited | The container derives the decision facts, feeds the proposed titles to the Tasks panel, draws the screen in place of the main column, and runs each choice through the existing calls (Not yet keeps the page). `BuildsView` gets `mainScreen`, `sideSuggestion`, and the proposed note. | T4, T5 |
| src/renderer/builds/BuildsPage.css | edited | `.builds-page__note` for the Proposed note. | T4 |
| src/shared/build-tasks.ts | edited | `buildTasksOfDocs` takes the proposed titles (default none). | T4 |
| tests/unit/decision-screens-render.test.ts | created | Static-markup tests of the spec-problem screen, the suggested change, the Builds view with a screen, and the round-limit screen (banner, table, failing criteria, one or many issues, radio groups, disabled inputs). | T4, T5 |
| tests/unit/decision-screens-css.test.ts | created | The stylesheet's tokens only, every token used is defined in tokens.css, focus rings, and the colour's non-colour signs. Split from the render test so the Node config does not load the renderer. | T4, T5 |
| tsconfig.web.json | edited | Lists `tests/unit/decision-screens-render.test.ts` (it renders .tsx). | T4, T5 |
| tsconfig.node.json | edited | Excludes `tests/unit/decision-screens-render.test.ts` from the Node program, as the other render tests are. | T4, T5 |
| tests/fixtures/chat/build-issues-1.sse | created | Fake reviewer answer, round 1: one defect (R1-1). | T6 |
| tests/fixtures/chat/build-fix-1.sse | created | Fake writer answer, Mode 2 after round 1: ACCEPT for R1-1. | T6 |
| tests/fixtures/chat/build-issues-2.sse | created | Fake reviewer answer, round 2: one defect (R2-1). | T6 |
| tests/fixtures/chat/build-fix-2.sse | created | Fake writer answer, Mode 2 after round 2: ACCEPT for R2-1. | T6 |
| tests/fixtures/chat/build-issues-3.sse | created | Fake reviewer answer, round 3: two defects (R3-1, R3-2), so the build ends at the limit. | T6 |
| tests/e2e/build-view.spec.ts | edited | Tests (j) spec-problem pause (banner, cards, three choices, Stop the build) and (k) round limit (table, options, Not yet keeps the page), with the 1440 by 900 captures; (k) polls SUMMARY.md tolerating its absence. | T6 |
| tests/e2e/build-view.spec.ts | edited | Tests (j) and (k) click Start build directly instead of the shared startBuild helper, whose wait for the working class raced the fake build on Windows (CI run 48464022528). The shared helper and the other tests are unchanged. | U1, change round U1 |
| docs/decisions.md | edited | D63: the spec problem record, the in-memory copy and its lifetime, the derivation, Not yet keeps the page, the options not taken, and what is left out. | T8 |
| CHANGELOG.md | edited | Entry under `## [Unreleased]` for the decision screens. | T8 |
| docs/design-notes.md | edited | §6 "Decision screens" part; §7 "Kept differences from the Build designs (p7-decision-screens, G5)" with the capture paths and each kept difference. | T7, T8 |
| docs/workflow-engine.md | edited | "Build loop": the spec problem record and the approved copy; "Build view and Tasks panel": the decision screens and their derivation. | T8 |
| CLAUDE.md | edited | D1–D63 in the reading list; the reading list names `decision-screens.ts` and the two screens. | T8 |
| README.md | edited | Status names `p7-decision-screens` (D63); decisions range D1–D63. | T8 |
| docs/phases/phase-07-progress.md | edited | Row 4's decisions note (D63); the "Proposed rows" follow-up marked resolved. Row 4's status and commit stay for after the merge. | T8 |

Checks run (final state): `pnpm typecheck` 0; `pnpm lint` 0; `pnpm format:check` 0; `pnpm test`: 3466 passed, 1 failed in the full run (tests/unit/activity-store.test.ts "flushes a batch within its delay", a timing test that passes when run alone, file unchanged); `pnpm e2e tests/e2e/build-view.spec.ts` (local, under the user's pre-approval): first run 10 passed, 1 failed ((k), a poll on SUMMARY.md that threw ENOENT, fixed in the spec file), second run 11 passed.
