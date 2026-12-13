# Changes: p9-usage-tracking

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/agent/provider/openai.ts | edited | `toUsage` takes `cached_tokens` and `cache_write_tokens` out of `prompt_tokens` (never below 0) and reports both; on a failed or stopped stream the counts that had arrived are yielded once before the error. | T1 |
| src/agent/provider/anthropic.ts | edited | On a failed or stopped stream the counts that had arrived are yielded once before the error. | T1 |
| tests/unit/agent-provider-openai.test.ts | edited | Cached and cache-write counts out of the input count, absent counts, the floor of 0, and counts reported once before a failure or none; the old cached-token test now expects 6 input. | T1 |
| tests/unit/agent-provider-anthropic.test.ts | edited | The four counts apart, counts reported once before a failing stream, none when none arrived. | T1 |
| src/shared/model-prices.ts | created | The dated price table (2026-12-13, both source addresses), `matchModelName` and `priceOf` with the cache fallbacks and the prompt-length price set. | T2 |
| src/shared/usage.ts | created | Record types and `parseUsageRecord`, `costOfRequest`, the totals, the G6 texts, `UsageView`/`liveTotal`, `sessionSpanOf` and the call's `UsageFigures`. | T2, T7, T8 |
| tests/unit/model-prices.test.ts | created | Table entries, the name match and the names that must not match, price sets below, at and above a limit, each provider kind, null for an unknown name. | T2 |
| tests/unit/usage-totals.test.ts | created | Record parsing, totals by feature, build, session, job and model, two builds of a feature, a session linked part way. | T2 |
| tests/unit/usage-text.test.ts | created | Every text of G6. | T2 |
| src/main/usage/store.ts | created | The usage store: month files, queue and batches, flush, bad lines, 13-month prune, no clear or remove. | T3 |
| tests/unit/usage-store.test.ts | created | The three kinds, a new month, bad lines, failed write, flush, the 13-month limit, records that outlive a new store and a second Start build. | T3 |
| tests/unit/env-boundary.test.ts | edited | The usage store joins the app-data stores that may import `node:fs` (five stores). | T3 |
| src/main/usage/meter.ts | created | `meterProvider`, `meterRoute` and `createKeptUsage`: one record per attempt that reports counts, on its own model. | T4, T5 |
| src/main/models/routing.ts | edited | Each route and backup carries its provider's kind (`providerKind`). | T4 |
| src/main/models/failover.ts | edited | A token report alone no longer counts as the start of a reply, so it sends no extra `restart`. | T4 |
| tests/unit/usage-meter.test.ts | created | A plain request, retry, switch with each model's tokens apart, restart, failure, Stop, a reader that stops, and no extra `restart`. | T4 |
| tests/unit/failover.test.ts | edited | Two cases for the token report and `restart`. | T4 |
| src/main/chat/runs.ts | edited | The reply's token figure is the sum of four counts; each model is metered; the reply keeps its cost and unpriced tokens. | T1, T5 |
| src/main/workflow/build-calls.ts | edited | Meters each job's models, gives each Start build a random id and a `build` record, records each step's length, and exposes `runningSince`. | T5, T7 |
| src/main/index.ts | edited | Creates and prunes the usage store, passes it to the chat and the build, flushes it before quit, sets up the usage call and its push. | T5, T7 |
| tests/unit/usage-wiring.test.ts | created | A chat and a whole build with a change round compared with the requests the providers received, working time with a pause, a restart, and no marker word in the usage files. | T5 |
| src/shared/chat-sessions.ts | edited | A message line may carry optional `cost` and `unpriced` with `tokens`. | T6 |
| src/main/sessions/store.ts | edited | The saved reply keeps `cost` and `unpriced`. | T6 |
| src/renderer/workspace/ChatView.tsx | edited | The reply note reads "14.2k tokens · $0.06"; the cards get the time and cost texts. | T6, T8 |
| tests/unit/usage-chat-reply.test.ts | created | The message line and the session store with and without the new fields. | T6 |
| tests/unit/usage-chat-reply-render.test.ts | created | The reply note for priced, partly priced, unpriced, older, stopped and failed replies. | T6 |
| src/main/usage/calls.ts | created | `harness:usage` with the sender and request checks, and the changed-features list for the push. | T7 |
| src/shared/bridge.ts | edited | The `harness:usage` channel, the `usageChanged` push and `HarnessBridge.usage`. | T7 |
| src/preload/index.ts | edited | The `usage` member of the bridge. | T7 |
| tests/unit/usage-calls.test.ts | created | A bad sender, bad requests, an unknown project, no records, a failed read, the push list. | T7 |
| tests/unit/bridge.test.ts | edited | The bridge's member list and the usage member. | T7 |
| tests/e2e/smoke.spec.ts | edited | `usage` joins the exact member list of `window.harness`. | T7 |
| src/renderer/workspace/usage-hooks.ts | created | `useUsageFigures` and `useNow` (a once-a-second clock only while a step runs). | T8 |
| src/renderer/workspace/BuildCard.tsx | edited | The build card shows its time and cost beside the title. | T8 |
| src/renderer/workspace/BuildCard.css | edited | Tokens-only styles for the build card's head line. | T8 |
| src/renderer/workspace/ReviewResultCard.tsx | edited | "Build total ..." line. | T8 |
| src/renderer/workspace/ReviewResultCard.css | edited | Tokens-only style for that line. | T8 |
| src/renderer/workspace/ShippedCard.tsx | edited | The "32 minutes from ticket to push · $0.58" subtitle. | T8 |
| src/renderer/workspace/ShippedCard.css | edited | Tokens-only style for the subtitle. | T8 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Reads the feature's figures and gives the chat's cards their time and cost. | T8 |
| src/renderer/builds/BuildsPage.tsx | edited | Elapsed and Cost facts above Rounds, with the running step counting up. | T8 |
| tests/unit/usage-cards-render.test.ts | created | The cards, the facts and AC7 (a private server and an unknown name show tokens only). | T8 |
| tests/unit/usage-cards-css.test.ts | created | The stylesheets name no colour of their own. | T8 |
| tests/unit/builds-page-render.test.ts | edited | The facts now show Elapsed and Cost (a dash with no usage). | T8 |
| tsconfig.node.json | edited | The two new render tests are excluded from the Node program. | T6, T8 |
| tsconfig.web.json | edited | The two new render tests are in the web program. | T6, T8 |
| tests/e2e/usage.spec.ts | created | Fake server on 127.0.0.1 (closed in `finally`) that reports tokens: the cost under a reply, then the time and cost on the build, review result and shipped cards and the Builds facts, and a build at the round limit; the captures at 1440 by 900. | T9, T10 |
| tests/unit/build-calls.test.ts | edited | One pre-existing test made robust: a Revise choice that arrives a moment before the controller leaves its ledger write is repeated until taken (the test failed twice in five full runs under load). | T12 |
| docs/design-notes.md | edited | Stale "kept differences" about cost and time corrected, and a new "Built and kept differences (p9-usage-tracking)" section. | T10, T11 |
| docs/decisions.md | edited | D69. | T11 |
| CHANGELOG.md | edited | Entry under `## [Unreleased]`. | T11 |
| CLAUDE.md | edited | Decision range D1 to D69, the reading list and the five app-data stores. | T11 |
| README.md | edited | Status line. | T11 |
| docs/PRD.md | edited | F7 "built so far", with the list-price line. | T11 |
| docs/workflow-engine.md | edited | A Usage section, the Builds facts line and the chat line keys, and the code list. | T11 |
| docs/phases/phase-09-usage-and-pilot.md | edited | Row 1 built. | T11 |
| docs/phases/phase-09-progress.md | edited | D69 and the follow-ups of row 1. | T11 |
| docs/phases/phase-06-progress.md | edited | A follow-up that said the build card has no time and cost line. | T11 |
| docs/specs/p9-usage-tracking/tasks.md | edited | Boxes ticked. | T1 to T12 |
| docs/specs/p9-usage-tracking/changes.md | created | This file. | T12 |
