# Phase 7 progress: Build view (F5)

Status: in progress · Started: 2026-12-07

| #   | Feature                 | Goal                                                                                                                                                                                                                                                          | Status  | Spec | Commit |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---- | ------ |
| 1   | p7-tasks-panel          | The Builds page (header, stage stepper, Back to chat, reached from See every step) and the Tasks panel with every row state (done, now, paused, issue left, proposed, to do); a task is done only after the reviewer confirms it; the facts column            | pending |      |        |
| 2   | p7-rounds-agents-issues | Review round cards, the Who is working agent cards with model and tool chips, the issues table, files changed checked against git, and the page's Next bar                                                                                                    | pending |      |        |
| 3   | p7-activity-log         | The build's tool calls, rule events and app events recorded (new decision on where they are stored), and the activity log with All, Files, Tests and Rules filters and red Rule lines                                                                         | pending |      |        |
| 4   | p7-decision-screens     | Paused for a spec problem (amber banner, side-by-side texts, three choices, the suggested spec diff from the drafted revision, proposed tasks) and Round limit reached (the open issue, three choices); the three Build screens checked against their designs | pending |      |        |

## Decisions added

- (none yet)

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
- **Main column rows.** The page's main column holds a placeholder for the rounds, agents, issues and files; p7-rounds-agents-issues replaces it, and moves the page's Next bar there.
- **Layout check.** The page's 1440 by 900 capture during a build is compared with Build.png in design-notes §7 (kept differences); a visual check in `pnpm dev` is still open for a reviewer.

## Phase summary

(written when the phase is done)
