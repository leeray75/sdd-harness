---
status: approved
ticket:
---

# p9-fix-pause-race: don't drop a choice made while a build is still saving

## Problem

The build controller moves to its new node (`paused`, `spec-changed` or `build-done`) before it has written its files. Until the write ends it refuses every call as "a build step is already running". The window already shows the new state, so the user can click in that gap.

Continue and Stop at a pause, and Ask for changes after a build, answer `{ ok: true }` without reading that refusal. The click does nothing and no message says so. Revise shows the refusal, for a reason the user can't see. The restart after a revised spec is approved ignores a refusal too.

The gap is short, and it made one unit test fail on Windows in CI on `main` (run 49169480919). A temporary test that made the choice in the gap reproduced it for Continue.

## Goals

- **G1: A choice in the gap runs.** In `src/main/workflow/build-calls.ts`, the calls know when a controller call of a feature is still in flight, up to the end of its background follow-up (its outcome line and its saved line in the chat). Continue, Stop, Revise, Ask for changes and the restart after an approval wait for it when the node already allows the choice, then run.
- **G2: No false "ok".** After the wait the call checks everything again: the controller the feature has now, its node, and that nothing else is in flight. The check and the controller call have no wait between them. A choice that another one overtook gets the existing fixed refusal for the state it finds. No new text is added.
- **G3: Nothing else waits.** A choice made while a writer or reviewer step runs is refused at once, as today. Pause, the state call and the activity call never wait. One feature's save never holds up another feature or project.
- **G4: Tests that hit the gap every time.** The tests hold the write of `build-ledger.md` open through the environment, with no timing and no retries. The retry around Revise in `tests/unit/build-calls.test.ts` is removed.
- **G5: Docs.** `CHANGELOG.md`, `docs/workflow-engine.md` and the Phase 9 progress file say what changed, in the same build.

## Non-goals

- The workflow's nodes, events and transitions, the ledger format, the controller's own guard (`exclusive` in `src/main/workflow/build-loop.ts`), and the window and its texts.
- Start build and Approve result in the same gap. The build reads the code for both and records in the progress file's follow-ups whether they are affected. It does not change them.
- A time limit for a save that hangs.
- A new D-number: this repairs D59 and D60 and settles nothing new.

## Acceptance criteria

- **AC1:** With the ledger write of a user pause held open, Continue does not return and starts no step. When the write ends, it returns `{ ok: true }` and the build runs to its end. The same holds for Stop, which ends the build as "Stopped by the user".
- **AC2:** With the ledger write of a spec-problem pause held open, Revise waits, then returns `{ ok: true }`, and the state call gives the approved copy. Continue and Stop at that pause wait and then run too.
- **AC3:** With a write of a finished build held open, Ask for changes waits, then returns `{ ok: true }`, and the change round runs. The `build-finished` line of the first build is saved before the round starts, and the round saves its own.
- **AC4:** With the ledger write of Revise held open, `resumeAfterApproval` still restarts the build once the write ends.
- **AC5:** Two choices made in one gap: the first runs, the second gets `{ ok: false }` with a fixed text of `BUILD_REASONS`, and exactly one of them acts. Covered for Continue then Stop, and for Ask for changes twice.
- **AC6:** While a writer step runs, Continue and Ask for changes are refused at once with their texts of today. The state call answers while a write is held open. A held write of one feature does not delay a choice of another.
- **AC7:** A held write that then fails does not leave a choice waiting for ever: the call returns.
- **AC8:** Each test of AC1 to AC4 fails on the code as it was before this change, and the build report says so with the result. The Revise test has no retry. `tests/unit/usage-wiring.test.ts` is not changed, and passes 20 times in a row.
- **AC9:** `CHANGELOG.md` has an entry under `## [Unreleased]` (Fixed). The build calls in `docs/workflow-engine.md` describe the wait. The Phase 9 progress file has a row for this fix and the result of the check of Start build and Approve result. `CLAUDE.md`, `README.md`, `docs/PRD.md` and `docs/workflow.md` are checked and changed only if this makes them stale. No new document is needed.
- **AC10:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Open questions

- None.
