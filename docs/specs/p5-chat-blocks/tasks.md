# Tasks: p5-chat-blocks

Work in order. After each task, run its check, then tick the box.

- [x] **T1: Shared contract.**
  - Add `ask_user` and `checkAskUserArgs` to `src/shared/tools.ts`, and the integer schema property.
  - Add it to `BASE_TOOLS.planner` in `src/shared/jobs.ts`.
  - In `src/shared/chat-sessions.ts`: the `steps`, `ask`, `answer` and `event` parsers, `openCardOf`, the history and answer-prompt texts, and `parseAnswerRequest`.
  - In `src/shared/chat-run.ts`: the step texts and event, the answer refusals and the event texts.
  - Add or extend the unit tests (Design §2, §3).
  - (AC2, AC9, AC11)

  **Check:** `pnpm test -- tools chat-sessions chat-run` passes; `pnpm typecheck` passes.

- [x] **T2: Loop, gate and job runner.**
  - The `asked` stop and the one-question rule in `src/agent/loop.ts`.
  - The `ask_user` runner in `makeToolRunner`, the policy table (planner only) and the rule-event target (the default `-`; revised in revision 1, and already built that way, so the task stays ticked).
  - `onToolCall` and the `asked` result in `src/main/workflow/job-runner.ts`.
  - The planner's ground rule in `src/agent/jobs/planner.ts` (Design §4).
  - (AC2)

  **Check:** `pnpm test -- loop job-runner gate host build-loop` passes.

- [x] **T3: Store.**
  - In `src/main/sessions/store.ts`: `appendAssistant` with `steps` and `ask`; the `answer` and `event` appends; `send` with `answersCard`; loading; the view's `openCard` (Design §6).
  - Extend `session-store.test.ts`.
  - (AC4, AC5, AC9)

  **Check:** `pnpm test -- session-store` passes.

- [x] **T4: Runs.**
  - In `src/main/chat/runs.ts`: the steps (live, state, saved, capped), the `asked` end, `answer`, the typed-answer prompt, and feature-started on claim (Design §5).
  - Extend `chat-runs.test.ts`.
  - (AC4, AC5, AC7, AC8, AC11)

  **Check:** `pnpm test -- chat-runs env-boundary` passes.

- [x] **T5: Main wiring and the spec-locked event.**
  - The `sessions.answer` channel in the bridge and preload, the `step` event and the view types.
  - In `src/main/index.ts`: the handler (main window only), `send` with the open card, and `sessionsChanged`.
  - The watcher's spec-locked append, once per approval (Design §6, §7). Unit-test the trigger.
  - (AC4, AC8)

  **Check:** `pnpm typecheck && pnpm lint && pnpm test` pass.

- [x] **T6: Renderer.**
  - `Receipt`, `EventLine`, `ProgressSteps`, `QuestionCard` and `Picker` in `src/renderer/workspace/`, wired into `ChatView` and `WorkspaceScreen`.
  - The live steps, the open, answered, "Not answered" and read-only states, the message box placeholder, plain text only, and tokens only (Design §8).
  - (AC3, AC5, AC6, AC7, AC10, AC11, AC12)

  **Check:** `pnpm build` passes, and a built-app screenshot at 1440×900 with the fake server shows the steps, a card, a receipt and an event line, compared with the chat area of `Main.dc.html` and `Flow1Start.dc.html`.

- [x] **T7: e2e.**
  - Add the fixtures under `tests/fixtures/chat/`.
  - Add `tests/e2e/chat-blocks.spec.ts`, with scenarios 1–6 of Design §9, on the fake SSE server only.
  - (AC3–AC10, AC13)

  **Check:** `pnpm e2e` passes.

- [x] **T8: Docs.**
  - `CHANGELOG.md`, D53, `CLAUDE.md`, `README.md`, PRD F4, `docs/workflow-engine.md`, and design-notes §6 and §7 with the kept differences.
  - Any tool list that names the seven tools, and `docs/workflow.md` and the phase doc if stale.
  - The progress file's D53 line and follow-ups (Design §10).
  - (AC1, AC12, AC14)

  **Check:** `pnpm format:check` passes, and `git diff --stat` lists each doc of Design §10.

- [x] **T9: Full check.**
  - Run `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm e2e`.
  - (AC13)

  **Check:** every command exits 0.
