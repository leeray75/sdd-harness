# Summary Report: p4-projects-design-match
Ticket: none   Date: 2026-11-30
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The Projects screen now follows `Projects.dc.html`:
- a full-height side panel flush right;
- Add project with its "+" above the grid at the right;
- the environment chip at the card's right, followed by the "…" menu;
- filled warning-token decision buttons on the cards and in Needs you;
- the "Projects" breadcrumb in the title bar.

The Where step fills the content width, as `Projects2Env.dc.html` draws it. The breadcrumb reads "Projects / Add project", with the current crumb highlighted.

The wizard has two steps (D49, amending D47): Where, then one page with these parts:
- a full-width folder row;
- the checks as compact rows, with an icon and an `sr-only` status word;
- "Rules for this project" beside the checks;
- a Next bar titled "Add <name>".

The name comes from the folder (`defaultProjectName`). The add request and main's checks are unchanged.

The macOS-only CI failure of `tests/unit/spec-watch.test.ts` (run 46426282182) is fixed in the test only. The test now edits again every 250 ms until `changed` is seen, within the 2 s limit.

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| tests/unit/spec-watch.test.ts | edited | The edit test edits again every 250 ms until `changed` arrives, within `WAIT_MS`, with a why-comment. The assertions are unchanged. | T1 |
| src/renderer/App.tsx | edited | Passes `['Projects']` to `TitleBar` on the Projects view. | T2 |
| src/renderer/titlebar.css | edited | Crumbs have a space on each side of "/", and the current crumb uses the primary text token. | T2 |
| src/renderer/projects/ProjectsScreen.tsx | edited | The header (Add project with "+") and the alert are in the main column, and the aside is a full-height sibling column. | T3 |
| src/renderer/projects/ProjectsScreen.css | edited | The aside is flush right and full height, the main column scrolls, there are side panel tokens, and decision buttons have the warning fill. | T3, T4 |
| src/renderer/projects/ProjectCard.css | edited | The chip is at the right, the action is 12 px semibold, and a disabled decision keeps the warning fill. | T4 |
| src/renderer/projects/add/AddProject.css | edited | No 880 px cap, and sizes from Projects2Env. Page 2 has the folder row, the two-column grid, check rows and rule rows. | T5, T7, T9 |
| src/renderer/projects/add/NextBar.tsx | edited | The arrow is a 16 px inline SVG, as drawn. | T5 |
| src/renderer/projects/add/view.ts | edited | Two steps; adds `FOLDER_NAME_REASON`, `folderName`, and `addBlock(root, checks, commitFormat)` in Design §3 order. `folderBlock`, `nameProblem` and `NAME_REASON` are removed. | T6 |
| tests/unit/add-project-view.test.ts | edited | Two pills; the `folderName` cases; the `addBlock` order with `C:\`, `/` and a line break. | T6 |
| src/renderer/projects/add/AddProjectWizard.tsx | edited | Two steps; the name comes from the folder; the rules are the right column; the Next bar is "Add <name>" with Add project and Back; focus goes to the heading on a step change. | T7, T9 |
| src/renderer/projects/add/FolderStep.tsx | edited | Full-width folder row; no name field; check rows with an SVG icon and an `sr-only` word; the two-column grid. | T7 |
| src/renderer/projects/add/RulesStep.tsx | edited | Now the right column, with the same controls, reasons and values. | T7 |
| src/renderer/projects/add/StepPills.tsx | edited | The comment says two pills (D49). | T7 |
| tests/e2e/add-project.spec.ts | edited | Two pills, no name field, "Add <name>", add on page 2, Back with focus; at 1440×900, the Where width and side-by-side columns. | T8 |
| tests/e2e/projects-screen.spec.ts | edited | The empty-state selector, plus a 1440×900 test: the breadcrumb, the aside flush and full height, the Add project icon, amber decisions. | T8 |
| tests/e2e/ssh-server-add.spec.ts | edited | The empty-state Add project is scoped to `.projects__empty`, because the header button shares the region. | T8 |
| tests/e2e/window-chrome.spec.ts | edited | The location reads "Projects" on the home page (Design §1). It isn't in Design §5's list, but the old assertion contradicts Design §1. | T8 |
| docs/decisions.md | edited | D49 added, and D47 marked "Amended by D49". | T10 |
| CLAUDE.md | edited | D1–D49. | T10 |
| README.md | edited | D1–D49. | T10 |
| docs/design-notes.md | edited | §7: two steps, the name from the folder, and the new "Kept differences" list with reasons. | T9, T10 |
| docs/workflow-engine.md | edited | The wizard paragraph notes D49. | T10 |
| docs/PRD.md | edited | F3: two steps, named after the folder. | T10 |
| docs/phases/phase-04-projects.md | edited | The wizard scope line follows D49. | T10 |
| CHANGELOG.md | edited | Unreleased: the Projects layout and the two-step wizard. | T10 |
| docs/phases/phase-04-progress.md | edited | D49; the This computer line corrected as deliberate; a new follow-up with the spec-watch run ids and fix. | T10 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p4-projects-design-match/PLAN.md | created | The approved plan. | planning |
| docs/specs/p4-projects-design-match/SPECS.md | created | The approved spec. | planning |
| docs/specs/p4-projects-design-match/SUBTASK.md | created | The child-ticket draft (the tracker is unset, so it isn't published). | planning |
| docs/specs/p4-projects-design-match/tasks.md | created | T1–T11, all ticked. | T1-T11 |
| docs/specs/p4-projects-design-match/build-ledger.md | created | The build ledger. | build |
| docs/specs/p4-projects-design-match/changes.md | created | The implementor's file record. It agrees with git. | T1-T11 |
| docs/specs/p4-projects-design-match/SUMMARY.md | created | This report. | build |

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | The `projects-screen` e2e at 1440×900 checks the aside's bounding box, the breadcrumb, the icon and the amber decisions. The capture matches Projects.png in layout. |
| AC2 | Met | The `add-project` e2e checks the Where cards are wider than 1100 px. `titlebar.css` sets the crumb spacing and the current token. The capture matches Projects2Env.png. |
| AC3 | Met | The e2e checks the two pills, the side-by-side columns, "Add <name>", the add on page 2, and Back. |
| AC4 | Met | The request uses `defaultProjectName(folder)` with the same fields. `add-project-calls.test.ts` is unchanged (the reviewer checked `git status`). |
| AC5 | Met | `add-project-view.test.ts` covers the reason order. Focus moves to the h1 on a step change (e2e on Back). Status is shown by an SVG shape plus an `sr-only` word. |
| AC6 | Met | The reviewer found no hex or rgb on added CSS lines, and the `design-tokens` e2e passes. |
| AC7 | Met | The captures are in the OS temp folder (`sdd-capture-out2`), and the kept differences with reasons are in design-notes §7. |
| AC8 | Met | D49, the D47 note, D1–D49, design-notes, workflow-engine, PRD F3, README, CHANGELOG, the phase doc and the progress file are all updated. The "three steps" grep still matches decision and history text (D47, D49, the progress history), which is deliberate. |
| AC9 | Met | The implementor ran typecheck, lint, format:check, test (104 files, 2337 passed, 69 skipped) and e2e (29 passed, 2 skipped), all exit 0, on Windows only. |
| AC10 | Partly met | Five local runs passed, and `spec-watch.ts` is unchanged. The PR's CI run on all four jobs, macOS included, is still to come. |

## Needs a runtime check
- **The PR's CI run on all four jobs.** The spec-watch retry on macOS (AC10) shows only there. If it fails on macOS again, treat it as a possible watcher defect, not timing.
- **A look at the screens yourself.** Check them at 1440×900 and at the minimum width of 1024, and check focus order after Back.
- **A long folder name is cut, not refused.** `defaultProjectName` truncates to 80 characters, so `folderName`'s length branch can never trigger.
- **`pnpm dev` was not run.** The visual check used the built app's captures.

## Review ledger
Covers every revision, copied from `docs/specs/p4-projects-design-match/build-ledger.md`.
### Revision 0, round 1  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

## Spec revisions
none

## Rejected findings
none

## Open issues
- **AC10 waits for the PR's CI run.**
- **Spec wording note (no change made).** Design §3 says `defaultProjectName('C:\')` is empty, but it returns `C:`. `folderName` treats a bare drive letter as no usable name, so the specified outcome holds.
- **Process slip.** The orchestrator set the ledger's `state: done` line with `sed`, not the Edit tool.

## Git state
feature/p4-projects-design-match: approved; committed and pushed in the commit that adds this report.

## Next steps
Approve, commit and push; then open the PR and wait for CI to pass on all four jobs before merging.
