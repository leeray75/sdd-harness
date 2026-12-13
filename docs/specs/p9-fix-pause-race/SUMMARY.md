# Summary Report: p9-fix-pause-race
Ticket: none   Date: 2026-12-13
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor sonnet; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built
A choice made while a build is still saving its pause or its end now waits for the save and then runs. This covers Continue, Stop, Revise, Ask for changes and the restart after a revised spec is approved (G1). The calls keep each feature's controller call in flight, up to its saved line in the chat, check the node before and after the wait, and then call the controller with no wait in between. A choice that another one overtook gets an existing refusal text, never a false "ok" (G2). A choice made during a writer or reviewer step is still refused at once, and no other feature waits (G3). The new tests hold the ledger write open, so they hit the gap every time (G4).

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| tests/unit/build-calls.test.ts | edited | Added the ledger-write hold (a wrapped Environment gating the temporary file of `build-ledger.md`), a scripted runner and the tests of AC1 to AC7; removed the retry and its comment from the Revise test. | T1, T3 |
| src/main/workflow/build-calls.ts | edited | Keeps the call in flight per project and feature (`flights`, `track`, covering `settle`'s whole follow-up and Revise); `resume`, `changes` and `resumeAfterApproval` go through `whenFree`, which checks the node, waits, checks again and calls the controller with no wait between. | T2 |
| CHANGELOG.md | edited | Fixed entry under Unreleased. | T5 |
| docs/workflow-engine.md | edited | The build calls describe the wait for the call in flight. | T5 |
| docs/phases/phase-09-progress.md | edited | Row 1a for this fix and the follow-up with the check of Start build and Approve result (`path:line`). | T4, T5 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-fix-pause-race/PLAN.md | created | The approved plan. | planning |
| docs/specs/p9-fix-pause-race/SPECS.md | created | The approved spec. | planning |
| docs/specs/p9-fix-pause-race/SUBTASK.md | created | The ticket draft; not published, no tracker is set. | planning |
| docs/specs/p9-fix-pause-race/tasks.md | created | The six tasks, all ticked. | T1 to T6 |
| docs/specs/p9-fix-pause-race/build-ledger.md | created | The build's ledger. | build |
| docs/specs/p9-fix-pause-race/changes.md | created | The implementor's file rows. | T1 to T6 |
| docs/specs/p9-fix-pause-race/SUMMARY.md | created | This report. | build |

## Acceptance criteria
"Own check" is the orchestrator's run after the review: typecheck, lint, format:check and test exit 0, with 204 files, 3980 passed and 69 skipped. All of it ran on Windows.

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | Continue and Stop at a user pause, with the write held: `build-calls.test.ts` |
| AC2 | Met | Revise, Continue and Stop at a spec-problem pause: same file |
| AC3 | Met | Ask for changes after a finished build, with the order of `build-finished`: same file |
| AC4 | Met | The restart after an approval while Revise's write is held: same file |
| AC5 | Met | Continue then Stop, and Ask for changes twice: same file |
| AC6 | Met | A running step, the calls that never wait, and another project's build over the same folder: same file |
| AC7 | Met | A held write that fails releases the choice: same file |
| AC8 | Met | Before the change 10 of 37 tests failed, AC1 to AC4 among them (the implementor's run). The retry is gone, `usage-wiring.test.ts` is unchanged, and both files passed 20 of 20 in the implementor's run and in the own check |
| AC9 | Met | The three docs above; `CLAUDE.md`, `README.md`, `docs/PRD.md` and `docs/workflow.md` were checked and are not stale |
| AC10 | Met | The own check |

## Needs a runtime check
- **CI:** the Windows job that failed on `main` (run 49169480919; the other three jobs passed) must pass on this branch's pull request.
- If Start build is clicked in the gap (see the follow-ups), the older call in flight is no longer the one a later choice waits for. That choice is then refused with a visible text, not accepted.

## Review ledger
Covers every revision, copied from `docs/specs/p9-fix-pause-race/build-ledger.md`.
### Revision 0, round 1  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

## Spec revisions
none

## Rejected findings
none

## Open issues
None in this work. The check the spec asked for found two related gaps, from reading the code only, not reproduced and not changed here:
- **Approve result:** right after a change round ends, the previous round's `SUMMARY.md` is still on disk. A click in that gap could approve and commit the old report.
- **Start build:** a click right as a build ends is accepted and makes a second controller on the same files, so the two could interleave their writes.

Both could wait for the same call in flight. They are in the Phase 9 progress file's follow-ups.

## Git state
feature/p9-fix-pause-race; approved; committed and pushed in the commit that adds this report

## Next steps
Open the pull request, merge it once CI is green on every job, then close the spec.
