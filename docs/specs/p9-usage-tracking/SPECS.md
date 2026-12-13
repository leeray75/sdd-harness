---
status: approved
ticket:
---

# p9-usage-tracking: record every request's tokens, price them, and show time and cost

## Problem

The app does not know what its work costs. The chat keeps one token count per reply, and the build's counts are thrown away. Tokens spent before a failure, a Stop or a restarted reply are lost everywhere.

The designs show time and cost in five places, and none is built. PRD F7 asks for "Tokens and cost per feature, job and model; self-hosted models show tokens only", and for budgets and pilot figures that need the same records.

This is row 1 of Phase 9 (F7). Row 2 (the Usage and budgets tab) and row 5 (pilot metrics) read what it records.

## Goals

- **G1: One meaning for token counts.** In `Usage` (`src/agent/provider/types.ts`), `inputTokens` never includes cached tokens. The four counts (input, output, cache read, cache write) don't overlap, and their sum is the request's tokens.
  - **The OpenAI adapter** takes `cached_tokens` and `cache_write_tokens` out of `prompt_tokens`, never below 0, and reports both. The Anthropic adapter already counts this way.
  - **When a stream fails or is stopped,** an adapter reports the counts that had already arrived, once, before it throws. It reports nothing when none had arrived.
  - **The chat's token figure** is the sum of the four counts.
- **G2: Prices and cost.** New pure modules, `src/shared/model-prices.ts` and `src/shared/usage.ts`.
  - **The table** holds Claude and OpenAI text models with their standard prices per million tokens: input, output, cache read, cache write, and a second set above a prompt length where the vendor has one. It carries the date it was read and its two source addresses. The build reads both vendor pages again before writing it.
  - **A price the vendor does not list** for a cached kind falls back to the input price. A cache write uses the vendor's shortest-lived price.
  - **The prompt length** that picks the price set is input plus cache read plus cache write, for each request on its own.
  - **The name match** ignores case, one leading `vendor/` part and one trailing date (`-YYYYMMDD` or `-YYYY-MM-DD`). What is left must equal a name in the table.
  - **Who is priced:** a hosted provider, a server that is not marked private, and the dev model, when the name matches. A server marked private is never priced.
  - **The cost** is a whole number of billionths of a US dollar, or null when there is no price. It is worked out when the request is recorded and never changed afterwards.
- **G3: The usage store.** New `src/main/usage/store.ts`, with one JSON-lines file per month (UTC), `usage/<YYYY-MM>.jsonl`, in app data.
  - **Three kinds of record:**

    | Kind      | When                                        | Holds                                                                                                                                             |
    | --------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
    | `request` | A model request that reported token counts  | Time, project, feature or null, session or null, build or null, job, provider id or null, provider kind, model, the counts, and the cost or null |
    | `build`   | Start build                                 | Time, project, feature, build                                                                                                                     |
    | `step`    | A writer's or reviewer's run ends, any way  | Time, project, feature, build, job, and its length in milliseconds                                                                                |

  - **The provider kind** is `hosted`, `server`, `private-server` or `dev`.
  - **Nothing else is stored:** no prompt, reply, key, header, address or server text. The model's name is cleaned and bounded as D68 does it.
  - **Writes** are queued and batched as the activity log's are (D62), and the app flushes them before it quits. A failed write is logged with a fixed line and dropped. The work it counts does not depend on it.
  - **Reads** skip a bad line and log a count only.
  - **At start** it deletes month files older than 13 months, the current month included. It touches no other file name.
  - **Start build, a close, and removing a project or a provider** delete nothing.
- **G4: Metering.** New `src/main/usage/meter.ts` wraps each adapter, the main one and the backup each on its own, before the switch-over (`failover.ts`) does.
  - **Every attempt that reports counts makes one record,** on its own model: a retry, a switch, a restarted reply, a failure and a Stop included.
  - **The switch-over** does not count a token report as the start of a reply, so it sends no extra `restart`.
  - **Each route** (`routing.ts`) says its provider's kind, for the main model and the backup.
  - **The chat's records** carry the session, and the feature once the session is linked. **The build's records** carry the build id, a new random id at each Start build. Change rounds and revisions keep it.
  - **A step's length** runs from the job's start to its end. Pauses, waits for the user and time with the app closed are in no step.
- **G5: Totals.** Pure functions in `src/shared/usage.ts` add records up by feature, build, session, job and model. A total is: the tokens, the cost of the priced ones, the tokens with no price, and the working time.
  - **A build's total** is the feature's latest `build` record's build, change rounds included.
  - **A feature's total** is every record of the feature, plus the records of its linked session from before the link. No record counts twice.
- **G6: The texts.** Fixed formats, in `src/shared/usage.ts`:

  | What                  | Text                                                                                                           |
  | --------------------- | -------------------------------------------------------------------------------------------------------------- |
  | Cost                  | "$0.31", two decimals; "<$0.01" above zero and under one cent                                                  |
  | All priced            | "$0.31"                                                                                                        |
  | Partly priced         | "$0.31 + 12.4k tokens"                                                                                         |
  | Nothing priced        | "12.4k tokens"                                                                                                 |
  | A chat reply          | "14.2k tokens · $0.06"; partly priced "14.2k tokens · $0.06 + 3.1k unpriced"; nothing priced "14.2k tokens"    |
  | Working time          | "40 s", "6 min 40 s", "9 min 04 s", "1 h 05 min"                                                               |
  | The shipped card time | "32 minutes from ticket to push", or "from start to push" when the session did not start from a ticket        |

  A count of a million or more reads "1.2M tokens". A cost with no known price never reads "$0.00".

- **G7: Where they show.**
  - **The chat reply:** the tokens and the cost under an answered reply. The saved message keeps the cost and the unpriced tokens as optional fields, so an older session file still reads and shows its tokens only. A stopped or failed reply keeps its status text alone.
  - **The build card:** "6 min 40 s · $0.31", as in Flow4Building.
  - **The review result card:** "Build total 11 min 52 s · $0.46", as in Flow5Done.
  - **The shipped card:** "32 minutes from ticket to push · $0.58", as in Flow6Closed. The time is from the session's first item to its last "Approved the result" receipt. The cost is the feature's total.
  - **The Builds page facts:** Elapsed and Cost, above Rounds, as in Build and Build3Limit, with "—" when there is nothing to show.
  - **With no records,** as for a build from before this work, the cards show no time and cost line.
  - **While a step runs,** the elapsed time counts up once a second in the window. It is in no announced region.
  - **The call:** `harness:usage` returns a feature's totals and the running step's start time, with the sender and the request checked as the other calls do. A push tells the window when a feature's figures change.
- **G8: Docs and D69.** D69 in `docs/decisions.md` records G1 to G6: the price source and its date, who is priced, the fixed cost, the store and its 13 months, working time, and the usage store as the fifth app-data store that may import `node:fs`. Also:
  - `CHANGELOG.md` under `## [Unreleased]`;
  - `CLAUDE.md`: the decision range, the reading list and the app-data stores rule;
  - `README.md` and `docs/PRD.md` F7, "built so far", with a line that a cost is the vendor's list price;
  - `docs/workflow.md`, if it says anything this makes stale;
  - `docs/workflow-engine.md`: a Usage section, and the lines that say a build is not timed or priced;
  - `docs/design-notes.md`: the "Kept differences" that leave out cost or elapsed time are removed or corrected, and the ones that stay are listed;
  - `docs/phases/phase-09-usage-and-pilot.md` and the follow-ups in `docs/phases/phase-09-progress.md`.

  No new document is needed.

## Non-goals

- The Usage and budgets tab, price editing and budgets (row 2).
- Pilot metrics and the export (row 5).
- A time or cost estimate before a build.
- Time per review round, and the design's "Session total" line, which repeats the shipped card's figure. Both are kept differences.
- Usage of Test models and Test connection.
- Fast, batch, regional and discounted prices.
- Counting tokens for a server that reports none.
- Any telemetry.

## Acceptance criteria

- **AC1:** Adapter unit tests cover G1 for both formats: cached and cache-write tokens are counted once, absent counts stay absent, and a stream that fails or is stopped after counts arrived reports them once before the error.
- **AC2:** Price unit tests cover G2: each price kind, both fallbacks, the price set below, at and above a prompt-length limit, the name match and names that must not match, each provider kind, and a null cost for an unknown name. Every table entry has an input and an output price above zero, and the table has its date and sources.
- **AC3:** Store unit tests cover G3: the three kinds written and read back, a new month's file, a bad line skipped and counted, a failed write that does not throw, the flush before quit, the 13-month limit, and records that survive a new store over the same folder, a second Start build and a close.
- **AC4:** Metering unit tests cover G4: a plain request, a retry, a switch to the backup with each model's tokens apart, a restarted reply, a failure and a Stop. A token report alone causes no extra `restart`.
- **AC5:** Every request of the planner, the writer and the reviewer that reports counts makes exactly one record with its project, feature, job, provider and model. A test drives a chat and a whole build with a change round, and compares the records with the requests the fake provider received.
- **AC6:** Totals unit tests cover G5 per feature, build, session, job and model (PRD F7: "Tokens and cost per feature, job and model"), with mixed priced and unpriced records, two builds of one feature, and a session linked part way.
- **AC7:** A private server's model shows tokens only, also when its name is in the table (PRD F7). A model with no known price shows no cost.
- **AC8:** A build that is paused, then continued, shows the time of its steps only. A build from before a restart still shows its time and cost.
- **AC9:** Text and render unit tests cover every row of G6 and every place in G7, with priced, partly priced, unpriced and no records. An older session file reads as before. The colours are dark theme tokens only.
- **AC10:** A test runs a chat and a build whose prompt, reply, key, address and header each hold a marker word, and finds none of them in the usage files.
- **AC11:** An e2e with fake servers on 127.0.0.1 that report tokens, closed in `finally`, shows the cost under a chat reply, then the time and cost on the build card, the review result card, the shipped card and the Builds page facts. The smoke, planner-chat, build-view, backup-switch, review-ship and full-walk specs also pass. The local runs are reported.
- **AC12:** The five places are compared with Main, Flow4Building, Flow5Done, Flow6Closed, Build and Build3Limit at 1440 by 900, and every difference kept is listed in `docs/design-notes.md`.
- **AC13:** D69 is in `docs/decisions.md` and names the fifth app-data store, `tests/unit/env-boundary.test.ts` and the `CLAUDE.md` rule match it, `CHANGELOG.md` has its entry under `## [Unreleased]`, and every doc in G8 is updated in the same change.
- **AC14:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Open questions

- None. Settled in the plan (2026-12-13): a shipped price table that row 2 can override; a cost for a server that is not private when the name matches; the cost plus the unpriced tokens in a mixed total; working time only; 13 months, kept when a project or a provider is removed.
