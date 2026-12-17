# Summary Report: p9-fix-git-test-limit

Ticket: none Date: 2026-12-17
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The time limit of the unit tests that run real git is now 60 seconds instead of 20, in `tests/unit/ship.test.ts` and `tests/unit/git.test.ts`. A stalled Windows runner had failed one ship test on `main` (CI run 49973921626, attempt 1). The same run passed on all four jobs when the Windows job was run again (attempt 2) with no code change. The app and what the tests check did not change.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| `tests/unit/ship.test.ts` | edited | `SLOW` raised from 20 s to 60 s, with a comment that gives the reason | T1 |
| `tests/unit/git.test.ts` | edited | `SLOW` raised from 20 s to 60 s, with a comment that gives the reason | T1 |
| `CHANGELOG.md` | edited | Entry under `### Fixed` | T2 |
| `docs/phases/phase-09-progress.md` | edited | Row `3a`; Prettier realigned the table's padding | T2 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| `docs/specs/p9-fix-git-test-limit/SPECS.md` | created | The approved spec | - |
| `docs/specs/p9-fix-git-test-limit/tasks.md` | created | The tasks, all ticked | - |
| `docs/specs/p9-fix-git-test-limit/changes.md` | created | The implementor's record of the files | - |
| `docs/specs/p9-fix-git-test-limit/build-ledger.md` | created | The build ledger | - |
| `docs/specs/p9-fix-git-test-limit/SUMMARY.md` | created | This report | - |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | met | The diff of both test files shows only the `SLOW` line and its comment |
| AC2 | met | Run by the implementor: `pnpm test` 4226 passed, 69 skipped; typecheck, lint and format:check clean |
| AC3 | met | The `CHANGELOG.md` entry and row `3a` of the progress file |

## Needs a runtime check

- A real runner stall can't be produced on demand, so the new limit is not proven against one. A stall longer than 60 seconds would still fail a test.

## Review ledger

### Revision 0, round 1 (PASS)

No findings.

## Spec revisions

none

## Rejected findings

none

## Open issues

none

## Git state

approved; committed and pushed in the commit that adds this report

## Next steps

Approve, commit and push; or request changes; or not yet.
