# Summary Report: p5-new-feature-flow

Ticket: none   Date: 2026-12-05
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

New feature in the Workspace now opens a start screen (D55) in place of an empty chat. It has three readiness chips (the model, GitHub, the project), three ways in, and "Or continue" links.

- **Start from a ticket.** An app-drawn picker lists the user's assigned open GitHub issues, hiding any that a SPECS.md already names (D54, amended). It has search and Refresh, the fixed error texts, and Connect GitHub. "Use this ticket" starts a session whose first line is a new start line, shown as a "Picked #n · title" receipt, and the planner's first prompt tells it to read the issue with `read_ticket`.
- **I already have a spec.** It starts from a Markdown file in the project, listed through the environment within the limits, or from pasted text. The file shows an "Imported <path>" receipt; pasted text shows a "Pasted a spec" receipt with a bubble.
- **Describe an idea.** It focuses the message box, and a typed send works as before.
- **When a way is not ready**, it is disabled with its reason. The start call refuses as `send` does, before any write, and logs no path, title, number or text.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/start-flow.ts | created | The start contract: request and line types and guards, `isSpecImportPath`, `START_REASONS`, `StartResult`, `SpecFileList`, the prompt, receipt and title texts, `ticketHasSpec`, `readinessOf` | T1, T5, T9 |
| src/shared/chat-sessions.ts | edited | `ChatItem` gains the start kind | T2 |
| src/main/sessions/store.ts | edited | The start line is read as the first item only; `createStartedSession`, with the paste bubble in one append | T2, T9 |
| src/main/chat/runs.ts | edited | `startFrom` (the start call), and the history builder's start prompt with no duplicate paste text | T3, T5 |
| src/main/chat/spec-files.ts | created | `listSpecFiles`: Markdown files through the environment, with the depth, count and skip limits | T4, T5 |
| src/main/tracker/service.ts | edited | `listIssues` hides the specced issues; it returns the list unfiltered when the scan fails | T4, T9 |
| src/shared/bridge.ts | edited | The `sessionsStart` and `specFiles` channels and members | T5 |
| src/preload/index.ts | edited | Exposes `sessions.start` and `projects.specFiles` | T5 |
| src/main/index.ts | edited | The two handlers, main window only | T5 |
| src/renderer/workspace/StartScreen.tsx | created | The start screen, the ticket view and the spec view; R1-1 fix (a good list clears an earlier error) | T6, T7, T9, R1-1 |
| src/renderer/workspace/StartScreen.css | created | Tokens-only styles | T6, T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Shows the start screen on the New item; switches to the new session on a start | T6 |
| src/renderer/workspace/ChatView.tsx | edited | The start receipt | T2, T6 |
| src/renderer/workspace/MessageBox.tsx | edited | The `focusKey` prop for Describe an idea | T6 |
| src/renderer/workspace/ProjectSwitcher.tsx | edited | Closes on a press outside, not only on a click (a disabled card fires no click) | T9 |
| tests/unit/start-flow.test.ts | created | The start contract | T1, T9 |
| tests/unit/session-start.test.ts | created | The start line in the store | T2, T9 |
| tests/unit/chat-runs-start.test.ts | created | The start call, the history and the log line | T3, T9 |
| tests/unit/spec-files.test.ts | created | The file list, with a fake environment | T4, T9 |
| tests/unit/tracker-specs-filter.test.ts | created | The specced-issue filter | T4, T9 |
| tests/unit/bridge.test.ts | edited | The new channels and members | T5 |
| tests/e2e/smoke.spec.ts | edited | The new members | T5 |
| tests/e2e/new-feature-flow.spec.ts | created | Scenarios 1–7 of Design §9 and the screenshots; scenario 8 added for R1-1 | T7, R1-1 |
| docs/decisions.md | edited | D55, and the notes under D51, D53 and D54 | T8 |
| CHANGELOG.md | edited | The Unreleased entry | T8 |
| CLAUDE.md | edited | D1–D55, and the start flow files in the reading list | T8 |
| README.md | edited | The status and the decisions range | T8 |
| docs/PRD.md | edited | F4's Built so far | T8 |
| docs/workflow-engine.md | edited | Chat sessions (the start line, the call, the file list) and Tracker (the filter) | T8 |
| docs/design-notes.md | edited | §7: Built so far for steps 1–2, and the kept differences of the start screen | T8 |
| docs/phases/phase-05-progress.md | edited | The D55 line and the row 6 follow-ups | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p5-new-feature-flow/PLAN.md | created | The approved plan | - |
| docs/specs/p5-new-feature-flow/SPECS.md | created | The approved spec | - |
| docs/specs/p5-new-feature-flow/SUBTASK.md | created | The child-ticket draft (tracker skipped) | - |
| docs/specs/p5-new-feature-flow/tasks.md | created | The tasks, all ticked | all |
| docs/specs/p5-new-feature-flow/build-ledger.md | created | The build ledger | - |
| docs/specs/p5-new-feature-flow/changes.md | created | The implementor's change rows | all |
| docs/specs/p5-new-feature-flow/SUMMARY.md | created | This report | - |

Git and `changes.md` agree on every file. `bash.exe.stackdump` is a stray untracked file and is not committed.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | D55 and the notes under D51, D53 and D54 in `docs/decisions.md` |
| AC2 | Met | `StartScreen` on the New item; e2e scenarios 1 and 5; the cards screenshot |
| AC3 | Met | `readinessOf` tests; e2e scenarios 2 and 6 |
| AC4 | Met | The tracker filter tests; e2e scenarios 1, 7 and 8 (R1-1) |
| AC5 | Met | The chat-runs-start tests (exact prompt); e2e scenario 1 (the receipt, and `read_ticket` reaching the fake GitHub server) |
| AC6 | Met | The spec-files and start-flow path tests; e2e scenarios 3 and 4 |
| AC7 | Met | The `focusKey` focus; e2e scenario 5 |
| AC8 | Met | The chat-runs-start refusal and log tests |
| AC9 | Met | The session-start tests (first-only, skipped and counted); the history test |
| AC10 | Met | Tokens only, real elements, Escape-to-Back; the screenshots compared by eye with Flow0Empty and Flow1Start; kept differences in design-notes §7 |
| AC11 | Met | Network calls in main only; the fake servers only; `env-boundary` passes |
| AC12 | Met | Every doc of Design §10 is in the diff (the phase doc was not stale) |
| AC13 | Met | typecheck, lint, format:check, test (129 files, 2733 passed), build and e2e (58 passed, 2 skipped) before R1-1; after R1-1, typecheck, lint, format:check, build and the new-feature-flow e2e (8 passed). The full e2e was not run again after R1-1, so CI confirms it |

## Needs a runtime check

- **ProjectSwitcher:** after a pointerdown outside, focus returns to the trigger in a `setTimeout(0)`. Check that a press on an outside text field (the message box, a start-view search field) does not end with focus on the trigger, and that a press on the trigger does not close and reopen the popover.
- **Disabled cards:** whether a disabled start card shows `:focus-visible` and keeps its reason readable at 1440×900 (`test-results/new-feature-flow/`).
- **The full e2e** after the R1-1 fix: CI runs it.
- **Real runs:** a real GitHub token and repository through the picker, and a real model reading the ticket with `read_ticket` or a file with `read_file`. The tests use the fake servers only.
- **Housekeeping:** the implementor left a temporary baseline checkout at `%TEMP%\sdd-base-wt` (no longer in `git worktree list`). Remove the folder by hand.

## Review ledger

### Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: after a token error, a reload following Connect GitHub kept the old alert and the Connect GitHub button | major | `src/renderer/workspace/StartScreen.tsx` (TicketView `load`) | ACCEPT | `load` never cleared `error` on success | `setError(null)` on success; e2e scenario 8 |

### Revision 0, round 2 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

## Spec revisions

None.

## Rejected findings

None.

## Open issues

None. Deviations the reviewer accepted:
- **The start call's name:** main's call is `startFrom`, because `start(project, session)` exists. The IPC call is `sessions.start`, as specified.
- **Shared types:** `StartResult` and `SpecFileList` are in `start-flow.ts`.
- **Ignored entries:** the file list uses `env.git.ignoredEntries`. The spec's `env.ignoredEntries` does not exist.
- **The ticket title** is cut to 200 characters in the renderer.
- **The chips and cards** wait for the tracker status ("Checking GitHub…").
- **The switcher fix** changes a shared component: `ProjectSwitcher` now closes on pointerdown outside.

## Git state

Branch feature/p5-new-feature-flow. Approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, then check CI. Or request changes, or not yet.
