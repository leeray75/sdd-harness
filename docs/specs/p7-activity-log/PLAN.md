# Plan: Build activity log: recording, storage (D62) and the Activity panel with filters (p7-activity-log)

Ticket: (none, vibe planning)
Status: approved
Date: 2026-12-09

## Objective

Phase 7, row 3 (F5). A build's tool calls, rule events and app events go only to the app log today (`app-runner.ts`, `logRuleEvent`). This work records them per feature and shows them on the Builds page as the Activity log, per Build.dc.html. The log sits in the side panel, under the facts, with All, Files, Tests and Rules filters. Refused calls and rule events read as red "Rule" lines, and the log updates live while the build runs.

## Scope

- **In:**
  - **Recording (main).** A build's runner reports three kinds of events to an activity recorder, each with a time, a job and a short plain-language text:
    - **Tool calls,** allowed or refused. Each records the tool, the cleaned-up target (`sanitizeTarget`, as the rule events already do: a path, a program or a ticket id, and never another argument value or file content), and whether the gate let it run. A command call also records:
      - whether it was a test command (its program and arguments match a detected test form of the project's allowlist, D31);
      - after it runs, whether it passed or failed. This needs the tool result's `ok`, never its output.
    - **Rule events.** Denials (the gate's or the before-gate's, with the reason), reverts of protected files (D31), and a writer command that ran with proxy-only network.
    - **App events from the build loop:** build started, implementation started (Mode 1, 2 or 3), review round n started, round n verdict (passed, or n issues), paused (by you, or for a spec problem), resumed, spec revision started, round limit reached, build done (clean, or open issues remain), build stopped, build failed, and change round n started.
  - **Storage (D62, user's choice).** A new app-data store, `src/main/activity/store.ts`, with one JSON-lines file per project and feature, `activity/<projectId>/<feature>.jsonl`, in the app-data folder. Main only, with its folder, clock and file seams injected, like the sessions store.
    - Writes are queued per file, and appends are batched (flushed at most every 500 ms and at each app event), so a burst of tool calls costs one write.
    - A bad line is skipped and counted, never fatal.
    - The store becomes the fourth app-data store in `tests/unit/env-boundary.test.ts`.
  - **Lifetime (user's choice).** The latest build only.
    - Start build clears the feature's log. Revisions, resumes and change rounds of the same build add to it.
    - The log is capped at the newest 2,000 lines, trimmed on write.
    - The file is deleted when the feature is closed (the close in `ship.ts` / `ship-handlers.ts`, after the lock reads closed).
  - **Reading and push.**
    - A new call `harness:build-activity` (sender check, a project and a feature validated like the other build calls) returns the feature's lines.
    - A new event `harness:build-activity-changed` (project, feature) is sent after each flush, and the page re-reads on it. There is no polling, and the 2 s bound holds because a flush is at most 500 ms after the event.
  - **The derivation (`src/shared/build-activity.ts`, pure).** It maps records to lines: time (H:MM:SS, local), actor (writer, reviewer, rule, app), text and tone (normal, good, rule, app).
    - The text is plain language from fixed templates: "edited src/x.ts", "created tests/y.test.ts", "read SPECS.md", "ran pnpm test · passed", "blocked: writer tried to edit SPECS.md (spec is locked)", "round 2 review started".
    - The filters:
      - **All:** every line;
      - **Files:** file reads, writes, edits, lists and searches;
      - **Tests:** test commands;
      - **Rules:** refused calls, reverts and proxy-only network events.
    - Internal state ids never appear in the text.
  - **The Activity panel** (`src/renderer/builds/ActivityLog.tsx`), in the Builds page's side panel under the facts, per Build.dc.html:
    - an "Activity" heading;
    - a `role="group"` labelled "Filter", with four real buttons using `aria-pressed`;
    - an ordered list of lines, newest at the bottom;
    - Rule lines in the rule colour token with the actor word "rule" and the text "blocked: …" or "reverted: …", so they never rely on colour alone;
    - the view stays at the end while lines arrive, unless the user has scrolled up;
    - an empty state: "No activity yet." (or, for a filter, "Nothing in this filter yet.").
  - **Docs:** D62 in decisions.md; CHANGELOG; design-notes §6 (Activity log) and §7 (kept differences from the capture); workflow-engine.md ("Build view and Tasks panel" plus the recorder and store); CLAUDE.md (D1–D62, the reading list, the fourth app-data store in the boundary rule); the phase doc; and the progress follow-ups.
- **Out:**
  - The spec-problem pause and round-limit screens (p7-decision-screens).
  - Elapsed, cost and timing (phase 8).
  - Any change to the tool policy, the gate or the rules themselves.
  - The reviewer's streamed thoughts, such as the design's "checking AC5 …". Only tool calls, rule events and app events are recorded.
  - Test counts parsed from command output (the user chose passed or failed only).
  - Activity for planner chat runs (the chat shows its own steps, D53), and an activity view outside the Builds page.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, repo, base branch | `p7-activity-log`, this repo, base `main`, branch `feature/p7-activity-log` | none (set by the phase plan) |
| Where activity is stored (D62) | An app-data store: one JSON-lines file per project and feature, outside the repo, pushed to the page | A file next to the ledger in `docs/specs/<feature>/`, written through the environment and committed (it reuses the 2 s watch, but it is written while commands run and `docs/specs/` is protected, and costs a remote write per call on WSL or SSH); in memory only (lost on restart) |
| How long it is kept (D62) | The latest build only: Start build clears it, revisions and change rounds add to it, capped at the newest 2,000 lines, deleted at close | Every build, capped, with a separator line; the current revision only |
| A command line's result | Passed or failed, from the tool result's `ok`; no output text is stored | Also test counts parsed from the output; no result |
| Local e2e runs | The implementor reports `NEEDS-E2E` and the orchestrator asks Yes / No (the user's standing pre-approval applies while in force). CI always runs the e2e. | none |

Defaults stated, not asked:

- **No secrets.** A record holds the job, the tool, the sanitized target, the allowed flag, the reason (a fixed policy text), the test flag and the passed flag. It holds no argument other than the target, no file content and no command output. A unit test feeds a call with a key-like argument and file content, and checks that neither reaches the store.
- **Time:** an ISO timestamp from the injected clock; the page shows local H:MM:SS.
- **Allowed rule events are not shown twice.** An allowed gate decision is the tool-call line itself. Only denials, reverts and proxy-only network events add Rule lines; an OS-level network event is not shown.
- **Write verbs:** `write_file` to a path that did not exist reads "created", otherwise "wrote". `edit_file` reads "edited". The runner reports the tool name, so "created" needs the tool result. Where the result does not say, the line reads "wrote".
- **Tests filter:** a `run_command` call whose program and arguments match a detected test form. A build form (and any other command) shows under All only.

## Approach

1. **Recorder and record type** (`src/shared/build-activity.ts` types plus `src/main/activity/recorder.ts`):
   - `ActivityRecord` is a discriminated union (`tool`, `rule`, `app`).
   - The recorder turns `ToolCallStep` and `RuleEvent` values into records. The test flag comes from the project's `DetectedCommands`, through `commandPolicyFor`.
2. **Job runner hooks** (`job-runner.ts`, `app-runner.ts`):
   - `createAppJobRunner` takes an optional `onActivity` sink.
   - Rule events still go to the log, and the denials, reverts and network events also go to the sink.
   - The runner's per-call report gains the command's test flag and, after the tool runs, the result's `ok` (a new optional field on `ToolCallStep`). The chat's own use stays unchanged.
3. **Build-loop app events** (`build-loop.ts`): a new optional `onActivity` option emits an app record at each event in the list above. No transition changes.
4. **Store** (`src/main/activity/store.ts`): append, batch, cap, clear and delete, with a queue per file, a tolerant read, and injected seams. Tests use a temp folder.
5. **Wiring** (`build-calls.ts`, `src/main/index.ts`):
   - `runnerFor` and the controller get the sink for their project and feature.
   - Start build clears the log.
   - The close deletes it.
   - The call `harness:build-activity` and the event `harness:build-activity-changed` are added, with the bridge types in `src/shared/bridge.ts` and the preload.
6. **Derivation** (`src/shared/build-activity.ts`): the lines, the tone and the filters, with unit tests over every record kind.
7. **Panel** (`ActivityLog.tsx` and `.css`, in `BuildsPage.tsx`): tokens only, with tests of the render and the CSS.
8. **e2e** (`tests/e2e/build-view.spec.ts`): a build with the fake model shows lines within 2 s, and the Rules filter shows a refused call as a Rule line. A 1440 by 900 capture is compared with Build.png.
9. **Docs.**

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| Each tool call reaches a callback with tool, path and allowed | `src/main/workflow/job-runner.ts:35-46`, `:143-151` |
| Every gate decision, revert and network event is a typed RuleEvent with a sanitized target and no other argument | `src/main/policy/rule-event.ts:20-49`, `:127-136` |
| A build's rule events only go to the log today | `src/main/workflow/app-runner.ts:47`; `build-calls.ts:143` passes `deps.log` |
| The build runner is built per feature, so a per-feature sink fits | `build-calls.ts:126-154` (`runnerFor`) |
| The controller has a change callback but no event stream | `build-loop.ts:84-85` (`onChange`) |
| A build push to the window already exists | `src/main/index.ts:1152-1157` (`buildChanged`) |
| Test and build command forms are detected separately | `src/main/policy/command-allowlist.ts:36-51` |
| The app-data stores are the only `node:fs` users outside env and git, checked by a test | `tests/unit/env-boundary.test.ts:46-75`; `src/main/sessions/store.ts:10` |
| The design puts Activity in the side panel, with four filter buttons with aria-pressed and red "rule" lines | `docs/design/screens/Build.dc.html` (aside: "Activity", `role="group" aria-label="Filter"`) |

## Risks

- **Write volume.** A long build makes thousands of calls. Batched appends and a 2,000-line cap bound the file, and the unit test of the cap shows it.
- **"created" against "wrote"** needs the tool's result. If the result does not say, every `write_file` reads "wrote", which the spec allows.
- **e2e timing on CI.** The fake-model build must make a refused call for the Rules check. The e2e seeds that call through the fake model's script, as the existing build-view tests do.
- **The close deletes the log.** A user who wants the activity after close does not have it. The SUMMARY and the ledger stay as the record.

## Open questions

none
