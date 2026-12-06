# Tasks: p6-build-start

Work in order. After each task, run its check, then tick the box.

- [x] **T1: Engine and ledger.**
  - Add `PAUSE` to `src/shared/workflow.ts`.
  - Add `pausedBy` and the `paused by:` line to `BuildState` and `renderLedger` in `src/shared/build-docs.ts`.
  - Extend `parseLedger` in `src/shared/spec-docs.ts` (limit, rounds, `pausedBy`, outcome), and pass `pausedBy` through `src/shared/spec-detect.ts` (Design §2).
  - Add the unit tests.
  - (AC1)

  **Check:** `pnpm test -- workflow build-docs spec-docs spec-detect` passes; `pnpm typecheck` passes.

- [x] **T2: The controller.**
  - Add `onChange`, `pause()`, `pausedBy()`, `awaitingRevision()`, `revisionsLeft()` and `isLive()` to `src/main/workflow/build-loop.ts`.
  - Add the user-pause continue and stop, the revise cap, and the `requestEdit` change (Design §3).
  - Add the unit tests.
  - (AC2)

  **Check:** `pnpm test -- build-loop` passes; `pnpm typecheck` passes.

- [x] **T3: Session lines and the Next bar.**
  - Add the `started-build` receipt, the `build-interrupted` and `build-failed` events, and `specRevisePrompt` to `src/shared/chat-sessions.ts`.
  - Add `src/shared/build-run.ts` (the request parsers and `BUILD_REASONS`).
  - Add the new actions, input and rows to `src/shared/next-bar.ts` (Design §5, §6).
  - Add the unit tests.
  - (AC4, AC6, AC7, AC8, AC9 derivation)

  **Check:** `pnpm test -- chat-sessions build-run next-bar` passes; `pnpm typecheck` passes.

- [x] **T4: Main.**
  - Add `src/main/workflow/build-calls.ts`.
  - Wire the four calls, the controllers, the runner, `onChange` (overview and `buildChanged`), the `approve-spec` and `edit-approved-spec` wrappers and `ChatRuns.revise` in `src/main/index.ts` and `src/main/chat/runs.ts`.
  - Add the documents read's `build` field (`feature-docs.ts`, `feature-docs-calls.ts`), the model name in the model state, `bridge.ts` and the preload (Design §4, §5).
  - Add the unit tests.
  - (AC3, AC7, AC8)

  **Check:** `pnpm test -- build-calls feature-docs chat-runs bridge env-boundary` passes; `pnpm typecheck` passes.

- [x] **T5: The renderer.**
  - Add `WhoDoesWhatCard.tsx`, `BuildCard.tsx` and `BuildChoiceCards.tsx` with their CSS (tokens only).
  - Wire the new bar actions, See every step's reader, and the build state reads in `NextBar.tsx`, `WorkspaceScreen.tsx` and `ChatView.tsx` (Design §7).
  - (AC4, AC5, AC6, AC7, AC9, AC10)

  **Check:** `pnpm typecheck` and `pnpm lint` pass; `grep -nE '#[0-9a-fA-F]{3,8}\b' src/renderer/workspace/WhoDoesWhatCard.css src/renderer/workspace/BuildCard.css src/renderer/workspace/BuildChoiceCards.css` finds nothing.

- [x] **T6: e2e and the design comparison.** (Confirmed on CI run 47653960114, green on all four jobs; the clipboard read-back tests cannot pass on the local machine.)
  - Add `tests/e2e/build-start.spec.ts`, scenarios (a) to (h), with the fake model server scripted for the writer and the reviewer (Design §8).
  - Save the captures and compare them with Flow3Approved and Flow4Building.
  - (AC4–AC10)

  **Check:** `pnpm e2e -- build-start next-bar documents-pane planner-chat` passes.

- [x] **T7: The docs.**
  - Write every item of Design §9: the CHANGELOG, D59, CLAUDE.md, workflow-engine.md, workflow.md, design-notes §6 and §7 with the kept differences, PRD F4 and README where stale, and the progress file's follow-ups.
  - (AC12)

  **Check:** `grep -n "D59" docs/decisions.md CLAUDE.md docs/workflow-engine.md docs/phases/phase-06-progress.md` finds each file; `pnpm format:check` passes.

- [x] **T8: The full check.** (Confirmed on CI run 47653960114: check, and unit, e2e and package on Windows, macOS and Linux.)
  - Run the whole suite.
  - (AC11)

  **Check:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
