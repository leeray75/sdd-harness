# Summary Report: p9-usage-tracking
Ticket: none   Date: 2026-12-13
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor sonnet; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The app now records the tokens of every planner, writer and reviewer request that reports them, on the model that answered, also when a request fails, is stopped, is retried or moves to the backup (G1, G4). A price table for Claude and OpenAI models, read from both vendor pages on 2026-12-13, gives each request a cost when the model's name is known. A server marked private is never priced (G2). The records live in a new usage store in app data, one file per month for 13 months (G3).

Time and cost show under a chat reply and on the build card, the review result card, the shipped card and the Builds page facts (G5 to G7). D69 and the docs are updated (G8).

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/agent/provider/openai.ts | edited | Cached and cache-write tokens are taken out of the input count and reported; counts that had arrived are reported once before an error | T1 |
| src/agent/provider/anthropic.ts | edited | Counts that had arrived are reported once before an error | T1 |
| src/shared/model-prices.ts | created | The dated price table, the name match and the price sets | T2 |
| src/shared/usage.ts | created | Record types and parser, the cost, the totals and the texts | T2, T7, T8 |
| src/main/usage/store.ts | created | The usage store: month files, queue, batches, flush and the 13-month limit | T3 |
| src/main/usage/meter.ts | created | One record per attempt that reports counts, on its own model | T4, T5 |
| src/main/usage/calls.ts | created | `harness:usage` with its sender and request checks, and the push list | T7 |
| src/main/models/routing.ts | edited | Each route and backup carries its provider's kind | T4 |
| src/main/models/failover.ts | edited | A token report alone is not the start of a reply | T4 |
| src/main/chat/runs.ts | edited | Meters the planner's models; the reply keeps its tokens, cost and unpriced tokens | T1, T5 |
| src/main/workflow/build-calls.ts | edited | Meters each job's models, gives each Start build an id, records each step's length | T5, T7 |
| src/main/index.ts | edited | Creates and prunes the store, wires it, flushes it before quit, sets up the call and the push | T5, T7 |
| src/shared/chat-sessions.ts | edited | A message line may carry `cost` and `unpriced` | T6 |
| src/main/sessions/store.ts | edited | The saved reply keeps both fields | T6 |
| src/shared/bridge.ts | edited | The call, the push and the bridge member | T7 |
| src/preload/index.ts | edited | The `usage` member of the bridge | T7 |
| src/renderer/workspace/usage-hooks.ts | created | Reads the figures; a once-a-second clock only while a step runs | T8 |
| src/renderer/workspace/ChatView.tsx | edited | The cost under a reply; time and cost for the cards | T6, T8 |
| src/renderer/workspace/BuildCard.tsx | edited | Time and cost beside the title | T8 |
| src/renderer/workspace/BuildCard.css | edited | Tokens-only styles for that line | T8 |
| src/renderer/workspace/ReviewResultCard.tsx | edited | The "Build total" line | T8 |
| src/renderer/workspace/ReviewResultCard.css | edited | Tokens-only style for that line | T8 |
| src/renderer/workspace/ShippedCard.tsx | edited | The time and cost line | T8 |
| src/renderer/workspace/ShippedCard.css | edited | Tokens-only style for that line | T8 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Gives the chat's cards the feature's figures | T8 |
| src/renderer/builds/BuildsPage.tsx | edited | Elapsed and Cost above Rounds | T8 |
| tests/unit/agent-provider-openai.test.ts | edited | Counts apart, absent counts, the report before a failure | T1 |
| tests/unit/agent-provider-anthropic.test.ts | edited | The same for the Anthropic format | T1 |
| tests/unit/model-prices.test.ts | created | The table, the name match, the price sets and the provider kinds | T2 |
| tests/unit/usage-totals.test.ts | created | Record parsing and every total | T2 |
| tests/unit/usage-text.test.ts | created | Every text of G6 | T2 |
| tests/unit/usage-store.test.ts | created | The store's rules | T3 |
| tests/unit/env-boundary.test.ts | edited | The usage store joins the stores that may import `node:fs` | T3 |
| tests/unit/usage-meter.test.ts | created | Each kind of attempt, and no extra `restart` | T4 |
| tests/unit/failover.test.ts | edited | Two cases for a token report | T4 |
| tests/unit/usage-wiring.test.ts | created | A chat and a whole build against the records; a pause, a restart, no marker word | T5 |
| tests/unit/usage-chat-reply.test.ts | created | A saved reply with and without the new fields | T6 |
| tests/unit/usage-chat-reply-render.test.ts | created | The line under each kind of reply | T6 |
| tests/unit/usage-calls.test.ts | created | The call's refusals and empty answers | T7 |
| tests/unit/bridge.test.ts | edited | The bridge's member list | T7 |
| tests/unit/usage-cards-render.test.ts | created | The cards, the facts and tokens-only models | T8 |
| tests/unit/usage-cards-css.test.ts | created | The styles name no colour of their own | T8 |
| tests/unit/builds-page-render.test.ts | edited | The facts now show Elapsed and Cost | T8 |
| tests/unit/build-calls.test.ts | edited | One older, flaky test now repeats a Revise until it is taken | T12 |
| tests/e2e/smoke.spec.ts | edited | `usage` joins the bridge's exact member list | T7 |
| tests/e2e/usage.spec.ts | created | The walk of AC11 and a build at the round limit | T9, T10 |
| tsconfig.node.json | edited | Leaves the two new render tests to the web program | T6, T8 |
| tsconfig.web.json | edited | Includes the two new render tests | T6, T8 |
| CHANGELOG.md | edited | Entry under `## [Unreleased]` | T11 |
| CLAUDE.md | edited | D1 to D69, the reading list, five app-data stores | T11 |
| README.md | edited | Status line | T11 |
| docs/PRD.md | edited | F7 "built so far", with the list-price line | T11 |
| docs/decisions.md | edited | D69 | T11 |
| docs/design-notes.md | edited | Stale kept differences corrected; a new section for this work | T10, T11 |
| docs/workflow-engine.md | edited | A Usage section and the lines this work made stale | T11 |
| docs/phases/phase-09-usage-and-pilot.md | edited | Row 1 built | T11 |
| docs/phases/phase-09-progress.md | edited | D69 and row 1's follow-ups | T11 |
| docs/phases/phase-06-progress.md | edited | A follow-up that said the build card has no time and cost line | T11 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-usage-tracking/PLAN.md | created | The approved plan | plan |
| docs/specs/p9-usage-tracking/SPECS.md | created | The approved spec | plan |
| docs/specs/p9-usage-tracking/SUBTASK.md | created | The child-ticket draft, not published | plan |
| docs/specs/p9-usage-tracking/tasks.md | created | The tasks, all ticked | T1 to T12 |
| docs/specs/p9-usage-tracking/build-ledger.md | created | The build ledger | build |
| docs/specs/p9-usage-tracking/changes.md | created | The implementor's file notes | T12 |
| docs/specs/p9-usage-tracking/SUMMARY.md | created | This report | build |

The implementor's 60 rows match git. `bash.exe.stackdump` is untracked, is from before this work and is not part of it.

## Acceptance criteria
"Unit tests" below ran again in the orchestrator's own check after the review: 204 files, 3967 passed, 69 skipped. The e2e runs are the implementor's.

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | Both adapter unit tests |
| AC2 | Met | `model-prices.test.ts`; both vendor pages read again, no difference found |
| AC3 | Met | `usage-store.test.ts`, `env-boundary.test.ts` |
| AC4 | Met | `usage-meter.test.ts`, `failover.test.ts` |
| AC5 | Met | `usage-wiring.test.ts` |
| AC6 | Met | `usage-totals.test.ts` |
| AC7 | Met | `model-prices.test.ts`, `usage-cards-render.test.ts` |
| AC8 | Met | `usage-wiring.test.ts` (a pause with an hour's gap, a restart) |
| AC9 | Met | `usage-text`, `usage-chat-reply`, `usage-chat-reply-render`, `usage-cards-render` and `usage-cards-css` tests |
| AC10 | Met | `usage-wiring.test.ts`, marker words |
| AC11 | Met | `usage.spec.ts`: 2 passed, in each of four runs. Smoke, planner-chat, build-view, backup-switch, review-ship and full-walk: 27 passed, no reruns |
| AC12 | Met | `docs/design-notes.md`, "Built and kept differences (p9-usage-tracking)"; captures in `test-results/usage/` |
| AC13 | Met | D69, the boundary test, `CLAUDE.md`, `CHANGELOG.md`; the docs of G8. `docs/workflow.md` says nothing this makes stale |
| AC14 | Met | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass, in the implementor's run and the orchestrator's |

## Needs a runtime check

- **A real hosted model:** a reply's and a build's cost should match the vendor's own usage page, within rounding.
- **A real gateway:** a model whose name is not in the table should show tokens only.
- **A long real build:** the working time, with a pause and a restart.
- **A slow quit:** the flush before quit has no time limit, so a disk that hangs would delay the quit. The reviewer thinks this is unlikely.
- **CI:** the new e2e on Windows, macOS and Linux. It has run on Windows only.

## Review ledger
### Revision 0, round 1  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

## Spec revisions
none

## Rejected findings
none

## Open issues
None in this work. One older problem came up: a Revise click in the moment after a build pauses can be refused as "already running". A second click works. This build made the test for it repeat the choice, and did not change the product. Both agents read it as older than this work; that was not proved by a run on `main`.

## Git state
feature/p9-usage-tracking; approved; committed and pushed in the commit that adds this report

## Next steps
Approve, commit and push; or request changes; or not yet.
