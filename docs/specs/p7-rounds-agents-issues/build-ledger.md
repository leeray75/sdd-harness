# Build ledger: p7-rounds-agents-issues

state: done
revision: 1
resume on approve: no
current round: 1 of 3, in revision 1
phase: reviewing
Implementor: a189c691bdbcbe396, haiku    Reviewer: a8690d4299d593a57, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation, revision 0 (Mode 1)

- Tasks completed: T1, T2, T3, T4, T5, T6 (typecheck of the spec; the run is on CI), T8
- Tasks not completed: T7 (needs the 1440 by 900 capture from an e2e run; the §7 kept-differences list was written from the code and must be checked against the capture)
- Checks: targeted unit tests per task pass; typecheck, lint and format:check pass; full pnpm test 3295 passed, 69 skipped. pnpm e2e not run (the subagent's permission check refused it; the orchestrator runs the pre-approved targeted e2e).
- Deviations or concerns: Ask for changes and Start next feature return to the chat on the Builds page (see the spec problem); shared Next bar actions moved to src/renderer/workspace/next-bar-calls.ts; line counts are read at implementing, reviewing and build-done, so a paused build shows "not checked against git"; FeatureBuild.changesText added; diffStat uses `git diff --no-index` with a new launcher option exitOneIsOk (only diffStat sets it); src/shared/build-main.ts imports effectiveTools from src/main/policy/tightening.ts (pure, but shared imports from main); later round text "Runs only if round <n-1> finds issues"; round 1 before any run "Runs after the code is written."; the issues table includes the U change rounds; the parsers read the findings table by its header names.
- Spec problem: "NEEDS-SPEC-CHANGE: G6 / AC6 'Its buttons run the same actions as the Workspace's': Ask for changes and Start next feature depend on WorkspaceScreen state (the review card's notes, the carried summary), so they cannot run in place on the Builds page"
- NEEDS-E2E: tests/e2e/build-view.spec.ts (tests g and h, the captures) and tests/e2e/next-bar.spec.ts (the Workspace handlers now call next-bar-calls.ts); local runs pre-approved by the user until further notice.

## Implementation, revision 1 (Mode 3)

- Tasks completed: T2, T5, T6, T7, T8 (T1, T3, T4 unchanged)
- Tasks not completed: none
- Checks: targeted unit tests 55 passed; `pnpm e2e tests/e2e/build-view.spec.ts tests/e2e/next-bar.spec.ts` (user pre-approved) run 1: 14 passed, 2 failed ((g), (h): the expectation text lacked "−0"); expectations fixed; run 2: 16 passed, captures written; full pnpm test 3299 passed, 69 skipped; typecheck, lint, format:check pass.
- Deviations or concerns: Not now and Not yet also return to the feature's chat (src/renderer/builds/builds-bar.ts), which the spec's two named exceptions do not cover; the summary prints "−0" for zero removals (the spec's "+a −d" form); a paused build shows "not checked against git"; src/shared/build-main.ts imports effectiveTools from src/main/policy/tightening.ts; T7 compared the local captures with Build.png, no CSS change, kept differences listed in design-notes §7.

## Revision 1, round 1 (PASS)

AC1–AC9 met on a static read. No findings. Reviewer judgements on the implementor's concerns: Not now and Not yet returning to the chat is acceptable (the only non-dead behaviour on the page; G6/AC6 could name them in a one-line spec update, optional); "−0" follows G5's "+a −d"; no line counts at a paused build matches G5's node list; build-main.ts importing the pure effectiveTools is acceptable; exitOneIsOk is opt-in and only diffStat sets it; FeatureBuild.changesText is needed for G5 without a new IPC call.

Needs a runtime check: `git diff --no-index` on Windows local git (the CI e2e confirms it); the capture against Build.png (the orchestrator viewed builds-page-main.png: it matches the layout); the e2e on all three OSes in CI.

Outcome: Clean

## Spec problems

- Revision 0 pause (implementor, Mode 1): G6 / AC6 "Its buttons run the same actions as the Workspace's": Ask for changes and Start next feature need WorkspaceScreen state. Candidates: (1) keep "return to the chat" for these two and name them as exceptions; (2) move the notes and the carried summary to app-level state; (3) hide the two buttons on the Builds page; (4) a shared notes component the page can open. User chose: Revise the spec (revision 1): Ask for changes and Start next feature return to the feature's chat; also in revision 1, the files comparison leaves out docs/specs/.sdd-state.json (the orchestrator's pre-approved local e2e run: 14 passed, 2 failed, tests (g) and (h) showed "2 files · +10 −0 · differs from git" with the lock file flagged "not in changes.md")

## Carried findings

none
