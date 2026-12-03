---
status: approved
ticket:
---

# p5-planner-chat

## Problem

The Workspace chat saves and restores the user's messages (`p5-chat-sessions`, D51), but nothing answers them.
- The planner job exists (`src/agent/jobs/planner.ts`), but nothing in the app runs it.
- The build loop's job runner (`src/main/workflow/job-runner.ts`) runs only the writer and the reviewer, with no streaming and no way to stop.
- The app has no model setting before phase 8, so there is no rule for which model a chat uses, or what a packaged app does without one.
- A chat-only session can't get a feature, because the gate refuses every planner write while no feature is open (`gate.ts`, `PLANNER_NO_FEATURE`).

## Goals

- **G1:** Each user message runs the planner job in the main process (D39). Every tool call is checked by the gate (D1, D4), and the planner writes only its feature's four planning files (D30).
- **G2:** The reply streams into an assistant card with the "writing…" pill. When it ends it is saved once, with its token count shown under the card, and it is restored on reopen.
- **G3:** Stop ends a run within 2 seconds, and keeps the text so far, marked as stopped.
- **G4:** Before phase 8, the chat's model is the dev spike config in unpackaged runs (D52). With no model, the "No providers" banner shows and a send is refused.
- **G5:** A chat-only session is linked to the feature whose spec folder its planner creates.
- **G6:** Errors end a run with a fixed plain-language line. No key, header, address or raw body is ever shown, stored or logged.

## Non-goals

- Question cards, choices, receipts, event lines, progress steps and pickers (`p5-chat-blocks`).
- The real `read_ticket` source and tracker reads (`p5-tracker-read`). The planner's `read_ticket` keeps the default source, which says none is configured.
- The start screen (`p5-new-feature-flow`).
- The Models and agents screen, per-job model routing, and prices (phase 8). The cost line shows tokens only.
- The documents pane, the Next bar and the stage stepper (phase 6). Stop sits in the message box until then.
- Rewording `PLANNER_SYSTEM`, apart from the one line in Design §4.
- Sending the run's tool turns again in later runs. Only message text is kept.

## Design

### 1. D52: the chat model before phase 8, and the chat run

**The chat model** is worked out once, when main starts:
- **Packaged app:** there is no model.
- **Unpackaged run:**
  - the model is `chooseSpikeProvider` (`src/agent/spike-provider.ts`), given `HARNESS_SPIKE_PRESET`, `HARNESS_SPIKE_PROVIDER`, `HARNESS_SPIKE_MODEL`, `HARNESS_SPIKE_BASE_URL` and `HARNESS_SPIKE_HEADERS` from main's own `process.env`;
  - the key comes from the secret store's `agentgateway` entry (`SPIKE_KEY_NAME`), read in main;
  - these variables are read whether `HARNESS_AGENT_SPIKE` is set or not. That flag still governs only the agent process's spike loop (D23).

"No model" is any of:
- a packaged run;
- `chooseSpikeProvider` returns `ok: false`;
- the resolved preset is `agentgateway` and the store has no `agentgateway` entry, or the store read throws.

Any other preset may run with a null key. A refusal is logged once at start as `chat model: none (<fixed cause>)`. The fixed causes are `packaged`, `spike config refused`, `no agentgateway key` and `secret store unreadable`. The log never holds the reason text of `chooseSpikeProvider`, the address, a header or the key.

**The run.**
- Main starts one planner run after a user message is saved.
- It streams text chunks to the window by push.
- It saves the assistant message once, when the run ends, as answered, stopped or error.
- Stop is a call to main, which aborts the run.

D52 amends D51:
- message lines may carry `tokens` and `status`;
- a session file may hold `link` lines;
- the file version stays 1, because the format has not shipped in a release.

**Alternatives not taken** (recorded in D52):
- gating the chat on `HARNESS_AGENT_SPIKE`;
- running the planner in the agent process over the D24 router;
- a test seam such as `HARNESS_CHAT_FAKE` in main;
- saving streamed chunks as they arrive;
- a version 2 session file;
- rewriting the header to link a session;
- asking the user for a slug before the first run;
- a price from a dev variable.

### 2. Session file changes (D51 amended)

A **message line** may carry two optional keys, `tokens` and `status`. Every other key is as in D51:
```
{"kind":"message","id","role","text","at"[,"tokens"][,"status"]}
```
- `tokens`: a non-negative safe integer. Only an assistant line may carry it.
- `status`: `"stopped"` or `"error"`. Only an assistant line may carry it. An answered reply has no `status`.
- A user line that carries either key fails its shape check, and is skipped and counted.

A **link line** links the session to a feature:
```
{"kind":"link","feature","at"}
```
- `feature` is a valid feature slug.
- The session's feature is the header's `feature`, then the last valid link line's `feature`.
- A link line in a session whose header already has a feature is skipped and counted.
- A link line does not count as a message, and does not count toward the 2,000-message limit. It does count toward the 4 MB limit.

`ChatMessage` gains `tokens?: number` and `status?: 'stopped' | 'error'`. `SessionSummary.feature` reports the linked feature.

### 3. Shared contract

**`src/shared/chat-sessions.ts`:** the line parsers and the types, as in §2.

**`src/shared/chat-run.ts`** (new, pure, imports only from `src/shared/`):
- `CHAT_RUN_REASONS`, the fixed refusal texts:
  - `noModel`: `"No model is connected. Add one in Models and agents."`
  - `running`: `"A reply is still being written."`
  - `notRunning`: `"No reply is being written in this chat."`
- `CHAT_RUN_TEXTS`, the fixed texts saved as a reply:
  - `stoppedEmpty`: `"Stopped before any reply."`
  - `emptyReply`: `"The planner sent an empty reply."`
  - `errors`, one per kind:
    - `auth`: `"The model server refused the key. Check the key and try again."`
    - `rate-limit`: `"The model server is busy (rate limit). Try again in a moment."`
    - `server`: `"The model server had an error. Try again."`
    - `network`: `"Can't reach the model server. Check the address and your connection."`
    - `bad-request`: `"The model server rejected the request."`
    - `turn-limit`: `"The planner did not finish within its turn limit."`
    - `unreachable`: `"Can't reach the project's folder, so the reply stopped."`
    - `unknown`: `"Something went wrong while writing the reply."`
- `CLAIM_REASON`: `"not allowed: this chat can start only a new feature folder that no other chat uses"`, a tool error text that goes back to the model.
- The types:
  - `ChatRunEvent`: `{ session: string; run: string; kind: 'start' } | { session; run; kind: 'text'; text: string } | { session; run; kind: 'end' }`.
  - `RunState`: `{ running: false } | { running: true; run: string; text: string }`.
  - `ModelState`: `{ configured: boolean }`.
- The parsers, with exact keys and fixed reasons like D51's:
  - `parseStopRequest(value)`: `{ project, session }`;
  - `parseRunStateRequest(value)`: `{ project, session }`.
- `tokensText(tokens: number): string`:
  - `"<n> tokens"` below 1,000;
  - else `"<x.y>k tokens"`, rounded to one decimal;
  - `"1 token"` for exactly 1.
- `errorTextOf(kind: string): string`: an unknown kind maps to `unknown`.

### 4. Loop and job runner

**`src/agent/loop.ts`:**
- `LoopInput` gains `signal?: AbortSignal`. It is passed to `provider.stream`.
- The loop checks `signal.aborted` before each turn and after each tool call. If it is set, the loop throws `new ProviderError('aborted')`.
- `LoopResult` gains `streamed: string`: every text chunk of the run joined in order, across turns.
- Nothing else changes for callers that pass no signal.

**`src/main/workflow/job-runner.ts`:**
- `JobRunRequest.job` becomes `'writer' | 'reviewer' | 'planner'`.
- The request gains `onText?: (text: string) => void` and `signal?: AbortSignal`, both passed to the loop.
- **The result.** `JobRunResult` becomes:
  ```
  { ok: true; text; streamed; messages; usage: LoopUsage; stopped: 'answered' }
  | { ok: false; reason; kind: string; streamed: string; usage: LoopUsage | null }
  ```
  - `kind` is the `ProviderError` kind, `turn-limit`, or `unknown`.
  - `streamed` is the text that arrived before the failure, kept by wrapping `onText`.
  - The build loop's use of `ok`, `reason`, `text` and `messages` is unchanged.
- `TURN_CAPS` (`src/shared/build-docs.ts`) gains `planner: 16`. The ledger's "Turn caps" line is unchanged.
- **The claim hook.** `JobRunnerOptions` gains `beforeGate?: (call: { job; tool; args }) => Promise<{ ok: true } | { ok: false; reason: string }>`.
  - It is called for each tool call before `checkToolCall`.
  - A refusal goes back to the model as the tool error, without a gate check, and is logged as a rule event with that reason, as a gate deny is.
  - `contextNow` is read after it returns, so a link made by the hook is seen by the gate.

**`src/agent/jobs/planner.ts`:** one line is added to the ground rules: "If no feature is open yet, start the feature by writing its PLAN.md in a new folder docs/specs/<feature-slug>/; the slug is short, lowercase and hyphenated."

**`tests/support/scripted-provider.ts`:**
- It recognizes the planner prompt.
- It honours the signal: it yields nothing more after an abort, and throws `ProviderError('aborted')`.
- It can be scripted to throw a `ProviderError` of a given kind.

### 5. The chat model and the runs: `src/main/chat/`

The folder imports no `node:fs`, `node:fs/promises` or `node:child_process`, and no Electron (env-boundary holds).

**`model.ts`:** `resolveChatModel({ packaged, env, store, logger })` returns `{ ok: true; provider: Provider; model: string } | { ok: false }`, per §1. It is pure, apart from its inputs.

**`runs.ts`:** `createChatRuns(options)`. The options are:
- `model`: the resolved chat model;
- `store`: the session store;
- `environmentOf(projectId)` and `rootOf(projectId)`: from the registry, null when unknown or unreachable;
- `approvalOf(env, root, feature)`: from `spec-lock`;
- `logRule`: the rule logger;
- `push(event: ChatRunEvent)`;
- `ids`: the run id maker;
- `now`: the clock.

It returns:
- **`start(project, session)`.** Called by the send handler after the user line is saved.
  - Refuses with `noModel` when there is no model, or with `running` when the session has a run.
  - Otherwise it builds a runner, and returns `{ ok: true }` at once while the run goes on.
  - The runner is built with `createAppJobRunner`, extended with `beforeGate` and with `live` giving the session's current feature and its approval.
- **`stop(project, session)`.** Aborts the run's `AbortController`. Refuses with `notRunning` when there is no run.
- **`state(project, session)`.** Returns a `RunState` with the text so far.
- **`isRunning(project, session)`.**
- **`abortProject(projectId)`.** Aborts every run of the project with the `unreachable` kind. Main calls it when the registry reports the project unreachable.

**The run itself:**
1. Push `start`.
2. **History** is the session's last 50 messages before the new user message, as `{ role: 'user', text }` or `{ role: 'assistant', text, toolCalls: [] }`. The prompt is the new user message's text.
3. Each chunk is added to the buffer and pushed as `text`.
4. **Saving.** At the end, the reply is saved through `store.appendAssistant`:
   - **answered:** `streamed` (or `text` when nothing streamed), and `tokens` = the total usage's input plus output tokens, when the usage is not null;
   - **aborted by Stop:** the text so far with `status: 'stopped'`, or `stoppedEmpty`;
   - **aborted by `abortProject`:** `errors.unreachable` with `status: 'error'`;
   - **any other failure:** `errorTextOf(kind)` with `status: 'error'`. The streamed text is dropped from an error reply.

   An empty answered text is saved as `emptyReply` with `status: 'error'`.
5. Push `end`, then remove the run.
6. A failed save is logged as `chat run: the reply could not be saved` (no text).
7. The log never holds message text, chunks, the key, the address or a raw error. Only `chat run: <kind>` is logged for a failure.

**The claim hook** (only while the session has no feature):
- **When it acts.** Only for a planner `write_file` or `edit_file` whose `path` argument is a string. Any other call passes (`ok: true`), and the gate refuses as before.
- **Splitting the path.** The path is normalized the way the gate does, and split into `docs/specs/<slug>/<name>`.
- **The checks.** It passes only when all of these hold:
  - `<name>` is one of `PLAN.md`, `SPECS.md`, `tasks.md` or `SUBTASK.md`;
  - `<slug>` passes `isFeatureSlug`;
  - `env.stat(root/docs/specs/<slug>)` fails with not-found;
  - no session of the project has that feature (`store.findByFeature`).
- **The link.** On a pass it calls `store.link(project, session, slug)`, and returns `ok: true` once the link line is written. The gate then sees the feature.
- **Refusals.** Any failed check returns `CLAIM_REASON`. A failed link write returns `CHAT_REASONS.save`.
- **Concurrency.** Claims run one at a time across the store (the store's send queue), so two sessions can't claim one slug.
- **Not a claim.** A path that isn't under `docs/specs/<slug>/` passes through to the gate, which refuses it with `PLANNER_NO_FEATURE`.

### 6. The store: `src/main/sessions/store.ts`

The store gains:
- **`appendAssistant(project, session, { text, tokens?, status? })`.**
  - The text is trimmed and cut to `MAX_MESSAGE_CHARS`.
  - It runs through the session's queue, with the newline repair, and refuses with `save` on failure.
  - On the limits: when the session is full (2,000 messages or 4 MB), the reply is not written, and the failure is logged as for a failed save.
- **`link(project, session, feature)`.**
  - It runs through the store-wide send queue, so it is serialized with claims and creates.
  - It writes one link line, and sets the entry's feature.
  - It refuses with `save` on failure, and with `noSession` for an unknown session.
- **Loading** reads link lines and the new keys, per §2.

The `sessionsChanged` push is sent by main after each successful `appendAssistant` and `link`, as after a send.

### 7. Main wiring and IPC

**Start.** `src/main/index.ts` resolves the chat model and creates the chat runs once the registry exists. It calls `abortProject` on each registry state change to unreachable.

**Bridge** (`src/shared/bridge.ts`, `src/preload/index.ts`). These are added to `window.harness.sessions`:
- `modelState(): Promise<ModelState>`, on channel `harness:sessions-model-state`;
- `stop({ project, session }): Promise<{ ok: true } | { ok: false; reason }>`, on `harness:sessions-stop`;
- `runState({ project, session }): Promise<RunState>`, on `harness:sessions-run-state`;
- `onRun(listener: (event: ChatRunEvent) => void): () => void`, on event channel `harness:chat-run`.

Each handler checks the sender first, then its parser. Stop is not gesture-checked: it is not a human-only action (D3).

**Send.**
- It is refused with `noModel` before anything is written when there is no model, and with `running` when the target session has a run.
- After a successful save it calls `runs.start`.
- `SendResult` is unchanged.

`chatRun` events go to the main window only, while it is open.

### 8. The renderer

**The banner** (`src/renderer/shell/NoProvidersBanner.tsx`):
- `App` reads `modelState()` once, and shows the banner above every page while `configured` is false.
- It reads "No model is connected. The chat can't reply until one is." with a link button "Open Models and agents" that navigates to the Models page.
- It uses `role="status"` and tokens only, styled like the existing read-only banner.

**`ChatView`:**
- **The live card.** While the open session has a run, a live assistant card shows after the last message, with "Claude · <time>" and the "writing…" pill. The pill has `bg/chip`, a muted text, and `aria-label="writing"`. The card shows the streamed text so far.
- **No partial announcements.** The live card is outside the `aria-live` list, so each chunk is not announced. The saved reply is announced when it lands.
- **Under each saved assistant card,** beside Copy:
  - an answered reply with `tokens` shows `tokensText(tokens)` in the muted 11 px style of the design;
  - a stopped reply shows "Stopped";
  - an error reply shows its text in the card with the error text token, and no token text.

**`MessageBox`:**
- While the open session has a run, the textarea is disabled, and the send button becomes a Stop button: `aria-label="Stop"`, with a square icon, enabled. It calls `stop`. A refusal shows in the alert line.
- While no model is configured, the textarea and Send are disabled, with `CHAT_RUN_REASONS.noModel` as the title and the sr-only description.
- The read-only state (D51) still takes precedence.

**`WorkspaceScreen`:**
- It subscribes to `onRun`, and keeps the open session's run state (`run` id and text).
- On `start` it resets the text, on `text` it appends it if the run id matches, and on `end` it clears it. The saved reply then arrives by `sessionsChanged`.
- It calls `runState` when the selection changes and after `start`, so a reload or a switch shows the live text.
- Events for other sessions are ignored.

**After a link,** the session lists under its feature, and the selection follows it: a `session` selection still resolves, and the sidebar shows the session's feature row. No new selection kind is added.

### 9. Tests

**Unit:**
- `chat-run.test.ts`: the parsers, the fixed texts, `tokensText` and `errorTextOf`.
- `chat-sessions.test.ts` (extended): the new keys and the link line, accepted and refused shapes.
- `session-store.test.ts` (extended):
  - `appendAssistant` with tokens and status, restored after reload;
  - `link`, and the summary's feature after reload;
  - a link line in a linked session skipped;
  - the full session refusing the reply.
- `loop.test.ts` (extended): an abort before a turn and between tool calls throws `aborted`; `streamed` across turns.
- `job-runner.test.ts` (extended):
  - the planner job;
  - `onText`;
  - an abort mid-run returning `ok: false` with kind `aborted` and the partial `streamed`;
  - `beforeGate` refusing a call without a gate check, and its rule event.
- `chat-model.test.ts`: packaged; unpackaged with the default preset and no address; agentgateway with no key; the store throwing; vllm with no key. No log line holds the key or the address.
- `chat-runs.test.ts` (scripted provider, a recording environment, a temp store):
  - an answered run saved with tokens, and the pushes in order;
  - a second start refused;
  - Stop with partial text saved as stopped, within 2 s;
  - Stop before any text;
  - each `ProviderError` kind giving its fixed text, with no key in any push, save or log;
  - a planner write to `src/x.ts` refused by the gate, with a rule event logged (AC3);
  - a write to another feature's `SPECS.md` refused (AC3);
  - a claim of a new slug linking the session, and the write then allowed;
  - a claim of an existing folder refused;
  - two sessions claiming one slug, with one winner;
  - `abortProject` saving the unreachable text.
- `env-boundary.test.ts`: `src/main/chat/` is not in the allowed set and holds.
- `bridge.test.ts` and `smoke.spec.ts`: the exposed-member list is unchanged at the top level (`sessions` gains members only).

**e2e** (`tests/e2e/planner-chat.spec.ts`):
- **The fake server.** `tests/support/fake-sse-server.ts` is a Node `http` server on `127.0.0.1:0`. It answers `POST /v1/chat/completions` from a queue of fixture files under `tests/fixtures/chat/` (openai SSE), and can delay between chunks or answer with a status code.
- **Launch.** The app runs with `HARNESS_SPIKE_PRESET=vllm`, `HARNESS_SPIKE_BASE_URL=http://127.0.0.1:<port>`, `HARNESS_SPIKE_MODEL=fake`, and a temp `HARNESS_USER_DATA` holding a seeded local project.
- **The scenarios:**
  1. Send: the pill shows, the streamed text fills the card, the token line shows `tokensText` of the fixture's usage, the pill goes. After a restart the reply is restored with its token line.
  2. Stop mid-stream (a slow fixture): within 2 s the card is saved with the partial text and "Stopped", and the box is enabled.
  3. No model (launched without `HARNESS_SPIKE_BASE_URL`, default preset): the banner shows on the Workspace and Projects pages, the box is disabled with the reason, and no session file is written.
  4. The server answers 500: the card shows the fixed server error text.
  5. New feature: the fixture's first turn calls `write_file` for `docs/specs/demo-feature/PLAN.md`, and its second turn answers. The file exists in the project, and the sidebar lists `demo-feature` with the chat selected.

### 10. Docs (in the build, on the feature branch)

- `CHANGELOG.md`: a planner chat entry under `## [Unreleased]`, Added.
- `docs/decisions.md`: D52, per §1.
- `CLAUDE.md`:
  - the read-first list says D1–D52;
  - item 5 names the chat run (`src/main/chat/`, `src/shared/chat-run.ts`);
  - "Run the spike" says the chat uses the spike variables in any unpackaged run, and a packaged app shows the banner.
- `README.md`: the status line and the decisions range.
- `docs/PRD.md`: F4's "Built so far".
- `docs/workflow-engine.md`:
  - "Chat sessions" gains the link line, the new keys, the run, Stop and the pushes;
  - "Build loop" notes the planner job, `beforeGate`, and the planner turn cap.
- `docs/design-notes.md`:
  - §7, the built part: the pill, the token line, Stop in the message box until phase 6, and the kept difference of no `$` figure;
  - §9, the banner as built.
- `docs/workflow.md`: checked, and updated if stale.
- The phase doc and the progress file: D52 under Decisions added, and the follow-ups. The row's status is left for the close.

## Acceptance criteria

- **AC1:** D52 in `docs/decisions.md` records:
  - the chat model before phase 8 and "no model";
  - the run's start, streaming, Stop and save-at-end;
  - the link line and the new keys, amending D51;
  - the alternatives not taken in Design §1.
- **AC2:** Sending a message runs the planner. Its reply streams into an assistant card with the "writing…" pill. When it ends, the reply is saved as one line in the session file and is restored after a restart (unit and e2e scenario 1).
- **AC3:** Every planner tool call is checked by `checkToolCall` in main. A write outside the four planning files of the session's feature is refused and logged as a rule event (unit, with the scripted provider).
- **AC4:** Stop ends the run within 2 seconds. The text so far is saved with `status: "stopped"` and shows "Stopped", and the message box is enabled again (unit and e2e scenario 2).
- **AC5:** With no model (a packaged run, or an unpackaged run where `chooseSpikeProvider` refuses or the agentgateway key is missing):
  - the "No providers" banner shows on every page;
  - the message box is disabled with the fixed reason;
  - a send is refused in main with the same reason, and nothing is written (unit and e2e scenario 3).
- **AC6:** Each saved answered reply with usage shows `tokensText` of its input plus output tokens under the card, beside Copy. There is no `$` figure.
- **AC7:** In a chat-only session, the planner's first write of a planning file in a new `docs/specs/<slug>/` folder links the session to `<slug>` by a link line. The write is then allowed, and the session lists under that feature. A claim of an existing folder, or of a slug another session holds, is refused (unit and e2e scenario 5).
- **AC8:**
  - Provider, loop and turn-limit failures, and a project going unreachable, save and show the fixed text for their kind.
  - No key, header, address, request or response body appears in any push, saved line, log line or UI text. The unit tests assert this with a known key value.
- **AC9:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass. The e2e uses only the local fake server, never a network model. `env-boundary` holds for `src/main/chat/`.
- **AC10 (docs):** everything in Design §10 is done in the build on the feature branch: the CHANGELOG entry, D52, every stale doc, and the progress file's follow-ups.

## Open questions

none
