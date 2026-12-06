# Tasks: p6-next-bar

Work in order. After each task, run its check, then tick the box.

- [x] **T1: The Next bar derivation.**
  - Add `src/shared/next-bar.ts`: the types, `NEXT_BAR_TEXTS`, `nextBarOf` and `parseApprovePlanRequest` (Design §2).
  - Add `tests/unit/next-bar.test.ts`.
  - (AC1)

  **Check:** `pnpm test -- next-bar` passes; `pnpm typecheck` passes.

- [x] **T2: Receipt lines.**
  - Add the `receipt` line, `ReceiptKey`, `RECEIPT_TEXTS` and `parseReceiptLine` to `src/shared/chat-sessions.ts`.
  - Add the store's `receipt` append, and the `historyFrom` mapping in `src/main/chat/runs.ts` (Design §3).
  - Add the unit tests.
  - (AC7)

  **Check:** `pnpm test -- chat-sessions session-store chat-runs` passes; `pnpm typecheck` passes.

- [x] **T3: Approve plan in main.**
  - Add `setPlanStatus` in `src/shared/spec-docs.ts`, `src/main/workflow/plan-approve.ts` and `ChatRuns.approvePlan`.
  - Wire the `harness:approve-plan` call in `bridge.ts`, `src/main/index.ts` and `preload/index.ts`.
  - Wrap the `approve-spec` registration to append the amber receipt (Design §1, §4, §5).
  - Add `tests/unit/plan-approve.test.ts` and the run and bridge tests.
  - (AC4, AC5, AC9)

  **Check:** `pnpm test -- plan-approve chat-runs bridge env-boundary` passes; `pnpm typecheck` passes.

- [x] **T4: The bar in the renderer.**
  - Add `NextBar.tsx` and `NextBar.css`, and place the bar in `WorkspaceScreen.tsx` (Design §6).
  - Move Stop out of `MessageBox.tsx`, and add the placeholder override and focus for Ask for changes.
  - Draw receipt lines in `ChatView.tsx`.
  - Add the amber focus rule and the alert line.
  - (AC2, AC3, AC5, AC6, AC8)

  **Check:** `pnpm typecheck` and `pnpm lint` pass; no hex in `NextBar.css`.

- [x] **T4b: The chat keeps room (added in revision 1, revised in revision 2).**
  - Add `docsBodyCap` and `CHAT_MIN_HEIGHT` to `src/shared/documents-pane.ts`, with unit tests: the automatic cap, the user's cap, and collapsed below the minimum.
  - In `DocumentsPane.tsx`, measure the regions. Apply the automatic cap on load and on window `resize` while the pane is not user-opened. Apply the user's cap after an explicit Expand or drag, including on the separator's `aria-valuemax`. Never change the saved height or the saved collapsed state through a cap (Design §6 "The chat keeps room").
  - Update the documents-pane e2e helper so it opens the pane by clicking Expand after the load.
  - (AC12)

  **Check:** `pnpm test -- documents-pane` passes; `pnpm typecheck` and `pnpm lint` pass.

- [x] **T5: e2e and the design comparison.** (revised in revision 1: adds scenario (h); revised in revision 2: (h) restated)
  - Add `tests/e2e/next-bar.spec.ts`, scenarios (a) to (h) (Design §7).
  - Fix the existing e2e tests that use the message box's Stop, without weakening them.
  - Compare the screenshot with Main and Flow1Start.
  - (AC2–AC8, AC12)

  **Check:** `pnpm e2e` passes; `test-results/next-bar/` holds the 1440 by 900 screenshot.

- [x] **T6: The docs.** (revised in revisions 1 and 2: the D57 amendment and the two caps in design-notes §6 and §11)
  - Write every item in Design §8: CHANGELOG, D58 and the D57 amendment, design-notes §6, §7 and §11, workflow-engine.md, CLAUDE.md, PRD F4, workflow.md and README.md where stale, and the progress file.
  - (AC11)

  **Check:** each named doc is in `git diff --name-only`; `pnpm format:check` passes.

- [x] **T7: The full check.**
  - Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e`.
  - (AC10)

  **Check:** all five pass.
