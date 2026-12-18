# Summary Report: p9-pilot-metrics
Ticket: none   Date: 2026-12-18
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built
The app now records the events the five PRD success metrics need, on this computer only, in a pilot record `pilot-metrics.json` kept 13 months (G1, D73). A "Pilot metrics" section at the end of the Usage and budgets tab shows the five metrics with their targets and a word each, with a baseline field (G2). Each refused tool call in the Builds Activity panel can be marked as wrongly blocked and undone, and the mark survives Start build and close (G3). Export pilot report, on the section and in the Ctrl/Cmd+K menu, saves one Markdown file of counts and times with features numbered and no names, code, prompts or targets (G4). D73, `docs/pilot-metrics.md`, the PRD open question and the other docs are updated (G5).

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/pilot-metrics.ts | created | Record types and parser, 13-month cut, the five computations, metric rows, request parsers, fixed reasons and the Markdown report (pure) | T1, T3 |
| src/main/pilot/store.ts | created | Pilot record over the local environment and writeFileAtomic: set-aside of a bad file, cut, once-only events, baseline, report writer | T2, T3 |
| src/main/pilot/calls.ts | created | Read, baseline save, mark and undo, first-ship answer, export through the save dialog (Cancel writes nothing) | T3 |
| src/main/pilot/hooks.ts | created | First start, spec ready, spec approved with its head, the two gate checks, marked done, refused calls | T4 |
| src/shared/bridge.ts | edited | Channels, push, result types and the `pilot` namespace; round 1: comments back on their own members | T3, R1-4 |
| src/preload/index.ts | edited | The `pilot` namespace and push listener | T3 |
| src/main/index.ts | edited | Store, calls and hooks at start; six IPC handlers; save dialog; hooks wired; round 1: the done event is saved before the shipped receipt | T3, T4, R1-1 |
| src/main/workflow/ship.ts | edited | `onGate`: Approve result hands the gate checks and branch head to the pilot record before the commit | T4 |
| src/main/human/ship-handlers.ts | edited | Passes the gate checks to the hook | T4 |
| src/main/projects/overview.ts | edited | Optional `onFolders` after each scan, for the spec-ready hook | T4 |
| src/renderer/models/pilot-view.ts | created | The section's view rules (pure) | T5 |
| src/renderer/models/PilotSection.tsx | created | The Pilot metrics section: five rows, baseline field, Save and Clear, Export with announcements | T5 |
| src/renderer/models/UsagePage.tsx | edited | Renders the section last on the tab | T5 |
| src/renderer/builds/pilot-marks.ts | created | Mark state hook: reads marks, sets mark or undo, announces each change | T6 |
| src/renderer/builds/ActivityLog.tsx | edited | "Mark as wrongly blocked" or the marked state with Undo on refused lines | T6 |
| src/renderer/builds/ActivityLog.css | edited | Styles for the mark (tokens only); appended through the shell, content checked by the reviewer | T6 |
| src/renderer/builds/BuildsPage.tsx | edited | Passes the marks to the Activity panel | T6 |
| src/renderer/workspace/FirstShipQuestion.tsx | created | One-time first-ship question (Yes, No, Skip); round 1: asks again on each pilot change | T7, R1-1 |
| src/renderer/workspace/ShippedCard.tsx | edited | Renders the question for the card's project and feature | T7 |
| src/renderer/workspace/ChatView.tsx | edited | Carries the project id to the shipped card | T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Passes the project id to the chat build view | T7 |
| src/shared/action-menu.ts | edited | "Export pilot report" entry | T8 |
| src/renderer/shell/pilot-export.ts | created | The export as the action menu runs it, with announcements | T8 |
| src/renderer/App.tsx | edited | `runEntry` maps the new entry to the export | T8 |
| tsconfig.node.json | edited | Excludes the two new render tests, like the other render tests | T6, T7 |
| tsconfig.web.json | edited | Includes the two new render tests | T6, T7 |
| tests/unit/pilot-metrics.test.ts | created | Pure module tests, including the report with no names; rewritten through a script during a typecheck fix, content checked by the reviewer | T1 |
| tests/unit/pilot-store.test.ts | created | Store tests | T2 |
| tests/unit/pilot-calls.test.ts | created | Call tests, including Cancel and write failure | T3 |
| tests/unit/pilot-hooks.test.ts | created | Hook tests, both gate checks failing, no-target rule | T4 |
| tests/unit/pilot-section-view.test.ts | created | Section view rules | T5 |
| tests/unit/pilot-marks-render.test.ts | created | Mark render tests | T6 |
| tests/unit/first-ship-question-render.test.ts | created | Question render tests | T7 |
| tests/unit/action-menu.test.ts | edited | Expected entries include the export | T8 |
| tests/unit/action-menu-render.test.ts | edited | Expected entries include the export | T8 |
| tests/unit/bridge.test.ts | edited | The harness global gains `pilot` | T3 |
| tests/unit/log-regions-source.test.ts | edited | Expects the Activity panel's `marks` prop | T6 |
| tests/e2e/pilot-metrics.spec.ts | created | Section, baseline, export (file, cancel, menu), mark with restart and Undo, at 1280 by 680 | T9 |
| tests/e2e/accessibility.spec.ts | edited | Axe scans of the section and the Activity mark | T9 |
| tests/e2e/full-walk.spec.ts | edited | Round 1: answers the first-ship question after Mark as done and checks the record | R1-2 |
| docs/decisions.md | edited | D73 | T10 |
| docs/pilot-metrics.md | created | What each metric counts, the baseline by hand, what the report holds and never holds | T10 |
| docs/PRD.md | edited | Open question answered | T10 |
| CHANGELOG.md | edited | Unreleased entry | T10 |
| CLAUDE.md | edited | D1–D73 and the pilot files | T10 |
| README.md | edited | Status, D1–D73, docs row | T10 |
| docs/design-notes.md | edited | Pilot section, Activity mark, first-ship question, kept differences | T10 |
| docs/phases/phase-09-progress.md | edited | D73, row 5 question settled, follow-ups (status and commit not filled) | T10 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-pilot-metrics/PLAN.md | created | Approved plan | planning |
| docs/specs/p9-pilot-metrics/SPECS.md | created | Approved spec | planning |
| docs/specs/p9-pilot-metrics/SUBTASK.md | created | Draft ticket (not published; tracker unset) | planning |
| docs/specs/p9-pilot-metrics/tasks.md | created | T1–T11, all ticked | all |
| docs/specs/p9-pilot-metrics/build-ledger.md | created | The build ledger | build |
| docs/specs/p9-pilot-metrics/changes.md | created | The implementor's file list (it lists `pilot-section-view.test.ts` twice) | build |
| docs/specs/p9-pilot-metrics/SUMMARY.md | created | This report | build |

`bash.exe.stackdump` (untracked, repo root) predates this work and is not part of it.

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 record | Met | `src/main/pilot/store.ts`; no node:fs under `src/main/pilot/`; env-boundary test unchanged and passing; set-aside and cut in `pilot-store.test.ts` |
| AC2 events | Met | `src/main/pilot/hooks.ts`; `pilot-hooks.test.ts`; spec ready on `spec-drafted`, deduplicated |
| AC3 gate checks | Met | `ship.ts` `onGate` before the commit; both failures in `pilot-hooks.test.ts`; a hand commit after approval counts as missed (D73, `docs/pilot-metrics.md`) |
| AC4 metric 1 | Met | `FirstShipQuestion.tsx`; render tests; full walk answers it once |
| AC5 metric 2 | Met | Median and percentage in `pilot-metrics.ts`; baseline field and e2e |
| AC6 metric 3 | Met | `pilot-metrics.ts` and unit tests |
| AC7 metric 4 | Met | Activity mark and Undo; e2e survives a restart |
| AC8 metric 5 | Met | Read from the usage store; "Not used" tested |
| AC9 section | Met | `PilotSection.tsx`; e2e |
| AC10 export | Met | Save dialog, file name, Cancel, no-names unit test, announcements; e2e export to a temp file |
| AC11 action menu | Met | `action-menu.ts`; unit tests; e2e menu export |
| AC12 accessibility and layout | Met | Two new axe scans; e2e at 680 px, 3 repeats |
| AC13 tests | Met | typecheck, lint, format:check pass; `pnpm test` 246 files, 4418 passed, 69 skipped; e2e: pilot-metrics and full-walk 12/12 at 680 px. CI not yet run |
| AC14 docs | Met | D73, `docs/pilot-metrics.md`, PRD, CHANGELOG, CLAUDE.md, README, design notes, progress file |

## Needs a runtime check
- The full local e2e suite was not run; only the pilot, accessibility and full-walk files. CI runs all of it on the three systems.
- With a real build: a blocked tool call, marked, still shows as marked after Start build and after close.

## Review ledger
### Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 race can hide the first-ship question | major | src/main/index.ts, FirstShipQuestion.tsx | ACCEPT | The receipt mounted the card before the done event was saved | Done event saved first; the card re-asks on each pilot change |
| R1-2 no e2e for the first-ship question | major | tests/e2e/pilot-metrics.spec.ts | ACCEPT | The clicks-only walk already reaches the shipped card | Full walk answers it and checks the record |
| R1-3 stray bash.exe.stackdump | minor | repo root | REJECT | Predates the work; the user's standing instruction is not to touch it | none |
| R1-4 doc comment on the wrong member | minor | src/shared/bridge.ts | ACCEPT | Confirmed | Comments moved |

### Revision 0, round 2  (PASS)
No findings.

### After approval: CI round (PASS)
PR 74's first CI run failed on Windows and Linux in `tests/e2e/smoke.spec.ts`: its list of `window.harness` members lacked `pilot` (macOS was cancelled, no hosted runner). The fix adds `pilot`; no other exhaustive list needed it; the reviewer passed it. Committed in a follow-up commit.

### After approval: second CI round (PASS)
The second run failed only on Windows: a unit test in `tests/unit/env-ssh.test.ts` that runs real git hit the 5-second default limit on a stalled runner, the cause row 3a fixed elsewhere. The git-starting tests of `env-ssh`, `command-protect`, `command-acceptance` and `env-container` now have the 60-second limit, with a CHANGELOG Fixed line; no assertion or app code changed; the reviewer passed it.

## Spec revisions
none

## Rejected findings
- R1-3: delete `bash.exe.stackdump`. Rejected because you asked that it never be touched; it is not committed.

## Open issues
- Rule slip, disclosed: two files were written through the shell (`tests/unit/pilot-metrics.test.ts` by a script, `ActivityLog.css` by an append) instead of the edit tools. The reviewer read both and found them correct.

## Git state
Branch `feature/p9-pilot-metrics`; approved; committed and pushed in the commit that adds this report. The branch also carries the two progress commits from main (`5c7d0ec`, `3dd5204`).

## Next steps
Approve, commit and push, then open the pull request and wait for CI on all four jobs; or request changes.
