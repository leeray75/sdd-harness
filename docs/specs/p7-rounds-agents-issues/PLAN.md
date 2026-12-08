# Plan: Build view main column: rounds, agents, issues, files changed and Next bar (p7-rounds-agents-issues)

Ticket: (none, vibe planning)
Status: approved
Date: 2026-12-07

## Objective

Phase 7, row 2 (F5). The Builds page's main column is a placeholder (p7-tasks-panel). It becomes the build's detail, filled per Build.dc.html:

- the review round cards;
- the "Who is working" agent cards, with their models and the tools each job may and may not use;
- the issues found and what happened to each one;
- the files changed, checked against git;
- the page's own Next bar.

F5 asks for rounds, agents with models and allowed tools, issues, and files changed that match git, all updating live.

## Scope

- **In:**
  - **Review rounds.** "Review rounds · up to <limit>; the app stops at <limit>". One card per round of the current revision, from the ledger:
    - a finished round shows its verdict and finding count;
    - the live round is highlighted with "now" and the ledger phase;
    - each later round, up to the limit, is dashed and reads "Runs only if round n finds issues".
  - **Who is working.** Three cards: writes code, reviews code, reads big files. Each card shows:
    - its model: the ledger's `Writer:` / `Reviewer:` line; the reader shows "not used" when the build gave it none;
    - a status chip from the ledger phase and state (writing, checking, waiting or idle), always with text;
    - green chips for the job's allowed tools, from `effectiveTools(job, tightening)` over `BASE_TOOLS`;
    - grey chips for what it may not do: no spec edits, no git and no network; no edits for the reviewer and the reader.
  - **Issues found.** A real table with the columns Issue, Criterion, Where and Status, for the findings of the current revision. Status comes from the writer's decisions and the later rounds: "fixed in round n", "checking", "open" or "rejected".
  - **Ledger format addition** (user's choice): the findings table the app writes gains a **Problem** column. Each review section gains a line "Failing criteria: AC2, AC4" (or `none`) from the reviewer's criteria table. The parser reads both the old and the new table.
  - **Files changed.** "n files · +a −d · matches git" (or "differs from git"). Each file from changes.md is listed with its added and removed lines. A file that git and changes.md disagree on is flagged with text.
    - A new git read in `src/main/git/` gives per-file line counts: `diff --numstat HEAD` for tracked files, plus a line count for untracked files.
    - It runs inside the documents read (user's choice), at the build, review and done nodes, through the environment.
  - **The page's Next bar.** The Workspace's `nextBarOf` and `NextBarView`, below the main column, with the same buttons and actions.
  - **Live updates.** Within 2 s, through the existing documents watch and build push.
  - **Docs:** CHANGELOG, design-notes §6 and §7 (kept differences), workflow-engine.md (the ledger addition, the line-count read), CLAUDE.md's reading list, the phase doc, and the progress follow-ups.
- **Out:**
  - The activity log (p7-activity-log).
  - The spec-problem pause and round-limit screens (p7-decision-screens).
  - Elapsed, cost and per-round timing: no timing data exists, and phase 8 covers cost.
  - Any other build-engine change: the loop, rounds and limits stay as they are.
  - A per-project tightening store. No project records a tightening today, so the chips show the base set. They still go through `effectiveTools`, so a future store needs no UI change.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, repo, base branch | `p7-rounds-agents-issues`, this repo, base `main`, branch `feature/p7-rounds-agents-issues` | none (set by the phase plan) |
| Where the issue text and criterion come from | Add a Problem column and a "Failing criteria" line to the ledger the app writes. The parser stays tolerant of old ledgers, whose Issue cell shows "not recorded". | Show only the id, severity, location and status, and leave the ledger unchanged |
| When the page gets the line counts | In the documents read, next to the branch read, at the build, review and done nodes, so the 2 s watch updates them | A separate IPC call made by the Builds page |
| Local e2e runs | Only after the user is asked. The implementor reports `NEEDS-E2E`, and the orchestrator asks and proceeds after 5 minutes without a reply. CI always runs the e2e. | Never local (the previous rule) |

Defaults stated, not asked:

- **A finding's criterion:** the AC ids named in its problem or evidence (`AC\d+`). If it names none and the review has failing criteria, the column reads "see failing: AC2, AC4". Otherwise it shows "—".
- **Issue status:**
  - "rejected" when the writer rejected the finding;
  - "fixed in round n" when the writer accepted it and the next round did not raise it again (same id);
  - "checking" while that next round is live;
  - "open" once the build ended with it unresolved, or when the writer has not analysed it yet.
- **Agent status:**
  - Writer: writing while `phase: implementing` and the ledger is running; otherwise waiting while it runs, and idle once done or paused.
  - Reviewer: checking while `phase: reviewing`; otherwise waiting or idle in the same way.
  - Reader: idle.
- **"matches git":** the set of changes.md paths equals git's changed set, minus `docs/specs/<feature>/` workflow files and paths git ignores.
- **Untracked files:** an untracked file's "+" is its line count, through the environment's read. Binary files show "binary" and no counts.

## Approach

1. **Ledger addition (`src/shared/build-docs.ts`, `src/main/workflow/build-loop.ts`).**
   - `reviewSection` writes a Problem column (cell-escaped) and the "Failing criteria" line.
   - The build loop already holds `review.criteria`, so no other engine change is needed.
   - Unit tests for the new rendering.
2. **Derivation (`src/shared/build-main.ts`, new; pure).** It works from the ledger text, the ledger header (`parseLedger`), the tasks facts, the changes.md text and the git line counts, and gives:
   - the round cards;
   - the agent cards, with their tools from `BASE_TOOLS` and `effectiveTools`;
   - the issue rows;
   - the files summary and its rows.
   It reads both the old and the new findings tables. Unit tests cover every round state, agent status, issue status and files mismatch.
3. **Git line counts (`src/main/git/git.ts`).** A new `diffStat(root)` gives `{ path, added, removed, binary }[]` via `diff --numstat -z HEAD` and the untracked list, through the launcher, so the env boundary holds.
   - `feature-docs.ts` calls it at build, review and done, and adds `FeatureDocs.lineCounts: { path, added, removed, binary }[] | null`.
   - No IPC channel is added or renamed.
   - Unit tests cover the parse (renames, binary, untracked) and a failing read.
4. **Renderer.** The Builds page's main column replaces the placeholder with `RoundCards`, `AgentCards`, `IssuesTable`, `FilesChanged` and `NextBarView`, plus CSS, from Build.dc.html's values.
   - Tokens only; real `button` and `table` elements; text for every status; the spinner stops under `prefers-reduced-motion`.
   - The Next bar uses the same handlers as the Workspace's, lifted or shared so that both call the same actions.
5. **Tests.**
   - Unit tests for the derivation, the renderer and git.
   - An e2e with the fake model server reaching the round cards, agent cards, issues and files changed, typechecked and run on CI.
   - A local e2e run only after the user is asked.
   - The 1440 by 900 capture from the CI e2e is compared with Build.png.
6. **Docs.** CHANGELOG `## [Unreleased]`; design-notes §6 and §7 with "Kept differences (p7-rounds-agents-issues)", covering no elapsed or cost, the reader shown as not used, and the criterion derived from text; workflow-engine.md, covering the ledger columns and the line-count read; CLAUDE.md's reading list; the phase doc; the progress follow-ups.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The ledger's findings table has no problem text or criterion | `src/shared/build-docs.ts` `reviewSection`: the columns are Finding, Severity, Location, Implementor decision, Reasoning, Action |
| The build loop holds the reviewer's criteria per review | `src/main/workflow/build-loop.ts:658` `criteria: review.criteria`; `LedgerReview.criteria` in build-docs.ts |
| The ledger header names both models | `renderLedger`: `Writer: … Reviewer: …` |
| Tool tables and tightening exist; no project stores a tightening | `src/shared/jobs.ts` `BASE_TOOLS`; `src/main/policy/tightening.ts` `effectiveTools`; the only tightening value is `DEFAULT_POLICY_CONTEXT` `{ remove: {} }` (`src/main/policy/context.ts:81`) |
| git gives changed paths, but no line counts | `src/main/git/git.ts:86` `changedPaths`; no numstat function |
| The documents read already does a git read per read | `src/main/workflow/feature-docs.ts:43,115` `currentBranchOf` |
| The Next bar is reusable | `src/shared/next-bar.ts:495` `nextBarOf`; `src/renderer/workspace/NextBar.tsx:133` `NextBarView` |
| The page has a main-column placeholder | `src/renderer/builds/BuildsPage.tsx:202` |

## Risks

- **The ledger format change could break readers.** That covers `parseLedger`, `build-tasks.ts`, the plugin-written ledgers in this repo and the summary renderer. The new column is appended and the parser is tolerant. Unit tests over old ledgers (such as `docs/specs/p7-tasks-panel/build-ledger.md`) reveal it early.
- **A numstat read per documents read is slow on WSL or SSH.** It is limited to the build, review and done nodes. The 2 s update is checked by the e2e on CI and noted for a manual check.
- **The Next bar's actions live in WorkspaceScreen.** Sharing them may need a small lift. If the lift grows large, the implementor reports it instead of duplicating handlers.

## Open questions

none
