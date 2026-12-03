# Plan: p5-chat-blocks

Ticket: none (vibe planning; Phase 5 row 4)
Status: approved
Date: 2026-12-02

## Objective

The planner chat (D52) answers in plain text: it asks its questions inside the reply, and the user answers by typing. This subtask adds the chat's structured blocks from design-notes §6 "Chat blocks":

- click receipts;
- event lines;
- progress steps;
- question cards;
- pickers.

The main change is that planning now asks through question cards. The planner raises a question with a tool, and the user's click or typed answer drives the next step of the planning. Every block is saved in the session file and restored on reopen. An unreachable project's sessions show the blocks read-only. The design is recorded as D53.

## Scope

- **In:**
  - **The `ask_user` tool (D53).**
    - **Who has it.** A new planner-only tool in the registry (`src/shared/tools.ts`, `BASE_TOOLS.planner`). It is checked by the gate like every other call (D1, D4).
    - **Its arguments.**
      - `kind`: `choice` or `pick`.
      - `question`: the question text.
      - `options`: the list to choose from.
        - For `choice`, 2 to 4 options, each with a label and an optional one-line consequence. At most one is marked recommended, and it is shown first.
        - For `pick`, 1 to 50 items, each with a label and an optional detail line.
      - `index` and `total`, both optional, for "Question n of m".
      - Each text has a length cap. Bad arguments go back to the model as a tool error, and no card is made.
    - **The call ends the run (D53).** When the model calls `ask_user` and the arguments pass the check:
      - the loop makes no further model request;
      - the run ends as `asked`;
      - the reply is saved with its text so far and the card.
      - Any other tool call in the same reply runs first. More than one `ask_user` call in one reply: the first is kept, and the rest get a tool error.
    - **The planner's prompt** (`src/agent/jobs/planner.ts`) changes from "put each question in your reply" to "ask with `ask_user`, one question at a time, recommended option first", and gains "never answer your own question".
  - **Answering a card.**
    - **Only the session's last assistant reply** can hold an open card. Older unanswered cards show read-only as "Not answered".
    - **A click.** A click on a choice, or a pick with Confirm, is a new call to main, `sessions.answer`, carrying the card id and the option index. Main accepts it only from the app's own window:
      - it checks that the card is the session's open card and the index is in range;
      - it saves the answer as a receipt line;
      - it starts the next run, whose prompt is the answer in fixed words ("Answer to '<question>': <option label>").
    - **Typed text.** While a card is open, a message typed in the box answers the card. The card shows "Answered in your own words", and the message is the next run's prompt, as a normal user message.
    - **Refused answers.** An answer while a run is going, with no model, on an unreachable project, or to a card that is not open is refused before any write, with a fixed reason.
    - The planner never sees a choice it did not offer. An answer only ever comes from a user gesture: there is no agent tool that answers.
  - **Click receipts.**
    - A right-aligned pill with a check, from design-notes §6: "Picked <label>" for a pick, the option label for a choice.
    - Blue, because these are not human-only gates. The amber and green tones are built as variants for phase 6's approvals, but nothing produces them yet.
    - The answered card shows the chosen option as selected and its radios disabled.
  - **Progress steps (D53, saved).**
    - **What they are.** The run derives one step per tool call, with fixed texts and no tool output:
      - "Read <path>";
      - "Listed <path>";
      - "Searched the project";
      - "Wrote <file>";
      - "Edited <file>";
      - "Read the ticket";
      - and, for a call the gate refused, "Couldn't <verb> <path>".
    - **Live.** Steps stream to the window as `chatRun` events. The current step shows a spinner, and finished steps a check.
    - **Saved.** They are saved on the assistant line as a `steps` list, capped at 30 with a "+n more" step after that. A reopened session shows them at the top of the reply.
  - **Event lines (D53).**
    - **The block.** Centred text between two rules, with an icon, saved as an `event` line in the session.
    - **Two producers in this subtask:**
      - "Started the feature <slug>", when the claim links the session (D52);
      - "Spec locked · code changes are now allowed", when the spec-lock watcher (`src/main/workflow/spec-watch.ts`) reports a feature turning approved. It is added to each session linked to that feature, once per approval.
    - The texts are fixed, and no state id is shown.
  - **Pickers.** A search field plus radio rows and one Confirm button, inside the reply (design-notes §6). The search filters by label. Rows are real radio inputs. The planner can offer files or folders now; `p5-tracker-read` reuses it for tickets.
  - **The session file (amends D51 and D52).** New optional keys and line kinds, still file version 1:
    - an assistant line may carry `steps` and `ask` (the card: id, kind, question, options, index and total);
    - an `answer` line: `{"kind":"answer","card","choice" | "typed","at"}`;
    - an `event` line: `{"kind":"event","event":"feature-started" | "spec-locked","feature","at"}`.
    - Bad lines are skipped and counted, as D51 does. Answer and event lines count toward the 4 MB limit, not the 2,000-message limit.
    - **History.** A card is sent to the next run as text: the question and its options. An answer goes as the user's prompt. Event lines are not sent.
  - **Read-only.** An unreachable project's sessions show every block, with the cards' inputs and Confirm disabled.
  - **Untrusted text.** Question, option and item text comes from the model, which may have read ticket, doc or web text. It is rendered as plain text, never HTML or markdown links, and it is capped in length.
  - **Tests.**
    - Unit tests: the tool's argument check, the loop's `asked` stop, the line parsers, the answer rules, the step texts and the event triggers.
    - An e2e on the fake SSE server (`tests/support/fake-sse-server.ts`), never a network model:
      - a choice card is answered by a click, and the next run receives the answer;
      - a typed answer;
      - a pick;
      - a restart shows the answered card and the receipt;
      - the read-only project.
  - **Docs task:**
    - `CHANGELOG.md`;
    - D53 in `docs/decisions.md`;
    - `CLAUDE.md` (D range and read-first item 5);
    - `README.md`;
    - PRD F4 "built so far";
    - `docs/workflow-engine.md` (chat sessions and chat run);
    - design-notes §6 and §7 "Built so far", and the kept differences;
    - the phase doc and the progress file's follow-ups, if stale.
- **Out:**
  - **Rows 5 and 6:** the tracker, the real `read_ticket` and the ticket picker's list (`p5-tracker-read`); the start screen (`p5-new-feature-flow`).
  - **Phase 6:**
    - the documents pane, the Next bar and the stage stepper;
    - the approve buttons, and the amber and green receipts they produce;
    - stage-change events other than the two above;
    - moving Stop.
  - **Phase 8:** cost in $.
  - **Not planned:**
    - the build card (design-notes §6), which belongs with the build view;
    - editing or retracting an answer once given.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| How a card's answer gets back to the planner | `ask_user` ends the run (`asked`); the answer is saved as a receipt and starts the next run as its prompt | The run waits in memory for the answer as the tool result (lost on restart); waits, then resumes from the saved card after a restart (two paths) |
| Progress steps | Derived from tool calls, fixed texts, saved on the assistant line as `steps` | Live only, dropped when the reply ends |
| Where a picker's list comes from | The planner's `ask_user` with kind `pick` (up to 50 items) | The component only, with nothing producing a list until rows 5 and 6 |
| Event lines produced | "Started the feature" (link) and "Spec locked" (watcher) | Feature start only; the block only |
| Typing while a card is open | The typed message answers the card, and the card shows "Answered in your own words" | An "Other" field on the card, with the message box staying a normal message |
| Older open cards | Only the last reply's card can be answered; older ones show "Not answered" | Any unanswered card can be answered |
| "Question n of m" | Optional `index` and `total`, shown when 1 ≤ n ≤ m ≤ 20 | No numbering |
| Slug, repo, branch | `p5-chat-blocks`, this repo, `feature/p5-chat-blocks` from `main` | (defaults) |

## Approach

1. **Shared contract:**
   - add `ask_user` to `src/shared/tools.ts`, with its argument check and caps, and to `BASE_TOOLS.planner` in `src/shared/jobs.ts`;
   - in `src/shared/chat-sessions.ts`: the new keys and line kinds, their parsers, the open-card rule and the history text of a card;
   - in `src/shared/chat-run.ts`: the step texts, the `asked` end, the step events and the answer reasons.
2. **Loop and runner:**
   - `src/agent/loop.ts` stops after a reply whose valid `ask_user` call is found, and returns the call. The tool handler for `ask_user` in main only validates; it touches no file.
   - `src/main/workflow/job-runner.ts` passes the result through and reports each tool call (name, path, allowed) for the steps.
3. **Store:** in `src/main/sessions/store.ts`, `appendAssistant` takes `steps` and `ask`, plus new `answer` and `event` appends on the existing serialized queue, and loading the new lines.
4. **Runs:** in `src/main/chat/runs.ts`:
   - the step events, the saved steps and card, and the `answer` start;
   - the "Started the feature" event on claim;
   - the prompt and history of an answer.
5. **Main wiring:**
   - `sessions.answer` in `src/shared/bridge.ts`, the preload and `src/main/index.ts`, accepted from the main window only;
   - a send while a card is open is recorded as a typed answer;
   - the watcher's `onChange` in `src/main/index.ts` appends "Spec locked" to the linked sessions and pushes `sessionsChanged`.
6. **Renderer:** in `src/renderer/workspace/`, new block components (`Receipt`, `EventLine`, `ProgressSteps`, `QuestionCard`, `Picker`) in `ChatView`, with tokens only, real radio and button elements, and the read-only state. Match the chat area of `Main.dc.html` and `Flow1Start.dc.html` at 1440×900.
7. **Tests:** unit tests and the e2e as in Scope. Then the docs task.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| Each user message starts a new planner run, with saved text-only history and no tool turns | `src/main/chat/runs.ts:34` (`HISTORY_LIMIT`), `:119` `historyOf`, `:300` |
| The loop stops on a reply with no tool call and runs calls in between turns; a new stop reason fits there | `src/agent/loop.ts` `runAgentLoop` |
| The planner's tools come from `BASE_TOOLS.planner`, with no question tool today | `src/shared/jobs.ts:26`; `src/shared/tools.ts:13` `TOOL_NAMES` |
| The planner prompt asks questions in reply text today | `src/agent/jobs/planner.ts` ground rules |
| Session lines are `message` and `link`; the parser skips other kinds | `src/shared/chat-sessions.ts:332`, `:370` |
| The spec-lock watcher reports the feature and its approval on change | `src/main/workflow/spec-watch.ts:15` `SpecLockValue`, `:28` `onChange`; started in `src/main/index.ts:567` |
| The chat blocks' design is specified | design-notes §6 "Chat blocks", §7 Workspace step 3 |
| The e2e has a local fake OpenAI-format SSE server | `tests/support/fake-sse-server.ts` (D52) |

## Risks

- **Models may ignore the tool and keep asking in text.** The prompt change and a fixture with an `ask_user` call cover the path. A real-model check is in "Needs a runtime check", as in row 3.
- **The spec-lock watcher follows the project's current feature, not every feature.** A session whose feature is not the current one may miss its "Spec locked" line. Unit-test the trigger, and record the limit if it holds.
- **The file grows.** Steps and cards make lines larger. The 30-step cap and the text caps bound it, and the 4 MB limit still applies.
- **A card's text could be large or hostile.** Caps and plain-text rendering only. Test with markup in an option label.

## Open questions

None.
