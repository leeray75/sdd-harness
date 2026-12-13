# Plan: Usage tracking

Ticket:
Status: approved
Date: 2026-12-13

## Objective

The app records the tokens of every model request, works out the cost where a price is known, and shows time and cost where the designs draw them. This is row 1 of Phase 9 (F7). The Usage and budgets tab (row 2) and the pilot metrics (row 5) read what this row records.

## Scope

- **In:**
  - A usage store in app data: one record per model request, and one time record per writer or reviewer step.
  - Records from the planner chat, the writer and the reviewer, change rounds included. A request counts on the model that answered it, also after a switch to the backup.
  - Tokens the provider reported before a failure, a Stop or a restarted reply.
  - A price table shipped with the app for Claude and OpenAI models, and the cost rule.
  - The cost beside the tokens under a chat reply.
  - Time and cost on the build card, the review result card, the shipped card and the Builds page facts.
  - Docs: CHANGELOG, D69, and every doc the work makes stale.
- **Out:**
  - The Usage and budgets tab, price editing and budgets (row 2).
  - Pilot metrics and the export (row 5). The job and the private flag are recorded for them.
  - A time or cost estimate before a build ("About 10 min · $0.30–0.60").
  - Time per review round ("4 min 12 s" on a round card).
  - Usage of Test models and Test connection. They belong to no project or job.
  - Fast, batch, regional and discounted prices. The app sends none of those requests and can't see a discount.
  - Any telemetry.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Where prices come from | A dated table shipped with the app now; row 2 lets the user override it | Shipped table only; only prices the user enters |
| A server that is not marked private | Show the cost when the model's name is in the price table, otherwise tokens only. A private server always shows tokens only | Tokens only for every server |
| A total where only some tokens have a price | The cost plus the unpriced tokens, for example "$0.31 + 12.4k tokens". With nothing priced, the tokens alone | The known cost only; tokens only |
| A build's elapsed time | Working time only: the writer's and the reviewer's steps. Pauses, waits for the user and time with the app closed are left out | Start to finish on the clock |
| Keeping records | 13 months, in one file per month. Removing a project or a provider keeps its records | 13 months, deleted on removal; forever |

Defaults taken, not asked:

- **Names:** feature `p9-usage-tracking`, branch `feature/p9-usage-tracking` from `main`, no ticket, as in the earlier phases.
- **The cost is fixed when the request is recorded.** A later price change does not rewrite past costs.
- **Matching a name to the table:** exact, ignoring case, one leading `vendor/` part and a trailing date. No guessing from part of a name.
- **Cached tokens are counted once.** They are kept apart from the other input tokens, and each kind has its own price. A kind with no price of its own uses the input price. A cache write uses the vendor's short-lived price.
- **Long prompts:** a model with a higher price above a prompt length uses it, request by request.
- **Small costs:** above zero and under one cent reads "<$0.01". A model with no known price never shows $0.00.
- **A build total** covers the latest Start build, its change rounds included. Earlier builds stay in the feature's total.
- **The shipped card** shows the clock time from the session's first message to the result approval, as the design's "32 minutes from ticket to push" says, and the cost of the whole feature, its chat included.
- **The design's "Session total" line is left out.** It repeats the shipped card's figure. It is listed as a kept difference.
- **A stopped or failed chat reply** keeps its status text and shows no count. Its tokens are still recorded and count in the totals.

## Approach

1. **One meaning for token counts** (`src/agent/provider/types.ts`, `openai.ts`, `anthropic.ts`): `inputTokens` never includes cached tokens. The OpenAI adapter takes the cached and the cache-write tokens out of its input count. When a stream fails, an adapter reports the counts it already has before it throws. The chat's token figure becomes the sum of all four counts.
2. **Prices and cost** (new `src/shared/model-prices.ts` and `src/shared/usage.ts`): the dated table, the name match, the cost of one request as a whole number of billionths of a dollar, the totals per feature, build, session, job and model, and the display texts. Pure code.
3. **The store** (new `src/main/usage/store.ts`): `usage/<YYYY-MM>.jsonl` in app data, with the queue, batching and bad-line handling of the activity store (D62). It drops files older than 13 months at start, and flushes when the app quits.
4. **Metering** (new `src/main/usage/meter.ts`): wraps each model's adapter before the switch-over (`failover.ts`) does, so every attempt is counted on its own model. The switch-over does not treat a token count alone as the start of a reply.
5. **Wiring** (`src/main/chat/runs.ts`, `src/main/workflow/build-calls.ts`, `src/main/models/routing.ts`, `src/main/index.ts`): each route carries its provider's kind (hosted, server, private server or dev). Each Start build gets an id, which its records carry. Each writer or reviewer step adds a time record.
6. **The chat line** (`src/shared/chat-sessions.ts`, `src/main/sessions/store.ts`): a saved reply also keeps its cost and its unpriced tokens. Old lines still read.
7. **The window:** a `harness:usage` call for a feature's totals and a push when they change (`src/shared/bridge.ts`, `src/preload/index.ts`), then the texts in `ChatView`, `BuildCard`, `ReviewResultCard`, `ShippedCard` and `BuildsPage`. While a step runs, the elapsed time counts up in the window, outside any announced region.
8. **Tests and docs:** unit tests for each rule, an e2e with fake servers that report tokens, then the docs. D69 names the usage store as the fifth app-data store with `node:fs`, so `tests/unit/env-boundary.test.ts` and the `CLAUDE.md` rule change with it.

A record holds the time, the ids of the project, session and build, the feature's name, the job, the provider's id and kind, the model's name, the four counts and the cost. It never holds a prompt, a reply, a key, a header or an address.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The OpenAI count includes cached tokens, and the adapter passes it on unchanged | `toUsage` in `src/agent/provider/openai.ts`; `PromptTokensDetails` ("present in the prompt") in the installed SDK's `completions.d.ts` |
| The Anthropic count leaves cached tokens out | The vendor's pricing page: prompt length "counts all of its input tokens, including cache reads and cache writes", which the response lists as separate fields |
| A failed stream loses counts that had already arrived | `src/agent/provider/anthropic.ts` keeps `message_start` counts and yields them only after the stream ends |
| Every chat and build request goes through the switch-over | `createFailover` is used in `src/main/chat/runs.ts` and `src/main/workflow/build-calls.ts` only, around every job |
| The activity log can't hold usage | `clear` at Start build and `remove` on close in `src/main/activity/store.ts` and `src/main/index.ts` |
| The app asks for no prompt caching of its own | No `cache_control` under `src/` |
| Claude prices are published per model, with a higher Haiku 5.5 price above 100,000 prompt tokens | platform.claude.com pricing page, read 2026-12-13 |
| OpenAI prices are published per model, with a higher price above 272,000 input tokens on some | developers.openai.com pricing page, read 2026-12-13 through a summary |
| No cost or time is shown today, and design-notes says so | The "Kept differences" of `docs/design-notes.md`; `BuildCard.tsx` |
| `main` is green | CI run 49050962703 on `9464c17` |

## Risks

- **A wrong price gives a wrong cost.** The OpenAI figures came through a page summary, so the build reads both pages again before it writes the table. The table carries its date and its two sources.
- **Prices go out of date.** Until row 2 is built, a fix needs an app update. Past records keep the cost they were given.
- **A gateway may charge its own price** for a model the table knows. The cost shown is the vendor's list price, and the docs say so.
- **A server that reports no token counts** makes no record, so its work is missing from the totals.
- **A crash loses the time of the step it interrupts,** and up to half a second of records.
- **The chat's token figure changes** for models with cached tokens, because cached tokens are now counted the same way for both formats.
- **The smoke test lists the bridge's members,** and a missed one failed CI in phase 8. The new call is added there in the same task.

## Open questions

None.
