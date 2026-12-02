# Tasks: p5-chat-sessions

Work in order. After each task, run its check, then tick the box.

- [x] **T1: Shared contract.**
  - Add `src/shared/chat-sessions.ts`: the types, limits, `CHAT_REASONS`, parsers, `titleOf`, `timeText`, `dayText`, `separatorText` and `sessionItem`, per Design §3.
  - Add the optional `session` field to `SidebarItem` (`src/shared/workspace-sidebar.ts`).
  - Add `tests/unit/chat-sessions.test.ts`.
  - (AC6, AC8)

  **Check:** `pnpm test -- chat-sessions` passes; `pnpm typecheck` passes.

- [x] **T2: Session store.**
  - Add `src/main/sessions/store.ts`, per Design §2 and §4: files, appends with the newline repair, the per-session queue, limits, skips and `workspace.json`.
  - Add `tests/unit/session-store.test.ts`.
  - Add the store to the allowed set in `tests/unit/env-boundary.test.ts`.
  - (AC2, AC3, AC4, AC6, AC7, AC8)

  **Check:** `pnpm test -- session-store env-boundary` passes.

- [x] **T3: IPC and bridge.**
  - The channels and event in `src/shared/bridge.ts`, and `HarnessBridge.sessions`.
  - The `sessions` member in `src/preload/index.ts`.
  - The handlers in `src/main/index.ts`: the sender check, the parsers, reachability from the registry, `sessionsChanged` after a write, and the store loaded at start.
  - (AC4, AC6)

  **Check:** `pnpm typecheck && pnpm lint` pass.

- [x] **T4: Chat view and message box.**
  - Add `ChatView.tsx` and `MessageBox.tsx` (with their CSS), per Design §6: separators, the bubble, the assistant card with Copy, the empty and skipped lines, scroll to the latest, the read-only state, the refusal line.
  - (AC2, AC4, AC5, AC7)

  **Check:** `pnpm dev`: compared with the chat area of `docs/design/screens/Main.dc.html` at 1440×900.

- [x] **T5: Workspace wiring and restore.**
  - In `WorkspaceScreen`: list and read the sessions, push refresh, chat-only items in In progress, the `session` selection, the New → session switch after the first send, `getView` applied once, and `setView` on change.
  - Update `Sidebar` for the session items.
  - (AC2, AC3)

  **Check:** `pnpm dev`: send on New feature, restart, and find the session restored and selected.

- [x] **T6: e2e.**
  - Add `tests/e2e/chat-sessions.spec.ts` (Design §7, scenarios 1–5).
  - Extend `design-tokens` for the chat colours.
  - (AC3, AC4, AC5, AC8)

  **Check:** `pnpm e2e` passes.

- [x] **T7: Docs.**
  - The CHANGELOG, D51, CLAUDE.md (read-first list, item 5 and the boundary rule), PRD F4, design-notes §7, and workflow-engine "Chat sessions".
  - README.md, `docs/workflow.md` and the phase doc where stale.
  - The progress file: D51 and follow-ups.
  - (AC1, AC9)

  **Check:** `pnpm format:check` passes; `git diff --stat` lists each doc of Design §8.

- [x] **T8: Full check.**
  - Run `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm e2e`.
  - (AC8)

  **Check:** every command exits 0.
