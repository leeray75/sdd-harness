---
status: approved
ticket:
---

# p7-activity-log: the build's activity, recorded and shown on the Builds page

## Problem

F5 asks the build screen for an activity log, with All, Files, Tests and Rules filters and red Rule lines. The Builds page has none.

The events exist but are not kept:
- the job runner reports each tool call (`onToolCall` in `src/main/workflow/job-runner.ts`) and each rule event (`onRuleEvent`);
- during a build, those events only go to the app log (`src/main/workflow/app-runner.ts`, `logRuleEvent`);
- the build loop's own steps (round started, verdict, pause, done) are not recorded anywhere the page can read.

Where the activity is stored, and for how long, is a new decision: D62.

## Goals

- **G1 Recording:** while a build runs, main records three kinds of events for the feature. Each has an ISO time from the injected clock and a job (writer, reviewer, or none for app events):
  - **Tool calls,** allowed or refused. Each records:
    - the tool;
    - the cleaned-up target (`sanitizeTarget` over the rule event's target: a path, a program or a ticket id);
    - whether the gate let it run.
    For `run_command` it also records:
    - **a test flag:** true when the program and arguments match a detected test form of the project's allowlist (D31);
    - **after the call runs, a passed flag** (revised in revision 1): true only when the tool result is `ok` and the first line of its output, the exit status line that `run_command` itself writes (`statusLine` in `src/main/tools/run-command.ts`), is exactly `exit code 0`. A non-zero exit, a time-out, a signal, or a call that could not start (`ok: false`) is false. Main reads that one line and keeps only the boolean; nothing else of the output is read or stored.
    For `write_file` it also records whether the file was created, when the tool result says so. `ask_user` is not recorded.
  - **Rule events:**
    - every denial: the gate's or the before-gate's, with its reason;
    - every revert of a protected file (D31), with its action;
    - every writer command that ran with proxy-only network.
    An allowed gate decision is not recorded twice: it is the tool-call record. An OS-level network event is not recorded.
  - **App events from the build loop:**
    - build started;
    - implementation started (Mode 1, 2 or 3);
    - review round n started;
    - round n's verdict (passed, or n issues);
    - paused (by you, or for a spec problem);
    - resumed;
    - spec revision started;
    - round limit reached;
    - build done (clean, or open issues remain);
    - build stopped;
    - build failed;
    - change round n started.
- **G2 Nothing secret:** a record holds only:
  - the fields named in G1;
  - the fixed reason texts of the policy;
  - the app event's kind and numbers.
  It never holds another argument value, file content, command output, environment value or key. The rule targets are already sanitized and cut to 200 characters (`src/main/policy/rule-event.ts`).
- **G3 Storage (D62):** a new app-data store, `src/main/activity/store.ts`, keeps one JSON-lines file per project and feature, `activity/<projectId>/<feature>.jsonl`, in the app-data folder.
  - **Structure:** main only, with no Electron import. The folder, the clock, the logger and the file seams are injected, like the sessions store.
  - **Writes:** queued per file. Appends are batched: a batch is flushed at most 500 ms after its first record, and at once on an app event.
  - **Bad lines:** skipped and counted on read, never fatal, and logged with a count only.
  - **The boundary test:** it is the fourth app-data store allowed to import `node:fs` in `tests/unit/env-boundary.test.ts`.
- **G4 Lifetime (D62):** the log holds the latest build only.
  - Start build clears the feature's log.
  - The build's revisions, resumes and change rounds add to it.
  - It keeps the newest 2,000 records, trimmed when it is written.
  - The file is deleted when the feature is closed.
- **G5 Read and push:**
  - **The call:** `harness:build-activity` (the trusted sender, then a known project and a valid feature slug; revised in revision 1: the project need not be reachable, because the log is app data) returns the feature's records, oldest first, or an empty list.
  - **The push:** `harness:build-activity-changed` (`{ project, feature }`) is sent after each flush, clear and delete, and the Builds page reads again on it.
  - **Freshness:** no polling. A line shows within 2 s of its event.
  - **Bridge and preload:** the bridge types live in `src/shared/bridge.ts` and the preload exposes both.
- **G6 Derivation:** a pure module, `src/shared/build-activity.ts`, holds the record types and maps records to lines. It has no Node, Electron or DOM API.
  - **Each line has:**
    - its local time as H:MM:SS;
    - an actor word: `writer`, `reviewer`, `rule` or `app`;
    - a text from fixed templates;
    - a tone: `normal`, `good`, `bad`, `rule` or `app`.
  - **Tool-call texts:**
    - "read <target>";
    - "listed <target>";
    - "searched <target>";
    - "created <target>" or "wrote <target>";
    - "edited <target>";
    - "ran <program> · passed" (tone `good`) or "· failed" (tone `bad`). It reads "ran <program>" when the call has no result yet;
    - "read ticket <id>".
  - **A refused call:** actor `rule`, text "blocked: <job> tried to <verb> <target> (<reason>)", tone `rule`.
  - **Other rule events:**
    - a revert: "reverted: <target> was <action> after a command";
    - proxy-only network: "network: <program> ran with proxy-only network".
  - **App texts:** plain sentences, such as "build started", "round 2 review started", "round 2 found 1 issue", "paused by you", "build done · clean".
  - **Internal ids:** state ids and event ids never appear in a text.
  - **The filters:**
    - **All:** every line;
    - **Files:** file tool calls (read, list, search, write, edit), allowed or refused;
    - **Tests:** test commands;
    - **Rules:** refused calls, reverts and proxy-only network events.
- **G7 The Activity panel:** `src/renderer/builds/ActivityLog.tsx`, in the Builds page's side panel under the facts, per Build.dc.html.
  - **Layout:** an "Activity" heading and a group labelled "Filter" of four real buttons with `aria-pressed`. Below them, an ordered list of lines, newest at the bottom.
  - **Each line:** its time in the mono font, the actor word, then the text in its tone's colour token.
  - **Rule lines:** they use the rule colour token, and the actor word "rule" with the "blocked:", "reverted:" or "network:" text says what they are, so colour is never the only signal.
  - **Scrolling:** the list keeps the view at the end while lines arrive, unless the user has scrolled up.
  - **Empty states:** "No activity yet." when there are no lines, and "Nothing in this filter yet." when a filter matches none.
- **G8 Live:** the page shows a new line within 2 s while the build runs, through the push in G5.

## Non-goals

- The spec-problem pause and round-limit screens (p7-decision-screens).
- Elapsed, cost and timing (phase 8).
- Any change to the tool policy, the gate or the rules themselves.
- The reviewer's streamed text, such as the design's "checking AC5 …".
- Test counts parsed from command output: only passed or failed.
- Activity for planner chat runs (the chat shows its own steps, D53).
- An activity view outside the Builds page.
- Keeping the activity of earlier builds or after the close.

## Acceptance criteria

- **AC1:** D62 is in `docs/decisions.md`. It records:
  - the app-data store;
  - the latest-build lifetime, the 2,000-record cap and the delete at close;
  - the batched writes;
  - the options not taken: a file next to the ledger, in memory only, every build, and the current revision only.
- **AC2:** During a build, every tool call (allowed and refused), every denial, revert and proxy-only network event, and every app event in G1 is recorded with its time, its job and its fields. Unit tests cover:
  - the recorder for each kind;
  - the runner reporting a refused call and a command's test and passed flags, including a command that exits non-zero (failed) and one that times out (failed);
  - the build loop emitting each app event.
- **AC3:** The store appends in batches (one write per batch), trims to 2,000 records, clears at Start build and deletes at close. It skips a bad line with a count. Unit tests use a temp folder.
- **AC4 (F5):** The Activity panel shows the build's lines with time, actor and text, newest at the bottom. It updates within 2 s while the build runs (e2e).
- **AC5 (F5):** The All, Files, Tests and Rules filters show the right lines. This is covered by unit tests of the derivation over every record kind and an e2e of the Rules filter. Rule lines are drawn in the rule tone with the actor word "rule" and a "blocked:" text.
- **AC6:** Nothing secret is recorded. A unit test feeds:
  - a call whose arguments hold a key-like value and file content;
  - a failed command with output.
  It checks that none of these values reaches the record or the stored line. `tests/unit/env-boundary.test.ts` passes, with the new store in its allowed set.
- **AC7:** Design tokens only (no ad-hoc hex), real buttons, a labelled group with `aria-pressed`, status never shown by colour alone, a visible focus on every control, and WCAG 2.2 AA (render and CSS unit tests).
- **AC8:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass locally. The unit tests for the changed code run per task, and the full `pnpm test` once before reporting.
  - **The e2e:** written, typechecked and passing on CI.
  - **A local `pnpm e2e` or Playwright run:** only after the user is asked (the implementor reports `NEEDS-E2E` and waits), or while the user has pre-approved local runs.
  - **The design check:** a 1440 by 900 capture is compared with Build.png, and the kept differences are listed in design-notes §7.
- **AC9 (docs):** in the build, on the feature branch:
  - a `CHANGELOG.md` entry under `## [Unreleased]`;
  - D62 in `docs/decisions.md`;
  - design-notes §6 (Activity log) and §7 (kept differences);
  - `docs/workflow-engine.md`: the recorder, the store, the call and push, and the derivation;
  - `CLAUDE.md`: the decisions range D1–D62, the reading list, and the fourth app-data store in the boundary rule;
  - every other stale doc (README.md, docs/PRD.md, docs/workflow.md, the phase 7 doc);
  - the phase 7 progress file's follow-ups.

## Open questions

- none (settled in the plan on 2026-12-09: app-data store; latest build, capped at 2,000; passed or failed only).
- **Revision 1 (2026-12-09), the passed flag:** `run_command` returns `ok: true` for any run that starts, whatever the exit code, so `ok` alone would record a failing test as passed. Decision: main reads the app's own exit status line (the first output line, `exit code <n>`) and keeps only the boolean; no output is stored. Not taken: dropping passed/failed, changing `run_command` to fail on a non-zero exit (the tool contract), showing no result.
- **Revision 1 (2026-12-09), the read call's check:** `harness:build-activity` needs a trusted sender, a known project and a valid feature slug, not a reachable project, because the log is app data and can be shown while the project is offline. Not taken: refusing an unreachable project like the build calls.
