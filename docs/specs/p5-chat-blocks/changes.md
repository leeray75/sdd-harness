# Changes: p5-chat-blocks

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/tools.ts | edited | Adds `ask_user` to TOOL_NAMES, its schema, `checkAskUserArgs` (fixed reasons, counts, caps, index/total pair) and the integer field kind and schema property. | T1 |
| src/shared/jobs.ts | edited | Adds `ask_user` to `BASE_TOOLS.planner` only. | T1 |
| src/shared/chat-sessions.ts | edited | Adds the step, card, answer and event types and parsers (`parseStepsValue`, `parseAskCard`, `parseAnswerLine`, `parseEventLine`, `parseAnswerRequest`), `openCardOf`, the card history text and the answer prompt; `parseMessageLine` reads `steps` and `ask`; `SessionView` gains `items` and `openCard`. | T1 |
| src/shared/chat-run.ts | edited | Adds the step texts (`stepTextOf`, `stepPathText`), the step event, `RunState.steps`, the `notOpen` and `badChoice` refusals and the two event texts. | T1 |
| src/main/sessions/store.ts | edited | `read()` returns `items` and `openCard` (messages only so far; answer and event lines follow in T3). Needed for the typecheck. | T1 |
| src/main/chat/runs.ts | edited | `state()` returns `steps: []` (live steps follow in T4). Needed for the typecheck. | T1 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | The live-run reducer ignores non-text events, so the new `step` event type-checks. The step display follows in T6. | T1 |
| tests/unit/tool-registry.test.ts | edited | Generic guard checks handle integer properties, and `ask_user` gets a valid sample; the tool list is eight tools. | T1 |
| tests/unit/jobs-table.test.ts | edited | The planner base set includes `ask_user`. | T1 |
| tests/unit/jobs-tools.test.ts | edited | The advertised planner tools include `ask_user`. | T1 |
| tests/unit/policy-gate.test.ts | edited | Sample arguments for `ask_user`, so the record covers every tool. | T1 |
| tests/unit/policy-table.test.ts | edited | The planner base set includes `ask_user`. | T1 |
| tests/unit/chat-run.test.ts | edited | The reason table includes `notOpen` and `badChoice`. | T1 |
| tests/unit/chat-runs.test.ts | edited | The live state carries `steps: []`. | T1 |
| tests/unit/tools-ask-user.test.ts | created | Unit tests of `checkAskUserArgs`: counts, caps, recommended, index/total, fixed reasons without echo, planner-only table. | T1 |
| tests/unit/chat-sessions-blocks.test.ts | created | Unit tests of the step, card, answer and event parsers, `openCardOf`, and the history and answer-prompt texts. | T1 |
| tests/unit/chat-run-blocks.test.ts | created | Unit tests of the step texts, the path cut, the event texts and the refusal reasons. | T1 |
| docs/specs/p5-chat-blocks/tasks.md | edited | Ticks T1 after its check passed. | T1 |
| src/agent/loop.ts | edited | `ask_user` ends the reply with `stopped: 'asked'` and its parsed arguments after the reply's calls run ok; a second `ask_user` in the same reply gets the fixed tool error and is not run. | T2 |
| src/main/workflow/job-runner.ts | edited | Adds the `onToolCall` step report after each gate decision (`ask_user` not reported, refusals with `allowed: false`) and passes `stopped: 'asked'` through. | T2 |
| src/main/agent/host.ts | edited | The `ask_user` runner: checks the arguments with `checkAskUserArgs`, touches no file, returns ok with output `asked`. | T2 |
| src/agent/jobs/planner.ts | edited | The first ground rule now tells the planner to ask with ask_user, one question per reply, with the recommendation first, and to use kind pick for lists and never to answer its own question. | T2 |
| tests/unit/jobs-prompts.test.ts | edited | The planner prompt test checks the new ask_user rule text. | T2 |
| tests/unit/tool-reachability.test.ts | edited | Adds the `ask_user` call, allowed for the planner only under the default context. | T2 |
| tests/unit/loop-ask-user.test.ts | created | The loop's asked stop, the one-question rule, other calls still run, failed ask does not stop, and the last-turn rule. | T2 |
| tests/unit/job-runner-ask.test.ts | created | `onToolCall` for allowed, refused and path-less calls, ask_user not reported, a throwing report does not fail, and the asked result. | T2 |
| tests/unit/host-ask-user.test.ts | created | The `ask_user` runner: ok with `asked` for valid arguments, the guard's reason for invalid ones. | T2 |
| docs/specs/p5-chat-blocks/tasks.md | edited | Ticks T2 after its check passed. | T2 |
| src/main/sessions/store.ts | edited | Replies save `steps` and `ask` (an empty text only with a card; a card with a status is refused; a repeated card id is refused). New `answer()` (open card, choice range, user message) and `event()` on the send queue; `send()` takes `answersCard` and writes the user and answer lines in one write; loading reads answer and event lines with the D53 checks and counts the skips; `read()` gives `items` and `openCard`. | T3 |
| tests/unit/session-store.test.ts | edited | New block for the D53 store behaviour: cards and steps saved and restored, click and typed answers, the refusals with no write, events, load skips and counts, and the message limit. | T3 |
| docs/specs/p5-chat-blocks/tasks.md | edited | Ticks T3 after its check passed. | T3 |
| src/main/chat/runs.ts | edited | Live and saved steps (each gate decision, capped at 30 then `+<n> more`); the `asked` end with the second `checkAskUserArgs` check and a new card id; `answer()` (refusals before any write, the answer line, then the run with the answer prompt; history built before the answer is saved); the typed-answer history; `feature-started` appended on a claim. The `state()` carries the steps. | T4 |
| tests/unit/chat-runs.test.ts | edited | New block for the D53 runs: steps saved and capped, the asked card, a click answer and its prompt and history, the refusals with no write and no model, a typed answer, and the feature-started event after a claim. | T4 |
| docs/specs/p5-chat-blocks/tasks.md | edited | Ticks T4 after its check passed. | T4 |
| src/shared/bridge.ts | edited | Adds the `sessionsAnswer` channel and the `sessions.answer({ project, session, card, choice })` call, documented as main-window only. | T5 |
| src/preload/index.ts | edited | Exposes `sessions.answer`, passing only its four fields. | T5 |
| src/main/index.ts | edited | The `sessionsAnswer` handler (trusted sender, parser, unreachable refusal, then the runs); `send` passes the open card of the target session as `answersCard`; the run store notifies the window after an answer and an event; the spec-lock watcher writes `spec-locked` to the project's sessions linked to the newly approved feature (once per approval, via the trigger). | T5 |
| src/main/projects/registry.ts | edited | `startLock` gets the project id as a fourth argument, so the watcher can write per-project events. | T5 |
| src/main/sessions/spec-locked.ts | created | The spec-locked trigger: reports a feature when an approval appears after a value already seen, once per approval. Pure, no Node or Electron import. | T5 |
| tests/unit/spec-locked-trigger.test.ts | created | Unit tests of the trigger: appends once, not on the first value, not again while approved, again after a change, a new feature, and no feature. | T5 |
| tests/unit/project-registry.test.ts | edited | The `startLock` expectations include the project id argument. | T5 |
| docs/specs/p5-chat-blocks/tasks.md | edited | Ticks T5 after its check passed. | T5 |
| src/renderer/workspace/Receipt.tsx | created | The receipt: a blue, amber or green pill with a check icon, text shown as plain text. | T6 |
| src/renderer/workspace/EventLine.tsx | created | The centred event line between two rules. | T6 |
| src/renderer/workspace/ProgressSteps.tsx | created | The progress list: done, refused and current (spinner while live) steps, and a plain "+n more" line. | T6 |
| src/renderer/workspace/QuestionCard.tsx | created | The question card: fieldset, legend, count, radios with the recommended option first, answered, typed and not-answered states. Formatted by Prettier. | T6 |
| src/renderer/workspace/Picker.tsx | created | The picker: search field filtering the labels, radio rows, Confirm enabled after a choice. Formatted by Prettier. | T6 |
| src/renderer/workspace/ChatBlocks.css | created | Token-only styles for the receipts, event lines, steps, question card and picker. | T6 |
| src/renderer/workspace/ChatView.tsx | edited | Rewritten to render each message's steps, text, card, click-answer receipt and event lines in file order, with the read-only and live disabling. | T6 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Handles the `step` run event, carries steps through the live state, passes items, openCard and the answer handler to the chat, and sets the Answer placeholder while a card is open. Formatted by Prettier. | T6 |
| src/renderer/workspace/MessageBox.tsx | edited | Optional `placeholder` prop (default `Message Claude`). | T6 |
| tests/unit/chat-blocks-render.test.ts | created | Renders the blocks to static markup: receipt tones and plain text, event line, steps, card and picker states, and the chat order and disabling. | T6 |
| docs/specs/p5-chat-blocks/changes.md | edited | Rows for T6. | T6 |
| tsconfig.node.json | edited | Excludes tests/unit/chat-blocks-render.test.ts, which imports .tsx components, from the Node program (its JSX and DOM types belong to the web program). | T6 |
| tsconfig.web.json | edited | Includes tests/unit/chat-blocks-render.test.ts, so its .tsx imports are type-checked with JSX and DOM. | T6 |
| docs/specs/p5-chat-blocks/tasks.md | edited | Ticks T6 after its build and screenshot check, T7 after the full e2e run, T8 after the docs check, and T9 after the full gate. | T6, T7, T8, T9 |
| tests/fixtures/chat/list-files.sse | created | The planner's first turn: a list_files tool call, so the reply has a progress step. | T7 |
| tests/fixtures/chat/ask-choice.sse | created | The planner's ask_user call with a two-option choice card, recommended second, index 1 of 2. | T7 |
| tests/fixtures/chat/ask-pick.sse | created | The planner's ask_user call with a three-item pick card. | T7 |
| tests/e2e/chat-blocks.spec.ts | created | Scenarios 1 to 6 of Design §9 on the local fake SSE server; scenario 4 seeds a session file with an older unanswered card; scenarios 1 and 5 save 1440×900 screenshots to test-results/chat-blocks/. | T7 |
| CHANGELOG.md | edited | An Unreleased entry for the chat blocks (D53). | T8 |
| docs/decisions.md | edited | D53: the ask_user tool, the answer line and the open card, the steps, the event lines, the renderer, and the not-in-this-decision list. | T8 |
| CLAUDE.md | edited | D1–D53 in the read-first list, and item 5 names D53 and the new files. | T8 |
| README.md | edited | The status names p5-chat-blocks (D53) and the decisions range is D1–D53. | T8 |
| docs/PRD.md | edited | F4's "Built so far" names the chat blocks and the rest is phase 6. | T8 |
| docs/workflow-engine.md | edited | The chat blocks paragraph (ask_user, the open card, the answer path, the steps, the event lines) and the file list. | T8 |
| docs/design-notes.md | edited | §6 "Built so far (p5-chat-blocks, D53)" under Chat blocks; §7 subsection with the built-so-far paragraph and the kept differences. | T8 |
| docs/agent-jobs.md | edited | The planner's tool row lists `ask_user`. | T8 |
| docs/phases/phase-05-progress.md | edited | The D53 decision line and the row 4 follow-ups; row 4's status stays pending until the merge. | T8 |
