# Tasks: p5-planner-chat

Work in order. After each task, run its check, then tick the box.

- [x] **T1: Shared contract.**
  - Add `src/shared/chat-run.ts`, per Design §3: the reasons, texts, types, parsers, `tokensText` and `errorTextOf`.
  - Extend `src/shared/chat-sessions.ts` for the `tokens` and `status` keys and the link line (Design §2).
  - Add `tests/unit/chat-run.test.ts`, and extend `chat-sessions.test.ts`.
  - (AC6, AC7, AC8)

  **Check:** `pnpm test -- chat-run chat-sessions` passes; `pnpm typecheck` passes.

- [x] **T2: Loop and job runner.**
  - Add `signal` and `streamed` to `src/agent/loop.ts`.
  - Extend `src/main/workflow/job-runner.ts` and `app-runner.ts` with the planner job, `onText`, `signal`, the new result shape and `beforeGate`.
  - Add `TURN_CAPS.planner`.
  - Add the planner line to `planner.ts`.
  - Extend `tests/support/scripted-provider.ts`.
  - Extend `loop.test.ts` and `job-runner.test.ts` (Design §4).
  - (AC2, AC3, AC4)

  **Check:** `pnpm test -- loop job-runner build-loop headless` passes.

- [x] **T3: Store.**
  - Add `appendAssistant` and `link`, and load the new lines, in `src/main/sessions/store.ts` (Design §6).
  - Extend `session-store.test.ts`.
  - (AC2, AC6, AC7)

  **Check:** `pnpm test -- session-store` passes.

- [x] **T4: Chat model and runs.**
  - Add `src/main/chat/model.ts` and `src/main/chat/runs.ts`, with the run, Stop, state, the claim hook and `abortProject` (Design §1, §5).
  - Add `chat-model.test.ts` and `chat-runs.test.ts`.
  - Confirm `env-boundary` holds.
  - (AC1 behaviour, AC3, AC4, AC5, AC7, AC8)

  **Check:** `pnpm test -- chat-model chat-runs env-boundary` passes.

- [x] **T5: Main wiring and IPC.**
  - Add the bridge channels and the event to `src/shared/bridge.ts`.
  - Add the preload members.
  - In `src/main/index.ts`: the handlers, send refusing with no model or while running and starting the run after a save, `sessionsChanged` after `appendAssistant` and `link`, and `abortProject` on unreachable (Design §7).
  - (AC2, AC4, AC5)

  **Check:** `pnpm typecheck && pnpm lint && pnpm test -- bridge` pass.

- [ ] **T6: Renderer.**
  - Add the banner in the app shell.
  - In `ChatView`: the live card with the pill, the token line, and the stopped and error styles.
  - In `MessageBox`: Send becomes Stop, and the no-model state.
  - Subscribe and read the run state in `WorkspaceScreen` (Design §8). Tokens only.
  - (AC2, AC4, AC5, AC6)

  **Check:** `pnpm build` passes, and a built-app run with the fake server shows the pill, the streamed text, the token line and Stop, compared with the chat area of `Main.dc.html` at 1440×900.

- [ ] **T7: e2e.**
  - Add `tests/support/fake-sse-server.ts` and the fixtures under `tests/fixtures/chat/`.
  - Add `tests/e2e/planner-chat.spec.ts` with scenarios 1–5 of Design §9.
  - (AC2, AC4, AC5, AC7, AC8, AC9)

  **Check:** `pnpm e2e` passes.

- [x] **T8: Docs.**
  - `CHANGELOG.md`, D52, `CLAUDE.md` (read-first, item 5, "Run the spike"), `README.md`, PRD F4, `docs/workflow-engine.md`, and design-notes §7 and §9.
  - `docs/workflow.md` if stale.
  - The phase doc and the progress file's follow-ups and D52 (Design §10).
  - (AC1, AC10)

  **Check:** `pnpm format:check` passes, and `git diff --stat` lists each doc of Design §10.

- [ ] **T9: Full check.**
  - Run `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm e2e`.
  - (AC9)

  **Check:** every command exits 0.
