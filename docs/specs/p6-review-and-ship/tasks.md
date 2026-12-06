# Tasks: p6-review-and-ship

Work in order. After each task, run its check, then tick the box.

- [x] **T1: Criteria in the review and SUMMARY.md.**
  - Add the Acceptance criteria table to the reviewer's prompt (`src/agent/jobs/reviewer.ts`).
  - Add `criteria` to `parseReview` (`src/shared/build-reports.ts`).
  - Add the table and the `Findings:` line to `renderSummary` (`src/shared/build-docs.ts`), as in Design §2.
  - Add the unit tests.
  - (AC1)

  **Check:** `pnpm test -- build-reports build-docs build-loop` passes; `pnpm typecheck` passes.

- [x] **T2: Reading SUMMARY.md.**
  - Add `parseSummary` (`src/shared/spec-docs.ts`), and `reviewHeadlines` and `criteriaRowsOf` (`src/shared/documents-pane.ts`), as in Design §3.
  - Add the unit tests.
  - (AC2)

  **Check:** `pnpm test -- spec-docs documents-pane` passes; `pnpm typecheck` passes.

- [x] **T3: Git, ship and D60.**
  - Add `headCommit` to `git.ts`, the `Git` interface, every backend's git part and the recording backend.
  - Add `checkCommitMessage` and the optional `message` on `approve-result` (`src/shared/human-actions.ts`).
  - In `ship.ts`, add `ShipOptions.message`, `proposedCommitMessage` and `readShipState`, and pass the message through the ship handlers (Design §1, §4, §5).
  - Add the unit tests.
  - (AC3, AC4)

  **Check:** `pnpm test -- git ship ship-handlers human-actions channel env-boundary` passes; `pnpm typecheck` passes.

- [x] **T4: Main.**
  - Add `parseBuildChangesRequest` and its reasons (`build-run.ts`), and the `harness:build-changes` call (`build-calls.ts`).
  - Add the documents read's `ship` field (`feature-docs.ts`, `feature-docs-calls.ts`).
  - Add the `build-finished` event and the `approved-result` and `marked-done` receipts (`chat-sessions.ts`), saved from `onChange` and the two handler wrappers in `src/main/index.ts`.
  - Add `buildChanges` and the `message` field to `bridge.ts` and the preload (Design §5, §6).
  - Add the unit tests.
  - (AC5, AC8)

  **Check:** `pnpm test -- build-run build-calls feature-docs chat-sessions bridge env-boundary` passes; `pnpm typecheck` passes.

- [x] **T5: The Next bar.**
  - Add the `build-done` and `closed` rows, their texts, actions and disabled reasons in `src/shared/next-bar.ts` (Design §7).
  - Add the unit tests.
  - (AC7)

  **Check:** `pnpm test -- next-bar` passes; `pnpm typecheck` passes.

- [x] **T6: The renderer.**
  - Add `ReviewResultCard.tsx`, `ShipReply.tsx` and `ShippedCard.tsx`, with their CSS (tokens only).
  - Add the Report tab's summary line, criteria rows and facts in `DocumentsPane`.
  - Wire the bar actions, the notes field, the edited message and Copy ticket in `NextBar.tsx`, `WorkspaceScreen.tsx` and `ChatView.tsx` (Design §8).
  - (AC6, AC7, AC8, AC9)

  **Check:** `pnpm typecheck` and `pnpm lint` pass; `grep -nE '#[0-9a-fA-F]{3,8}\b' src/renderer/workspace/ReviewResultCard.css src/renderer/workspace/ShipReply.css src/renderer/workspace/ShippedCard.css` finds nothing.

- [x] **T7: e2e and the design comparison.**
  - Add `tests/e2e/review-ship.spec.ts`, scenarios (a) to (g), with a temp git repo, a local bare origin, and the fake model server scripted with an AC table in the review (Design §9).
  - Update any existing e2e or unit test whose bar or SUMMARY expectations change.
  - Save the captures and compare them with Flow5Done and Flow6Closed.
  - (AC6–AC9)

  **Check:** `pnpm e2e -- review-ship build-start next-bar documents-pane` passes.

- [x] **T8: The docs.**
  - Write every item of Design §10: the CHANGELOG, D60, CLAUDE.md, workflow-engine.md, workflow.md, design-notes §6 and §7 with the kept differences, PRD F4 and README where stale, and the progress file's follow-ups.
  - (AC11)

  **Check:** `grep -n "D60" docs/decisions.md CLAUDE.md docs/workflow-engine.md docs/phases/phase-06-progress.md` finds each file; `pnpm format:check` passes.

- [x] **T9: The full check.**
  - Run the whole suite.
  - (AC10)

  **Check:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
