# p6-next-feature-and-walk: Start next feature, Open pull request and the clicks-only walk

**Parent:** none: no parent chosen (tracker off; Phase 6 row 6, the last)
**Spec:** docs/specs/p6-next-feature-and-walk/SPECS.md
**Repo and base branch:** sdd-harness, `main`, feature branch `feature/p6-next-feature-and-walk`

## Context

A shipped feature stops at `closed` with only Copy ticket. The design (Flow6Closed) also offers:

- **Start next feature**, which starts fresh with a short summary of the shipped one;
- **Open pull request**.

This work adds both, proves a whole feature runs with clicks only, compares Main and Flow3–Flow6 with their designs, fixes row 5's three small defects, and writes a checklist of the checks no build can run.

## Required work

- T1: The row 5 fixes:
  - no "Build finished" on a failed build;
  - no second "Approved the result" on Push again;
  - the Copy ticket catch.
- T2: The carried summary (`carrySummaryOf`, `harness:carry-summary`).
- T3: The carry in a new session (the `carry` key, the carry line, the planner's framed first turn).
- T4: Open pull request (D61, `harness:open-pull-request`).
- T5: The bar and the renderer (the closed bar, the shipped card, the carried card).
- T6: The walk (`full-walk.spec.ts`) and the review-ship updates.
- T7: The design check (five captures against Main and Flow3–Flow6).
- T8: The docs and `docs/phases/phase-06-checks.md`.
- T9: The full check.

## Acceptance criteria

- **AC1:** Main builds a summary of at most 1,500 characters from SUMMARY.md, SPECS.md and the ship state, and it never throws. The call refuses a feature that is not closed, with fixed texts.
- **AC2:** A carried start or send writes a carry line after the session header. The renderer never sends the text, and the planner's first turn is the framed background.
- **AC3:** Open pull request opens `https://github.com/<owner>/<name>/pull/new/<branch>` only for a pushed branch of a GitHub project, with fixed refusals. D61 is recorded.
- **AC4:** The closed bar and the shipped card match Flow6Closed: "Shipped. Start the next feature?", and the buttons Start next feature, Open pull request and Copy ticket, each with its disabled reason.
- **AC5:** Start next feature opens the start screen with a carried card (Remove drops it), and the new session shows it.
- **AC6:** A failed build saves only "The build could not finish". Push again saves no second receipt. A failed clipboard write shows "Could not copy. Try again."
- **AC7:** `full-walk.spec.ts` runs from New feature to Start next feature with clicks only. The idea is the one typed text.
- **AC8:** The unit tests and the `review-ship` updates cover the new behaviour, and `env-boundary` passes.
- **AC9:** The five captures are compared with the designs. Small gaps are fixed and structural ones are written down. The UI uses tokens only, real controls and text for every status, and meets WCAG 2.2 AA.
- **AC10:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
- **AC11 (docs):** The CHANGELOG, D61, CLAUDE.md, workflow-engine.md, design-notes §6 and §7, PRD F4, workflow.md and the phase doc where stale, the progress file's follow-ups, and the twelve-item `docs/phases/phase-06-checks.md`, all on the feature branch.

## Out of scope

- **Creating the pull request through the GitHub API**, or any host but GitHub.
- **A model-written summary.**
- **Later phases:** the Build view (phase 7), and models with time and cost (phase 8).
- **Publishing the ticket** (v1.1).
- **Run by the user from the checklist, not in the build:** real-model runs, a real paste, a real hosted push, remote backends, a screen reader.
- **After the close:** the phase summary and the roadmap mark.

## Links

- Plan: docs/specs/p6-next-feature-and-walk/PLAN.md
- Spec and tasks: docs/specs/p6-next-feature-and-walk/SPECS.md, docs/specs/p6-next-feature-and-walk/tasks.md
