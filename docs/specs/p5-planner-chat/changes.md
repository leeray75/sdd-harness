# Changes: p5-planner-chat

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/chat-sessions.ts | edited | ChatMessage gains `tokens` and `status`; parseMessageLine accepts the optional keys on assistant lines only; new parseLinkLine and LinkLine for the link line (D52, Design §2). | T1 |
| src/shared/chat-run.ts | created | The chat run's shared contract: CHAT_RUN_REASONS, CHAT_RUN_TEXTS, CLAIM_REASON, errorTextOf, the run event and state types, ModelState, the stop and run-state parsers, and tokensText (D52, Design §3). | T1 |
| tests/unit/chat-sessions.test.ts | edited | Tests for the optional tokens and status keys, their refusals on user lines, and parseLinkLine (Design §9). | T1 |
| tests/unit/chat-run.test.ts | created | Tests of the fixed texts, errorTextOf, tokensText and the stop and run-state parsers (Design §9). | T1 |
| docs/specs/p5-planner-chat/tasks.md | edited | Ticked T1 after its check passed. | T1 |
| src/agent/loop.ts | edited | LoopInput.signal, passed to provider.stream; the loop throws ProviderError('aborted') before each turn, after each streamed reply and after each tool call, and when a stream fails after the signal is set; LoopResult.streamed joins every turn's text (D52, Design §4). | T2 |
| src/main/workflow/job-runner.ts | edited | The planner job, onText and signal on the request, the new JobRunResult shape (streamed, usage, kind), and beforeGate, whose refusal is logged as a deny rule event (D52, Design §4). | T2 |
| src/main/workflow/app-runner.ts | edited | Passes beforeGate through to the in-process runner (D52, Design §4). | T2 |
| src/shared/build-docs.ts | edited | TURN_CAPS gains planner: 16; the ledger's turn-cap line is unchanged (D52, Design §4). | T2 |
| src/agent/jobs/planner.ts | edited | The one new ground-rule line on starting a feature by writing PLAN.md in a new slug folder (D52, Design §4). | T2 |
| tests/support/scripted-provider.ts | edited | Recognizes the planner prompt, honours the signal, throws a scripted ProviderError kind, holds a stalled turn until the signal, and reports usage (Design §4). | T2 |
| tests/unit/agent-loop.test.ts | edited | Tests of streamed across turns, the signal passed to the provider, and the aborted throws before a turn, between tool calls and after a stream. The design names loop.test.ts; this is the file that exists. | T2 |
| tests/unit/job-runner.test.ts | edited | Tests of the planner job, onText, the abort mid-run, error kinds, the turn-limit usage, and beforeGate refusal and pass; exact-shape assertions moved to the new result shape and TURN_CAPS. | T2 |
| tests/unit/build-loop.test.ts | edited | The two fake job runners return the new JobRunResult fields (kind, streamed, usage). | T2 |
| tests/unit/build-docs.test.ts | edited | The TURN_CAPS assertion includes planner: 16. | T2 |
| docs/specs/p5-planner-chat/tasks.md | edited | Ticked T2 after its check passed. | T2 |
| src/main/sessions/store.ts | edited | appendAssistant (session queue; trims and cuts the text; tokens and status written on the line; refuses on a full session, an empty text or a bad value) and link (store-wide send queue; one link line; refuses a second link or a feature another session holds). Loading reads link lines (header feature wins, last valid link wins, others skipped and counted). A shared appendLine writes and updates memory in one queue step (D52, Design §6). | T3 |
| tests/unit/session-store.test.ts | edited | Tests of the reply and link round trips across a restart, the refusals, the full session, a failed append, the link-line loading rules (Design §9). | T3 |
| docs/specs/p5-planner-chat/tasks.md | edited | Ticked T3 after its check passed. | T3 |
| src/main/chat/model.ts | created | resolveChatModel: packaged is no model; unpackaged uses chooseSpikeProvider with the agentgateway key read from the store when the preset needs it; each refusal logs one fixed cause (D52, Design §1 and §5). | T4 |
| src/main/chat/runs.ts | created | createChatRuns: start, stop, state, isRunning and abortProject; the streamed run through createAppJobRunner with the claim hook (beforeGate), the approval read before each call, the save once with tokens or status, the fixed texts and the `chat run: <kind>` log lines (D52, Design §5). | T4 |
| tests/unit/chat-model.test.ts | created | Tests of the model causes: packaged, the default preset with no address, no key, an unreadable store, vllm with no key, a refused config, and no key or address in any log line (Design §9). | T4 |
| tests/unit/chat-runs.test.ts | created | Tests with a scripted provider, a temp app-data store and a temp project: the answered reply with tokens, the pushes, history, a second start, Stop with partial and empty text within 2 s, abortProject, each error kind, the turn limit, the gate refusals, the claim and its refusals, and one winner for two claims (Design §9). | T4 |
| tests/unit/env-boundary.test.ts | edited | Added the check that src/main/chat is outside the allowed set and imports no system module (D52, Design §9). | T4 |
| docs/specs/p5-planner-chat/tasks.md | edited | Ticked T4 after its check passed. | T4 |
| src/shared/bridge.ts | edited | Three request channels (model state, stop, run state), the chatRun event channel, and the four new members of HarnessBridge.sessions (D52, Design §7). | T5 |
| src/preload/index.ts | edited | The modelState, stop, runState and onRun members of sessions; onRun passes only the payload (D52, Design §7). | T5 |
| src/main/index.ts | edited | The model resolved once at start, the runs created with a store that notifies after each saved reply or link, abortProject on unreachable, the send refused with noModel or running before any write and started after a save, and the three handlers with the sender check and parsers; chatRun events go to the main window (D52, Design §7). | T5 |
| docs/specs/p5-planner-chat/tasks.md | edited | Ticked T5 after its check passed. | T5 |
| src/renderer/shell/NoProvidersBanner.tsx | created | The "No providers" banner: role=status, the fixed sentence and an Open Models and agents button (D52, Design §8). | T6 |
| src/renderer/shell/Shell.css | edited | Added the `.no-providers` banner rules, tokens only (amber panel), laid out like the read-only banner. The rules were appended with a shell heredoc, not Edit; the content was checked afterwards. | T6 |
| src/renderer/App.tsx | edited | Reads modelState once, shows the banner above the pages while no model is connected, and passes noModel to the Workspace (D52, Design §8). | T6 |
| src/renderer/workspace/ChatView.tsx | edited | The live card with the writing pill outside the announced list, the token line, Stopped and the error card beside Copy (D52, Design §8). | T6 |
| src/renderer/workspace/MessageBox.tsx | edited | Send becomes Stop while a reply is written; the no-model state disables the box with its reason; read-only still takes precedence (D52, Design §8). | T6 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Subscribes to the run events and keeps each session's live reply, reads the run state on a change of the shown session, sends Stop, and lets a session selection resolve for a linked session too (D52, Design §8). | T6 |
| src/renderer/workspace/Chat.css | edited | Tokens-only styles for the foot row, the token and Stopped text, the error card, the writing pill and the Stop button (D52). | T6 |
| docs/specs/p5-planner-chat/tasks.md | edited | Left T6 unticked until its built-app check has run (the build passes; the built-app run is still to do). | T6 |
| src/shared/chat-sessions.ts | edited | New linkedSessionItem: a sidebar row for a chat linked to a feature, with the feature, the `start` word and "Planning in progress"; null for a chat-only session. Added so a linked chat shows in the overview (Design §8). | T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Linked-session rows are added to In progress, deduplicated against the overview and history rows; a session selection resolves for any session of the project (Design §8). | T7 |
| tests/support/fake-sse-server.ts | created | A local fake OpenAI-format server on 127.0.0.1 that answers from a queue of fixtures, with chunk delays and status answers; test-only (Design §9). | T7 |
| tests/fixtures/chat/hello.sse | created | A short streamed answer with usage 120 + 34 for the answered-reply scenario (Design §9). | T7 |
| tests/fixtures/chat/slow.sse | created | Ten words with usage 90 + 30, streamed slowly so Stop and the live card can be seen (Design §9). | T7 |
| tests/fixtures/chat/write-plan.sse | created | A write_file call that writes docs/specs/demo-feature/PLAN.md, for the claim scenario (Design §9). | T7 |
| tests/fixtures/chat/planned.sse | created | The closing answer after the plan is written (Design §9). | T7 |
| tests/e2e/planner-chat.spec.ts | created | Scenarios 1 to 5 of Design §9: the answered reply and its tokens, Stop with partial text, the error card, the claim, and the linked row in the sidebar (AC2, AC4, AC5, AC7, AC8). | T7 |
| tests/e2e/chat-sessions.spec.ts | edited | Starts the fake model in beforeAll, strips HARNESS_SPIKE_* from the app environment and points the app at the fake model, so the existing chat scenarios run without a network model. | T7 |
| tests/e2e/design-tokens.spec.ts | edited | The launch sets a model (a local address that is never reached), so the message box is enabled as in a run with a model; without it the no-model box is disabled and the chat token test could not type. The banner is covered by planner-chat.spec.ts. Found by the T7 run. | T7 |
| tests/e2e/projects-screen.spec.ts | edited | The launch sets the same model, so the No providers banner does not push the Projects frame down and the side panel check measures the frame as designed. The banner is covered by planner-chat.spec.ts. Found by the T7 run. | T7 |
| docs/specs/p5-planner-chat/tasks.md | edited | Ticked T8 after its check passed (format:check passes; the docs of Design §10 show in git diff --stat). | T8 |
| CHANGELOG.md | edited | Added the planner chat entry under Unreleased, Added (Design §10). | T8 |
| docs/decisions.md | edited | Added D52: the chat model before phase 8, the chat run in main, the claim, the session file amendment and the no-model banner, with the alternatives from the spec (Design §10). | T8 |
| CLAUDE.md | edited | Read-first range is D1–D52; item 5 names the chat run (`src/shared/chat-run.ts`, `src/main/chat/`); "Run the spike" says the chat reads the spike variables in any unpackaged run, and a packaged app shows the banner (Design §10). | T8 |
| README.md | edited | The status line names p5-planner-chat (D52) and the decisions range is D1–D52 (Design §10). | T8 |
| docs/PRD.md | edited | F4 "Built so far" adds the planner chat (D52) (Design §10). | T8 |
| docs/workflow-engine.md | edited | Chat sessions gains the link line and the new keys, and the chat run; Build loop gains the planner job, beforeGate and the planner turn cap; Where the code is lists the new files (Design §10). | T8 |
| docs/design-notes.md | edited | §7 gains the built planner chat (the pill, the token line, Stop in the box) and the kept differences from the planner design; §9 gains the banner as built (Design §10). | T8 |
| docs/phases/phase-05-progress.md | edited | D52 under Decisions added, and the planner-chat follow-ups (cost not built, banner layout, Stop in phase 6, real model not run, design comparison partial). Row 3's status is left for the close (Design §10). | T8 |
