---
status: approved
ticket:
---

# p9-usage-page-and-budgets: the Usage and budgets tab, price editing and monthly budgets

## Problem

The app records the tokens and the cost of every model request (D69), but shows them one feature at a time. Nobody can see what a month cost, which job or model costs most, or correct a price that is wrong or missing.

Nothing warns a user before a provider's bill grows. PRD F7 asks for "Tokens and cost per feature, job and model; self-hosted models show tokens only" and an "Optional monthly budget per provider with a warning at 80%".

This is row 2 of Phase 9 and finishes F7.

## Goals

- **G1: The user's prices.** A price the user typed is used before the shipped table (`src/shared/model-prices.ts`), with the same name match: case, one leading `vendor/` part and one trailing date are ignored.
  - **A price** is US dollars per million tokens. Input and output are required. Cache read and cache write are optional, and an empty one uses the user's input price. Each is a number from 0 to 10,000 with at most 4 decimals.
  - **Any model name** can have one, also a name the table does not have. There is one price per model name, whatever the provider.
  - **It applies to every prompt length,** also for a model whose list price is higher for long prompts.
  - **A server marked private is never priced,** also when its model has a user's price.
  - **It applies to requests recorded after the save,** in a build or a chat that is already running too. Past records keep the cost they were given.
  - **Use list price** removes the user's price. A name the table does not have then has no price.
- **G2: The settings store.** New `src/main/usage/settings.ts` keeps the prices and the budgets in one file, `usage-settings.json`, in app data.
  - It is written whole through the app's one atomic writer, one write at a time, as `models.json` is (D64). It reaches the file through the local environment, so no new file may import `node:fs`.
  - A missing file reads as empty. A bad file is renamed aside with one log line that gives a reason code only, and the store starts empty. A failed save changes nothing and returns a fixed reason.
  - It holds model names, provider ids and numbers only: no key, address or header.
  - Removing a provider removes its budget. Its usage records stay (D69).
- **G3: Budgets.** A provider can have one monthly budget, from $0.01 to $1,000,000.00, with at most 2 decimals. There is none until the user sets one.
  - **Who can have one:** a hosted provider, and a server not marked private. A private server shows its tokens and has no budget control. A budget of a server that became private is ignored.
  - **The month** is the calendar month in the computer's own time zone.
  - **Spent** is the sum of the recorded costs of that provider in that month. Tokens with no price don't count, and the row says how many were left out.
  - **The level** is "On track" under 80%, "80% used" from exactly 80%, and "Over budget" from exactly 100%. The comparison is exact, and the shown percentage is rounded down, so it never reads 80% before the warning.
  - **Nothing is ever stopped or refused** because of a budget.
- **G4: The budget watch.** New `src/main/usage/budgets.ts` keeps this month's cost per provider in memory.
  - It reads the records once at start and then adds each written batch. No record is counted twice or missed, also when a batch is written during the first read. If the first read fails, it is tried again at the next batch.
  - It works out the levels again after a batch, a budget change, a provider change and a new month. A new month is noticed at the next record or page read, and within an hour when the app is idle.
  - It tells the window when the warnings change.
- **G5: The tab.** "Usage and budgets" is a working tab beside "Models and providers", in the existing tab row. Both are real buttons, and the open one has `aria-current="page"`. The page has, from top to bottom:
  - **Period:** a labelled select with "This month" (first), each earlier month that has records, newest first, and "All kept months". Beside it, the period's total.
  - **Monthly budgets:** always the current month. One row per saved provider: its name, spent, budget or "No budget", the percentage with its level word, and Set budget, or Change and Remove.
  - **By feature, By job, By model:** tokens and cost. Rows are sorted by cost, then tokens, highest first, then name. By feature shows the project's name, the first 20 rows, and a Show all button when there are more.
  - **Prices:** one row per model: input, output, cache read, cache write, the source ("List price, read on 2026-12-13", "Your price" or "No price"), Edit, and Use list price (or Remove price, for a name the table does not have) when the price is the user's. A model with a higher list price for long prompts says so. Add a price takes any name.
  - **One line of text** says that a cost is the vendor's list price or the user's own, that only this app's work counts, and that it can differ from the vendor's bill.
- **G6: What the tables hold.**
  - **Every request record of the period is in exactly one row of each table,** so the three tables add up to the same tokens, cost and unpriced tokens as the period's total.
  - **A feature's row** holds its records, plus the records of its linked chat from before the link. Features with the same name in two projects are two rows.
  - **Chats that belong to no feature** share one row, "Chats with no feature". Features of a project that is no longer in the app read "Removed project".
  - **Jobs** use the app's names: "Plans and chats", "Writes code", "Reviews code".
  - **Figures** use the texts of D69: "$0.31", "$0.31 + 12.4k tokens" when only part has a price, and "—" for the cost when nothing has a price. A model at price 0 reads "$0.00".
  - **The Prices list** holds the models used on a provider that can be priced, the models assigned to a job on such a provider, and the models with a user's price.
- **G7: The dialogs.** Edit price, Add a price, Set budget and Change budget are modal dialogs in the style of `ModelsDialogs.css`, with labelled fields, focus moved in and returned, Escape and Cancel to close, and Enter to save.
  - A wrong value shows its reason beside its field and saves nothing. A failed save shows a fixed reason and keeps the dialog open.
  - Remove budget, Use list price and Remove price act at once, since each is easy to set again.
- **G8: The warning bar.** A bar above every page, in the place and style of the No providers bar, shows while a provider is at 80% or more.
  - **One provider:** "Claude has used 84% of this month's budget ($42.10 of $50.00)." Over budget: "Claude is over this month's budget ($51.20 of $50.00)." **Several:** "2 providers have used 80% or more of this month's budget."
  - **Open Usage and budgets** opens the tab. **Dismiss** hides the bar. It comes back when a provider reaches a higher level, another provider reaches 80%, a budget changes, a new month starts, or the app restarts.
  - It is a polite live region. It tells the level in words, never by colour alone. It is not announced again when only the amount changes.
- **G9: Reads and pushes.** The window reaches all of this through new calls on the bridge: the page's figures for a period, the save and the reset of a price, the save and the removal of a budget, and the current warnings.
  - **Each call checks the sender and the exact input in main,** as the other calls do. A refusal is a fixed text that holds nothing from the input. These are the user's own actions: no agent tool can reach them (D3).
  - **A push follows every written batch,** chats with no feature included, and every settings change. The existing push per feature stays as it is.
  - **The page** reads when it opens, when the period changes and after a push, at most once a second, and always once after the last push. An older answer never replaces a newer one.
- **G10: States.** Loading: "Loading the usage…". Failed: a fixed text with Try again, and figures already shown stay. No records: "No usage recorded yet." in place of the three tables, with the budgets and prices still shown. No providers: the budgets section says to add one.
- **G11: Docs and D70.** D70 in `docs/decisions.md` records the defaults of the plan: no default budget, warnings only, the local calendar month, one price per model name, edits for new requests only, and the settings file. Also:
  - `CHANGELOG.md` under `## [Unreleased]`;
  - `CLAUDE.md`: the decision range and the reading list;
  - `README.md`, where it lists what is built;
  - `docs/PRD.md`: F7 "built so far" and the open question on the default budget;
  - `docs/workflow.md`, if it says anything this makes stale;
  - `docs/workflow-engine.md`: the Usage part;
  - `docs/design-notes.md`: the "One tab" note, and how the undrawn tab looks;
  - `docs/phases/phase-09-usage-and-pilot.md` and the open item and follow-ups in `docs/phases/phase-09-progress.md`.

  No new document is needed.

## Non-goals

- Stopping, refusing or slowing work because of a budget.
- System notifications or email.
- Charts, date ranges other than a month, and an export of the figures (row 5 exports the pilot report).
- A price per provider, a second price for long prompts, and gateway, batch, fast, regional or discounted prices.
- Recalculating past costs.
- Estimates before a build.
- Usage of Test models and Test connection.
- The design's other settings tabs.
- Any telemetry.

## Acceptance criteria

- **AC1:** Price unit tests cover G1: a user's price before the table, a name the table does not have, the name match, an empty cache price, a price of 0, a long prompt on a model with two list prices, a private server, and the return to the list price.
- **AC2:** An edited price applies to the next recorded request, also in a build and a chat that are already running, survives a restart, and leaves every past record's cost unchanged.
- **AC3:** Settings store unit tests cover G2: write and read back, a missing file, a bad file set aside, a failed save that changes nothing, two saves at once, each limit of G1 and G3, and a removed provider's budget. `tests/unit/env-boundary.test.ts` passes with no file added to its list.
- **AC4:** Budget unit tests cover G3: no budget warns at nothing; just under 80%, exactly 80%, just under 100% and exactly 100%; the first and last moment of a local month; unpriced tokens left out and counted; a private server with no control.
- **AC5:** Budget watch unit tests cover G4: a batch written during the first read is counted once, a failed first read is retried, a new month starts at zero and clears the warning, and the window is told only when the warnings change.
- **AC6:** Unit tests show that the period's total and the three tables have the same tokens, cost and unpriced tokens (PRD F7: "Tokens and cost per feature, job and model"), with mixed records, two projects with the same feature name, a chat linked part way, a chat with no feature, and a removed project.
- **AC7:** A model used only on private servers shows tokens and "—" for the cost, and is not in the Prices list (PRD F7: "self-hosted models show tokens only").
- **AC8:** Call unit tests cover G9: a sender that is not the app window, wrong input for each call, refusals that repeat nothing from the input, and the push for a chat with no feature.
- **AC9:** Render unit tests cover the tab, the period select, each section, the four dialogs with their errors, every state in G10, and the bar's texts, its Dismiss and each reason it comes back.
- **AC10:** The tabs, the select, the tables' buttons, the dialogs and the bar work by keyboard alone, with a visible focus. Headings, table headers and labels are real elements. The colours are dark theme tokens only, and no level is told by colour alone.
- **AC11:** An e2e with a fake server on 127.0.0.1, closed in `finally`, opens the tab and checks the figures of seeded records. It edits a price, restarts the app and finds it. It sets a budget, sees no warning under 80%, sends a chat that passes 80%, and sees the bar and the row's word. It opens the tab from the bar and removes the budget, and the bar goes. The models, usage, planner-chat and smoke specs also pass. The local runs are reported.
- **AC12:** The tab is checked at 1440 by 900 against the look of `Providers.png`, and `docs/design-notes.md` describes it.
- **AC13:** D70 is in `docs/decisions.md`, `CHANGELOG.md` has its entry under `## [Unreleased]`, and every doc in G11 is updated in the same change.
- **AC14:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Open questions

- None. The defaults are settled in the plan (approved 2026-12-14).
