# Changes: p9-fix-pause-race

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| tests/unit/build-calls.test.ts | edited | Added the ledger-write hold (a wrapped Environment gating the temporary file of `build-ledger.md`), a scripted runner and the tests of AC1 to AC7; removed the retry and its comment from the Revise test. | T1, T3 |
| src/main/workflow/build-calls.ts | edited | Keeps the call in flight per project and feature (`flights`, `track`, covering `settle`'s whole follow-up and Revise); `resume`, `changes` and `resumeAfterApproval` go through `whenFree`, which checks the node, waits, checks again and calls the controller with no wait between. | T2 |
| CHANGELOG.md | edited | Fixed entry under Unreleased. | T5 |
| docs/workflow-engine.md | edited | The build calls describe the wait for the call in flight. | T5 |
| docs/phases/phase-09-progress.md | edited | Row 1a for this fix and the follow-up with the check of Start build and Approve result (`path:line`). | T4, T5 |
| docs/specs/p9-fix-pause-race/tasks.md | edited | Ticked the tasks whose checks pass. | T1 to T6 |
