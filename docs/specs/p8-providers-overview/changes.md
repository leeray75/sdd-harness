# Changes: p8-providers-overview

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/models-overview.ts | created | The shared types (providers, checks, assignments, the snapshot) and the pure derivation: status chips, facts lines, connected count, Who does what rows with warnings and fixed notes, the tools table with its qualifier table. | T1 |
| tests/unit/models-overview.test.ts | created | Covers every AC3 case, including the BASE_TOOLS drift test (`toolDisagreements`). | T1 |
| src/agent/provider/address.ts | created | The D27 address rule moved out of `factory.ts` into a pure module, so the models store checks addresses without loading the SDK adapters. Same texts and rule. | T2 |
| src/agent/provider/factory.ts | edited | Imports `addressProblem` (as `checkAddress`) from `address.ts`; its local copy of the rule is removed. Behaviour unchanged. | T2 |
| src/main/models/store.ts | created | The models store (D64): `models.json` through the environment's files part, keys in the secret store as `provider-<id>`, the checks, `remove` clearing slots, the corrupt-file set aside, one write at a time, `onChange`. | T2 |
| tests/unit/models-store.test.ts | created | AC1 and the store half of AC2: round trip, missing and corrupt files, fixed refusals, key rules, failed-save rollback, onChange. | T2 |
| src/main/models/calls.ts | created | The overview call with the D46 sender check, and `changed()` that pushes the snapshot after each write. | T3 |
| tests/unit/models-calls.test.ts | created | The sender refusal, no key or secret name in the call or push payloads, a push after each successful write only. | T3 |
| src/shared/bridge.ts | edited | Adds `IPC_CHANNELS.modelsOverview`, `EVENT_CHANNELS.modelsChanged` and the `models` member of the bridge type. | T3 |
| src/preload/index.ts | edited | Exposes `models.overview()` and `models.onChanged(cb)`; the push passes the snapshot only. | T3 |
| src/main/index.ts | edited | Creates and loads the store at start (before the window), builds the calls, registers `harness:models-overview`, and pushes `harness:models-changed` to the main window. | T3 |
| tests/unit/bridge.test.ts | edited | The exposed member list gains `models`. | T3 |
| src/renderer/models/view.ts | created | The page's fixed texts, the add-control reason, and the update functions (`applySnapshot`, `applyFailure`) used by the read and the push. | T4 |
| src/renderer/models/ModelsPage.tsx | created | The page (`ModelsView` drawn from a state, `ModelsPage` reads on open and applies pushes; a stale read is dropped). Disabled Add controls with their reason. | T4 |
| src/renderer/models/ModelsPage.css | created | The page's layout, using tokens only, with the design's sizes. | T4 |
| tests/unit/models-page.test.ts | created | The rendered page against the design's values, the disabled controls and their reason, no key text, and the update applying a pushed payload. | T4 |
| tests/unit/models-page-css.test.ts | created | Node-side check that the page stylesheet holds no hex colour (split from the render test, which the web config compiles). | T4 |
| src/renderer/App.tsx | edited | The models route renders `ModelsPage`; the breadcrumb is "Settings / Models and agents". The placeholder import is removed. | T4 |
| tsconfig.node.json | edited | `tests/unit/models-page.test.ts` added to the excluded render tests (it needs JSX, as the other render tests). | T4 |
| tsconfig.web.json | edited | `tests/unit/models-page.test.ts` added to the web config's render tests. | T4 |
| src/renderer/shell/PlaceholderPage.tsx | (not deleted) | No importer is left. Not removed: the build has no delete tool. Listed as a follow-up in phase-08-progress.md. | T4 |
| src/renderer/shell/PlaceholderPage.css | (not deleted) | As above. | T4 |
| tests/e2e/models.spec.ts | created | AC4 and the capture: seeds `models.json` and two keys (through the dev secrets pipe, the test being its client), opens the page from the rail, checks the cards, the add controls, the two tables and no key text, and captures 1440 by 900 to test-results. Passed locally on Windows (1 of 1). | T5 |
| tests/e2e/workspace.spec.ts | edited | The Models page assertion checked the placeholder text; it now checks the page's "Who does what" heading. | T5 |
| docs/specs/p8-providers-overview/tasks.md | edited | Ticks T1, T2, T3, T5, T6 and T7. T4 is left unticked (see the report). | T1, T2, T3, T5, T6, T7 |
| CHANGELOG.md | edited | An entry under `## [Unreleased]` for the models store and the overview. | T6 |
| docs/decisions.md | edited | D64: the models store, its format and location, keys by provider name, the corrupt file, the change push, and the options not taken. | T6 |
| docs/design-notes.md | edited | §7 "Built and kept differences" for the overview: what is built, and the differences kept against Providers.png and the spec. | T6 |
| docs/workflow-engine.md | edited | A "Models (D64)" part: the store, the derivation, the calls and the page. | T6 |
| CLAUDE.md | edited | The workflow-engine read item names the Models part and its files. The env-boundary list is not changed: the store imports no system module. | T6 |
| README.md | edited | The status paragraph names Phase 8 and `p8-providers-overview`. | T6 |
| docs/PRD.md | edited | F6 gets a "Built so far" paragraph for this subtask. | T6 |
| docs/phases/phase-08-progress.md | edited | Follow-ups for row 1 (headers in the overview, the stale check after an address change, the planner's write tools in the table, the placeholder files, the seeding helper). Status and commit stay as they are until the merge. | T6 |
| docs/phases/phase-08-models-agents-ui.md | edited | Follow-ups section points to the progress file's row-1 follow-ups. | T6 |

Confirmed not stale (no change needed): `docs/workflow.md` (no text about the Models page). The Models-button mentions in design-notes §4 and §9 describe the header chips that wait for later rows, not this page.
