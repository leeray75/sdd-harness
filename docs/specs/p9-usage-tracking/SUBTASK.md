# Record every model request's tokens, price them, and show time and cost

**Parent:** none: no parent chosen
**Spec:** docs/specs/p9-usage-tracking/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p9-usage-tracking

## Context

The app does not know what its work costs: the chat keeps one token count per reply, the build's counts are thrown away, and tokens spent before a failure are lost. This work records the tokens of every model request in app data, works out the cost where a price is known, and shows time and cost in the five places the designs draw them. The Usage and budgets tab and the pilot metrics read the same records later.

## Required work

- T1 Token counts
- T2 Prices, cost and texts
- T3 The store
- T4 Metering
- T5 The chat and the build record
- T6 The chat reply's cost
- T7 The usage call
- T8 The cards and the facts
- T9 The e2e
- T10 The design check
- T11 Docs
- T12 Final checks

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

## Out of scope

- The Usage and budgets tab, price editing and budgets (row 2).
- Pilot metrics and the export (row 5).
- A time or cost estimate before a build.
- Time per review round, and the design's "Session total" line, which repeats the shipped card's figure. Both are kept differences.
- Usage of Test models and Test connection.
- Fast, batch, regional and discounted prices.
- Counting tokens for a server that reports none.
- Any telemetry.

## Links

- Plan: docs/specs/p9-usage-tracking/PLAN.md
- Spec and tasks: docs/specs/p9-usage-tracking/SPECS.md, docs/specs/p9-usage-tracking/tasks.md
