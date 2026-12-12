# Plan: Backup switch-over

Ticket:
Status: approved
Date: 2026-12-12

## Objective

When a job's model fails, the job moves to its backup model and carries on, and the app says so. A model that can't be reached shows in red. This is row 5, the last row of Phase 8 (F6), so it also checks the three Models screens against their designs.

## Scope

- **In:**
  - One retry, then the switch to the backup, for the planner chat and the build's writer and reviewer.
  - A line in the build's activity log, and a saved line in the chat, for each switch.
  - The offline state: red on the Builds page's agent cards, on a new Models button in the Workspace header, and on the provider's card in Models and agents.
  - The Models button: shows the models in use and opens Models and agents.
  - The check of Providers, Add a server and Test and assign against their designs, with small fixes and the kept differences written down.
  - Docs: CHANGELOG, D68, and every doc the work makes stale.
- **Out:**
  - Changing a model from the Workspace (a picker), and the Custom model policy.
  - Checking servers in the background. The offline state comes from real requests and from Test models on the saved provider.
  - A backup for Reads big files, because no job runs it yet.
  - A backup for the dev model. It has none.
  - A new time limit for a server that accepts a request and never answers.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| When to switch | Retry once, then switch. This covers: can't be reached, server error, too busy. A refused key switches at once. A request the model rejects as wrong does not switch | Switch at once with no retry; switch only when unreachable or on a server error |
| How long the job stays on the backup | Until that job ends: the rest of the build, or of the chat reply. The next one tries the main model first | Try the main model again on every request |
| The Models button | A simple button that shows the models, turns red with the word "offline", and opens Models and agents | A button with a model picker; no button |
| Where a chat says it switched | A small saved line in the chat | No note in the chat |

Defaults taken, not asked:

- **Names:** feature `p8-backup-switch-over`, branch `feature/p8-backup-switch-over` from `main`, no ticket, as in rows 1 to 4.
- **Self-hosted only still wins.** A backup that is not on a private server is never used in such a project, and the host guard covers the backup too.
- **No usable backup:** the job fails as it does today, after the one retry. A backup that is not set, is the same model as the main one, or whose provider or key is missing counts as no backup.
- **The backup fails too:** the job ends with the backup's error. There is no third model.
- **A reply that breaks off half way:** the unfinished part is dropped and the backup writes that reply again. Tool calls in an unfinished reply have not run, so nothing runs twice.
- **The reviewer's backup may be the writer's model.** "Must differ from the writer" stays a warning, as it is today.
- **What counts as offline:** can't be reached, or a server error. A busy server or a refused key switches the job and is named in the line, but is not shown as offline.
- **When offline clears:** the next request or Test models run that works, an edit or removal of the provider, or an app restart. It is kept in memory only.

## Approach

1. **Routing** (`src/main/models/routing.ts`): a resolved job also carries its backup, checked by the same rules as the main model (saved provider, readable key, Self-hosted only, host guard).
2. **The switch** (new `src/main/models/failover.ts`): wraps the main and the backup adapters in one `Provider`. It retries once after 2 seconds, then switches and stays switched for its life: one per job of a build, one per chat reply. Stop ends the wait at once.
3. **A reply that restarts** (`src/agent/provider/types.ts`, `src/agent/loop.ts`, `src/main/workflow/job-runner.ts`, `src/shared/chat-run.ts`): one new stream event, `restart`, clears the unfinished text in the loop, the runner and the chat window.
4. **The offline record** (new `src/main/models/health.ts`): which providers are offline, in memory, with a push to the window. The model state call and the models overview read it.
5. **The log and the chat line** (`src/shared/build-activity.ts`, `build-docs.ts`, `chat-sessions.ts`, `src/main/workflow/build-calls.ts`, `src/main/chat/runs.ts`): a `model-switched` app event with fixed texts, the ledger's model line showing the backup in use, and a `model-switched` chat line.
6. **The window:** the red state on the agent cards (`src/shared/build-main.ts`, `src/renderer/builds/BuildMain.tsx`), the Models button (`src/renderer/workspace/`), and the provider card (`src/shared/models-overview.ts`).
7. **Design check:** the three screens at 1440 by 900 against their PNGs; fix small drifts, and list the rest in `docs/design-notes.md`.
8. **Tests and docs:** unit tests for each rule, an e2e with a fake main server that fails and a fake backup that answers, then the docs.

Lines in the log and the chat hold fixed words and the two model names only: never an address, a key or a server's own text.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| A backup per job is already saved, and routing ignores it | `src/shared/models-overview.ts` (`JobSlot.backup`); header of `src/main/models/routing.ts` |
| The store refuses a writer or reviewer backup that did not pass Use tools | D66; row 3's follow-ups in `docs/phases/phase-08-progress.md` |
| Job adapters make no retry today | `maxRetries: 0` in `src/main/models/routing.ts` |
| Failures already have fixed kinds with no server text | `ProviderErrorKind` in `src/agent/provider/types.ts`; `src/agent/provider/errors.ts` |
| Tool calls run only after the whole reply has arrived | `streamReply` and `runAgentLoop` in `src/agent/loop.ts` |
| The message history is the same for both wire formats, so a backup can continue it | `Message` in `src/agent/provider/types.ts`, used by both adapters |
| A build keeps one runner per job for its whole life | `runnerFor` in `src/main/workflow/build-calls.ts` |
| The Models button is not built, and its place in the header is free | `docs/design-notes.md` lines 485 and 526 |
| The design asks for the red state and the activity log line | `docs/design-notes.md` section 9, "Provider offline" |
| `main` is green | CI run 48941504401 on `7e6cc60` |

## Risks

- **A smaller backup model may not fit a long history.** It then rejects the request and the job fails with that error. The e2e and the fixed text show which model failed.
- **A server that hangs without answering** switches only after the SDK's own long time-out. Left as a follow-up.
- **The window's chat could show old text after a restart.** An e2e case breaks a reply half way and checks the text.
- **The build is larger than rows 1 to 4** (about 8 tasks). If it grows, the design check can move to its own small row.

## Open questions

None.
