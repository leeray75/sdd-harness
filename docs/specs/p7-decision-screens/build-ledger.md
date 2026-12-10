# Build ledger: p7-decision-screens

state: done
revision: 0
resume on approve: no
current round: 2 of 3, in revision 0
phase: reviewing
Implementor: aa4179cd09f7cddbe, haiku    Reviewer: af9d5c76bba6b38f9, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation, revision 0 (Mode 1)

- Tasks completed: T1–T8 (all ticked)
- Tasks not completed: none
- Changes file: 43 rows (15 created, 28 edited)
- Checks: typecheck, lint and format:check clean. pnpm test: 3466 passed, 69 skipped, 1 failed. The failure is the timing test "flushes a batch within its delay" in activity-store.test.ts, a file this build did not change, and it passes alone on rerun. tool-reachability.test.ts hit a one-off EPERM that passed on rerun. Local `pnpm e2e tests/e2e/build-view.spec.ts` under the user's pre-approval: run 1 had 10 passed and (k) failed (it read SUMMARY.md before the build wrote it; the test was fixed); run 2 had 11 passed (a to k). The three 1440x900 captures were compared with the designs, and the kept differences are in design-notes §7.
- Deviations or concerns:
  1. Tests were appended to build-run.test.ts with a bash heredoc, and imports fixed and T4/T5 ticked with sed, against the edit rule.
  2. The limit screen's Not yet keeps the page, but the Next bar's Not yet returns to the chat (left unchanged).
  3. A new AppEvent kind, `revision-base-missing`, is the spec's "one log line" when the copy cannot be read.
  4. AC5 coverage gap: there is no build-calls test with a live controller outside a waiting revision, and no separate unit test that the copy is cleared at stop and finish.
  5. New fixtures: build-issues-1/2/3.sse and build-fix-1/2.sse.
  6. Kept differences: the hint shows before Revise, and the limit screen scrolls at 900 px.

## Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | tests/unit/build-loop.test.ts, tests/unit/build-calls.test.ts | ACCEPT in part, REJECT in part | (b) and (c) are in scope (AC5 "over the call"). (a) cannot be reached: `spec-changed` takes only REAPPROVE (workflow.ts:101), so no stop or finish runs while a revision waits, and approved() clears the copy first | Added the call-level test "gives the copy only while a revision waits, and clears it when the approval runs" (null while paused, the copy after Revise, null after the approval). No test for (a). build-calls 22 passed; typecheck, lint, format clean |

Problems: R1-1 AC5's tests are incomplete. Nothing checks that the copy is cleared at stop or finish, that the state call returns the copy while a revision waits, or that it returns null for a live controller outside a waiting revision. The code is correct: finish() clears the copy, and the call checks awaitingRevision().
Failing criteria: AC5 (tests only)
Reviewer judgements on the deviations: all acceptable. The heredoc and sed edits left the files well-formed. The limit screen's Not yet keeping the page is a reasonable reading and is recorded in D63. The revision-base-missing event is consistent. The fixtures are listed in changes.md. The kept differences are documented.
Needs a runtime check: the diff's Uint16 table (about 4M entries at 2,000 by 2,000 lines) and its speed on the renderer thread; the 1440 by 900 layout (stacked cards, the limit screen scrolling).

## Revision 0, round 2 (PASS)

No findings. The new call-level test covers R1-1 (b) and (c). The reviewer accepts the rejection of (a): `spec-changed` takes only REAPPROVE (workflow.ts:101), and approved() clears the copy (build-loop.ts:479).

Needs a runtime check: the new test's `vi.waitFor` uses a 10 s timeout, which may be tight on slower CI runners.

Outcome: Clean

## User-requested change round U1 (PASS)

Asked for after the commit, to fix CI run 48464022528: on Windows, test (j) failed all 3 attempts waiting for `next-bar--working`, because the fake build reached its spec-problem pause before that class was seen.

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| U1-1 | major | tests/e2e/build-view.spec.ts (j) | ACCEPT | The wait for the working class races a fast build; the test's own assertion is the paused sentence | (j) and (k) click Start build directly and keep their own end-state waits; the shared helper is unchanged. Local build-view e2e 11 passed; lint and format clean |

The reviewer passed it: the change is limited to (j) and (k), and no assertion is weakened beyond the racy wait. Needs a runtime check: the Windows CI job.

## Spec problems

none

## Carried findings

none
