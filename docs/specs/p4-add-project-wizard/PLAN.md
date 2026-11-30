# Plan: p4-add-project-wizard

Ticket: none (vibe planning; Phase 4 row 8)
Status: approved
Date: 2026-11-29

## Objective

Add the Add project wizard (F3, `docs/design/screens/Projects2Env.dc.html` and `Projects3Setup.dc.html`, design-notes §7 "Projects"). It has three steps, as the PRD says: where, folder and checks, and rules and models. Today the store and registry can add a project and set its rules, and `detectWsl`, `detectDocker` and `runProjectChecks` exist, but nothing in the renderer reaches any of them, and Add project is disabled.

This subtask wires them through checked IPC, enables Add project, and gives existing projects a Rules dialog. The dialog is the first handler for the human-only `change-rules` action (D3). Adding an SSH server (the form, its secret, and the host-key fingerprint confirm) is split off as a new row 9, `p4-ssh-server-add`. Until that lands, the wizard picks SSH projects from saved servers only.

## Scope

- **In:**
  - **Step 1, Where.** Four environment cards, as radio cards, with what was detected. An option that cannot be used stays visible, disabled, with its fix in words.
    - **This computer:** always ready. The line names the OS and its shell (Windows: PowerShell or Git Bash).
    - **WSL:** from `detectWsl` (Windows only). It shows "Found: <names>", or the fix ("WSL is not installed", "No Linux distribution installed"), and a distribution select.
    - **A server over SSH:** from the saved servers (no secret, no host key value crosses the bridge). It shows "Saved: <names>" and a server select. With no saved server it is disabled with "No saved server yet" (adding one is row 9).
    - **A dev container:** `detectDocker` on the host's docker when the wizard opens. A Docker select (This computer, or a WSL distribution from `detectWsl`) detects again on that distribution only when the user picks it. It shows the fixes: "Docker is not installed", "Docker not running: start it to use this", "No dev container found: start one from the repo's devcontainer.json". It shows a container select (running containers only; a stopped one is listed disabled with "Start it to use this").
  - **Step 2, Folder and checks.**
    - A folder field and a project name field. The name defaults to the folder's last segment, is editable, and follows the store's 1 to 80 character rule.
    - **Browse** opens the native folder picker for This computer and WSL. The WSL picker opens on the distribution's share (`\\wsl.localhost\<distro>`, or `\\wsl$`), and the chosen path maps back to a Linux path. A pick outside that distribution's share is refused. SSH and container folders are typed; a container folder defaults to `/workspaces/<last segment of the label folder>`.
    - The five checks (D45) run once when the folder is chosen, or after a short pause in typing, and again on **Check again**. They never poll, and a newer run replaces an older one's result. Connect tracker is shown disabled with its reason (D45 follow-up: there is nothing to connect yet).
    - **Gate:** only a failed git check blocks Continue, with its reason. Warnings and info never block.
  - **Step 3, Rules and models.**
    - Spec approval and review before every result are shown on and disabled (they are not rules, D40).
    - Round limit select 1, 2 or 3; Models select: Use my defaults, Self-hosted only, and Custom, disabled with "Comes with model routing (later phase)".
    - The commit message format field, checked with the shared `parseRules` as the user types, with the fixed reason shown.
    - The Next bar says "Add <name>", with **Add project** (primary) and **Back**. After a successful add the wizard returns to Projects, with the new card. It does not "open" the project: the workspace is phase 5.
  - **Main side and IPC.** Every call has the sender check (the app's own window). The calls are:
    - `harness:add-project-where` (read-only): the platform, `detectWsl`, the saved servers (id and name only) and `detectDocker` on the host.
    - `harness:add-project-docker` (read-only, guarded): `detectDocker` on one WSL distribution.
    - `harness:project-checks` (read-only, guarded `{ environment, root }`): makes a throwaway environment through `environmentFor`, connects it where its kind needs it, runs `runProjectChecks`, and closes it. It returns the five checks, or a fixed refusal.
    - `harness:project-browse` (gesture-checked, guarded `{ environment }`, local or WSL only): opens the native folder dialog and returns the path or null.
    - `harness:project-add` (gesture-checked, guarded `{ name, environment, root, rules }`): main runs its own git check on the root and refuses when it fails, never trusting the renderer. Then it calls `registry.addProject`, and on success invalidates the overview so the screen gets its push.
    - Each call logs one line with no path, name or secret, and refusals are fixed text that never echoes the input (as D46).
  - **Rules for existing projects (`change-rules`).**
    - A Rules item in the card menu opens a dialog with the step 3 rules form. It is disabled for the dev project (not in the store).
    - The human-only request for `change-rules` becomes `{ action: 'change-rules', project, rules }` with no feature. The other four actions keep `{ action, project, feature }`. The shared guard checks each shape exactly.
    - A `change-rules` handler on the human channel (sender, guard, gesture, D33) calls `store.setRules` through the registry, whose `live()` already rebuilds a project's handlers when its rules change. The overview is invalidated on success.
    - The bridge's human-action call takes the new shape.
  - **Projects screen.** Add project is enabled in the header and in the empty-state card. The empty card then matches design-notes §9 ("Centered card with Add project and a line on environments"), so that doc stays as it is. The disabled reason for Add project is removed.
  - **Decision D47 · Add project wizard and project rules,** recorded in `docs/decisions.md`: the wizard's IPC and its checks, the main-side git gate, the throwaway environment for checks, Browse for local and WSL only, docker detection on WSL on request, and the `change-rules` request shape and handler (amending D33's request for that one action).
  - **Tests.** Unit tests for the guards, the share-path mapping, the IPC handlers with fakes, the registry and store rules path, and the human channel's `change-rules` path. An e2e walk on a seeded store: This computer with a typed temp git folder, the checks, the rules, Add project, the new card; the git gate on a non-git folder; and the Rules dialog changing the round limit (checked in the seeded store file).
  - **Docs task:**
    - the CHANGELOG `[Unreleased]` entry;
    - D47;
    - the `docs/workflow-engine.md` "Projects" section (the wizard calls and `change-rules`);
    - `docs/workflow.md` if it lists `change-rules` as not wired;
    - PRD F3 "Built so far";
    - CLAUDE.md (D1–D47 and the reading list);
    - README;
    - `docs/environments.md` (detection and checks are now called by the wizard);
    - the progress file: row 9 `p4-ssh-server-add` added, and the follow-ups updated.
- **Out:**
  - Adding or editing an SSH server, its password or passphrase, and the host-key fingerprint confirm and trust: row 9, `p4-ssh-server-add`.
  - Opening the project after the add (the workspace, phase 5), and the sessions.
  - Connecting a tracker; model routing behind the policy (phase 8); the Custom model policy.
  - Browsing a folder on an SSH server or in a container.
  - Building or starting a dev container (D44: the app never builds one).
  - Running the test command (D45: detected, not run).

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Scope | Split off SSH server add as row 9 `p4-ssh-server-add`; the wizard picks saved servers | One subtask with the server form and the host-key confirm |
| Rules of existing projects | A Rules dialog from the card menu now; `change-rules` gets a handler and the request shape `{ action, project, rules }` (D47) | Rules at add only, `change-rules` left not-available |
| Folder choice | Browse with the native picker for This computer and WSL (share path mapped to Linux); typed for SSH and containers | Typed path everywhere |
| Failed checks | Only a failed git check blocks the add, in the renderer and again in main | Nothing blocks |
| Docker host | The host's docker when the wizard opens; a WSL distribution only when picked in the Docker select | Host and every WSL distribution at once; host only |
| Check timing | Once on folder choice (or a pause in typing), plus Check again; no polling | Only on a Check button |
| Base branch and branch | `main`, `feature/p4-add-project-wizard` (default) | n/a |
| Steps | Three steps, as the PRD and the step pills say: Where, Folder and checks, Rules and models | The drawing's two pages with rules beside the checks |
| After the add | Back to Projects with the new card; the button reads Add project (default; the workspace is phase 5) | "Add and open" |
| How the add is checked | Gesture-checked app action like Rename (D46), not a human-only action: adding is not in D3's list | Human channel |
| Decision number | D47 (default) | n/a |

## Approach

1. **Shared model and guards** (`src/shared/`): a new `add-project.ts` with the request types and pure guards: `parseAddProjectRequest`, `parseChecksRequest`, `parseBrowseRequest`, `parseDockerRequest`, the WSL share-path mapping, the default folder and name helpers, the card-availability derivation from the detection results (with the fixed fix texts), and the git gate (`addBlockedBy(checks)`). The amended `parseHumanActionRequest` in `human-actions.ts` gives `change-rules` its own exact shape.
2. **Main:** a new `src/main/projects/add.ts` holds the where, docker, checks, browse and add handlers, with the dialog, `detectWsl`, `detectDocker`, `environmentFor`, `runProjectChecks`, the gesture tracker and the registry injected. That keeps it free of `node:fs` and testable with fakes. A `change-rules` handler goes in the registry (or beside `actions.ts`), and it is registered on the human channel in `src/main/index.ts`. The bridge and preload get `addProject.{where, docker, checks, browse, add}`, and the human-action call takes the new `change-rules` shape.
3. **Renderer:** `src/renderer/projects/add/` holds the wizard: `AddProjectWizard`, the step pills, `WhereStep`, `FolderStep` with its checks list, `RulesStep`, and the Next bar. A `RulesDialog` and its menu item go on the card. Add project is enabled, and the screen switches between Projects and the wizard, with the breadcrumb "Projects / Add project". The CSS uses tokens only.
4. **Tests,** then the **e2e,** then the **docs,** then the full checks.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The registry already adds a project, connecting SSH and container environments first | `src/main/projects/registry.ts:346` `addProject` |
| The store sets rules with `parseRules`, and the registry rebuilds handlers when the stored rules change | `src/main/projects/store.ts:86,467`; `registry.ts:300-316` `live()` with `sameRules` |
| `change-rules` is a human action id with no handler, answered not-available | `src/shared/human-actions.ts:12`; `src/main/index.ts:327` |
| The human request today is exactly `{ action, project, feature }` | `src/shared/human-actions.ts` `parseHumanActionRequest` |
| WSL detection returns installed and its distributions; Docker detection returns cli, engine and containers, per Docker host | `src/main/env/wsl-detect.ts:34,104`; `src/main/env/container-detect.ts:32,92`; `container-transport.ts:20` `DockerHost` |
| The saved servers have id, name, host, port, user, auth and `hostKey`; the secrets are elsewhere | `src/main/projects/servers.ts:37-45` |
| A reconnect drops the offered host-key fingerprint (only row 9 needs it) | `src/main/env/ssh.ts:724-744`; `ssh-transport.ts:21-23` |
| The checks take an environment and a root | `src/main/projects/checks.ts:237` |
| The rules have three fields, and the model policies are defaults, self-hosted-only and custom | `src/shared/project-rules.ts` |
| Main has no native dialog yet | `grep showOpenDialog src/main` finds nothing |
| The PRD says three steps | `docs/PRD.md` F3 "Add a project in three steps" |

## Risks

- **Throwaway environments.** The checks make an environment for a folder that is not a project yet. It must be closed after the run, and an SSH one shares the server's connection (D43). The spec must say how it is closed without closing a connection a project uses. Unit tests with a fake registry and environment factory should show it.
- **Native dialog in e2e.** The folder picker cannot be driven in Playwright, so the e2e types the folder. The share-path mapping is covered by unit tests.
- **Changing the human request shape** touches the shared guard and the human channel tests. The existing channel tests show whether the four other actions still parse exactly as before.
- **Container checks are slow** (D45 follow-up), so step 2 must show a loading state and keep only the newest run's result.
- **Size.** About eight tasks. If the build shows strain, the Rules dialog is the piece to move out.

## Open questions

None.
