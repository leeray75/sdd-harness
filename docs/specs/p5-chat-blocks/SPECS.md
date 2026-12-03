---
status: approved
ticket:
---

# p5-chat-blocks

## Problem

The planner chat (D52) answers in plain text. The planner asks its questions inside the reply, and the user answers by typing. Design-notes §6 draws structured chat blocks, and §7 step 3 has planning ask one question at a time with choices. None of these are built:

- click receipts;
- event lines;
- progress steps;
- question cards;
- pickers.

The phase's Definition of done needs "Planning questions appear as cards and answers drive the engine" and "No step in these screens needs a typed command".

## Goals

- **G1:** The planner asks through a new `ask_user` tool. A question card or a picker appears in the reply, and the user's click or typed answer starts the next planner run, which drives the planning (D53).
- **G2:** Click receipts, progress steps and event lines show in the chat as design-notes §6 draws them.
- **G3:** Every block is saved in the session file and restored on reopen. An unreachable project's sessions show the blocks read-only.
- **G4:** The answer to a card comes only from a user gesture in the app's window. The planner never answers its own question, and model text in a block is shown as plain text.

## Non-goals

- **Rows 5 and 6:**
  - the tracker, the real `read_ticket` and the ticket picker's list (`p5-tracker-read`);
  - the start screen (`p5-new-feature-flow`).
- **Phase 6:**
  - the documents pane, the Next bar and the stage stepper;
  - the approve buttons, and the amber and green receipts they produce;
  - stage-change events other than the two in Design §6;
  - moving Stop out of the message box.
- **Phase 8:** cost in $.
- **Not planned:**
  - the build card;
  - editing or retracting an answer;
  - answering a card that is not in the session's last assistant reply.

## Design

### 1. D53: questions, blocks and the session file

Record D53 in `docs/decisions.md`. Its content:

- **Outcome:**
  - The planner asks through the `ask_user` tool. A valid call ends the run as `asked`, and the reply is saved with its card. The answer is saved as an `answer` line and starts the next run, whose prompt is the answer.
  - Progress steps come from the run's tool calls and are saved on the reply.
  - Event lines are saved as `event` lines: "feature started", from the claim, and "spec locked", from the spec-lock watcher.
  - The session file gains the keys and lines of §2, and stays version 1.
- **Why:**
  - The runs already start from saved text history (D52), so an answer that starts a new run survives a restart. Stop and the run state stay as they are.
  - A pending tool result held in memory would be lost on a restart.
- **Alternatives not taken**, each with its reason:
  - **The run waits in memory** for the answer, as the tool result: lost on a restart, and the run holds a model stream open while the user thinks.
  - **Waits, then resumes after a restart:** two paths to build and test.
  - **Live-only progress steps:** a reopened session would lose them.
  - **The picker as a component only:** it would not be reachable in the app until rows 5 and 6.
  - **Feature start as the only event, or no events:** the "Spec locked" line is the one design-notes §6 names.
  - **An "Other" field on the card:** the design says free-text answers work through the message box.
  - **Any open card answerable:** answers would arrive out of order.
  - **No numbering:** the design shows "Question n of m".
- **Not in this decision:** each item of the Non-goals above.

### 2. The session file (amends D51 and D52)

The file stays version 1, because it has not shipped in a release. Every new key is optional and every new line kind is skipped by an older reader's rule ("unknown kind: skip and count"), so D51's limits are unchanged except as stated.

- **Assistant line keys.**
  - `steps`: an array of 1 to 31 objects `{ "text": string, "ok": boolean }`.
    - `text` is at most 160 characters.
    - `ok: false` marks a refused call.
    - Thirty steps at most, then one step `+<n> more`.
  - `ask`: the card, `{ "id", "kind": "choice" | "pick", "question", "options": [{ "label", "detail"? }], "recommended"?, "index"?, "total"? }`.
    - `id` is a session-unique id made by main, matching the session-id pattern.
    - `question` is at most 500 characters.
    - `label` is at most 120 characters, and `detail` at most 200.
    - `recommended` is an option index.
    - `index` and `total` are integers with 1 ≤ index ≤ total ≤ 20, and are kept only as a pair.
    - A `choice` card has 2 to 4 options. A `pick` card has 1 to 50.
    - An `ask` with bad fields makes the whole line skipped and counted, like any bad line.
  - A reply line with `ask` never has `status`: a run that is stopped or fails saves no card.
- **`answer` line.**
  - The shape is `{ "kind": "answer", "card", "at" }` plus exactly one of:
    - `"choice": <option index>`, for a click;
    - `"message": <message id>`, for a typed answer. The message is a normal user line written before it.
  - An answer to a card id that is not in the file, a second answer to the same card, or an index out of range is skipped and counted.
- **`event` line.**
  - The shape is `{ "kind": "event", "event": "feature-started" | "spec-locked", "feature", "at" }`. `feature` is a valid feature slug.
- **Limits.** Answer and event lines count toward the 4 MB limit, not the 2,000-message limit.
- **The view.** The session view gives the renderer, in file order, the messages, answers and events. It also gives `openCard`: the card id of the session's last assistant line when that line has an `ask` and no answer, else null.

### 3. Shared contract

- **`src/shared/tools.ts`.**
  - Add `ask_user` to `TOOL_NAMES`, with its spec and `checkAskUserArgs`.
  - Its arguments:
    - `kind`: `choice` or `pick`;
    - `question`;
    - `options`: an array of strings, the labels;
    - `details`: optional, an array of strings, the same length as `options`;
    - `recommended`: optional, an integer index;
    - `index` and `total`: optional integers.
  - Caps and counts are as §2. The check gives fixed reasons that never echo a value.
  - Extend `JsonSchemaProperty` with `{ type: 'integer', description, minimum, maximum }` for the integer fields.
  - The description says the call shows the user a question, ends the reply, and that the answer arrives as the next message.
- **`src/shared/jobs.ts`.** Add `ask_user` to `BASE_TOOLS.planner` only.
- **`src/shared/chat-sessions.ts`.**
  - The parsers and types for the keys and lines of §2.
  - `openCardOf`.
  - The history text of a card: the reply text, then a blank line, then `Question: <question>`, then one line per option `<n>. <label>`, with ` (recommended)` on the recommended one.
  - The answer prompt: `Answer to "<question>": <label>`.
  - A `parseAnswerRequest` for `{ project, session, card, choice }`, with exactly those keys.
- **`src/shared/chat-run.ts`.**
  - The step texts: `Read <path>`, `Listed <path>`, `Searched the project`, `Wrote <path>`, `Edited <path>`, `Read the ticket`, and for a refused call `Couldn't read <path>`, `Couldn't write <path>` and so on.
    - The path is the call's own path argument, cut to 120 characters with `…`.
    - A call with no usable path uses `the project`.
  - The step event `{ session, run, kind: 'step', step: { text, ok } }`.
  - `RunState` gains `steps`.
  - The answer refusals:
    - `notOpen`: "This question can no longer be answered.";
    - `badChoice`: "That choice is not one of the options.";
    - plus the existing `running`, `noModel` and read-only reasons.
  - The event texts:
    - "Started the feature <slug>";
    - "Spec locked · code changes are now allowed".

### 4. Loop and job runner

- **`src/agent/loop.ts`.**
  - After a reply's tool calls have run, if any call was `ask_user` and its outcome was `ok`, the loop makes no further request. It returns `stopped: 'asked'` with `asked: <the parsed arguments of the first such call>`.
  - A second `ask_user` call in the same reply gets the tool error `only one question per reply`, and is not run.
  - All other calls in the reply run as before, in order.
  - Turn-limit behaviour is unchanged. An `ask_user` call in the last allowed reply is not run, as today.
- **The `ask_user` runner** (`src/main/agent/host.ts` `makeToolRunner`).
  - It touches no file and returns `ok` with the output `asked`.
  - The gate checks it like any tool: its arguments go through `checkAskUserArgs`, and the policy table allows it for the planner only.
  - `rule-event.ts` gives it the default target `-`, so nothing from the question is logged (AC11). (Revised in revision 1.)
- **`src/main/workflow/job-runner.ts`.**
  - The planner result may be `stopped: 'asked'` with `asked`.
  - A new `onToolCall({ tool, path, allowed })` callback is called after each gate decision. `path` is the call's own path argument, or null. A refused call is reported with `allowed: false`.
  - `ask_user` is not reported as a step.
- **`src/agent/jobs/planner.ts`.** The first ground rule becomes:
  - "Ask a question only where the answer changes the plan. Ask it with ask_user, one question per reply, with two to four choices and your recommendation first."
  - "Use kind pick to let the user choose one item from a list."
  - "Never answer your own question; wait for the user's answer, which arrives as the next message."

### 5. Runs: `src/main/chat/runs.ts`

- **Steps.**
  - Each `onToolCall` of a run adds a step and pushes a `step` event.
  - The run state includes the steps so far, so a renderer reload shows them.
  - The saved reply carries `steps` when there is at least one: the first 30, then `+<n> more`.
- **Ending on a question.**
  - On `stopped: 'asked'`, main checks the `asked` arguments again with `checkAskUserArgs` and makes the card's id.
  - The reply is saved with its text (empty allowed), steps and `ask`.
  - No token or stopped status changes; `tokens` is kept as for an answered run.
  - An `asked` result whose arguments fail the second check is saved as an answered reply with no card.
- **Answering.** `answer(project, session, card, choice)`:
  - It is refused, before any write, when:
    - there is no model;
    - the session has a run;
    - the project is unreachable or unknown;
    - the card is not the session's `openCard` (`notOpen`);
    - the choice is out of range (`badChoice`).
  - Otherwise it saves the `answer` line and starts a run.
    - The prompt is the answer prompt of §3.
    - The history is built as today from the saved messages. A replied card adds its history text to that assistant message.
    - An answered card adds its answer prompt as a user message after it.
- **A typed answer.**
  - When the user sends a message while the session has an `openCard`, the store writes the user line, then an `answer` line with `message`.
  - The run's prompt is the typed text.
- **Feature started.**
  - When the claim links a session (D52), the run appends a `feature-started` event for that slug after the link line.
- **Untrusted text.** Paths, labels and questions are never logged. A refused `ask_user` logs only the fixed rule event.

### 6. The store and the spec-locked event

- **`src/main/sessions/store.ts`.**
  - `appendAssistant` takes optional `steps` and `ask`.
  - New `answer(project, session, answer)` and `event(project, session, event)` appends, on the existing serialized queue, with the checks of §2.
  - `send` takes an optional `answersCard` id and writes the answer line after the user line.
  - Loading reads the new lines and builds the view's `openCard`.
- **The spec-locked event (`src/main/index.ts`).**
  - The spec-lock watcher's `onChange` for a project now also does this: when the value's `approval` becomes `approved` for a non-null feature, it appends a `spec-locked` event for that feature to each session of the project linked to that feature, and pushes `sessionsChanged`.
  - The watcher runs once per project root; pass the project id through the registry's `startLock` as needed.
  - **Once per approval:** it is not appended again while the approval stays `approved`. An approval that goes away (`changed` or `none`) and comes back appends a new one.
  - **Limit:** the watcher follows the project's current feature only (D36). A session linked to another feature gets no spec-locked line until that feature is current. Record this in the docs.

### 7. Main wiring and IPC

- **`src/shared/bridge.ts` and the preload.**
  - A `sessions.answer({ project, session, card, choice })` call, answered from the main window only, with the same sender check as the other session calls.
  - The `chatRun` event union gains `step`.
  - The view type gains the answers, events and `openCard`.
- **`src/main/index.ts`.**
  - The `answer` handler, and `send` passing `answersCard` when the session has an open card.
  - `sessionsChanged` after an answer, an event or an asked reply.
- There is no agent tool or IPC path by which the planner answers a card. `ask_user` only shows one.

### 8. The renderer

New components in `src/renderer/workspace/`, used by `ChatView`, in tokens only (design-notes §2, no new hex value), matching the chat area of `Main.dc.html` and `Flow1Start.dc.html` at 1440×900:

- **`Receipt`.**
  - A right-aligned pill with a check icon, from design-notes §6.
  - The text is the chosen label (choice), `Picked <label>` (pick), or none for a typed answer, since the user's own bubble shows it.
  - The tone is blue. The amber and green variants exist as props and are covered by a test, but nothing in this subtask uses them.
- **`EventLine`.** Centred text between two rules, with an icon, and the fixed texts of §3.
- **`ProgressSteps`.**
  - Rows at the top of a reply: check (done), spinner (current, live only), or a muted cross for `ok: false`.
  - Saved steps show checks and crosses. `+<n> more` is plain text.
- **`QuestionCard`.**
  - A blue-outlined `fieldset` with a `legend` (the question) and "Question n of m" when present.
  - Radio inputs, one per option, with its detail line and a "Recommended" mark. The recommended option is first.
  - **Open card:** a click on an option answers it right away (the receipt replaces the need for a confirm button, as design-notes §6 has no confirm on a question card).
  - **Answered card:** the chosen option is checked and every input is disabled. A typed answer shows "Answered in your own words".
  - **Not answerable:** an older unanswered card shows "Not answered" with its inputs disabled.
- **`Picker`.**
  - A labelled search `input` that filters by label, case-insensitive.
  - Radio rows, and one Confirm button that is disabled until a row is chosen.
  - When answered, the chosen row is checked and everything is disabled.
- **States.**
  - While a run is going, the open card's inputs are disabled.
  - In a read-only session (unreachable project), every input and button in every block is disabled, with the existing read-only reason.
  - The message box's placeholder becomes "Answer the question, or type your own" while a card is open.
- **Plain text.** Every model-given string is rendered as text content, never as HTML or a link.
- **Accessibility.**
  - Real `fieldset`, `legend`, `input type="radio"`, `label` and `button` elements.
  - The focus ring of design-notes §9.
  - The steps are a list, and the live step has `aria-busy`.

### 9. Tests

- **Unit tests:**
  - `checkAskUserArgs`: counts, caps, `recommended` and the index/total pair, and fixed reasons with no echo.
  - The loop: an `asked` stop; a second `ask_user` refused; other calls still run; the last-turn rule.
  - The job runner: `onToolCall` for allowed and refused calls; `asked` passes through.
  - Session lines: parsers for `steps`, `ask`, `answer` and `event`; bad lines skipped and counted; `openCardOf`; the history and answer-prompt texts.
  - The store: an asked reply, a click answer, a typed answer, an event; the refusals of §5; a reload restores all of it.
  - Runs: the steps are saved and capped at 30; an answer starts a run with the answer prompt and history; refusals; feature-started on claim.
  - The spec-locked trigger: approved appends once; a repeat does not; changed then approved appends again; only linked sessions.
  - The renderer's plain-text rule: a label with `<b>` markup shows as text (in a unit test of the component or in the e2e).
- **e2e** (`tests/e2e/chat-blocks.spec.ts`, the fake SSE server only, with new fixtures under `tests/fixtures/chat/`):
  1. A message leads to a reply with progress steps and a choice card, "Question 1 of 2", recommended first. Clicking an option shows the receipt, and the next run's request carries the answer prompt (checked on the fake server's received body).
  2. A typed answer to an open card shows "Answered in your own words", and the request carries the typed text.
  3. A pick card: search filters the rows, Confirm sends, and the `Picked <label>` receipt shows.
  4. A restart shows the steps, the answered cards and the receipts. An older unanswered card shows "Not answered".
  5. The feature-started event line shows after the planner's first plan write (reusing `write-plan.sse`).
  6. An unreachable project's session shows the blocks with every input disabled.

### 10. Docs (in the build, on the feature branch)

- `CHANGELOG.md`: an Unreleased entry.
- `docs/decisions.md`: D53.
- `CLAUDE.md`: D1–D53, and the read-first item 5's chat sections naming D53 and the new files.
- `README.md`: the status and the decisions range.
- `docs/PRD.md`: F4 "built so far".
- `docs/workflow-engine.md`: "Chat sessions" and the chat run (the new lines, `ask_user`, the steps, the answer path, the spec-locked event and its limit). Also the tool registry's list, which is now eight tools.
- `docs/design-notes.md`: §6 and §7 "Built so far (p5-chat-blocks, D53)", and the kept differences, including that a question card has no confirm button and the amber and green receipts are unused until phase 6.
- `docs/agent-tools.md` or the tool docs that list the seven tools, if such a list exists: add `ask_user`.
- `docs/workflow.md` and the phase doc, if stale.
- The progress file's D53 line and row 4 follow-ups.

## Acceptance criteria

- **AC1:** D53 is recorded in `docs/decisions.md` with the outcome, why, the alternatives not taken and what it leaves out.
- **AC2:** The planner has an `ask_user` tool, and no other job does. It is checked by the gate. Its arguments are checked with fixed reasons. A valid call ends the run as `asked`, and a second call in the same reply is refused.
- **AC3:** A reply that asks is saved with its card. The card shows as a blue-outlined fieldset with its question, "Question n of m" when given, and its options with the recommended one first and marked.
- **AC4:** Clicking an option of the open card saves an answer line, shows a blue receipt, and starts a run whose prompt is `Answer to "<question>": <label>`. The answer is accepted only through the main-window `sessions.answer` call. It is refused, with no write, while a run is going, with no model, on an unreachable project, for a card that is not open, or for an out-of-range choice.
- **AC5:** While a card is open, a typed message answers it. The card shows "Answered in your own words", and the run's prompt is the typed text. Only the last reply's card is answerable; older unanswered cards show "Not answered" and are disabled.
- **AC6:** A `pick` card shows a search field that filters, radio rows and one Confirm button. Confirm answers it, and the receipt reads `Picked <label>`.
- **AC7:** Progress steps show live while a reply runs (spinner, then check), and are saved on the reply: fixed texts, refused calls marked, at most 30 plus `+<n> more`. A reopened session shows them.
- **AC8:** The event lines "Started the feature <slug>" (on the claim) and "Spec locked · code changes are now allowed" (once per approval, for sessions linked to the approved feature) are saved and shown.
- **AC9:** The session file keeps version 1. The new keys and lines parse as §2, and bad ones are skipped and counted. A restart restores every block, the open card and the answers.
- **AC10:** An unreachable project's session shows every block, with every input and button disabled.
- **AC11:** Model-given text in blocks renders as plain text. No path, label or question is logged. No agent tool or IPC path lets the planner answer a card.
- **AC12:** The blocks use tokens only, with real form elements and the focus ring. A built-app screenshot at 1440×900 is compared with the chat area of `Main.dc.html` and `Flow1Start.dc.html`, and the kept differences are recorded in design-notes.
- **AC13:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass, and `env-boundary` holds.
- **AC14:** Every doc of Design §10 is updated in the same change.

## Open questions

- None. Settled with the user in planning (2026-12-02):
  - the answer ends the run;
  - the steps are saved;
  - pick lists come from `ask_user`;
  - the two event lines;
  - a typed answer answers the open card;
  - only the latest card is open;
  - the numbering is optional.
- 2026-12-03, revision 1: the rule event of an `ask_user` call uses the default target `-`, not the text `question`. Design §4 said `question`, while §5 and AC11 log nothing from the question. The user chose `-`, which is what was built. The other option, the fixed word `question`, was not taken.
