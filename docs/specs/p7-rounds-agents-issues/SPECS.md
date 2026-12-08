---
status: approved
ticket:
---

# p7-rounds-agents-issues: the Builds page's main column

## Problem

The Builds page's main column is a placeholder (`src/renderer/builds/BuildsPage.tsx`, p7-tasks-panel). F5 asks the build screen to show:
- the review rounds;
- the agents with their models and allowed tools;
- the issues found;
- the files changed, checked against git.

None of that is drawn today. The page also has no Next bar of its own.

Two facts are missing from the documents the page reads:
- **The ledger's findings table** has no problem text and no criterion. It holds only the id, severity, location and the writer's decision.
- **git reads** give changed paths but no line counts.

## Goals

- **G1 Review rounds:** the main column starts with "Review rounds · up to <limit>; the app stops at <limit>" and one card per round of the current revision, from the build ledger.
  - A finished round shows its verdict and finding count.
  - The live round (the ledger is running and its phase is reviewing, at the current round) is highlighted with "now" and its phase in words.
  - Each later round up to the limit is dashed and reads "Runs only if round n finds issues".
- **G2 Who is working:** three agent cards, one per job: writes code, reviews code and reads big files. Each card shows:
  - its model, from the ledger's `Writer:` / `Reviewer:` header. The reader shows "not used", because the build gives it no model.
  - a status chip with text:
    - writer: "writing" while running and implementing, "waiting" while running otherwise;
    - reviewer: "checking" while running and reviewing, "waiting" while running otherwise;
    - either job: "idle" when not running;
    - reader: "idle" always.
  - green chips for the job's allowed tools, from `effectiveTools(job, tightening)` over `BASE_TOOLS` (`src/shared/jobs.ts`). No project stores a tightening today, so this is the base set.
  - grey chips for what the job may not do: "no spec edits", "no git" and "no network" for every job, plus "no edits" for the reviewer and the reader.
- **G3 Issues found:** a table with the columns Issue, Criterion, Where and Status. It has one row per finding of the current revision's rounds. A finding raised again under the same id in a later round shows once, with its latest state.
  - **Issue:** the problem text, or "not recorded" for a ledger without it.
  - **Criterion:**
    - the AC ids named in the problem text (`AC\d+`);
    - otherwise "see failing: <ids>" when that review listed failing criteria;
    - otherwise "—".
  - **Where:** the location.
  - **Status:**
    - "rejected" when the writer rejected it;
    - "fixed in round n" when the writer accepted it and round n (the next round) did not raise the same id;
    - "checking" while that next round is live;
    - "open" otherwise (not yet analysed, raised again, or left when the build ended).
- **G4 Ledger addition:** the ledger the app writes (`renderLedger` in `src/shared/build-docs.ts`) gains two things:
  - a **Problem** column in each review's findings table, cell-escaped;
  - a line `Failing criteria: <ids or none>` from the reviewer's criteria table.
  The shared parser reads both the new and the old table, so existing ledgers, including the plugin-written ones in this repo, still read.
- **G5 Files changed:** "n files · +a −d · matches git" (or "differs from git"), then one row per changes.md path with its added and removed lines. "binary" replaces the counts for a binary file.
  - **Flags:** a path in changes.md that git does not show is flagged "not in git". A path git shows that changes.md does not list is added and flagged "not in changes.md".
  - **The comparison:** it leaves out the workflow files: the feature's own `docs/specs/<feature>/` files and the lock state file `docs/specs/.sdd-state.json` (revision 1).
  - **The counts:** a new read in `src/main/git/` (`diffStat`) gives them: `git diff --numstat -z HEAD` for tracked files, plus a line count for each untracked file.
  - **When it runs:** the documents read (`src/main/workflow/feature-docs.ts`) runs it at the build, review and done nodes, through the project's environment, and returns it as `FeatureDocs.lineCounts`. It is null at other nodes and on a failed read. No IPC call is added or renamed.
- **G6 Next bar:** below the main column, the page shows the same Next bar as the Workspace: the same `nextBarOf` derivation and `NextBarView`, with the same sentence and buttons. Its buttons run the same actions as the Workspace's, through shared handlers, with two exceptions (revision 1): **Ask for changes** and **Start next feature** need state that only the Workspace chat holds (the notes card and the carried summary), so on the Builds page they return to the feature's chat in the Workspace, where the action runs.
- **G7 Live:** the page redraws within 2 s of a change to the ledger, tasks.md or changes.md, and of a build push, through the existing documents watch and build-changed push.
- **G8 Derivation:** a pure module `src/shared/build-main.ts` derives the round cards, agent cards, issue rows and files summary. It reads the ledger text, `parseLedger`, the changes.md text and the line counts, and has no Node, Electron or DOM API.

## Non-goals

- The activity log (p7-activity-log).
- The spec-problem pause and round-limit screens (p7-decision-screens).
- Elapsed, cost and per-round timing: no timing data exists, and phase 8 covers cost.
- Any build-engine change beyond the two ledger additions in G4: the loop, the rounds and the limits are unchanged.
- A per-project tightening store.
- A model for the reader job.

## Acceptance criteria

- **AC1:** The round cards show every round of the current revision from the ledger, the live round highlighted with its phase, and each later round up to the limit as "Runs only if round n finds issues". The derivation has unit tests for finished, live and later rounds, and for a second revision.
- **AC2 (F5):** Each agent card shows its job name, its model (or "not used"), a status chip with text from the ledger, its allowed tools from `effectiveTools` over `BASE_TOOLS`, and its denied chips. Unit tests cover each status and show that a removed tool leaves the allowed chips. Status is never shown by colour alone.
- **AC3 (F5):** The issues table lists each finding of the current revision once, with its issue text (or "not recorded"), its criterion, its location and its status as G3 describes. Unit tests cover rejected, fixed in round n, checking and open, a finding raised again, and an old-format ledger.
- **AC4:** The ledger the app writes has the Problem column and the `Failing criteria:` line. `parseLedger`, `build-tasks.ts` and the new derivation read both the new format and an old ledger (such as `docs/specs/p7-tasks-panel/build-ledger.md`) without problems. Covered by unit tests.
- **AC5 (F5):** Files changed lists the changes.md files with their line counts, says whether they match git, and flags each disagreement. The read lives in `src/main/git/`, runs through the project's environment, and passes `tests/unit/env-boundary.test.ts`. Unit tests cover the numstat parse (rename, binary, untracked), a failed read, the comparison and the flags.
- **AC6:** The page's Next bar shows the same sentence and buttons as the Workspace's for the same node, and its buttons do the same actions, except Ask for changes and Start next feature, which return to the feature's chat (revision 1) (unit render test and e2e).
- **AC7:** Design tokens only (no ad-hoc hex), real `button` and `table` elements (with header cells), a visible focus on every control, spinners stopped under `prefers-reduced-motion`, and WCAG 2.2 AA.
- **AC8:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass locally. The unit tests for the changed code run per task, and the full `pnpm test` once before reporting.
  - The e2e covers a build with the fake model server reaching the round cards, agent cards, issues table and files changed, and the page's Next bar. It is written, typechecked and passes on CI.
  - A local `pnpm e2e` or Playwright run happens only after the user is asked: the implementor reports `NEEDS-E2E` and waits, and the orchestrator asks and proceeds after 5 minutes without a reply.
  - A 1440 by 900 capture from the e2e is compared with Build.png, and the kept differences are listed in design-notes §7.
- **AC9 (docs):** On the feature branch, in the build:
  - a CHANGELOG.md entry under `## [Unreleased]`;
  - design-notes §6 and §7 updated, with a "Kept differences from the Build design (p7-rounds-agents-issues)" list;
  - `docs/workflow-engine.md` describing the ledger's Problem column and `Failing criteria:` line, the `diffStat` read and `FeatureDocs.lineCounts`, and the derivation;
  - CLAUDE.md's reading list naming `src/shared/build-main.ts`;
  - every other doc the work makes stale (README.md, docs/PRD.md, docs/workflow.md, the phase 7 doc);
  - the phase 7 progress file's follow-ups.

## Open questions

- (settled 2026-12-07, planning) The issue text and criterion come from a ledger addition, not from what the ledger already holds.
- (settled 2026-12-07, planning) The line counts come in the documents read, not a separate call.
- (settled 2026-12-07, revision 1) On the Builds page, Ask for changes and Start next feature return to the feature's chat, because they need Workspace-only state; the other Next bar buttons run in place (user's choice; alternatives were lifting the state to the app, hiding the buttons, or a documented deviation).
- (settled 2026-12-07, revision 1) The files comparison also leaves out `docs/specs/.sdd-state.json`, the lock state file, found by the local e2e run (it showed "differs from git" with the lock file flagged "not in changes.md").
