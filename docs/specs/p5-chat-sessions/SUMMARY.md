# Summary Report: p5-chat-sessions

Ticket: none Date: 2026-12-02
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

- **Sessions in main (D51).** Main now owns chat sessions. Each one is an append-only JSON-lines file in app data, at `sessions/<project>/<session>.jsonl`.
  - The file starts with a versioned header, and holds one line per message.
  - Limits: 16,000 characters per message, and 2,000 messages or 4 MB per session.
  - Repair: a missing trailing newline is fixed before the next append, and appends to one session run in a queue.
  - Damaged files: a corrupt or truncated line is skipped and counted, without logging the message text.
  - The last selected project and feature, or session, is kept in `workspace.json`. This replaces D50's "nothing stored".
- **IPC.** The renderer reaches the sessions through five sender-checked IPC calls, each with an exact-key parser, and a `sessionsChanged` push.
- **The chat.** The Workspace's Chat region shows:
  - date separators;
  - user bubbles;
  - assistant cards with Copy;
  - the message box, with a disabled "+", Enter to send and Shift+Enter for a new line.
- **New feature.** The first send on New feature creates a chat-only session. It is listed under In progress, titled by that first message.
- **Restore.** Reopening the app restores every session, the selection and the scroll position.
- **Unreachable projects.** The session is read-only: the box is disabled with the reason, and main refuses a send.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/chat-sessions.ts | created | Shared contract: types, limits, `CHAT_REASONS`, request and line parsers, `titleOf`, date texts, `sessionItem` | T1 |
| src/shared/workspace-sidebar.ts | edited | Optional `session` field on `SidebarItem` | T1 |
| tests/unit/chat-sessions.test.ts | created | Parsers, `titleOf`, date texts, `sessionItem` | T1 |
| src/main/sessions/store.ts | created | The session store: files, appends with newline repair and queues, limits, skips, `workspace.json` | T2 |
| tests/unit/session-store.test.ts | created | Store tests in a temp folder; the 4 MB test seeds a file near the limit | T2, T8 |
| tests/unit/env-boundary.test.ts | edited | `src/main/sessions/store.ts` in the allowed set; three app-data stores | T2 |
| src/shared/bridge.ts | edited | Five channels, `sessionsChanged`, `HarnessBridge.sessions` | T3 |
| src/preload/index.ts | edited | The `sessions` member | T3 |
| src/main/index.ts | edited | The store created and loaded before the window, five handlers with the sender check and parsers, reachability from the registry, `sessionsChanged` after a write | T3 |
| tests/unit/bridge.test.ts | edited | The exposed-member list gains `sessions` | T3 |
| src/renderer/workspace/ChatView.tsx | created | Separators, bubbles, assistant cards with Copy, empty and skipped lines, scroll to the latest | T4 |
| src/renderer/workspace/MessageBox.tsx | created | "+" disabled, textarea, Send, Enter / Shift+Enter, IME guard, refusal line, read-only state | T4 |
| src/renderer/workspace/Chat.css | created | Token-only chat styles, the 800 px column | T4 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Restore once, list and read sessions, push refresh, session selection, New → session after the first send (with the R1-1 fix), persist the view | T5, R1-1 |
| src/renderer/workspace/Sidebar.tsx | edited | The session selection and chat-only items | T5 |
| src/renderer/workspace/Workspace.css | edited | The chat region as a flex column | T5 |
| tests/e2e/chat-sessions.spec.ts | created | Design §7 scenarios 1–5 (as three tests) | T6 |
| tests/e2e/design-tokens.spec.ts | edited | Chat colours and sizes; `launch` takes an optional app-data folder | T6 |
| tests/e2e/smoke.spec.ts | edited | The exposed-member list gains `sessions` | T8 |
| CHANGELOG.md | edited | Chat sessions entry under Unreleased | T7 |
| CLAUDE.md | edited | Read-first D1–D51, item 5 names the chat sessions, three app-data stores | T7 |
| docs/decisions.md | edited | D51 | T7 |
| docs/PRD.md | edited | F4 "Built so far" | T7 |
| README.md | edited | Status line and D1–D51 | T7 |
| docs/design-notes.md | edited | §7 built part, kept differences, the stale D50 line | T7 |
| docs/workflow-engine.md | edited | "Chat sessions" section | T7 |
| docs/phases/phase-05-progress.md | edited | D51 under Decisions added; row 2 follow-ups | T7 |
| docs/phases/phase-05-workspace-shell-chat.md | edited | Row 2's name corrected from `p5-chat-core` to `p5-chat-sessions` | T7 |

Not part of the work: `bash.exe.stackdump`, an untracked crash dump in the repo root. It is not in `changes.md` and is left out of the commit.

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p5-chat-sessions/PLAN.md | created | The approved plan | — |
| docs/specs/p5-chat-sessions/SPECS.md | created | The approved spec | — |
| docs/specs/p5-chat-sessions/SUBTASK.md | created | The child-ticket draft (kept local, no tracker) | — |
| docs/specs/p5-chat-sessions/tasks.md | created | T1–T8, all ticked | T1–T8 |
| docs/specs/p5-chat-sessions/build-ledger.md | created | Build ledger | — |
| docs/specs/p5-chat-sessions/changes.md | created | The implementor's change rows | — |
| docs/specs/p5-chat-sessions/SUMMARY.md | created | This report | — |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Pass | D51 in `docs/decisions.md`: the state model, files, format, limits, `workspace.json`, and the alternatives not taken |
| AC2 | Pass | `send` in the store and handler. The first New-feature send creates a `feature: null` session, listed with `start` and selected. A feature's first send creates its session. Covered by e2e scenario 1 |
| AC3 | Pass | The restart e2e: same app data, the session, selection and message restored, scrolled to the bottom |
| AC4 | Pass | The disabled box with `READ_ONLY_TEXT`; main refuses with `unreachable`, and nothing is written. Covered by unit tests and the e2e on the unreachable SSH project |
| AC5 | Pass (e2e token check, plus a by-eye screenshot) | `design-tokens` chat test; Copy verified through the clipboard in e2e. The avatar tile uses `accent/selected`, a kept difference in design-notes §7 |
| AC6 | Pass | Sender check and exact-key parsers on all five handlers; fixed reasons; skipped lines counted and logged by file name only. The reviewer confirmed this |
| AC7 | Pass (static) | Only the Design §2 keys are written (unit test); no text in logs; `aria-live="polite"`; real controls. Contrast and focus ring not checked by eye in `pnpm dev` |
| AC8 | Pass | typecheck, lint, format:check, unit (107 files, 2,419 passed, 69 skipped) and e2e (35 passed, 2 skipped), all exit 0, as reported by the implementor after round 1's fix. env-boundary allows only the new store |
| AC9 | Pass | CHANGELOG, D51, CLAUDE.md, PRD F4, README, design-notes §7, workflow-engine, the phase doc and the progress file. `docs/workflow.md` checked and not stale |

## Needs a runtime check

- **Live checks not run.** The `pnpm dev` checks of T4 and T5 were not run live. A built-app screenshot at 1440×900, compared by eye with `Main.png`, and the e2e restart scenarios stood in for them.
- **A one-render race after the first send.** A list request already in flight before a first New-feature send could, in theory, resolve between the insert and the version bump, and drop the new session for one render. The reviewer judged this practically unreachable.
- **The IME guard is untested.** Enter during IME composition doing nothing (`nativeEvent.isComposing`) is implemented, but no test covers it.
- **The 4 MB read cut** can split a line. That partial line is counted as skipped, as the spec says.

## Review ledger

Covers every revision, copied from `docs/specs/p5-chat-sessions/build-ledger.md`.

### Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: after the first send on New feature, the new session is not in `sessionList`, so the derived selection is null until the re-list. The chat unmounts for a frame, and the persist effect can save `selection: null` | minor (optional) | src/renderer/workspace/WorkspaceScreen.tsx:216, sendMessage ~311 | ACCEPT | Verified: nothing added `result.session` to `sessionList` | `sendMessage` inserts `result.session` at the top of the active project's list in the same batch as `setView`; the re-list still follows. Full check rerun, exit 0 |

### Revision 0, round 2 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | | |

The reviewer verified the fix:
- the insert filters out a matching id, so there is no duplicate after the re-list;
- it touches only the active project's list;
- a refused send changes nothing.

**The implementor's readings of the spec, which the reviewer accepted:**
- `dev` is refused as a session id but accepted as a feature slug.
- `sessions.list` rejects with the fixed text for an unknown project.
- `titleOf` splits the first line on CR and LF only.

**Its additions beyond the spec text:**
- The list stays pinned to the bottom when it resizes.
- A header that does not match the file's path is a header skip.
- Messages past the limit on load count as skipped.
- The view is saved only after the session list has loaded.

## Spec revisions

none

## Rejected findings

none

## Open issues

none

## Git state

Branch `feature/p5-chat-sessions`: approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push; or request changes; or not yet.
