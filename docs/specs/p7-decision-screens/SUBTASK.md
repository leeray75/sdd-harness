# The Builds page's decision screens: paused for a spec problem, and round limit reached

**Parent:** none: no parent chosen
**Spec:** docs/specs/p7-decision-screens/SPECS.md
**Repo and base branch:** sdd-harness, base `main`, feature branch `feature/p7-decision-screens`

## Context

F5 asks the build screen for two decision screens:
- **Paused for a spec problem:** the spec text and the conflicting source side by side, three choices, and the suggested spec change with its proposed tasks.
- **Round limit reached:** the open issue and three choices.

Today the Builds page draws its normal main column in both states.

This work does four things:
- records the spec text, the source and a suggestion with each spec problem;
- keeps a copy of the approved spec and tasks in memory when Revise is chosen (D63), for the diff and the Proposed rows;
- draws both screens;
- checks all three Build screens against their designs, which closes Phase 7.

## Required work

- T1 The spec-problem record
- T2 The approved copy (D63)
- T3 The derivation
- T4 The spec-problem screen
- T5 The round-limit screen
- T6 e2e
- T7 The design check
- T8 Docs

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
  - The e2e passes on CI. A local `pnpm e2e` or Playwright run happens only after the user is asked, or while they have pre-approved local runs.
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

## Out of scope

- Any change to the build loop's transitions, the round limit or the revision cap.
- Claude drafting a revision before the person chooses.
- Editing the spec from the Builds page.
- Measured and limit values in the open-issue table.
- Keeping the diff across a restart.
- Elapsed and cost (phase 8).
- The follow-ups of earlier rows.

## Links

- Plan: docs/specs/p7-decision-screens/PLAN.md
- Spec and tasks: docs/specs/p7-decision-screens/SPECS.md, docs/specs/p7-decision-screens/tasks.md
