# Phase 7 progress: Build view (F5)

Status: done · Started: 2026-12-07 · Done: 2026-12-09

| #   | Feature                 | Goal                                                                                                                                                                                                                                                          | Status | Spec                                                   | Commit                                                             |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------ | ------------------------------------------------------------------ |
| 1   | p7-tasks-panel          | The Builds page (header, stage stepper, Back to chat, reached from See every step) and the Tasks panel with every row state (done, now, paused, issue left, proposed, to do); a task is done only after the reviewer confirms it; the facts column            | done   | [SUMMARY](../specs/p7-tasks-panel/SUMMARY.md)          | `650deb0` (PR #56; work `c7928a7`, close `d8004d3`)                |
| 2   | p7-rounds-agents-issues | Review round cards, the Who is working agent cards with model and tool chips, the issues table, files changed checked against git, and the page's Next bar                                                                                                    | done   | [SUMMARY](../specs/p7-rounds-agents-issues/SUMMARY.md) | `f28b89e` (PR #57; work `d1b6b1c`, close `e8e73e6`)                |
| 3   | p7-activity-log         | The build's tool calls, rule events and app events recorded (new decision on where they are stored), and the activity log with All, Files, Tests and Rules filters and red Rule lines                                                                         | done   | [SUMMARY](../specs/p7-activity-log/SUMMARY.md)         | `a828801` (PR #58; work `46b3fe0`, close `f29dbdb`)                |
| 4   | p7-decision-screens     | Paused for a spec problem (amber banner, side-by-side texts, three choices, the suggested spec diff from the drafted revision, proposed tasks) and Round limit reached (the open issue, three choices); the three Build screens checked against their designs | done   | [SUMMARY](../specs/p7-decision-screens/SUMMARY.md)     | `cc39af2` (PR #59; work `02a7e5a`, fix `5c8507b`, close `33ba8b5`) |

## Decisions added

- (none: rows 1 and 2 needed no new decision; each one spec revision is recorded in its spec. Row 2 added a Problem column and a `Failing criteria:` line to the ledger the app writes, settled in its plan.)
- **D62 (row 3, `p7-activity-log`):** the build's activity log is kept in app data, one JSON-lines file per project and feature, for the latest build only (cleared at Start build, deleted at close), in batches, and shown on the Builds page's Activity panel.

- **D63 (row 4, `p7-decision-screens`):** a spec problem records the spec's words, the conflicting source and a suggested fix; Revise copies the approved `SPECS.md` and `tasks.md` into the build's memory (no file, lost on restart with the build) for the suggested diff and the Proposed rows; Not yet on the round-limit screen keeps the page.

## Decide during planning

Settled with the user at the phase start (2026-12-07):

- **Subtasks:** the four above, as the phase doc suggests. The Builds page itself (today a placeholder) is part of row 1; the check against the three designs is part of row 4.

Found while orienting, for the row that needs it:

- **Row 1:** today a task ticks off when the writer checks its box in `tasks.md`. F5 says a task is done only after the reviewer confirms it, so the panel combines the tick with the ledger's review rounds.
- **Row 3:** the job runner already reports each tool call (`onToolCall`) and each rule event (`onRuleEvent`), but a build's events go only to the log. Where the activity is stored (and for how long) is a new decision, D62.
- **Row 4:** the round limit already ends the build as "Open issues remain", and its three choices are the existing review actions (Ask for changes, Approve & push, Not yet), so no engine change is needed. Decided in D63: the spec problem record gains three texts (the spec's words, the conflicting source and a suggested fix), the approved `SPECS.md` and `tasks.md` are copied in memory at Revise for the diff, and Not yet on the round-limit screen keeps the page. The suggested spec change can be the diff of the drafted revision against the approved spec, and the proposed tasks the drafted `tasks.md`'s new rows; check whether the side-by-side texts need the reviewer's spec-problem report to name the spec text and the conflicting source.

## Follow-ups

Raised by p7-tasks-panel (built on its feature branch, its spec in `docs/specs/p7-tasks-panel/`):

- **Branch chip during a build (resolved in p7-tasks-panel revision 1).** The documents read now gives the project's current branch at every node, through the git module, so the chip shows during a build too. The earlier gap and its choice are in the spec's revision 1 record.
- **Proposed rows (resolved in p7-decision-screens, D63).** The drafted revision's new tasks, the rows of the current `tasks.md` whose ids the approved copy lacks, feed `buildTasksOf`'s `proposed` input while the revision waits, and show as Proposed rows with the note "Added only if you approve the changed spec.".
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
- **Checks.** The e2e of `tests/e2e/build-view.spec.ts` and `tests/e2e/next-bar.spec.ts` ran locally with the user's pre-approval (16 passed after one expectation fix), and the 1440 by 900 capture was compared with `design/png/Build.png` (T7); the kept differences are in design-notes §7.
  - **Merged:** `f28b89e` (PR #57) holds the work `d1b6b1c` and the close `e8e73e6`. CI run `47990620210` on `d1b6b1c` passed all four jobs. The push run on `main`, `47991724758`, was in progress when this was written.
  - **The build:** one spec revision (Ask for changes and Start next feature return to the chat; the files comparison leaves out `docs/specs/.sdd-state.json`, found by the first local e2e run) and one review round in revision 1, which passed with no findings. Full unit suite: 3299 passed.
- **Local e2e rule (changed 2026-12-07).** A build may run `pnpm e2e` locally only after the user is asked (`NEEDS-E2E`, then a Yes / No question), or while the user has pre-approved local runs. CI always runs the full e2e.

Raised by p7-activity-log (built on its feature branch, its spec in `docs/specs/p7-activity-log/`):

- **The passed flag of a command (resolved in p7-activity-log revision 1).** `run_command` returns `ok` for any run that started, whatever the exit code (`src/main/tools/run-command.ts`), so `ok` alone would record a failing test as passed. The spec now reads the passed flag from the status line `run_command` writes first: true only when the result is `ok` and its first output line is `exit code 0`. A non-zero exit, a time-out, a signal or a call that could not start reads failed. Only the boolean is kept.
- **"created" is never written.** `write_file`'s result does not say a file was created, so every write reads "wrote" until the result says so. The derivation already has the "created" text.
- **The e2e and the capture (done in revision 1).** `tests/e2e/build-view.spec.ts`, test (i), was run locally by the orchestrator under the user's pre-approval (9 passed in the file), and its 1440 by 900 capture was compared with Build.png; the kept differences are in design-notes §7. CI runs it on all three OSes.
- **The close's delete has no unit test.** The log's delete after a successful mark-done (`onClosed` in `src/main/human/ship-handlers.ts`) is wired in `src/main/index.ts`. No unit test covers it, and no e2e checks that the log is gone after a close.
- **Not checked at runtime (the reviewer's notes).** The Builds page has no sequence guard on overlapping activity reads (a stale read may briefly win and is corrected by the next push); the read's own flush sends one more push, which should settle; the follow-the-end scroll and the 2 s freshness on WSL and SSH were not checked by eye.
- **Checks and merge.**
  - **Merged:** `a828801` (PR #58) holds the work `46b3fe0` and the close `f29dbdb`. CI run `48441150722` on `46b3fe0` passed all four jobs. The run on the close commit, `48443229825`, and the push run on `main`, `48443295992`, were still in progress at the merge and when this was written (the close commit changes only the spec's status line).
  - **The build:** one spec revision (the passed flag reads the exit status line; the read call needs a known project, not a reachable one) and two review rounds in revision 1. Round 1 had three minor findings: R1-1 (a stale design-notes line) and R1-2 (a stale test title) were accepted; R1-3 (delete the untracked `bash.exe.stackdump`) was rejected under the user's standing rule. Round 2 passed. Full unit suite: 3414 passed.

Raised by p7-decision-screens (built on its feature branch, its spec in `docs/specs/p7-decision-screens/`):

- **Two recommendations at the round limit.** The screen recommends Ask for changes, as the design does, but the Next bar keeps its own sentence and recommends Approve & push. The spec left the bar unchanged; aligning them is a small follow-up.
- **No test of the copy's clearing at stop or finish.** While a revision waits, the only way out is the approval, which clears the copy and is tested (`spec-changed` takes only REAPPROVE). `finish()` also clears it, as a defensive step.
- **Not checked at runtime.** The diff's speed on two 2,000-line texts (about 4M table entries on the renderer thread), the stacked cards on a narrow window, and the round-limit screen, which scrolls at 900 px.
- **The Windows runner's Electron install.** On a first attempt, the Windows job sometimes fails in `pnpm install` with `os error 183`, as Electron unpacks over files restored from the cache. `build-loop.test.ts` then cannot load Electron. It hit the first attempt of both runs of PR #59 and passed on rerun; the branch does not touch `package.json` or the lockfile. Retrying or clearing the Electron folder in CI is a follow-up if it keeps happening.
- **Checks and merge.**
  - **Merged:** `cc39af2` (PR #59) holds the work `02a7e5a`, the e2e race fix `5c8507b` and the close `33ba8b5`. CI run `48467186149` on `5c8507b` passed all four jobs (Windows after one rerun past the install error). The run on the close commit, `48469924631`, and the push run on `main`, `48469966599`, were in progress at the merge (the close changes only the spec's status line).
  - **The build:** no spec revision, and two review rounds in revision 0. Round 1 had one minor finding: R1-1 (AC5's tests) was accepted in part, with a call-level test added, and rejected in part (stop and finish cannot happen while a revision waits). Round 2 passed. A user-requested change round, U1, fixed tests (j) and (k), which waited for a working bar that a fast build can skip on Windows. Full unit suite: 3468 passed. The local `build-view.spec.ts` run had 11 passed, under the user's pre-approval.

## Phase summary

Phase 7 is done (2026-12-09). The Builds page shows a feature's whole build:

- **The Tasks panel** with every row state, where a task is done only once the reviewer confirms it, and the facts column (row 1).
- **The main column:** the review round cards, the agent cards with their models and tools, the issues table, the files changed checked against git, and the page's Next bar (row 2).
- **The Activity log** with All, Files, Tests and Rules filters and red Rule lines, kept in app data for the latest build (row 3, D62).
- **The two decision screens:** paused for a spec problem (the texts side by side, the suggested change, three choices) and round limit reached (the open issues, three choices) (row 4, D63).

Definition of done:

- **All F5 acceptance criteria pass:**
  - **A task is done only after the reviewer confirms it:** `build-tasks.ts` and its tests, and `build-view.spec.ts` (d).
  - **The current task and its worker update within 2 seconds:** `build-view.spec.ts` (f).
  - **A proposed task joins the list only after the user approves the spec change:** it shows as Proposed while the revised spec waits, and becomes an ordinary row only once the approved `tasks.md` holds it (`decision-screens.ts` `proposedOf` and its tests, row 4 AC4).
- **The three Build screens match their designs:** captured at 1440 by 900 by `build-view.spec.ts` (h), (j) and (k), and compared with `Build.png`, `Build2Paused.png` and `Build3Limit.png`. The kept differences are in design-notes §7.

Decisions added: D62 and D63. Carried to later phases:

- elapsed time and cost on the Builds page (phase 8);
- the follow-ups above (none blocks phase 8).
