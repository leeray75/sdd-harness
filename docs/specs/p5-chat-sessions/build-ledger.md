# Build ledger: p5-chat-sessions

state: done
revision: 0
resume on approve: no
current round: 2 of 3, in revision 0
phase: reviewing
Implementor: a1382aa527308d7da, haiku Reviewer: ab8d1bfc3988e669e, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation (Mode 1)

T1–T8 done and ticked; 33 rows in changes.md. Full check exit 0: typecheck, lint, format:check, unit (107 files, 2419 passed, 69 skipped), e2e (35 passed, 2 skipped). Implementor notes:

- `pnpm dev` checks of T4 and T5 replaced by a built-app screenshot at 1440×900 compared with Main.png, plus the e2e restart scenarios.
- Read `dev` in Design §7's refusal list as a session id (refused); `dev` stays a valid feature slug.
- Additions: a ResizeObserver keeps the list pinned to the bottom; a header whose id or project does not match its path is a header skip; messages past MAX_SESSION_MESSAGES on load count as skipped; the view is written only after the project's session list has loaded.
- `sessions.list` for an unknown project rejects with the fixed text; read and send return the refusal shape.
- `titleOf` splits on CR and LF only.
- The IME composition guard is not tested.
- The phase doc's row 2 name corrected to `p5-chat-sessions`; `docs/workflow.md` not stale.

## Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: after the first send on New feature, the new session is not in `sessionList`, so the derived selection is null until the re-list; the chat unmounts for a frame and the persist effect can save `selection: null` | minor (optional) | src/renderer/workspace/WorkspaceScreen.tsx:216, sendMessage ~311 | ACCEPT | Verified: nothing added `result.session` to `sessionList`, so the derived selection went null for a render and the persist effect could save it | sendMessage inserts `result.session` at the top of `sessionList` for the active project in the same batch as `setView`; the re-list still follows. Checks: typecheck, lint, format:check, unit (2419 passed), e2e (35 passed, 2 skipped), all exit 0 |

Runtime notes: the R1-1 flicker; `bash.exe.stackdump` untracked in the repo root, not part of the change, to be left out of the commit.

## Revision 0, round 2 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | | |

R1-1 verified resolved: the insert filters out the same id first (no duplicate on re-list), touches only the active project's list, and a refused send changes nothing. Runtime note: a list request already in flight before the send could in theory resolve between the insert and the version bump and drop the new session for one render; practically unreachable.

## Spec problems

- None.

## Carried findings

- None.
