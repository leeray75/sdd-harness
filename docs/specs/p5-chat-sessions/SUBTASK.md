# Chat sessions: saved per feature in app data, restored on reopen, read-only when unreachable

**Parent:** none: no parent chosen (Phase 5 row 2)
**Spec:** docs/specs/p5-chat-sessions/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main, feature branch feature/p5-chat-sessions

## Context

The Workspace's Chat region is empty, so the app can neither hold, keep nor restore a conversation about a feature. PRD F4's "Reopening the app restores every session" has nothing behind it. The F3 criterion carried from phase 4, that a session of an unreachable project opens read-only, is only half done.

This work makes main own chat sessions (D51). Each session is kept as one append-only JSON-lines file in app data, with a format version and limits, and reached over checked IPC with a push event. The Chat region shows date separators, user bubbles, assistant cards with Copy, and the message box. Reopening the app restores every session and the last selection, and an unreachable project's session is read-only.

## Required work

- T1: Shared contract.
- T2: Session store.
- T3: IPC and bridge.
- T4: Chat view and message box.
- T5: Workspace wiring and restore.
- T6: e2e.
- T7: Docs.
- T8: Full check.

## Acceptance criteria

- **AC1:** D51 in `docs/decisions.md` records:
  - main owning sessions, with the `sessionsChanged` push;
  - the session file path, `v: 1`, the header and message line shapes, and the limits;
  - `workspace.json`, which replaces D50's "nothing stored";
  - the alternatives not taken: the renderer owning sessions, one JSON file per project rewritten whole, SQLite, renderer localStorage for the view, and a placeholder assistant reply.
- **AC2:** Sending from the message box (Enter or the send button) appends a message line to the session's file in app data, and the message appears as a right-aligned user bubble with `You · <time>`.
  - On the New feature item, the first send creates a session with `feature: null`, titled by `titleOf`. It then lists under In progress with `start`, and is selected.
  - On a spec feature with no session, the first send creates that feature's session.
- **AC3:** After the app is closed and launched again on the same app data:
  - every session is listed again;
  - the last selected project and selection are restored;
  - the chat is scrolled to its latest message ("Reopening the app restores every session", PRD F4).
- **AC4:** When the selected project is unreachable:
  - its session shows its full history;
  - the textarea, "+" and send are disabled, with `READ_ONLY_TEXT` as the title and the sr-only description;
  - main refuses a send for that project with `CHAT_REASONS.unreachable`, and nothing is written.
- **AC5:** At 1440×900 the chat matches the chat area of `Main.dc.html`, with tokens only (checked by `design-tokens`):
  - the user bubble and the assistant card: shapes and colours;
  - the `You ·` and `Claude ·` labels;
  - the avatar tile;
  - the date separator;
  - the message box;
  - the 800 px centered column.

  Copy puts the message text on the clipboard and shows `Copied`.
- **AC6:** Input and file errors are handled with fixed reasons.
  - Every new IPC handler checks the sender, and parses its request with exact keys and types.
  - Each of these is refused with its fixed `CHAT_REASONS` text, which never echoes the input: a malformed request, an empty message, a message over 16,000 characters, a full session, an unknown project or an unknown session.
  - A corrupt or truncated line, or a bad header, is skipped, counted and logged without the message text. It is never fatal, and the next append starts on a new line.
- **AC7:** Safety and accessibility.
  - A session file holds only the keys of Design §2. No secret, token or environment variable is written to it, and message text is never logged.
  - No step needs a typed command (D11).
  - The message list has `aria-live="polite"`.
  - Every control is a real `button`, `textarea` or `label`, with the 2 px accent focus ring.
  - The tab order is the list's Copy buttons, then "+", the textarea and Send.
  - The text pairs meet WCAG 2.2 AA.
- **AC8:** Tests and checks.
  - The unit tests of Design §7 and `tests/e2e/chat-sessions.spec.ts` pass in `pnpm test` and `pnpm e2e`, and the existing e2e suite still passes.
  - `pnpm typecheck`, `pnpm lint` and `pnpm format:check` pass.
  - `tests/unit/env-boundary.test.ts` allows `src/main/sessions/store.ts`, and nothing else new.
- **AC9:** The docs of Design §8 are done on the feature branch:
  - the CHANGELOG entry under `## [Unreleased]`;
  - D51;
  - CLAUDE.md, with the boundary rule and the read-first list;
  - PRD F4 "Built so far";
  - design-notes §7, with the kept differences;
  - `docs/workflow-engine.md`'s "Chat sessions";
  - README.md, `docs/workflow.md` and the phase doc, where stale;
  - the progress file's follow-ups.

## Out of scope

- Running the planner, streaming replies, the "writing…" pill, cost and Stop (`p5-planner-chat`). Nothing in this subtask writes assistant messages.
- Receipts, event lines, progress steps, question cards and pickers (`p5-chat-blocks`).
- The start screen and the ticket picker (`p5-new-feature-flow`, `p5-tracker-read`).
- Linking a chat-only session to the spec folder the planner creates later (`p5-planner-chat`).
- Renaming or deleting sessions, attachments, chat search beyond the sidebar's name filter, and History items for chat-only sessions.
- The documents pane, the Next bar, the stage stepper and the header chips (phase 6).
- Any change to the human-only channel or the project actions.
- New design tokens.

## Links

- Plan: docs/specs/p5-chat-sessions/PLAN.md
- Spec and tasks: docs/specs/p5-chat-sessions/SPECS.md, docs/specs/p5-chat-sessions/tasks.md
