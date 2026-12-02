---
status: approved
ticket:
---

# p5-chat-sessions

## Problem

The Workspace has a sidebar and a main column, but its Chat region is empty (`p5-workspace-shell`, D50). The app cannot:
- hold a conversation about a feature;
- keep one;
- restore one when it reopens.

The PRD's F4 criterion "Reopening the app restores every session" has nothing behind it. Phase 4 also carried an F3 criterion here, "A session of a project whose environment is unreachable opens read-only", and only its banner part exists.

## Goals

- **G1:** Main owns chat sessions, kept in app data as one append-only JSON-lines file per session, with a format version and limits. D51 records this.
- **G2:** The renderer reaches sessions over checked IPC, and main tells it of changes by a push event. Nothing polls.
- **G3:** The Chat region shows the selected feature's session: date separators, user bubbles, assistant cards with Copy, and the message box. Sending a user message saves it.
- **G4:** Reopening the app restores every session and the last selected project and feature.
- **G5:** A session of an unreachable project opens read-only. The history shows, the message box is disabled with its reason, and main refuses a send.

## Non-goals

- Running the planner, streaming replies, the "writing…" pill, cost and Stop (`p5-planner-chat`). Nothing in this subtask writes assistant messages.
- Receipts, event lines, progress steps, question cards and pickers (`p5-chat-blocks`).
- The start screen and the ticket picker (`p5-new-feature-flow`, `p5-tracker-read`).
- Linking a chat-only session to the spec folder the planner creates later (`p5-planner-chat`).
- Renaming or deleting sessions, attachments, chat search beyond the sidebar's name filter, and History items for chat-only sessions.
- The documents pane, the Next bar, the stage stepper and the header chips (phase 6).
- Any change to the human-only channel or the project actions.
- New design tokens.

## Design

### 1. The state model (D51)

- **Main owns sessions.** The renderer holds a copy of what it read, and nothing else.
  - After any write, main sends `sessionsChanged` (no payload) to the main window.
  - The renderer then reads again, through the same latest-request gate the overview uses (`createLatestGate`).
- **The selection state is owned by main too.** It is the last selected project and feature, or session, kept in `workspace.json`. The renderer reads it once at start, and writes it on every selection change.
- **This replaces D50's "nothing stored".** D50's rules for picking a default project still apply when the stored project is gone.

### 2. The files

All files live under the app-data folder (`app.getPath('userData')`, which `HARNESS_USER_DATA` sets in unpackaged runs).

- **A session file:** `sessions/<projectId>/<sessionId>.jsonl`.
  - `<projectId>` is a value `isProjectId` accepts (`src/shared/human-actions.ts`): a lowercase UUID, or `dev`.
  - `<sessionId>` is a lowercase UUID.
  - Each line is one JSON object followed by `\n`, in UTF-8.
  - **Line 1, the header:**

    ```json
    {"v":1,"kind":"session","id":"<sessionId>","project":"<projectId>","feature":"<slug>|null","title":"<text>","created":<ms>}
    ```

  - **Each later line is one message:**

    ```json
    {"kind":"message","id":"<uuid>","role":"user"|"assistant","text":"<text>","at":<ms>}
    ```

  - No other keys are written. No line ever holds a secret, a token or an environment variable.
- **The workspace file:** `workspace.json`, written whole through the atomic write.

  ```json
  {"v":1,"project":"<projectId>|null","selection":{"kind":"feature","feature":"<slug>"}|{"kind":"session","session":"<uuid>"}|{"kind":"new"}|null}
  ```

- **Limits,** in `src/shared/chat-sessions.ts`:
  - `MAX_MESSAGE_CHARS = 16000`. A message's trimmed text is 1 to 16,000 characters.
  - `MAX_SESSION_MESSAGES = 2000`.
  - `MAX_SESSION_BYTES = 4 * 1024 * 1024`.
  - `MAX_TITLE_CHARS = 60`.
- **Reading a file:**
  - Lines are read in order.
  - A blank line is ignored.
  - A line that is not valid JSON, or fails its shape check, is skipped and counted. This includes a truncated last line.
  - A file whose header is missing, malformed or has `v` other than 1 is skipped whole.
  - Every skip is logged as `<file name>: skipped n line(s)` or `<file name>: skipped (header)`. A log line never includes the message text.
  - Reading stops at `MAX_SESSION_BYTES`. A larger file is read up to that point, and the rest is counted as skipped.
- **Appending:**
  - Appends to one session run one at a time, through a per-session queue.
  - Before the first append to a file in this process, the store reads the file's last byte and writes a `\n` first if it is missing, so a line cut off by a crash never merges with the next one.
  - An append writes one whole line with `fs.appendFile`.
  - A failed append leaves the in-memory session unchanged and returns the fixed reason `the message could not be saved`.
- **Creating:** a new session file is created with its header through `writeFileAtomic` on the local files part, as the project store saves. A failed create returns the fixed reason `the session could not be saved`.

### 3. Shared contract: `src/shared/chat-sessions.ts`

It imports only from `src/shared/`, with no Node or DOM APIs.

- **Types:**
  - `ChatRole = 'user' | 'assistant'`.
  - `ChatMessage { id; role; text; at }`.
  - `SessionSummary { id; project; feature: string | null; title; created; updated; count }`. `updated` is the newest message's `at`, else `created`.
  - `SessionView { summary: SessionSummary; messages: ChatMessage[]; skipped: number }`.
  - `WorkspaceSelection = { kind: 'feature'; feature } | { kind: 'session'; session } | { kind: 'new' } | null`.
  - `WorkspaceView { project: string | null; selection: WorkspaceSelection }`.
  - `SendTarget = { kind: 'session'; session } | { kind: 'feature'; feature } | { kind: 'new' }`.
  - `SendRequest { project; target: SendTarget; text }`.
  - `SendResult = { ok: true; session: SessionSummary; message: ChatMessage } | { ok: false; reason }`.
- **Parsers.** Each takes `unknown` and returns `{ ok: true, value } | { ok: false, reason }`. Each accepts only a plain object with exactly its keys; an extra key, a missing key or a wrong type is refused.
  - `parseListRequest`, `{ project }`.
  - `parseReadRequest`, `{ project, session }`.
  - `parseSendRequest`. The text is trimmed: it must be non-empty and within `MAX_MESSAGE_CHARS`. A feature target must pass `isFeatureSlug`.
  - `parseWorkspaceView`. It is used both for `setView` and for reading `workspace.json`.
  - The line parsers: `parseHeaderLine` and `parseMessageLine`.
- **Fixed reasons,** `CHAT_REASONS`. None echoes the input.
  - `request`: `the request is not valid`.
  - `empty`: `the message is empty`.
  - `tooLong`: `the message is longer than 16,000 characters`.
  - `full`: `this chat is full; start a new feature to continue`.
  - `noProject`: `no project with this id`.
  - `noSession`: `no chat with this id`.
  - `unreachable`: `Can't reach the folder. Read-only until it reconnects.`. This is the same text as `READ_ONLY_TEXT`.
  - `save`: `the message could not be saved`.
  - `create`: `the session could not be saved`.
- **`titleOf(text)`:** the first line of the trimmed text, with whitespace collapsed. If it runs past `MAX_TITLE_CHARS`, it is cut to 59 characters and `…` is added.
- **`timeText(at)`:** for example `9:10 AM`, in the local time zone, with `en-US` hour and minute.
- **`dayText(at, now)`:** `Today`, `Yesterday` or `Mon, Nov 30`, by the local calendar date.
- **`separatorText(at, now)`:** `<dayText> · <timeText>`.
- **`sessionItem(summary)`:** the sidebar item of a chat-only session, `{ feature: title, word: 'start', tone: 'blue', nextStep: 'Planning not started', isNew: false }`, plus the session id. It extends `SidebarItem` with an optional `session` field in `src/shared/workspace-sidebar.ts`.

### 4. The store: `src/main/sessions/store.ts`

Main only, with no Electron import. Its options are:
- `rootDir`, the app-data folder;
- `newId`;
- `now`;
- `logger`;
- an optional `appendFile` and file-reading seam for tests.

| Method | Behaviour |
| --- | --- |
| `load()` | Reads every `sessions/*/*.jsonl` file's header and counts, and `workspace.json`. A bad file is skipped and logged, never fatal. Called once at start. |
| `listForProject(project)` | The project's `SessionSummary` list, newest `updated` first. |
| `findByFeature(project, feature)` | The session linked to this slug, or null. If several exist, the newest. |
| `read(project, session)` | A `SessionView`, or `noSession`. |
| `send(request, reachable)` | `reachable` is a boolean main computes. If false, it refuses with `unreachable`. It resolves the target: an existing session; the session of a feature, created if missing, with `feature` set and titled by the slug; or a new session for `new`, with `feature: null` and titled by `titleOf(text)`. It checks the limits and appends the message. On success it returns the session summary and the message. |
| `getView()` / `setView(view)` | Reads, or saves, `workspace.json`. A missing or invalid file reads as `{ project: null, selection: null }`. |

`tests/unit/env-boundary.test.ts`: `mayTouchSystem` adds `src/main/sessions/store.ts`, the "allowed set" test also checks it, and the describe text names three app-data stores.

### 5. Main wiring and IPC

New `IPC_CHANNELS`:
- `sessionsList`: `harness:sessions-list`;
- `sessionsRead`: `harness:sessions-read`;
- `sessionsSend`: `harness:sessions-send`;
- `workspaceGetView`: `harness:workspace-get-view`;
- `workspaceSetView`: `harness:workspace-set-view`.

New `EVENT_CHANNELS`: `sessionsChanged`, `harness:sessions-changed`.

`HarnessBridge.sessions` members:
- `list(project)`, which returns `SessionSummary[]`;
- `read(project, session)`, which returns `SessionView | { ok: false; reason }`;
- `send(request)`, which returns `SendResult`;
- `getView()`;
- `setView(view)`;
- `onChanged(cb)`. Like `projects.onChanged`, `cb` gets no argument.

- **Every handler** first runs `assertTrustedSender`, then the matching parser. A request that fails the parser is refused with `CHAT_REASONS.request`, or with the parser's own fixed reason for `empty` and `tooLong`.
- **Send** is not gesture-checked: sending a message is not a human-only action (D3).
- **Reachability.** Main gives send `reachable` from the registry's state for the project, the same state the overview reports. An unknown project is refused with `noProject`.
- **Lifecycle.** The store is created next to the project store, and loaded before the window opens.
- **Logging.** Message text is never logged; log lines name the session id and the fixed reason only.

### 6. The Workspace screen: `src/renderer/workspace/`

- **Restore.** `WorkspaceScreen` calls `sessions.getView()` once at mount. When both the overview and the view have arrived, it applies the view once:
  - the stored project, if it is still listed;
  - the stored selection, if it still resolves: a feature still in either list, a session still listed, or `new` on a reachable project.

  Otherwise D50's default applies. Each later change of project or selection calls `setView`.
- **Sessions.** The screen lists the selected project's sessions, and re-lists them on `sessions.onChanged`.
  - **Chat-only sessions** (`feature: null`) are added to In progress as `sessionItem`s, newest first, after the New feature item and before the spec features.
  - **Selecting a chat-only session** gives the selection `{ kind: 'session', session }`, and its title is the `h1`.
  - **Search** filters them by title.
- **Which session shows:**
  - a feature selection shows `findByFeature`'s session, or an empty chat;
  - a session selection shows that session;
  - the New feature item shows an empty chat.

  After the first send on New feature, the selection becomes `{ kind: 'session', session: <new id> }`, and the New item is dropped.
- **`ChatView.tsx`:**
  - **The list:** `<ol aria-live="polite" aria-label="Messages">`, inside a scroll container. Its content is capped at 800 px and centered.
  - **Separators:** before the first message and each message on a new local day, a separator `<li>` shows `separatorText`.
  - **User messages:** an `<li>` aligned right, max width 78%, with the `You · <time>` label (11 px, `text/subtle`) above a bubble. The bubble is `accent/soft`, radius 12px 12px 4px 12px, padding 10px 14px, 14 px text with line height 1.5, and keeps the text's line breaks.
  - **Assistant messages:** an `<li>` aligned left, with a 30 px avatar tile (`accent/selected`, radius 8) and the `Claude · <time>` label above a `bg/surface` card. The card has radius 4px 12px 12px 12px and a `border/subtle` border.
  - **Copy:** under the card, a small ghost button labelled Copy, with an accessible name of `Copy message`. It writes the text with `navigator.clipboard.writeText`. Its label shows `Copied` for 2 s, and a failure shows `Couldn't copy`.
  - **Empty session:** a muted line, "No messages yet. Describe what you want to build.". When the project is unreachable, the line is "No messages yet.".
  - **Skipped lines:** when `skipped > 0`, a muted note at the top says "Some lines of this chat could not be read and were skipped.".
  - **Scrolling:** the list scrolls to the bottom on open, on a change of session and after a successful send.
- **`MessageBox.tsx`,** below the list and capped at 800 px:
  - **The "+" button:** `aria-label="Add attachment"`, disabled, with the title and an sr-only description "Attachments come later".
  - **The textarea:** labelled "Message" (a visually hidden `label`), with the placeholder "Message Claude". It grows from one line up to about eight lines.
  - **The send button:** `aria-label="Send"`, disabled while the trimmed text is empty or a send is running.
  - **Keys:** Enter sends, Shift+Enter adds a line, and Enter during IME composition does nothing.
  - **On success:** the box clears.
  - **On refusal:** the text stays, and the reason shows in a `role="alert"` line under the box.
  - **Unreachable project:** the textarea and both buttons are disabled. The reason `READ_ONLY_TEXT` is the title and the sr-only description. The banner from D50 stays.
- **Styles:** in `Workspace.css`, or a new `Chat.css`, with tokens only. The focus ring is the 2 px accent ring of design-notes §9.

### 7. Tests

- **`tests/unit/chat-sessions.test.ts`:**
  - every parser, accepting and refusing: extra keys, wrong types, empty and over-long text, a bad UUID, a bad slug, `dev`;
  - `titleOf`;
  - `dayText` and `separatorText` around midnight, with an injected `now`;
  - `sessionItem`.
- **`tests/unit/session-store.test.ts`,** in a temp folder:
  - create and append;
  - read back;
  - a new store instance restores every session and the view;
  - a corrupt middle line is skipped and counted;
  - a truncated last line is skipped, and the next append starts on a new line;
  - a header with `v: 2` is skipped;
  - the message limit, the session message limit and the byte limit;
  - the unreachable refusal;
  - a feature session is created once and found by slug;
  - two concurrent appends both land, in order;
  - a failed append through the seam leaves the session unchanged;
  - an invalid `workspace.json` reads as empty;
  - no secret-looking key appears in a written line.
- **`tests/unit/env-boundary.test.ts`:** the allowed set and its "still holds" check.
- **`tests/e2e/chat-sessions.spec.ts`** (seeded through `HARNESS_USER_DATA`):
  1. On a reachable local project, the test presses New feature, types a message and presses Enter. The user bubble shows the text with `You ·`, and the sidebar shows the chat-only session under In progress with `start`.
  2. It closes the app and launches it again on the same folder, then opens the Workspace. The same project and session are selected, the message is shown, and the list is scrolled to the bottom.
  3. A seeded session file with an assistant message, linked to a seeded spec feature, renders the assistant card. Its Copy puts the text on the clipboard (read with `electronApp.evaluate` on `clipboard.readText()`).
  4. A seeded session of the unreachable SSH project (on a saved server at 127.0.0.1:1, with no pinned host key, as in `workspace.spec.ts`) shows its history, and the textarea and send are disabled with the reason.
  5. A seeded file with one corrupt line still shows its other messages and the skipped note.
- **Existing e2e tests** (`workspace.spec.ts`, `smoke`, `design-tokens`) keep passing. `design-tokens` adds the bubble, card and message-box colours.

### 8. Docs

- `CHANGELOG.md`, under `## [Unreleased]`: the chat sessions entry.
- `docs/decisions.md`: D51, "Chat sessions: main owns them, one append-only JSONL file per session in app data, the restored workspace view", with the alternatives not taken.
- `CLAUDE.md`:
  - the read-first list names D1–D51;
  - item 5 names the chat sessions (D51: `src/shared/chat-sessions.ts`, `src/main/sessions/store.ts`, `ChatView`, `MessageBox`);
  - the boundary rule says "the three app-data stores".
- `README.md`: the status line, if it is stale.
- `docs/PRD.md` F4: "Built so far" adds the chat sessions.
- `docs/design-notes.md` §7: the built part, and the kept differences (no "writing…" pill, cost or Stop yet; no documents pane or Next bar; "+" disabled).
- `docs/workflow-engine.md`: a "Chat sessions" section, with the files, the format, the limits, the IPC and the push.
- `docs/workflow.md`: only if it is stale.
- The phase doc, if it is stale, and `docs/phases/phase-05-progress.md`: D51 under Decisions added, plus follow-ups.

## Acceptance criteria

- **AC1:** D51 in `docs/decisions.md` records:
  - main owning sessions, with the `sessionsChanged` push;
  - the session file path, `v: 1`, the header and message line shapes, and the limits;
  - `workspace.json`, which replaces D50's "nothing stored";
  - the alternatives not taken: the renderer owning sessions, one JSON file per project rewritten whole, SQLite, renderer localStorage for the view, and a placeholder assistant reply.
- **AC2:** Sending from the message box (Enter or the send button) appends a message line to the session's file in app data, and the message appears as a right-aligned user bubble with `You · <time>`. On the New feature item, the first send creates a session with `feature: null` titled by `titleOf`, which then lists under In progress with `start` and is selected. On a spec feature with no session, the first send creates that feature's session.
- **AC3:** After the app is closed and launched again on the same app data, every session is listed again, the last selected project and selection are restored, and the chat is scrolled to its latest message ("Reopening the app restores every session", PRD F4).
- **AC4:** When the selected project is unreachable, its session shows its full history, and the textarea, "+" and send are disabled with `READ_ONLY_TEXT` as the title and sr-only description. A send for that project is refused by main with `CHAT_REASONS.unreachable`, and nothing is written.
- **AC5:** At 1440×900 the chat matches the chat area of `Main.dc.html`, using tokens only (`design-tokens` checks this):
  - the user bubble and assistant card shapes and colours;
  - the `You ·` and `Claude ·` labels;
  - the avatar tile and the date separator;
  - the message box;
  - the 800 px centered column.

  Copy puts the message text on the clipboard and shows `Copied`.
- **AC6:**
  - Every new IPC handler checks the sender, and parses its request with exact keys and types.
  - A malformed request, an empty message or one over 16,000 characters, a full session and an unknown project or session are each refused with their fixed `CHAT_REASONS` text, which never echoes input.
  - A corrupt or truncated line, or a bad header, is skipped, counted and logged without the message text. It is never fatal, and the next append starts on a new line.
- **AC7:**
  - A session file holds only the keys of Design §2. No secret, token or environment variable is written to it, and message text is never logged.
  - No step needs a typed command (D11).
  - The message list has `aria-live="polite"`, every control is a real `button`, `textarea` or `label` with the 2 px accent focus ring, and the tab order is the list's Copy buttons, then "+", the textarea and Send.
  - The text pairs meet WCAG 2.2 AA.
- **AC8:**
  - The unit tests of Design §7 and `tests/e2e/chat-sessions.spec.ts` pass in `pnpm test` and `pnpm e2e`, with the existing e2e suite still passing.
  - `pnpm typecheck`, `pnpm lint` and `pnpm format:check` pass.
  - `tests/unit/env-boundary.test.ts` allows `src/main/sessions/store.ts` and nothing else new.
- **AC9:** The docs of Design §8 are done on the feature branch:
  - the CHANGELOG entry under `## [Unreleased]`;
  - D51;
  - CLAUDE.md, with the boundary rule and the read-first list;
  - PRD F4 "Built so far";
  - design-notes §7 with the kept differences;
  - `docs/workflow-engine.md`'s "Chat sessions";
  - README.md, `docs/workflow.md` and the phase doc where stale;
  - the progress file's follow-ups.

## Open questions

- None. Settled in planning (2026-12-02):
  - Assistant messages are stored and rendered only.
  - A chat-only session lists under In progress, titled by its first message.
  - The last selection is kept by main in `workspace.json`.
  - Main owns sessions, with one JSONL file per session.
  - The limits are a message of 16,000 characters, and a session of 2,000 messages or 4 MB.
  - Send is not gesture-checked.
