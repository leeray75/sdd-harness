# The Usage and budgets tab, price editing and monthly budgets

**Parent:** none: no parent chosen
**Spec:** docs/specs/p9-usage-page-and-budgets/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p9-usage-page-and-budgets

## Context

The app records the tokens and the cost of every model request, but shows them one feature at a time, and nothing warns before a provider's bill grows. This adds the "Usage and budgets" tab to Models and agents: totals per feature, job and model, prices the user can edit, and an optional monthly budget per provider with a warning at 80%.

## Required work

- T1 The user's prices
- T2 The settings store
- T3 Metering with the user's prices
- T4 The page's figures
- T5 The budget watch
- T6 Calls and pushes
- T7 The tab
- T8 The dialogs
- T9 The warning bar
- T10 The e2e
- T11 The design check
- T12 Docs
- T13 Final checks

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

## Out of scope

- Stopping, refusing or slowing work because of a budget.
- System notifications or email.
- Charts, date ranges other than a month, and an export of the figures (row 5 exports the pilot report).
- A price per provider, a second price for long prompts, and gateway, batch, fast, regional or discounted prices.
- Recalculating past costs.
- Estimates before a build.
- Usage of Test models and Test connection.
- The design's other settings tabs.
- Any telemetry.

## Links

- Plan: docs/specs/p9-usage-page-and-budgets/PLAN.md
- Spec and tasks: docs/specs/p9-usage-page-and-budgets/SPECS.md, docs/specs/p9-usage-page-and-budgets/tasks.md
