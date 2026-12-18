# Changes: p9-pilot-metrics

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/pilot-metrics.ts | created | Record types and parser, the 13-month cut, the five computations, the metric rows and the view, the request parsers, the fixed reasons and the Markdown report (pure). | T1, T3 |
| tests/unit/pilot-metrics.test.ts | created | Unit tests of the pure module: parser, cut, each metric, the first-ship question, the report with no names. | T1 |
| src/main/pilot/store.ts | created | The pilot record store over the local environment and writeFileAtomic: set-aside of a bad file, 13-month cut, once-only events, baseline save, and the report writer. | T2, T3 |
| tests/unit/pilot-store.test.ts | created | Unit tests of the store: missing file, round trip, once-only events, set-aside, cut, failed save. | T2 |
| src/main/pilot/calls.ts | created | The pilot calls: read and its view, baseline save, mark and undo of a refused call, first-ship answer, and the export through the save dialog (Cancel writes nothing). | T3 |
| tests/unit/pilot-calls.test.ts | created | Unit tests of each call: sender refusal, fixed reasons, mark and undo, first-ship once, export, Cancel, write failure. | T3 |
| src/shared/bridge.ts | edited | Channel names, the push name, the result types and the `pilot` namespace of the bridge (D73). Round 1: the usage doc comment moved back above the `usage` member, out of the pilot block. | T3, R1-4, round 1 |
| src/preload/index.ts | edited | The `pilot` namespace: each call passes only its own fields, and the push listener. | T3 |
| src/main/index.ts | edited | Creates the pilot store, the calls and the hooks at start; the six IPC handlers; the save dialog; the spec-approved and result-approved hooks; mark-done and the activity sink hooks; the spec-ready hook through the overview; the gate checks passed to the ship handlers. Round 1: mark-done saves the pilot done event before the receipt, so the shipped card's question finds it. | T3, T4, R1-1, round 1 |
| src/main/pilot/hooks.ts | created | The event hooks: first start, spec ready, spec approved with its head, the two gate checks held until the approval stands, marked done, and each refused call. | T4 |
| tests/unit/pilot-hooks.test.ts | created | Unit tests of each hook, of both gate checks failing, and of the no-target rule for refused calls. | T4 |
| src/main/workflow/ship.ts | edited | ShipOptions.onGate: approve-result hands the two gate checks and the branch head to the pilot record before the commit (a throw is caught). | T4 |
| src/main/human/ship-handlers.ts | edited | Passes the gate checks from approve-result to the index's hook (onGate dependency). | T4 |
| src/main/projects/overview.ts | edited | Optional onFolders call after each scan, so the spec-ready hook sees the folders' stages (a throw is caught). | T4 |
| src/renderer/models/pilot-view.ts | created | The section's view rules: the texts, the word classes, the period line, the baseline field reading and the saved value (pure). | T5 |
| src/renderer/models/PilotSection.tsx | created | The Pilot metrics section at the end of the Usage and budgets tab: the five rows, the baseline field, Save and Clear, and Export pilot report with announcements. | T5 |
| src/renderer/models/UsagePage.tsx | edited | Renders PilotSection after the dialogs, so the section is the last part of the tab. | T5 |
| tests/unit/pilot-section-view.test.ts | created | Unit tests of the section's view rules: word classes, period line, baseline reading. | T5 |
| tests/unit/pilot-section-view.test.ts | created | Unit tests of the section's view rules: word classes, period line, baseline reading. | T5 |
| src/renderer/builds/pilot-marks.ts | created | The mark state hook: reads the marked refusals from the record, sets a mark or an undo, and announces each change. | T6 |
| src/renderer/builds/ActivityLog.tsx | edited | Each refused line gets "Mark as wrongly blocked", or the marked state with Undo; keyedLines carries the refused time. | T6 |
| src/renderer/builds/ActivityLog.css | edited | Styles for the mark row and the marked state (tokens only). | T6 |
| src/renderer/builds/BuildsPage.tsx | edited | Reads the marks with usePilotMarks and passes them to the Activity panel. | T6 |
| tests/unit/pilot-marks-render.test.ts | created | Render tests of the mark on refused lines only, the marked state with Undo, and the refused time key. | T6 |
| src/renderer/workspace/FirstShipQuestion.tsx | created | The one-time first-ship question with Yes, No and Skip; drawn only when main says it is open. Round 1: asks again on each pilot change, not only at mount. | T7, R1-1, round 1 |
| src/renderer/workspace/ShippedCard.tsx | edited | Renders FirstShipQuestion for the card's project and feature when a project is given. | T7 |
| src/renderer/workspace/ChatView.tsx | edited | ChatBuildView carries the project id (optional) and passes it to the shipped card. | T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | The chat build view gets the project id. | T7 |
| tests/unit/first-ship-question-render.test.ts | created | Render tests: no question before main says it is open, no question without a project, the PRD words. | T7 |
| tsconfig.node.json | edited | Excludes the two new render tests that import renderer modules, as the other render tests are excluded. | T6, T7 |
| tsconfig.web.json | edited | Includes the two new render tests in the web check, as the other render tests are included. | T6, T7 |
| src/shared/action-menu.ts | edited | Adds the "Export pilot report" entry and its run kind, after Add project. | T8 |
| src/renderer/shell/pilot-export.ts | created | The export as the action menu runs it: the same bridge call, with the saved file or the failure announced. | T8 |
| src/renderer/App.tsx | edited | runEntry maps the export-pilot-report kind onto exportPilotReport. | T8 |
| tests/unit/action-menu.test.ts | edited | The expected entry list includes Export pilot report. | T8 |
| tests/unit/action-menu-render.test.ts | edited | The expected entry count and list include Export pilot report. | T8 |
| tests/e2e/smoke.spec.ts | edited | Round 2 (CI): `pilot` added to the expected window.harness members, and the comment names p9-pilot-metrics. Searched the unit and e2e lists of bridge members, channels and action-menu entries: none other needs the pilot members. | CI-1, round 2 |
| tests/e2e/full-walk.spec.ts | edited | Round 1: after Mark as done, the walk answers the first-ship question Yes, checks it hides, and checks the pilot record holds one done event and one answer. | R1-2, round 1 |
| tests/e2e/pilot-metrics.spec.ts | created | e2e: the section's rows, words, period and baseline; the export to a temp file, the cancel and the menu's export; the wrongly-blocked mark, its restart and Undo. Runs at 1280 by 680. | T9 |
| tests/e2e/accessibility.spec.ts | edited | Two axe scans added: the Usage and budgets tab with the Pilot metrics section, and Builds with the Activity mark. | T9 |
| docs/decisions.md | edited | D73 added: the pilot metrics on this computer only, the record, the gate checks, the mark, the first-ship question and the report. | T10 |
| docs/pilot-metrics.md | created | What each metric counts, how to take the two-week baseline by hand, what the report holds and never holds, and the limits. | T10 |
| docs/PRD.md | edited | The open question on the pilot team and the baseline start is answered (D73). | T10 |
| CHANGELOG.md | edited | An entry under Unreleased for the pilot metrics. Round 3 (CI): a Fixed line for the 60-second limit of the git tests in four unit files. | T10, CI-2, round 3 |
| tests/unit/env-ssh.test.ts | edited | Round 3 (CI): the git describe's five tests get a 60-second limit (SLOW), the timeout test keeps its own timeoutMs values. | CI-2, round 3 |
| tests/unit/command-acceptance.test.ts | edited | Round 3 (CI): the test that starts real git gets the 60-second limit (SLOW). | CI-2, round 3 |
| tests/unit/command-protect.test.ts | edited | Round 3 (CI): the three tests that start real git get the 60-second limit (SLOW). | CI-2, round 3 |
| tests/unit/env-container.test.ts | edited | Round 3 (CI): the test that starts real git gets the 60-second limit (SLOW). | CI-2, round 3 |
| CLAUDE.md | edited | Settled decisions now D1–D73; item 8 names the pilot docs and files. | T10 |
| README.md | edited | Status names the pilot metrics; decisions D1–D73; a row for docs/pilot-metrics.md. | T10 |
| docs/design-notes.md | edited | A part on the pilot metrics section, the Activity mark and the first-ship question, with the kept differences. | T10 |
| docs/phases/phase-09-progress.md | edited | D73 added under Decisions added; row 5 settled in the open-question bullet; follow-ups from row 5. The row's status and commit are not filled. | T10 |
| tests/unit/bridge.test.ts | edited | The expected member list of the harness global gains `pilot`. | T3 |
| tests/unit/log-regions-source.test.ts | edited | The source check expects the Activity panel's new `marks` prop. | T6 |
| docs/specs/p9-pilot-metrics/tasks.md | edited | Ticked T1 to T11 after their checks passed. | T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T11 |
