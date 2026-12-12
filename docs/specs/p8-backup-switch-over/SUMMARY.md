# Summary Report: p8-backup-switch-over

Ticket: none Date: 2026-12-12
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor sonnet; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

A job whose model fails now gets one retry after 2 seconds, then moves to its backup model and stays there until the job ends: one build, or one chat reply (G1, G2). A reply that breaks off half way is started again, with the broken part removed (G3). The build's activity log, its ledger and its report, or a saved line in the chat, say that the job switched and why (G5). A provider that can't be reached or has a server error shows in red on the agent card, on the new Models button in the Workspace header and on its card in Models and agents, until it works again (G4, G6, G7). A Self-hosted only project never uses a backup that is not on a private server. The three Models screens were compared with their designs, and two small drifts were fixed (G8).

## Files changed

Product files (group 1), with the docs of the product:

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/main/models/routing.ts | edited | A saved route carries the job's backup (`planBackup`, built with its own key and host guard, null on any failed rule) and the guard's refused-request count (`blocked`); the state rows carry `offline`. | T1, T7 |
| src/agent/provider/types.ts | edited | New `restart` stream event. | T2 |
| src/agent/loop.ts | edited | Handles `restart`: drops the reply's text, tool calls and usage, calls `onRestart` with the text to keep. | T2 |
| src/agent/probes/stream.ts | edited | The probe's stream reader handles `restart` (exhaustive reader). | T2 |
| src/agent/provider/errors.ts | edited | A connection cut off mid-stream (undici `terminated`, socket codes) maps to `network`, so a reply that breaks off is retried. | T8 |
| src/main/workflow/job-runner.ts | edited | `onRestart` on the request; the runner's own streamed copy is set to the text to keep. | T2 |
| src/shared/chat-run.ts | edited | Chat run events `restart` and `switched`; `switched` on the run state; optional `offline` on the model state rows. | T2, T5, T7 |
| src/main/chat/runs.ts | edited | One switch per reply (`createFailover`), `run.text` reset on restart, `switched` pushed, kept in the state and saved with the reply; `health` and `wait` options. | T2, T4, T5 |
| src/main/models/failover.ts | created | The switch: failure table, one retry with an injected wait, stays switched, guard-blocked requests neither retried nor switched, `restart` before a retry or a switch. | T3 |
| src/main/models/health.ts | created | The in-memory offline record with a push on change only. | T3 |
| src/main/models/calls.ts | edited | Listing and probe on a saved provider clear the offline record; the snapshot and the push carry the offline ids. | T4 |
| src/main/models/store.ts | edited | `onProviderEdited` called after an edit or a removal (clears the offline record). | T4 |
| src/main/models/state-call.ts | edited | The model state rows get the `offline` flag from the record. | T7 |
| src/main/workflow/build-calls.ts | edited | One switch per job per build in `runnerFor`; the controller is told of a switch; the ledger's initial model names are cleaned; `health` and `wait` options. | T4, T5 |
| src/main/workflow/build-loop.ts | edited | `modelSwitched(job, info)`: updates the ledger's model text and records the `model-switched` app event; the model object is copied. | T5 |
| src/main/activity/recorder.ts | edited | Cleans and bounds a `model-switched` event's names before it is stored. | T5 |
| src/main/index.ts | edited | Creates the offline record and wires it to the models push, the store, the model state call, the chat runs and the build calls. | T4, T7 |
| src/main/sessions/store.ts | edited | Saves and checks the optional `switched` field of an assistant reply. | T5 |
| src/shared/model-switch.ts | created | The four causes and words, the model-name check and clean-up, the chat, activity and ledger texts, and the backup text parser. | T5 |
| src/shared/chat-sessions.ts | edited | `switched` on the assistant message line: exact-key parser, old lines still read. | T5 |
| src/shared/build-activity.ts | edited | The `model-switched` app event: type, parser (exact fields) and line text. | T5 |
| src/shared/models-overview.ts | edited | `ModelsSnapshot.offline`; `statusOf`, `providerCards` and `connectedCount` take the offline ids. | T7 |
| src/shared/build-main.ts | edited | Agent cards carry `offline` (build not done, writer or reviewer only). | T7 |
| src/shared/models-button.ts | created | The Models button's text, accessible name and offline flag. | T7 |
| src/renderer/workspace/ModelsButton.tsx | created | The Models button: a real button, no arrow, red when offline. | T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | The button at the end of the title row; `restart` and `switched` run events; the run state's `switched`. | T2, T5, T7 |
| src/renderer/workspace/ChatView.tsx | edited | The switch event line above a saved and a live reply. | T5 |
| src/renderer/workspace/Workspace.css | edited | The Models button styles, tokens only. | T7 |
| src/renderer/builds/BuildMain.tsx | edited | The red agent card with its "offline" chip. | T7 |
| src/renderer/builds/BuildMain.css | edited | The red card and the chip row, tokens only. | T7 |
| src/renderer/builds/BuildsPage.tsx | edited | Reads the model state's offline flags for the agent cards. | T7 |
| src/renderer/App.tsx | edited | Passes the model state to the Builds page. | T7 |
| src/renderer/models/ModelsPage.tsx | edited | The provider cards and the count read the offline ids. | T7 |
| src/renderer/models/ModelsPage.css | edited | Design line height 1.2 and a regular-weight tools column (G8 fixes). | T9 |
| src/renderer/models/AddServerWizard.css | edited | Design line height 1.2 (G8 fix). | T9 |
| src/renderer/models/TestAssign.css | edited | Design line height 1.2 (G8 fix). | T9 |
| tsconfig.node.json | edited | `offline-ui.test.ts` is a render test: excluded from the Node project. | T7 |
| tsconfig.web.json | edited | `offline-ui.test.ts` is type-checked in the web project. | T7 |
| tests/unit/routing.test.ts | edited | Backup tests (AC1); the dev route's expectation. | T1 |
| tests/unit/restart-event.test.ts | created | Loop, runner and chat-run tests of `restart` (AC3). | T2 |
| tests/unit/failover.test.ts | created | Every row of the failure table, the wait, staying switched, no backup, a failing backup, a blocked request, Stop, restarts and the offline record (AC2, AC4). | T3 |
| tests/unit/chat-runs.test.ts | edited | The injected wait and two-attempt scripts for retried kinds; switch tests (one reply only, live state, offline record). | T4 |
| tests/unit/build-calls.test.ts | edited | The runner gets the job's switch wrapper; the test checks each request reaches its own model. | T4 |
| tests/unit/build-switch.test.ts | created | A whole build whose writer's main model fails part way (AC9). | T5 |
| tests/unit/models-health.test.ts | created | What clears the offline record, and the snapshot and the push (AC4). | T4 |
| tests/unit/model-switch.test.ts | created | The four causes' texts, the records, bad records, old session files and old ledgers (AC5). | T5 |
| tests/unit/self-hosted-only.test.ts | edited | The no-leak test with a failing private server, a hosted or non-private backup, and a private backup (AC6). | T6 |
| tests/unit/model-state.test.ts | edited | The `offline` flag on the rows. | T7 |
| tests/unit/offline-ui.test.ts | created | Agent card, Models button and provider card renders and derivations (AC7). | T7 |
| tests/unit/offline-css.test.ts | created | Red tokens only, no hex, the focus ring stays (AC7). | T7 |
| tests/unit/provider-broken-stream.test.ts | created | A cut-off stream is a `network` failure, for both formats, against a local server. | T8 |
| tests/e2e/backup-switch.spec.ts | created | Two fake servers on 127.0.0.1: main fails and the backup answers, the Models button is red and opens Models, the main works again; and a reply that breaks off half way (AC8). | T8 |
| tests/support/fake-sse-server.ts | edited | `breakAfterEvents` and `breakDelayMs` for a reply that breaks off. | T8 |
| tests/fixtures/chat/partial.sse | created | A reply with a marked part that is cut off. | T8 |
| tests/fixtures/chat/main-again.sse | created | The main server's reply after it works again. | T8 |
| docs/decisions.md | edited | D68. | T10 |
| CHANGELOG.md | edited | The entry under `## [Unreleased]`. | T10 |
| CLAUDE.md | edited | The Models part names the new code; decisions D1 to D68. | T10 |
| docs/PRD.md | edited | F6 "built so far". | T10 |
| docs/workflow-engine.md | edited | The Models, Chat sessions and Build view parts, and the code list. | T10 |
| docs/design-notes.md | edited | The Models button and Provider offline lines, and G8's result for each screen. | T9, T10 |
| docs/phases/phase-08-models-agents-ui.md | edited | Row 5, the definition-of-done items. | T10 |
| docs/phases/phase-08-progress.md | edited | D68, and the follow-ups. | T10 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p8-backup-switch-over/PLAN.md | created | The approved plan | planning |
| docs/specs/p8-backup-switch-over/SPECS.md | created | The approved spec | planning |
| docs/specs/p8-backup-switch-over/SUBTASK.md | created | The ticket draft (no tracker, not published) | planning |
| docs/specs/p8-backup-switch-over/tasks.md | created | The tasks, all ticked | T1 to T11 |
| docs/specs/p8-backup-switch-over/build-ledger.md | created | The build's rounds and decisions | build |
| docs/specs/p8-backup-switch-over/changes.md | created | The implementor's file notes | build |
| docs/specs/p8-backup-switch-over/SUMMARY.md | created | This report | build |

`changes.md` and git agree on every product file. `bash.exe.stackdump` is untracked, was there before the build, and is left out of the commit.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | met | Backup cases in `tests/unit/routing.test.ts` |
| AC2 | met | `tests/unit/failover.test.ts`, every row of the failure table |
| AC3 | met | `tests/unit/restart-event.test.ts` |
| AC4 | met | `tests/unit/failover.test.ts`, `tests/unit/models-health.test.ts` |
| AC5 | met | `tests/unit/model-switch.test.ts` |
| AC6 | met | `tests/unit/self-hosted-only.test.ts`. With the backup's policy check removed by hand, 3 tests failed; the check is back |
| AC7 | met | `tests/unit/offline-ui.test.ts`, `tests/unit/offline-css.test.ts` |
| AC8 | met | `tests/e2e/backup-switch.spec.ts`, 2 passed, run again by the orchestrator. The fake servers close in `afterEach`, which also runs after a failure, not in a `finally`. The smoke, models and workspace e2e passed |
| AC9 | met | `tests/unit/build-switch.test.ts` |
| AC10 | met | The result for each screen is in `docs/design-notes.md`. See the scroll bars under Open issues |
| AC11 | met | D68, `CHANGELOG.md`, and each doc of G9 |
| AC12 | met | Run again by the orchestrator: typecheck, lint and format:check pass; 193 test files, 3850 passed, 69 skipped |

## Needs a runtime check

- **Two copy tests fail on this PC:** `chat-sessions.spec.ts:231` and `documents-pane.spec.ts:361` read an empty clipboard. The Windows clipboard itself is not working here: a plain `Set-Clipboard` in PowerShell fails too ("Requested Clipboard operation did not succeed"). This work does not touch the Copy code. CI must show both green before the merge. The rest of the full local e2e: 116 passed, 2 skipped.
- **macOS and Linux:** the e2e ran on Windows only. CI covers the other two.
- **Real model servers:** no run against one; the tests use fake servers on 127.0.0.1.

## Review ledger

### Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | `bash.exe.stackdump` (stray crash dump) | REJECT | It was there before this build, and the user's rule is never to delete it and never to commit it | none |
| R1-2 | minor | `tasks.md:15` (T11 not ticked) | ACCEPT | The four checks pass, in two separate runs | T11 ticked |

### Revision 0, round 2 (PASS)

No findings.

## Spec revisions

none

## Rejected findings

- **R1-1:** delete `bash.exe.stackdump`. Rejected, because the user's standing rule keeps the file and leaves it out of commits.

## Open issues

No finding is open. Noted for later:

- **White scroll bars.** The app draws the system's light scroll bars on its dark pages, and at 1280 by 800 the Models page shows two. Nothing in this work sets them. Seen by the orchestrator in the screenshots, not raised by the review.
- **The ledger names the backup at its next write,** which is the end of the step the switch happened in. Until then the agent card shows the main model's name, with its "offline" chip already red (D68).
- **A server that accepts a request and never answers** switches only after the SDK's own long time-out (a non-goal of the spec).

## Git state

Branch `feature/p8-backup-switch-over`; approved; committed and pushed in the commit that adds this report.

## Next steps

Open the pull request, merge it when CI is green on every job, then close the spec.
