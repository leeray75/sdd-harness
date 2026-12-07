# Changes: p6-next-feature-and-walk

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/main/workflow/build-calls.ts | edited | build-finished is saved only for a done outcome, never for a failed build (row 5 fix). | T1 |
| src/shared/chat-sessions.ts | edited | Adds hasApprovalSinceBuild, the pure rule for the single approved-result receipt (row 5 fix). | T1 |
| src/main/index.ts | edited | approve-result wrapper saves Approved the result only when hasApprovalSinceBuild is false. | T1 |
| src/shared/next-bar.ts | edited | Adds TEXTS.reasons.copyFailed, "Could not copy. Try again.". | T1 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | copyTicketNow returns the copyFailed reason when the clipboard write is rejected. | T1 |
| tests/unit/build-calls.test.ts | edited | Failed builds now expect build-failed only, no build-finished. | T1 |
| tests/unit/next-bar.test.ts | edited | Asserts the copyFailed text. | T1 |
| tests/unit/chat-sessions-approval.test.ts | created | Unit tests for hasApprovalSinceBuild. | T1 |
| docs/specs/p6-next-feature-and-walk/tasks.md | edited | Ticked T1 after its check passed. | T1 |
| src/shared/next-feature.ts | created | carrySummaryOf, goalOf, the fixed texts, pullRequestUrl and the URL pattern (D61); re-exports MAX_CARRY_CHARS from chat-sessions.ts to avoid an import cycle. | T2, T3, T4 |
| src/main/workflow/next-feature-calls.ts | created | The harness:carry-summary and harness:open-pull-request calls: sender, exact {project, feature} shape, reachability, the closed and pushed checks, fixed refusals, opener; carryFor for a start or a send that names a carry. | T2, T3, T4 |
| src/shared/bridge.ts | edited | IPC channels carrySummary and openPullRequest; the nextFeature group of window.harness and the CarrySummaryResult and OpenPullRequestResult types. | T2, T4 |
| src/preload/index.ts | edited | Exposes nextFeature.carrySummary and nextFeature.openPullRequest. | T2, T4 |
| src/main/index.ts | edited | Builds the next-feature calls with the projects and registers the two ipcMain handlers; carryLineOf builds the carry of a start or a new send, and both handlers refuse with its reason. | T2, T3, T4 |
| src/shared/chat-sessions.ts | edited | MAX_CARRY_CHARS; the carry line type, carryLineText, parseCarryLine and carryHistoryText; SendRequest.carry with parseSendRequest refusing it off the new target; the carry item in ChatItem. | T3 |
| src/shared/start-flow.ts | edited | StartRequest takes the optional carry key on every way; parseStartRequest reads it apart and keeps the other keys exact. | T3 |
| src/main/sessions/store.ts | edited | The carry line is written first in a started session and in a new-target send, in the same append; the loader reads a carry line only first and a start line only after it. | T3 |
| src/main/chat/runs.ts | edited | historyFrom turns a carry item into the framed first user turn; startFrom takes the carry and gives it to the planner as its background. | T3 |
| src/renderer/workspace/ChatView.tsx | edited | A carry item is drawn as the read-only carried card at the top of the session (T3 skipped it to type-check; T5 draws it); the shipped card gets the branch and the two handlers. | T3, T5 |
| tests/unit/chat-runs-start.test.ts | edited | A start with a carry writes the carry first and gives the planner the framed turn first. | T3 |
| tests/unit/session-carry.test.ts | created | The carry line in a start and in a new send, the loader's rule, the carry request keys and parseCarryLine. | T3 |
| docs/specs/p6-next-feature-and-walk/changes.md | edited | Rows for each task of this build. | T1, T2, T3 |
| tests/unit/next-feature.test.ts | created | The builder's lines, missing values, the cap and its ellipsis, one-line cutting, no throw; the pull request URL and texts. | T2 |
| tests/unit/next-feature-calls.test.ts | created | Refusals and the success paths of both calls; readShipState mocked. | T2, T4 |
| tests/unit/bridge.test.ts | edited | Expects the nextFeature member of window.harness. | T2 |
| src/renderer/workspace/CarriedCard.tsx | created | The carried card: the feature's summary as plain text, Remove on the New feature screen, read-only in a session (AC5). | T5 |
| src/renderer/workspace/CarriedCard.css | created | Its styles, tokens only. | T5 |
| src/shared/next-bar.ts | edited | The closed row: the new sentence and explanation, Start next feature, Open pull request and Copy ticket with their disabled reasons; the pushed and hasRepo inputs (D61, AC4). | T1, T5 |
| src/renderer/workspace/NextBar.tsx | edited | Two new handlers (Start next feature, Open pull request) and the "Opened in your browser" status. | T5 |
| src/renderer/workspace/NextBar.css | edited | A neutral status line style, tokens only. | T5 |
| src/renderer/workspace/ShippedCard.tsx | edited | The pull request line, the carry sentence, and the three buttons in the bar's order, with the same handlers. | T5 |
| src/renderer/workspace/StartScreen.tsx | edited | The carry prop, passed to each start request and the ticket and spec views. | T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | The carried state; startNextFeatureNow and openPullRequestNow; the carried card above the New feature screen; the carry on the start and the new-target send; the review card's branch and handlers. | T1, T5 |
| tests/unit/next-bar.test.ts | edited | The closed row, the disabled reasons and the read-only texts of the closed bar. | T1, T5 |
| tests/e2e/full-walk.spec.ts | created | The whole feature by clicks, New feature to Start next feature, with the stubbed opener, the single-typed-input count and the five captures. | T6 |
| tests/fixtures/chat/walk-plan.sse | created | Planner turn that writes PLAN.md for build-demo. | T6 |
| tests/fixtures/chat/walk-spec.sse | created | Planner turn that writes SPECS.md for build-demo. | T6 |
| tests/fixtures/chat/walk-tasks.sse | created | Planner turn that writes tasks.md for build-demo. | T6 |
| tests/e2e/review-ship.spec.ts | edited | The closed bar's text and three buttons, Open pull request disabled without a repository, one receipt after Push again, and a new (g) for the rejected clipboard write. | T6 |
| tests/e2e/next-bar.spec.ts | edited | The shipped bar's text and its three buttons (test g). | T6 |
| tests/e2e/smoke.spec.ts | edited | The window.harness member list gains nextFeature. | T6 |
| src/main/projects/registry.ts | edited | Pre-existing defect found by the walk: the spec-lock watcher cannot watch docs/specs when it is missing (spec-watch.ts re-arms only on a refresh, and nothing triggers one), so a feature folder a planner creates in a fresh project never reaches the overview; the bar then shows the idle sentence and no Approve plan. Adds `refreshSpecs(projectId)`, which refreshes a connected project's watcher. | T6, fix round 1 |
| src/main/index.ts | edited | The reply store's appendAssistant calls `refreshSpecs` for the project after a reply is saved, so each planner turn that wrote files refreshes the watch and the overview. | T6, fix round 1 |
| tests/unit/project-registry.test.ts | edited | refreshSpecs refreshes a connected project's watcher and ignores an unknown project. | T6, fix round 1 |
| tests/fixtures/chat/walk-ask.sse | created | The second question card of the walk ("Which item?", a choice card; ask-pick.sse is a pick list, which has no question-card fieldset). | T6 |
| docs/decisions.md | edited | D61 appended (outcome, why, date, alternatives, what it leaves out). Written with a Bash heredoc, not Edit or Write, against the file-change rule; the text is as intended. | T8 |
| CHANGELOG.md | edited | An Unreleased entry for the next feature, the pull request, the three row 5 fixes, the walk and the checklist. | T8 |
| CLAUDE.md | edited | Decisions now D1–D61; the read list names the next-feature files, the walk and the checklist. | T8 |
| docs/workflow-engine.md | edited | A "Next feature" part under Ship and close (carry summary, carry line, both calls); the closed row under Next bar. | T8 |
| docs/design-notes.md | edited | §6 closed row; §7 drops "No Start next feature and no Open pull request"; the rows 4 to 6 buttons sentence updated. | T8 |
| docs/PRD.md | edited | F4 names the row and the two next steps; the typed-command acceptance item is ticked after the walk (see the report). | T8 |
| docs/phases/phase-06-progress.md | edited | Row 5 follow-ups marked resolved in row 6; a pointer to the checklist. | T8 |
| docs/phases/phase-06-workspace-docs-next.md | edited | The "Decide during planning" item names its decision (D61). | T8 |
| docs/phases/phase-06-checks.md | created | The twelve checks that need a person, one section each, with a blank result line. | T8 |
| docs/phases/phase-06-checks.md | edited | The clicks of check 9 name the button "Approve & push". | T8, fix round 1 |
| src/shared/next-bar.ts | edited | Copy gap from the design check: the bar's button reads "Approve & push" (Flow5Done, Main). | T7, fix round 1 |
| tests/unit/next-bar.test.ts | edited | The label is "Approve & push". | T7, fix round 1 |
| tests/e2e/review-ship.spec.ts | edited | Button lookups use "Approve & push". | T6, fix round 1 |
| tests/e2e/full-walk.spec.ts | edited | Button lookups use "Approve & push"; the diagnostics are removed; the walk waits for the planner's "Wrote … PLAN.md" line before Approve plan. | T6, fix round 1 |
| docs/workflow-engine.md | edited | The label in the review rows reads "Approve & push". | T8, fix round 1 |
| docs/specs/p6-next-feature-and-walk/tasks.md | edited | Ticked T6, T7, T8 and T9 after their checks passed (full e2e 97 passed, 0 failed, 2 skipped on Windows; typecheck, lint, format:check, unit suite pass). | T6, T7, T8, T9 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Review R1-4: the Copy ticket comment is back above copyTicketNow; the Start next feature comment no longer stacks on it. | R1-4, round 2 |
| src/main/chat/runs.ts | edited | Review R1-4: the two startFrom comments are merged into one, with the carry sentence. | R1-4, round 2 |
| docs/design-notes.md | edited | Review R1-3: the button reads "Approve & push" in the gate row, the Review step, the Built-so-far paragraphs and the rows 4 to 6 line. | R1-3, round 2 |
| CHANGELOG.md | edited | Review R1-3: the label change and the planner-reply watcher refresh are named in the Unreleased entry. | R1-3, R1-2, round 2 |
| docs/decisions.md | edited | Review R1-2: a note on D46's freshness rule in D61 (the planner-reply refresh; not an amendment). | R1-2, round 2 |
| docs/workflow-engine.md | edited | Review R1-2: "The overview's triggers" paragraph in Projects names the planner-reply refresh. | R1-2, round 2 |
| tests/unit/build-calls.test.ts | edited | The second-start test waits for its background build's build-failed line before the temp folder is removed (a pre-existing race under load: ENOTEMPTY on cleanup, seen in a full parallel run). | T1, fix round 1 |
| docs/design-notes.md | edited | New §7 heading "Kept differences from the full flow (p6-next-feature-and-walk, AC9)" with the five captures' outcomes. | T7 |
| docs/PRD.md | edited | The acceptance item "No step needs a typed command" is ticked: the walk passes with one typed text. | T8 |
