# Tasks: p9-usage-tracking

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Token counts.** Make the four counts not overlap in the OpenAI adapter, and report the counts that arrived before a failure or a Stop in both adapters (G1). Check every reader of `Usage`, the model tests included. **Check:** the adapter unit tests cover AC1.
- [x] **T2 — Prices, cost and texts.** Read both vendor price pages again, then add `src/shared/model-prices.ts` and `src/shared/usage.ts`: the table, the name match, the cost, the record types and their parser, the totals and the texts (G2, G5, G6). **Check:** the unit tests cover AC2 and AC6, and the text half of AC9.
- [x] **T3 — The store.** Add `src/main/usage/store.ts` with its queue, batches, flush and 13-month limit, and add it to `tests/unit/env-boundary.test.ts` (G3). **Check:** the store and boundary unit tests cover AC3.
- [x] **T4 — Metering.** Add `src/main/usage/meter.ts`, the provider kind on each route, and the switch-over's change for a token report (G4). **Check:** the metering and failover unit tests cover AC4.
- [x] **T5 — The chat and the build record.** Meter each model in `runs.ts` and `build-calls.ts`, give each Start build its id, record each step's length, and wire the store and the flush before quit in `src/main/index.ts` (G3, G4). **Check:** the unit tests cover AC5, AC8 and AC10.
- [x] **T6 — The chat reply's cost.** Save the cost and the unpriced tokens with a reply, and show them in `ChatView` (G7). **Check:** the session-store and render unit tests show old and new messages.
- [x] **T7 — The usage call.** Add `harness:usage` and its push, with the sender and request checks, to the main process, the bridge and the preload, and update the smoke test's member list (G7). **Check:** its unit tests cover a bad sender, a bad request and a feature with no records.
- [x] **T8 — The cards and the facts.** Show time and cost on the build card, the review result card, the shipped card and the Builds page facts, with the running step counting up (G7). **Check:** the render unit tests cover AC7 and the rest of AC9.
- [x] **T9 — The e2e.** Add the walk of AC11. Ask the user before a local run, then run it with the specs AC11 names and report the runs. **Check:** all of them pass.
- [x] **T10 — The design check.** Compare the five places with their PNGs at 1440 by 900, fix small drifts, and write the kept differences in `docs/design-notes.md`. **Check:** the notes cover each screen AC12 names.
- [x] **T11 — Docs.** Add D69 and the `CHANGELOG.md` entry, and update the docs named in G8. **Check:** each named doc mentions this work, and no doc still says the app does not time or price a build (AC13).
- [x] **T12 — Final checks.** Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test`. **Check:** all four pass (AC14).
