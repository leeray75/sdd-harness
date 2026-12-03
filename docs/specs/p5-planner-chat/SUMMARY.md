# Summary Report: p5-planner-chat

Ticket: none   Date: 2026-12-02
Outcome: Clean (review). Tasks T6, T7 and T9 are open pending CI; see Open issues.
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

Each message sent in the Workspace chat now runs the planner in the main process (D39, D52).

- **Streaming:** the reply streams into an assistant card with the "writing…" pill. It is saved once when it ends, with its token count, and shows "<n> tokens" beside Copy.
- **Stop:** while a reply is written, Send becomes Stop. Stop aborts the run through a signal that reaches the provider, and saves the partial text as Stopped.
- **The model (D52):** an unpackaged run uses the dev spike config as the chat's model. A packaged run, or one with no usable config, shows the "No providers" banner and refuses a send in main.
- **Planner writes:** every planner tool call goes through the gate. A chat-only session is linked to the feature whose new `docs/specs/<slug>/` folder its planner creates, through a serialized claim.
- **Failures:** provider, loop and turn-limit failures, and a project going unreachable, save fixed texts. No key, address or body appears in a log, push or saved line.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/chat-run.ts | created | The chat run contract: reasons, texts, CLAIM_REASON, event, state and model types, parsers, tokensText, errorTextOf | T1 |
| src/shared/chat-sessions.ts | edited | The optional `tokens` and `status` keys, the link line parser, and linkedSessionItem | T1, T7 |
| src/agent/loop.ts | edited | The `signal` (abort before and after each turn and tool call) and `streamed` | T2 |
| src/agent/jobs/planner.ts | edited | One ground-rule line: start a feature by writing PLAN.md in a new slug folder | T2 |
| src/main/workflow/job-runner.ts | edited | The planner job, onText, signal, the new result shape and beforeGate | T2 |
| src/main/workflow/app-runner.ts | edited | Passes beforeGate through | T2 |
| src/shared/build-docs.ts | edited | TURN_CAPS.planner = 16 | T2 |
| src/main/sessions/store.ts | edited | appendAssistant and link (queued), and loading the link lines | T3 |
| src/main/chat/model.ts | created | resolveChatModel (D52) | T4 |
| src/main/chat/runs.ts | created | createChatRuns: start, stop, state, isRunning, abortProject and the claim hook | T4 |
| src/shared/bridge.ts | edited | The model-state, stop and run-state channels, and the chatRun event | T5 |
| src/preload/index.ts | edited | The modelState, stop, runState and onRun members | T5 |
| src/main/index.ts | edited | The handlers, the send refusal while there is no model or a run is going, the run start after a save, and abortProject on unreachable | T5 |
| src/renderer/shell/NoProvidersBanner.tsx | created | The "No providers" banner | T6 |
| src/renderer/shell/Shell.css | edited | The banner styles, tokens only | T6 |
| src/renderer/App.tsx | edited | Reads the model state; shows the banner and passes noModel | T6 |
| src/renderer/workspace/ChatView.tsx | edited | The live card, the token line, Stopped and the error card | T6 |
| src/renderer/workspace/MessageBox.tsx | edited | Send becomes Stop; the no-model state | T6 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Run subscription, run state, Stop, and linked-session rows | T6, T7 |
| src/renderer/workspace/Chat.css | edited | Foot row, token and Stopped text, error card, pill, Stop | T6 |
| tests/support/scripted-provider.ts | edited | Planner prompt, signal, error kinds, stalled turn, usage | T2 |
| tests/support/fake-sse-server.ts | created | Local fake OpenAI-format server for the e2e | T7 |
| tests/fixtures/chat/hello.sse | created | Answered-reply fixture | T7 |
| tests/fixtures/chat/slow.sse | created | Slow stream for Stop | T7 |
| tests/fixtures/chat/write-plan.sse | created | write_file call for the claim scenario | T7 |
| tests/fixtures/chat/planned.sse | created | Closing answer after the plan | T7 |
| tests/unit/chat-run.test.ts | created | Texts, parsers, tokensText | T1 |
| tests/unit/chat-sessions.test.ts | edited | New keys and link line | T1 |
| tests/unit/agent-loop.test.ts | edited | streamed, the signal, the aborted throws (the spec's `loop.test.ts`) | T2 |
| tests/unit/job-runner.test.ts | edited | Planner job, onText, abort, error kinds, beforeGate | T2 |
| tests/unit/build-loop.test.ts | edited | Fakes return the new result fields | T2 |
| tests/unit/build-docs.test.ts | edited | TURN_CAPS includes planner | T2 |
| tests/unit/session-store.test.ts | edited | Reply and link round trips and refusals | T3 |
| tests/unit/chat-model.test.ts | created | Model causes, and no key or address in logs | T4 |
| tests/unit/chat-runs.test.ts | created | Run, Stop, errors, gate, claim, one winner | T4 |
| tests/unit/env-boundary.test.ts | edited | src/main/chat imports no system module | T4 |
| tests/e2e/planner-chat.spec.ts | created | Scenarios 1 to 5 | T7 |
| tests/e2e/chat-sessions.spec.ts | edited | Runs against the local fake model | T7 |
| tests/e2e/design-tokens.spec.ts | edited | Launch with a local, unreached model so the box is enabled | T7 |
| tests/e2e/projects-screen.spec.ts | edited | Same, so the banner does not move the Projects frame | T7 |
| CHANGELOG.md | edited | Unreleased entry | T8 |
| docs/decisions.md | edited | D52 | T8 |
| CLAUDE.md | edited | D1–D52, item 5, "Run the spike" | T8 |
| README.md | edited | Status and decisions range | T8 |
| docs/PRD.md | edited | F4 built so far | T8 |
| docs/workflow-engine.md | edited | Chat sessions, chat run, build loop, code map | T8 |
| docs/design-notes.md | edited | §7 planner chat as built, §9 banner | T8 |
| docs/phases/phase-05-progress.md | edited | D52 and follow-ups | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p5-planner-chat/PLAN.md | created | Approved plan | - |
| docs/specs/p5-planner-chat/SPECS.md | created | Approved spec | - |
| docs/specs/p5-planner-chat/SUBTASK.md | created | Child-ticket draft (tracker skipped) | - |
| docs/specs/p5-planner-chat/tasks.md | created | Tasks, ticked as done | all |
| docs/specs/p5-planner-chat/build-ledger.md | created | Build ledger | - |
| docs/specs/p5-planner-chat/changes.md | created | Implementor's change rows | all |
| docs/specs/p5-planner-chat/SUMMARY.md | created | This report | - |

Git and `changes.md` agree on every file. `bash.exe.stackdump` in the repo root is a stray untracked file, not part of this work, and is not committed.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | D52 in docs/decisions.md |
| AC2 | Met | chat-runs and session-store unit tests; e2e scenario 1 passes |
| AC3 | Met | job-runner and chat-runs tests with the scripted provider; reviewer confirmed the gate path |
| AC4 | Met | chat-runs test (Stop within 2 s, partial and empty); e2e scenario 2 passes |
| AC5 | Met | chat-model tests; send refused in main before `store.send`; e2e scenario 3 passes |
| AC6 | Met | tokensText tests; ChatView token line; no `$` figure (recorded in design-notes §7) |
| AC7 | Met | chat-runs claim tests including one winner of two; e2e scenario 5 passes |
| AC8 | Met | fixed error texts; tests assert no key or address in logs |
| AC9 | Not yet | typecheck, lint, format:check and `pnpm test` pass, and env-boundary holds. `pnpm e2e` fails 1 of 42 locally: the Copy test in chat-sessions.spec.ts. It is pending CI. |
| AC10 | Met | Every doc of Design §10 is in the diff; workflow.md and the phase doc were read and are not stale |

## Needs a runtime check

- **The Copy e2e:** `tests/e2e/chat-sessions.spec.ts:231` (the clipboard read returns "") needs a run in CI. The Copy code is unchanged. On this machine, a plain Electron clipboard write and read also returns "", which suggests the cause is the machine.
- **A real model:** a reply through the dev spike address, and Stop within 2 s on a real SSE stream.
- **The design:** a visual comparison of the chat area with `Main.dc.html` at 1440×900.
- **The banner:** the Projects frame with the No providers banner shown.

## Review ledger

### Revision 0, round 1  (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

## Spec revisions

None.

## Rejected findings

None.

## Open issues

- **T6:** the built-app check was compared with `Main.png`, not `Main.dc.html`.
- **T7 and T9:** `pnpm e2e` fails the Copy test locally; CI decides.

These three tasks stay unticked until CI is green on all jobs.

## Git state

Branch feature/p5-planner-chat. Approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, then check CI. Or request changes, or not yet.
