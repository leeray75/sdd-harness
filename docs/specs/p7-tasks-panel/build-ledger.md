# Build ledger: p7-tasks-panel

state: done
revision: 1
resume on approve: no
current round: 2 of 3, in revision 1
phase: reviewing
Implementor: a0c3008e72a9512dc, haiku    Reviewer: a01eb0c3fbf9c7357, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation, revision 0 (Mode 1)

- Tasks completed: T1, T2, T3, T4, T5, T6, T7, T8
- Tasks not completed: none
- Checks: typecheck, lint, format:check, test (3221 passed, 69 skipped), build pass; build-view.spec.ts 6 passed; full e2e run 1: 101 passed, 2 failed (build-start (c), workspace Builds navigation: old behaviour), both tests updated and re-run green; e2e run 2 stopped at the user's request after 76 passing tests. CI runs the full e2e.
- Deviations or concerns: Issue left text read from SUMMARY.md's open issues (input beyond T1's list); unlisted ticks placed after the revision's last implementation entry; a Now row with an empty phase shows no worker line; build-start (c) and workspace e2e updated for the new behaviour; tsconfig entries for render tests.
- Spec problem: "NEEDS-SPEC-CHANGE: the branch chip while a build runs" (G1, AC1 name a branch chip; the only branch read is FeatureDocs.ship, read at build-done and closed only, so the chip shows only there)

## Implementation, revision 1 (Mode 3)

- Tasks completed: T9, T6 (typecheck only; the e2e runs on CI), T8
- Tasks not completed: T3 (its check is a manual `pnpm dev` look, not run because it needs a visible window; branch chip change in place, render tests and typecheck pass)
- Checks: feature-docs-branch.test.ts 7 passed; feature-docs tests 41 passed; typecheck, lint, format:check pass; full pnpm test 3228 passed, 69 skipped. No e2e run.
- Deviations or concerns: the e2e branch-chip check needs git on the CI runners (add-project e2e already relies on it).

## Revision 1, round 1 (ISSUES)

AC1–AC6 and AC8 met on a static read; AC7 partly open (no `pnpm dev` look, e2e on CI).

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | bash.exe.stackdump:1 | REJECT | The file predates the build; the brief says leave it alone; keeping it out of the commit is the commit step's job | None |
| R1-2 | minor (optional) | src/renderer/builds/BuildsPage.tsx:250 | ACCEPT | Correct about the code (not reachable today, but cheap) | Reader state keyed as `ledgerKey`; a target change closes it |

Needs a runtime check: the T3 `pnpm dev` look and the Build.png comparison; the 2 s update with a git read per documents read on WSL or SSH; the watch staying active while the Workspace is hidden.
Orchestrator note: the Mode 3 report said T6 was ticked but its box was empty; the implementor ticked it in the round 1 fix. Fix checks: builds-page-render 13 passed; typecheck, lint, format pass; full pnpm test 3228 passed.

## Revision 1, round 2 (PASS)

R1-2 fix confirmed; R1-1 rejection accepted. No findings. AC7 partly open: the `pnpm dev` look (T3) and the Build.png comparison are not done; e2e runs on CI.

Outcome: Clean

## Spec problems

- Revision 0 pause (implementor, Mode 1): G1 / AC1 "the ticket and branch chips": no source for the branch while a build runs. Candidates: (1) read the current branch in the documents read at every node through the git module; (2) keep the chip at build-done and closed only, as a kept difference; (3) remove the branch chip from G1 and AC1. User chose: Revise the spec (revision 1): main reads the current branch in every documents read through the git module; also recorded in revision 1: the Issue left text from SUMMARY.md, and the e2e runs on CI, not locally.

## Carried findings

none
