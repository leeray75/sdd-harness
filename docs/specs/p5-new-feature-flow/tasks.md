# Tasks: p5-new-feature-flow

Work in order. After each task, run its check, then tick the box.

- [x] **T1: The shared contract.**
  - Add `src/shared/start-flow.ts`: the request and line types, the guards, `isSpecImportPath`, `START_REASONS`, `startPromptOf`, `startReceiptText`, `startTitleOf`, `ticketHasSpec`, `readinessOf` and the limits (Design §2).
  - Add `tests/unit/start-flow.test.ts`.
  - (AC3, AC5, AC6, AC8, AC9)

  **Check:** `pnpm test -- start-flow` passes; `pnpm typecheck` passes.

- [x] **T2: The session store and the start line.**
  - Add the `start` item to `ChatItem`.
  - Make the start line first-only, and skip and count a bad or misplaced one.
  - Add `createStartedSession`, with the paste bubble (Design §3).
  - Add the unit tests.
  - (AC5, AC6, AC9)

  **Check:** `pnpm test -- session` passes.

- [x] **T3: The start call and the history.**
  - Add `start()` in `src/main/chat/runs.ts`: the send checks, the file check through the environment, the run with the start prompt, and the log line.
  - In the history builder, turn the start line into the prompt, with no duplicate paste text (Design §4).
  - Add the unit tests.
  - (AC5, AC6, AC8, AC9)

  **Check:** `pnpm test -- chat-runs` passes.

- [x] **T4: The spec-file list and the tracker filter.**
  - Add `src/main/chat/spec-files.ts` (Design §5).
  - Add the specced-issue filter in `src/main/tracker/service.ts` (Design §6).
  - Add the unit tests with a fake env.
  - (AC4, AC6, AC11)

  **Check:** `pnpm test -- spec-files tracker env-boundary` passes.

- [x] **T5: IPC and main wiring.**
  - Add `harness:sessions-start` and `harness:spec-files` in the bridge, preload and `src/main/index.ts`, main window only (Design §7).
  - Update the bridge and smoke member lists.
  - (AC8, AC11)

  **Check:** `pnpm typecheck && pnpm lint && pnpm test` pass.

- [x] **T6: The renderer.**
  - Add `StartScreen.tsx` and `.css`: the cards, the chips, Or continue, the ticket view and the spec view.
  - Add the start receipt in `ChatView`.
  - In `WorkspaceScreen`, show the screen, focus the message box for the idea, and switch to the session on a start.
  - Reuse `TrackerDialog` (Design §8).
  - (AC2, AC3, AC4, AC7, AC10)

  **Check:** `pnpm build` passes, and a built-app screenshot at 1440×900 shows tokens only and the focus ring.

- [x] **T7: e2e.**
  - Add `tests/e2e/new-feature-flow.spec.ts` with scenarios 1–8 of Design §9, on the fake GitHub and SSE servers only.
  - Save the screenshots in `test-results/new-feature-flow/`.
  - (AC2–AC7, AC10, AC11)

  **Check:** `pnpm e2e` passes.

- [x] **T8: Docs.**
  - D55 and the notes under D51, D53 and D54.
  - `CHANGELOG.md`, `CLAUDE.md`, `README.md`, PRD F4, `docs/workflow-engine.md`, and design-notes §7 (built so far and the kept differences).
  - The phase doc if stale, and the progress file's D55 line and follow-ups (Design §10).
  - (AC1, AC10, AC12)

  **Check:** `pnpm format:check` passes, and `git diff --stat` lists each doc of Design §10.

- [x] **T9: Full check.**
  - Run `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm e2e`.
  - (AC13)

  **Check:** every command exits 0.
