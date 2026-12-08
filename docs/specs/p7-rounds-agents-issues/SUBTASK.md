# The Builds page's main column: review rounds, who is working, issues found, files changed and the Next bar

**Parent:** none: no parent chosen
**Spec:** docs/specs/p7-rounds-agents-issues/SPECS.md
**Repo and base branch:** sdd-harness, base `main`, feature branch `feature/p7-rounds-agents-issues`

## Context

The Builds page's main column is a placeholder. F5 asks the build screen to show the review rounds, the agents with their models and allowed tools, the issues found, and the files changed checked against git.

This work fills the column from a pure derivation over the build ledger, changes.md and a new git line-count read, and adds the page's own Next bar. It also adds two things to the ledger the app writes: a Problem column, and a `Failing criteria:` line. The ledger reader still accepts old ledgers.

## Required work

- T1 Ledger addition
- T2 Main-column derivation
- T3 Line counts from git
- T4 Main-column components
- T5 The page's Next bar
- T6 e2e
- T7 Design check
- T8 Docs

## Acceptance criteria

- **AC1:** The round cards show:
  - every round of the current revision;
  - the live round, highlighted with its phase;
  - the later rounds, as "Runs only if round n finds issues".
  Unit-tested.
- **AC2 (F5):** Each agent card shows:
  - its job;
  - its model, or "not used";
  - a status chip with text;
  - the allowed tools from `effectiveTools` over `BASE_TOOLS`;
  - the denied chips.
  Unit-tested. Status is never shown by colour alone.
- **AC3 (F5):** The issues table lists each finding of the current revision once, with:
  - its issue text, or "not recorded";
  - its criterion;
  - its location;
  - its status: rejected, fixed in round n, checking or open.
  Unit-tested.
- **AC4:** The ledger the app writes has the Problem column and the `Failing criteria:` line. The parsers read both the new format and old ledgers. Unit-tested.
- **AC5 (F5):** Files changed:
  - lists the changes.md files with their line counts;
  - says whether they match git;
  - flags each disagreement.
  The read lives in `src/main/git/` and goes through the project's environment. Unit-tested, and the env-boundary test passes.
- **AC6:** The page's Next bar matches the Workspace's sentence, buttons and actions.
- **AC7:** Tokens only, real buttons and tables, visible focus, reduced motion, WCAG 2.2 AA.
- **AC8:** typecheck, lint, format:check and `pnpm test` pass locally.
  - The e2e is written, typechecked and passes on CI.
  - A local e2e runs only after the user is asked, and goes ahead after 5 minutes without a reply.
  - The 1440 by 900 capture is compared with Build.png, and the kept differences are listed in design-notes §7.
- **AC9 (docs):**
  - CHANGELOG under `## [Unreleased]`;
  - design-notes §6 and §7;
  - workflow-engine.md;
  - CLAUDE.md;
  - the other stale docs;
  - the progress file's follow-ups.

## Out of scope

- The activity log (p7-activity-log).
- The decision screens (p7-decision-screens).
- Elapsed, cost and per-round timing.
- Any engine change beyond the two ledger additions.
- A per-project tightening store.
- A model for the reader job.

## Links

- Plan: docs/specs/p7-rounds-agents-issues/PLAN.md
- Spec and tasks: docs/specs/p7-rounds-agents-issues/SPECS.md, docs/specs/p7-rounds-agents-issues/tasks.md
