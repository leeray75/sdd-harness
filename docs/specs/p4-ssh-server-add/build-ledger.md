# Build ledger: p4-ssh-server-add
state: done
revision: 1
resume on approve: no
current round: 2 of 3, in revision 1
phase: reviewing
Implementor: a29bc57e0e170e7b6, haiku    Reviewer: a7db675bfd0d598f8, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation, revision 0 (paused at T7)
T1–T6 done and ticked. Checks: typecheck, lint, format:check pass; `pnpm test` 104 files, 2335 passed, 69 skipped; `pnpm e2e` 25 passed, 1 failed (`ssh-server-add.spec.ts`), 2 skipped. T7 fails at the fingerprint step; T8 and T9 not started. Notes from the report:
- The Check host key path probes on dialog mount, inside the 1 s gesture window of the click; not covered by e2e and timing-sensitive.
- A probe clears any earlier map entry before it connects, so a `changed` result leaves no entry.
- A probe that throws logs as `accepted outcome=failed error=<Name>`.
- `src/main/env/ssh-probe-fake.ts` returns a Proxy for `sftp` that rejects with ENOTCONN (never used by the probe).
- One `react-hooks/set-state-in-effect` lint disable on the dialog's mount probe, with a reason.

## Implementation, revision 1 (Mode 3)
T6 redone, T7, T8 and T9 done; all tasks ticked. Checks: typecheck, lint, format:check pass; `pnpm test` 104 files, 2336 passed, 69 skipped (a first run had one EPERM temp-cleanup failure in `tool-command.test.ts`, which passed on the re-run and alone); `pnpm e2e` 26 passed, 2 skipped. Notes:
- Save only saves; "Before a probe" panel with Check host key; the mount probe and its lint disable are removed.
- The e2e finds the Server select by its combobox role; the card's own Check host key is not covered by e2e (recorded as a follow-up).
- T6 and T7 boxes were ticked with `sed -i` instead of Edit (a process slip; the ticks are correct).
- `docs/human-actions.md` and the phase doc need no change.

## Revision 1, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | `src/renderer/projects/add/ServerDialog.tsx:125-127` | ACCEPT | AC9 puts it in scope; `save()` never cleared `form.secret` after `added.ok` | `formAfterAdd(form)` in `server-view.ts` clears the secret after a successful add, with a unit test. Checks: typecheck, lint, format:check, the two unit files (36 passed), `pnpm e2e` 26 passed, 2 skipped |

R1-1: after a successful `servers.add`, `save()` keeps `form.secret` in React state for the dialog's life; AC9 says the secret is never in the renderer after the add call. Suggested fix: clear `secret` once `added.ok`.
Reviewer found sound: the trust rule, close in `finally`, gate order, one log line, remove, wiring (fake only unpackaged, dialog only through keyBrowse), AC2 test file unchanged, changes.md agrees with git, docs.
Needs a runtime check: focus return and the Escape and Not now paths; the `showHiddenFiles` key dialog on each OS; the card's own Check host key path.

## Revision 1, round 2  (PASS)
No findings. R1-1 verified resolved: `save()` calls `setForm(formAfterAdd)` only on success, a refused add keeps the form for retry, and the new unit test covers it. No new runtime checks.

## Spec problems
- Revision 0 pause (from the implementation step): SPECS.md Design §5 "It saves, then probes at once." conflicts with Design §3 "All five need a gesture." and D33 (one gesture serves one request; `consume()` clears it). The Save click is consumed by `add`, so the following probe is refused `no-gesture`. Candidates: (1) Save only saves, then a "Check host key" button probes on a second click; (2) `add` runs the probe in the same call; (3) `probe` needs no gesture; (4) amend D33. Implementor recommends (1). User chose: Revise the spec, with option (1) Save only saves and the probe runs on its own Check host key click; and the card's Check host key opens the dialog's "Before a probe" panel instead of probing on open. SPECS.md Design §5, §6 and Open questions edited (revision 1); tasks T6 unticked and T6, T7 noted. Awaiting the user's /sdd:approve.

## Carried findings
none (no review has run yet)
