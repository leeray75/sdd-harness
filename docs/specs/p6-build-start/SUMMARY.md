# Summary Report: p6-build-start
Ticket: none   Date: 2026-12-06
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

A build can now start, run and pause from the Workspace (D59). At `spec-approved`, the linked session shows the "Who does what" card (the dev model on three rows, Change disabled until phase 8), and the Next bar offers Start build and Not now. Start build creates the controller in main with the app's runner (D39), saves a "Started the build" receipt, and returns at once. The live build card follows the ledger (rounds, phase, the tasks' progress bar), and the Tasks tab ticks off as the writer ticks `tasks.md`. The working bar has See every step (the ledger in the Open full reader) and Pause, a new `PAUSE` event that takes effect after the current step. At a pause, choice cards and the bar answer it:
- **At a user pause:** Continue and Stop.
- **At a spec problem:** Revise (it sends `edit-approved-spec` from the click, the planner revises the spec, and the re-approval resumes the build with Mode 3), Continue and Stop.

A build cut off by a restart shows as interrupted, with Start build.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/workflow.ts | edited | Adds the PAUSE event (kind user) from implementing and reviewing to paused (D59). | T1 |
| src/shared/build-docs.ts | edited | BuildState gets pausedBy; renderLedger writes the `paused by:` line after `phase:`. | T1 |
| src/shared/spec-docs.ts | edited | parseLedger reads the limit, paused by, the round headings and the Outcome line, with problems for malformed values. | T1 |
| src/shared/spec-detect.ts | edited | DetectInput takes pausedBy and FolderDetection passes it through. | T1 |
| src/main/workflow/spec-folders.ts | edited | Passes the ledger's pausedBy to detectFolder. | T1 |
| src/main/workflow/feature-docs.ts | edited | Passes pausedBy to detectFolder; the read gets the `build` field: ledger, ledger text, tasks, live and interrupted. | T1, T4 |
| src/main/workflow/build-loop.ts | edited | onChange; pause(), pausedBy(), awaitingRevision(), revisionsLeft(), isLive(); user-pause continue and stop; the revise cap; requestEdit while awaiting a revision; isPauseRequested() and lastProblem(). | T1, T2, T4 |
| src/shared/build-run.ts | created | The build request parsers, BUILD_REASONS, BUILD_CHOICES, MAX_REVISIONS and specProblemOf. | T3, T4, T5 |
| src/shared/chat-sessions.ts | edited | The build-interrupted and build-failed events, the started-build receipt (blue), and specRevisePrompt. | T3 |
| src/shared/next-bar.ts | edited | The new actions, the NextBarBuild input, the build rows, their disabled reasons and texts. | T3 |
| src/main/sessions/store.ts | edited | The event() call accepts the two build event names. | T3 |
| src/main/workflow/build-calls.ts | created | Start build, Pause, the paused choices and the build state calls, with their refusals in order, the controllers' map, the background outcome lines and the build-failed and build-interrupted lines. | T4 |
| src/main/index.ts | edited | Wires the build calls, onChange to the overview and the window, the approve-spec and edit-approved-spec wrappers, the run store's receipt notifying the window, the model name, and the documents read's live flag. | T4 |
| src/main/chat/runs.ts | edited | ChatRuns.revise starts the planner with specRevisePrompt in the linked session. | T4 |
| src/main/workflow/feature-docs-calls.ts | edited | The read takes the live flag from the controllers; buildChanged pushes the watched feature's documents again. | T4 |
| src/shared/bridge.ts | edited | FeatureBuild and FeatureDocs.build; the build channels and buildChanged; the build API member and types. | T4 |
| src/preload/index.ts | edited | The build member of the bridge: start, pause, resume, state and onChanged. | T4 |
| src/shared/chat-run.ts | edited | ModelState gets the model's name. | T4 |
| src/renderer/App.tsx | edited | Passes the model's name to the workspace. | T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Reads the documents and build state on selection and on build changes; the bar's build input and calls; the ledger in the reader; the chat's build cards. | T3, T5 |
| src/renderer/workspace/NextBar.tsx | edited | The new bar actions routed to their handlers. | T5 |
| src/renderer/workspace/ChatView.tsx | edited | The build cards in the chat and the build events' texts; the list follows its content so a card after the last line stays in view. | T5, T6 |
| src/renderer/workspace/WhoDoesWhatCard.tsx | created | The Who does what card: three rows, the model, and Change disabled with its visible reason. | T5 |
| src/renderer/workspace/WhoDoesWhatCard.css | created | Tokens-only styles. | T5 |
| src/renderer/workspace/BuildCard.tsx | created | The build card: rounds, the tasks' progressbar, the outcome and See every step; a paused build shows its pause in text (R1-2). | T5, round 2 |
| src/renderer/workspace/BuildCard.css | created | Tokens-only styles; the pause line shares the outcome line's style. | T5, round 2 |
| src/renderer/workspace/BuildChoiceCards.tsx | created | The paused choices as radio cards with one confirm button, and the spec problem's text. | T5 |
| src/renderer/workspace/BuildChoiceCards.css | created | Tokens-only styles. | T5 |
| src/renderer/workspace/Chat.css | edited | The `.chat__card` rule. | T5 |
| tests/unit/workflow-machine.test.ts | edited | The PAUSE edges. | T1 |
| tests/unit/workflow-events.test.ts | edited | PAUSE is a user event. | T1 |
| tests/unit/spec-docs-parse.test.ts | edited | parseLedger's new fields. | T1 |
| tests/unit/build-docs.test.ts | edited | The paused by line and its round trip. | T1 |
| tests/unit/spec-detect.test.ts | edited | pausedBy in the detection. | T1 |
| tests/unit/build-loop.test.ts | edited | User pause, stop, refused revise, pause refusals, the revise cap, requestEdit while awaiting, onChange. | T2 |
| tests/unit/next-bar.test.ts | edited | The spec-approved and build rows, reasons and order. | T3 |
| tests/unit/build-run.test.ts | created | The request parsers and reasons. | T3 |
| tests/unit/chat-sessions.test.ts | edited | The started-build receipt, the build events, specRevisePrompt. | T3 |
| tests/unit/build-calls.test.ts | created | Sender and shape, each refusal in order, the background start, pause and the choices, the state. | T4 |
| tests/unit/feature-docs.test.ts | edited | The build field, live and interrupted. | T4 |
| tests/unit/chat-runs.test.ts | edited | Revise's refusals and the planner run. | T4 |
| tests/unit/bridge.test.ts | edited | The build member and channels. | T4 |
| tests/support/headless-walk.ts | edited | The edit after a revise is now allowed (D59); the orphaned comment removed (R1-1). | T4, round 2 |
| tests/e2e/smoke.spec.ts | edited | The bridge member list includes build. | T4 |
| tests/e2e/build-start.spec.ts | created | Scenarios (a)–(g); (h)'s captures taken in (a) and (b). | T6 |
| tests/e2e/next-bar.spec.ts | edited | Scenario (d): spec-approved now has Start build and Not now. | T6 |
| tests/fixtures/chat/build-tick.sse | created | The writer's edit_file call that ticks T1. | T6 |
| tests/fixtures/chat/build-report.sse | created | The writer's implementation report. | T6 |
| tests/fixtures/chat/build-pass.sse | created | The reviewer's PASS report. | T6 |
| tests/fixtures/chat/build-spec-change.sse | created | The reviewer's spec-change finding. | T6 |
| CHANGELOG.md | edited | The build entry under Unreleased. | T7 |
| docs/decisions.md | edited | D59. | T7 |
| CLAUDE.md | edited | D1–D59 and the Workspace build pointer. | T7 |
| README.md | edited | Status line and the decision count. | T7 |
| docs/PRD.md | edited | F4's built-so-far. | T7 |
| docs/workflow-engine.md | edited | PAUSE, the event kinds, the revise edit note, the Workspace build section, the Next bar's build rows. | T7 |
| docs/workflow.md | edited | PAUSE in the list and the user pause in the build paragraph (the PNG diagrams are unchanged). | T7 |
| docs/design-notes.md | edited | Built-so-far notes in §6 and §7, and the kept differences of the build design. | T7 |
| docs/phases/phase-06-progress.md | edited | D59 under Decisions added, and the row 4 follow-ups. | T7 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p6-build-start/PLAN.md | created | The approved plan. | planning |
| docs/specs/p6-build-start/SPECS.md | created | The approved spec. | planning |
| docs/specs/p6-build-start/SUBTASK.md | created | The child-ticket draft (not published; the tracker is off). | planning |
| docs/specs/p6-build-start/tasks.md | created | T1–T5 and T7 ticked; T6 and T8 unticked (see Open issues). | all |
| docs/specs/p6-build-start/build-ledger.md | created | The build ledger. | all |
| docs/specs/p6-build-start/changes.md | created | The implementor's change record. | all |
| docs/specs/p6-build-start/SUMMARY.md | created | This report. | all |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | workflow-machine, workflow-events, build-docs, spec-docs-parse, spec-detect unit tests pass |
| AC2 | Met | build-loop unit tests (pause in writer and review steps, continue, stop, refused revise, revise cap, requestEdit, onChange) |
| AC3 | Met | build-calls unit tests; env-boundary passes; the reviewer checked the sender and shape checks and the refusal order |
| AC4 | Met | next-bar unit tests; build-start e2e (a); the reviewer checked WhoDoesWhatCard in round 2 |
| AC5 | Met | build-start e2e (b): receipt, card and the Tasks count rising; BuildCard progressbar reviewed |
| AC6 | Met | build-start e2e (c) and (d) |
| AC7 | Met | build-start e2e (e) and (f); chat-runs revise unit tests; the Mode 3 resume is covered by the build-loop and headless walk tests |
| AC8 | Met | build-start e2e (g); feature-docs unit tests for interrupted |
| AC9 | Met | next-bar unit tests (a reply being written comes first); the message box is unchanged |
| AC10 | Met, by-eye check is yours | no hex in the three new CSS files; captures in test-results/build-start/ (who-does-what.png, build-card.png) compared by the implementor; kept differences in design-notes §7 |
| AC11 | Partly confirmed locally | typecheck, lint, format:check and unit pass (re-run by the orchestrator: 3070 passed, 69 skipped). Full e2e locally: 86 passed, 2 skipped; the two clipboard read-back tests fail on this machine only (see Open issues). CI must confirm |
| AC12 | Met | every doc of SPECS §9 is in the change; the reviewer checked the list |

## Needs a runtime check

- A pause requested during the last step ends as a finished build (the flag is cleared on exit); the card and bar should show done.
- The interrupted detection against a real left-over ledger (scenario g covers a seeded one).
- The chat list's ResizeObserver keeping a growing build card in view.
- The by-eye comparison of `test-results/build-start/who-does-what.png` and `build-card.png` with Flow3Approved and Flow4Building.
- Revise: if the gesture window closes between the resume call and `edit-approved-spec`, the build is at `spec-changed` with no planner run, and the bar shows the refusal. Check the recovery by hand.
- A real-model build (the e2e uses the fake model server).

## Review ledger

### Revision 0, round 1  (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: orphaned doc comment of the removed EDIT_REFUSED constant | minor | tests/support/headless-walk.ts:99 | ACCEPT | Confirmed: the comment sat above the scripted-replies banner with nothing under it | Comment deleted |
| R1-2: a paused build's card shows "Round n · now" with the live phase; no pause state in text | minor | src/renderer/workspace/BuildCard.tsx:37-55 | ACCEPT | Confirmed: a paused build keeps its controller, so build.live was true and pausedBy was never read | A paused build shows "Paused by you" or "Paused on a spec problem", with no live outline and no future rounds |

The first round-1 report covered only the main side; on request the same reviewer completed round 1 over the rest.

### Revision 0, round 2  (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | R1-1 and R1-2 verified; WhoDoesWhatCard and the ChatView diff also reviewed against SPECS §7, AC4, AC5, AC10 | |

## Spec revisions

None.

## Rejected findings

None.

## Open issues

- **T6 and T8 are unticked.** Their checks run the full e2e suite. Two existing clipboard read-back tests fail on this machine, because Electron's clipboard read returns an empty string here: `documents-pane.spec.ts` (f) and the chat Copy check in `chat-sessions.spec.ts`. This is the environment limit recorded for row 2; both passed on CI for PR #50. Everything else in the e2e suite passes locally, including build-start's 7 scenarios. The CI run on the PR must be green on every job before merge.
- **Deviations the implementor reported** (accepted by the reviewer, recorded for you):
  - extra controller accessors (`isPauseRequested`, `lastProblem`);
  - `specProblemOf` reads the choice cards' problem text from the ledger;
  - the controller is created before the interrupted line is saved, so a refusal writes nothing;
  - the bar shows the round only from round 1;
  - no separate scenario (h): the captures are in (a) and (b);
  - the workflow PNG diagrams don't show PAUSE.

## Git state

Branch `feature/p6-build-start`; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, then commit and push, and open the PR, whose CI must be green on all four jobs before merge. Or request changes, or choose Not yet.
