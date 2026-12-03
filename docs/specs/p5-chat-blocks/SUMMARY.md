# Summary Report: p5-chat-blocks

Ticket: none   Date: 2026-12-03
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The planner now asks through a new planner-only `ask_user` tool (D53). A valid call ends the run as `asked`, and the reply is saved with a question card (`choice`, 2–4 options) or a picker (`pick`, up to 50 items).

- **Answering.** A click on the open card goes to main through `sessions.answer`, from the main window only, and every refusal happens before any write. A message typed while a card is open also answers it. Either way an `answer` line is saved and the next planner run starts, with `Answer to "<question>": <label>` as its prompt for a click.
- **The new blocks.**
  - **Click receipts.**
  - **Progress steps:** live, then saved on the reply, at most 30 plus `+<n> more`.
  - **Event lines:** "Started the feature <slug>" on the claim, and "Spec locked · code changes are now allowed" once per approval.
- **Saved and restored.** Every block is saved in the session file, which stays version 1, and restored on reopen. An unreachable project's sessions show the blocks read-only.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/tools.ts | edited | `ask_user`, its schema and `checkAskUserArgs`, and the integer schema property | T1 |
| src/shared/jobs.ts | edited | `ask_user` in `BASE_TOOLS.planner` only | T1 |
| src/shared/chat-sessions.ts | edited | Step, card, answer and event types and parsers, `openCardOf`, the history and answer-prompt texts, `parseAnswerRequest`, and the view's `items` and `openCard` | T1 |
| src/shared/chat-run.ts | edited | Step texts and event, `RunState.steps`, the `notOpen` and `badChoice` refusals, the event texts | T1 |
| src/agent/loop.ts | edited | The `asked` stop and the one-question rule | T2 |
| src/agent/jobs/planner.ts | edited | The ground rule: ask with ask_user, one per reply, never answer your own question | T2 |
| src/main/agent/host.ts | edited | The `ask_user` runner: checks the arguments, touches no file | T2 |
| src/main/workflow/job-runner.ts | edited | `onToolCall` for steps, and the `asked` result | T2 |
| src/main/sessions/store.ts | edited | Steps and card on replies, the `answer` and `event` appends, `send` with `answersCard`, loading and skipping, `openCard` | T1, T3 |
| src/main/chat/runs.ts | edited | Live and saved steps, the asked end, `answer()`, the typed-answer history, feature-started on claim | T1, T4 |
| src/main/sessions/spec-locked.ts | created | The pure spec-locked trigger, once per approval | T5 |
| src/main/index.ts | edited | The `sessionsAnswer` handler, `send` with the open card, and the spec-locked append to linked sessions | T5 |
| src/main/projects/registry.ts | edited | `startLock` gets the project id | T5 |
| src/shared/bridge.ts | edited | The `sessionsAnswer` channel and `sessions.answer` | T5 |
| src/preload/index.ts | edited | Exposes `sessions.answer` | T5 |
| src/renderer/workspace/Receipt.tsx | created | The receipt pill: blue, with amber and green as props | T6 |
| src/renderer/workspace/EventLine.tsx | created | The centred event line | T6 |
| src/renderer/workspace/ProgressSteps.tsx | created | The progress list | T6 |
| src/renderer/workspace/QuestionCard.tsx | created | The question card, in its open, answered, typed and not-answered states | T6 |
| src/renderer/workspace/Picker.tsx | created | The picker, with search, radios and Confirm | T6 |
| src/renderer/workspace/ChatBlocks.css | created | Token-only block styles | T6 |
| src/renderer/workspace/ChatView.tsx | edited | Renders the blocks in file order, with the read-only and live disabling | T6 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Step events, items and openCard, the answer handler, and the Answer placeholder | T1, T6 |
| src/renderer/workspace/MessageBox.tsx | edited | An optional `placeholder` prop | T6 |
| tsconfig.node.json | edited | Excludes the JSX render test from the Node program | T6 |
| tsconfig.web.json | edited | Includes the JSX render test in the web program | T6 |
| tests/unit/tools-ask-user.test.ts | created | `checkAskUserArgs` | T1 |
| tests/unit/chat-sessions-blocks.test.ts | created | The parsers, `openCardOf` and the texts | T1 |
| tests/unit/chat-run-blocks.test.ts | created | The step and event texts and the refusals | T1 |
| tests/unit/loop-ask-user.test.ts | created | The asked stop and the one-question rule | T2 |
| tests/unit/job-runner-ask.test.ts | created | `onToolCall` and the asked result | T2 |
| tests/unit/host-ask-user.test.ts | created | The ask_user runner | T2 |
| tests/unit/spec-locked-trigger.test.ts | created | The spec-locked trigger | T5 |
| tests/unit/chat-blocks-render.test.ts | created | Block markup, plain text, states and disabling | T6 |
| tests/unit/tool-registry.test.ts | edited | Eight tools, integer properties | T1 |
| tests/unit/jobs-table.test.ts | edited | The planner set | T1 |
| tests/unit/jobs-tools.test.ts | edited | The planner tools | T1 |
| tests/unit/policy-gate.test.ts | edited | The ask_user sample | T1 |
| tests/unit/policy-table.test.ts | edited | The planner set | T1 |
| tests/unit/chat-run.test.ts | edited | The new reasons | T1 |
| tests/unit/chat-runs.test.ts | edited | The D53 runs | T1, T4 |
| tests/unit/jobs-prompts.test.ts | edited | The planner rule text | T2 |
| tests/unit/tool-reachability.test.ts | edited | ask_user for the planner only | T2 |
| tests/unit/session-store.test.ts | edited | The D53 store | T3 |
| tests/unit/project-registry.test.ts | edited | The `startLock` project id | T5 |
| tests/fixtures/chat/list-files.sse | created | A step-producing turn | T7 |
| tests/fixtures/chat/ask-choice.sse | created | A choice card | T7 |
| tests/fixtures/chat/ask-pick.sse | created | A pick card | T7 |
| tests/e2e/chat-blocks.spec.ts | created | Scenarios 1–6, on the fake SSE server | T7 |
| CHANGELOG.md | edited | The Unreleased entry | T8 |
| docs/decisions.md | edited | D53 | T8 |
| CLAUDE.md | edited | D1–D53 and item 5 | T8 |
| README.md | edited | Status and the decisions range | T8 |
| docs/PRD.md | edited | F4 built so far | T8 |
| docs/workflow-engine.md | edited | Chat blocks and the file list | T8 |
| docs/design-notes.md | edited | §6 and §7 built so far, and the kept differences | T8 |
| docs/agent-jobs.md | edited | The planner's tools include `ask_user` | T8 |
| docs/phases/phase-05-progress.md | edited | The D53 line and row 4 follow-ups | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p5-chat-blocks/PLAN.md | created | The approved plan | - |
| docs/specs/p5-chat-blocks/SPECS.md | created | The approved spec, revision 1 | - |
| docs/specs/p5-chat-blocks/SUBTASK.md | created | The child-ticket draft (tracker skipped) | - |
| docs/specs/p5-chat-blocks/tasks.md | created | The tasks, all ticked | all |
| docs/specs/p5-chat-blocks/build-ledger.md | created | The build ledger | - |
| docs/specs/p5-chat-blocks/changes.md | created | The implementor's change rows | all |
| docs/specs/p5-chat-blocks/SUMMARY.md | created | This report | - |

Git and `changes.md` agree on every file. `bash.exe.stackdump` is a stray untracked file and is not committed.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | D53 in docs/decisions.md |
| AC2 | Met | tools-ask-user, loop-ask-user, host-ask-user and policy tests; reviewer confirmed |
| AC3 | Met | chat-blocks-render test; e2e scenario 1 |
| AC4 | Met | chat-runs and session-store refusal tests; the handler asserts the trusted sender; e2e scenario 1 |
| AC5 | Met | store and runs typed-answer tests; e2e scenarios 2 and 4 |
| AC6 | Met | render test; e2e scenario 3 |
| AC7 | Met | runs test (cap of 30); e2e scenarios 1 and 4 |
| AC8 | Met | spec-locked trigger tests; claim test; e2e scenario 5 |
| AC9 | Met | parser and load-skip tests; e2e scenario 4 (restart) |
| AC10 | Met | render test; e2e scenario 6 |
| AC11 | Met | plain-text render test; rule-event target `-` (revision 1); reviewer found no logging of a question, label or path |
| AC12 | Met, with a runtime check | Tokens only, with no hex. Screenshots at 1440×900 were saved by the e2e and compared by eye with Flow1Start.png, not pixel by pixel. The kept differences are in design-notes. |
| AC13 | Met | typecheck, lint, format:check, test (2607 passed) and e2e (46 passed, 2 skipped) all exit 0 |
| AC14 | Met | Every doc of Design §10 is in the diff. docs/workflow.md and the phase doc were checked and are not stale. |

## Needs a runtime check

- **A real model:** a real model calling `ask_user` through the dev spike address. The e2e uses the fake server only.
- **The design:** a visual comparison of the chat blocks with `Main.dc.html` and `Flow1Start.dc.html` at 1440×900, from `test-results/chat-blocks/`.
- **Keyboard:** the focus ring and the tab order on the radios inside a disabled fieldset, and the look of an answered card's checked radio.
- **The spec-locked line:** it follows the project's current feature only (D36). An approval already on disk when the app starts adds no line.

## Review ledger

### Revision 1, round 1 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

## Spec revisions

- **Revision 1 (2026-12-03).**
  - **The conflict:** Design §4 said the `ask_user` rule-event target is `question`, but §5 and AC11 log nothing from the question. The implementor raised it.
  - **The decision:** the user chose to revise the spec, with the default target `-`, which is what was built.
  - **Re-approval:** `/sdd:approve`. The build resumed with the same instances.

## Rejected findings

None.

## Open issues

None.

## Git state

Branch feature/p5-chat-blocks. Approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, then check CI. Or request changes, or not yet.
