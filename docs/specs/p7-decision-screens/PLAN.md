# Plan: The Builds page's decision screens: paused for a spec problem, and round limit reached (p7-decision-screens)

Ticket: (none, vibe planning)
Status: approved
Date: 2026-12-09

## Objective

This is Phase 7, row 4 (F5), the last row of the phase. Today, when a build pauses on a spec problem or ends at the round limit, the Builds page shows only the normal main column. The choices are made from the Workspace chat's choice cards and review card.

This work adds the two decision screens of Build2Paused.dc.html and Build3Limit.dc.html to the Builds page:
- **Spec problem:** the spec text and the conflicting source side by side, the three choices, and the suggested spec change with its proposed tasks.
- **Round limit:** the open issues and the three choices.

It then checks all three Build screens against their designs, which closes the phase's Definition of done.

## Scope

- **In:**
  - **A richer spec-problem record (user's choice: record both fields).** The spec problem (`SpecProblem` in `src/shared/build-docs.ts`) gains three optional texts:
    - `specText`: the spec's words;
    - `source`: the rule, file or text it conflicts with;
    - `suggestion`: the suggested fix, or the writer's candidate resolutions.
    - **From a reviewer `spec-change` finding:** its `spec line`, its `evidence` and its `suggested fix`.
    - **From a writer `NEEDS-SPEC-CHANGE`:** a tolerant parse of the reported line. Each field is `''` when it cannot be read.
    - **The prompts:** the writer's and the reviewer's prompts (`src/agent/jobs/writer.ts`, `reviewer.ts`) ask them to name the conflicting source.
    - **The ledger:** `renderLedger` writes each non-empty field as an indented sub-line under the spec problem's line in `## Spec problems`.
    - **Reading:** `specProblemOf` in `src/shared/build-run.ts` grows into a reader that returns the problem and the three fields. A ledger without the sub-lines (every earlier one) reads with the fields `''`.
  - **The approved text for the diff (user's choice: a copy in memory; new decision D63).** When the user chooses Revise the spec, the controller reads the feature's `SPECS.md` and `tasks.md` through the environment, before the human-only edit unlocks them, and keeps both texts in memory for this build.
    - **Exposed:** the build state call (`harness:build-state`, `BuildStateResult`) returns them as `revisionBase: { spec, tasks } | null`. The value is non-null only while the controller is waiting for the revised spec's approval.
    - **Lifetime:** a restart loses them along with the build (D59). No new file or store is added.
  - **The pure derivation, `src/shared/decision-screens.ts`:**
    - **The paused screen's facts:** the problem, the side-by-side texts (with a fallback when a field is `''`), the choices with their enabled state (Revise only while `revisionsLeft > 0`), and the step the problem came from.
    - **The suggested change (user's choice: a hint first, the diff later):**
      - **Before Revise:** the `suggestion` text as a hint, or "Claude drafts the change after you choose Revise the spec" when there is none.
      - **While a revision waits for approval:** a line diff of the current `SPECS.md` against `revisionBase.spec`, as removed, added and unchanged-context lines, with "No change drafted yet" when they are equal.
    - **The proposed tasks:** the rows of the current `tasks.md` whose ids are not in `revisionBase.tasks`. They are fed to `buildTasksOf`'s `proposed` input, so the Tasks panel draws them as Proposed.
    - **The round-limit screen's facts:** shown when the build is done with the outcome "Open issues remain" and the last review round's verdict is ISSUES at the limit. They are the rounds used, the open issues, and the failing criteria from the ledger's existing `Failing criteria:` line.
    - **The open-issue rows (user's choice):** issue, severity and location, one row per open finding of the last round.
  - **The screens (renderer, `src/renderer/builds/`):**
    - **`SpecProblemScreen`,** per Build2Paused:
      - the amber banner with a lock icon and text, never colour alone;
      - two labelled cards, side by side, for the spec text and the conflicting source;
      - "How do you want to handle it?" with the three radio choice cards (Revise the spec, Recommended; Continue as a deviation; Stop the build);
      - the suggested-change block, with removed and added lines marked by "−" and "+" as well as colour.
    - **`RoundLimitScreen`,** per Build3Limit:
      - the round cards, which already exist;
      - the amber banner "n of n rounds used · k issues left";
      - "The open issue(s)" table;
      - "Your options" with Ask for changes (Recommended), Approve & push, and Not yet.
    - **What the choices run:** the existing calls.
      - The paused choices run D59's paused-choice call. Revise also sends the human-only `edit-approved-spec` from the same click, as the Workspace does.
      - The limit's choices run the review actions of D60 as the Builds page runs them today:
        - Approve & push runs in place.
        - Ask for changes returns to the chat, where its notes card is (row 2's follow-up).
        - Not yet keeps the page.
    - **The texts:** they come from the existing shared texts (`CHOICE_TEXTS`, `NEXT_BAR_TEXTS`). The design's wording ("Update the spec", "Keep the spec as it is", "Approve as it is") is a kept difference.
    - **The Next bar:** it keeps its sentence and buttons; it already covers both states.
  - **The Builds page:**
    - It shows `SpecProblemScreen` in place of the main column while the build is paused by a spec problem or waits for a revised spec's approval.
    - It shows `RoundLimitScreen` in place of the main column at the round limit.
    - Otherwise the page is unchanged.
    - The side panel's Suggested spec change block, per the design, sits above Activity while the paused screen shows.
  - **Tests:**
    - unit tests for the record fields, the ledger render and the tolerant read, the derivation (diff, proposed tasks, choices, limit rows), the screens' render, and a CSS tokens test;
    - e2e tests in `tests/e2e/build-view.spec.ts` for both screens, driven by the fake model's fixtures, with 1440 by 900 captures.
  - **The design check:** all three Build screens (Build, Build2Paused, Build3Limit) are captured at 1440 by 900 and compared with their PNGs. The kept differences are listed in design-notes §7.
  - **Docs:**
    - D63 in decisions.md;
    - CHANGELOG;
    - design-notes §6 ("Choice cards", a "Decision screens" part) and §7;
    - workflow-engine.md ("Build loop" for the record and the snapshot, "Build view and Tasks panel" for the screens);
    - CLAUDE.md (D1–D63 and the reading list);
    - README;
    - the phase doc and the progress file's follow-ups.
- **Out:**
  - Any change to the build loop's transitions, the round limit or the revision cap.
  - Claude drafting a revision before the user chooses (the design's "Claude drafts the change below" before a choice). That would change the engine.
  - Editing the spec from the Builds page. The revise path stays the planner's chat run and the human-only edit and approval.
  - Measured and limit values in the open-issue table (user's choice; a kept difference).
  - Elapsed and cost (phase 8).
  - Keeping the diff across a restart.
  - Earlier rows' follow-ups: the "created" text, the close's delete test, and the page's sequence guard.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, repo, base branch | `p7-decision-screens`, this repo, base `main`, branch `feature/p7-decision-screens` | none (set by the phase plan) |
| Where the side-by-side texts come from | The spec problem records `specText`, `source` and `suggestion`: from the reviewer's spec line, evidence and suggested fix; from a tolerant parse of the writer's line. The prompts ask for the conflicting source. Sub-lines in the ledger, read tolerantly | One card with the problem text only, no side-by-side (a kept difference) |
| When the suggested spec change shows | A hint (the suggested fix or candidate resolutions) before the choice; after Revise, while the changed spec waits for approval, the real line diff and the proposed tasks | The diff after Revise only, with a "drafted after you choose" line before it; Claude drafts a revision as soon as the build pauses (an engine change, out of scope) |
| What the diff is compared against (D63) | A copy of the approved `SPECS.md` and `tasks.md`, read at Revise and kept in the controller's memory, returned by the build state call while the revision waits | The same copies in an app-data file that survives a restart (a fifth app-data store) |
| The open-issue table | Issue, severity, location per open finding, plus the failing criteria from the ledger line; Measured and Limit are kept differences | Extend the reviewer's report with measured and limit values |
| The choices' wording | The app's existing texts (Revise the spec, Continue as a deviation, Stop the build; Ask for changes, Approve & push, Not yet), as the Workspace and Next bar use them | The design's wording, which would make the two places disagree (default, not asked) |

## Approach

1. **Record (T1).** Extend `SpecProblem` and fill it in `pauseOnProblem` (`build-loop.ts:796`). Today the reviewer path joins the findings into one string (`build-loop.ts:703`). Instead, take the first spec-change finding's `specLine`, `evidence` and `suggestedFix`. Parse the writer's `NEEDS-SPEC-CHANGE` line tolerantly (a quoted spec text and a "conflicts with" clause if present). Render the sub-lines in `renderLedger`, and replace `specProblemOf` with a reader of the problem and its fields (the old one-line ledgers still read). Add one sentence to each prompt asking for the conflicting source.
2. **The base copy (T2).** In `resumeSpecProblem('revise')` (`build-loop.ts:368`), before the move, read `SPECS.md` and `tasks.md` through the environment (`readRegularText` / `featureFilePath` in `spec-lock.ts`). Keep them while `awaitingRevision()`, and clear them on `approved()`. Return `revisionBase` from `state` in `build-calls.ts:363`, and add it to `BuildStateResult` in `src/shared/bridge.ts`. Record D63.
3. **The derivation (T3).** `src/shared/decision-screens.ts`: a small line diff (an LCS over lines, capped for size), the proposed-task rows (parsed with the existing tasks parser), the paused facts and the limit facts. It takes `FeatureDocs`, the build state and the parsed ledger. Feed the proposed rows into `buildTasksOf` from the Builds page.
4. **The screens (T4, T5).** `SpecProblemScreen.tsx` and `RoundLimitScreen.tsx`, with CSS, in `src/renderer/builds/`. They reuse the choice-card styles of `BuildChoiceCards` and the round cards of `BuildMain.tsx`. `BuildsPage.tsx` picks the screen. The choices call the same functions as the page's Next bar (`next-bar-calls.ts`).
5. **e2e and the design check (T6, T7).** Fixtures for a reviewer spec-change pause (with a spec line and evidence) and for a round limit, using the existing round-limit option. Tests (j) and (k) in `build-view.spec.ts`. Captures of the three screens, compared with the PNGs, with the kept differences in §7. The local run happens only after asking the user, or under their pre-approval.
6. **Docs (T8).**

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| A spec problem is stored as one text today | `SpecProblem { revision, step, problem, resolution }` in `src/shared/build-docs.ts:44`; `specProblemLine` at :158 |
| The reviewer's spec-change finding has the spec line, evidence and suggested fix | `ReviewFinding` in `src/shared/build-reports.ts:46-56`, parser at :304-330 |
| The reviewer path joins findings into one string | `build-loop.ts:703-705` |
| The writer's spec problem is a free line in its report | `ImplementationReport.specProblems: string[]`, `build-reports.ts:24`, :182; the writer prompt, `src/agent/jobs/writer.ts:17` |
| The renderer reads the problem from the ledger text | `specProblemOf` in `src/shared/build-run.ts:90`, used at `ChatView.tsx:514` |
| The lock keeps only a hash, not the approved text | `hashText` / `approvalOf` in `src/main/workflow/spec-lock.ts:161-214`; `SpecStateFile` in `src/shared/spec-state.ts:26` |
| Revise moves the controller to wait for re-approval, and the edit then starts the planner's revise run | `resumeSpecProblem('revise')`, `build-loop.ts:368-381`; `edit-approved-spec` in `src/main/index.ts:1196-1206` |
| The build state call exposes the controller's facts | `state` in `build-calls.ts:363-374`; `BuildStateResult` in `bridge.ts:231` |
| The proposed input of the Tasks panel exists and is empty | `proposed` in `build-tasks.ts:40`, :311; `buildTasksOfDocs` passes `[]` at :355 |
| The paused choices and their texts exist | `CHOICE_TEXTS` in `src/renderer/workspace/BuildChoiceCards.tsx:15`; `revisionsLeft`, `pausedBy` in the build state |
| The round limit ends the build as Open issues remain with the last findings | `finish('Open issues remain')`; `openIssues` in `BuildState`, `build-docs.ts:73`; `Failing criteria:` reader, `spec-docs.ts:435` |
| The Next bar already has the paused sentence | `pausedBySpecProblem` in `src/shared/next-bar.ts:240` |

## Risks

- **A loose writer line.** The tolerant parse may find no spec text or source in a writer's free line. The screen then falls back to the problem text in the spec card and "Not named" in the source card. The unit tests cover both.
- **Large diffs.** A large spec makes a large diff. The diff is capped (in lines and in the LCS's size), with a "diff too large to show" fallback, so the page never stalls.
- **e2e fixtures.** A reviewer spec-change pause and a round limit both need fake-model fixtures. The round-limit option (`roundLimit`) and the existing spec-problem tests show how; the run itself needs the user's yes or pre-approval.
- **Snapshot timing.** The copy must be read before `edit-approved-spec` unlocks the files. Because it is read in the same Revise call, before the human-only edit is sent, the order holds. A test asserts it.

## Open questions

none
