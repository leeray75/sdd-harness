# Add an SSH server from the Add project wizard, with a confirmed host key

**Parent:** none: no parent chosen
**Spec:** docs/specs/p4-ssh-server-add/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p4-ssh-server-add

## Context

The Add project wizard (D47) can add an SSH project only on a server that is already saved and trusted, and nothing in the app can save one. The server store, the secret names and the transport's host-key check exist (D43), but no IPC reaches them. This work adds an Add server dialog from the wizard's SSH card. It saves the server untrusted with its secret in the secret store, probes for the offered host-key fingerprint, pins only the fingerprint main's own probe saw, checks sign-in, and lets an untrusted server be checked again or removed. `SshTransport.close()` lets a probe leave no open connection.

## Required work

- T1 Shared form model
- T2 Store uses the shared checks
- T3 Transport close
- T4 Server calls
- T5 Bridge, preload and wiring
- T6 Renderer
- T7 E2E
- T8 Docs
- T9 Full checks

## Acceptance criteria

- **AC1 — Shared model:** `src/shared/ssh-server-form.ts` has no Node, Electron or DOM import and exports Design §1. Unit tests cover every guard, the secret rules by method, the field checks (the IPv6 table agrees with `node:net`), `serverFormReason` and the secret length constant. No reason echoes an input value.
- **AC2 — Store unchanged:** `servers.ts` uses the shared field checks and re-exports `SERVER_REASONS`. Every existing case in `tests/unit/ssh-servers.test.ts` passes unchanged. The one change: a key path is checked as absolute on any OS.
- **AC3 — Transport close:** `close()` ends the client quietly and sets `unreachable`. It does nothing with no client. The fake records it. No environment code calls it.
- **AC4 — Server calls:** trust pins only a fingerprint equal to main's own unexpired probe entry; `changed` is never pinned; every throwaway transport is closed; each call writes exactly one log line with no server value.
- **AC5 — Bridge and wiring:** the five channels, the preload, the handlers; the file dialog only through `keyBrowse`; `HARNESS_SSH_PROBE_FAKE` only when unpackaged; `forgetSshTransport` closes and drops.
- **AC6 — Dialog flow:** the e2e covers add, the fingerprint, trust, signed in, the server selected, the pinned key with no password in `ssh-servers.json`, and an untrusted server removed.
- **AC7 — Where step:** the new card texts come from `whereCards`. Add server works while the card is disabled. Check host key and Remove appear only for untrusted servers.
- **AC8 — Look and access:** tokens only, real controls, `showModal()` with focus returned, the Save reason linked by `aria-describedby`, password-type secret fields, a monospace selectable fingerprint.
- **AC9 — Boundary and secrets:** no new forbidden imports under `src/main/`; `ssh2` only in `ssh-transport.ts`; the secret is never in a log, a result, `ssh-servers.json` or the renderer after the add call.
- **AC10 — Docs:** D48 and every doc in Design §7 are updated, and the phase doc is checked.
- **AC11 — Checks:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.

## Out of scope

- Editing a saved server, a server management screen, and removing a trusted server.
- Replacing a changed host key (it always refuses, D43).
- Re-probing a trusted server, other than the probe answering "changed".
- Generating keys, and reading `~/.ssh/config` or `known_hosts`.
- A live SSH run in CI.
- Browsing folders on the server.

## Links

- Plan: docs/specs/p4-ssh-server-add/PLAN.md
- Spec and tasks: docs/specs/p4-ssh-server-add/SPECS.md, docs/specs/p4-ssh-server-add/tasks.md
