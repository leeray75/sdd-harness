# Make Approve result and Start build wait their turn

**Parent:** none: no parent chosen
**Spec:** docs/specs/p9-fix-approve-start-race/SPECS.md
**Repo and base branch:** sdd-harness, `main`, feature branch `feature/p9-fix-approve-start-race`

## Context

Approve result, Mark as done and Start build don't wait for a feature's work in flight. An approval can commit the previous round's report, two builds can start on the same files, and a change round can start during a commit. Each should wait its turn, check again, then run or give its existing refusal.

## Required work

- T1 Tests first
- T2 Start build and the ship step
- T3 The ship handlers
- T4 Docs
- T5 Full check

## Acceptance criteria

AC1 to AC9 as written in docs/specs/p9-fix-approve-start-race/SPECS.md.

## Out of scope

- The workflow's nodes, the ledger format, git's steps, and the window and its texts.
- Two different features of one project at once.
- A time limit for a save that hangs.

## Links

- Plan: docs/specs/p9-fix-approve-start-race/PLAN.md
- Spec and tasks: docs/specs/p9-fix-approve-start-race/SPECS.md, docs/specs/p9-fix-approve-start-race/tasks.md
