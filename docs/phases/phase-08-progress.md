# Phase 8 progress: Models and agents (F6)

Status: done · Started: 2026-12-10 · Finished: 2026-12-12

| #   | Feature                         | Goal                                                                                                                                                                                                                                          | Status | Spec                                                           | Commit                                        |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------- | --------------------------------------------- |
| 1   | p8-providers-overview           | A provider store in app data (keys in the keychain), the saved "Who does what" with a backup per job, and the Models page overview: provider cards, the Add a self-hosted server card, Who does what with warnings, the read-only tools table | done   | [SUMMARY](../specs/p8-providers-overview/SUMMARY.md)           | `95df297` (PR #60; work `059eb59`)            |
| 2   | p8-add-server                   | The Add a server wizard's first two steps (preset cards, name, address, optional key and headers, the private-server checkbox), saving the server and its key, Test connection (listing), and Add provider for Anthropic and OpenAI keys      | done   | [SUMMARY](../specs/p8-add-server/SUMMARY.md)                   | `0db28fe` (PR #62; work `3807795`)            |
| 3   | p8-test-and-assign              | The three probes per model (chat, use tools, the new edit a file and run tests), context and speed, good-for labels, the wizard's Test and assign step and the assignment rules (a model that fails tool use can't write or review code)      | done   | [SUMMARY](../specs/p8-test-and-assign/SUMMARY.md)              | `fbeedc4` (PR #63; work `349b4c6`)            |
| 4   | p8-routing-and-self-hosted-only | The planner chat and build jobs use the saved assignments instead of the dev spike model (D52), a per-project override including "self-hosted only", enforced in the provider client, with a test that no request leaves the configured hosts | done   | [SUMMARY](../specs/p8-routing-and-self-hosted-only/SUMMARY.md) | `9843e34` (PR #64; work `00acd6c`)            |
| 5   | p8-backup-switch-over           | The provider offline state (red agent card and model button), the switch to the job's backup model when a provider fails, logged in the activity log, and the three Models screens checked against their designs                              | done   | [SUMMARY](../specs/p8-backup-switch-over/SUMMARY.md)           | `7f7ec5f` (PR #65; work `45603ed`, `7fc7238`) |

## Decisions added

- **D64** (row 1): the models store, `models.json` in app data with keys in the secret store as `provider-<id>`, and the overview read and push.
- **D65** (row 2): the Add a server wizard and Add provider; Test connection runs in main with the key in memory; the window gets header names only; each hosted vendor has one official address.
- **D66** (row 3): the edit-and-run probe (in memory, no disk or process); two runs per probe in step 3; the stored summary per model and when it clears; the tool-use rule enforced in the store; the Good for and suggestion rules; the probes run in main through calls, so the D28 `run-probes` and `probe-result` messages stay unbuilt.
- **D67** (row 4): routing resolves each job's model at its start from the saved assignments, with the dev model as an unpackaged-only fallback; Self-hosted only is checked at the start and again in the provider client's host guard (the private servers' origins, redirects refused); the model state call holds model names and fixed texts only.
- **D68** (row 5): one retry after 2 seconds, then the switch to the job's backup for the rest of the build or the reply (a refused key switches at once; a request the model rejects as wrong ends the job); the `restart` stream event for a reply that breaks off; the in-memory offline record (`network` and `server` after the retry) and its push; the fixed switch texts in the log, the chat and the ledger; the agent card, the provider card and the Models button turning red with their word.

## Decide during planning

Settled with the user at the phase start (2026-12-10):

- **Subtasks:** the five above. The suggested four were adjusted: no provider store or saved assignment exists yet, so the store goes under the overview (row 1), and the backup switch-over is split from routing (row 5).
- **Elapsed time and cost on the Builds page** (carried from phase 7): moved to phase 9, which owns F7 (tokens and cost per feature, job and model).

Found while orienting, for the row that needs it:

- **Row 1:** there is no store of providers, servers or assignments. The saved SSH servers (D48) and the secret store (D25) are the patterns to follow. Where the providers and routing live is D7 (app data, secrets in the keychain); the store's format is likely a new decision.
- **Rows 2 and 3:** the presets are `SERVER_PRESETS` in `src/shared/server-presets.ts` (D27), and the listing, chat and tool-use probes are in `src/agent/probes/` (D28) with no protocol message and no UI yet (`run-probes` and `probe-result` were left to this phase). The edit-a-file-and-run-tests probe does not exist.
- **Row 4:** today `resolveChatModel` (`src/main/chat/model.ts`) gives one model from the dev spike config, and `build-calls.ts` uses it for both writer and reviewer. The No providers banner (`NoProvidersBanner.tsx`) is read once at start. Build jobs run in main (D39), so the self-hosted-only check sits in the provider client built in main.
- **Row 5:** the activity log store is D62 (`src/main/activity/`).

## Follow-ups

- **Row 1 (p8-providers-overview), settled in row 2 (D65):** the window gets a server's header names only; a header value never reaches it. The values stay in `models.json`, as D64 has them.
- **Row 1, settled in row 2 (D65):** a server's address, preset or format change clears its last check (the store's `update`). A change of its name or private flag keeps it.
- **Row 2 (p8-add-server):** the store clears the last check only for a server. A hosted provider's vendor change keeps its check, though its endpoint changes too. The spec names servers only, so this is left for a later row to decide.
- **Row 2:** the Ollama detail line on the wizard's first step is the design's full "OpenAI-compatible · :11434/v1"; the spec's G1 list shows ":11434/v1" alone. The design's line is kept (design-notes, p8-add-server).
- **Row 2:** `addServer` and `addHosted` save the provider, then record its check. If the check write fails, the provider stays saved with no check, and the call still returns ok (commented in `src/main/models/calls.ts`).
- **Row 2:** the wizard's step 2 does not redraw the server-type cards above Connect, though the design does; this is a kept difference (design-notes). Row 3's step 3 should keep the same step layout. **Settled in row 3:** step 3 keeps the title row and the step pills, and its picker and results are the kept differences in design-notes.
- **Row 2:** the pull request's CI ([run 48718465172](https://github.com/leeray75/sdd-harness/actions/runs/48718465172)) passed every job. The smoke e2e was run with the build this time.
- **Row 1:** the planner's BASE_TOOLS include write_file and edit_file, but the tools table draws "—" for its Edit source files (the spec's fixed table). The drift test checks only the qualified cells. **Settled in row 3 (D66, G8):** the planner's "until you approve" qualifier names write_file and edit_file, and the drift test checks both; Edit source files stays "—" for the planner.
- **Row 1:** `src/renderer/shell/PlaceholderPage.tsx` and its CSS have no importer now. They were not deleted (no delete tool in the build); remove them in a cleanup.
- **Row 1:** T4's manual check (the Models page in `pnpm dev` with an empty store) was not run; the e2e covers the seeded page only.
- **Row 1:** the merge of PR #60 turned `main` red ([run 48671135326](https://github.com/leeray75/sdd-harness/actions/runs/48671135326)): `tests/e2e/smoke.spec.ts` lists the bridge's members and lacked `models`. Fixed in `fix/p8-smoke-bridge-keys`. A build that adds a bridge member must run the smoke e2e too.
- **Row 1:** the models e2e (`tests/e2e/models.spec.ts`) seeds keys through the dev secrets pipe, as the test-only path. `p8-add-server` can reuse that helper for its key tests.
- **Row 3 (p8-test-and-assign), settled by revision 1 (2026-12-11):** Save and use keeps a writer's or reviewer's backup when its previous model did not pass Use tools, and the card line says so; G4 stays strict. The earlier question is below for the record.
- **Row 3 (p8-test-and-assign), was open:** Save and use moves a job's previous model to its backup slot (G7). The tool-use rule refuses a writer or reviewer backup whose model is untested or did not pass Use tools (G4, which says the rule covers backup slots). So a writer or reviewer whose previous model never passed Use tools cannot be changed through Save and use. The build follows the spec as written and shows the refusal in the Next bar; the e2e seeds an empty writer slot. Candidates: keep the rule for backups and let the old model be dropped; allow an old model in the backup slot; or show the backup as "Not set" when it would be refused.
- **Row 3, not yet run:** the live suite (`pnpm test:live`) has not been run against a real model, so the edit-and-run probe is unproven on real servers. The fixtures `tests/fixtures/probes/<format>/edit-turn1..3.sse` were hand-built to the probe's rules, not recorded; `pnpm record:probes` re-records them from agentgateway, and the probe's pass rule is checked against the recording before it is written.
- **Row 3:** the speed a summary keeps is indicative (D28). A fast local stream can show a large figure, so the store bounds speed far above any real stream rather than at a server's rate.
- **Row 3:** the models e2e runs its whole flow against a fake server on 127.0.0.1 (`startProbeModelServer`); the fake answers the probes' own turns by what the request offers, so the probe rules are checked on the wire.
- **Row 3:** each probe lists the server's models first (one extra `/v1/models` request per probe), to read the context window. It is cheap, but a later row could reuse the listing step 3 already made.
- **Row 3:** two unit tests flaked once each in a full local run on Windows (`build-calls.test.ts`, and `tool-command.test.ts` with EPERM) and passed on rerun; CI passed them on all three OSes. Watch for a repeat.
- **Row 3:** a JSDoc comment in `src/renderer/models/ModelsPage.tsx` sits above the wrong function after the `onCrumb` change; cosmetic, fix in a cleanup.
- **Row 4 (p8-routing-and-self-hosted-only), Custom left for later:** the Custom model policy (each project picking its own model per job) is not built. A project file that holds `custom` is treated as Use my defaults by routing, and Custom stays disabled with its reason in the wizard and the Rules dialog. It needs a store field, a per-job picker and tests (D67 options).
- **Row 4:** routing takes the dev model from `resolveDevModel` once at start (D67). The Reads big files job has no routing, because no job runs it yet; its row shows "Not used yet".
- **Row 4:** the Change button's model picker is not built; the card's reason points to Models and agents. Backups and the switch-over (row 5) are not used by routing. **Settled in row 5 (D68):** routing resolves the backup and the jobs switch to it.
- **Row 5 (p8-backup-switch-over), a connection cut off mid-stream:** the SDKs pass undici's `terminated` through unwrapped, so it read as `unknown` and was never retried. `toProviderError` (`src/agent/provider/errors.ts`) now reads it, and a socket code on the error or its cause, as `network`. `tests/unit/provider-broken-stream.test.ts` proves it against a local server for both formats.
- **Row 5:** a server that accepts a request and never answers switches only after the SDK's own long time-out; a shorter time-out is left as a follow-up (the spec's non-goal).
- **Row 5:** the live suite (`pnpm test:live`) was not run: the switch is proved by unit tests, a build-level test and the e2e on two fake servers on 127.0.0.1, not against real servers.
- **Row 5:** `tests/unit/model-view-card.test.tsx` is not run by Vitest, whose include is `tests/unit/**/*.test.ts` (it is only type-checked, by `tsconfig.web.json`). New render tests are named `.test.ts` and use `createElement`; the old file could be renamed and its tests run.
- **Row 5:** a backup that is the same provider as a main model that is offline is still tried (the switch does not read the offline record), and a failed backup request marks its own provider offline after its retry.
- **Row 3:** the pull request's CI ([run 48848636135](https://github.com/leeray75/sdd-harness/actions/runs/48848636135)) passed every job.
- **Row 5, white scroll bars:** the app draws the system's light scroll bars on its dark pages (no `color-scheme` is set), and at 1280 by 800 the Models page shows two. Not caused by this row; phase 9's states and accessibility work can fix it.
- **Row 5, a slow test fixed on the pull request:** the one retry waits 2 seconds, so `planner-chat.spec.ts`'s server-error case could pass its 5-second limit on a slow runner. It now waits up to 20 seconds. The pull request's CI ([run 49040616211](https://github.com/leeray75/sdd-harness/actions/runs/49040616211)) passed every job, with no test retried.
- **Session export:** no session export exists yet. The feature that adds one must keep keys out of it (PRD F6).

## Phase summary

Phase 8 is done (2026-12-12). Models and agents works from adding a server to running a build on it:

- **The overview:** provider cards, Who does what with a backup per job and its warnings, and the read-only tools table. Providers are kept in app data, with their keys in the keychain (row 1, D64).
- **Adding models:** the Add a self-hosted server wizard with its presets, the Add provider dialog for Anthropic and OpenAI, Remove, and Test connection (row 2, D65).
- **Test and assign:** three tests per model, the "Good for" labels, and the rule that a model that did not pass Use tools can't write or review code (row 3, D66).
- **Routing and Self-hosted only:** each job uses its saved model, and a Self-hosted only project can't send a request to any other host (row 4, D67).
- **The backup:** a failing model hands its job to its backup after one retry, the app says so, and an offline provider shows in red (row 5, D68).

Definition of done:

- **All F6 acceptance criteria pass:**
  - **Keys never appear in logs, project files or exported sessions:** every log line goes through the redactor (`redact.test.ts`, `model-key.test.ts`); no key is in `models.json` or on the page (`models.spec.ts`); the jobs hold the key in memory only (D67). No session export exists yet.
  - **With "self-hosted only", no request leaves the configured hosts:** `self-hosted-only.test.ts`, also with a failing server and its backup.
- **The three screens match their designs:** compared at 1440 by 900 with `Providers.png`, `Models2Add.png` and `Models3Test.png` in row 5. The kept differences are in design-notes §7.
- **With self-hosted only, a test proves no request leaves the configured hosts:** the same test.

Decisions added: D64 to D68. Left for later:

- **The Custom model policy** (each project choosing its own model per job), and changing a model from the Workspace;
- **the live suite** (`pnpm test:live`) against real servers, which no row ran;
- the follow-ups above (none blocks phase 9).
