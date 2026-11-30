# Plan: p4-ssh-server-add

Ticket: none (vibe planning; Phase 4 row 9)
Status: approved
Date: 2026-11-29

## Objective

Let the user add an SSH server from the Add project wizard, so an SSH project can be added without hand-editing `ssh-servers.json`. The server store (`add`, `trustHostKey`, `remove`), the secret names and the transport's host-key check exist since `p4-env-ssh` (D43), but no IPC reaches them (progress follow-up "Not wired to a UI"). This subtask adds the form, saves the password or key passphrase in the secret store, probes the server to get the host key fingerprint it offers, shows it for the user to confirm, pins it with `trustHostKey`, and then checks that sign-in works. It is the last Phase 4 subtask.

## Scope

- **In:**
  - **Add server dialog.** An "Add server…" button on the wizard's SSH card, usable even while the card is disabled, opens a modal dialog (like the Rules dialog, `showModal()`). Fields:
    - name;
    - host;
    - port (default 22);
    - user;
    - sign-in method: Key file, SSH agent or Password.
      - **Key file:** an absolute path, typed or chosen with **Browse** (a native file picker in main, gesture-checked, opening on `~/.ssh`), plus a "The key has a passphrase" checkbox and a passphrase field.
      - **Password:** a password field.

    The fields are checked as the user types with the store's own rules, moved to a shared module, and the reasons are fixed text.
  - **Save, then probe.**
    - **Save.** The dialog saves the server untrusted through `servers.add(input, secret)`. The secret goes to the secret store and never to the file, a log or the renderer again.
    - **Probe.** Main then runs a probe on a throwaway transport (not the shared per-server one) and closes it afterwards.
      - An unpinned key answers with the offered `SHA256:` fingerprint.
      - A pinned key that no longer matches answers "changed" and is never offered for trust (D43).
      - Other failures answer with the fixed reasons of `SSH_RECONNECT_REASONS`.
  - **Confirm and trust.**
    - **Show.** The dialog shows the fingerprint in monospace with the server name and a plain line: "Check this matches the server's key (`ssh-keygen -lf` on the server) before you trust it".
    - **Trust.** Trust sends `{ server, fingerprint }`. Main pins only the fingerprint its own last probe got for that server, and refuses a mismatch, an expired probe or no probe. The call is gesture-checked.
  - **Sign-in check after trust.** One more throwaway connect. It shows "Signed in" or the fixed reason: the sign-in was refused, unreachable, or not Linux or macOS. The key stays trusted either way. The dialog then closes, the Where step reloads, and the new server is selected when trusted.
  - **Untrusted servers on the card.** The card gets two actions on a saved, untrusted server, both gesture-checked:
    - **Check host key**, which runs the same probe, confirm and trust in the dialog;
    - **Remove**, which deletes it with its secrets through `servers.remove`, refused while a project uses it.

    A trusted server cannot be removed here.
  - **Card texts.** "No saved server yet: add one to use this", and "Host key not trusted yet: check it to use this".
  - **Main and IPC.** Five calls, with the same sender check, guard, gesture and one-log-line pattern as D47. No line names the host, user, key path, fingerprint or secret.
    - `harness:ssh-server-add`, gesture;
    - `harness:ssh-server-probe`, gesture;
    - `harness:ssh-server-trust`, gesture;
    - `harness:ssh-server-remove`, gesture;
    - `harness:ssh-key-browse`, gesture.

    The sign-in check is part of the trust call's answer, not a separate call. Every refusal is fixed text.
  - **Transport `close()`.** `SshTransport` gains `close()`, which ends the client without the lost-connection log line, so a probe leaves no open connection. The fake transport gains it too.
  - **Decision and docs.** D48, `environments.md` (the SSH section), `human-actions.md` if it lists the server calls, CHANGELOG, PRD F3, CLAUDE.md (D1–D48), README, design-notes §7, and the progress follow-ups.
- **Out:**
  - Editing a saved server, a servers management screen, and removing a trusted server.
  - Replacing a changed host key. A changed key keeps refusing (D43). Changing it needs the edit flow, which comes later.
  - Re-probing a server already trusted, except to show "changed" inside the probe.
  - Generating keys and reading `~/.ssh/config`.
  - Live runs against a real server in CI. The unit tests use the fake transport, and the e2e covers the dialog against a fake probe.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, repo, base | `p4-ssh-server-add`, this repo, `main`, branch `feature/p4-ssh-server-add` | n/a (phase doc names) |
| Where the form opens | A modal dialog from an "Add server…" button on the SSH card; the wizard stays on Where | Inline under the card; its own wizard step |
| Save order | Save untrusted (secret in the store), then probe; an untrusted server is finished later with "Check host key" | Probe first and save only on trust (needs a new path holding the secret in memory) |
| What trust accepts | Main pins only the fingerprint its own last probe got for that server; the renderer's echo must match | Pin any valid fingerprint the renderer sends after a gesture |
| Sign-in check | One throwaway connect after trust, result shown, key stays trusted | Trust only; sign-in problems surface in the folder checks |
| Sign-in methods | Key file (optional passphrase), agent and password | Key file and agent only |
| Key file choice | Browse (main's file picker, gesture, opens on `~/.ssh`) plus a typed absolute path | Typed path only |
| Server management | Remove only, for untrusted servers | Neither; edit and remove |

## Approach

- **Shared (`src/shared/ssh-server-form.ts`, new).**
  - **Types:** the dialog's request types (`AddServerRequest {name, host, port, user, auth, secret?}`, `ProbeRequest {server}`, `TrustRequest {server, fingerprint}`, `RemoveServerRequest {server}`), their strict guards, and the result types.
  - **Probe results:** `{fingerprint}`, `changed`, `trusted-already`, or a refusal.
  - **Trust results:** the sign-in check's outcome.
  - **Field checks:** the per-field checks the store uses (name, host, port, user, key path, fingerprint pattern) move here. `servers.ts` then imports them, so the form and the store give the same reasons. `SERVER_REASONS` stays the store's list and is re-exported.
- **Transport.** `close()` on `SshTransport` in `src/main/env/ssh-transport.ts` and the fake in `tests/support/fake-ssh-transport.ts`. `appSshTransport` ends its client quietly.
- **Main (`src/main/projects/server-calls.ts`, new).** `createServerCalls(deps)` with add, probe, trust, remove and keyBrowse. Each checks the sender, the guard and the gesture in that order, as `add.ts` does.
  - **Probe** makes a throwaway transport with `appSshTransport(server, {secrets, logger})` (injected as `probeTransport` for tests), connects, closes, and maps the `ConnectResult`. A `host-key-unknown` result stores `{serverId → fingerprint, at}` in an in-memory map, kept for a few minutes.
  - **Trust** checks the map entry, calls `servers.trustHostKey`, clears the entry, then runs the sign-in connect on another throwaway transport, now pinned, and closes it.
  - **Remove** refuses a trusted server, calls `servers.remove(id, inUse)` with `inUse` from the registry's projects, and drops the server's entry from `sshTransports` (a new `forgetSshTransport(id)` in `src/main/env/index.ts`).
  - **Key browse** opens the file dialog through an injected `chooseFile`.
- **Wiring.** `src/shared/bridge.ts` gets `HarnessBridge.servers` with the five calls. `src/preload/index.ts` exposes them, passing only the request. `src/main/index.ts` wires the deps, the handlers and `dialog.showOpenDialog`, with `openFile` reached only through keyBrowse. After add, trust and remove, the Where info is fetched again by the renderer. The overview is unaffected.
- **Renderer.**
  - `src/renderer/projects/add/ServerDialog.tsx` (new), with its pure helpers in `server-view.ts` (new). The dialog's steps are Details, then Check host key, then Signed in or its reason.
  - `WhereStep.tsx` gets the Add server, Check host key and Remove controls on the SSH card.
  - `AddProjectWizard.tsx` reloads `where` after the dialog closes.
  - The `whereCards` texts in `src/shared/add-project.ts` change.
- **Tests.**
  - **Unit:** guards and field checks; the server calls with fakes (sender, guard, gesture order; the probe map; a mismatched, expired or missing trust; `changed` never trusted; sign-in outcomes; remove refusals; one log line with no value); the transport `close()`; `server-view` helpers; the bridge keys.
  - **E2E:** the dialog against a fake probe. Main uses a test probe when `HARNESS_SSH_PROBE_FAKE` is set in an unpackaged run, like `HARNESS_USER_DATA`. It adds a server, shows a fingerprint, trusts it, sees the server selected, and removes an untrusted one. The smoke test's bridge keys gain `servers`.
- **Order of work.** The shared module and field-check move, then the transport `close()`, then the server calls, then the bridge and wiring, then the renderer, then the e2e, then the docs.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The store already adds a server untrusted with its secret in the secret store, pins only through `trustHostKey`, and removes with an in-use check | `src/main/projects/servers.ts` (`add`, `trustHostKey`, `remove`, `SERVER_REASONS`) |
| A connect to an unpinned server fails with `host-key-unknown` and carries the offered fingerprint | `src/main/env/ssh-transport.ts:21-23`, `:494-499` (`hostVerifier` sets `hostFailure`) |
| A changed key is `host-key-changed`, never replaced | `checkHostKey` in `ssh-transport.ts:141` |
| The transport has no close, so a probe would leave its client open | `SshTransport` interface, `ssh-transport.ts:107-123` |
| The shared transports live in one map, keyed by server id, and read the latest saved server at connect | `src/main/env/index.ts:77-92` (`latest: (id) => ssh.servers.get(id)`) |
| `reconnect()` drops the fingerprint, mapping to fixed reasons | `SSH_RECONNECT_REASONS` and `connectionPartFor` in `src/main/env/ssh.ts` |
| The wizard sees servers as id, name and trusted only, and the card says adding comes next | `src/main/projects/add.ts:186-191`, `src/shared/add-project.ts:408-433` |
| The D47 call pattern (sender, guard, gesture, one log line, fixed refusals) is in `add.ts` | `src/main/projects/add.ts:1-120` |
| No design screen covers the SSH server form | `docs/design/screens/` has no SSH screen; design-notes mention only the model server form (`Models2Add`) |
| The next decision number is D48 | `docs/decisions.md:650` is D47, the last |

## Risks

- **The secret crosses IPC once, renderer to main, in the add call.** It must never be logged or echoed back. The call-log tests assert that no value appears, and the guard refuses extra keys.
- **The probe map is keyed by server id.** A second probe replaces the first, so the last fingerprint shown is the one trusted. A trust after the user re-saved details is refused because the probe is gone. The unit tests cover both.
- **The ssh2 event order on a refused host key is still unconfirmed live** (`error` before `close`, an existing follow-up). If `close` wins, the probe answers "unreachable" instead of a fingerprint. That shows up only in a live run, so it is listed under "needs a runtime check", and the existing throwaway sshd on this machine (127.0.0.1:2222) can confirm it by hand.
- **Agent sign-in on Windows** depends on the OpenSSH agent pipe being up. The sign-in check reports a refused sign-in, which is right, but the reason could mislead. The fixed text stays generic.

## Open questions

None.
