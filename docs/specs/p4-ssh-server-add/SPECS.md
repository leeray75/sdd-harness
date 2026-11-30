---
status: approved
ticket:
---

# p4-ssh-server-add

## Problem

The Add project wizard (D47) can add an SSH project only on a server that is already saved and trusted. Nothing in the app can save one. The server store (`src/main/projects/servers.ts`: `add`, `trustHostKey`, `remove`), the secret names and the transport's host-key check exist since `p4-env-ssh` (D43), but no IPC reaches them. The wizard's SSH card says "No saved server yet: adding one comes next". A user cannot see a server's host-key fingerprint, so cannot confirm and pin it.

## Goals

- **G1:** An Add server dialog, opened from the wizard's SSH card. It has the name, host, port, user and sign-in method (key file with an optional passphrase, SSH agent, or password), and it saves the server untrusted with its secret in the secret store.
- **G2:** A host-key probe. Main connects on a throwaway transport and returns the offered `SHA256:` fingerprint, which the dialog shows for the user to confirm. Trust pins only the fingerprint main's own last probe got. A sign-in check follows the trust.
- **G3:** On the SSH card, a saved server that is not trusted can be checked again (probe, confirm, trust) or removed.
- **G4:** `SshTransport.close()`, so a probe leaves no open connection.
- **G5:** D48 and the docs record the rules. The progress file's "Not wired to a UI" follow-up is resolved.

## Non-goals

- Editing a saved server, a server management screen, and removing a trusted server.
- Replacing a changed host key: a changed key always refuses (D43), and changing it waits for an edit flow.
- Re-probing a trusted server, other than the probe answering "changed".
- Generating keys, and reading `~/.ssh/config` or `known_hosts`.
- A live SSH run in CI. Unit tests use fakes, and the e2e uses a fake probe.
- Browsing folders on the server (the wizard types SSH folders, D47).

## Design

### 1. Shared model: `src/shared/ssh-server-form.ts` (new; no Node, Electron or DOM import)

**Field checks.** These move from `servers.ts`, which then imports them. The store's behaviour and its reasons do not change.

- `cleanServerName`: 1 to 80 characters after trimming, with no line break.
- `cleanServerHost`: a DNS name, an IPv4 address, or an IPv6 address, bare or in brackets.
  - The IPv6 test is a pure function in this module, since `node:net` cannot be imported here.
  - A unit test runs it over a table and checks it agrees with `node:net` `isIPv6`.
- `cleanServerPort`: a whole number from 1 to 65535.
- `cleanServerUser`: the store's user name pattern.
- `cleanAuth`: one of three shapes, with exactly their keys:
  - `{ method: 'key', keyPath, hasPassphrase }`, where the key path is absolute on any OS (a POSIX `/…`, a Windows drive `X:\…` or `X:/…`, or a UNC `\\…`), at most 1024 characters, with no NUL and no line break;
  - `{ method: 'agent' }`;
  - `{ method: 'password' }`.
- `FINGERPRINT_PATTERN`: `^SHA256:[A-Za-z0-9+/]{43}$`.
- `SERVER_REASONS` moves here unchanged, and `servers.ts` re-exports it.
- `MAX_SERVER_SECRET_LENGTH = 4096`. A unit test asserts it equals `MAX_SECRET_VALUE_LENGTH`.

**Types that cross the bridge.** No type carries a secret back to the renderer.

- `ServerAuthInput`: the three `cleanAuth` shapes.
- `AddServerRequest`: `{ name; host; port; user; auth: ServerAuthInput; secret?: string }`.
- `ServerIdRequest`: `{ server: string }`, used by probe and remove. The id is a lowercase UUID.
- `TrustRequest`: `{ server: string; fingerprint: string }`.
- `KeyBrowseRequest`: `{}`, an empty plain object.
- `ServerCallRefusal`: `{ ok: false; code: 'untrusted-sender' | 'invalid' | 'no-gesture' | 'refused'; reason: string }`.
- **The results:**
  - `AddServerResult`: `{ ok: true; server: { id; name; trusted: false } } | ServerCallRefusal`.
  - `ProbeResult`: `{ ok: true; outcome: ProbeOutcome } | ServerCallRefusal`, where `ProbeOutcome` is one of:
    - `{ kind: 'fingerprint'; fingerprint }`;
    - `{ kind: 'trusted' }`, the pinned key matched;
    - `{ kind: 'changed' }`;
    - `{ kind: 'failed'; reason }`, with the reason from `SSH_RECONNECT_REASONS` for `auth-failed`, `unreachable` or `unsupported-system`.
  - `TrustResult`: `{ ok: true; server: { id; name; trusted: true }; signIn: { ok: true } | { ok: false; reason } } | ServerCallRefusal`.
  - `RemoveServerResult`: `{ ok: true } | ServerCallRefusal`.
  - `KeyBrowseResult`: `{ ok: true; path: string | null } | ServerCallRefusal`.

**Guards.** `parseAddServerRequest`, `parseServerIdRequest`, `parseTrustRequest` and `parseKeyBrowseRequest` each return `{ ok: true; request } | { ok: false; reason }`. Each takes a plain object with exactly the named keys at every level. Every field is checked with the field checks above. The add guard also checks the secret:

- it is required exactly when the method is password, or a key with `hasPassphrase: true`;
- it is refused otherwise;
- when present it is 1 to 4096 characters.

A refusal reason is fixed text and never echoes the input.

**Form helpers** for the renderer:

- `serverFormReason(form)`: the first fixed reason the form fails, or null.
- `secretKindForAuth(auth)`: `'password' | 'passphrase' | null`.

### 2. Transport close: `src/main/env/ssh-transport.ts`, `tests/support/fake-ssh-transport.ts`

- `SshTransport` gains `close(): void`.
- In `appSshTransport` it ends the client and forgets the session, and the state becomes `unreachable`. It writes no "connection was lost" line, the same quiet path a deliberate reconnect takes. On a transport with no client it does nothing.
- The fake records the close and moves to `unreachable`.
- The SSH backend never calls `close()`. Environments still have no close (D41).

### 3. Main server calls: `src/main/projects/server-calls.ts` (new)

The module has no Electron import, and no `node:fs`, `node:fs/promises` or `node:child_process` import.

`createServerCalls(deps)` takes:

- `isTrustedSender`, `tracker` and `logger`;
- `servers`: the store (`add`, `get`, `list`, `trustHostKey`, `remove`);
- `probeTransport(server: SshServer): SshTransport`. The app passes `appSshTransport(server, { secrets, logger, latest: (id) => servers.get(id) })`.
- `projectsUsing(serverId): boolean`, from the registry's stored projects;
- `forgetTransport(serverId)`: `forgetSshTransport` in `src/main/env/index.ts`;
- `chooseKeyFile(defaultPath): Promise<string | null>`;
- `homeDir`;
- `now()`, for the probe expiry.

It returns `add`, `probe`, `trust`, `remove` and `keyBrowse`. Each answers a result, never rejects, and checks in this order:

1. the sender (`untrusted-sender`);
2. the guard (`invalid`);
3. the gesture (`no-gesture`).

All five need a gesture.

- **add** calls `servers.add({ name, host, port, user, auth }, secret)`. A store refusal answers `refused` with the store's reason.
- **probe** reads the saved server (`refused`, with "no saved server with this id" when it is missing). It makes a throwaway transport, connects, and always calls `close()` afterwards. The `ConnectResult` maps as follows:
  - `ok` → `trusted`;
  - `host-key-unknown` with a fingerprint → `fingerprint`, and main stores `{ serverId → fingerprint, at: now() }` in its probe map, replacing any earlier entry for that server;
  - `host-key-changed` → `changed`, which is never stored;
  - every other code → `failed`, with the `SSH_RECONNECT_REASONS` text.

  A throw also answers `failed` with the unreachable reason.
- **trust** answers `refused`, with the fixed reason "check the host key again before trusting it", unless the probe map has an entry for that server, younger than 5 minutes, whose fingerprint equals the request's. It then calls `servers.trustHostKey(id, fingerprint)` and deletes the entry, whether or not that succeeds. After a successful pin it makes another throwaway transport, connects, and closes it:
  - `ok` gives `signIn: { ok: true }`;
  - anything else gives `signIn: { ok: false; reason }` with the `SSH_RECONNECT_REASONS` text.

  The pin stays either way.
- **remove** refuses a trusted server with "a trusted server cannot be removed here". It calls `servers.remove(id, projectsUsing)`, and on success it calls `forgetTransport(id)` and deletes any probe entry.
- **keyBrowse** calls `chooseKeyFile(join(homeDir, '.ssh'))` and answers the path or null.

**Log line.** Each call writes one line:

- `ssh server <call>: accepted`;
- or `ssh server <call>: refused (<code>)`;
- with ` outcome=<fingerprint|trusted|changed|failed>` for probe, ` signin=<ok|failed>` for trust, and ` error=<ErrorName>` for a throw.

No line carries a name, host, port, user, key path, fingerprint, secret or server id.

### 4. Bridge, preload and wiring

- **`src/shared/bridge.ts`:**
  - the channels `harness:ssh-server-add`, `harness:ssh-server-probe`, `harness:ssh-server-trust`, `harness:ssh-server-remove` and `harness:ssh-key-browse`;
  - `HarnessBridge.servers: { add, probe, trust, remove, browseKey }`.
- **`src/preload/index.ts`:** exposes them, passing only the request.
- **`src/main/env/index.ts`:** exports `forgetSshTransport(id)`, which closes and drops the map entry.
- **`src/main/index.ts`:**
  - wires `createServerCalls` with the existing store, secrets, tracker and sender check;
  - `chooseKeyFile` is `dialog.showOpenDialog` with `openFile` and `showHiddenFiles`, reached only through `keyBrowse`;
  - `projectsUsing` reads the store's projects with `environment.kind === 'ssh'` and that server id.
- **The e2e fake probe.** In an unpackaged run with `HARNESS_SSH_PROBE_FAKE=1`, `probeTransport` is a fake. Its connect answers:
  - `host-key-unknown` with the fixed fingerprint `SHA256:` followed by 43 `A`s, while the server's `hostKey` is null;
  - `ok` when the pinned key equals that fingerprint;
  - `host-key-changed` otherwise.

  A packaged app ignores the variable. The fake lives in `src/main/env/ssh-probe-fake.ts`.

### 5. Renderer

- **`src/shared/add-project.ts` `whereCards`, SSH card texts:**
  - with no servers: "No saved server yet: add one to use this";
  - with only untrusted servers: "Host key not trusted yet: check it to use this".

  Availability does not change.
- **`WhereStep.tsx`:**
  - The SSH card gets an **Add server…** button. It is a real `button` outside the radio input, so it works while the card is disabled.
  - Each saved server that is not trusted is listed under the card with **Check host key** and **Remove** buttons. Remove asks for confirmation with a modal dialog: "Remove <name>? Its password or passphrase is deleted too."
- **`ServerDialog.tsx`** (new), a `<dialog>` opened with `showModal()`, with three panels:
  1. **Details.**
     - **Fields:** name, host, port (default 22), user, and the sign-in method radio (Key file, SSH agent, Password).
     - **Key file:** a monospace path field, **Browse…** and the "The key has a passphrase" checkbox with a passphrase field (`type="password"`, `autocomplete="off"`).
     - **Password:** a password field.
     - **Save:** shows `serverFormReason` live, linked with `aria-describedby`, and stays disabled while there is a reason. It only saves (one click, one request, D33), then moves to panel 2.
  2. **Host key.**
     - **Before a probe:** shows the saved server's name, the line "Saved, not trusted yet. Check its host key to use it.", and a **Check host key** button (primary) with **Not now**. The probe runs only on the Check host key click, which is its own gesture. No probe runs on its own: not after Save and not when the dialog opens.
     - **Fingerprint:** shows the server name, the fingerprint in monospace, and the line "Check this matches the server's key (run ssh-keygen -lf on the server's host key) before you trust it." The buttons are **Trust this key** (primary) and **Not now**.
     - **Changed:** "This server's host key has changed, so it cannot be trusted here", with Close.
     - **Failed:** the reason, with **Try again**.
     - **Trusted:** goes straight to panel 3.
  3. **Result.** Either "Signed in to <name>", or "The key is trusted, but sign-in failed: <reason>", with **Done**.

  Opened from the card's **Check host key**, the dialog starts at panel 2 "Before a probe" and runs no probe until its own Check host key button is clicked. "Not now" and Escape close it, leaving the server saved and untrusted.
- **`server-view.ts`** (new) holds the pure helpers: the panel for an outcome, the result texts, and the initial form.
- **`AddProjectWizard.tsx`:** after the dialog closes it calls `where` again. When a server was trusted, it selects the SSH card and that server.
- **Style.** Tokens only, the existing dialog styles (`Dialog.css`), real controls, status words beside colour, and focus returned to the opening button.

### 6. Tests

- **Unit:**
  - `ssh-server-form.test.ts`: the guards, the field checks (including the IPv6 table against `node:net`), the secret rules, `serverFormReason`, and the length constant.
  - `server-calls.test.ts`, with fakes:
    - the order of the sender, guard and gesture checks;
    - each probe mapping, and `close()` called after every probe and sign-in check, including on a throw;
    - the probe map: a second probe replaces the first, trust refuses a missing, mismatched or expired entry, and a `changed` result is never trustable;
    - trust pins and then runs the sign-in check, and both sign-in outcomes;
    - remove refuses a trusted or in-use server and calls `forgetTransport`;
    - keyBrowse opens on `<home>/.ssh`;
    - one log line per call, with no name, host, user, path, fingerprint, secret or id.
  - `server-view.test.ts`.
  - Transport `close()` in the existing SSH transport tests.
  - `bridge.test.ts`: the five channels and the `servers` member.
  - `add-project.test.ts`: the new card texts.
  - `ssh-servers.test.ts` (the store): still passes after the field-check move, with its cases unchanged.
- **E2E** (`tests/e2e/ssh-server-add.spec.ts`, with `HARNESS_SSH_PROBE_FAKE=1`):
  1. Add a password server, and see "Saved, not trusted yet".
  2. Click Check host key, and see the fingerprint.
  3. Trust it.
  4. See "Signed in".
  5. See the SSH card available with that server selected, and `ssh-servers.json` holding the pinned key and no password.
  6. Add a second server, choose Not now, and remove it from the card.

  The smoke test's exact bridge keys gain `servers`.

### 7. Docs

- **D48 in `docs/decisions.md`:**
  - the add-server dialog;
  - save then probe;
  - trust pinned only from main's own probe, within 5 minutes;
  - the sign-in check;
  - removing only untrusted servers;
  - `SshTransport.close()` for throwaway transports only;
  - the five gesture-checked calls.
- **`docs/environments.md`:** the SSH section (servers now added from the app, the probe, close).
- **`docs/workflow-engine.md`:** the "Projects" section names `server-calls.ts`.
- **CHANGELOG `[Unreleased]`.**
- **PRD F3:** "Built so far".
- **CLAUDE.md:** D1–D48, and item 6 names `server-calls.ts`.
- **README:** the status line and the decisions row.
- **design-notes §7:** the "Add server" dialog under Add project.
- **The progress file:** D48, and the "Not wired to a UI" follow-up resolved, plus new follow-ups.
- **`docs/human-actions.md`:** checked, and updated only if it lists the server calls.

## Acceptance criteria

- **AC1 — Shared model:** `src/shared/ssh-server-form.ts` has no Node, Electron or DOM import and exports Design §1. Its unit tests cover:
  - every guard, accepting the exact shapes and refusing extra keys, wrong types and bad values;
  - the secret required and refused by method;
  - the field checks, with the IPv6 table agreeing with `node:net` `isIPv6`;
  - `serverFormReason`;
  - `MAX_SERVER_SECRET_LENGTH === MAX_SECRET_VALUE_LENGTH`.

  No reason echoes an input value.
- **AC2 — Store unchanged:** `servers.ts` uses the shared field checks and re-exports `SERVER_REASONS`. Every existing case in `tests/unit/ssh-servers.test.ts` passes unchanged. The one behaviour change is that a key path is now checked as absolute on any OS (POSIX, drive letter or UNC) rather than by the host OS's `path.isAbsolute`, so a store on Linux would also accept a `C:` path; the existing relative-path refusal still holds.
- **AC3 — Transport close:** `close()` ends the client, sets `unreachable` and writes no lost-connection line. It does nothing with no client. The fake records it. No environment or backend code calls it (reviewed in code).
- **AC4 — Server calls:** the unit tests in Design §6 pass. In particular:
  - trust pins only a fingerprint equal to main's own unexpired probe entry for that server;
  - `changed` is never pinned;
  - every throwaway transport is closed, including after a throw;
  - each call writes exactly one log line with no server value.
- **AC5 — Bridge and wiring:**
  - the five channels, the preload and the handlers exist;
  - `HarnessBridge.servers` passes only the request;
  - the file dialog is reached only through `keyBrowse`;
  - `HARNESS_SSH_PROBE_FAKE` is read only when unpackaged;
  - `forgetSshTransport` closes and drops the shared transport.
- **AC6 — Dialog flow:** the e2e test in Design §6 passes. It covers add, the fingerprint shown, trust, signed in, the server selected, the pinned key in `ssh-servers.json` with no password, and an untrusted server removed.
- **AC7 — Where step:** the new SSH card texts come from `whereCards` (unit). Add server works while the card is disabled. Check host key and Remove appear only for untrusted servers.
- **AC8 — Look and access:**
  - no hex or rgb literal in new CSS;
  - real `button`, `input` and `label` elements;
  - the dialog uses `showModal()` and returns focus;
  - the Save reason is linked with `aria-describedby`;
  - secret fields are `type="password"`;
  - the fingerprint is in monospace and selectable.
- **AC9 — Boundary and secrets:**
  - no new `node:fs`, `node:fs/promises` or `node:child_process` import under `src/main/` outside the allowed modules;
  - `ssh2` is still imported only by `ssh-transport.ts`;
  - `env-boundary.test.ts` passes;
  - the secret is never in a log line, a result, `ssh-servers.json` or the renderer after the add call (the unit and e2e assertions).
- **AC10 — Docs:** D48 and every doc in Design §7 are updated. The phase doc is checked.
- **AC11 — Checks:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.

## Open questions

- 2026-11-30, revision 1: Save "saves, then probes at once" conflicted with "All five need a gesture" and D33 (one gesture serves one request; the add call consumed the Save click, so the probe was refused `no-gesture`). Decided: Save only saves; the probe runs on its own **Check host key** click in the dialog (Design §5 panel 2 "Before a probe"). Not taken: add also probes; probe needs no gesture; amending D33.
- 2026-11-30, revision 1: the card's Check host key no longer probes when the dialog opens (that relied on the click's 1 s gesture window). It opens panel 2 "Before a probe", and the probe runs on the dialog's own Check host key click.
