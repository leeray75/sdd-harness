# Summary Report: p4-ssh-server-add

Ticket: none   Date: 2026-11-30
Outcome: Clean
Review rounds: 2 of 3 per revision (revision 1); revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

An SSH server can now be added from the Add project wizard. **Add server…** on the SSH card opens a dialog with the name, host, port, user and sign-in method: a key file with an optional passphrase, the SSH agent, or a password.

- **One click per call (D33, D48):**
  - Save only saves the server, untrusted, with the password or passphrase in the secret store.
  - Check host key probes the server on a throwaway transport and shows the offered `SHA256:` fingerprint.
  - Trust pins it, but only when it equals main's own probe result from the last 5 minutes. A sign-in check follows, and the server is selected in the wizard.
- **Untrusted servers on the card:** each can be checked again or removed.
- **Shared form model (G1):** `src/shared/ssh-server-form.ts` holds the store's field checks, so the form and the store give the same reasons.
- **Server calls (G2, G3):** `src/main/projects/server-calls.ts` holds the five gesture-checked calls, each with one log line and no server value.
- **Transport (G4):** `SshTransport.close()` lets every probe leave no open connection.
- **Docs (G5):** D48 and the docs record the rules.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/ssh-server-form.ts | created | The shared model (Design §1): field checks, a pure IPv6 test, the auth check, `SERVER_REASONS`, `FINGERPRINT_PATTERN`, `MAX_SERVER_SECRET_LENGTH`, request and result types, four guards, `serverFormReason`, `secretKindForAuth` | T1 |
| tests/unit/ssh-server-form.test.ts | created | Guards, field checks, the IPv6 table against `node:net`, the secret rules, `serverFormReason`, the length constant (AC1) | T1 |
| src/main/projects/servers.ts | edited | Uses the shared field checks and re-exports `SERVER_REASONS`; a key path is checked as absolute on any OS (AC2) | T2 |
| src/main/env/ssh-transport.ts | edited | `SshTransport.close()`; `appSshTransport.close()` ends the client quietly and sets unreachable (AC3) | T3 |
| src/main/env/index.ts | edited | `forgetSshTransport(id)` closes and drops a shared transport (AC5) | T3 |
| tests/support/fake-ssh-transport.ts | edited | The fake records `close()` (AC3) | T3 |
| tests/unit/env-ssh.test.ts | edited | The close and `forgetSshTransport` cases (AC3, AC5) | T3 |
| src/main/projects/server-calls.ts | created | `createServerCalls`: add, probe, trust, remove and keyBrowse; sender, guard, gesture; the probe map with a 5-minute expiry; close after every throwaway connect; one log line per call (AC4) | T4 |
| tests/unit/server-calls.test.ts | created | The AC4 cases with fakes | T4 |
| src/shared/bridge.ts | edited | Five channels and `HarnessBridge.servers` (AC5) | T5 |
| src/preload/index.ts | edited | Exposes `servers.*`, passing only the request (AC5) | T5 |
| src/main/index.ts | edited | Wires the calls, the handlers, the key-file dialog (only through keyBrowse), `projectsUsing`, and the fake probe only when unpackaged (AC5) | T5 |
| src/main/env/ssh-probe-fake.ts | created | The e2e fake probe transport; no ssh2 import (Design §4) | T5 |
| tests/unit/bridge.test.ts | edited | The `servers` member and the five channels (AC5) | T5 |
| src/shared/add-project.ts | edited | The new SSH card texts in `whereCards` (AC7) | T6 |
| tests/unit/add-project.test.ts | edited | The new card texts (AC7) | T6 |
| src/renderer/projects/add/server-view.ts | created | Pure helpers: panels including "before a probe", texts, the initial form, the add request, `formAfterAdd` (revision 1; R1-1) | T6 |
| tests/unit/server-view.test.ts | created | Panel mapping, texts, the form helpers including `formAfterAdd` (revision 1; R1-1) | T6 |
| src/renderer/projects/add/ServerDialog.tsx | created | The Add server dialog and the remove confirmation. Save only saves; the probe runs on its own Check host key click; the secret is dropped from state after a successful add (revision 1; R1-1) | T6 |
| src/renderer/projects/add/ServerDialog.css | created | Dialog and server-row styles, tokens only, a monospace selectable fingerprint (AC8) | T6 |
| src/renderer/projects/add/WhereStep.tsx | edited | Add server outside the radio label; Check host key and Remove for untrusted servers (AC7) | T6 |
| src/renderer/projects/add/AddProjectWizard.tsx | edited | Re-reads `where` after the dialog and selects a newly trusted server | T6 |
| tests/e2e/ssh-server-add.spec.ts | created | The AC6 flow with `HARNESS_SSH_PROBE_FAKE=1` (revision 1: the probe on the second click) | T7 |
| tests/e2e/smoke.spec.ts | edited | The exact bridge keys gain `servers` | T7 |
| docs/decisions.md | edited | D48 | T8 |
| CLAUDE.md | edited | D1–D48; item 6 names the server files | T8 |
| docs/workflow-engine.md | edited | The Projects section gains the saved-server calls | T8 |
| docs/environments.md | edited | The SSH section: `close()` and adding servers from the app | T8 |
| CHANGELOG.md | edited | `[Unreleased]` entry; the stale "next subtask" sentence in the D47 entry removed | T8 |
| docs/PRD.md | edited | F3 "Built so far" | T8 |
| README.md | edited | The status line and the decisions row | T8 |
| docs/design-notes.md | edited | §7 "Add server dialog" | T8 |
| docs/phases/phase-04-progress.md | edited | D48; "Not wired to a UI" resolved; new follow-ups | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p4-ssh-server-add/PLAN.md | created | The approved plan | plan |
| docs/specs/p4-ssh-server-add/SPECS.md | created | The approved spec, revised once (revision 1) | plan, revision 1 |
| docs/specs/p4-ssh-server-add/SUBTASK.md | created | The child-ticket draft (no tracker) | plan |
| docs/specs/p4-ssh-server-add/tasks.md | created | T1–T9, all ticked | plan, all |
| docs/specs/p4-ssh-server-add/build-ledger.md | created | The build ledger | build |
| docs/specs/p4-ssh-server-add/changes.md | created | The implementor's record | build |
| docs/specs/p4-ssh-server-add/SUMMARY.md | created | This report | build |

Git and `changes.md` agree file for file.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 shared model | Met | `ssh-server-form.ts` has no Node, Electron or DOM import; `ssh-server-form.test.ts` covers the guards, secret rules, field checks, the IPv6 table and the length constant |
| AC2 store unchanged | Met | `tests/unit/ssh-servers.test.ts` has no diff and passes; the only change is the any-OS key path check |
| AC3 transport close | Met | Quiet close, a no-op with no client, the fake records it; called only from `server-calls.ts` and `forgetSshTransport` (review) |
| AC4 server calls | Met | `server-calls.test.ts`; the reviewer checked the trust rule, close in `finally`, the gate order and the log lines |
| AC5 bridge and wiring | Met | Channels, preload, handlers; the dialog only through keyBrowse; the fake only when `!app.isPackaged` (review) |
| AC6 dialog flow | Met | `tests/e2e/ssh-server-add.spec.ts` passes (implementor's `pnpm e2e`: 26 passed, 2 skipped) |
| AC7 Where step | Met | Card texts from `whereCards` (unit); Add server outside the radio label; the untrusted-server controls |
| AC8 look and access | Met | Tokens only, real controls, `showModal()`, `aria-describedby` on the Save reason, password fields, a monospace fingerprint (review) |
| AC9 boundary and secrets | Met | `env-boundary.test.ts` passes; ssh2 only in `ssh-transport.ts`; the secret is stripped in main and dropped from the renderer state after add (R1-1) |
| AC10 docs | Met | D48 and every doc in Design §7; `human-actions.md` and the phase doc checked, no change needed |
| AC11 checks | Met locally; CI pending | Re-run by the orchestrator after the review: typecheck, lint and format:check pass; `pnpm test` 104 files, 2337 passed, 69 skipped. `pnpm e2e` 26 passed, 2 skipped in the implementor's run after the R1-1 fix |

## Needs a runtime check

- **Live SSH probe.** The probe on a real server is not run. The ssh2 event order on a refused host key (`error` before `close`) is an older follow-up. If `close` comes first, the probe shows "unreachable" instead of a fingerprint. The throwaway sshd on this machine (127.0.0.1:2222) can confirm it by hand.
- **The dialog by hand:** focus returning to the opener, and Escape and Not now leaving the server saved and untrusted.
- **The key-file picker** (`showHiddenFiles`, opening on `~/.ssh`) on Windows, macOS and Linux.
- **The card's own Check host key** is not covered by the e2e (recorded as a follow-up).

## Review ledger

### Revision 1, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | `src/renderer/projects/add/ServerDialog.tsx:125-127` | ACCEPT | AC9 puts it in scope; `save()` never cleared `form.secret` after a successful add | `formAfterAdd` clears the secret on success, with a unit test |

### Revision 1, round 2 (PASS)

No findings. R1-1 verified resolved.

## Spec revisions

- **Revision 1:**
  - **Problem.** It came from the implementation step, before any review. Design §5 said Save "saves, then probes at once". That conflicted with "All five need a gesture" and D33 (one gesture serves one request), so the probe after Save was refused for no gesture.
  - **Your choice.** Revise the spec, with Save only saving and the probe running on its own Check host key click.
  - **The card's Check host key** opens the dialog at that step instead of probing on open.

## Rejected findings

None.

## Open issues

None.

- **Process slips by the implementor:**
  - It ticked T6 and T7 with `sed -i` instead of Edit. The ticks are correct.
  - One full `pnpm test` run had an EPERM temp-cleanup failure in `tool-command.test.ts`, a Windows file-lock race. It passed on the re-run and in the orchestrator's run.

## Git state

feature/p4-ssh-server-add; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, then open the pull request and merge it once every CI job is green. Or request changes.
