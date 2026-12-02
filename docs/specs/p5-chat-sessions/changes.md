# Changes: p5-chat-sessions

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/chat-sessions.ts | created | The chat sessions' shared contract: types, limits, CHAT_REASONS, the request and line parsers, titleOf, the date texts and sessionItem (D51, Design §3). | T1 |
| src/shared/workspace-sidebar.ts | edited | Added the optional `session` field to SidebarItem, for a chat-only session's item. | T1 |
| tests/unit/chat-sessions.test.ts | created | Unit tests of the parsers, titleOf, the date texts and sessionItem. | T1 |
| docs/specs/p5-chat-sessions/tasks.md | edited | Ticked T1 after its check passed. | T1 |
| src/main/sessions/store.ts | created | The chat session store: JSONL session files with the header and message lines, appends with the newline repair and the queues, limits, skips and logs by file name, workspace.json (D51, Design §2 and §4). | T2 |
| tests/unit/session-store.test.ts | created | Store tests in a temp folder: create, append, restore, damaged and truncated lines, version 2 headers, limits, unreachable refusal, concurrent writes, a failed append, invalid view and the keys of a written line. | T2 |
| tests/unit/env-boundary.test.ts | edited | Added src/main/sessions/store.ts to the allowed set and its "still holds" check, and the describe text now says three app-data stores (D51, AC8). | T2 |
| docs/specs/p5-chat-sessions/tasks.md | edited | Ticked T2 after its check passed. | T2 |
| src/shared/bridge.ts | edited | Five chat channels, the sessionsChanged event and the HarnessBridge.sessions member (D51, Design §5). | T3 |
| src/preload/index.ts | edited | The sessions member: each call passes its own fields, and onChanged removes its listener (D51). | T3 |
| src/main/index.ts | edited | The chat calls (store created and loaded before the window opens, reachability from the registry, unknown project refused), the five handlers with the sender check and parsers, and sessionsChanged after a successful write. | T3 |
| tests/unit/bridge.test.ts | edited | The exposed-member list gains `sessions`, the new bridge member (D51). | T3 |
| docs/specs/p5-chat-sessions/tasks.md | edited | Ticked T3 after its check passed. | T3 |
| src/renderer/workspace/ChatView.tsx | created | The chat list: date separators, user bubbles, assistant cards with Copy, the empty and skipped lines, scroll to the latest that stays at the bottom when the box resizes (Design §6). | T4 |
| src/renderer/workspace/MessageBox.tsx | created | The message box: the disabled "+", the Message textarea, Send, Enter and Shift+Enter with IME handling, the refusal line, and the unreachable state with READ_ONLY_TEXT (Design §6). | T4 |
| src/renderer/workspace/Chat.css | created | The chat styles, tokens only: bubble, card, labels, avatar, separator, the 800 px column and the message box. | T4 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Restores the saved view once, lists and reads the selected project's sessions, re-reads on sessionsChanged, shows the session selection, switches New feature to its session after the first send, persists the view on each change, and renders the chat (D51, Design §6). | T5 |
| src/renderer/workspace/Sidebar.tsx | edited | The session selection kind, and chat-only items select their session and show active (Design §6). | T5 |
| src/renderer/workspace/Workspace.css | edited | The chat region is a flex column, so the list and the message box fill it. | T5 |
| tests/e2e/chat-sessions.spec.ts | created | Scenarios 1 to 5 of Design §7: New feature and restart with the scroll, the assistant card with Copy and the clipboard, the damaged chat, and the unreachable project's history and disabled box. | T6 |
| tests/e2e/design-tokens.spec.ts | edited | A chat test for the bubble, card, labels, avatar, separator, message box and the 800 px column colours and sizes (AC5); launch takes an optional app-data folder. | T6 |
| docs/specs/p5-chat-sessions/tasks.md | edited | Ticked T4, T5 and T6 after their checks passed (T4 and T5 checked on a built app, see the report). | T4, T5, T6 |
| tests/e2e/smoke.spec.ts | edited | The exposed-member list of window.harness gains `sessions` (the new bridge member, D51). | T8 |
| tests/unit/session-store.test.ts | edited | The 4 MB limit test seeds a file just under the limit instead of sending about 260 messages, so it does not time out under the full run. | T8 |
| CHANGELOG.md | edited | The chat sessions entry under Unreleased, Added (AC9). | T7 |
| CLAUDE.md | edited | The read-first list names D1–D51; item 5 names the chat sessions with their files; the boundary rule says three app-data stores (AC9). | T7 |
| docs/decisions.md | edited | D51, with the files, limits, view, state model, calls, and the alternatives not taken (AC1). | T7 |
| docs/PRD.md | edited | F4's "Built so far" adds the chat sessions and what is still to come (AC9). | T7 |
| README.md | edited | The status line names phase 5's two built subtasks, and the decisions range is D1–D51 (AC9). | T7 |
| docs/design-notes.md | edited | §7: the built part of the chat, the kept differences from Main.dc.html, and the stale D50 line about the empty chat region (AC9). | T7 |
| docs/workflow-engine.md | edited | A "Chat sessions" section: the files, the format, the limits, reading and writing, the calls and the push, and the Workspace (AC9). | T7 |
| docs/phases/phase-05-progress.md | edited | D51 under Decisions added, and the row 2 follow-ups; row 2's status is left for the close (AC9). | T7 |
| docs/phases/phase-05-workspace-shell-chat.md | edited | Row 2 named `p5-chat-core` in the phase plan; it is `p5-chat-sessions`, and streaming is named as the planner's (AC9). | T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | sendMessage adds the new session to the listed sessions in the same batch as the switch from New feature to that session, so the selection no longer resolves to nothing for one render and the saved view is never written as no selection in that gap (verified by reading the derived selection). | R1-1, round 1 |
| tests/e2e/design-tokens.spec.ts | edited | After the close, CI fix: the chat token test sets the window to 1440×900 (AC5's size) before measuring. On a CI runner the default window was narrower, so the 800 px column measured 652 px. | CI fix, after close |
