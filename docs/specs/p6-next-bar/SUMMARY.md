# Summary Report: p6-next-bar

Ticket: none Date: 2026-12-05
Outcome: Clean
Review rounds: 2 of 3 in revision 2 (no review ran in revisions 0 and 1), plus user round U1 (CI fix); revisions: 2 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The Workspace now has a Next bar directly above the message box, always present. Its style (amber, blue, working with a spinner, green), sentence, explanation and buttons come from a pure derivation of the feature's node and the chat's state (`nextBarOf`, G1). Stop moved from the message box to the bar (G2).

- **Approve plan:** sets only PLAN.md's `Status:` line to `approved` through the project's environment. It saves a green "Approved the plan" receipt and starts a planner run that asks for the spec, the tasks and the ticket draft (D58, G3).
- **Approve spec:** runs through the unchanged human-only channel from the click and leaves an amber "Approved the spec" receipt (G4).
- **Ask for changes:** focuses the message box with "Say what to change" (G4).
- **Receipts:** saved session lines with a fixed key, so they survive a restart (G5).
- **The chat keeps room** (two spec revisions; amends D57's height rule):
  - **When the app chooses the height:** the documents pane's body is capped so the chat keeps at least 160 px, so the pane now starts collapsed below about 960 px of window height.
  - **When the user opens it:** an explicit Expand or drag opens it with a body of at least 120 px, keeping the message box inside the window.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/next-bar.ts | created | The bar's types, NEXT_BAR_TEXTS (plus `failed` for a call that rejects without a reason), nextBarOf and parseApprovePlanRequest | T1, T4 |
| tests/unit/next-bar.test.ts | created | Every node row, the start screen and chat-only session, the running rule, the disabled-reason order, the request parser | T1 |
| src/shared/chat-sessions.ts | edited | The receipt line, ReceiptKey, RECEIPT_TEXTS, parseReceiptLine, isReceiptKey and planApprovedPrompt(feature) | T2 |
| src/main/sessions/store.ts | edited | receipt() append (same queue and refusals as event()) and the load branch for receipt lines | T2 |
| src/main/chat/runs.ts | edited | historyFrom maps an approved-plan receipt to the plan prompt and skips approved-spec; ChatRuns.approvePlan (refusals in order, the plan write, the receipt, the run) | T2, T3 |
| src/renderer/workspace/ChatView.tsx | edited | Draws receipt lines with Receipt, using the table's text and tone | T2, T4 |
| src/shared/spec-docs.ts | edited | setPlanStatus: replaces only the first Status value, keeping the line ending and any BOM | T3 |
| src/main/workflow/plan-approve.ts | created | approvePlanFile through the environment, with refusals and an atomic write; no node:fs | T3 |
| src/shared/bridge.ts | edited | The harness:approve-plan channel, ApprovePlanResult and approvePlan | T3 |
| src/preload/index.ts | edited | Exposes approvePlan (project and feature only) | T3 |
| src/main/index.ts | edited | The approve-plan handler (sender, exact request, linked session) and the approve-spec wrapper that saves the amber receipt | T3 |
| tests/unit/plan-approve.test.ts | created | setPlanStatus and approvePlanFile cases | T3 |
| tests/unit/chat-sessions.test.ts | edited | Receipt line parser, text table, planner prompt | T2 |
| tests/unit/session-store.test.ts | edited | Receipt append, restart restore, refusals | T2 |
| tests/unit/chat-runs.test.ts | edited | History mapping; Approve plan refusals, success and failure | T2, T3 |
| tests/unit/bridge.test.ts | edited | approvePlan key, channel name, two-key request | T3 |
| src/renderer/workspace/NextBar.tsx | created | The bar: labelled section, icon tile, sentence, explanation, real buttons, disabled reasons, alert line, amber focus rule | T4, T5 |
| src/renderer/workspace/NextBar.css | created | Four styles, tokens only, radius 12, 800 px column, reduced-motion spinner | T4, T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | The bar's input and placement; Stop, Approve plan, Approve spec (from the click) and Ask for changes wired | T4 |
| src/renderer/workspace/MessageBox.tsx | edited | Stop and onStop removed; Send disabled while a reply is written; placeholderOverride, focus handle, onDraftChange | T4 |
| src/renderer/workspace/Chat.css | edited | The dead `.message-box__send--stop` rule removed | R1-1 |
| src/shared/documents-pane.ts | edited | CHAT_MIN_HEIGHT, PANE_MIN_BODY, docsBodyCap (automatic and user's cap) and capInForce | T4b |
| tests/unit/documents-pane.test.ts | edited | docsBodyCap and capInForce cases | T4b |
| src/renderer/workspace/DocumentsPane.tsx | edited | Measures the free height on render and resize; automatic cap until the user opens the pane, then the user's cap; aria-valuemax is the cap in force; saved state never changed by a cap; a drag starts from the body shown | T4b, R1-2 |
| tests/e2e/next-bar.spec.ts | created | Scenarios (a) to (h), screenshots of (c) and (d); (h) made robust to the re-measure after a resize | T5, R1-2 check |
| tests/e2e/documents-pane.spec.ts | edited | openPanel and (e)'s reload open the pane with an explicit Expand; (h) expects collapsed at 820 px and expanded at 1100 px | T5 |
| tests/e2e/planner-chat.spec.ts | edited | The Stop test clicks Stop on the Next bar and checks that the message box has none | T5 |
| tests/e2e/smoke.spec.ts | edited | The bridge key list includes approvePlan | T5 |
| CHANGELOG.md | edited | An entry under Unreleased | T6 |
| docs/decisions.md | edited | D58, and the D57 amendment for the two height caps | T6 |
| CLAUDE.md | edited | D1–D58; the Next bar files in "Read before planning" | T6 |
| docs/design-notes.md | edited | §6 Next bar, Chat blocks and Documents pane; §7 kept differences; §11 focus rule and cap; stale Stop lines fixed | T6, R1-1 |
| docs/workflow-engine.md | edited | A "Next bar" section and the new files | T6 |
| docs/PRD.md | edited | F4 "Built so far": the Next bar is built | T6 |
| README.md | edited | D1–D58; the status paragraph (phases 0–5 done, phase 6 in progress) | T6 |
| docs/phases/phase-06-progress.md | edited | D58 under Decisions added; row 3's follow-ups | T6 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p6-next-bar/PLAN.md | created | The approved plan | planning |
| docs/specs/p6-next-bar/SPECS.md | created | The spec, revised twice (Open questions record both revisions) | planning, revisions 1–2 |
| docs/specs/p6-next-bar/SUBTASK.md | created | The child-ticket draft (tracker off, not published) | planning |
| docs/specs/p6-next-bar/tasks.md | created | T1–T7 and T4b, all ticked | all |
| docs/specs/p6-next-bar/build-ledger.md | created | The build ledger | build |
| docs/specs/p6-next-bar/changes.md | created | The implementor's file list; a merged row split by the orchestrator | build |
| docs/specs/p6-next-bar/SUMMARY.md | created | This report | build |

All files that git shows are listed in changes.md; no row in changes.md is missing from git. The untracked `bash.exe.stackdump` predates the build and is not part of the work.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `nextBarOf` table, running rule and disabled-reason order in `tests/unit/next-bar.test.ts` |
| AC2 | Met | Bar above the message box on the start screen, chat-only and feature (e2e (a), (d), (g)); `NextBar.css` tokens only |
| AC3 | Met | Stop on the bar ends the reply; the message box has no Stop (e2e (c), planner-chat Stop test) |
| AC4 | Met | Only the Status line changes; green receipt; run with the plan prompt; refusals leave file and session unchanged (unit tests, e2e (b)) |
| AC5 | Met | approve-spec from the click through the unchanged channel; lock, amber receipt and Spec locked line; bar becomes "Start the build" (e2e (d)) |
| AC6 | Met | Focus and "Say what to change" (e2e (e)) |
| AC7 | Met | Exact-shape receipt lines, RECEIPT_TEXTS, survive reload (unit tests, e2e (f)) |
| AC8 | Met | Labelled region, real buttons, disabled reasons, amber focus unless the box holds text (e2e (d), unit tests) |
| AC9 | Met | `plan-approve.ts` has no node:fs or child_process (env-boundary passes); the sender check and exact request shape |
| AC10 | Met | typecheck, lint, format:check, test and e2e pass: see "Final check" below |
| AC11 | Met | CHANGELOG, D58 and the D57 amendment, design-notes §6/§7/§11, workflow-engine.md, CLAUDE.md, PRD F4, README, progress file; workflow.md read, not stale |
| AC12 | Met | `docsBodyCap` unit tests; e2e (h): collapsed with chat ≥ 160 px at 1280×800, Expand gives a body ≥ 120 px with the message box inside the window, a drag stops at the cap, stored height at 1100 px |

**Final check** (run by the orchestrator after round 2, the full suite on the final code): `pnpm typecheck`, `pnpm lint` and `pnpm format:check` pass; `pnpm test`: 140 files, 3004 passed, 69 skipped; `pnpm e2e`: 82 passed, 0 failed, 2 skipped (the macOS-only window-chrome tests); exit 0.

## Needs a runtime check

- **Visual comparison:** the bar was compared by eye with Main and Flow1Start (`test-results/next-bar/`). Rows 4–6 will add the remaining buttons.
- **The pane's new default:** it now starts collapsed at 1280×800 and at the 1440×900 design size, because the automatic cap needs about 960 px of window height. Confirm that this reads well on the user's desktop.
- **The separator's `aria-valuenow`** (the saved height) can exceed `aria-valuemax` (the cap in force) in a short window. This is recorded in the progress follow-ups for a screen-reader check.
- **Approve plan with a real model** (e2e uses the fake model server).

## Review ledger

Covers every revision, copied from `docs/specs/p6-next-bar/build-ledger.md`. No review ran in revisions 0 and 1: each paused at the implementation step for a spec problem.

### Revision 2, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: two design-notes lines still say Stop is in the message box; dead `.message-box__send--stop` rule | minor | docs/design-notes.md:241, :250; src/renderer/workspace/Chat.css:279 | ACCEPT | Stale under AC11; the rule is unused | Both lines fixed; the rule and its comment removed |
| R1-2: a drag starts from the saved height, so under an automatic cap the first move jumps the body to the cap and saves it | minor | src/renderer/workspace/DocumentsPane.tsx | ACCEPT | Confirmed | The drag starts from the body shown; next-bar (h) made robust to the re-measure after a resize (test-only, no assertion weakened) |

### Revision 2, round 2 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | Both fixes verified; the (h) change is timing only | |

### User-requested round U1 (after result approval; not counted against the cap)  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| U1-1: CI run 47622524688 (PR #51): windows-latest and macos-latest fail next-bar e2e (h) at line 431, with the chat at 126.36 and 86.36 px against the 160 px floor; the runners' windows can't reach 800 px of content height | major (CI red) | tests/e2e/next-bar.spec.ts (h) | ACCEPT (test-side cause) | The product holds the spec (floor kept or pane collapsed); the test assumed an 800 px window | Test only: (h) reads the content height with getContentSize after asking for 1280x800; the 800 px checks run only when it reached 800 and are otherwise skipped with a "not checked" annotation; Expand ≥ 120 and the drag's valuenow == valuemax and max < 300 hold at any height and stay; 160 and 120 not lowered; the 1100 px part unchanged. Local: typecheck, lint, format:check pass; next-bar + documents-pane e2e 16 passed. Reviewer: PASS, no findings (note: the skip path runs only on CI) |

## Spec revisions

- **Revision 1:** at 1280×800 the open documents pane (405 px) plus the new 87 px bar left the chat 0 px tall, and three chat e2e tests failed. You chose to revise. The decision was a height cap that keeps the chat at least 160 px, keeping the design's two-line bar. Not chosen: collapsing under 900 px; fixing only the tests at 1440×900; a one-row bar.
- **Revision 2:** the strict cap couldn't keep the pane open at 800 px (the fixed parts need 756 px of the 602 px available). You chose to revise. The decision was that the 160 px floor applies only when the app chooses the height (load, resize), and an explicit Expand or drag opens the pane with a body of at least 120 px. Not chosen: a strict cap with the tests at 1280×1000; a scrolling main column.

## Rejected findings

none

## Open issues

none

## Git state

Branch `feature/p6-next-bar`: approved; committed and pushed in the commit that adds this report.

## Next steps

Read this report, then approve, commit and push; or request changes; or not yet.
