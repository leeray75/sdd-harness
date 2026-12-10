# Summary Report: p7-decision-screens

Ticket: none   Date: 2026-12-09
Outcome: Clean
Review rounds: 2 of 3 in revision 0; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

**The spec-problem record (G1).** A spec problem now records three extra texts:
- the spec's words;
- the source they conflict with;
- a suggested fix.

They come from the reviewer's spec line, evidence and suggested fix, or from a tolerant parse of the writer's line. The ledger writes them as indented sub-lines, and a ledger without them still reads. Both agents' prompts now ask them to name the conflicting source.

**The approved copy (G2, D63).** When the person chooses Revise the spec, the controller reads the approved `SPECS.md` and `tasks.md` before the files unlock, and keeps them in memory only. The build state call returns the copy only while the revised spec waits for approval.

**The derivation (G3).** A pure module, `src/shared/decision-screens.ts`, works out:
- which screen to show;
- the cards, with fallback texts;
- the choices, with Revise disabled when no revisions are left;
- the hint or the capped line diff;
- the proposed tasks;
- the round-limit rows.

**The screens (G4).** The Builds page draws the spec-problem screen or the round-limit screen in place of its main column. Each choice runs the existing calls.

**The design check (G5).** All three Build screens were captured at 1440 by 900 and compared with their designs. The kept differences are listed in design-notes §7.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/build-docs.ts | edited | `SpecProblem` gains `specText`, `source`, `suggestion`; `specProblemFieldsOf` (tolerant writer parse); `renderLedger` writes the sub-lines | T1 |
| src/shared/build-run.ts | edited | `specProblemDetailOf` reads the last problem, its fields and step; `specProblemOf` unchanged in behaviour; `RevisionBase` type | T1, T2 |
| src/main/workflow/build-loop.ts | edited | `pauseOnProblem` fills the fields; Revise reads the copy before the move; cleared on approval and in `finish()`; `revisionBase()`; `revision-base-missing` line on a failed read | T1, T2 |
| src/agent/jobs/writer.ts | edited | A NEEDS-SPEC-CHANGE line names the source as `conflicts with <source>: "<text>"` | T1 |
| src/agent/jobs/reviewer.ts | edited | A spec-change finding's evidence names and quotes the conflicting source | T1 |
| src/shared/build-activity.ts | edited | App event `revision-base-missing` with its parser and text | T2 |
| src/shared/bridge.ts | edited | `BuildStateResult.revisionBase` | T2 |
| src/main/workflow/build-calls.ts | edited | The state call returns `revisionBase` only while `awaitingRevision()` | T2 |
| src/shared/choice-texts.ts | created | `CHOICE_TEXTS`, moved from BuildChoiceCards so both places share the wording | T3 |
| src/renderer/workspace/BuildChoiceCards.tsx | edited | Imports and re-exports `CHOICE_TEXTS` | T3 |
| src/shared/decision-screens.ts | created | The pure derivation (G3) | T3 |
| src/shared/build-tasks.ts | edited | `buildTasksOfDocs` takes the proposed titles | T4 |
| src/renderer/builds/DecisionChoiceGroup.tsx | created | The radio group of choice cards, one Confirm button, refusal and disabled reasons | T4, T5 |
| src/renderer/builds/SpecProblemScreen.tsx | created | The spec-problem screen and the Suggested spec change block | T4 |
| src/renderer/builds/RoundLimitScreen.tsx | created | The round-limit screen | T5 |
| src/renderer/builds/DecisionScreens.css | created | Tokens-only styles, focus rings | T4, T5 |
| src/renderer/builds/BuildsPage.tsx | edited | Picks the screen, feeds the proposed rows, runs the choices through the existing calls | T4, T5 |
| src/renderer/builds/BuildsPage.css | edited | The Proposed note | T4 |
| tsconfig.web.json | edited | Includes the new render test | T4, T5 |
| tsconfig.node.json | edited | Excludes the new render test | T4, T5 |
| tests/unit/decision-screens.test.ts | created | The derivation's cases | T3 |
| tests/unit/decision-screens-render.test.ts | created | Both screens' markup | T4, T5 |
| tests/unit/decision-screens-css.test.ts | created | Tokens only, focus rings, non-colour signs | T4, T5 |
| tests/unit/build-run.test.ts | edited | The ledger reader and the writer parse | T1, T3 |
| tests/unit/build-docs.test.ts | edited | The sub-line render | T1 |
| tests/unit/build-tasks.test.ts | edited | Fixtures carry the new fields | T1 |
| tests/unit/build-loop.test.ts | edited | The record from a reviewer and a writer; the copy, its clearing on approval, a failed read | T1, T2 |
| tests/unit/build-calls.test.ts | edited | The state call's copy: null with no controller, null while paused, the copy while waiting, null after approval | T2, R1-1 |
| tests/fixtures/chat/build-issues-1.sse, build-issues-2.sse, build-issues-3.sse | created | Fake reviewer rounds 1 to 3, ending at the limit | T6 |
| tests/fixtures/chat/build-fix-1.sse, build-fix-2.sse | created | Fake writer fix rounds | T6 |
| tests/e2e/build-view.spec.ts | edited | Tests (j) spec-problem pause and (k) round limit, with captures | T6 |
| docs/decisions.md | edited | D63 | T8 |
| CHANGELOG.md | edited | `## [Unreleased]` entry | T8 |
| docs/design-notes.md | edited | §6 "Decision screens"; §7 kept differences (p7-decision-screens) | T7, T8 |
| docs/workflow-engine.md | edited | "Build loop" and "Build view and Tasks panel" | T8 |
| CLAUDE.md | edited | D1–D63, the reading list | T8 |
| README.md | edited | Status and D1–D63 | T8 |
| docs/phases/phase-07-progress.md | edited | Row 4's D63 note; the Proposed rows follow-up resolved | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p7-decision-screens/PLAN.md | created | The approved plan | — |
| docs/specs/p7-decision-screens/SPECS.md | created | The spec | — |
| docs/specs/p7-decision-screens/SUBTASK.md | created | The child-ticket draft (not published; tracker none) | — |
| docs/specs/p7-decision-screens/tasks.md | created | T1–T8, all ticked | all |
| docs/specs/p7-decision-screens/build-ledger.md | created | The build ledger | — |
| docs/specs/p7-decision-screens/changes.md | created | The implementor's file list | — |
| docs/specs/p7-decision-screens/SUMMARY.md | created | This report | — |

Git matches `changes.md`. The only other entry is the untracked `bash.exe.stackdump`, which predates the work and is left out of the commit.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | SpecProblemScreen (banner, two cards, radio group); Revise disabled with its reason in decision-screens.ts; choices through `reviseBuildCall` and `resumeBuildCall`; render tests; e2e (j) |
| AC2 | Met | build-docs.ts, build-loop.ts, build-run.ts `specProblemDetailOf`; old ledger and stray sub-line tests |
| AC3 | Met | `suggestionOf` and `lineChangeOf`: hint, no change, the 2,000-line cap, no copy, two context lines, `…` gaps, CRLF; − and + marks |
| AC4 | Met | `proposedOf` only with a copy; rows fed to the Tasks panel with the note |
| AC5 | Met | Copy read before `advance('REVISE')`; cleared in `approved()` and `finish()`; controller tests and the call test (R1-1). A stop or finish cannot happen while a revision waits (`spec-changed` takes only REAPPROVE) |
| AC6 | Met | `atLimitReview` conditions; RoundLimitScreen (round cards, banner, table, failing criteria, three choices); e2e (k) |
| AC7 | Met | Tokens-only CSS test, fieldset and legend radio groups, `aria-describedby` on disabled reasons, focus rings, − and + and the lock icon |
| AC8 | Met locally; CI pending | typecheck, lint, format:check clean; `pnpm test` 3468 passed, 69 skipped (the orchestrator's full run after round 1); local `pnpm e2e tests/e2e/build-view.spec.ts` 11 passed under the user's pre-approval; the three captures compared with their designs, kept differences in design-notes §7 |
| AC9 | Met | D63, CHANGELOG, design-notes §6 and §7, workflow-engine.md, CLAUDE.md, README.md, the progress file |

## Needs a runtime check

- **The diff's cost:** two 2,000-line texts make a table of about 4M entries on the renderer thread. Its speed has not been measured.
- **The layout:** stacked cards on narrow windows, and the round-limit screen scrolling at 900 px.
- **The new build-calls test:** its `vi.waitFor` waits up to 10 s, which may be tight on slower CI runners.
- **Two recommendations disagree at the round limit:** the Next bar keeps its own recommendation ("Approve the result to commit and push", Approve & push first), while the screen recommends Ask for changes. The spec leaves the bar unchanged.
- **The full e2e on CI:** only `build-view.spec.ts` ran locally.

## Review ledger

Covers every revision, copied from `docs/specs/p7-decision-screens/build-ledger.md`.

### Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | tests/unit/build-loop.test.ts, tests/unit/build-calls.test.ts | ACCEPT in part, REJECT in part | (b) the call returning the copy while waiting and (c) null outside a wait are in scope. (a) clearing on stop or finish cannot be reached: `spec-changed` takes only REAPPROVE (workflow.ts:101), and approved() clears the copy first | Added the call-level test; no test for (a) |

### Revision 0, round 2 (PASS)

No findings. The reviewer checked the new test and accepted the rejection of (a).

### User-requested change round U1 (PASS)

Asked for after the first commit (02a7e5a), to fix CI run 48464022528. On Windows, test (j) timed out waiting for the Next bar's working state, because the fake build paused before that state was seen.

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| U1-1 | major | tests/e2e/build-view.spec.ts (j) | ACCEPT | The wait for the working class races a fast build | (j) and (k) click Start build directly and keep their own end-state waits; local e2e 11 passed |

## Spec revisions

none

## Rejected findings

- **R1-1 (a), a unit test that the copy is cleared on stop and finish.** The implementor rejected it because no stop or finish can run while a revision waits: the only way out is the approval, which clears the copy and is tested. `finish()` still clears it as a defensive step. The reviewer accepted the rejection.

## Open issues

- **Rule breaches by the implementor, reviewed and accepted.** Some test lines were appended with a shell heredoc, and some imports and task ticks were changed with `sed`, against the edit rule. The reviewer found the results well-formed.
- **Not yet on the limit screen.** The spec says it "keeps the page and runs what the bar's Not yet runs", but the bar's Not yet returns to the chat. The screen keeps the page, and D63 records this reading.
- **Not yet confirmed on CI:** the full e2e has not run on CI. It runs after the push.

## Git state

feature/p7-decision-screens; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, and CI then runs the full e2e. Or request changes, or choose not yet.
