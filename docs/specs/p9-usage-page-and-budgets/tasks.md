# Tasks: p9-usage-page-and-budgets

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — The user's prices.** Let `src/shared/model-prices.ts` and `costOfRequest` in `src/shared/usage.ts` take the user's prices before the table, with one shared name match and one price check (G1). **Check:** the unit tests cover AC1.
- [x] **T2 — The settings store.** Add `src/main/usage/settings.ts` with the prices, the budgets, the limits and the safe write, and drop a removed provider's budget (G2). **Check:** the unit tests cover AC3, and the boundary test passes unchanged.
- [x] **T3 — Metering with the user's prices.** Read the current prices when a record is made, in `meter.ts`, `runs.ts` and `build-calls.ts`, and wire the store in `src/main/index.ts` (G1). **Check:** the unit tests cover AC2.
- [x] **T4 — The page's figures.** Add the pure `src/shared/usage-page.ts`: the periods, the total, the three tables, the Prices list, the budget rows, the levels and the texts (G3, G5, G6, G8). **Check:** the unit tests cover AC4, AC6 and AC7.
- [x] **T5 — The budget watch.** Add `src/main/usage/budgets.ts` and wire it to the store's written batches (G4). **Check:** the unit tests cover AC5.
- [x] **T6 — Calls and pushes.** Add the calls and the pushes to main, the bridge and the preload, with the sender and input checks, and update the bridge and smoke tests' member lists (G9). **Check:** the unit tests cover AC8.
- [x] **T7 — The tab.** Make the tab row work in `ModelsPage.tsx`, and add the page with its sections, states and throttled reads (G5, G6, G9, G10). **Check:** the render unit tests cover the page's part of AC9.
- [x] **T8 — The dialogs.** Add the price and budget dialogs (G7). **Check:** the render unit tests cover their errors, focus, Escape and Enter.
- [x] **T9 — The warning bar.** Add the bar to `src/renderer/shell/` and `App.tsx`, with Dismiss and the link to the tab (G8). **Check:** the render unit tests cover the rest of AC9 and AC10.
- [x] **T10 — The e2e.** Add the walk of AC11. The user is asked before any local run. **Check:** it and the specs AC11 names pass, locally if allowed and in CI.
- [x] **T11 — The design check.** Compare the tab at 1440 by 900 with the look of `Providers.png`, fix small drifts, and describe it in `docs/design-notes.md`. **Check:** the notes cover AC12.
- [x] **T12 — Docs.** Add D70 and the `CHANGELOG.md` entry, and update the docs named in G11. **Check:** each named doc mentions this work, and none still says the tab, price editing or budgets come later (AC13).
- [x] **T13 — Final checks.** Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test`. **Check:** all four pass (AC14).
