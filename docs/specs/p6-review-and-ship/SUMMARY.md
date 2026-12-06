# Summary Report: p6-review-and-ship
Ticket: none   Date: 2026-12-06
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built
The Workspace now carries a feature from `build-done` to `closed`. The reviewer reports a pass or fail per acceptance criterion. That table reaches SUMMARY.md and the Report tab, with rows, chips and the Status, Branch and Commit facts. After a build, a "Build finished" line shows the review result card: four headline numbers, the Report link, and the proposed commit message with Edit.

The amber Next bar offers Approve and push, Ask for changes and Not yet:
- **Approve and push** sends `approve-result` with the optional, main-checked `message` (D60).
- **Ask for changes** runs a change round through the new `harness:build-changes` call.
- **Not yet** focuses the message box.

After the push, the bar shows Mark as done, or Push again if the push failed. The "Approved the result" and "Marked as done" receipts come with the ship reply and the shipped card (the follow-ups and Copy ticket). The `closed` bar is green, with Copy ticket.

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/agent/jobs/reviewer.ts | edited | The output format gains the Acceptance criteria table | T1 |
| src/shared/build-reports.ts | edited | `ReviewReport.criteria`; `parseReview` reads the table, tolerant of a missing or malformed section | T1 |
| src/shared/build-docs.ts | edited | `renderSummary` writes the criteria table or `not reported`, and the `Findings: a fixed of b` line | T1 |
| src/main/workflow/build-loop.ts | edited | The ledger review keeps the parsed criteria | T1 |
| src/shared/spec-docs.ts | edited | `parseSummary`, never throws | T2 |
| src/shared/documents-pane.ts | edited | `reviewHeadlines`, `criteriaRowsOf` | T2 |
| src/main/git/git.ts | edited | `headCommit` (`rev-parse --short HEAD`, read-only, hex check) | T3 |
| src/main/env/types.ts | edited | `headCommit` in `GitPart` | T3 |
| src/main/env/local.ts | edited | Binds `headCommit`; the other backends get it from `createGit` | T3 |
| src/shared/human-actions.ts | edited | `checkCommitMessage`; `approve-result` alone accepts an optional `message` (D60) | T3 |
| src/main/workflow/ship.ts | edited | `ShipOptions.message` re-checked; `proposedCommitMessage`; `readShipState` | T3, T4 |
| src/main/human/ship-handlers.ts | edited | Passes the checked message into the ship step | T3 |
| src/shared/bridge.ts | edited | `ShipState`, `FeatureDocs.ship`, `harness:build-changes`, `buildChanges`, `BuildStateResult.hasController` | T4, T5 |
| src/preload/index.ts | edited | Exposes `buildChanges` | T4 |
| src/shared/build-run.ts | edited | `parseBuildChangesRequest` and its fixed reasons | T4 |
| src/main/workflow/build-calls.ts | edited | The `changes` call; `build-finished` saved on arrival at build-done; `hasController` | T4, T5 |
| src/shared/chat-sessions.ts | edited | The `build-finished` event and the `approved-result` and `marked-done` receipts | T4 |
| src/main/workflow/feature-docs.ts | edited | The documents read's `ship` field at build-done and closed | T4 |
| src/main/workflow/feature-docs-calls.ts | edited | Passes the commit format to the documents read | T4 |
| src/main/index.ts | edited | Registers `harness:build-changes`; receipt wrappers on approve-result and mark-done; `appendShipReceipt` moved above the approved-spec JSDoc (R1-2) | T4, R1-2 |
| src/shared/next-bar.ts | edited | The build-done and closed rows, texts, actions and disabled reasons | T5 |
| src/renderer/workspace/NextBar.tsx | edited | Handlers for Approve and push, Push again, Mark as done, Not yet and Copy ticket | T5, T6 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Holds the ship read, the edited message, the notes field and the Report request; wires the handlers | T5, T6 |
| src/renderer/workspace/ReviewResultCard.tsx | created | The review result card | T6 |
| src/renderer/workspace/ReviewResultCard.css | created | Its styles, tokens only | T6 |
| src/renderer/workspace/ShipReply.tsx | created | The lines under "Approved the result" | T6 |
| src/renderer/workspace/ShipReply.css | created | Its styles, tokens only | T6 |
| src/renderer/workspace/ShippedCard.tsx | created | The shipped card with the follow-ups and Copy ticket | T6 |
| src/renderer/workspace/ShippedCard.css | created | Its styles, tokens only | T6 |
| src/renderer/workspace/ChatView.tsx | edited | Draws the review card, the ship reply and the shipped card under their lines | T6 |
| src/renderer/workspace/DocumentsPane.tsx | edited | The Report tab's summary line, criteria rows and facts | T6 |
| src/renderer/workspace/DocumentsPane.css | edited | Styles for those, tokens only | T6 |
| tests/unit/build-reports.test.ts | edited | Criteria parsing cases | T1 |
| tests/unit/build-docs.test.ts | edited | The criteria table, `not reported` and the Findings line | T1 |
| tests/unit/spec-docs-summary.test.ts | created | `parseSummary` | T2 |
| tests/unit/documents-pane-review.test.ts | created | `reviewHeadlines`, `criteriaRowsOf` | T2 |
| tests/unit/git.test.ts | edited | `headCommit` | T3 |
| tests/unit/ship.test.ts | edited | The approved message, `proposedCommitMessage`, `readShipState` | T3 |
| tests/unit/human-actions.test.ts | edited | The message accepted on approve-result only, bad text refused | T3 |
| tests/unit/ship-handlers.test.ts | edited | The message passed through | T3 |
| tests/unit/project-checks.test.ts | edited | `headCommit` in the git part fixture | T3 |
| tests/unit/build-calls.test.ts | edited | `build-finished`, the change round and its refusals, `hasController`; `vi.waitFor` waits for the background build | T4, T5, T9 |
| tests/unit/bridge.test.ts | edited | `buildChanges` in the bridge | T4 |
| tests/unit/build-run-changes.test.ts | created | `parseBuildChangesRequest` | T4 |
| tests/unit/chat-sessions-review.test.ts | created | The build-finished event and the two receipts | T4 |
| tests/unit/feature-docs-ship.test.ts | created | The `ship` field | T4 |
| tests/unit/next-bar.test.ts | edited | The build-done and closed rows | T5 |
| tests/e2e/review-ship.spec.ts | created | Scenarios (a)–(f) plus the captures, on a temp repo with a local bare origin | T7 |
| tests/fixtures/chat/review-code.sse | created | Scripted writer turn | T7 |
| tests/fixtures/chat/review-changes.sse | created | Scripted changes.md write | T7 |
| tests/fixtures/chat/review-pass.sse | created | Scripted PASS review with an AC table | T7 |
| tests/fixtures/chat/review-analysis.sse | created | Scripted Mode 2 analysis for the change round | T7 |
| tests/e2e/build-start.spec.ts | edited | The stopped build's bar text | T7 |
| tests/e2e/next-bar.spec.ts | edited | The closed bar shows "Shipped" and Copy ticket | T7 |
| tests/e2e/smoke.spec.ts | edited | `buildChanges` in the bridge keys | T7 |
| CHANGELOG.md | edited | "Review and ship from the Workspace" under Unreleased | T8 |
| CLAUDE.md | edited | D1–D60; the Ship and close pointer names the new code | T8 |
| README.md | edited | Status paragraph and D1–D60 | T8 |
| docs/PRD.md | edited | F4's built-so-far paragraph | T8 |
| docs/decisions.md | edited | D60 and the note under D38 | T8 |
| docs/design-notes.md | edited | §6 and §7 built-so-far notes and the kept differences, including the three visual ones (R1-3) | T8, R1-3 |
| docs/workflow-engine.md | edited | Ship and close, Build loop, Next bar | T8 |
| docs/workflow.md | edited | Section 4 | T8 |
| docs/phases/phase-06-progress.md | edited | D60 and the row 5 follow-ups | T8 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p6-review-and-ship/PLAN.md | created | The approved plan | planning |
| docs/specs/p6-review-and-ship/SPECS.md | created | The approved spec | planning |
| docs/specs/p6-review-and-ship/SUBTASK.md | created | The child-ticket draft | planning |
| docs/specs/p6-review-and-ship/tasks.md | created | T1–T9, all ticked | T1–T9 |
| docs/specs/p6-review-and-ship/build-ledger.md | created | The build ledger | build |
| docs/specs/p6-review-and-ship/changes.md | created | The implementor's change list | build |
| docs/specs/p6-review-and-ship/SUMMARY.md | created | This report | build |

git and changes.md agree: every file git shows is listed, and every listed file is in git.

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | pass | Reviewer prompt table; `parseReview` criteria with missing and malformed cases; `renderSummary` table, `not reported` and Findings line (reviewer round 2; build-reports and build-docs tests) |
| AC2 | pass | `parseSummary` in try/catch; `reviewHeadlines` and `criteriaRowsOf` give the dash and the id fallback (round 2; spec-docs-summary and documents-pane-review tests) |
| AC3 | pass | `approve-result` alone accepts `message`, checked in `parseFeatureRequest` and again in ship.ts, committed verbatim; D60 in decisions.md (rounds 1 and 2; human-actions and ship tests) |
| AC4 | pass | `headCommit` in `Git` and `GitPart`, bound through `createGit`; `readShipState`; git stays in `src/main/git/` (rounds 1 and 2; git, ship and env-boundary tests) |
| AC5 | pass | `harness:build-changes` checks the sender and shape, refuses with noLive and notDone, runs `requestChanges` (round 1; build-run-changes and build-calls tests) |
| AC6 | pass | "Build finished" and the review card; the Report rows and facts (round 2; e2e review-ship (a)) |
| AC7 | pass | `buildDoneBar` order; Ask for changes notes field; Not yet focus; Mark as done after the push, Push again after a failure (round 2; next-bar tests; e2e (b), (d), (e), (f)) |
| AC8 | pass | The receipts with the ship reply and the shipped card; the green closed bar with Copy ticket (round 2; chat-sessions-review tests; e2e (b), (c)) |
| AC9 | pass | Tokens only (grep clean), real controls, `role` status and alert text; captures compared by eye with Flow5Done and Flow6Closed, and the kept differences written in design-notes §7 (round 2) |
| AC10 | pass | The implementor's runs: typecheck, lint, format:check pass; `pnpm test` 3123 passed, 69 skipped; `pnpm e2e` 95 passed, 2 skipped (macOS only). The fix round changed no behaviour and reran typecheck, lint and format:check |
| AC11 | pass | CHANGELOG, D60, CLAUDE.md, workflow-engine.md, workflow.md, design-notes §6 and §7, PRD F4, README and the progress follow-ups (round 2, checked by grep, not read in full) |

## Needs a runtime check
- **Push again saves a second "Approved the result" receipt** (spec §6 saves it on ok and on pushKept). Decide whether a duplicate line is acceptable.
- **A failed build saves "Build finished" before "The build could not finish..."** (spec §6). This is a wording follow-up in phase-06-progress.md.
- **After a restart, an edited commit message is lost** (by design). After approval, the card's commit row falls back to the proposed message, which may differ from what was committed.
- **`copyTicketNow` has no try/catch around `navigator.clipboard.writeText`.** Check how a clipboard rejection shows.
- **The Copy ticket e2e spies on `writeText` instead of reading the clipboard back.** Confirm the real clipboard on CI or by hand.
- **The design comparison was by eye, not pixel-checked:** `test-results/review-ship/review-result.png` and `shipped.png`.
- **`tests/unit/build-calls.test.ts` had a timing flake,** mitigated with `vi.waitFor`. Watch it in CI.

## Review ledger
Covers every revision, copied from `docs/specs/p6-review-and-ship/build-ledger.md`.
### Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: build-finished is saved for a failed build too | minor | src/main/workflow/build-calls.ts:156-175 | REJECT | Spec §6 saves it "once each time a live controller reaches build-done", and a failed build reaches build-done | None; kept as a follow-up |
| R1-2: `appendShipReceipt` splits `appendApprovedSpecReceipt` from its JSDoc | minor | src/main/index.ts:~794-812 | ACCEPT | Confirmed | Moved it; no behaviour change |
| R1-3 (runtime note): AC9 kept differences missing | — | docs/design-notes.md §7 | ACCEPT | AC9 requires them | Added three bullets |

### Revision 0, round 2  (PASS)
No findings.

## Spec revisions
none

## Rejected findings
- **R1-1:** The implementor kept "Build finished" on a failed build because spec §6 triggers it on every arrival at `build-done`, and a failed build ends there through END_BUILD. Suppressing it would need a spec decision. You can overrule this.

## Open issues
none

## Git state
feature/p6-review-and-ship; approved; committed and pushed in the commit that adds this report

## Next steps
Approve, commit and push; or request changes; or not yet.
