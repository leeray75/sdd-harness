# Plan: p5-chat-sessions

Ticket: none (vibe planning; Phase 5 row 2)
Status: approved
Date: 2026-12-02

## Objective

The Workspace has a sidebar and an empty Chat region (`p5-workspace-shell`, D50). This subtask makes the chat real:
- each project's features get chat sessions, kept by main in app data (D7) and restored when the app reopens;
- the Chat region shows user messages, assistant messages with Copy, a date separator and the message box;
- a session of a project whose environment is unreachable opens read-only, which finishes the F3 criterion carried from phase 4.

Nothing in this subtask produces assistant replies: running the planner is `p5-planner-chat`.

## Scope

- **In:**
  - **D51: the state model and the file format.**
    - Main owns every session. The renderer reads sessions over IPC and is told of changes by a push event, as D46 does for projects; nothing polls.
    - Each session is one append-only JSON-lines file in app data: `<userData>/sessions/<projectId>/<sessionId>.jsonl`.
      - **Line 1** is the header: `{"v":1,"kind":"session","id","project","feature","title","created"}`. `feature` is the feature slug, or null for a session not yet linked to a spec folder.
      - **Each later line** is one message: `{"kind":"message","id","role":"user"|"assistant","text","at"}`.
    - Session ids and message ids are lowercase UUIDs.
  - **The session store** (`src/main/sessions/store.ts`, main only, with injected paths, clock, id maker and logger, like the project store):
    - `create`, `append`, `listForProject`, `read`.
    - **Appends.** Each message is written as one line. A write never leaves a half line that blocks later reads: the store repairs a missing trailing newline before appending. Writes are serialized per session.
    - **Limits.** A message is 1 to 16,000 characters. A session holds at most 2,000 messages and 4 MB. A send past a limit is refused with a fixed reason.
    - **Format version.** A header with another `v` is skipped and reported.
    - **Bad lines.** A corrupt or truncated line is skipped and reported (logged with the file name, never the text), and the rest of the session loads.
    - **Workspace state.** The store module also keeps `<userData>/workspace.json` (`{"v":1,"project","selection"}`): the last selected project and feature (or session). It is written when the selection changes and read at start.
  - **Environment boundary.** `src/main/sessions/store.ts` joins the allowed set in `tests/unit/env-boundary.test.ts`, the app-data stores becoming three, and CLAUDE.md's rule text says so.
  - **IPC (`HarnessBridge.sessions`):**
    - `list(project)` returns the project's session summaries;
    - `read(session)` returns the header and messages, plus the count of skipped lines;
    - `send({ project, session | feature | new, text })`;
    - `getView()` and `setView(...)`;
    - a `sessionsChanged` event.
    - Every call checks the sender. Every request goes through a parser in `src/shared/chat-sessions.ts` (a plain object, exact keys, types, lengths, UUID shapes, the feature slug shape). A bad request is refused with a fixed reason that never echoes the input.
  - **Send.**
    - A send for a project that is unreachable, or that is not in the project store, is refused in main.
    - A send on the unsaved New feature item creates a session with `feature: null`, titled by its first message (trimmed, up to 60 characters).
    - A send on a spec feature with no session creates its session, with `feature` set to the slug and titled by the slug.
  - **Sidebar.** Sessions with `feature: null` list under In progress, newest first, titled by their title, with the word `start` (blue) and the next step "Planning not started". Selecting one opens it. Spec features keep their rows as today; a feature's session is found by its slug.
  - **The Chat region,** per design-notes §6 Chat blocks and the chat area of `Main.dc.html` and `Flow1Start.dc.html`, tokens only:
    - **Date separator:** "Today · 9:10 AM", "Yesterday · …" or "Mon, Nov 30 · …", shown before the first message of each local day.
    - **User bubble:** right-aligned, `accent/soft`, radius 12/12/4/12, with "You · time" above.
    - **Assistant card:** left-aligned, with a 30 px avatar tile and "Claude · time" above. The body is in a `bg/surface` card, radius 4/12/12/12, with a Copy button under it that puts the message text on the clipboard and confirms with "Copied".
    - **Message list:** `aria-live="polite"`. It scrolls to the latest message on open and after a send.
    - **Content** is capped at 800 px and centered.
    - **Empty session:** a muted line.
  - **The message box:**
    - the "+" button, disabled with the reason "Attachments come later";
    - a multi-line, auto-growing textarea with a label;
    - the send button, disabled when the text is empty.
    - Enter sends and Shift+Enter adds a line. A refusal shows in a `role="alert"` line, and the text stays in the box.
  - **Restore.** At start the Workspace reads `workspace.json` and reopens the last project and selection, if they still exist. This replaces D50's "nothing stored", and D51 records it. Every session is listed again from its files.
  - **Read-only.** For an unreachable project the session's history shows. The textarea and send are disabled, with the reason "Can't reach the folder. Read-only until it reconnects." given as the title and as an sr-only description. Main refuses a send too.
  - **No secrets.** The store writes only the fields above. No API key, token or password is accepted into a session file, and messages are never logged.
  - **Tests.**
    - Unit tests: the store (create, append, read, restore across a new store instance, a corrupt line, a truncated last line, the limits, the version, serialized appends, workspace.json); the parsers; the sidebar's session items; the date separator text.
    - An e2e test (`tests/e2e/chat-sessions.spec.ts`):
      - send a message on New feature, see the bubble, restart the app with the same `HARNESS_USER_DATA`, and find the session, the selection and the message restored;
      - an e2e-seeded session file with an assistant message renders the card, and Copy works;
      - the unreachable SSH project's session opens read-only.
  - **Docs.**
    - The CHANGELOG under `## [Unreleased]`, and D51 in `docs/decisions.md`.
    - CLAUDE.md (the boundary rule, and the read-first entry for D51), README.md, and PRD F4 "Built so far".
    - design-notes §7 (built part and kept differences), `docs/workflow-engine.md` (a "Chat sessions" section), and `docs/workflow.md` if stale.
    - The phase doc and the progress file's follow-ups.
- **Out:**
  - Running the planner, streaming replies, the "writing…" pill, cost and Stop (`p5-planner-chat`).
  - Receipts, event lines, progress steps, question cards and pickers (`p5-chat-blocks`).
  - The start screen and the ticket picker (`p5-new-feature-flow`, `p5-tracker-read`).
  - Linking a chat-only session to the spec folder the planner creates (`p5-planner-chat`).
  - Renaming or deleting sessions, attachments, chat search beyond the sidebar's name filter, and History items for chat-only sessions.
  - The documents pane, the Next bar and the stepper (phase 6).
  - Any change to the human-only channel or the project actions.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Base branch and slug | `main`; `p5-chat-sessions`, on `feature/p5-chat-sessions` | — (the phase plan's names) |
| Assistant messages in this subtask | Stored and rendered only; nothing in the product writes them yet, and tests seed one | A fixed placeholder reply from main after each send (it would leave junk in the saved sessions) |
| Where a session started from New feature appears | Under In progress, titled by its first message, with the word `start` | Keep it as the "New feature" item, restoring only one unsaved session per project |
| Where the last selection is remembered | Main, in `<userData>/workspace.json`, kept by the session store module | The renderer's localStorage (simpler, but outside main's control) |
| Chat state ownership (from the brief) | Main owns sessions and pushes `sessionsChanged`; the renderer reads (as D46) | The renderer holds sessions and saves them through IPC |
| Persistence format (from the brief) | One append-only JSONL file per session with a header line, `v: 1` | One JSON file per project rewritten whole; a SQLite database |
| Limits (default, not asked) | A message of 1 to 16,000 characters; a session of up to 2,000 messages and 4 MB; refused past that | Unlimited (unbounded files and reads) |
| Gesture check on send (default) | No gesture check, but the sender check and the parser apply; sending a message is not a human-only action (D3) | Gesture-checked like the project actions |

## Approach

1. **Shared contract,** in `src/shared/chat-sessions.ts`:
   - the types (`SessionSummary`, `SessionView`, `ChatMessage`, `SendRequest`, `WorkspaceView`);
   - the request parsers and the fixed reasons;
   - the limits;
   - the title rule;
   - the date-separator and time texts;
   - the chat-only sidebar item.

   No Node or DOM imports.
2. **The store,** `src/main/sessions/store.ts`. It uses `node:fs/promises` as the project and secret stores do.
   - **Append.** Append a line with an `fs.appendFile` / open-`a` handle. Before the first append to a file in this run, check its last byte and add a newline if one is missing. The header is created with the atomic write (`src/main/tools/atomic-write.ts` through the local files part, as the project store saves).
   - **Workspace state.** `workspace.json` is saved through the same atomic write.
3. **Main wiring,** in `src/main/index.ts`:
   - the store is created at `app.getPath('userData')` and loaded with the other stores;
   - the IPC handlers are added, each with `assertTrustedSender`;
   - send checks the project store and the overview's reachable state;
   - after a change, main sends `sessionsChanged` to the main window.
4. **Bridge and preload:** the `sessions` member, the channel names and the event.
5. **Renderer,** in `src/renderer/workspace/`:
   - `ChatView.tsx` (separator, bubble, card, Copy) and `MessageBox.tsx`, with token-only CSS;
   - `WorkspaceScreen` reads `getView` at start, applies it once the overview has loaded, merges chat-only sessions into In progress, and writes `setView` on each selection change.
6. **Tests:** the unit tests listed above, the boundary test's allowed set, and the e2e with a restart (`electron.launch` twice on one `HARNESS_USER_DATA`).
7. **Docs,** as listed in Scope.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The Chat region exists, empty, to be filled | `src/renderer/workspace/WorkspaceScreen.tsx`: `<section role="region" aria-label="Chat" className="workspace__chat" />` |
| The app-data stores may import `node:fs`, by an explicit allow list | `tests/unit/env-boundary.test.ts` `mayTouchSystem`: `src/main/projects/store.ts`, `src/main/secrets/store.ts` |
| The project store saves through the atomic write | `src/main/projects/store.ts` imports `writeFileAtomic` from `../tools/atomic-write` and `localEnvironment` |
| The IPC pattern: channel names in shared, invoke in preload, sender check in main | `src/shared/bridge.ts` `IPC_CHANNELS` / `EVENT_CHANNELS`; `src/preload/index.ts`; `src/main/index.ts:199` `assertTrustedSender` |
| The push pattern for a change event | `src/main/index.ts:460` sends `EVENT_CHANNELS.projectsChanged`; preload `projects.onChanged` gives no argument |
| The test data folder lets the e2e restart on the same app data | `CLAUDE.md` "Test data folder: HARNESS_USER_DATA"; `src/main/index.ts:50` `app.setPath('userData', value)` |
| A selection is a feature slug or the New item | `src/renderer/workspace/Sidebar.tsx:16` `Selection`; `src/shared/workspace-sidebar.ts:12` `SidebarItem` |
| Sessions belong in app data, never in the repo | `docs/decisions.md` D7 |
| The chat blocks' look | `docs/design-notes.md` §6 Chat blocks; `docs/design/screens/Main.dc.html`, `Flow1Start.dc.html` |
| The unreachable state is per project in the overview | `src/shared/project-overview.ts` `state: 'connected' \| 'unreachable'`, used in `WorkspaceScreen` |
| The next decision number is D51 | `docs/decisions.md` ends at D50 |

## Risks

- **Appends on Windows.** Antivirus or a second handle can make an append fail. A failed append is reported as a fixed refusal, and the message stays in the box. Unit tests cover a failed write through an injected writer.
- **Restart in e2e.** A second `electron.launch` on the same folder must wait for the first app to close. The e2e closes it with `app.close()` first, and CI on three OSes will show any problem with that.
- **Selection restore racing the overview.** The view must apply once, after both the overview and `getView` have arrived, the way the existing command pattern waits for the overview.
- **Chat-only sessions after the planner lands.** Linking them to a spec folder is `p5-planner-chat`'s job. The `feature` header field is the hook, and changing it needs an atomic rewrite of the header, which is left to that subtask.

## Open questions

None.
