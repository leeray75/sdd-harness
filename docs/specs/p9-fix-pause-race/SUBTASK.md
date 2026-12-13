# Don't drop a choice made while a build is still saving

**Parent:** none: no parent chosen
**Spec:** docs/specs/p9-fix-pause-race/SPECS.md
**Repo and base branch:** sdd-harness, `main`, feature branch `feature/p9-fix-pause-race`

## Context

A build shows as paused or done a moment before it has finished saving. A choice made in that gap is refused inside the controller, and Continue, Stop and Ask for changes still answer "ok", so the click is lost. The choice should wait for the save and then run, and a choice that another one overtook should get a visible refusal. The gap also made a unit test fail on Windows in CI on `main`.

## Required work

- T1 Tests that hold the save open
- T2 Wait for the call in flight
- T3 Remove the retry
- T4 Read the two other paths
- T5 Docs
- T6 Full check

## Acceptance criteria

AC1 to AC10 as written in docs/specs/p9-fix-pause-race/SPECS.md.

## Out of scope

- The workflow's nodes, events and transitions, the ledger format, the controller's own guard, and the window and its texts.
- Changing Start build or Approve result; the build only reports whether they are affected.
- A time limit for a save that hangs.
- A new D-number.

## Links

- Plan: docs/specs/p9-fix-pause-race/PLAN.md
- Spec and tasks: docs/specs/p9-fix-pause-race/SPECS.md, docs/specs/p9-fix-pause-race/tasks.md
