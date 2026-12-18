# Build ledger: p9-pilot-metrics
state: done
revision: 0
resume on approve: no
current round: 2 of 3, in revision 0
phase: reviewing (finished)
Implementor: a17f6a169527d0024, haiku    Reviewer: aa546864f4e4f83a3, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none
Local e2e: allowed by the user for this build ("Yes, run them").

## Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 race can hide the first-ship question (receipt before the done event is saved; no re-ask on change) | major | src/main/index.ts:1446-1449, FirstShipQuestion.tsx:29-41 | ACCEPT | Confirmed: the receipt mounted the card before the done event was saved | `pilotHooks.done` now runs before the receipt; `FirstShipQuestion` re-asks on each `pilot.onChanged` push and removes the listener on unmount |
| R1-2 no e2e for the first-ship question (AC13) | major | tests/e2e/pilot-metrics.spec.ts | ACCEPT | Seeding a shipped build by hand needs git state; the clicks-only walk already reaches the shipped card | `tests/e2e/full-walk.spec.ts` answers the question after Mark as done, checks it hides, and reads the pilot record (one done event, one first-ship answer) |
| R1-3 stray bash.exe.stackdump | minor | repo root | REJECT | Predates this work; the user's standing instruction is never to touch, delete or commit it | none |
| R1-4 pilot doc block splits the usage comment from its member | minor | src/shared/bridge.ts:331-360 | ACCEPT | Confirmed | Each comment now sits on its own member |

Checks after the fixes (implementor): build, typecheck, lint, format:check pass; pnpm test 246 files, 4418 passed, 69 skipped; pilot-metrics.spec.ts and full-walk.spec.ts at 680 px, 3 repeats: 12 passed. Formatting used `prettier --write` on the four touched files.

## Revision 0, round 2  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

The reviewer checked the R1-1 order and the listener cleanup and stale-answer cases, found the R1-2 walk assertions state-based (no fixed sleeps), and confirmed R1-4. R1-3 stands as rejected.

## After approval: CI round (user asked to check CI; not counted against the cap)
PR 74 run 50304764582 failed on Windows and Linux (macOS cancelled: no hosted runner).
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| CI-1 the smoke test's expected `window.harness` keys lack `pilot` | major | tests/e2e/smoke.spec.ts:63 | ACCEPT | Confirmed; the bridge now exposes `pilot` | Added `pilot` to the list; sweep found no other exhaustive list |

Review (round 3): PASS, no findings; the reviewer's own sweep of `tests/` agreed.

## After approval: second CI round (not counted against the cap)
PR 74 run 50318385695: check, Linux and macOS green; Windows failed a unit test that runs real git (5 s default limit on a stalled runner).
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| CI-2 env-ssh git test timed out at 5 s on Windows | major | tests/unit/env-ssh.test.ts:782-877 | ACCEPT | Real git, default limit; same cause as row 3a | 60 s limit on the git tests of env-ssh, command-protect, command-acceptance and env-container; CHANGELOG Fixed line |

Review (round 4): PASS, no findings; only limits changed, no missed git test.

## Spec problems
none

## Carried findings
none
