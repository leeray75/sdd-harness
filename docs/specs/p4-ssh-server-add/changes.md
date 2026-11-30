# Changes: p4-ssh-server-add

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/ssh-server-form.ts | created | The shared model (Design §1): field checks, IPv6 pure test, cleanServerAuth, SERVER_REASONS, FINGERPRINT_PATTERN, MAX_SERVER_SECRET_LENGTH, request and result types, the four guards, serverFormReason, secretKindForAuth, serverAuthOf. | T1 |
| tests/unit/ssh-server-form.test.ts | created | Guards, field checks, IPv6 table against node:net isIPv6, secret rules, serverFormReason, length constant equal to MAX_SECRET_VALUE_LENGTH (AC1). | T1 |
| src/main/projects/servers.ts | edited | Field checks, SERVER_REASONS and DEFAULT_SSH_PORT come from the shared model and are re-exported; SshAuth is the shared ServerAuthInput; a key path is checked as absolute on any OS (AC2). Store behaviour otherwise unchanged. | T2 |
| src/main/env/ssh-transport.ts | edited | SshTransport gains close(); appSshTransport.close() ends the client, forgets the session, sets unreachable and writes no line (AC3). | T3 |
| src/main/env/index.ts | edited | forgetSshTransport(id): closes and drops the shared transport of a server (AC5). | T3 |
| tests/support/fake-ssh-transport.ts | edited | The fake records close() (a closes count) and moves to unreachable (AC3). | T3 |
| tests/unit/env-ssh.test.ts | edited | Tests for the fake's close, appSshTransport close with no session, and forgetSshTransport (AC3, AC5). | T3 |
| src/main/projects/server-calls.ts | created | createServerCalls: add, probe, trust, remove, keyBrowse with the sender, guard, gesture order, the probe map (5-minute expiry), one log line per call, and a close after every throwaway connect (Design §3, AC4). | T4 |
| tests/unit/server-calls.test.ts | created | Covers the order of checks, each probe mapping, the probe map and expiry, trust and both sign-in outcomes, remove refusals, keyBrowse, and the log lines carrying no server value (AC4). | T4 |
| src/shared/bridge.ts | edited | Five channels (harness:ssh-server-add, -probe, -trust, -remove, harness:ssh-key-browse) and HarnessBridge.servers { add, probe, trust, remove, browseKey } (AC5). | T5 |
| src/preload/index.ts | edited | Exposes servers.* and passes only the request to each channel (AC5). | T5 |
| src/main/index.ts | edited | Wires createServerCalls (store, sender, tracker, log), the five ipcMain handlers, chooseKeyFile through showOpenDialog (openFile, showHiddenFiles) reached only from keyBrowse, projectsUsing from the store's ssh projects, and the HARNESS_SSH_PROBE_FAKE probe only when unpackaged (AC5). | T5 |
| src/main/env/ssh-probe-fake.ts | created | The e2e fake probe transport: offers SHA256 of 43 A's while unpinned, signs in when pinned to it, reports changed otherwise (Design §4). No ssh2 import. | T5 |
| tests/unit/bridge.test.ts | edited | The servers member in the exact key list, the five channel names, and each servers call sends only its request (AC5). | T5 |
| src/shared/add-project.ts | edited | The SSH card texts in whereCards: "No saved server yet: add one to use this" and "Host key not trusted yet: check it to use this" (Design §5). | T6 |
| tests/unit/add-project.test.ts | edited | The two new SSH card texts (AC7). | T6 |
| src/renderer/projects/add/server-view.ts | created | Pure helpers: the ServerPanel type with `before`, panelOfProbe, the before-a-probe, result, changed and remove texts, initialServerForm, addRequestOf, secretLabelOf (Design §5). Revision 1 added the before-a-probe panel and its text. Round 1 added formAfterAdd, which drops the secret from the form after a save. | T6, revision 1; R1-1, round 1 |
| tests/unit/server-view.test.ts | created | Panel mapping, texts including BEFORE_PROBE_TEXT, the initial form, the request built from a form, and formAfterAdd (AC8 support, AC9). | T6, revision 1; R1-1, round 1 |
| src/renderer/projects/add/ServerDialog.tsx | created | The Add server dialog with its panels (details, before a probe, probing, fingerprint, changed, failed, result) and the RemoveServerDialog confirmation. showModal, focus returned to the opener, aria-describedby on the Save reason (Design §5, AC8). Revision 1: Save only saves into the before-a-probe panel; Check host key there is the only probe; the mount probe and its lint disable are gone. Round 1: after a successful add the secret is dropped from the form state (formAfterAdd). | T6, revision 1; R1-1, round 1 |
| src/renderer/projects/add/ServerDialog.css | created | Dialog and Where-step server styles, tokens only (no hex or rgb), monospace selectable fingerprint (AC8). | T6 |
| src/renderer/projects/add/WhereStep.tsx | edited | The SSH card wrapped in a group with Add server (outside the radio label, so it works while disabled), Check host key and Remove for untrusted servers, and the two dialogs (Design §5). | T6 |
| src/renderer/projects/add/AddProjectWizard.tsx | edited | serversChanged: reads where again after a dialog closes, and selects the SSH card with a newly pinned server (Design §5). | T6 |
| tests/e2e/ssh-server-add.spec.ts | created | The e2e flow (AC6) with HARNESS_SSH_PROBE_FAKE=1: Save shows "Saved, not trusted yet", Check host key shows the fingerprint, Trust signs in, the card selects the server, ssh-servers.json holds the pin and no password, and an untrusted server is removed. Revision 1 moved the probe to the second click. The Server select is found by its combobox role. Passes. | T7, revision 1 |
| tests/e2e/smoke.spec.ts | edited | The exact bridge keys gain `servers` (Design §6). | T7 |
| docs/decisions.md | edited | D48 appended: the dialog panels, one click per call (Save only saves, Check host key probes, Trust pins), trust only the probed fingerprint within five minutes, the sign-in check, removing only untrusted unused servers, SshTransport.close() for throwaway transports, and the five gesture-checked calls (Design §7). | T8 |
| CLAUDE.md | edited | Decisions now D1–D48, and item 6 names server-calls.ts and the D48 files (Design §7). | T8 |
| docs/workflow-engine.md | edited | The Projects section gains the saved-server calls (D48), naming server-calls.ts and the bridge's servers member (Design §7). | T8 |
| docs/environments.md | edited | The SSH section: close() for throwaway transports only, and how servers are added and pinned from the app (D48) (Design §7). | T8 |
| CHANGELOG.md | edited | Unreleased: the Add server dialog entry (D48); the D47 entry's "next subtask" sentence removed as stale (Design §7). | T8 |
| docs/PRD.md | edited | F3 "Built so far" now says the Add server dialog is built (D48) and drops the "next subtask" sentence (Design §7). | T8 |
| README.md | edited | Status line gains the ninth subtask (D48); the decisions row reads D1–D48 (Design §7). | T8 |
| docs/design-notes.md | edited | §7 gains "Add server dialog (under Add project, D48)" with the four panels and the close behaviour (Design §7). | T8 |
| docs/phases/phase-04-progress.md | edited | D48 entry; the "Not wired to a UI" follow-up resolved; a new "From p4-ssh-server-add" follow-up block (Design §7). | T8 |
| docs/specs/p4-ssh-server-add/tasks.md | edited | Ticked T1 to T9 as each check passed (T6 and T7 after revision 1). | T1, T2, T3, T4, T5, T6, T7, T8, T9 |

Checked and unchanged: `docs/human-actions.md` (it lists only human-only actions; the server calls are gesture-checked, not human-only) and `docs/phases/phase-04-projects.md` (no mention of this subtask).
