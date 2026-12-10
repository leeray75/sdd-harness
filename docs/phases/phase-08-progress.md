# Phase 8 progress: Models and agents (F6)

Status: in progress · Started: 2026-12-10

| #   | Feature                         | Goal                                                                                                                                                                                                                                          | Status  | Spec | Commit |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---- | ------ |
| 1   | p8-providers-overview           | A provider store in app data (keys in the keychain), the saved "Who does what" with a backup per job, and the Models page overview: provider cards, the Add a self-hosted server card, Who does what with warnings, the read-only tools table | pending |      |        |
| 2   | p8-add-server                   | The Add a server wizard's first two steps (preset cards, name, address, optional key and headers, the private-server checkbox), saving the server and its key, Test connection (listing), and Add provider for Anthropic and OpenAI keys      | pending |      |        |
| 3   | p8-test-and-assign              | The three probes per model (chat, use tools, the new edit a file and run tests), context and speed, good-for labels, the wizard's Test and assign step and the assignment rules (a model that fails tool use can't write or review code)      | pending |      |        |
| 4   | p8-routing-and-self-hosted-only | The planner chat and build jobs use the saved assignments instead of the dev spike model (D52), a per-project override including "self-hosted only", enforced in the provider client, with a test that no request leaves the configured hosts | pending |      |        |
| 5   | p8-backup-switch-over           | The provider offline state (red agent card and model button), the switch to the job's backup model when a provider fails, logged in the activity log, and the three Models screens checked against their designs                              | pending |      |        |

## Decisions added

- (none yet)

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

- (none yet)

## Phase summary

(written when the phase is done)
