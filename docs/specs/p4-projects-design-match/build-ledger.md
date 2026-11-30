# Build ledger: p4-projects-design-match
state: done
revision: 0
resume on approve: no
current round: 1 of 3, in revision 0
phase: reviewing
Implementor: ad71f9742338bdcbd, haiku    Reviewer: a93a7c7946dd84174, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation, revision 0
T1–T11 done and ticked. Checks: T1 spec-watch five runs, 10 passed each, `src/main/workflow` unchanged; typecheck, lint, format:check pass; `pnpm test` 104 files, 2337 passed, 69 skipped; `pnpm e2e` 29 passed, 2 skipped (a first run had two failures, fixed). Capture at 1440×900 in the OS temp folder (`sdd-capture-out2`). Notes from the report:
- `lastSegment('C:\\')` returns `C:`, not empty as Design §3 assumes; `folderName()` in view.ts treats a bare drive as no usable name, so the outcome is as specified. Wording only, no spec change raised.
- Focus goes to the page h1 "Add a project" (tabIndex -1) on each step change.
- Two files outside Design §5's list: `tests/e2e/window-chrome.spec.ts` (expected an empty breadcrumb on Projects) and one selector in `ssh-server-add.spec.ts`.
- The T10 grep for "three steps" still matches decision and history records (D47, D49, the progress history, a design-notes note); left as they are.
- Off-scale design values mapped to the nearest tokens (aside padding `--space-18`, 32 px small button, `--accent-soft` selected fill); listed as kept differences.
- `pnpm dev` not run; the visual check used the built app's capture.

## Revision 0, round 1  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

Reviewer found sound: AC4 (request shape, the `add-project-calls` test unchanged) and AC10 (`spec-watch.ts` unchanged); the `addBlock` order with `C:\`, `/` and a line break; tokens only; status by shape and `sr-only` word; focus on step change; the two extra e2e edits justified; docs match changes.md.
Needs a runtime check: the long-name branch in `folderName` is unreachable (defaultProjectName truncates to 80), so a long folder name is cut, not refused; the visual match at 1440×900, focus after Back, and the spec-watch retry on macOS.
Orchestrator looked at the three captures in `sdd-capture-out2`: they follow the drawings (flush-right aside, "+ Add project", chip at right, amber decisions, full-width Where, two pills, side-by-side checks and rules, "Add payments").

## Spec problems
none

## Carried findings
none
