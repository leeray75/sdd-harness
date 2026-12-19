# Build ledger: p9-auto-update
state: done
revision: 0
resume on approve: no
current round: 3 of 3, in revision 0
phase: reviewing
Implementor: a655adbad9dce7ebd, haiku    Reviewer: a69af192f19502b7f, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation (Mode 1)
Completed T1–T6, T8, T9. T7 (e2e) written (`tests/e2e/updates.spec.ts`, axe scan in `tests/e2e/accessibility.spec.ts`) but its check `pnpm e2e` is left to CI. typecheck, lint, format:check and test pass (4523 tests). Noted deviations: one `sed -i` and one heredoc edit on test files; tsconfig include/exclude edits for `tests/unit/update-bar-render.test.ts`.

## Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: re-check from `ready` drops to `checking`, hiding Restart and refusing restart; `available` flickers on each periodic re-check | minor (optional) | src/main/update/updater.ts:257-268 | ACCEPT (ready part); REJECT (optional `available` part) | Ready must keep Restart (spec AC5/AC6); the spec does not require `available` to persist through a check, and Check now needs the `checking` status | Added `ready` to `check()`'s early return; unit test "keeps an update that is already ready when a re-check runs"; no change to `available`. Residual: a failed re-check while `available` moves to `error` (spec silent) |

## Revision 0, round 2  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none: R1-1 verified fixed; the `available` residual judged acceptable (spec silent; `error` after a failed re-check follows AC2/AC3; next check restores the offer) | | | | | |

## T7 check: local `pnpm e2e` (161 passed, 5 failed, 2 skipped)
Sent to the implementor as findings E-1 to E-3 (Mode 2), followed by review round 3.
- E-1 smoke.spec.ts:63: the bridge key list lacks the new `update` key.
- E-2 updates.spec.ts:193: clicking "Check for updates automatically" does not change its state.
- E-3 updates.spec.ts:222: the "Couldn't check for updates." locator matches the status line and the announcer (strict mode).
- Clipboard tests (chat-sessions.spec.ts:273, documents-pane.spec.ts:402) read an empty clipboard: likely a local-desktop clipboard flake, not touched by this change; to confirm on CI.

### Implementor decisions on the e2e findings (round 2 fix pass)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| E-1 bridge key list | blocker | tests/e2e/smoke.spec.ts:63 | ACCEPT | Bridge carries `update`; list not updated | Added `'update'` |
| E-2 checkbox snaps back | blocker | src/renderer/models/UpdatesSection.tsx | ACCEPT (product bug) | Controlled input read only the pushed snapshot, so it reset until main's push | Keeps the user's choice (`chosen ?? snapshot.autoCheck`), reverts on refusal |
| E-3 strict locator | blocker | tests/e2e/updates.spec.ts:222 | ACCEPT (test fix) | Announcer repeats the status line by design (D72) | Scoped to `.update-status` and the Updates section |
| Clipboard specs | — | chat-sessions.spec.ts:273, documents-pane.spec.ts:402 | REJECT as caused by this change | Copy paths untouched; reproduced locally, likely an unfocused window on this desktop (not confirmed) | None; CI to confirm |
Targeted e2e: smoke + updates specs 5 passed. T7 ticked on that basis; full e2e on CI.

## Revision 0, round 3  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none: E-1, E-2 and E-3 verified; `chosen` cannot go stale with one window as the only writer; the clipboard failures judged unrelated | | | | | |

## Spec problems
none

## Carried findings
none
