# Build ledger: p7-activity-log

state: done
revision: 1
resume on approve: no
current round: 2 of 3, in revision 1
phase: reviewing
Implementor: af518b9263ecb74d7, haiku    Reviewer: accb06ae22097bb31, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation, revision 0 (Mode 1)

- Tasks completed: T1, T2, T3, T4, T5, T6, T9
- Tasks not completed: T7 (e2e test (f) written and typechecked, with the fixture tests/fixtures/chat/build-refused.sse; not run locally), T8 (the capture comparison needs T7's run; design-notes §7 says it is pending)
- Changes file: 37 rows (11 created, 26 edited)
- Checks: targeted unit tests per task pass; full pnpm test 3409 passed, 69 skipped; typecheck, lint, format:check clean.
- Deviations or concerns: one block of tests/unit/build-calls.test.ts appended with a bash heredoc (to be reviewed); no optional fields on ToolCallStep (the runner records through the ActivityRecorder, the chat's onToolCall unchanged); denials recorded as refused tool records with their reason, not a second rule record; the activity sink gets tool records as well as reverts and network events; "created" is never written (write_file's result says only "wrote N bytes"); harness:build-activity checks a known project and the feature slug but not reachability (app data); the verdict line is emitted for review rounds only; the close's delete (onClosed in ship-handlers.ts, wired in index.ts) has no unit test; tsconfig node/web include and exclude for the render test; docs updated (PRD and the phase doc not stale).
- Spec problem: "NEEDS-SPEC-CHANGE: G1 'a passed flag: the tool result's `ok`': run_command returns ok:true for any run that starts, whatever the exit code (src/main/tools/run-command.ts:146-174), so a failing test is recorded passed and '· failed' never appears"
- NEEDS-E2E: tests/e2e/build-view.spec.ts test (f) (T7's run and T8's capture). The user's standing pre-approval of targeted local runs is in force; the orchestrator runs it.

## Implementation, revision 1 (Mode 3)

- Tasks completed: T2 (passed flag from the exit status line: `commandPassed` in job-runner.ts), T9 (D62, CHANGELOG, design-notes §6, workflow-engine.md, progress file). T5 confirmed unchanged.
- Tasks not completed: T7, T8 (the orchestrator runs the pre-approved targeted e2e and the capture comparison).
- Checks: targeted unit tests 123 passed; full pnpm test 3414 passed, 69 skipped; typecheck, lint, format:check clean.
- Deviations or concerns: new runner tests cover a non-zero exit, a time-out, a signal, `exit code 0` with more output, and near-misses (`exit code 10`, `exit code 0 extra`, a leading blank line, ok:false); the Mode 1 heredoc block in tests/unit/build-calls.test.ts still stands.

## Revision 1, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | docs/design-notes.md:320 | ACCEPT | The Activity log now exists, so the line's first half is stale (AC9) | Reworded to "No Elapsed or Cost. The elapsed time and the cost are phase 8." |
| R1-2 | minor | tests/unit/env-boundary.test.ts:53 | ACCEPT | The set holds four stores; the title said three and the header comment two | Title and header comment say four; env-boundary 11 passed |
| R1-3 | minor | bash.exe.stackdump | REJECT | The user's standing instruction is to leave it untouched and never commit it; it predates this work and explicit-path staging keeps it out | No action |

Problems: R1-1 the p7-rounds-agents-issues §7 line still says "No Activity log … The activity log is p7-activity-log" (stale, AC9); R1-2 the describe title says "three app-data stores" though the set now holds four; R1-3 the untracked crash dump in the repo root is not in changes.md and could be committed by accident.
Failing criteria: AC9 (partly)
Reviewer judgements on the deviations: all seven acceptable (heredoc block well-formed; recorder path records refusals once; sink gets only revert and network events from emit; "wrote" per G1; verdict for review rounds per G1; close delete untested but wired and the store's remove tested; full target and reason recorded in §7).
Needs a runtime check: overlapping activity reads on rapid pushes (no sequence guard, self-corrects); the read path's flush and notify settles without a loop; follow-the-end scrolling and the 2 s freshness.

## Revision 1, round 2 (PASS)

No findings. Both accepted fixes are in place (design-notes line 320; the env-boundary title and header comment say four). The reviewer accepts the R1-3 rejection: the file is outside the change, and explicit-path staging keeps it out.

Local e2e (orchestrator, under the user's standing pre-approval): `pnpm e2e tests/e2e/build-view.spec.ts`, 9 passed (1.1 m), including the new Activity test, now labelled (i). The capture `test-results/build-view/builds-page-activity.png` was compared with Build.png. The layout matches; the kept differences are in design-notes §7.

Needs a runtime check: unchanged from round 1.

Outcome: Clean

## Spec problems

- Revision 0 pause (implementor, Mode 1): G1 "a passed flag: the tool result's `ok`, and nothing of its output". run_command's ok is true whenever the process starts; the exit status is the first output line, written by the app (statusLine). Candidates: (1) drop passed/failed; (2) main reads the app's own status line (first output line) and keeps only the boolean, storing no output; (3) run_command returns ok:false on a non-zero exit (changes the tool contract); (4) show "ran <program>" with no result. User chose: Revise the spec (revision 1): candidate (2), main reads the exit status line and keeps only the boolean. Also in revision 1: harness:build-activity checks a known project and the slug, not reachability (the implementor's concern; the code already does this).

## Carried findings

none (the pause came from the implementation step, before any review)
