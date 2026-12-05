# Build ledger: p5-new-feature-flow

state: done
revision: 0
resume on approve: no
current round: 2 of 3, in revision 0
phase: reviewing (loop ended: clean)
Implementor: ad6aaa3e95560190e, haiku Reviewer: a69aac77fd6784607, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation

- **Revision 0 (Mode 1).** T1–T9 are ticked. Checks: typecheck, lint, format:check, test (129 files, 2733 passed, 69 skipped), build, e2e (58 passed, 2 skipped). `changes.md` has 37 rows.
- **Deviations** reported by the implementor:
  - **The start call's name in main** is `ChatRuns.startFrom(request, reachable)`, because `start(project, session)` already exists. The IPC call is `sessions.start`, as specified.
  - **`StartResult` and `SpecFileList`** are in `src/shared/start-flow.ts`.
  - **The file list** uses `env.git.ignoredEntries(root)`. The spec's `env.ignoredEntries` does not exist.
  - **The ticket title** is cut to 200 characters in the renderer before the call.
  - **The chips and cards** wait for the tracker status ("Checking GitHub…").
  - **A fix in `ProjectSwitcher.tsx`:** it closes on a pointerdown outside, because a click on a disabled card fires no click event. This touches a shared component.
  - **The phase doc** was not edited. It already describes this row.
  - **A temporary baseline worktree** was left at `%TEMP%/sdd-base-wt`. Git no longer lists it, and the folder needs removing by hand.

## Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: After a token error, a successful reload following Connect GitHub never clears `error` or sets `loading`, so the old alert and Connect GitHub stay on screen, and the empty and no-match notes stay hidden. Only Refresh resets the view (AC4). | major | `src/renderer/workspace/StartScreen.tsx:110-133`, `:478-482` | ACCEPT | Confirmed: `load` never cleared `error` on success | `setError(null)` in `load`'s success branch; a new e2e (a 401 list, then the list, then Connect GitHub and Close) asserts the alert and the button are gone and #7 is listed. Checks: typecheck, lint, format:check, build, and the new-feature-flow e2e (8 passed). The full e2e was not run again. |

**Reviewer notes, which need a runtime check:**
- **ProjectSwitcher:** after a pointerdown outside, focus goes to the trigger in a `setTimeout(0)`. Check that a press on an outside text field does not end with focus on the trigger, and that a press on the trigger does not close and reopen the popover.
- **Disabled cards:** whether a disabled card shows `:focus-visible` and keeps its reason readable at 1440×900.

## Revision 0, round 2 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

The reviewer verified that R1-1 is fixed, and found no new defect. The ProjectSwitcher runtime check still stands.

## Spec problems

- None.

## Carried findings

- None.
