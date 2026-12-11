# Changes: p8-test-and-assign

Implementation pass (Mode 1), then revision 1 (Mode 3): the revision is noted in the Task cells of the rows it changed. One row per file. Rows: 51 (created 16, edited 35, deleted 0, moved 0). Rows marked "user changes" carry the step 3 visual fixes requested by the user (width, Good for tones, title-bar crumb).

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/agent/probes/edit-run.ts | created | The edit-and-run probe: the in-memory file, the two tools, the checks of the edit and the run, and the three-request run (G1). | T1 |
| tests/fixtures/probes/openai/edit-turn1.sse | created | Hand-built openai-format stream for request 1 (the edit call). Built to the probe's rules, not recorded from a live server. | T1 |
| tests/fixtures/probes/openai/edit-turn2.sse | created | Hand-built openai-format stream for request 2 (the run_command call). | T1 |
| tests/fixtures/probes/openai/edit-turn3.sse | created | Hand-built openai-format stream for request 3 (the reply with the code). | T1 |
| tests/fixtures/probes/anthropic/edit-turn1.sse | created | Hand-built anthropic-format stream for request 1 (the edit call). | T1 |
| tests/fixtures/probes/anthropic/edit-turn2.sse | created | Hand-built anthropic-format stream for request 2 (the run_command call). | T1 |
| tests/fixtures/probes/anthropic/edit-turn3.sse | created | Hand-built anthropic-format stream for request 3 (the reply with the code). | T1 |
| tests/unit/agent-probe-edit-run.test.ts | created | AC1: the pass, each new failure code, missing-token, timeout and a provider error through createProvider with an injected fetch; the boundary check (no SDK, no main, no fs or child_process, no logging). | T1 |
| src/agent/probes/types.ts | edited | Adds the five failure codes (no-edit, bad-edit, not-fixed, no-run, wrong-command) and `editRun` on the model result. | T1, T2 |
| src/agent/probes/run.ts | edited | `probeModel` runs the edit probe after the other two, returns `editRun`, and takes the overall speed over all three probes. | T2 |
| scripts/record-probe-fixtures.ts | edited | Records the three edit turns as edit-turn1..3.sse, with the probe's own checks before anything is written. Dev only; not run in CI. | T2 |
| tests/unit/probe-helpers.ts | edited | Fake provider plans for the edit requests (edit1, edit2, edit3) and the edit, run and reply scripts. | T2 |
| tests/unit/agent-probe-fixtures.test.ts | edited | Replays the edit turn fixtures; the request count and the editRun expectations include the edit probe. | T2 |
| tests/unit/agent-probe-runner.test.ts | edited | Request-order expectation updated for the edit requests; new tests for the edit probe's run, its failure codes and the overall speed over all three. | T2 |
| tests/unit/agent-probe-types.test.ts | edited | The model result sample carries `editRun`. | T2 |
| src/main/models/store.ts | edited | `recordProbe`, the per-model summaries (validated, replaced in place, cleared on address/preset/format change, dropped with the provider, absent in row 2 files), the tool-use rule in `setAssignment` with its two fixed reasons. The speed bound is set far above any real stream, after an e2e run showed a fast local stream over the first bound. | T3, T8 |
| src/shared/models-overview.ts | edited | `ProbeStatus`, `ModelProbeSummary`, and `probes` on the provider base. `ToolQualifier.tools` is now a list; the planner's plan-and-spec qualifier names write_file and edit_file; the drift check covers each named tool. | T3, T7 |
| tests/unit/models-overview.test.ts | edited | Test helpers carry `probes`; new AC12 tests for the planner qualifier and the drift check. | T3, T7 |
| tests/unit/models-page.test.ts | edited | Snapshot fixtures carry `probes`. | T3 |
| src/main/models/calls.ts | edited | `listModels`, `probe` (runs: 2, no retries, the context window from the listing) and `assign`; `addServer` returns the id; the snapshot copies `probes`; the stored key is read through an injected reader and never returned. | T4 |
| src/shared/test-assign.ts | created | The shared types of the step's calls (listing, probe, assign, add-server answers and the assignment change) and the derivation: Good for, the suggestions, the card lines, the save changes (G6). The module was written with the Edit tool and an appended block; see the report for the Bash edits; revision 1 adds the backup rule (toolUsePassedOf, backupBlockedOf) and the blocked card line. | T4, T5, revision 1 (T5) |
| src/shared/bridge.ts | edited | Three channel names; `listModels`, `probe` and `assign` on `window.harness.models`; `addServer` answers with the id. | T4 |
| src/preload/index.ts | edited | The three members, each invoking its channel with the arguments only. | T4 |
| src/main/index.ts | edited | The three handlers, each with the sender check; `storedKey` reads the secret store for the call. | T4 |
| tests/unit/models-calls.test.ts | edited | The save test expects the id `addServer` now returns; the push test assigns the planner (the writer needs a tested model). | T4 |
| tests/unit/models-calls-probe.test.ts | created | AC5: sender checks, listing with the stored key in memory, probe with runs 2 and the listed window, the stored summary, fixed texts only, assign in order and stopping at the first refusal, and no key or address in any answer or log line. | T4 |
| tests/unit/bridge.test.ts | edited | The models member lists the three new members; their channels and arguments are checked. | T4 |
| tests/e2e/smoke.spec.ts | edited | The expected `window.harness.models` keys include assign, listModels and probe. | T4 |
| tests/unit/models-store-probes.test.ts | created | AC3 and AC4: record, replace, refuse an unknown provider or invalid summary, drop with the provider, clear on address/preset/format change, keep on name/private change, read a row 2 file without setting it aside, no key or address in the summary, the tool-use rule for writer and reviewer, planner and reader not limited, pre-build slots kept. | T3 |
| tests/unit/test-assign.test.ts | created | AC6: Good for, the suggestions (ties, unknown speed, the reviewer never the writer's model, unknown and 64k context, removed provider), the card lines and the save changes. | T5 |
| src/renderer/models/test-assign-view.ts | created | The step's pure helpers: the picker cap of five and its ticks, the status and context and speed texts, the row states and the run queue; revision 1 adds the Save and use changes helper; user changes add the Good for tone helper. | T6, revision 1 (T6), user changes |
| src/renderer/models/TestAssign.tsx | created | Step 3: the stateful `TestAssign` (listing, probes one after another, Save and use, Back) and the pure `TestAssignView` that draws it; the picker, the results table, the job cards and the Next bar; revision 1 sends the Save and use changes through changesToSave and passes the tested models for the card lines; user changes: the Good for chip tone class and the step's width (no max-width). | T6, revision 1 (T6), user changes |
| src/renderer/models/TestAssign.css | created | The step's styles, in dark theme tokens only; user changes: the width cap is removed and the Good for chips get green, plain and red tones. | T6, user changes |
| tests/unit/test-assign-step.test.ts | created | AC7 and AC8: the title row and pills, the picker cap, the listing failure, the results table, the job cards, the Next bar and the Test models buttons on the cards; revision 1 adds the Save and use case for a writer with an untested previous model; user changes add the Good for tone tests and the breadcrumb e2e checks. | T6, revision 1 (T6), user changes |
| src/renderer/models/AddServerWizard.tsx | edited | `StepPills` is exported; the wizard takes `onSaved` and hands over the saved id and name; the header comment describes step 3 as the page's. | T6 |
| src/renderer/models/ModelsPage.tsx | edited | A Test models button on each card; step 2's save opens step 3 for the saved id; step 3 is shown in place of the overview and returns to it; user changes: the title-bar crumb ("Add server" through the wizard, "Test models" from a card) is reported to App. | T6, user changes |
| src/shared/add-server.ts | edited | `WizardStep` gains `test`; `pillState` orders the three pills, so step 3 is reachable once the server is saved. | T6 |
| tsconfig.node.json | edited | The step's render test is excluded from the node program, as the other render tests are (its imports bring DOM types into it). | T6 |
| tsconfig.web.json | edited | The step's render test is included in the web program. | T6 |
| tests/e2e/models.spec.ts | edited | The wizard test now goes Back from step 3 to the overview; a fake probe server (startProbeModelServer) and the whole-flow test (add, test, Save and use, Who does what), with the writer slot seeded empty (see the report); a step 3 screenshot; revision 1 makes the writer's untested model the seeded case, with the backup kept; user changes add the breadcrumb checks. | T8, revision 1 (T8), user changes |
| docs/specs/p8-test-and-assign/tasks.md | edited | Ticks T1 to T10 after each task's check passed. | T1, T2, T3, T4, T5, T6, T7, T8, T9, T10; revision 1 (T5, T6, T8 ticked again) |
| docs/decisions.md | edited | D66: the edit-and-run probe, the in-main probes, the stored summaries, the tool-use rule, the Good for and suggestion rules, the options and what is left out; revision 1 notes the backup rule. | T9, revision 1 (T9) |
| CHANGELOG.md | edited | An entry under Unreleased for p8-test-and-assign. | T9 |
| CLAUDE.md | edited | Item 5's Models part names the D66 files. | T9 |
| docs/workflow-engine.md | edited | The Models part: the test and assign calls, the derivation, and the tool-use rule. | T9 |
| docs/design-notes.md | edited | The step 3 kept differences (picker, Good for rule, waiting and failed rows, stored tests, context and speed texts, job lines, card entry); the old "not reachable" bullet points to them; revision 1 adds the blocked card line; user changes record the tones, the width and the crumb. | T9, revision 1 (T9), user changes |
| docs/PRD.md | edited | F6 status: the step, the probes and the rule are built; rows 4 and 5 come next. | T9 |
| docs/phases/phase-08-models-agents-ui.md | edited | A note that row 3 was built as p8-test-and-assign (D66) and the D28 messages stay unbuilt. | T9 |
| docs/phases/phase-08-progress.md | edited | D66 in the decisions list; the row 1 tools-table and row 2 step-3 follow-ups settled; new row 3 follow-ups (the backup conflict, the unrun live suite, hand-built fixtures, the speed bound, the fake server); revision 1 marks the backup question settled. | T9, revision 1 (T9) |
| README.md | edited | The record:probes line names the edit-and-run turns. | T9 |
| src/renderer/App.tsx | edited | User changes: the title bar's crumb for the Models page (`modelsCrumb`) is taken from the page, so the wizard and step 3 end it with "Add server" or "Test models". | T6, user changes |
