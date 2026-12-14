# Summary Report: p9-fix-approve-start-race

Ticket: none Date: 2026-12-13
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor sonnet; reviewer sonnet; data agent not used (the user's choice from the last two builds, stated before the approval and reused); respawns: none

## What was built

Approve result, Mark as done and Start build now wait for a feature's work in flight, as Continue, Stop, Revise and Ask for changes already did. An approval waits for the new report to be saved. A second Start build for the same feature is refused as already running. Ask for changes and Start build wait while an approval is committing and pushing. A build at work still refuses an approval at once.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/main/workflow/build-calls.ts | edited | `start` waits for the call in flight, checks again and takes the feature's place with no wait between. New `shipStep` runs a ship step as the call in flight | T2 |
| src/main/human/ship-handlers.ts | edited | New optional `runStep`; both handlers run their whole work through it | T3 |
| src/main/index.ts | edited | Wires `runStep` to `shipStep` | T3 |
| tests/unit/build-calls.test.ts | edited | The tests of AC1 to AC6, with held writes, starts and ship steps | T1 |
| tests/unit/ship-handlers.test.ts | edited | Both handlers run through `runStep`, and its throw reads as a refusal | T1 |
| CHANGELOG.md | edited | Fixed entry under Unreleased | T4 |
| docs/workflow-engine.md | edited | The build calls and "Ship and close" describe the wait | T4 |
| docs/phases/phase-09-progress.md | edited | Row 1b; the two follow-ups of row 1a marked fixed | T4 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-fix-approve-start-race/PLAN.md | created | The plan | planning |
| docs/specs/p9-fix-approve-start-race/SPECS.md | created | The approved spec | planning |
| docs/specs/p9-fix-approve-start-race/SUBTASK.md | created | The ticket draft, not published | planning |
| docs/specs/p9-fix-approve-start-race/tasks.md | created | The tasks, ticked | T1 to T5 |
| docs/specs/p9-fix-approve-start-race/changes.md | created | The implementor's changes table | T1 to T5 |
| docs/specs/p9-fix-approve-start-race/build-ledger.md | created | The build ledger | build |
| docs/specs/p9-fix-approve-start-race/SUMMARY.md | created | This report | build |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | Tests hold the real `SUMMARY.md` write of a change round; the step then reads "change rounds: 1" from disk. A second ship step waits for the same write |
| AC2 | Met | A test holds a finished build's write; Start build waits, then starts |
| AC3 | Met | Two starts together, and two starts waiting on one ship step, give one start and one refusal |
| AC4 | Met | Tests for a start that is refused and one that throws |
| AC5 | Met | Tests for both choices behind a held ship step and behind one that threw |
| AC6 | Met | Tests for a ship step during a writer step and for a second feature; the existing tests of the immediate refusals still pass |
| AC7 | Met | On the unchanged product code 14 of the 65 tests in the two files failed, all of AC1, AC2, AC3 and AC5 included. The AC1 and AC5 ones failed because `shipStep` did not exist yet, so they show the missing part and not the wrong commit itself |
| AC8 | Met | The three docs are changed. `CLAUDE.md`, `README.md`, `docs/PRD.md` and `docs/workflow.md` do not describe this wait and are not stale |
| AC9 | Met | Run again after the review: typecheck, lint and format:check exit 0; 204 test files, 3997 passed, 69 skipped. The two affected files passed 10 of 10. On Windows |

## Needs a runtime check

- The wiring in `src/main/index.ts` is covered by the type check and by tests on each side of it. The clicks-only walk in CI runs it end to end; no local e2e was run.
- If Ask for changes waits behind one approval and a second approval or Mark as done is queued too, Ask for changes can be refused as running. Nothing is lost: the refusal is shown, and the user can send it again.

## Review ledger

Covers every revision, copied from `docs/specs/p9-fix-approve-start-race/build-ledger.md`.

### Revision 0, round 1 (PASS)

No findings.

## Spec revisions

None.

## Rejected findings

None.

## Open issues

None.

## Git state

Branch feature/p9-fix-approve-start-race; approved; committed and pushed in the commit that adds this report

## Next steps

Merge the pull request when CI is green, then close the spec.
