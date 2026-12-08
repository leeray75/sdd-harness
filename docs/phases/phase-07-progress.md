# Phase 7 progress: Build view (F5)

Status: in progress · Started: 2026-12-07

| #   | Feature                 | Goal                                                                                                                                                                                                                                                          | Status  | Spec                                          | Commit                                              |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------- | --------------------------------------------------- |
| 1   | p7-tasks-panel          | The Builds page (header, stage stepper, Back to chat, reached from See every step) and the Tasks panel with every row state (done, now, paused, issue left, proposed, to do); a task is done only after the reviewer confirms it; the facts column            | done    | [SUMMARY](../specs/p7-tasks-panel/SUMMARY.md) | `650deb0` (PR #56; work `c7928a7`, close `d8004d3`) |
| 2   | p7-rounds-agents-issues | Review round cards, the Who is working agent cards with model and tool chips, the issues table, files changed checked against git, and the page's Next bar                                                                                                    | pending |                                               |                                                     |
| 3   | p7-activity-log         | The build's tool calls, rule events and app events recorded (new decision on where they are stored), and the activity log with All, Files, Tests and Rules filters and red Rule lines                                                                         | pending |                                               |                                                     |
| 4   | p7-decision-screens     | Paused for a spec problem (amber banner, side-by-side texts, three choices, the suggested spec diff from the drafted revision, proposed tasks) and Round limit reached (the open issue, three choices); the three Build screens checked against their designs | pending |                                               |                                                     |

## Decisions added

- (none: row 1 needed no new decision; its one spec revision is recorded in the spec)

## Decide during planning

Settled with the user at the phase start (2026-12-07):

- **Subtasks:** the four above, as the phase doc suggests. The Builds page itself (today a placeholder) is part of row 1; the check against the three designs is part of row 4.

Found while orienting, for the row that needs it:

- **Row 1:** today a task ticks off when the writer checks its box in `tasks.md`. F5 says a task is done only after the reviewer confirms it, so the panel combines the tick with the ledger's review rounds.
- **Row 3:** the job runner already reports each tool call (`onToolCall`) and each rule event (`onRuleEvent`), but a build's events go only to the log. Where the activity is stored (and for how long) is a new decision, D62.
- **Row 4:** the round limit already ends the build as "Open issues remain", and its three choices are the existing review actions (Ask for changes, Approve & push, Not yet), so no engine change is needed. The suggested spec change can be the diff of the drafted revision against the approved spec, and the proposed tasks the drafted `tasks.md`'s new rows; check whether the side-by-side texts need the reviewer's spec-problem report to name the spec text and the conflicting source.

## Follow-ups

Raised by p7-tasks-panel (built on its feature branch, its spec in `docs/specs/p7-tasks-panel/`):

- **Branch chip during a build (resolved in p7-tasks-panel revision 1).** The documents read now gives the project's current branch at every node, through the git module, so the chip shows during a build too. The earlier gap and its choice are in the spec's revision 1 record.
- **Proposed rows.** The Proposed state is built and unit-tested, but its input (`proposed` in `buildTasksOf`) stays empty until p7-decision-screens feeds the drafted revision's new tasks.
- **Title bar breadcrumb.** The Builds page's breadcrumb reads "Builds / <feature>"; the design's project name is not drawn, because the page's target holds the project's id only.
- **Main column rows (resolved in p7-rounds-agents-issues).** The main column draws the rounds, agents, issues and files, and the page's Next bar sits below it, with the Workspace's sentence and buttons.
- **Layout check.** The page's 1440 by 900 capture during a build is compared with Build.png in design-notes §7 (kept differences); a visual check in `pnpm dev` is still open for a reviewer.

- **Testing during builds (from row 1).** At the user's request, no build runs `pnpm e2e` or Playwright locally: the windows cover the desktop. The e2e runs on CI, and each spec's AC says so. A headless local run would need a WSL checkout with `xvfb-run`, offered and not set up.
  - **Merged:** `650deb0` (PR #56) holds the work `c7928a7` and the close `d8004d3` (which changes only the spec's status line). CI run `47967417705` on `c7928a7` passed all four jobs (`check`, and `unit, e2e and package` on Windows, macOS and Linux). Run `47968719752` on `d8004d3` and the push run on `main`, `47968796151`, were still in progress when this was written.
  - **The build:** one spec revision (the branch chip during a build had no source; main now reads the branch in every documents read) and two review rounds in revision 1. Round 1 had two minor findings: R1-1 (the untracked `bash.exe.stackdump`) was rejected, and R1-2 (the ledger reader not reset on a feature change) was accepted. Round 2 passed. Full unit suite: 3228 passed.
  - **Not checked by eye:** T3's `pnpm dev` look at the Builds page (left unticked in `tasks.md`; the CI e2e drives the page), the 2 s update on WSL or SSH now that each documents read also reads git, and whether the watch stays active while the Workspace is hidden.

Raised by p7-rounds-agents-issues (built on its feature branch, its spec in `docs/specs/p7-rounds-agents-issues/`):

- **Ask for changes, Start next feature, Not now and Not yet from the Builds page.** The first two need the Workspace's notes card and carried summary, so the page returns to the feature's chat, where the same button runs. A later row can carry the carried summary to the page if the user wants the button to work in place.
- **A paused build has no git counts.** The documents read gives the line counts at the build, review and done nodes only (the spec's G5), so a paused build's files read "not checked against git". Whether a paused build should count too is open.
- **One git call per untracked file.** `diffStat` runs `diff --no-index` for each untracked, non-ignored file. A build that writes many new files costs that many git calls on every documents read (WSL and SSH pay the transport each time). Batching them is a follow-up if the 2 s update is slow in practice.
- **The layering exception.** `src/shared/build-main.ts` imports `effectiveTools` from the pure policy module `src/main/policy/tightening.ts`, so the derivation shares the one tool table. Moving `effectiveTools` into `src/shared/` would remove the exception.
- **The ledger's Problem column is the last column.** The parsers read the table by its header names, so the position does not matter to them; a reader of the table by position must read the columns in the header's order.
- **Checks not run here.** The e2e of `tests/e2e/build-view.spec.ts` (tests (g) and (h)) and the 1440 by 900 capture compared with `design/png/Build.png` (T7 of the spec) run on CI; the kept differences are listed in design-notes §7 for the comparison.

## Phase summary

(written when the phase is done)
