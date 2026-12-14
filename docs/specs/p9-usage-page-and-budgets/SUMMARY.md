# Summary Report: p9-usage-page-and-budgets

Ticket: none Date: 2026-12-14
Outcome: Clean
Review rounds: 3 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

Models and agents has a second tab, "Usage and budgets". It shows tokens and cost per feature, job and model, for a month or for all 13 kept months, and the three tables add up to the period's total.

The user can change a model's price, add a price for any model name and go back to the list price. An edit applies to new requests only, also in a running build or chat. Each hosted provider, and each server not marked private, can have a monthly budget. A warning shows from 80% and a stronger one from 100%, on the tab and in a bar above every page. Work is never stopped.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/model-prices.ts | edited | The user's price before the table, with one shared name match | T1 |
| src/shared/usage.ts | edited | `costOfRequest` takes the user's prices | T1 |
| src/shared/usage-settings.ts | created | The limits, parsers and fixed refusals of prices and budgets | T2, T6 |
| src/shared/usage-page.ts | created | Periods, totals, the three tables, the Prices list, budget rows, exact levels, warnings and texts; `seenKeptFor` (R1-2) | T4 to T6, T9 |
| src/main/usage/settings.ts | created | The settings store, `usage-settings.json` | T2 |
| src/main/usage/meter.ts | edited | Reads the current prices when a record is made | T3 |
| src/main/usage/store.ts | edited | `read` reports when its snapshot is taken, so the watch counts each batch once | T5 |
| src/main/usage/budgets.ts | created | The budget watch: this month's cost per provider, in memory | T5 |
| src/main/usage/page-calls.ts | created | The page's calls and pushes, with sender and input checks | T6 |
| src/main/chat/runs.ts | edited | Passes the prices to the planner's meter | T3 |
| src/main/workflow/build-calls.ts | edited | Passes the prices to the build's meters | T3 |
| src/main/sessions/store.ts | edited | `linkedSessions()`, for a feature's chat from before its link | T6 |
| src/main/index.ts | edited | Wires the settings store, the watch, the calls and the pushes | T3, T5, T6 |
| src/shared/bridge.ts | edited | The new channels and `usage` members | T5, T6 |
| src/preload/index.ts | edited | The new `usage` members, each sending only its own fields | T6 |
| src/renderer/App.tsx | edited | Reads the warnings, shows the bar and opens the tab from it | T9, R1-2 |
| src/renderer/models/ModelsPage.tsx | edited | The tab row works, with two real buttons | T7, T9 |
| src/renderer/models/ModelsPage.css | edited | The other tab's look and its focus ring | T7 |
| src/renderer/models/UsagePage.tsx | created | The tab: period, budgets, tables, prices and states | T7, T8, R1-3 |
| src/renderer/models/UsagePage.css | created | The tab's own rules, on the Models page's classes | T7, T11 |
| src/renderer/models/usage-view.ts | created | The tab's state, texts and throttled read | T7, T8, R1-3 |
| src/renderer/models/UsageDialogs.tsx | created | The four price and budget dialogs | T8 |
| src/renderer/models/usage-dialog-form.ts | created | The dialogs' form rules and reasons | T8 |
| src/renderer/shell/UsageWarningBar.tsx | created | The warning bar | T9 |
| src/renderer/shell/UsageWarningBar.css | created | The bar's look and margins | T9, O2-2 |
| src/renderer/shell/Shell.css | edited | `.app-main` is positioned, so a long page has one scroll bar. Shared by every page | O2-1 |
| tests/unit/usage-user-prices.test.ts | created | AC1 | T1 |
| tests/unit/usage-settings.test.ts | created | AC3 | T2 |
| tests/unit/usage-user-prices-metering.test.ts | created | AC2 | T3 |
| tests/unit/usage-page.test.ts | created | AC4, AC6 and AC7, also run in two other time zones | T4 |
| tests/unit/usage-budgets.test.ts | created | AC5 | T5 |
| tests/unit/usage-page-calls.test.ts | created | AC8 | T6 |
| tests/unit/usage-page-render.test.ts | created | The tab's part of AC9 | T7 |
| tests/unit/usage-dialogs.test.ts | created | The dialogs' rules and markup | T8 |
| tests/unit/usage-warning-bar.test.ts | created | The bar's part of AC9 and AC10 | T9 |
| tests/unit/usage-review-fixes.test.ts | created | R1-2 and R1-3 | round 1 |
| tests/unit/bridge.test.ts | edited | The new members and channels | T6 |
| tests/e2e/usage-budgets.spec.ts | created | The AC11 walk, the keyboard checks, the one-scroll-bar check and the captures | T8, T10, T11 |
| tsconfig.node.json | edited | Leaves out the three new render tests, as the existing ones | T7 to T9 |
| tsconfig.web.json | edited | Takes in the same three tests | T7 to T9 |
| docs/decisions.md | edited | D70 | T12 |
| CHANGELOG.md | edited | The entry under Unreleased | T12 |
| CLAUDE.md | edited | The decision range D1 to D70 and the reading list | T12 |
| README.md | edited | The status paragraph | T12 |
| docs/PRD.md | edited | F7 "built so far", and the default budget question answered | T12 |
| docs/workflow-engine.md | edited | The "Usage and budgets (D70)" part | T12 |
| docs/design-notes.md | edited | "Two tabs", the undrawn tab and the 1440 by 900 comparison | T11, T12 |
| docs/phases/phase-09-usage-and-pilot.md | edited | Row 2 is built | T12 |
| docs/phases/phase-09-progress.md | edited | D70, the settled question and the follow-ups, with one for row 3 | T12 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-usage-page-and-budgets/PLAN.md | created | The plan | planning |
| docs/specs/p9-usage-page-and-budgets/SPECS.md | created | The approved spec | planning |
| docs/specs/p9-usage-page-and-budgets/SUBTASK.md | created | The ticket draft, not published | planning |
| docs/specs/p9-usage-page-and-budgets/tasks.md | created | The tasks, all ticked | T1 to T13 |
| docs/specs/p9-usage-page-and-budgets/changes.md | created | The implementor's changes table | T1 to T13 |
| docs/specs/p9-usage-page-and-budgets/build-ledger.md | created | The build ledger | build |
| docs/specs/p9-usage-page-and-budgets/SUMMARY.md | created | This report | build |

`bash.exe.stackdump` in the repo root predates this work and is left out of the commit.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `usage-user-prices.test.ts` |
| AC2 | Met | `usage-user-prices-metering.test.ts`; the e2e finds the price after a restart |
| AC3 | Met | `usage-settings.test.ts`; the boundary test passes with no file added |
| AC4 | Met | `usage-page.test.ts`, also run in UTC+14 and in Los Angeles time |
| AC5 | Met | `usage-budgets.test.ts`, with the first read held open |
| AC6 | Met | `usage-page.test.ts` |
| AC7 | Met | `usage-page.test.ts` |
| AC8 | Met | `usage-page-calls.test.ts` |
| AC9 | Met | `usage-page-render`, `usage-dialogs`, `usage-warning-bar` and `usage-review-fixes` tests |
| AC10 | Met, with one runtime check below | Real buttons, labels and native dialogs; the e2e checks Escape, Enter and focus in the dialogs; tokens only, read in the review |
| AC11 | Met | `usage-budgets` 1 of 1; `models`, `usage`, `planner-chat` and `smoke` 14 of 14, run before the last layout fix |
| AC12 | Met | Captures at 1440 by 900; `docs/design-notes.md` |
| AC13 | Met | D70, the CHANGELOG and every doc in G11. `docs/workflow.md` says nothing this makes stale |
| AC14 | Met | The orchestrator's final run: typecheck, lint, format:check and `pnpm test` pass |

## Needs a runtime check

- A screen reader speaks the warning bar when it first appears. The bar arrives together with its live region, and some readers stay silent for that.
- The four related e2e specs ran before `.app-main` became positioned. The review found that nothing inside it moves; CI runs the whole suite on all three systems.

## Review ledger

### Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: the e2e's seeded `models.json` misses two fields, so the walk cannot pass | major | `tests/e2e/usage-budgets.spec.ts` | ACCEPT | The store refuses such a file | The seed has both fields |
| R1-2: a dismissed warning stays hidden when the same budget is removed and set again | minor | `src/renderer/App.tsx`, `src/shared/usage-page.ts` | ACCEPT | The set of dismissed warnings only grew | Only current warnings stay dismissed, with tests |
| R1-3: the page's error notice is never cleared | minor | `src/renderer/models/UsagePage.tsx`, `usage-view.ts` | ACCEPT | It was carried through every later state | Cleared by the next action, dialog or answer, with a test |
| R1-4: `bash.exe.stackdump` is untracked in the repo root | minor | repo root | REJECT | It predates this build | None; left out of the commit |

### Revision 0, round 2 (PASS)

No findings. The orchestrator then found two layout defects in the captures:

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| O2-1: two scroll bars on the tab | minor | `src/renderer/shell/Shell.css` | ACCEPT | Hidden table captions were placed against the window and made it scroll | `.app-main` is positioned; the e2e checks that the window does not scroll |
| O2-2: the warning bar has no margin | minor | `src/renderer/shell/UsageWarningBar.css` | ACCEPT | The No providers bar has margins | The same margins, and space below |

### Revision 0, round 3 (PASS)

No findings. Nothing inside the shared column moves, is cut or changes size.

## Spec revisions

None.

## Rejected findings

- **R1-4,** the crash dump file: it was there before this build. It is not deleted and not committed.

## Open issues

None block the work. Two things to know:

- **The level's wording.** The spec fixes the level word "80% used", so a provider at 84% reads "84% · 80% used". A word such as "Near the limit" would read better.
- **A gap around the Workspace,** from before this work: a style rule that should remove it never applies. It is noted for row 3 (`p9-states`).

One full unit run by the implementor had a worker crash in `tracker-github.test.ts`, a file this work does not touch. The file passed alone, and the later full runs passed.

## Git state

Branch `feature/p9-usage-page-and-budgets`; approved; committed and pushed in the commit that adds this report.

## Next steps

Merge the pull request once CI is green on every job, then close the spec.
