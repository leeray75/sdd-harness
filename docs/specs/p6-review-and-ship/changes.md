# Changes: p6-review-and-ship

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/agent/jobs/reviewer.ts | edited | The output format gains the Acceptance criteria table, and "What to check" item 1 asks for it (Design §2). | T1 |
| src/shared/build-reports.ts | edited | `CriterionResult` and `ReviewReport.criteria`; `parseReview` reads the table and drops malformed rows (Design §2). | T1 |
| src/shared/build-docs.ts | edited | `LedgerReview.criteria`; `renderSummary` writes the criteria table or `not reported`, and the `Findings: a fixed of b` line (Design §2). | T1 |
| src/main/workflow/build-loop.ts | edited | The ledger review keeps the parsed criteria in memory (Design §2). | T1 |
| tests/unit/build-reports.test.ts | edited | Criteria in the parse fixture; missing, malformed and capped tables (AC1). | T1 |
| tests/unit/build-docs.test.ts | edited | Criteria table, `not reported` and the Findings line in SUMMARY.md (AC1). | T1 |
| src/shared/spec-docs.ts | edited | `SummaryFile` and `parseSummary`: the outcome, rounds, findings, criteria, files, Git state, approval and the bullets of SUMMARY.md, never throws (Design §3). | T2 |
| src/shared/documents-pane.ts | edited | `reviewHeadlines`, `criteriaRowsOf` and the criterion titles from SPECS.md (Design §3). | T2 |
| tests/unit/spec-docs-summary.test.ts | created | Unit tests for `parseSummary` (AC2). | T2 |
| tests/unit/documents-pane-review.test.ts | created | Unit tests for `reviewHeadlines` and `criteriaRowsOf` (AC2). | T2 |
| src/main/git/git.ts | edited | `headCommit` (`rev-parse --short HEAD`, read-only, hex check) in the `Git` interface, `createGit` and the local instance (Design §4). | T3 |
| src/main/env/types.ts | edited | `headCommit` in `GitPart`, so every backend's git part has it (Design §4). | T3 |
| src/main/env/local.ts | edited | Binds `headCommit` in the local git part. WSL, SSH and container get it from `createGit` (Design §4). | T3 |
| src/shared/human-actions.ts | edited | `checkCommitMessage` and the fixed reason; `approve-result` accepts an optional `message` and no other action does (D60, Design §1, §5). | T3 |
| src/main/workflow/ship.ts | edited | `ShipOptions.message`; `proposedCommitMessage` split out; `messageFor` checks the approved message before any write; `readShipState` (Design §1, §4). In T4 it imports `ShipState` from `src/shared/bridge.ts` instead of declaring it. | T3, T4 |
| src/main/human/ship-handlers.ts | edited | Passes the checked `message` of approve-result into the ship step (Design §5). | T3 |
| tests/unit/git.test.ts | edited | `headCommit` on a real repo: the id, no commit, and not a repository (AC4). | T3 |
| tests/unit/ship.test.ts | edited | Approved message: verbatim, refused cases with no write; `proposedCommitMessage`; `readShipState` (AC3, AC4). | T3 |
| tests/unit/human-actions.test.ts | edited | The approve-result message accepted, refused on other actions and on bad text, reason echoes nothing (AC3). | T3 |
| tests/unit/ship-handlers.test.ts | edited | The handler passes the message to approveResult, and none without one (AC3). | T3 |
| tests/unit/project-checks.test.ts | edited | Adds `headCommit` to the hand-built git part fixture, so the typecheck holds (Design §4). | T3 |
| src/shared/bridge.ts | edited | `ShipState` and `FeatureDocs.ship`; the `harness:build-changes` channel and `HarnessBridge.buildChanges` (Design §5, §6); `BuildStateResult.hasController`, so Ask for changes knows whether a controller exists in this session (Design §7, §5). | T4, T5 |
| src/preload/index.ts | edited | Exposes `buildChanges(request)`, passing only its three keys (Design §5). `humanAction` already passes `message` through. | T4 |
| src/shared/build-run.ts | edited | `parseBuildChangesRequest`, the item limits and the `noLive` and `notDone` reasons (Design §5). | T4 |
| src/main/workflow/build-calls.ts | edited | The `changes` call, refused in order and run in the background; `build-finished` saved once per arrival at build-done, from the controller's change callback; `hasController` in the state (Design §5, §6, §7). | T4, T5 |
| src/shared/chat-sessions.ts | edited | The `build-finished` event, and the `approved-result` (amber) and `marked-done` (green) receipts, with their texts (Design §6). | T4 |
| src/main/workflow/feature-docs.ts | edited | `readFeatureDocs` gives `ship` at build-done and closed, with the project's commit format (Design §6). | T4 |
| src/main/workflow/feature-docs-calls.ts | edited | `commitFormatOf` dependency, passed to the documents read (Design §6). | T4 |
| src/main/index.ts | edited | Registers the `harness:build-changes` handler; wraps approve-result and mark-done to save their receipts; passes the commit format to the documents read (Design §6); `appendShipReceipt` moved above the approved-spec receipt's JSDoc (R1-2). | T4, R1-2, round 1 |
| tests/unit/build-calls.test.ts | edited | Expects `build-finished` before `build-failed` (a failed build also reaches build-done); the ask-for-changes refusals and the change round (AC5); `hasController` in the state (AC5, Design §7). | T4, T5 |
| tests/unit/bridge.test.ts | edited | The exposed `harness` members now include `buildChanges` (AC5). | T4 |
| tests/unit/build-run-changes.test.ts | created | Unit tests for `parseBuildChangesRequest` (AC5). | T4 |
| tests/unit/chat-sessions-review.test.ts | created | Unit tests for the build-finished event and the two ship receipts (AC8). | T4 |
| tests/unit/feature-docs-ship.test.ts | created | Unit tests for `ship` in the documents read: null before build-done, facts at build-done (AC6, AC8). | T4 |
| src/shared/next-bar.ts | edited | The build-done rows (before approval, approved and pushed, push failed, a change round running), the closed row, their texts and actions, and the disabled reason of Ask for changes with no live build (Design §7). `NextBarInput` gains `ship` and `buildLive`. | T5 |
| tests/unit/next-bar.test.ts | edited | The build-done and closed rows, Ask for changes disabled with `noLive`, Not yet and Copy ticket enabled on a read-only project (AC7). | T5 |
| src/renderer/workspace/NextBar.tsx | edited | Props and handlers for Approve and push, Push again, Mark as done, Not yet and Copy ticket; each button carries `data-next-action` for focus return (Design §7, §8). | T5, T6 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | The build read keeps `ship` and the parsed SUMMARY; the edited message, the notes field and the Report request are held here; the bar's and the card's handlers (approve-result with the card's message, Mark as done, Copy ticket, Ask for changes and Send changes), and the review card's inputs in the chat build (Design §7, §8). | T5, T6 |
| src/renderer/workspace/ReviewResultCard.tsx | created | The review result card: four numbers, the Report button, the commit message with Edit (checked with `checkCommitMessage`), and the notes field with Send changes and Cancel; read-only after the approval (Design §8). | T6 |
| src/renderer/workspace/ReviewResultCard.css | created | The card's styles, tokens only (Design §8). | T6 |
| src/renderer/workspace/ShipReply.tsx | created | The three lines under the "Approved the result" receipt: the commit, the push, and the ticket draft (Design §8). | T6 |
| src/renderer/workspace/ShipReply.css | created | The reply's styles, tokens only (Design §8). | T6 |
| src/renderer/workspace/ShippedCard.tsx | created | The shipped card under "Marked as done": the feature, the follow-ups or "No follow-ups", and Copy ticket (Design §8). | T6 |
| src/renderer/workspace/ShippedCard.css | created | The card's styles, tokens only (Design §8). | T6 |
| src/renderer/workspace/ChatView.tsx | edited | `ChatBuildView` gains `ship` and `review`; the review card draws under the latest "Build finished" line, the ship reply under the latest approval and the shipped card under the latest shipping; the event text includes build-finished (Design §8). | T6 |
| src/renderer/workspace/DocumentsPane.tsx | edited | The `reportRequest` prop selects the Report tab; the Report tab's summary line, criteria rows with pass and fail chips, and the facts column (Status, Branch, Commit) (Design §8). | T6 |
| src/renderer/workspace/DocumentsPane.css | edited | Styles for the Report tab's summary line and criteria rows, tokens only (Design §8). | T6 |
| tests/e2e/review-ship.spec.ts | created | The review and ship e2e: (a) the card and the Report rows, (b) edit and Approve and push with a real local origin, (c) Mark as done and the shipped card with its copy spy, (d) Ask for changes, (e) a failed push and Push again, (f) Not yet (Design §9). | T7 |
| tests/fixtures/chat/review-code.sse | created | The writer's write_file call of the code file, for the clean build (T7). | T7 |
| tests/fixtures/chat/review-changes.sse | created | The writer's write_file call of changes.md, with one row (T7). | T7 |
| tests/fixtures/chat/review-pass.sse | created | The reviewer's PASS with the Acceptance criteria table (T7). | T7 |
| tests/fixtures/chat/review-analysis.sse | created | The writer's Mode 2 analysis of the two change items U1-1 and U1-2 (T7). | T7 |
| tests/e2e/build-start.spec.ts | edited | The stopped build's bar now reads "Approve the result to commit and push", not "Review the result" (T7, D60). | T7 |
| tests/e2e/next-bar.spec.ts | edited | The closed bar shows "Shipped" and Copy ticket, not the old sentence with no button (T7, D60). | T7 |
| tests/e2e/smoke.spec.ts | edited | The bridge's member list includes `buildChanges` (T7). | T7 |
| tests/unit/build-calls.test.ts | edited | The change-round and build-failed waits use `vi.waitFor` with a longer timeout, so the timing of the background build does not decide the test under a full run (T9). | T9 |
| docs/specs/p6-review-and-ship/tasks.md | edited | Ticked T1 to T9 after their checks passed. | T1, T2, T3, T4, T5, T6, T7, T8, T9 |
| CHANGELOG.md | edited | The "Review and ship from the Workspace" entry under Unreleased (AC11). | T8 |
| CLAUDE.md | edited | D1–D60, and the Ship and close pointer names the review and ship code (AC11). | T8 |
| README.md | edited | The status paragraph names the review and ship, and the decision range is D1–D60 (AC11). | T8 |
| docs/PRD.md | edited | F4's built-so-far paragraph names the review and ship, not the buttons as still to come (AC11). | T8 |
| docs/decisions.md | edited | D60, and the amendment note under D38 (AC11). | T8 |
| docs/design-notes.md | edited | §6 built-so-far notes for the Report tab and the Next bar; §7 built-so-far for steps 6 and 7 and the kept differences, now with the three visual differences of the review card, the commit row and the shipped card (AC9, AC11). | T8, R1-3 (AC9), round 1 |
| docs/workflow-engine.md | edited | "Ship and close" (the message, the ship read, the receipts), "Build loop" (the criteria), and "Next bar" (the review rows) (AC11). | T8 |
| docs/workflow.md | edited | Section 4 names the review card, the editable message and Mark as done (AC11). | T8 |
| docs/phases/phase-06-progress.md | edited | D60 under Decisions added; the row 5 follow-ups (AC11). | T8 |
