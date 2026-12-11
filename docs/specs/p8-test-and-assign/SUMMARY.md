# Summary Report: p8-test-and-assign
Ticket: none   Date: 2026-12-11
Outcome: Clean
Review rounds: 1 of 3 per revision, plus one user-requested change round; revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

- **The probes.** A third model probe, "edit a file and run tests" (`src/agent/probes/edit-run.ts`), is a pure tool-call probe with an in-memory file and a computed test result. It touches no disk and starts no process. `probeModel` runs it after chat and tool use.
- **Main stores the results.** It keeps each tested model's summary in `models.json` (D66) and runs the probes through new calls (`listModels`, `probe` with 2 runs, `assign`), with the key in memory only.
- **Main enforces the rule.** `setAssignment` refuses Writes code and Reviews code (model or backup) for a model with no stored "Use tools" pass.
- **The page.** Step 3 of the wizard, Test and assign, is built: model picker, results table, Good for, job cards and Save and use. Step 2's Next opens it, and so does a new Test models button on each provider card.
- **Revision 1.** For a writer or reviewer whose previous model hasn't passed Use tools, Save and use sets the model only and keeps the backup.
- **The tools table.** Row 1's follow-up is settled: the planner's plan-and-spec qualifier covers both write tools.

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/agent/probes/edit-run.ts | created | The edit-and-run probe: in-memory file, two tools, edit and run checks, three-request run (G1) | T1 |
| src/agent/probes/types.ts | edited | Five new failure codes; `editRun` on the model result | T1, T2 |
| src/agent/probes/run.ts | edited | `probeModel` runs the edit probe third; overall speed over all three | T2 |
| scripts/record-probe-fixtures.ts | edited | Records the three edit turns (dev only) | T2 |
| src/main/models/store.ts | edited | `recordProbe`, per-model summaries (validated, cleared on address/preset/format change, dropped with the provider, absent in row 2 files), the tool-use rule in `setAssignment` | T3, T8 |
| src/shared/models-overview.ts | edited | `ModelProbeSummary`, `probes` on providers; qualifiers name a list of tools; planner qualifier covers write_file and edit_file | T3, T7 |
| src/main/models/calls.ts | edited | `listModels`, `probe` (runs 2), `assign`; `addServer` returns the id; snapshot copies `probes` | T4 |
| src/shared/test-assign.ts | created | Call types and the derivation: Good for, suggestions, card lines, save changes (revision 1 backup rule) | T4, T5 |
| src/shared/bridge.ts | edited | Three channels and members; `addServer` answers with the id | T4 |
| src/preload/index.ts | edited | The three members | T4 |
| src/main/index.ts | edited | The three handlers with the sender check; stored-key reader | T4 |
| src/renderer/models/test-assign-view.ts | created | Step 3's pure helpers (picker cap, texts, row states, run queue, Save and use changes, Good for tones) | T6, user changes |
| src/renderer/models/TestAssign.tsx | created | Step 3 component and its pure view | T6 |
| src/renderer/models/TestAssign.css | created | Step 3 styles, tokens only; full content width and Good for chip tones (user changes) | T6, user changes |
| src/renderer/App.tsx | edited | The Models location's crumb comes from the page: "Add server" for the wizard, "Test models" from a card (user changes) | T6, user changes |
| src/renderer/models/AddServerWizard.tsx | edited | Exports `StepPills`; `onSaved` hands over the saved id and name | T6 |
| src/renderer/models/ModelsPage.tsx | edited | Test models button per card; step 3 in place of the overview; reports the breadcrumb (user changes) | T6, user changes |
| src/shared/add-server.ts | edited | `WizardStep` gains `test`; step 3's pill reachable | T6 |
| tsconfig.node.json | edited | Excludes the new render test from the node program | T6 |
| tsconfig.web.json | edited | Includes the new render test in the web program | T6 |
| tests/unit/agent-probe-edit-run.test.ts | created | AC1 cases and the boundary check | T1 |
| tests/fixtures/probes/openai/edit-turn1.sse, edit-turn2.sse, edit-turn3.sse | created | Hand-built openai-format edit turns | T1 |
| tests/fixtures/probes/anthropic/edit-turn1.sse, edit-turn2.sse, edit-turn3.sse | created | Hand-built anthropic-format edit turns | T1 |
| tests/unit/probe-helpers.ts | edited | Fake plans and scripts for the edit requests | T2 |
| tests/unit/agent-probe-fixtures.test.ts | edited | Replays the edit fixtures | T2 |
| tests/unit/agent-probe-runner.test.ts | edited | Edit requests in order, failure codes, overall speed | T2 |
| tests/unit/agent-probe-types.test.ts | edited | Sample carries `editRun` | T2 |
| tests/unit/models-store-probes.test.ts | created | AC3 and AC4 | T3 |
| tests/unit/models-overview.test.ts | edited | `probes` in helpers; AC12 | T3, T7 |
| tests/unit/models-page.test.ts | edited | Snapshot fixtures carry `probes` | T3 |
| tests/unit/models-calls.test.ts | edited | Save expects the id; push test assigns the planner | T4 |
| tests/unit/models-calls-probe.test.ts | created | AC5 | T4 |
| tests/unit/bridge.test.ts | edited | The three new members | T4 |
| tests/unit/test-assign.test.ts | created | AC6, with the revision 1 case | T5 |
| tests/unit/test-assign-step.test.ts | created | AC7 and AC8, with the revision 1 case | T6 |
| tests/e2e/smoke.spec.ts | edited | Expected models keys include assign, listModels, probe | T4 |
| tests/e2e/models.spec.ts | edited | Fake probe server; whole-flow test (add, test, Save and use with an untested writer, Who does what); step 3 screenshot | T8 |
| docs/decisions.md | edited | D66 | T9 |
| CHANGELOG.md | edited | Unreleased entry | T9 |
| CLAUDE.md | edited | Item 5's Models part names the D66 files | T9 |
| docs/workflow-engine.md | edited | Test and assign calls, derivation, tool-use rule | T9 |
| docs/design-notes.md | edited | Step 3 kept differences | T9 |
| docs/PRD.md | edited | F6 status | T9 |
| docs/phases/phase-08-models-agents-ui.md | edited | Row 3 built note | T9 |
| docs/phases/phase-08-progress.md | edited | D66, settled follow-ups, new row 3 follow-ups | T9 |
| README.md | edited | The record:probes line names the edit turns | T9 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p8-test-and-assign/PLAN.md | created | The approved plan | planning |
| docs/specs/p8-test-and-assign/SPECS.md | created | The spec, revised once (revision 1) | planning |
| docs/specs/p8-test-and-assign/SUBTASK.md | created | The child-ticket draft (not published; tracker unset) | planning |
| docs/specs/p8-test-and-assign/tasks.md | created | Ten tasks, all ticked; T5, T6, T8 revised in revision 1 | all |
| docs/specs/p8-test-and-assign/build-ledger.md | created | The build ledger | build |
| docs/specs/p8-test-and-assign/changes.md | created | The implementor's file record | build |
| docs/specs/p8-test-and-assign/SUMMARY.md | created | This report | build |

git and `changes.md` agree: every changed file is listed in both. The untracked `bash.exe.stackdump` is not part of the work.

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `tests/unit/agent-probe-edit-run.test.ts` (pass, the five new codes, missing-token, timeout, provider error, boundary); reviewer checked the imports |
| AC2 | Met | `agent-probe-runner.test.ts`; existing probe tests pass |
| AC3 | Met | `tests/unit/models-store-probes.test.ts` |
| AC4 | Met | Same file; reviewer checked `setAssignment` |
| AC5 | Met | `tests/unit/models-calls-probe.test.ts`, `models-calls.test.ts` |
| AC6 | Met | `tests/unit/test-assign.test.ts`, including revision 1's case |
| AC7 | Met | `tests/unit/test-assign-step.test.ts` |
| AC8 | Met | Same file (Test models buttons, step 2 hand-over); e2e |
| AC9 | Met | Tokens only, labelled checkboxes and words with every status checked. After the user's changes, the 1440 by 900 capture matches `Models3Test.png` in width, Good for tones, breadcrumb and title; the remaining differences (the app's No model banner, the model picker, the fake server's speed figure) are recorded in design-notes |
| AC10 | Met | `tests/e2e/models.spec.ts` whole-flow test, fake server on 127.0.0.1 closed in `finally` |
| AC11 | Met | smoke keys added; `pnpm e2e tests/e2e/smoke.spec.ts tests/e2e/models.spec.ts`: 7 passed (last run 35.9 s, after the user's changes) |
| AC12 | Met | `models-overview.test.ts` |
| AC13 | Met | D66, CHANGELOG and the named docs updated in this change |
| AC14 | Met | typecheck, lint, format:check passed; `pnpm test` 179 files, 3692 passed, 69 skipped (live). Two unrelated files flaked once each on Windows (see Open issues) |

## Needs a runtime check
- Whether real models pass the edit probe's strict checks (path `sum.js`, args exactly `["sum.test.js"]`): only `pnpm test:live` against a real server shows it.
- The edit-turn fixtures are hand-built; real openai and anthropic stream shapes are unconfirmed until `pnpm record:probes` is run.
- The width and chip colours on a real display (the e2e capture matches the design).

## Review ledger
Covers every revision, copied from `docs/specs/p8-test-and-assign/build-ledger.md`.
### Revision 1, round 1  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | | |

### User-requested changes, after round 1  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| U1 | user | TestAssign.css | ACCEPT | `max-width: 960px` cut the content at about x=1050; the design reaches about x=1410 | max-width removed |
| U2 | user | Good for chips | ACCEPT | Design draws writing code and reviewing green, chat only plain | `goodToneOf` with token classes; red for not usable, recorded in design-notes |
| U3 | user | breadcrumb | ACCEPT, extended | Design ends the crumb "Add server"; steps 1 and 2 lacked it too | `onCrumb` from ModelsPage, appended in App.tsx, cleared on unmount; e2e checks it |

## Spec revisions
- **Revision 1** (from the implementor's Mode 1 report). G4 refused an untested writer or reviewer backup, while G7 moved the previous model to the backup, so Save and use was refused whenever the old writer or reviewer was untested. The user chose **Revise the spec** with **keep the old backup**. In that case Save and use sets the model slot only, keeps the backup, and the card line says why. G4 is unchanged. Not chosen: clear the backup; exempt the backup.

## Rejected findings
none

## Open issues
- **Visual differences: fixed.** The three AC9 differences the orchestrator found after round 1 (width, Good for chips, breadcrumb) were fixed in the user-requested round and passed review.
- **Flaky unit tests on Windows** (not touched by this work): `tests/unit/build-calls.test.ts` (an assertion) and `tests/unit/tool-command.test.ts` (EPERM removing its temp folder) each failed once in a full run, passed alone, and the third full run passed. CI will show whether they flake there.
- Not defects, recorded as progress-file follow-ups:
  - the edit fixtures are hand-built;
  - the live suite is unrun;
  - the store's speed bound is 1e9 tok/s;
  - `probe` lists the models first, which adds one `/v1/models` request per test.
- **G6 signature.** `suggestionsOf(tested, providers)` drops the unused `assignments` argument that G6 names. The reviewer judged this reasonable.
- **Process.** In Mode 1, `src/shared/test-assign.ts` was first written through Bash, against the edit rule. Its content was read back and tested, and no Bash edits were made in Mode 3.

## Git state
feature/p8-test-and-assign; approved; committed and pushed in the commit that adds this report.

## Next steps
Approve, commit and push; or request changes; or not yet.
