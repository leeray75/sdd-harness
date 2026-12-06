# p6-next-bar: the Next bar, with Stop, Approve plan, Approve spec and Ask for changes

**Parent:** none: no parent chosen (tracker off; Phase 6 row 3)
**Spec:** docs/specs/p6-next-bar/SPECS.md
**Repo and base branch:** sdd-harness, `main`, feature branch `feature/p6-next-bar`

## Context

The Workspace has no Next bar, so the user can't see the one next action, and nothing in the app approves a plan or a spec. This work adds the always-present Next bar in four styles, derived from the feature's workflow node. It moves Stop onto the bar and wires Approve plan (D58), Approve spec through the human-only channel, and Ask for changes. The approvals leave amber and green receipts that are saved in the session.

## Required work

- T1: The Next bar derivation.
- T2: Receipt lines.
- T3: Approve plan in main.
- T4: The bar in the renderer.
- T5: e2e and the design comparison.
- T6: The docs.
- T7: The full check.

## Acceptance criteria

- **AC1:** `nextBarOf` gives the style, sentence, explanation and buttons in Design §2 for every node, the start screen and a chat-only session. A reply being written always gives the working bar with Stop. The disabled reasons follow the order in §2. These are unit-tested.
- **AC2:** The Next bar shows directly above the message box on the start screen, in a chat-only session and on a feature. It is never absent, and uses tokens only (no hex in `NextBar.css`).
- **AC3:** Stop is on the Next bar while a reply is written and ends the reply. The message box has no Stop button. The existing chat e2e tests still pass.
- **AC4:** Approve plan sets only the `Status:` line of the feature's PLAN.md to `approved` through the project's environment. It saves a green "Approved the plan" receipt in the session and starts a planner run whose prompt is `PLAN_APPROVED_PROMPT`. Each refusal leaves the file and the session unchanged.
- **AC5:** Approve spec calls `approve-spec` through the human-only channel from the click. On success the lock is written, an amber "Approved the spec" receipt and the "Spec locked" line show, and the bar becomes "Start the build". A refusal shows its reason. The channel and handler are unchanged.
- **AC6:** Ask for changes focuses the message box and sets its placeholder to "Say what to change".
- **AC7:** Receipts are saved session lines with a fixed key, parsed with an exact shape. Their text and tone come from `RECEIPT_TEXTS`. They survive a reload.
- **AC8:** The bar is a labelled region with real buttons. A disabled button exposes its reason. The bar takes focus when it changes to amber, but not while the message box holds text.
- **AC9:** `plan-approve.ts` and the new main code import no `node:fs`, `node:fs/promises` or `node:child_process`. `harness:approve-plan` checks the sender and the exact request shape.
- **AC10:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
- **AC11 (docs):** Every item in Design §8 is written on the feature branch: the CHANGELOG entry, D58, design-notes §6, §7 and §11, workflow-engine.md, CLAUDE.md, PRD F4, workflow.md and README.md where stale, and the progress file's follow-ups.

## Out of scope

- **Row 4 (`p6-build-start`):** Start build, Not now, the "Who does what" card, the live build card, Pause, See every step and the paused choices.
- **Row 5 (`p6-review-and-ship`):** Approve and push, Ask for changes after the build, Not yet and Mark as done.
- **Row 6:** Start next feature, Open pull request and Copy ticket. From `spec-approved` on, the bar shows its sentence with no buttons.
- **The spec-problem and round-limit choice cards.**
- **An Approve button inside the planner's reply.**
- **The "Workflow rules on" and "N models ready" chips:** phase 8.
- **Publishing the child ticket:** it stays a draft (D8).

## Links

- Plan: docs/specs/p6-next-bar/PLAN.md
- Spec and tasks: docs/specs/p6-next-bar/SPECS.md, docs/specs/p6-next-bar/tasks.md
