# Plan: p5-planner-chat

Ticket: none (vibe planning; Phase 5 row 3)
Status: approved
Date: 2026-12-02

## Objective

The Workspace chat saves and restores messages (`p5-chat-sessions`, D51), but nothing answers them. This subtask makes each user message run the planner job in the main process (D39), and stream its reply into an assistant card with a "writing…" pill, a token count under the card, and Stop.

Until phase 8 brings the Models screen, the chat's model is the dev spike's config in an unpackaged run. A packaged app has no model, so it shows the "No providers" banner and refuses a send. The planner writes only its feature's four planning files. A chat-only session gets linked to the feature whose spec folder the planner creates.

## Scope

- **In:**
  - **D52: the chat model before phase 8, and the chat run.**
    - **The model.**
      - In an unpackaged run, the chat's model is the spike config: `HARNESS_SPIKE_PRESET`, `HARNESS_SPIKE_PROVIDER`, `HARNESS_SPIKE_BASE_URL`, `HARNESS_SPIKE_HEADERS` and `HARNESS_SPIKE_MODEL`, built through `chooseSpikeProvider`.
      - The key is the stored `agentgateway` secret (D25–D27), read in main and held only in the adapter.
      - These are read in every unpackaged run, whether `HARNESS_AGENT_SPIKE` is set or not. That flag still governs only the agent process's spike loop.
      - A packaged app has no chat model.
    - **"No model"** means any of:
      - a packaged run;
      - `chooseSpikeProvider` refuses (for example, the default `agentgateway` preset with no `HARNESS_SPIKE_BASE_URL`);
      - the preset is `agentgateway` and no `agentgateway` secret is stored.

      The keyless local presets (vllm, ollama, lm-studio, llama-cpp, tgi-sglang) need no key.
    - D52 also records how a run is started, streamed, stopped and saved, and the alternatives not taken (below).
  - **The chat model call.**
    - A new main module (`src/main/chat/`) works out the chat model once at start. It gives the renderer `{ configured: boolean }` and never the address, model name, key or headers.
    - A `chatModelChanged` push is not needed: the model can't change while the app runs before phase 8.
  - **The "No providers" banner** (design-notes §9, §2 tokens):
    - It shows on every page while no model is configured.
    - Its text says no model is connected, and a link opens the Models page (the existing placeholder, D50).
    - It uses `role="status"`, real `a`/`button` elements, and tokens only.
  - **Running the planner on send.**
    - After main saves a user message (D51 `send`), it starts one planner run for that session, through a chat runner built on `createInProcessJobRunner` (`src/main/workflow/job-runner.ts`).
    - The runner is extended:
      - `job` may be `planner`;
      - it takes an `onText` callback and an `AbortSignal`;
      - the planner's turn cap is 16 (`TURN_CAPS.planner`).
    - The run's tools come from the project's environment (D41) and root, from the registry.
    - Every tool call is checked by `checkToolCall` in main (D1, D4), and each rule event is logged through `logRuleEvent`, as `createAppJobRunner` does.
    - **The live context** for each call is the session's linked feature, and that feature's approval from `approvalOf` (D36). For a chat-only session, the feature is null.
    - **History.** The run's history is the session's last 50 saved messages, user and assistant text only. Tool turns are not saved, and are not sent again.
    - **One run per session.** A send to a session with a run in progress is refused with a fixed reason ("a reply is still being written"). Runs in different sessions may overlap.
    - **Send with no model.** A send with no model configured is refused with a fixed reason, and nothing is written. The renderer disables the box, and shows the banner.
  - **Linking a chat-only session (AC7, per the user's choice).**
    - Before the gate check of a planner `write_file` or `edit_file` in a chat-only session, the chat runner looks at the path.
    - **When the claim is allowed.** The path must be `docs/specs/<slug>/` plus one of `PLAN.md`, `SPECS.md`, `tasks.md` or `SUBTASK.md`, where:
      - `<slug>` is a valid feature slug;
      - its folder does not exist in the project (checked through the environment);
      - no other session of the project is linked to it.
    - **The link.** Main then links the session to `<slug>`, by appending one `{"kind":"link","feature","at"}` line, so the file stays append-only. The gate check then runs with that feature.
    - **After the link,** the session's feature is that slug, and writes to any other slug are refused by the gate as today.
    - **Refused claims.** A claim of an existing folder, or of a slug another session holds, is refused with a fixed reason, and no link is written.
    - The sidebar then lists the session under its feature (via `sessionsChanged`), not as `start`.
  - **Streaming.**
    - Main pushes `chatRun` events to the main window: `{ session, run, kind: 'start' | 'text' | 'end', text? }`. Each event carries the session id; no address, key or raw error is ever in a payload.
    - The renderer shows a live assistant card with the "writing…" pill (design-notes §6, Loading row of §9), and fills it in as chunks arrive.
    - A `sessions.runState(session)` call gives the run in progress and its text so far, so a renderer reload or a session switch shows the live card again.
    - The card's text is everything the run streamed, across turns.
  - **Saving the reply.** The assistant message is written once, when the run ends, as one line, and never as partial lines:
    - **Answered:** `{"kind":"message","id","role":"assistant","text","at","tokens"}`. `tokens` is the run's input plus output tokens, and is left out when the provider sent no usage.
    - **Stopped:** the same line, with `"status":"stopped"` and the text streamed so far. A stop before any text saves the fixed text "Stopped before any reply."
    - **Error:** `"status":"error"`, with a fixed plain-language text taken from the error's kind (auth, rate limit, server, network, bad request, turn limit, unknown).
    - **Crashes.** A crash mid-run leaves only the user message.
    - The D51 line parser accepts the optional `tokens` and `status` keys and the `link` line. The file version stays 1, because the format has not shipped in a release. D52 amends D51's "no other key is written".
  - **The cost line.**
    - Under each saved assistant card, next to Copy, it shows `14.2k tokens` (input plus output, `k` with one decimal at 1,000 and above).
    - The line has no `$` figure; phase 8 adds the price.
    - A stopped reply shows "Stopped" in that row, and an error reply its error style. A reply with no usage shows no token text.
  - **Stop (per the user's choice).**
    - While a run is in progress for the open session, the message box's Send button becomes Stop, and the textarea is disabled.
    - Stop is a call to main (`sessions.stop(session)`). Main aborts the run's `AbortController`. The signal is passed to `provider.stream` and checked between turns and tool calls, so the run ends within 2 seconds.
    - The partial text is saved as stopped, then the box is enabled again.
    - Phase 6 may move Stop to the Next bar.
  - **Errors.**
    - A provider error (`ProviderError`), a loop error, or a turn limit ends the run with the fixed text for its kind.
    - Only the kind is logged: no key, header, address, request or response body.
  - **Read-only.** An unreachable project's session still refuses a send (D51), and a run already in progress on a project that drops is stopped with the network error line.
  - **Tests.**
    - **Unit:**
      - the chat model's choice;
      - the extended runner with `tests/support/scripted-provider.ts` (planner job), including a write outside the four planning files refused and logged;
      - the claim and link rules;
      - Stop through the signal;
      - error kinds to fixed text, with no key in any output;
      - the new line shapes in the store;
      - the token text.
    - **e2e (per the user's choice):** the test serves recorded SSE replies from a local HTTP server on 127.0.0.1, and launches the app with `HARNESS_SPIKE_PRESET=vllm` and `HARNESS_SPIKE_BASE_URL` set to that server. There is no test seam in product code. The scenarios:
      - send, see the pill and the streamed text, the token line, then restart and find the reply restored;
      - Stop mid-stream, the partial reply marked stopped, and the box enabled again;
      - with no spike config, the banner shows and the box is disabled;
      - a server error gives the fixed error line;
      - a chat-only session whose planner writes `docs/specs/<slug>/PLAN.md` moves to that feature in the sidebar.
  - **Docs** (in the build, on the branch):
    - the CHANGELOG under `## [Unreleased]`;
    - D52 in `docs/decisions.md`;
    - CLAUDE.md (D1–D52, item 5 names the chat run);
    - README.md;
    - PRD F4 "Built so far";
    - `docs/workflow.md` if stale;
    - `docs/workflow-engine.md` ("Chat sessions" gains the run, the link line and the new keys; "Build loop" notes the planner job in the runner);
    - design-notes §7 (the built part, and Stop's place) and §9 (the banner);
    - the phase doc and the progress file's follow-ups;
    - CLAUDE.md's "Run the spike" section, which now says the chat uses the spike variables in unpackaged runs.
- **Out:**
  - Question cards, choices, receipts, event lines, progress steps and pickers (`p5-chat-blocks`).
  - The real `read_ticket` source and tracker reads (`p5-tracker-read`). Until then the planner's `read_ticket` uses the default source, which says none is configured.
  - The start screen (`p5-new-feature-flow`).
  - The Models and agents screen, per-job model routing, and prices (phase 8).
  - The documents pane, the Next bar and the stage stepper (phase 6).
  - The planner prompt's wording beyond what the link rule needs: `PLANNER_SYSTEM` is kept, with at most one added line saying a chat-only session names its feature by creating its folder.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| How a chat-only session is linked to a feature (AC7) | The planner's first write to the four planning files in a `docs/specs/<slug>/` folder that does not exist yet, and that no other session holds, links the session to that slug. Main appends a `link` line, and the gate then checks the write with that feature. | Ask the user for a slug in a chat block first (that needs row 4's blocks); no writes in a chat-only session until p5-new-feature-flow names the feature (that moves AC7 to row 6) |
| What the cost line shows before phase 8 | Tokens only (`14.2k tokens`), the run's input plus output, saved with the message | Tokens and a price from a dev-only environment variable |
| Where Stop goes before the Next bar | The message box's Send button becomes Stop while a run is in progress | A Stop button beside the "writing…" pill on the streaming card |
| How e2e supplies a model | A local HTTP server on 127.0.0.1 serves recorded SSE, and the app runs with the keyless `vllm` preset pointed at it. No product test seam | An unpackaged-only `HARNESS_CHAT_FAKE` seam with a scripted provider in main |
| Feature slug and branch | `p5-planner-chat`, `feature/p5-planner-chat` from `main` | none (set by the phase plan) |
| Defaults stated, not asked | Spike variables read in any unpackaged run (not gated on `HARNESS_AGENT_SPIKE`); history is the last 50 text messages; planner turn cap 16; one run per session; file version stays 1 with optional keys; the saved text is all the run streamed | Gating the chat on `HARNESS_AGENT_SPIKE`; the whole session as history; a version 2 file format |

## Approach

1. **Shared contract** (`src/shared/chat-sessions.ts` and a new `src/shared/chat-run.ts`):
   - the run event, run state and stop request types and parsers;
   - the optional `tokens` and `status` keys and the `link` line in the line parser;
   - the fixed texts: the no-model refusal, run in progress, the stopped text, the error texts by kind, and the claim refusal;
   - `tokensText`.
2. **Loop and runner:**
   - `runAgentLoop` takes an optional `signal`, passes it to `provider.stream`, and checks it between turns and tool calls, throwing `ProviderError('aborted')`.
   - `createInProcessJobRunner` accepts the planner job, `onText`, `signal` and `TURN_CAPS.planner`, and returns usage and the streamed text.
3. **The chat model** (`src/main/chat/model.ts`): it is pure, with the packaged flag, the spike variables and the secret store injected. It returns `{ ok: true, provider, model }` or `{ ok: false }`. Nothing it logs or returns holds the key or address.
4. **The chat runs** (`src/main/chat/runs.ts`):
   - the per-session run map;
   - start, stop and state;
   - the claim and link step before the gate;
   - the streamed text buffer;
   - the save at the end through the store;
   - the error-kind mapping.

   The registry gives the environment and root, and `approvalOf` gives the live spec state.
5. **The store** (`src/main/sessions/store.ts`):
   - `appendAssistant(session, text, tokens?, status?)`;
   - `link(session, feature)`, which writes the link line and updates the summary;
   - reading the new lines.
6. **IPC:**
   - `sessions.modelState()`, `sessions.stop()` and `sessions.runState()`;
   - the `chatRun` push;
   - send starts the run after a successful save.

   Each handler checks the sender and uses an exact-key parser.
7. **Renderer:**
   - the banner in the app shell;
   - the live card and the pill in `ChatView`;
   - the token line;
   - the stopped and error styles;
   - Send and Stop in `MessageBox`;
   - `WorkspaceScreen` subscribes to `chatRun` and reads `runState` on selection.
8. **Tests:** the unit tests, then the e2e with the local SSE server and fixtures under `tests/fixtures/chat/`.
9. **Docs:** as listed under Scope.

The env-boundary rule holds: `src/main/chat/` imports no `node:fs` or `node:child_process`. The folder-exists check goes through the environment.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| Providers accept an AbortSignal, and an abort becomes `ProviderError('aborted')` | `src/agent/provider/types.ts` (`stream(request, signal?)`), `src/agent/provider/errors.ts:44-48` |
| The loop streams text through `onText` but takes no signal yet | `src/agent/loop.ts` (`LoopInput` has no signal; `streamReply` calls `provider.stream` without one) |
| The job runner handles only the writer and reviewer, with no `onText` or signal | `src/main/workflow/job-runner.ts` (`JobRunRequest.job: 'writer' \| 'reviewer'`, `onText: () => undefined`) |
| The planner's write scope is enforced by the gate, and a null feature refuses every planner write | `src/main/policy/gate.ts:81-90` (`PLANNER_NO_FEATURE`, `PLANNER_SCOPE`) |
| The planner's tools include `write_file`, `edit_file` and `read_ticket` | `src/shared/jobs.ts` (`BASE_TOOLS.planner`) |
| `chooseSpikeProvider` builds a provider from the spike variables and a nullable key, and the factory accepts a null key | `src/agent/spike-provider.ts:51`, `src/agent/provider/factory.ts` (`key: string \| null`) |
| The `agentgateway` preset has no default address, and the local presets do | `src/shared/server-presets.ts:30-70` |
| Main can tell packaged from unpackaged runs | `src/main/index.ts` (`app.isPackaged`, lines 58, 434) |
| The session line format allows only the D51 keys today | `docs/workflow-engine.md` "Chat sessions", `src/shared/chat-sessions.ts` (`hasExactKeys`) |
| The design's line under the card is tokens and a price, beside Copy | `docs/design/screens/Main.dc.html:40` ("14.2k tokens · $0.06") |
| Stop belongs to the Next bar in the design, which is phase 6 | `docs/design-notes.md:218` |
| A Models page exists to link the banner to | `src/renderer/App.tsx:119` (placeholder "Models and agents") |
| A scripted provider for unit tests exists, keyed on the writer and reviewer prompts | `tests/support/scripted-provider.ts` (`jobOf`) |
| No price data exists before phase 8 | `src/shared/server-presets.ts` has no price fields |

## Risks

- **Abort timing.** A tool call in flight (a big `read_file` on a slow SSH project) delays Stop. The signal is checked after each call, so the 2-second bound holds for the planner's short reads. An e2e Stop scenario measures it.
- **The link race.** Two sessions could claim the same new slug. Claims go through the store's send queue, and the folder check runs inside it, so only one can win. A unit test covers the concurrent claim.
- **Context length.** Fifty messages of up to 16,000 characters could pass a small model's window, and the provider then errors. The error shows as a fixed line. Real limits come with phase 8's model settings.
- **The SSE fixture drifting from a real server.** The e2e uses the recorded openai-format fixtures, the same as the spike recordings. `pnpm record:spike` can refresh them.
- **The scripted provider's job detection.** The provider must learn the planner prompt. It is a small change under `tests/`.
- **The renderer missing chunks between a session switch and `runState`.** Each event carries the run id, and the text so far comes from main, so the card is rebuilt rather than appended blindly.

## Open questions

none
