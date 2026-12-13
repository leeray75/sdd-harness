# Plan: Don't drop a choice made while a build is still saving

Ticket:
Status: approved
Date: 2026-12-13

## Objective

A build shows as paused, or done, a moment before it has finished saving that state. A choice made in that moment is refused inside the build controller. Continue, Stop and Ask for changes still answer "ok", so the click is lost with no message. The restart after a spec is approved again can be lost the same way. This fix makes such a choice wait for the save and then run. It also removes the cause of the Windows CI failure on `main` (run 49169480919).

## Scope

- **In:**
  - Continue, Stop and Revise at a pause (the user's own pause and a spec problem).
  - Ask for changes right after a build ends.
  - The restart after a revised spec is approved again.
  - A choice that is overtaken by another one gets a visible refusal, never a false "ok".
  - Tests that hold the save open on purpose, so the gap is hit every time.
  - Removing the retry that `p9-usage-tracking` added to the Revise test.
- **Out:**
  - Any change to the workflow's nodes, events or transitions, the ledger format, the window or its texts.
  - Start build and Approve result in the same gap. They go through other code and no failure has been seen. The build checks by reading whether they are affected, and reports it as a follow-up.
  - Speeding up the ledger write.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Fix the app or the test? | The app (the user, 2026-12-13) | The test only: CI goes green, but clicks can still be lost |
| What happens to a choice made in the gap? (default) | It waits for the save to finish, then runs | Refuse it with a message: honest, but the user has to click again for no reason they can see |
| What if two choices arrive in the gap? (default) | The first runs. The second is checked again after it and gets the existing refusal, such as "The build is not paused" | Run both in order: a Stop after a Continue would then act on a build that is already running |
| Base branch (default) | `main`, on `feature/p9-fix-pause-race` | None |
| New D-number? (default) | No: this repairs D59 and D60 and settles nothing new | None |

The rows marked "default" are my choices. Approving this plan accepts them.

## Approach

The change is in `src/main/workflow/build-calls.ts`.

1. Keep, per project and feature, the promise of the controller call that is in flight. `settle` already follows each background call to its end, including its saved line in the chat. Revise, which is awaited directly, is kept too.
2. `resume`, `changes` and `resumeAfterApproval` first check the node, as today. If a call is still in flight, they wait for it, then check again. Only then do they call the controller. Between the last check and the call there is no wait, so two choices can't both pass.
3. A choice is still refused at once while a writer or reviewer step runs, because the node is not at a resting place then. Nothing waits for a whole step.
4. The controller's own guard in `build-loop.ts` stays as it is.

Then the tests, in `tests/unit/build-calls.test.ts`: an environment whose write of `build-ledger.md` can be held open makes the gap certain. The Revise test loses its retry. The test that failed in CI (`tests/unit/usage-wiring.test.ts`) is not changed.

Last, the docs: `CHANGELOG.md` under `## [Unreleased]`, the build calls in `docs/workflow-engine.md`, and the Phase 9 progress file.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The node reads paused before the ledger is written | `pauseByUser` in `src/main/workflow/build-loop.ts`: `advance('PAUSE')` comes before `await this.writeLedger()`; the spec-problem pause does the same |
| A choice in that gap is refused | `exclusive` in `build-loop.ts` refuses while `busy` is set, and `busy` is cleared only after the write |
| Continue and Stop still answer "ok" | `resumeChoice` in `build-calls.ts` returns `{ ok: true }` without reading the outcome |
| This happens in practice | A temporary test made the choice in the gap: the call returned ok, the log read `build: refused`, and the build stayed paused |
| It explains the CI failure | The failed test waits for `pausedBy` to read "you", then chooses Continue, then waited 20 s for a build that never finished |
| Ask for changes has the same gap | `finish` writes the ledger and `SUMMARY.md` after the node is already `build-done`, and `changes` returns `{ ok: true }` without reading the outcome. From reading, not reproduced |
| The restart after an approval has the same gap | The revise path moves to `spec-changed` before its ledger write, and `resumeAfterApproval` ignores a refusal. From reading, not reproduced |

## Risks

- A wait that never ends if the save hangs. Today the build is stuck in that case too; the choice would wait with it.
- The order of lines in the chat could change. Waiting for the whole background call keeps "build finished" before the next change round, and a test checks it.

## Open questions

None.
