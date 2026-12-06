# Changes: p6-build-start

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p6-build-start/changes.md | created | This record of the build's changes. | T1 |
| docs/specs/p6-build-start/tasks.md | edited | Ticked T1 to T5 after their checks passed. | T1, T2, T3, T4, T5 |
| src/shared/workflow.ts | edited | Adds the PAUSE event (kind user) from implementing and reviewing to paused (D59). | T1 |
| src/shared/build-docs.ts | edited | BuildState gets pausedBy; renderLedger writes the `paused by:` line after `phase:`. | T1 |
| src/shared/spec-docs.ts | edited | parseLedger reads the limit, paused by, the round headings and the Outcome line, with problems for malformed values. | T1 |
| src/shared/spec-detect.ts | edited | DetectInput takes pausedBy and FolderDetection passes it through. | T1 |
| src/main/workflow/spec-folders.ts | edited | Passes the ledger's pausedBy to detectFolder. | T1 |
| src/main/workflow/feature-docs.ts | edited | Passes the ledger's pausedBy to detectFolder (T1); the read gets the `build` field: ledger, ledger text, tasks, live and interrupted (T4). | T1, T4 |
| src/main/workflow/build-loop.ts | edited | onChange; the controller's pause(), pausedBy(), awaitingRevision(), revisionsLeft(), isLive(); the user-pause continue and stop; the revise cap; requestEdit while awaiting a revision; the spec-problem pause renamed pauseOnProblem; isPauseRequested() and lastProblem() for the build calls and the revise run; MAX_REVISIONS imported from build-run.ts. | T1, T2, T4 |
| src/shared/build-run.ts | created | The three build request parsers and parseBuildStateRequest, BUILD_REASONS, BUILD_CHOICES, MAX_REVISIONS, and specProblemOf (the last spec problem's text, read from the ledger for the choice cards). | T3, T4, T5 |
| src/shared/chat-sessions.ts | edited | The build-interrupted and build-failed events with their texts, the started-build receipt (blue), and specRevisePrompt. | T3 |
| src/shared/next-bar.ts | edited | The new actions, the NextBarBuild input, the build rows, their disabled reasons and texts. | T3 |
| src/main/sessions/store.ts | edited | The event() call accepts the two build event names. | T3 |
| src/main/workflow/build-calls.ts | created | The Start build, Pause, paused choice and build state calls, with their refusals in order, the controllers' map, the background outcome lines and the build-failed and build-interrupted lines. | T4 |
| src/main/index.ts | edited | Wires the build calls (the map, the four handlers, onChange to the overview and the window), the approve-spec and edit-approved-spec wrappers, the run store's receipt notifying the window, the model name, and the documents read's live flag. | T4 |
| src/main/chat/runs.ts | edited | ChatRuns.revise starts the planner with specRevisePrompt in the linked session, after its refusals, and writes no line. | T4 |
| src/main/workflow/feature-docs-calls.ts | edited | The read takes the live flag from the controllers; buildChanged pushes the watched feature's documents again. | T4 |
| src/shared/bridge.ts | edited | FeatureBuild and FeatureDocs.build; the build channels and the buildChanged event; the build API member; the build result and state types. | T4 |
| src/preload/index.ts | edited | The build member of the bridge: start, pause, resume, state and onChanged. | T4 |
| src/shared/chat-run.ts | edited | ModelState gets the model's name. | T4 |
| src/renderer/App.tsx | edited | Passes the model's name to the workspace, for the Who does what card. | T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Reads the feature's documents and build state on selection and on the build's changes; the bar's build input and the build calls; the build ledger in the reader (See every step); the chat's build cards. | T3, T5 |
| src/renderer/workspace/NextBar.tsx | edited | The new bar actions routed to their handlers; Not now and See every step run at once. | T5 |
| src/renderer/workspace/ChatView.tsx | edited | The build cards in the chat: the Who does what card at spec-approved, the build card under the latest started-build receipt, the choice cards at a pause, and the build events' texts (T5); the list's resize observer also follows its content, so a card drawn after the last line stays in view (T6). | T5, T6 |
| src/renderer/workspace/WhoDoesWhatCard.tsx | created | The Who does what card: three rows, the model, and Change disabled with its visible reason. | T5 |
| src/renderer/workspace/WhoDoesWhatCard.css | created | Tokens-only styles of the Who does what card. | T5 |
| src/renderer/workspace/BuildCard.tsx | created | The build card: the rounds, the tasks' progressbar, the outcome and See every step. Round 2: a paused build with a live controller no longer draws the live outline; it shows "Paused by you" or "Paused on a spec problem" in text. | T5, R1-2, round 2 |
| src/renderer/workspace/BuildCard.css | created | Tokens-only styles of the build card; the pause line shares the outcome line's style (round 2). | T5, R1-2, round 2 |
| src/renderer/workspace/BuildChoiceCards.tsx | created | The paused choices as radio cards with one confirm button, and the spec problem's text. | T5 |
| src/renderer/workspace/BuildChoiceCards.css | created | Tokens-only styles of the choice cards. | T5 |
| src/renderer/workspace/Chat.css | edited | The `.chat__card` rule for the cards drawn in the list. | T5 |
| tests/unit/workflow-machine.test.ts | edited | Covers the PAUSE edges, the 22 events and the 28 legal pairs. | T1 |
| tests/unit/workflow-events.test.ts | edited | PAUSE is a user event; 22 events classified. | T1 |
| tests/unit/spec-docs-parse.test.ts | edited | parseLedger's new fields: limit, paused by, rounds, outcome and their problems. | T1 |
| tests/unit/build-docs.test.ts | edited | The paused by line, its round trip, and the pause kind through the detection. | T1 |
| tests/unit/spec-detect.test.ts | edited | pausedBy in the detection results; the pass-through test. | T1 |
| tests/unit/build-loop.test.ts | edited | Scripted tests for the user pause (writer and review steps), stop, refused revise, the pause refusals, the revise cap, requestEdit while awaiting, and onChange. | T2 |
| tests/unit/next-bar.test.ts | edited | The spec-approved row with its two buttons; the build rows, their reasons and their order. | T3 |
| tests/unit/build-run.test.ts | created | The request parsers and the reasons. | T3 |
| tests/unit/chat-sessions.test.ts | edited | The started-build receipt, the build events, and specRevisePrompt. | T3 |
| tests/unit/build-calls.test.ts | created | The build calls: sender and shape, each refusal in order, the background start with its receipt and lines, pause and the paused choices, and the state. | T4 |
| tests/unit/feature-docs.test.ts | edited | The build field: the ledger, its text, the tasks, live and interrupted (including a revision in progress). | T4 |
| tests/unit/chat-runs.test.ts | edited | Revise: its refusals in order, and the planner's run with the revise prompt and no line. | T4 |
| tests/unit/bridge.test.ts | edited | The preload member list includes build; the build channels and the event name. | T4 |
| tests/support/headless-walk.ts | edited | Round 2 (R1-1): removed the orphaned doc comment left above the scripted replies. The walk's edit after a revise is now allowed (D59: requestEdit is ok while a revision is awaited), so it expects ok and a changed lock; the refusal text constant is removed. | T4, R1-1, round 2 |
| tests/e2e/smoke.spec.ts | edited | The bridge member list includes build (the bridge's new member, D59). | T4 |
| tests/e2e/build-start.spec.ts | created | The e2e of the build: scenarios (a) to (g), with the fake server scripted for the writer's tick and report and the reviewer's verdict; (h) is the 1440 by 900 captures taken in (a) and (b). | T6 |
| tests/e2e/next-bar.spec.ts | edited | Scenario (d): the blue bar after approval now has its two buttons, Start build and Not now (the spec's row for spec-approved). | T6 |
| tests/fixtures/chat/build-tick.sse | created | The writer's first reply: an edit_file call that ticks T1 of docs/specs/build-demo/tasks.md. | T6 |
| tests/fixtures/chat/build-report.sse | created | The writer's implementation report for the build e2e. | T6 |
| tests/fixtures/chat/build-pass.sse | created | The reviewer's PASS report for the build e2e. | T6 |
| tests/fixtures/chat/build-spec-change.sse | created | The reviewer's spec-change finding, for the spec problem pause in the build e2e. | T6 |
| CHANGELOG.md | edited | The build entry under Unreleased, Added. | T7 |
| docs/decisions.md | edited | D59, with the decision text of the spec and its why and alternatives. | T7 |
| CLAUDE.md | edited | D1–D59, and the Workspace build pointer in the Build loop section. | T7 |
| README.md | edited | The status line names p6-build-start (D59), and the decision count is D1–D59. | T7 |
| docs/PRD.md | edited | F4's built-so-far names the build from the Workspace (D59). | T7 |
| docs/workflow-engine.md | edited | The PAUSE event and its transitions, the event kinds, the human-action note on the revise edit, the walk's revision paragraph, the Workspace build section under Build loop, and the build rows of the Next bar. | T7 |
| docs/workflow.md | edited | The PAUSE event in the list and the user pause in the build paragraph. The PNG diagrams are not changed (they are images). | T7 |
| docs/design-notes.md | edited | Built-so-far notes in §6 (Chat blocks, Next bar, Choice cards) and §7 (steps 4 and 5), and the kept differences of the build design. | T7 |
| docs/phases/phase-06-progress.md | edited | D59 under Decisions added, and the row 4 follow-ups. | T7 |
| docs/specs/p6-build-start/tasks.md | edited | Ticks T6 to T8 as their checks pass. | T6, T7, T8 |
