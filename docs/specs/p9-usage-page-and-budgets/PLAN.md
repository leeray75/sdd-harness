# Plan: Usage and budgets page

Ticket:
Status: approved
Date: 2026-12-14

## Objective

Models and agents gets its second tab, "Usage and budgets". It shows what the work used and what it cost, per feature, job and model. The user can correct a price, and can set an optional monthly budget per provider, with a warning once 80% is used. This is row 2 of Phase 9 and finishes F7.

## Scope

- **In:**
  - The tab, beside "Models and providers".
  - Tokens and cost per feature, per job and per model, for a chosen month or for all kept months.
  - Price editing: change a model's price, add a price for a model the app has none for, and go back to the list price.
  - A monthly budget per provider: set, change, remove.
  - A warning at 80% and another at 100%, on the tab and as a bar above every page.
  - Loading, empty and error states.
  - Live figures: the tab and the warning follow new records, chats that have no feature yet included. Today's push names only features, so it misses those.
  - Docs: CHANGELOG, D70, and every doc the work makes stale.
- **Out:**
  - Pilot metrics and the export (row 5).
  - The design's other tabs.
  - Charts.
  - Gateway, batch, fast or regional prices, and discounts. A user can type their own price instead.
  - Estimates before a build, and the usage of Test models and Test connection.
  - Stopping work when a budget is used up.
  - Any telemetry.

## Decisions

All of these are defaults chosen by Claude, because the user asked for sensible defaults and few questions. The user approves or changes them with this plan.

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Default budget | None. With no budget set, nothing warns. This settles the PRD's open question | A fixed amount for every hosted provider |
| What happens at 100% | A stronger warning. Work never stops | Refuse new builds; stop a running build |
| Where the warning shows | On the provider's row in the tab, and in a bar above every page with a link to the tab. The bar can be dismissed; it comes back at 100%, in a new month, after the budget changes, or after a restart | The tab only; a system notification |
| What a budget month is | The calendar month in the computer's own time zone. It starts again at zero on the 1st | UTC months; a rolling 30 days |
| Which providers can have a budget | Hosted providers, and servers not marked private. A private server shows tokens only and has no budget field | Every provider |
| Tokens with no price | They don't count toward the budget, and the row says how many were left out | Say nothing; estimate them |
| Which periods | This month (first shown), each earlier month that has records, and "All kept months" (13) | This month only; a free date range |
| What a price edit changes | New requests only. Past costs stay as recorded (D69) | Recalculate past costs |
| Which models can be priced | Any model name. The list shows the models with usage, the models assigned to jobs and the models with an edited price; "Add a price" takes any other name | Only models in the shipped table |
| What a price holds | Input and output are required; cache read and cache write are optional and use the input price when empty. US dollars per million tokens | Input and output only |
| A model with a higher price for long prompts | The user's price applies to every prompt length, and the dialog says so | A second set of fields |
| The same model on two providers | One price per model name | A price per provider and model |
| Where it is kept | A new file, `usage-settings.json`, in app data, for prices and budgets. Removing a provider removes its budget | Inside `models.json`; in the usage records |

Other defaults:

- **Names:** feature `p9-usage-page-and-budgets`, branch `feature/p9-usage-page-and-budgets` from `main`, no ticket.
- **Every record is in one row of each table,** so the three tables have the same total. Planning chats that never became a feature share one "Chats with no feature" row.
- **Features of a removed project** stay in the list, under "Removed project".
- **Feature rows are sorted by cost,** then by tokens, highest first. Each shows its project's name.
- **A feature's chat from before it was linked** counts in the feature, as the cards already do.
- **A price of 0 is allowed** (a free model) and reads "$0.00".

## Layout

The design names this tab but doesn't draw it. The page reuses the look of "Models and providers": the same headings, tables, buttons and dialogs. From top to bottom:

1. **Period** picker, with the period's total cost and tokens.
2. **Monthly budgets:** one row per provider: name, spent this month, budget, the percentage with its word ("On track", "80% used", "Over budget"), and Set, Change or Remove. This section always shows the current month, whatever period is picked.
3. **By feature**, **By job**, **By model:** tokens and cost. By feature shows the first 20 rows and a "Show all" button.
4. **Prices:** model, input, output, cache read, cache write, where the price comes from ("List price, read on 2026-12-13", "Your price" or "No price"), and Edit or Use list price.

## Approach

1. **Prices** (`src/shared/model-prices.ts`, `src/shared/usage.ts`): the user's prices are looked up before the shipped table, with the same name match. Private servers stay unpriced whatever the user typed.
2. **Settings store** (new `src/main/usage/settings.ts`): `usage-settings.json`, written like `models.json` (whole file, atomic, a bad file set aside). It uses the local environment's file access, so the list of stores that may import `node:fs` doesn't grow.
3. **Metering** (`src/main/usage/meter.ts`, `src/main/chat/runs.ts`, `src/main/workflow/build-calls.ts`): the current prices are read when a request is recorded, so an edit applies to the next request, also in a running build.
4. **Page figures** (new pure `src/shared/usage-page.ts`): the periods, the three tables, the budget rows, the warning levels and the texts.
5. **Budget watch** (new `src/main/usage/budgets.ts`): keeps this month's cost per provider in memory, read once at start and added to as records are written. It starts again when the month changes, and tells the window when a level changes.
6. **Calls** (`src/main/usage/calls.ts`, `src/shared/bridge.ts`, `src/preload/index.ts`, `src/main/index.ts`): read the page, save or reset a price, set or remove a budget, read the warnings, and the two pushes. Each checks the sender and the exact input.
7. **Window** (`src/renderer/models/`, `src/renderer/shell/`, `App.tsx`): working tabs, the page, the price and budget dialogs, and the warning bar in the place of the No providers bar's pattern.
8. **Tests:** unit tests for each part; e2e for the tab, a price edit that survives a restart, and a budget that warns at 80%.
9. **Docs:** CHANGELOG under `[Unreleased]`, D70, `CLAUDE.md`, `README.md`, `docs/PRD.md` (F7 and its open question), `docs/workflow.md`, `docs/workflow-engine.md`, `docs/design-notes.md`, the phase doc and the progress file.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| Each record carries its provider, kind, model, job, tokens and a fixed cost, so no new recording is needed | `src/shared/usage.ts`, `RequestRecord` |
| The cost is worked out in one place, when the record is made | `src/main/usage/meter.ts`, `requestRecordOf`; no other caller of `costOfRequest` in `src/` |
| Both callers of the meter are in main | `src/main/chat/runs.ts:492`, `src/main/workflow/build-calls.ts:209` |
| A store can write app data without `node:fs` | `src/main/models/store.ts` uses `localEnvironment` and `writeFileAtomic` |
| The push for new records skips chats with no feature | `src/main/usage/calls.ts`, `changedFeatures` |
| `groupTotals` by feature has no project in its key, so the page needs its own grouping | `src/shared/usage.ts`, `groupKey` |
| A bar above every page already has a pattern | `src/renderer/shell/NoProvidersBanner.tsx`, shown in `src/renderer/App.tsx` |
| The design has no drawing of this tab | `docs/design/screens/Providers.dc.html` names it only; `docs/design-notes.md:404` |
| `main` is green | CI run 49191829257 |

## Risks

- **Counting a record twice in the budget watch:** once from the first read and once from its batch. A unit test holds the read open while a batch is written.
- **Reading 13 months of records each time the page updates.** The page reads when it opens and at most once a second while records arrive; the budget watch doesn't read the files again.
- **The budget isn't the vendor's bill.** Costs are list prices or the user's own, and only this app's work counts. The page says so in one line.

## Open questions

None.
