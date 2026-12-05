# Changes: p5-new-feature-flow

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p5-new-feature-flow/changes.md | created | The record of the files this build touched. | T1 to T9 |
| docs/specs/p5-new-feature-flow/tasks.md | edited | Ticked T1 to T9 as each check passed. | T1 to T9 |
| src/shared/start-flow.ts | created | The shared start contract: the request and line types and their guards, isSpecImportPath, START_REASONS, StartResult and SpecFileList, the prompt, receipt and title texts, ticketHasSpec and readinessOf (Design §2). Prettier reformatted it in T9. | T1, T5, T9 |
| tests/unit/start-flow.test.ts | created | Unit tests of the start contract: the request guard, the path rules, parseStartLine, the texts, ticketHasSpec and readinessOf (AC3, AC5, AC6, AC8, AC9). | T1, T9 |
| src/shared/chat-sessions.ts | edited | ChatItem gains the start kind (D55), with a type-only import of StartLine. | T2 |
| src/main/sessions/store.ts | edited | A start line is read only as the first item (else skipped and counted); createStartedSession writes the header, the start line and a paste's bubble in one append, through the send queue. Prettier reformatted it in T9. | T2, T9 |
| src/renderer/workspace/ChatView.tsx | edited | Renders a start item as the right-aligned blue Receipt with its time (startReceiptText); needed so the renderer typechecks. | T2, T6 |
| tests/unit/session-start.test.ts | created | A start line is written and read back, kept only as the first item, bad ones skipped and counted, a paste bubble written with it, and refusals write nothing (AC5, AC6, AC9). Prettier reformatted it in T9. | T2, T9 |
| src/main/chat/runs.ts | edited | Adds startFrom (the start call: reachable, model, file stat through the environment, createStartedSession, the run with the start prompt, one log line), and the history builder turns a start line into its prompt and skips the paste bubble. Named startFrom because start(project, session) already exists for sends. Uses StartResult from the shared module. | T3, T5 |
| tests/unit/chat-runs-start.test.ts | created | Start refusals before any write, the file check, the run's task, the later history with no duplicate paste text, and the log line (AC5, AC6, AC8, AC9). | T3, T9 |
| src/main/chat/spec-files.ts | created | listSpecFiles: the breadth-first, six-level, 200-file Markdown list through the environment, with the skips, the truncation and the read-only reason (Design §5). Takes SpecFileList from the shared module. | T4, T5 |
| tests/unit/spec-files.test.ts | created | Fake-environment tests of the file list: sort, skips, depth, the 200 limit, an unreadable folder and the read-only reason (AC4, AC6, AC11). | T4, T9 |
| src/main/tracker/service.ts | edited | listIssues drops the issues a SPECS.md names (ticketHasSpec over the scanned folders), and returns the list unfiltered with a logged failure when the scan cannot run (Design §6). Prettier reformatted it in T9. | T4, T9 |
| tests/unit/tracker-specs-filter.test.ts | created | The specced-issue filter with a fake GitHub client and a temp project, and an unfiltered list when the scan fails (AC4, AC11). Prettier reformatted it in T9. | T4, T9 |
| src/shared/bridge.ts | edited | Adds the channels sessionsStart (harness:sessions-start) and specFiles (harness:spec-files), the sessions.start and projects.specFiles members, and their types. | T5 |
| src/preload/index.ts | edited | Exposes sessions.start and projects.specFiles; each passes only its request or its project id. | T5 |
| src/main/index.ts | edited | Handlers for harness:sessions-start (sender, parse, project known, startFrom, notify) and harness:spec-files (sender, parse, project known, listSpecFiles through the environment when connected); ChatCalls gains environmentOf and rootOf. | T5 |
| tests/unit/bridge.test.ts | edited | Checks the two new channel names, that sessions has start and projects has specFiles, and that each call goes through its own channel. | T5 |
| tests/e2e/smoke.spec.ts | edited | Checks that sessions has start and projects has specFiles. The top-level member list is unchanged, since no new top-level member was added. | T5 |
| src/renderer/workspace/StartScreen.tsx | created | The start screen: heading, readiness chips, the three cards, Or continue, the ticket view (search, Refresh, radio rows, Use this ticket, its states) and the spec view (file or paste, Start planning), Escape to Back with focus return, and TrackerDialog in project mode (Design §8). The chips and cards wait for the tracker status (fixed in the T7 e2e run). Prettier reformatted it in T9. Round 1 fix (R1-1): a good list answer now clears an earlier error, so a reload after Connect GitHub replaces the alert. | T6, T7, T9, R1-1, round 1 |
| src/renderer/workspace/StartScreen.css | created | Tokens-only styles of the start screen; the focus ring is the global rule; the start__note line for "Checking GitHub…". | T6, T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Shows StartScreen and the message box on the New item (no session); Describe an idea focuses the box; a start selects the new session and drops the New item. | T6 |
| src/renderer/workspace/ProjectSwitcher.tsx | edited | The popover also closes on a press outside, not only on a click: a disabled start card gets no click, so the workspace e2e's outside-click step left the switcher open. Focus returns to the trigger on the next task. Found by the T9 e2e run (workspace.spec.ts). | T9 |
| src/renderer/workspace/MessageBox.tsx | edited | Adds the focusKey prop, which focuses the textarea when it changes (Describe an idea, D55). | T6 |
| tests/e2e/new-feature-flow.spec.ts | created | Scenario 8 added in round 1 (R1-1, round 1): after a bad token is fixed in the dialog and closed, the alert goes and the list shows. Scenarios 1 to 7 of Design §9 on the fake GitHub and SSE servers, with the 1440x900 screenshots of the cards view and of the chat after a pick in test-results/new-feature-flow/ (AC2 to AC7, AC10, AC11). | T7 |
| docs/decisions.md | edited | D55 recorded in the format of D50 to D54, with the outcome, why, the alternatives not taken and what it leaves out; notes under D51, D53 and D54. | T8 |
| CHANGELOG.md | edited | An entry under Unreleased for the start screen (D55). | T8 |
| CLAUDE.md | edited | The decisions range D1 to D55, and the workflow-engine reading item names start-flow.ts, spec-files.ts and StartScreen. | T8 |
| README.md | edited | The status paragraph and the decisions range (D1 to D55). | T8 |
| docs/PRD.md | edited | F4's Built so far line: the start screen, the ticket picker, the file and paste paths and Describe an idea. | T8 |
| docs/workflow-engine.md | edited | Chat sessions: the start line and start call, and the spec-file list; Tracker: the specced-issue filter. | T8 |
| docs/design-notes.md | edited | §7: the Built so far line for steps 1 and 2, and the "Kept differences from the start screen design" section, with the 1440x900 comparison. | T8 |
| docs/phases/phase-05-progress.md | edited | The D55 line under Decisions added, and the row 6 follow-ups. The row 6 status is left as pending. | T8 |
