# Changes: p8-add-server

Written by the implementor (Mode 1, tasks T1 to T8). One row per file touched.

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/add-server.ts | created | The pure shared rules: the eight server cards and their detail lines, the step-2 prefill and format choice, the form checks with fixed reasons (the D27 header rule refuses reserved names), the test-matches-fields rule, the fixed Test connection texts, the vendor defaults and the hosted key rule, the wizard steps and the remove question. | T1, T4, T5 |
| tests/unit/add-server.test.ts | created | Unit tests for every AC1 case, and the hosted test match (T5). | T1, T5 |
| src/shared/models-overview.ts | edited | The snapshot carries a server's header names only (`ServerSnapshotProvider`, `SnapshotProvider`, `ModelsSnapshot`); the derivations read the shared `ProviderSummary` fields. The file was changed once with a sed in-place replacement of `readonly ModelProvider[]`, not with Edit; the result was checked and is intended. | T2 |
| src/main/models/store.ts | edited | `update` clears a server's `lastCheck` when its address, preset or format changes; a name or private change keeps it (AC4). | T2 |
| src/main/models/calls.ts | edited | `snapshotProviderOf` maps each provider to the window's form (header names only). Adds `testConnection`, `addServer`, `addHosted` and `remove`, each with the sender check, the shared form rules rerun in main, the key checked, and Test connection built with `createProvider` and `listServerModels` under `TEST_TIMEOUT_MS`. Fixed texts only. | T2, T3 |
| src/shared/bridge.ts | edited | The four `harness:models-*` channels and the `models` member's four calls and their types. | T3 |
| src/preload/index.ts | edited | The `models` member's four calls, each invoking its channel. | T3 |
| src/main/index.ts | edited | The four `ipcMain.handle` handlers, each passing the sender to the calls. | T3 |
| tests/unit/models-calls.test.ts | edited | AC3: the snapshot carries header names and no value, key or secret name. AC2: the sender rejects, the listing (fake fetch and fake listing), the fixed failure texts, no key, value or address in any result, the reserved header refusal, the saves with the key in the secret store and the recorded check, the hosted official address, the hosted save without a key, and remove. | T2, T3 |
| tests/unit/models-store.test.ts | edited | AC4: the last check clears on an address, preset or format change and stays on a name or private change. | T2 |
| tests/unit/models-overview.test.ts | edited | The test helper maps store providers through `snapshotProviderOf`, so the page is tested on the snapshot form. | T2 |
| tests/unit/models-page.test.ts | edited | The snapshot fixture carries `headerNames`. The add controls are asserted enabled, and each provider card has its Remove button. | T2, T5 |
| tests/unit/bridge.test.ts | edited | The `models` member's keys, and each new call goes to its channel. | T3 |
| tests/e2e/smoke.spec.ts | edited | The window's `models` member keys are listed (AC6). | T3 |
| src/renderer/models/AddServerWizard.tsx | created | The wizard: step 1 (the eight cards, Next, Cancel), step 2 (name, address, format for two-format presets, key, header rows with add and remove, the private checkbox, the Test connection region with Next and Cancel). Test connection and Next call the bridge; Next sends the check only when the test ran with the same values. Prettier-formatted. | T4 |
| src/renderer/models/AddServerWizard.css | created | The wizard's layout, with dark tokens only. | T4 |
| tests/unit/add-server-wizard.test.ts | created | Static-markup tests: the wizard's step 1 (pills, eight cards, the default vLLM), the Add provider dialog's fields, and the Remove question. Listed in tsconfig.node.json's exclude and tsconfig.web.json's include, as models-page.test.ts is. | T4, T5 |
| tsconfig.node.json | edited | Excludes `tests/unit/add-server-wizard.test.ts`, which imports `.tsx` renderer modules; the node program has no JSX and no DOM. | T4 |
| tsconfig.web.json | edited | Includes `tests/unit/add-server-wizard.test.ts` in the web program (JSX and DOM), as `models-page.test.ts` is. | T4 |
| src/renderer/models/ModelsPage.tsx | edited | The Add a self-hosted server card and the Add provider button are enabled. The page shows the wizard in place of the overview. Each provider card has a Remove button; the page opens the Add provider dialog and the Remove confirm. The disabled placeholders and their reason are removed. | T4, T5 |
| src/renderer/models/ModelsPage.css | edited | The card's action row (`models-card__actions`). | T5 |
| src/renderer/models/view.ts | edited | The `ADD_REASON` constant is removed, as no control is disabled now. | T5 |
| src/renderer/models/AddProviderDialog.tsx | created | The Add provider modal: the vendor radio, the name (prefilled from the vendor), the required key, Test connection (main, vendor's official address), Save (with the check only when the test matches), Cancel. | T5 |
| src/renderer/models/RemoveProviderDialog.tsx | created | The Remove confirm modal with the G4 question, Cancel and Remove, calling the store's remove through the bridge. | T5 |
| src/renderer/models/ModelsDialogs.css | created | The two modals' layout, with dark tokens only. | T5 |
| tests/e2e/models.spec.ts | edited | The page test now asserts the enabled add controls and the Remove buttons. Four new flows: the wizard adds a server through a local fake `/v1/models` server (started and closed by the test), a reserved header is refused inline and saves nothing, Remove with its confirm, and the Add provider dialog's fields with Cancel. The wizard steps are captured at 1440 by 900 under test-results. | T6 |
| docs/specs/p8-add-server/tasks.md | edited | The task boxes T1 to T7 are ticked after their checks passed. | T1, T2, T3, T4, T5, T6, T7 |
| docs/decisions.md | edited | D65: the wizard and dialog calls, Test connection in main with the key in memory, the snapshot's header names only, the store's last-check rule, the vendors' official addresses, the options considered, and what is left out. | T7 |
| CHANGELOG.md | edited | An entry under `## [Unreleased]` in Added for p8-add-server. | T7 |
| CLAUDE.md | edited | Item 5's Models part names the D65 files. | T7 |
| docs/workflow-engine.md | edited | The Models section: the store's last-check rule, the add and remove calls and their checks, the shared rules and the three new renderer files, and the page's enabled controls and Remove. | T7 |
| docs/design-notes.md | edited | The Models and agents "built so far" text, the enabled controls, and a new "Built and kept differences (p8-add-server, G9)" part listing each kept difference from Models2Add. | T7 |
| docs/phases/phase-08-progress.md | edited | The follow-ups: row 1's header-value and last-check items are settled by D65; row 2's notes on the hosted vendor's check and the Ollama detail line; D65 added to the decisions list. The row's status and commit are left for the orchestrator. | T7 |
| docs/PRD.md | edited | The F6 "Built so far" line now includes p8-add-server (the wizard's first two steps, Add provider, Remove, Test connection). Stale otherwise. | T7 |

## Docs checked and not changed

- `README.md`: its status line lists the phases up to phase 6 and says nothing about the Models screens, so this row does not make it stale. Its drift from phases 7 and 8 predates this row.
- `docs/workflow.md`: has no Models or provider text.
- `docs/phases/phase-08-models-agents-ui.md`: row 2's one-line description ("Add a server wizard") still holds.
- `docs/environments.md`: no environment change.
