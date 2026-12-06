# p6-build-start: the build loop wired into the app

**Parent:** none: no parent chosen (tracker off; Phase 6 row 4)
**Spec:** docs/specs/p6-build-start/SPECS.md
**Repo and base branch:** sdd-harness, `main`, feature branch `feature/p6-build-start`

## Context

The build controller (D37) is written and tested, but nothing in the app creates one, so after the spec is approved no build can start from the Workspace. This work wires it in:

- Start build and Not now on the Next bar;
- the "Who does what" card;
- the "Started the build" receipt with a live build card;
- tasks ticking off in the Tasks tab;
- See every step and Pause (D59) on the working bar;
- the paused choices, with Revise handled by the planner and the re-approval resuming the build;
- an interrupted state after a restart.

## Required work

- T1: Engine and ledger (PAUSE, `paused by:`, `parseLedger`).
- T2: The controller (pause, continue, the revise cap, `onChange`).
- T3: Session lines and the Next bar.
- T4: Main (the build calls and their wiring).
- T5: The renderer (the "Who does what" card, the build card, the choice cards).
- T6: e2e and the design comparison.
- T7: The docs.
- T8: The full check.

## Acceptance criteria

- **AC1:** `PAUSE` moves `implementing` and `reviewing` to `paused` only, as a `user` event. The ledger writes and reads `paused by:`, and `parseLedger` returns the limit, the rounds and `pausedBy`.
- **AC2:** The controller's `pause()` takes effect after the current step, Continue and Stop work as specified, and Revise is refused at a user pause and after 2 revisions. `requestEdit` is allowed while a revision is awaited, and `onChange` runs after each ledger write.
- **AC3:** The four build calls check the sender and the exact shape and refuse with fixed texts. Start build creates the controller with the app's runner and the chat model, saves the receipt, and returns before the build ends. No `node:fs` or `node:child_process` is imported in `build-calls.ts`.
- **AC4:** At `spec-approved`, the bar shows Start build and Not now (Not now focuses the message box). The "Who does what" card shows three rows with the model name, and Change is disabled with its reason.
- **AC5:** During a build, the receipt and the build card show the rounds from the ledger, the live round's phase, and a named progress bar of the tasks. The Tasks tab's count rises as tasks tick.
- **AC6:** The working bar reads "Building · review round n of m" with See every step (the ledger in the reader) and Pause ("Pausing after this step", then "The build is paused" with Continue and Stop).
- **AC7:** At a spec problem, the problem and the choice cards show, mirrored by the bar. Revise moves the build to `spec-changed`, sends `edit-approved-spec` from the click, and starts the planner's revise run. After the approval, the build resumes with Mode 3.
- **AC8:** After a restart, a build cut off shows "The build stopped when the app closed" with Start build. Starting again saves the interrupted line and writes a fresh ledger.
- **AC9:** The message box stays enabled during a build. A reply being written still shows Stop ahead of the build's bar.
- **AC10:** Tokens only, real controls, text for every status, WCAG 2.2 AA. The captures are compared with Flow3Approved and Flow4Building, and the kept differences are written down.
- **AC11:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
- **AC12 (docs):** The CHANGELOG, D59, CLAUDE.md, workflow-engine.md, workflow.md, design-notes §6 and §7, PRD F4 and README where stale, and the progress file's follow-ups, all on the feature branch.

## Out of scope

- **Row 5 (`p6-review-and-ship`):** the review result, Approve and push, Ask for changes after the build, Not yet and Mark as done.
- **Row 6:** Start next feature.
- **Phase 7:** the full Build view and the Tasks panel's build states.
- **Phase 8:** choosing models (Change stays disabled).
- **The round-limit choice:** the build ends with "Open issues remain", as now.
- **Answers about the build in the chat.**
- **A true resume after a restart.**

## Links

- Plan: docs/specs/p6-build-start/PLAN.md
- Spec and tasks: docs/specs/p6-build-start/SPECS.md, docs/specs/p6-build-start/tasks.md
