# Tasks: p6-next-feature-and-walk

Work in order. After each task, run its check, then tick the box.

- [x] **T1: The row 5 fixes.**
  - Save `build-finished` only for a build that did not fail (`build-calls.ts`).
  - Add `hasApprovalSinceBuild` (`chat-sessions.ts`) and use it in the `approve-result` wrapper (`src/main/index.ts`).
  - Catch a rejected clipboard write in `copyTicketNow` with `TEXTS.reasons.copyFailed`.
  - Add the unit tests.
  - (Design §5; AC6)

  **Check:** `pnpm test -- build-calls chat-sessions next-bar` passes; `pnpm typecheck` passes.

- [x] **T2: The carried summary.**
  - Add `src/shared/next-feature.ts` (`carrySummaryOf`, `MAX_CARRY_CHARS`, the refusal texts).
  - Add the `harness:carry-summary` call in main, reading SUMMARY.md and SPECS.md through the environment, and `carrySummary` in the bridge and the preload.
  - Add the unit tests.
  - (Design §2; AC1)

  **Check:** `pnpm test -- next-feature feature-docs bridge env-boundary` passes; `pnpm typecheck` passes.

- [x] **T3: The carry in a new session.**
  - Add the optional `carry` key to `StartRequest` and to `SendRequest` for target `new`.
  - Add the carry line and `parseCarryLine`, write it in `store.ts` after the header, and turn it into the planner's framed first turn in `runs.ts`.
  - Add the unit tests.
  - (Design §3; AC2)

  **Check:** `pnpm test -- start-flow chat-sessions sessions runs` passes; `pnpm typecheck` passes.

- [x] **T4: Open pull request (D61).**
  - Add the `harness:open-pull-request` call (sender, shape, reachability, ship state, repository, URL pattern, opener), and `openPullRequest` in the bridge and the preload.
  - Add the unit tests.
  - (Design §1; AC3)

  **Check:** `pnpm test -- tracker-calls ship bridge env-boundary` passes (or the new call's own test file); `pnpm typecheck` passes.

- [x] **T5: The bar and the renderer.**
  - Update the closed row in `src/shared/next-bar.ts` (texts, the three buttons, the disabled reasons, the `pushed` and `hasRepo` inputs).
  - Update `ShippedCard`: the pull request line, the carry sentence and the three buttons.
  - Add the carried card on the start screen, with Remove, and in the session.
  - Wire Start next feature and Open pull request in `NextBar.tsx`, `WorkspaceScreen.tsx`, `StartScreen.tsx` and `ChatView.tsx`. Use tokens only.
  - Add the next-bar unit tests.
  - (Design §4; AC4, AC5)

  **Check:** `pnpm test -- next-bar` passes; `pnpm typecheck` and `pnpm lint` pass; `grep -nE '#[0-9a-fA-F]{3,8}\b'` on the changed CSS files finds nothing.

- [x] **T6: The walk and review-ship.**
  - Add `tests/e2e/full-walk.spec.ts` and its `tests/fixtures/chat/walk-*.sse` fixtures, with the stubbed `shell.openExternal`, the single-typed-input assertion and the five captures.
  - Update `review-ship.spec.ts` for the closed bar, the copy failure and the single receipt.
  - (Design §6; AC7, AC8)

  **Check:** `pnpm e2e -- full-walk review-ship build-start next-bar` passes.

- [x] **T7: The design check.**
  - Compare the five captures with Main and Flow3–Flow6.
  - Fix the token, spacing and copy gaps.
  - Write the structural gaps in design-notes §7, and note each capture's outcome for the SUMMARY.
  - (Design §7; AC9)

  **Check:** `pnpm e2e -- full-walk` passes after the fixes; design-notes §7 has the new "Kept differences from the full flow" heading.

- [x] **T8: The docs and the checklist.**
  - Write every item of Design §9.
  - Write `docs/phases/phase-06-checks.md` with the twelve checks of §8.
  - (AC11)

  **Check:** `grep -n "D61" docs/decisions.md CLAUDE.md docs/workflow-engine.md CHANGELOG.md` finds each file; `docs/phases/phase-06-checks.md` exists with 12 sections; `pnpm format:check` passes.

- [x] **T9: The full check.**
  - Run the whole suite.
  - (AC10)

  **Check:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
