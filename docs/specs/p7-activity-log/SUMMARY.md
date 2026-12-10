# Summary Report: p7-activity-log

Ticket: none   Date: 2026-12-09
Outcome: Clean
Review rounds: 2 of 3 in revision 1 (none in revision 0, which paused after Mode 1); revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

Main now records a build's activity for each feature (G1):

- **Tool calls,** allowed or refused. A refused call keeps its reason. A command records:
  - a test flag, from the project's detected test forms;
  - a passed flag. Revision 1 reads this from the app's own `exit code 0` status line and keeps only the true/false value.
- **Rule events:** reverts and proxy-only network events.
- **Build-loop app events:** from "build started" to done, stopped or failed.

No argument value beyond the cleaned-up target is recorded, and no file content or command output (G2).

**Storage (G3, G4).** The records go to a new app-data store (D62), one JSON-lines file per project and feature:
- writes are batched within 500 ms, or at once on an app event;
- the file keeps the newest 2,000 records;
- Start build clears it, and the close deletes it.

**Read and push (G5).** A new call, `harness:build-activity`, reads the log. A new push, `harness:build-activity-changed`, makes the page read it again.

**The panel (G6, G7).** A pure derivation (`src/shared/build-activity.ts`) turns the records into lines with a time, an actor, a plain-language text, a tone, and the All, Files, Tests and Rules filters. The Builds page shows them in a new Activity panel under the facts. Rule lines are red and also carry the actor word "rule" and "blocked: …".

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/build-activity.ts | created | Record types, parsers, the line derivation (time, actor, text, tone), the four filters, the fixed texts; pure | T1 |
| src/main/policy/command-allowlist.ts | edited | `isTestForm`: matches a program and its arguments against the detected test forms (D31) | T2 |
| src/main/agent/host.ts | edited | `commandPolicyFor` also returns the detected commands | T2 |
| src/main/activity/recorder.ts | created | Turns tool calls, reverts, proxy-only network events and app events into records; the only place a time is stamped | T2, rev 1 |
| src/main/workflow/job-runner.ts | edited | Optional `activity` and `detected` options; refused calls recorded with their reason, allowed calls after they run; `commandPassed` (first output line exactly `exit code 0`); chat's `onToolCall` unchanged | T2, rev 1 |
| src/main/workflow/app-runner.ts | edited | Passes the recorder and the detected test forms to the runner | T2 |
| src/main/workflow/build-loop.ts | edited | Optional `onActivity`; each G1 app event emitted at its point, no transition change | T3 |
| src/main/activity/store.ts | created | The app-data store: per-file queue, batched appends, 2,000 cap, clear, remove, tolerant read | T4 |
| src/main/workflow/build-calls.ts | edited | A recorder per build; clear at Start build; the `activity` call (trusted sender, known project, slug) | T5 |
| src/main/human/ship-handlers.ts | edited | Optional `onClosed` after a successful mark-done, which deletes the log | T5 |
| src/main/index.ts | edited | Creates the store, sends the push after each write, clear and remove, wires the build calls and the close hook, registers the handler | T5 |
| src/shared/bridge.ts | edited | The two channel names, `BuildActivityChanged`, `build.activity` and `build.onActivityChanged` | T5 |
| src/preload/index.ts | edited | Exposes `build.activity` and `build.onActivityChanged` | T5 |
| src/renderer/builds/ActivityLog.tsx | created | The Activity panel: heading, labelled Filter group with `aria-pressed`, toned lines, follow-the-end scroll, empty states | T6 |
| src/renderer/builds/ActivityLog.css | created | Tokens only, pressed filter, focus rings, tone colours | T6 |
| src/renderer/builds/BuildsPage.tsx | edited | Reads the activity call on the target and on the push; draws the panel under the facts | T6 |
| tsconfig.node.json | edited | Excludes the new render test from the node project | T6 |
| tsconfig.web.json | edited | Includes the new render test in the web project | T6 |
| tests/unit/build-activity.test.ts | created | Every record kind, text, filter, parser refusal; no internal ids | T1 |
| tests/unit/activity-recorder.test.ts | created | Recorder kinds; refused call; read; test pass, non-zero exit, time-out, signal; build command; AC6 secrets | T2, rev 1 |
| tests/unit/build-loop.test.ts | edited | The app events of a clean build, a fix round, a round limit, a pause, a stop, a spec pause, a revision, a failure, a change round | T3 |
| tests/unit/activity-store.test.ts | created | One append per batch, timed and immediate flush, cap, clear, remove, bad line, failed write, notify | T4 |
| tests/unit/env-boundary.test.ts | edited | The store joins the allowed set as the fourth app-data store; title and header say four | T4, R1-2 |
| tests/unit/build-calls.test.ts | edited | The call's refusals and read, the clear at Start build, the runner and controller getting the recorder | T5 |
| tests/unit/activity-log-render.test.ts | created | Heading, Filter group, tones, rule lines, pressed states, empty states | T6 |
| tests/unit/activity-log-css.test.ts | created | No raw colour, pressed style, focus ring, rule and failed tone | T6 |
| tests/e2e/build-view.spec.ts | edited | Test (i): a refused write as a rule line, a file line within 2 s, the Rules filter; 1440 by 900 capture | T7 |
| tests/fixtures/chat/build-refused.sse | created | The fake writer's edit to the locked SPECS.md | T7 |
| docs/decisions.md | edited | D62 (store, lifetime, cap, batching, read and push, exit-status rule, known-project check, options not taken) | T9, rev 1 |
| CHANGELOG.md | edited | `## [Unreleased]` entry | T9, rev 1 |
| docs/design-notes.md | edited | §6 "Activity log"; §7 kept differences (p7-activity-log) from the capture; the older "No Activity log" line reworded | T8, T9, R1-1 |
| docs/workflow-engine.md | edited | "Activity log (D62)" section and the file list | T9, rev 1 |
| CLAUDE.md | edited | D1–D62, the reading list, four app-data stores in the boundary rule | T9 |
| README.md | edited | Status names p7-activity-log; D1–D62 | T9 |
| docs/workflow.md | edited | The build keeps its activity for the panel until the close | T9 |
| docs/phases/phase-07-progress.md | edited | D62 under Decisions added; this build's follow-ups | T9, rev 1 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p7-activity-log/PLAN.md | created | The approved plan | — |
| docs/specs/p7-activity-log/SPECS.md | created | The spec, revised once (revision 1) | — |
| docs/specs/p7-activity-log/SUBTASK.md | created | The child-ticket draft (tracker none, not published) | — |
| docs/specs/p7-activity-log/tasks.md | created | T1–T9, all ticked | all |
| docs/specs/p7-activity-log/build-ledger.md | created | The build ledger | — |
| docs/specs/p7-activity-log/changes.md | created | The implementor's file list | — |
| docs/specs/p7-activity-log/SUMMARY.md | created | This report | — |

Git matches `changes.md`. The only other entry is the untracked `bash.exe.stackdump`, which predates the work and is left out of the commit.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | D62 in docs/decisions.md, with the options not taken |
| AC2 | Met | recorder.ts, job-runner.ts (`recordCall`, `commandPassed`, `testFlagOf`), build-loop.ts `onActivity`; activity-recorder and build-loop tests |
| AC3 | Met | store.ts; activity-store tests (batch, cap, clear, remove, bad line) |
| AC4 | Met | BuildsPage reads on the target and the push; e2e (i) shows a line within 2 s (local run: 9 passed) |
| AC5 | Met | Filters and tones in build-activity.ts and its tests; e2e (i) Rules filter; rule lines with "rule" and "blocked:" |
| AC6 | Met | Closed record fields; only the first output line is read; sanitized targets; secrets test; env-boundary test with the fourth store |
| AC7 | Met | Tokens-only CSS (CSS test), real buttons, labelled group with `aria-pressed`, text with every tone, focus rings |
| AC8 | Met locally; CI pending | typecheck, lint, format:check, `pnpm test` (3414 passed, 69 skipped); local `pnpm e2e tests/e2e/build-view.spec.ts` 9 passed (user pre-approved); capture compared with Build.png, kept differences in design-notes §7; the full e2e runs on CI after the push |
| AC9 | Met | CHANGELOG, D62, design-notes §6 and §7, workflow-engine.md, CLAUDE.md, README.md, workflow.md, the progress file |

## Needs a runtime check

- **Rapid pushes:** the Builds page has no sequence guard, so a stale read could briefly overwrite a newer one. It corrects itself on the next push.
- **The read's own flush:** reading the log flushes the pending batch and sends one more push. It should settle with no loop.
- **Scrolling and freshness:** follow-the-end scrolling, and the 2 s freshness on WSL and SSH projects.
- **The full e2e on CI:** only `build-view.spec.ts` ran locally.

## Review ledger

Covers every revision, copied from `docs/specs/p7-activity-log/build-ledger.md`.

### Revision 0

Implementation in Mode 1 (T1–T6, T9). It paused on a spec problem before any review round.

### Revision 1, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | docs/design-notes.md:320 | ACCEPT | The Activity log now exists, so the line's first half is stale (AC9) | Reworded to "No Elapsed or Cost. The elapsed time and the cost are phase 8." |
| R1-2 | minor | tests/unit/env-boundary.test.ts:53 | ACCEPT | The set holds four stores; the title said three and the header comment two | Title and header comment say four; env-boundary 11 passed |
| R1-3 | minor | bash.exe.stackdump | REJECT | The user's standing instruction is to leave it untouched and never commit it; it predates this work | No action |

### Revision 1, round 2 (PASS)

No findings. The reviewer accepted the R1-3 rejection.

## Spec revisions

- **Revision 1 (implementor, Mode 1).** G1 said a command's passed flag is "the tool result's `ok`". But `run_command` returns `ok: true` for any command that starts, so a failing test would read as passed. The user chose **Revise the spec**: main reads the app's own exit status line (`exit code 0`) and keeps only the true/false value.
- **Also in revision 1:** the read call needs a known project, not a reachable one, because the log is app data.

## Rejected findings

- **R1-3, delete `bash.exe.stackdump`.** The implementor rejected it: the user's standing instruction is to leave the file untouched and never commit it, and the commit stages explicit paths. The reviewer accepted the rejection.

## Open issues

- **"created" is never shown.** `write_file`'s result does not say whether the file was new, so every write reads "wrote". This is allowed by G1, and recorded as a follow-up.
- **No unit test of the delete at close.** `onClosed` in ship-handlers.ts is wired, and the store's `remove` is tested, but the close path's call has no test of its own.
- **One test block was written with a shell heredoc,** against the implementor's edit rule. The reviewer checked it and found it well-formed.
- **Not yet confirmed on CI:** the full e2e has not run on CI. It runs after the push.

## Git state

feature/p7-activity-log; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, and CI then runs the full e2e. Or request changes, or choose not yet.
