# p6-review-and-ship: the review result, approve and push, and mark as done

**Parent:** none: no parent chosen (tracker off; Phase 6 row 5)
**Spec:** docs/specs/p6-review-and-ship/SPECS.md
**Repo and base branch:** sdd-harness, `main`, feature branch `feature/p6-review-and-ship`

## Context

After a build, the feature stops at `build-done` with a Next bar that has no buttons. The ship step (D38) works, but nothing in the Workspace calls it. This work adds the review result and the ship:

- the reviewer's result per acceptance criterion, carried into SUMMARY.md and the Report tab;
- four headline numbers;
- the commit message, editable (D60);
- Approve and push, Ask for changes and Not yet;
- Mark as done once the push succeeds, or Push again if it fails;
- the receipts, the shipped summary with the follow-ups, and Copy ticket.

## Required work

- T1: Criteria in the review and SUMMARY.md.
- T2: Reading SUMMARY.md (the numbers and the Report rows).
- T3: Git, ship and D60 (`headCommit`, the message field, the ship read).
- T4: Main (`build-changes`, the documents read's `ship` field, the session lines).
- T5: The Next bar.
- T6: The renderer (the review card, the ship reply, the shipped card, the Report tab).
- T7: e2e and the design comparison.
- T8: The docs.
- T9: The full check.

## Acceptance criteria

- **AC1:** The reviewer reports an Acceptance criteria table. `parseReview` returns it, tolerating a missing section. SUMMARY.md has the table, or `not reported`, and a `Findings: a fixed of b` line.
- **AC2:** `parseSummary`, `reviewHeadlines` and `criteriaRowsOf` give the numbers and the Report rows, and they never throw.
- **AC3:** `approve-result` alone accepts an optional, checked `message`, and the commit uses it verbatim. Every other action keeps its three keys. D60 is recorded.
- **AC4:** `headCommit` is in every backend's git part. `readShipState` gives the approval, the push state, the commit, the branch and the proposed message. Only `src/main/git/` runs git.
- **AC5:** `harness:build-changes` checks the sender and the shape, refuses with fixed texts, and runs `requestChanges` on the live controller.
- **AC6:** At `build-done`, the session shows "Build finished" and the review card: the numbers, the Report link, and the message with Edit. The Report tab shows a row per criterion and the facts.
- **AC7:** The bar offers these buttons in order:
  - Approve and push, Ask for changes (the notes field) and Not yet (focuses the message box);
  - after the push, only Mark as done;
  - after a failed push, only Push again.
- **AC8:** The "Approved the result" receipt comes with the ship reply, and the "Marked as done" receipt with the shipped card (the follow-ups and Copy ticket). The bar at `closed` is green with Copy ticket.
- **AC9:** Tokens only, real controls, text for every status, WCAG 2.2 AA. The captures are compared with Flow5Done and Flow6Closed, and the kept differences are written down.
- **AC10:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
- **AC11 (docs):** The CHANGELOG, D60, CLAUDE.md, workflow-engine.md, workflow.md, design-notes §6 and §7, PRD F4 and README where stale, and the progress file's follow-ups, all on the feature branch.

## Out of scope

- **Row 6:** Start next feature, Open pull request and the clicks-only walk.
- **Phase 7:** the full Build view.
- **Phase 8:** models, and the time and cost lines.
- **The tracker:** publishing the ticket (v1.1).
- **Not in v1:** a test count, a multi-line commit message, and keeping an edited message across a restart.

## Links

- Plan: docs/specs/p6-review-and-ship/PLAN.md
- Spec and tasks: docs/specs/p6-review-and-ship/SPECS.md, docs/specs/p6-review-and-ship/tasks.md
