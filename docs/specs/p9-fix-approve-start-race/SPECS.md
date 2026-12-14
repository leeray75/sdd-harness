---
status: approved
ticket:
---

# p9-fix-approve-start-race: Approve result and Start build wait their turn

## Problem

`src/main/workflow/build-calls.ts` keeps each feature's controller call in flight (`flights`), and Continue, Stop, Revise, Ask for changes and the restart after an approval wait for it. Three paths do not take part:

- **Approve result and Mark as done** check the controller's node only. After a change round the node reads `build-done` before `SUMMARY.md` is written, so an approval in that gap can commit the new code with the previous round's report.
- **Start build** accepts while a finished build is still writing its files. It also checks for a live build, then awaits several steps before it stores the new controller, so two starts can create two controllers on the same files.
- **Ask for changes and Start build** do not know that an approval is committing and pushing, so the writer can edit files during the commit.

These were found by reading the code. None has been seen in use.

## Goals

- **G1: Start build takes the feature's place.** `start` keeps its order of refusals. After them it waits for the feature's call in flight, checks again that no controller is live, and records itself as the call in flight, with no wait between that check and the record. It holds the place until the build's own call replaces it, or until the start is refused or fails.
- **G2: One build per feature.** A second start that arrives while the first is starting or running gets `BUILD_REASONS.running`. It creates no controller, build id, usage record or chat line, and does not clear the activity log.
- **G3: A ship step takes the feature's place.** The build calls gain one function that runs a ship step for a feature. If the controller is live, the step runs at once, so it gives its refusal of today. Otherwise it waits until nothing is in flight, looks at the controller again, and runs the step as the call in flight until it ends, also when it throws.
- **G4: The ship handlers use it.** `approve-result` and `mark-done` in `src/main/human/ship-handlers.ts` run their whole work (the step, the lock refresh and the deletion of the activity log) through an injected function, wired in `src/main/index.ts`. The human-only channel's checks (D3, D33) are unchanged and run first.
- **G5: Docs.** `CHANGELOG.md`, `docs/workflow-engine.md` and the Phase 9 progress file say what changed, in the same build.

## Non-goals

- The workflow's nodes, events and transitions, the ledger format, `src/main/workflow/build-loop.ts`, the git steps of `src/main/workflow/ship.ts`, and the window and its texts.
- Two different features of one project working in the same folder at once.
- A time limit for a save that hangs.
- A new D-number: this repairs D38, D59 and D60 and settles nothing new.

## Acceptance criteria

- **AC1:** With the `SUMMARY.md` write of a change round held open, Approve result does not run its step. When the write ends, the step runs and reads the new round's report. Mark as done waits for a held write in the same way.
- **AC2:** With a write of a finished build held open, Start build waits, then starts, and the first build's files are complete before the new controller is made.
- **AC3:** Two starts made together give one `{ ok: true }` and one `{ ok: false, reason: BUILD_REASONS.running }`, with one controller, one `build` usage record and one started-build receipt.
- **AC4:** A start that is refused or throws gives the place back: the next Start build works.
- **AC5:** While a ship step is held open, Ask for changes and Start build wait, and run after it ends. They also run after a ship step that was refused or threw.
- **AC6:** While a writer or reviewer step runs, Approve result is refused at once with "a build is still running", and Start build at once with its text of today. A held step of one feature does not delay another feature or project. Pause, the state call and the activity call never wait.
- **AC7:** Each test of AC1, AC2, AC3 and AC5 fails on the code as it was before this change, and the build report says so with the result. The tests use held calls, with no timing and no retries.
- **AC8:** `CHANGELOG.md` has an entry under `## [Unreleased]` (Fixed). The build calls and "Ship and close" in `docs/workflow-engine.md` describe the wait. The Phase 9 progress file has a row 1b for this fix, and the two follow-ups of row 1a are marked as fixed. `CLAUDE.md`, `README.md`, `docs/PRD.md` and `docs/workflow.md` are checked and changed only if this makes them stale. No new document is needed.
- **AC9:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Open questions

- None.
