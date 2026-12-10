---
status: approved
ticket:
---

# p7-decision-screens: the Builds page's spec-problem and round-limit screens

## Problem

F5 asks the build screen for two decision screens:
- **Paused for a spec problem** (Build2Paused.dc.html): the spec's text and the conflicting source side by side, three choices, and the suggested spec change with its proposed tasks.
- **Round limit reached** (Build3Limit.dc.html): the open issue and three choices.

Today the Builds page draws only its normal main column in both states, and the choices are made in the Workspace chat. Three facts the screens need are not kept:
- a spec problem is stored as one text (`SpecProblem` in `src/shared/build-docs.ts`), so the spec text and the conflicting source cannot be shown apart;
- the approval lock keeps only the approved spec's hash (D36), so a drafted revision has nothing to be diffed against;
- the Tasks panel's Proposed state has no input (`proposed` in `buildTasksOf` is always empty).

This is the last row of Phase 7. Its design check of all three Build screens closes the phase's Definition of done.

## Goals

- **G1 The spec-problem record.**
  - **The new fields.** `SpecProblem` gains three texts, each `''` when it is not known:
    - `specText`: the spec's words that conflict;
    - `source`: the rule, file or text the spec conflicts with;
    - `suggestion`: a suggested fix, or the candidate resolutions.
  - **From a reviewer `spec-change` finding:** `specText` is its `spec line`, `source` its `evidence`, and `suggestion` its `suggested fix`. When one review has several spec-change findings, the first one's fields are used, and the `problem` text keeps all of them, as today.
  - **From a writer `NEEDS-SPEC-CHANGE` line:** a tolerant parse.
    - `specText` is the first quoted text (`"…"` or `'…'`) in the line.
    - `source` is the text after `conflicts with` (to the end of the clause), when present.
    - `suggestion` is the candidate resolutions, when the line lists them.
    - A line with none of these leaves the fields `''`.
  - **The prompts.**
    - The writer's prompt (`src/agent/jobs/writer.ts`) asks a `NEEDS-SPEC-CHANGE` report to quote the spec line and to name what it conflicts with as `conflicts with <source>: "<text>"`.
    - The reviewer's prompt (`src/agent/jobs/reviewer.ts`) asks a `spec-change` finding's evidence to name the conflicting source and quote it.
    - The report formats and their parsers are otherwise unchanged.
  - **The ledger.** `renderLedger` writes each non-empty field as an indented sub-line under the spec problem's line in `## Spec problems`:
    - `  spec text: "…"`;
    - `  conflicts with: "…"`;
    - `  suggestion: "…"`.
    Each is one line, made safe with the existing `line()` helper.
  - **The reader.** A reader in `src/shared/build-run.ts` returns the last spec problem's text and its three fields from a ledger's text. It replaces `specProblemOf`'s use, and `specProblemOf` keeps its behaviour. A ledger without the sub-lines, which is every earlier one, reads with the fields `''`. A sub-line under any other line is ignored.
- **G2 The approved copy (D63).**
  - **The copy.** When the person chooses Revise the spec on a spec-problem pause, the controller reads the feature's `SPECS.md` and `tasks.md`. It reads them through the environment (`featureFilePath`, `readRegularText`, with the same cap as the documents read), in the revise call, before it moves the node and before the human-only edit is sent. It keeps both texts in memory as the revision's base.
  - **Failure.** When a read fails, the base is null, the revise still goes ahead, and the log gets one line with no file content.
  - **Lifetime.** The base is cleared when the revised spec is approved (`approved()`), and when the build stops or finishes. Nothing is written to disk, and a restart loses the base along with the build (D59).
  - **Exposure.** `BuildStateResult` in `src/shared/bridge.ts` gains `revisionBase: { spec: string; tasks: string } | null`. The `state` call in `build-calls.ts` returns it only while `awaitingRevision()` is true, and null otherwise, and for no controller.
- **G3 The derivation (`src/shared/decision-screens.ts`, pure).**
  - **Which screen.**
    - `'spec-problem'` when the build is paused by a spec problem (`pausedBy === 'spec problem'`), or a controller waits for a revised spec's approval (`revisionBase` non-null, or the ledger's `resume on approve: yes` with state `paused-for-revision`).
    - `'round-limit'` when the ledger's state is `done`, SUMMARY.md's outcome is "Open issues remain", and the last review section is a round (not a change round) whose verdict is ISSUES with the round equal to the limit.
    - `null` otherwise.
  - **The paused facts:**
    - the problem text;
    - the step it came from;
    - the spec card: `specText`, or the problem text when `specText` is `''`;
    - the source card: `source`, or "The source isn't named in the report" when `source` is `''`;
    - the three choices, in order: Revise the spec (recommended; disabled with the limit reason when `revisionsLeft <= 0`), Continue as a deviation, and Stop the build. They use the texts of `CHOICE_TEXTS`, moved to `src/shared/` so the renderer and the derivation share them;
    - whether a revision is waiting for approval.
  - **The suggested change.**
    - **No revision waiting:** a hint, which is the `suggestion` text, or "Claude drafts the change after you choose Revise the spec." when it is `''`.
    - **A revision waiting with a base:** a line diff of the current `SPECS.md` against `revisionBase.spec`, as `removed`, `added` and `context` lines in order.
      - Line endings are normalized.
      - Context is kept to two lines around each change, and longer unchanged runs become one `…` gap line.
      - Equal texts read "No change drafted yet."
      - The diff is computed only when both texts are at most 2,000 lines. Otherwise it reads "The change is too large to show here; open SPECS.md."
    - **A revision waiting with no base:** "The approved text isn't available, so the change can't be shown."
  - **The proposed tasks.** While a revision waits with a base: the rows of the current `tasks.md` whose task id does not appear in `revisionBase.tasks`, read with the existing tasks parser, as `{ id, title }`. A row with no id is not proposed. The list is empty in every other state.
  - **The round-limit facts:**
    - the rounds used and the limit;
    - the open issues: one row per finding of the last review round, with its id, severity, location and problem, from the parsed ledger;
    - the failing criteria from that section's `Failing criteria:` line, or none for an old ledger;
    - the three choices, in order: Ask for changes (recommended), Approve & push, and Not yet. They use the existing texts of the Next bar and the review card.
- **G4 The screens (`src/renderer/builds/`).**
  - **`SpecProblemScreen`,** per Build2Paused:
    - **The banner:** amber, with a lock icon and text. Its title is "Build paused: the problem is in the spec, not the code", and its line says what the reviewer or writer found and that the code so far is kept uncommitted.
    - **The two cards:** labelled, side by side at 1440 wide and stacked when narrow. They are headed "Spec" and "Conflicts with", with the G3 texts.
    - **The choices:** the heading "How do you want to handle it?", then the three choice cards as one radio group, each a real input with a label. A Confirm button runs the chosen action.
    - **While a revision waits for approval:** the choices are replaced by one line, "The changed spec is waiting for your approval in the chat", and a Back to chat button.
  - **`RoundLimitScreen`,** per Build3Limit:
    - the round cards (the existing `BuildMain` round cards);
    - the amber banner "n of n rounds used · k issues left", with the line "The app stops automatic fixing after n rounds so a build can't loop forever.";
    - "The open issue" heading (or "The open issues" for more than one);
    - a table with the columns Issue, Severity and Location, with the failing criteria listed under it;
    - "Your options" with the three choice cards as one radio group and a Confirm button.
  - **What the choices run:** the existing calls, through `src/renderer/workspace/next-bar-calls.ts`.
    - Revise runs the build's revise call, then the human-only `edit-approved-spec` (as `reviseBuildCall` does).
    - Continue as a deviation and Stop the build run the paused-choice call.
    - Approve & push runs the existing approval in place.
    - Ask for changes returns to the chat, as the page's Next bar does today.
    - Not yet keeps the page and runs what the bar's Not yet runs.
    - A refusal shows its reason under the button.
  - **The side panel.** While the spec-problem screen shows, the "Suggested spec change" block sits above Activity: the hint, or the diff. Removed lines start with "−" and added lines with "+", in the tokens' red and green, so colour is never the only sign. A gap line reads "…".
  - **The Tasks panel.** It gets the proposed tasks as Proposed rows, with the note "Added only if you approve the changed spec." under the list.
  - **The Builds page.** It draws `SpecProblemScreen` or `RoundLimitScreen` in place of its main column when the derivation says so, and the normal main column otherwise. The page's Next bar is unchanged. Unreachable projects disable every input, as elsewhere.
- **G5 The design check.** The three Build screens are captured at 1440 by 900 (Build, the spec-problem pause and the round limit) and compared with `docs/design/png/Build.png`, `Build2Paused.png` and `Build3Limit.png`. Every difference kept is listed in design-notes §7, including:
  - the choice wording (the app's own texts);
  - the open-issue table's missing Measured and Limit;
  - no Elapsed or Cost;
  - the diff shown only after Revise.
- **G6 Docs.**
  - D63 in `docs/decisions.md`: the in-memory copy, its lifetime, the options not taken, and the spec-problem record's fields.
  - A CHANGELOG entry under `## [Unreleased]`.
  - design-notes §6 ("Choice cards", and a new "Decision screens" part) and §7.
  - `docs/workflow-engine.md`: "Build loop" (the record's fields, the copy) and "Build view and Tasks panel" (the screens and the derivation).
  - CLAUDE.md: D1–D63, and the reading list names `decision-screens.ts` and the two screens.
  - README: the status and D1–D63.
  - The phase doc, if stale, and the progress file's follow-ups.

## Non-goals

- Any change to the build loop's transitions, the round limit or the revision cap.
- Claude drafting a revision before the person chooses (the design's suggested change before a choice).
- Editing the spec from the Builds page. Revising stays the planner's chat run and the human-only edit and approval (D3, D59).
- Measured and limit values in the open-issue table.
- Keeping the diff across a restart.
- Elapsed and cost (phase 8).
- The follow-ups of earlier rows (the "created" text, the close's delete test, the page's sequence guard).

## Acceptance criteria

- **AC1 (F5):** While a build is paused for a spec problem, the Builds page shows:
  - the amber banner;
  - the spec text and the conflicting source side by side;
  - the three choices.
  Each choice runs the existing call. Revise the spec is disabled, with its reason, when no revisions are left. Unit tests and an e2e.
- **AC2:**
  - A reviewer spec-change finding fills `specText`, `source` and `suggestion`, and a writer line fills what it names.
  - The ledger writes the sub-lines.
  - The reader returns them.
  - A ledger without sub-lines still reads, with the fields `''`.
  - Unit tests.
- **AC3 (F5):** The suggested spec change is:
  - the hint before Revise;
  - after Revise, the line diff of the current `SPECS.md` against the copy taken at Revise, with removed and added lines marked by "−" and "+" as well as colour;
  - the fixed texts for no change, a too-large diff and a missing copy.
  Unit tests.
- **AC4 (F5):** The drafted revision's new tasks show as Proposed rows in the Tasks panel while the revision waits, and no rows are proposed in any other state. Unit tests.
- **AC5 (D63):** The copy is read before the human-only edit and kept only in memory. It is returned by the state call only while a revision waits, and cleared on approval, stop and finish. Unit tests over the controller and the call.
- **AC6 (F5):** When the build ends at the round limit with open issues, the page shows:
  - the round cards;
  - the banner;
  - the open issue(s) table with severity and location, and the failing criteria;
  - the three choices, which run the existing review actions.
  Unit tests and an e2e.
- **AC7:**
  - Tokens only (a CSS test).
  - Real buttons and inputs: each choice group is a radio group with a label.
  - Status is never colour alone.
  - A visible focus ring.
  - WCAG 2.2 AA.
- **AC8:**
  - `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass locally.
  - The e2e passes on CI. A local `pnpm e2e` or Playwright run happens only after the user is asked (the implementor reports `NEEDS-E2E` and waits), or while the user has pre-approved local runs.
  - The three Build screens are captured at 1440 by 900 and compared with their designs, and the kept differences are listed in design-notes §7.
- **AC9 (docs):**
  - CHANGELOG under `## [Unreleased]`.
  - D63.
  - design-notes §6 and §7.
  - workflow-engine.md.
  - CLAUDE.md.
  - README.md.
  - Every other doc the work makes stale, the phase doc and the progress file's follow-ups.
  - All done in the build on the feature branch.

## Open questions

- (none; the plan's choices are recorded in PLAN.md)
