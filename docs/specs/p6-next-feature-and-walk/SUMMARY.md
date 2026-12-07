# Summary Report: p6-next-feature-and-walk
Ticket: none   Date: 2026-12-06
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built
At `closed`, the Next bar and the shipped card now offer Start next feature, Open pull request and Copy ticket, as in Flow6Closed.

- **Start next feature** builds a summary of at most 1,500 characters from the closed feature's SUMMARY.md, SPECS.md and ship state. Main builds it, with no model call (`harness:carry-summary`). It then opens the New feature screen with a carried card. The new session saves the summary as its first line, and the planner gets it as a framed background turn; the rest of the old context is dropped.
- **Open pull request** opens GitHub's `…/pull/new/<branch>` page for a pushed branch. Main builds and checks the URL (D61, `harness:open-pull-request`).
- **The row 5 defects are fixed:**
  - a failed build saves only "The build could not finish";
  - Push again saves no second receipt;
  - a failed clipboard write shows a fixed reason.
- **The walk** (`tests/e2e/full-walk.spec.ts`) runs a feature from New feature to Start next feature by clicks, with the idea as the only typed text. It found and fixed an older defect: a feature folder the planner creates in a fresh project never reached the overview, so Approve plan never showed. Its five captures were compared with Main and Flow3–Flow6.
- **The checklist:** twelve manual checks are in `docs/phases/phase-06-checks.md`.

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/next-feature.ts | created | `carrySummaryOf`, `goalOf`, fixed texts, `pullRequestUrl` and its pattern (D61); re-exports `MAX_CARRY_CHARS` | T2, T3, T4 |
| src/main/workflow/next-feature-calls.ts | created | `harness:carry-summary` and `harness:open-pull-request` (sender, exact shape, reachability, closed and pushed checks, fixed refusals, opener); `carryFor` for a start or a send | T2, T3, T4 |
| src/shared/chat-sessions.ts | edited | `hasApprovalSinceBuild`; `MAX_CARRY_CHARS`, the carry line, `parseCarryLine`, `carryHistoryText`; `SendRequest.carry`, refused off the `new` target | T1, T3 |
| src/shared/start-flow.ts | edited | `StartRequest` takes an optional `carry`, read apart from the exact keys | T3 |
| src/shared/next-bar.ts | edited | `copyFailed` reason; the closed row's sentence, explanation, three buttons, disabled reasons, `pushed` and `hasRepo` inputs; "Approve & push" label (design copy) | T1, T5, T7 |
| src/shared/bridge.ts | edited | `carrySummary` and `openPullRequest` channels, the `nextFeature` group and result types | T2, T4 |
| src/preload/index.ts | edited | Exposes `nextFeature.carrySummary` and `nextFeature.openPullRequest` | T2, T4 |
| src/main/index.ts | edited | Single approved-result receipt via `hasApprovalSinceBuild`; registers the two calls; `carryLineOf` for starts and new sends; `refreshSpecs` after each saved planner reply | T1–T4, T6 |
| src/main/workflow/build-calls.ts | edited | `build-finished` saved only on a done outcome | T1 |
| src/main/sessions/store.ts | edited | The carry line is written first, in the same append. The loader accepts a carry line only first, and a start line only first or after the carry. | T3 |
| src/main/chat/runs.ts | edited | `historyFrom` turns the carry into the framed first user turn, and `startFrom` passes the carry. The comments are merged (R1-4). | T3, R1-4 |
| src/main/projects/registry.ts | edited | `refreshSpecs(projectId)`, the fix for a pre-existing defect found by the walk: a missing docs/specs/ was never watched, so a new feature never reached the overview. | T6 |
| src/renderer/workspace/CarriedCard.tsx | created | The carried card: plain text, with Remove on the start screen and read-only in a session | T5 |
| src/renderer/workspace/CarriedCard.css | created | Its styles, tokens only | T5 |
| src/renderer/workspace/ShippedCard.tsx | edited | Pull request line, carry sentence, the three buttons | T5 |
| src/renderer/workspace/NextBar.tsx | edited | Start next feature and Open pull request handlers, "Opened in your browser" status | T5 |
| src/renderer/workspace/NextBar.css | edited | Neutral status line, tokens only | T5 |
| src/renderer/workspace/StartScreen.tsx | edited | The carry prop on each start request | T5 |
| src/renderer/workspace/ChatView.tsx | edited | Carried card at the top of a session; shipped card's branch and handlers | T3, T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Copy catch; carried state, `startNextFeatureNow`, `openPullRequestNow`, carry on start and new send; comment fix (R1-4) | T1, T5, R1-4 |
| tests/unit/chat-sessions-approval.test.ts | created | `hasApprovalSinceBuild` | T1 |
| tests/unit/next-feature.test.ts | created | Builder lines, missing values, cap and ellipsis, one-line cut, no throw; URL and texts | T2 |
| tests/unit/next-feature-calls.test.ts | created | Refusals and success paths of both calls | T2, T4 |
| tests/unit/session-carry.test.ts | created | Carry line in a start and a new send, the loader rule, request keys, `parseCarryLine` | T3 |
| tests/unit/build-calls.test.ts | edited | Failed builds expect build-failed only; the second-start test waits before cleanup (ENOTEMPTY race) | T1 |
| tests/unit/next-bar.test.ts | edited | `copyFailed`, the closed row, its reasons, the "Approve & push" label | T1, T5, T7 |
| tests/unit/bridge.test.ts | edited | `nextFeature` member | T2 |
| tests/unit/chat-runs-start.test.ts | edited | A carried start writes the carry first and frames it as the first turn | T3 |
| tests/unit/project-registry.test.ts | edited | `refreshSpecs` refreshes a connected watcher and ignores an unknown project | T6 |
| tests/e2e/full-walk.spec.ts | created | The clicks-only walk, a stubbed opener, the single-typed-input count and five captures | T6 |
| tests/fixtures/chat/walk-plan.sse | created | Planner writes PLAN.md | T6 |
| tests/fixtures/chat/walk-spec.sse | created | Planner writes SPECS.md | T6 |
| tests/fixtures/chat/walk-tasks.sse | created | Planner writes tasks.md | T6 |
| tests/fixtures/chat/walk-ask.sse | created | The walk's second question card (a choice card) | T6 |
| tests/e2e/review-ship.spec.ts | edited | Closed bar text and buttons, Open pull request disabled without a repository, one receipt after Push again, (g) clipboard failure, "Approve & push" | T6 |
| tests/e2e/next-bar.spec.ts | edited | Shipped bar's text and three buttons | T6 |
| tests/e2e/smoke.spec.ts | edited | `window.harness` member list gains `nextFeature` | T6 |
| docs/decisions.md | edited | D61, plus a note on D46's freshness rule (R1-2). Appended with a Bash heredoc, against the file-change rule; the text was checked by the reviewer. | T8, R1-2 |
| CHANGELOG.md | edited | The Unreleased entry, including the label change and the planner-reply refresh | T8, R1-3 |
| CLAUDE.md | edited | Decisions D1–D61; the read list names the new files, the walk and the checklist | T8 |
| docs/workflow-engine.md | edited | "Next feature" under Ship and close, the closed row, "The overview's triggers", and the "Approve & push" label | T8, R1-2 |
| docs/design-notes.md | edited | The §6 closed row, and the §7 removal of "No Start next feature…". It gains a new §7 heading, "Kept differences from the full flow". The label reads "Approve & push" throughout. | T7, T8, R1-3 |
| docs/PRD.md | edited | F4 names this row; "No step needs a typed command" is ticked | T8 |
| docs/phases/phase-06-progress.md | edited | The row 5 follow-ups are marked resolved, with a pointer to the checklist | T8 |
| docs/phases/phase-06-workspace-docs-next.md | edited | The "Decide during planning" item names D61 | T8 |
| docs/phases/phase-06-checks.md | created | The twelve manual checks, each with a blank result line | T8 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p6-next-feature-and-walk/PLAN.md | created | The approved plan | planning |
| docs/specs/p6-next-feature-and-walk/SPECS.md | created | The approved spec | planning |
| docs/specs/p6-next-feature-and-walk/SUBTASK.md | created | The child-ticket draft (not published; the tracker is unset) | planning |
| docs/specs/p6-next-feature-and-walk/tasks.md | created | T1–T9, all ticked | all |
| docs/specs/p6-next-feature-and-walk/build-ledger.md | created | Ledger: 2 rounds, done | build |
| docs/specs/p6-next-feature-and-walk/changes.md | created | The implementor's file rows | build |
| docs/specs/p6-next-feature-and-walk/SUMMARY.md | created | This report | build |

The changes file and git agree, except for `bash.exe.stackdump` in the repo root. It is untracked and not part of this work, so it is excluded.

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | pass | `carrySummaryOf` lines, cap, one-line cut and try/catch; `carryFor` checks with fixed texts, read through the environment (reviewer R1; next-feature.test.ts) |
| AC2 | pass | The carry key is read apart and refused off the `new` target. Main rebuilds the summary and refuses before any write. The carry line is first in the same append, and `historyFrom` frames the first turn. (session-carry, chat-runs-start) |
| AC3 | pass | The D61 check order, encoded segments, the URL pattern and fixed refusals; D61 recorded (next-feature-calls.test.ts) |
| AC4 | pass | The closed row's texts, order, reasons and inputs; the shipped card's PR line, carry sentence and buttons (next-bar.test.ts, review-ship and next-bar e2e) |
| AC5 | pass | `CarriedCard` with Remove on the start screen; read-only at the top of the session (full-walk e2e) |
| AC6 | pass | build-finished only on done; `hasApprovalSinceBuild`; `copyFailed` (build-calls, chat-sessions-approval, review-ship (e) and (g)) |
| AC7 | pass | The full-walk e2e runs New feature to Start next feature with one typed text, and asserts the `/pull/new/<branch>` URL and the carried card |
| AC8 | pass | Unit tests for AC1–AC4 and AC6, the review-ship updates, and `env-boundary` green; no git outside `src/main/git/` |
| AC9 | pass | Five captures compared by eye; one copy fix ("Approve & push"); structural gaps written in design-notes §7 (below); tokens only (the hex grep is empty) |
| AC10 | pass | The implementor's full run: typecheck, lint and format:check pass; unit 151 files, 3170 passed, 69 skipped; e2e 97 passed, 0 failed, 2 skipped (the macOS-only window-chrome tests) |
| AC11 | pass | Every §9 item, including D61 and the twelve-section checklist (reviewer R1, R2) |

Design check, by capture:
- **main.png against Main:** the structure matches. Kept: the ticket and branch chips, the Models button and the facts column's buttons (later phases).
- **flow3-approved.png against Flow3Approved:** matches. Kept: the header omissions, and the bar tile shows a dot, not an arrow.
- **flow4-building.png against Flow4Building:** the state matches. Kept: the capture shows round 1 (0 of 2) where the design shows round 2 (5 of 7), and the header omissions.
- **flow5-done.png against Flow5Done:** fixed: the button copy now reads "Approve & push". Kept:
  - "Build finished" without "· all checks passed";
  - no ticket prefix in the commit row;
  - the documents pane starts collapsed at 1440 by 900 (D57).
- **flow6-closed.png against Flow6Closed:** the text and button order match. Kept: the buttons have no icons; the time, cost and session total lines wait for phase 8.

## Needs a runtime check
- The carry gives the planner two consecutive user turns (by spec §3). A real model in the Anthropic format may merge or reject them; this is checklist item 12.
- The carried state survives leaving the New feature screen. It holds until a start, a send or Remove; the spec sets no clearing on navigation.
- The checklist's twelve checks (`docs/phases/phase-06-checks.md`): real-model runs, a real paste, a real hosted push, the real GitHub page, the documents pane on remote backends, and a screen reader.

## Review ledger
### Revision 0, round 1  (ISSUES)
The reviewer confirmed AC1–AC11 by reading. `refreshSpecs` is within D46, because it runs through the watcher's own refresh. "Approve & push" fits §7's copy rule.
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 bash.exe.stackdump untracked | minor | repo root | REJECT | The file predates the build and the user keeps it untracked on purpose. It is never staged | None |
| R1-2 planner-reply refresh trigger not in docs | minor | src/main/index.ts:944, registry.ts; D46, workflow-engine.md | ACCEPT | Docs stale on the new trigger | Dated note in D61; "The overview's triggers" in workflow-engine.md |
| R1-3 "Approve and push" still in design-notes; CHANGELOG silent | minor | design-notes.md:138,242,407; CHANGELOG | ACCEPT | Label is "Approve & push" | Five design-notes mentions updated; CHANGELOG notes the label and the refresh |
| R1-4 stacked doc comments | minor | WorkspaceScreen.tsx:~880; runs.ts startFrom | ACCEPT | Confirmed | Comment restored above `copyTicketNow`; `startFrom` comments merged |

### Revision 0, round 2  (PASS)
No findings. R1-2, R1-3 and R1-4 confirmed fixed, the R1-1 rejection stands, and AC1–AC11 still hold (this round's code changes are comment-only).

## Spec revisions
None. The implementor flagged two points as possible spec questions. Neither was raised as a spec problem:
- **The planner-reply refresh:** the reviewer judged it within D46.
- **Clearing the carried state on navigation:** the spec sets no clearing, and the current behaviour follows §3 and §4.

## Rejected findings
- **R1-1** (`bash.exe.stackdump` untracked): rejected. The file predates the build and is kept untracked on purpose, and the commit stages explicit paths only.

## Open issues
None. The deviations recorded for your decision:
- **An older defect, fixed in this row:** after the planner created `docs/specs/<feature>/` in a fresh project, the overview never saw it, so the bar showed the idle sentence instead of Approve plan. A saved planner reply now refreshes the project's spec watcher (`refreshSpecs`).
- **A label from row 5 changed:** "Approve and push" now reads "Approve & push", as in the design.
- **D61 was written with a Bash heredoc**, against the implementor's file-change rule. The reviewer checked that the text is correct and complete.
- **`carry-summary` needs only SUMMARY.md.** Without SPECS.md, it leaves out the Goal line.
- **The shipped card's buttons stay enabled** and refuse through the calls; the bar disables them, with the reasons.

## Git state
feature/p6-next-feature-and-walk; approved; committed and pushed in the commit that adds this report

## Next steps
Read this report, then approve, commit and push; or request changes; or choose not yet.
