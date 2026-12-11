# Phase 8 progress: Models and agents (F6)

Status: in progress · Started: 2026-12-10

| #   | Feature                         | Goal                                                                                                                                                                                                                                          | Status  | Spec                                                 | Commit                             |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------- | ---------------------------------- |
| 1   | p8-providers-overview           | A provider store in app data (keys in the keychain), the saved "Who does what" with a backup per job, and the Models page overview: provider cards, the Add a self-hosted server card, Who does what with warnings, the read-only tools table | done    | [SUMMARY](../specs/p8-providers-overview/SUMMARY.md) | `95df297` (PR #60; work `059eb59`) |
| 2   | p8-add-server                   | The Add a server wizard's first two steps (preset cards, name, address, optional key and headers, the private-server checkbox), saving the server and its key, Test connection (listing), and Add provider for Anthropic and OpenAI keys      | done    | [SUMMARY](../specs/p8-add-server/SUMMARY.md)         | `0db28fe` (PR #62; work `3807795`) |
| 3   | p8-test-and-assign              | The three probes per model (chat, use tools, the new edit a file and run tests), context and speed, good-for labels, the wizard's Test and assign step and the assignment rules (a model that fails tool use can't write or review code)      | pending |                                                      |                                    |
| 4   | p8-routing-and-self-hosted-only | The planner chat and build jobs use the saved assignments instead of the dev spike model (D52), a per-project override including "self-hosted only", enforced in the provider client, with a test that no request leaves the configured hosts | pending |                                                      |                                    |
| 5   | p8-backup-switch-over           | The provider offline state (red agent card and model button), the switch to the job's backup model when a provider fails, logged in the activity log, and the three Models screens checked against their designs                              | pending |                                                      |                                    |

## Decisions added

- **D64** (row 1): the models store, `models.json` in app data with keys in the secret store as `provider-<id>`, and the overview read and push.
- **D65** (row 2): the Add a server wizard and Add provider; Test connection runs in main with the key in memory; the window gets header names only; each hosted vendor has one official address.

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
- **Row 2:** the wizard's step 2 does not redraw the server-type cards above Connect, though the design does; this is a kept difference (design-notes). Row 3's step 3 should keep the same step layout.
- **Row 2:** the pull request's CI ([run 48718465172](https://github.com/leeray75/sdd-harness/actions/runs/48718465172)) passed every job. The smoke e2e was run with the build this time.
- **Row 1:** the planner's BASE_TOOLS include write_file and edit_file, but the tools table draws "—" for its Edit source files (the spec's fixed table). The drift test checks only the qualified cells; `p8-test-and-assign` or phase 9 should settle how the table shows the planner's write tools.
- **Row 1:** `src/renderer/shell/PlaceholderPage.tsx` and its CSS have no importer now. They were not deleted (no delete tool in the build); remove them in a cleanup.
- **Row 1:** T4's manual check (the Models page in `pnpm dev` with an empty store) was not run; the e2e covers the seeded page only.
- **Row 1:** the merge of PR #60 turned `main` red ([run 48671135326](https://github.com/leeray75/sdd-harness/actions/runs/48671135326)): `tests/e2e/smoke.spec.ts` lists the bridge's members and lacked `models`. Fixed in `fix/p8-smoke-bridge-keys`. A build that adds a bridge member must run the smoke e2e too.
- **Row 1:** the models e2e (`tests/e2e/models.spec.ts`) seeds keys through the dev secrets pipe, as the test-only path. `p8-add-server` can reuse that helper for its key tests.

## Phase summary

(written when the phase is done)
