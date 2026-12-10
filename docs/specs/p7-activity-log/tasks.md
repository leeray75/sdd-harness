# Tasks: p7-activity-log

Work in order. After each task, run its check, then tick the box.

**Local e2e runs:** the user has pre-approved targeted local runs (`pnpm e2e <spec files>`) until further notice. Run only the specs you changed, once per change, and report each run. If that approval is withdrawn, stop and report `NEEDS-E2E: <which specs and why>` instead.

- [x] **T1 — Records and the derivation.** Add `src/shared/build-activity.ts` (pure):
  - the `ActivityRecord` union (tool, rule and app records, with the fields of G1);
  - the line derivation (time, actor, text, tone);
  - the four filters.
  **Check:** `pnpm test tests/unit/build-activity.test.ts` covers every record kind, every text template and every filter, and shows that no internal id appears in a text.
- [x] **T2 — Recorder and runner hooks.** (revised in revision 1: the passed flag is true only when the result is `ok` and its first output line, `run_command`'s own status line, is exactly `exit code 0`; a non-zero exit, a time-out, a signal or `ok: false` is failed; only the boolean is kept. Add runner tests for a non-zero exit and a time-out.) Add `src/main/activity/recorder.ts`. It turns tool calls, rule events and app events into records, with the test flag from the project's detected commands.
  - In `job-runner.ts`, add the optional fields to `ToolCallStep`: the test flag; after the call, the passed flag; for `write_file`, created when the result says so. Leave the chat's use unchanged.
  - Give `createAppJobRunner` an optional `onActivity` sink that gets the denials, reverts and proxy-only network events. The log keeps every rule event.
  **Check:** unit tests cover:
  - a refused call;
  - an allowed read;
  - a test command that passes and one that fails;
  - a build command (not a test);
  - a revert;
  - the secrets test of AC6.
  `pnpm test` passes for the changed files.
- [x] **T3 — Build-loop app events.** Add an optional `onActivity` to the build controller's options. Emit each G1 app event at its point, with no transition change. **Check:** unit tests over the controller (fake runner) show each app event in order for a clean build, a build with a fix round, a user pause and resume, a spec-problem pause, a round limit, a stop and a failure.
- [x] **T4 — The store.** Add `src/main/activity/store.ts`:
  - append batched (flush within 500 ms, at once on an app event);
  - a queue per file;
  - trim to 2,000;
  - clear, delete, and a tolerant read;
  - injected folder, clock, logger and file seams.
  Add it to the allowed set of `tests/unit/env-boundary.test.ts`. **Check:** unit tests with a temp folder cover one write per batch, the cap, clear, delete, a bad line and an app event's immediate flush, and the env-boundary test passes.
- [x] **T5 — Wiring, call and push.** (revision 1: the read call checks a known project and a valid slug, not reachability; the code already does this, so the task stays done.) In `build-calls.ts`:
  - give each build's runner and controller a sink for its project and feature;
  - clear the log at Start build.
  In the close path (`ship.ts` / `ship-handlers.ts` or its caller in `src/main/index.ts`), delete the log after a successful close. Add the call `harness:build-activity` (trusted sender, then the project and feature checks) and the event `harness:build-activity-changed`, with the bridge types and the preload. **Check:** unit tests for the call's refusals and its read, and the clear at Start build; `pnpm typecheck` passes.
- [x] **T6 — The Activity panel.** Add `src/renderer/builds/ActivityLog.tsx` and `.css` in the Builds page's side panel, under the facts, per Build.dc.html:
  - the heading;
  - the Filter group with four buttons with `aria-pressed`;
  - the ordered lines, with the tone colours from tokens and the rule tone with its actor word;
  - the scroll stays at the end unless the user has scrolled up;
  - both empty states.
  The page reads the call and re-reads on the push. **Check:** render tests (each tone, each filter, the empty states, the pressed state) and a CSS test (no raw colours, a focus ring) pass; `pnpm typecheck && pnpm lint` pass.
- [x] **T7 — e2e.** Extend `tests/e2e/build-view.spec.ts` (fake model server) so that a build shows activity lines within 2 s. The fake model's script includes a refused call (for example a write to the locked `SPECS.md`), and the Rules filter shows it as a "rule" line with "blocked:". Take the 1440 by 900 capture. **Check:** `pnpm e2e tests/e2e/build-view.spec.ts` passes locally (pre-approved), and the e2e runs on CI.
- [x] **T8 — Design check.** Compare the capture with Build.png. Fix the differences that have no reason, and list the kept ones in design-notes §7 under "Kept differences from the Build design (p7-activity-log)". **Check:** each remaining difference is listed with its reason.
- [x] **T9 — Docs.** (revised in revision 1: D62, workflow-engine.md and design-notes describe the passed flag as read from the exit status line, and the read call's check as a known project, not a reachable one.)
  - `CHANGELOG.md` `## [Unreleased]`;
  - D62 in `docs/decisions.md`;
  - design-notes §6 (Activity log) and §7;
  - `docs/workflow-engine.md`: the recorder, the store, the call and push, `build-activity.ts`;
  - `CLAUDE.md`: D1–D62, the reading list, the fourth app-data store in the boundary rule;
  - every other stale doc (README.md, docs/PRD.md, docs/workflow.md, the phase 7 doc);
  - the phase 7 progress file's follow-ups.
  **Check:** `pnpm format:check` passes, and every doc touched is listed in changes.md.
