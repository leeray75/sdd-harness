# Phase 4 progress: Projects and environments (F3)

Status: done · Started: 2026-11-25 · Finished: 2026-11-30

Remote: `origin` = https://github.com/leeray75/sdd-harness.git. Feature branches come into `main` through pull requests, and a pull request is merged only when CI is green on every job. The user merges each pull request on GitHub and says when it is done; Claude then fills in this file. No tracker is configured, so child tickets stay as `SUBTASK.md` drafts in `docs/specs/`.

The phase doc suggested five subtasks; the user chose a split into eight. Today every file tool, the command runner (lock and revert), the git module and the spec watcher call Node `fs` and `child_process` directly on one local root (`HARNESS_SPIKE_ROOT`). So `p4-env-local` first moves that code behind one environment interface with a local backend and no behaviour change. Then each remote backend is its own subtask, and each one runs the phase 3 headless walk on its backend. Every subtask's spec has a docs task and acceptance criterion (CHANGELOG, stale docs including `CLAUDE.md` and `README.md`, useful new docs), done in the build.

| #   | Feature                  | Goal                                                                                                                                                                                                                                                                                                                                   | Status | Spec                                                    | Commit                                                                             |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | p4-project-store         | Persisted projects in app data (add, remove without deleting files) and per-project rules (round limit, model policy, commit format) feeding the engine; the spec and ship handlers work per project instead of `HARNESS_SPIKE_ROOT`                                                                                                   | done   | [SUMMARY](../specs/p4-project-store/SUMMARY.md)         | `080d4d2` (PR #27; work `905ba03`, close `811c206`)                                |
| 2   | p4-env-local             | One environment interface for files, commands, git and watching; the tools, the command runner, the git module and the spec lock moved onto it with a local backend, with no behaviour change                                                                                                                                          | done   | [SUMMARY](../specs/p4-env-local/SUMMARY.md)             | `90fc219` (PR #28; work `7cf4efd`, close `ca82cb1`)                                |
| 3   | p4-env-wsl               | WSL backend (distribution detection, files, commands, git, watching) and WSL projects in the store and registry, with the headless walk on a WSL project                                                                                                                                                                               | done   | [SUMMARY](../specs/p4-env-wsl/SUMMARY.md)               | `3951c5a` (PR #29; work `c43f9b1`, close `0a14b3a`)                                |
| 4   | p4-env-ssh               | SSH backend (D43) with saved servers, credentials, host key pins and reconnect; the unreachable, read-only project state for SSH and WSL; runs the headless walk on an SSH server                                                                                                                                                      | done   | [SUMMARY](../specs/p4-env-ssh/SUMMARY.md)               | `4965bb1` (PR #30; work `cb9f765`, close `742f58f`)                                |
| 5   | p4-env-container         | Dev container backend (D44): the docker CLI attaches to a container found by its devcontainer label, with files, programs, git, watching, reconnect and detection; runs the headless walk on a container                                                                                                                               | done   | [SUMMARY](../specs/p4-env-container/SUMMARY.md)         | `cce354a` (PR #34; work `e7de58e`, close `a927ea0`)                                |
| 6   | p4-project-checks        | Automatic checks and their results: git repository, code host from origin, tracker, test command, earlier specs (D45)                                                                                                                                                                                                                  | done   | [SUMMARY](../specs/p4-project-checks/SUMMARY.md)        | `9f0a00d` (PR #36; work `d41c9ed`, close `6c4eaa0`)                                |
| 7   | p4-projects-screen       | Projects screen: cards with environment, path, six-segment stage bar, state and one action; Needs you, Running and Shipped panel; no-projects and unreachable (Reconnect) states                                                                                                                                                       | done   | [SUMMARY](../specs/p4-projects-screen/SUMMARY.md)       | `cc1c53c` (PR #37; work `c4b826d`, close `da9c6b6`)                                |
| 8   | p4-add-project-wizard    | Add project wizard: where (four environments with detected details and disabled options with their fix), folder and checks, rules and models                                                                                                                                                                                           | done   | [SUMMARY](../specs/p4-add-project-wizard/SUMMARY.md)    | `f898d85` (PR #38; work `335fa14`, close `e6f740d`)                                |
| 9   | p4-ssh-server-add        | Add-server form in the add wizard: the password or key passphrase into the secret store, and the host key's fingerprint shown and trusted (a connect probe that returns the offered fingerprint)                                                                                                                                       | done   | [SUMMARY](../specs/p4-ssh-server-add/SUMMARY.md)        | `36d9eb5` (PR #39; work `7f4c028`, close `aaea52e`, CI fixes `2703c41`, `323188d`) |
| 10  | p4-projects-design-match | Make the three Projects screens match `Projects`, `Projects2Env` and `Projects3Setup` (a gap found by the Definition of done check): the Projects side panel and Add project placement, filled decision buttons, the chip and breadcrumb, full-width wizard pages, the This computer shell line, and the checks rows and step 2 layout | done   | [SUMMARY](../specs/p4-projects-design-match/SUMMARY.md) | `fc5e94f` (PR #40; work `c478cb8`, close `e5e5737`)                                |

## Decisions added

- D40: projects. The store in `projects.json` in app data, the rules model (round limit, model policy, commit format; spec approval and review are not rules), the per-project registry with the dev project from `HARNESS_SPIKE_ROOT`, and the amendment of D33's request to `{ action, project, feature }` (`p4-project-store`).
- D41: environments. The one interface every project-bound call goes through (`Environment`, with `ToolEnvironment` for the tools), the local backend, git per backend inside `src/main/git/`, async only, the path flavour per environment, the environment as a required parameter, and the one atomic writer (`p4-env-local`). The contract and the checklist for the later backends are in [`docs/environments.md`](../environments.md).
- D42: WSL. The WSL backend reaches a distribution's files on its share (`\\wsl.localhost\<distro>`, with `\\wsl$` as the fallback), runs programs and git through `wsl.exe` with a fixed launcher that gives each program its own process group, polls one folder for watching, detects distributions only when called, and accepts `{ kind: 'wsl', distribution }` in the store and registry (`p4-env-wsl`). Revision 1 of that spec makes the spec lock's atomic write use the shared writer and its rename retry (D41).
- D43: SSH.
  - **Library and transport:** the SSH backend uses `ssh2`, with SFTP for files and exec channels running the shared `setsid` launcher, every word quoted by one quoter, and a group kill. One connection per server is shared by its projects, and it never reconnects by itself.
  - **Saved servers:** kept in `ssh-servers.json`, with no secret in it. Passwords and passphrases are in `safeStorage`, read only at connect. Host keys are pinned per server and confirmed, and a changed key always refuses.
  - **Connection part:** a `connection` part on every environment. The registry keeps an unreachable project listed, removable and read-only, and Reconnect restores it. A stopped WSL distribution is unreachable, and Reconnect starts it (`p4-env-ssh`).
- D44: dev containers (`p4-env-container`). The docker CLI runs `docker exec` through the setsid launcher, with argument arrays and no shell. The container is found by its `devcontainer.local_folder` label on each connect and programs run as its `remoteUser`; the app never builds a container. Docker is the host's PATH or the WSL distribution's docker. Docker's own gone messages (line-start only) make the project unreachable; a program's own output never does. The group kill is `kill -s KILL`, because dash refuses `kill -KILL -- -pgid`.
- D45: project checks (`p4-project-checks`). `runProjectChecks(env, root)` returns the five checks (git repository, code host, tracker, test command, earlier specs) with the statuses `ok`, `warn`, `info`, `fail` and `not-checked`. `originUrl` is on every git part, and a code host keeps the host only, never the URL or a credential. The tracker is inferred from the tickets and the host and never connected (D8). No network or sign-in probe; an unreachable environment is all `not-checked` with no reconnect; results are not stored. The rules are in [`docs/environments.md`](../environments.md) ("Project checks").
- D46: Projects screen (`p4-projects-screen`). The shared overview model and its pure derivations in `src/shared/project-overview.ts`; main builds the overview through each environment, recomputing only on a watcher refresh, a state change or an action (push, not poll), with a freshness limit for other features' folders; two IPC calls (`projects-list`, `project-action`) with the sender, guard, gesture and logging checks; Reconnect, Rename and Remove as gesture-checked project actions, not human-only; the other actions shown disabled until their phase; `HARNESS_USER_DATA` for unpackaged runs. The rules are in [`docs/workflow-engine.md`](../workflow-engine.md) ("Projects").

- D47: add project wizard and project rules (`p4-add-project-wizard`). Three steps (Where, Folder and checks, and Rules and models) over five wizard calls in `src/main/projects/add.ts`. Each call checks the sender first, then the guard, and browse and add also need a gesture; each writes one log line and returns fixed reasons. Only a git check that is not ok blocks the add, and main runs that check again. The Rules dialog changes a project's rules through `{ action: 'change-rules', project, rules }`, which amends D33's request for that action, with its own handler through `registry.changeRules`. Adding stays gesture-checked, not human-only (D3). The rules are in [`docs/decisions.md`](../decisions.md) (D47) and [`docs/workflow-engine.md`](../workflow-engine.md) ("Projects").
- D48: Add server dialog (`p4-ssh-server-add`). The Where step's SSH card adds a saved server from a dialog, and an untrusted server can be checked again or removed. Save only saves; each probe is a Check host key click of its own, and each call takes one gesture (D33). Trust pins only the fingerprint main's own probe kept for five minutes; a changed key is never pinned, and the sign-in is checked after the pin. Five gesture-checked calls in `src/main/projects/server-calls.ts`, and `SshTransport.close()` for the throwaway connections only. The rules are in [`docs/decisions.md`](../decisions.md) (D48) and [`docs/workflow-engine.md`](../workflow-engine.md) ("Projects").
- D49: Add project wizard, two steps (`p4-projects-design-match`, amends D47). The wizard is Where, then one page with Folder and checks at the left and "Rules for this project" at the right, as `Projects3Setup` draws it. The project name is `defaultProjectName(root)`, so the name field is gone; a folder with no usable name blocks Add project with `FOLDER_NAME_REASON`. The reason order is `addBlock(root, checks, commitFormat)`. The wizard calls, the `add` request and main's checks are unchanged.

## Decide during planning

- SSH library and how credentials are handled: decided in `p4-env-ssh`, recorded as D43.
- How dev containers are attached (docker exec or the devcontainer CLI): decided in `p4-env-container`, recorded as D44.

## Follow-ups

- From the Definition of done check (2026-11-30, after row 9):
  - **All F3 acceptance criteria pass: partly.**
    - "Removing a project never deletes files" holds: the `projects-screen` e2e checks that the folder is kept.
    - "An unreachable environment shows Reconnect and opens sessions read-only": Reconnect holds. Sessions do not exist until phase 5, so "opens sessions read-only" is **carried to phase 5** as a criterion it must meet. The registry already refuses actions on an unreachable project.
  - **A project in each environment type runs the phase 3 headless flow: holds.**
    - Local and dev container (fake docker) run in `tests/unit/headless-e2e.test.ts`.
    - The live walks: WSL passed three runs, SSH once (144 s) and the container once (735 s).
  - **The three Projects screens match the designs: no, so row 10 was added.** The built app was captured at 1440×900 and compared with `docs/design/png/`.
    - **Projects:**
      - the design has a full-height side panel flush right, with Add project above the grid; the build has an inset panel, with Add project in the corner;
      - decision buttons should be filled orange, but are grey;
      - Add project has no "+" icon;
      - the environment chip should sit at the card's right;
      - the title-bar breadcrumb "Projects" is missing;
      - the "…" menu (Rules, Rename, Remove) is in the specs but not in the design.
    - **Where:**
      - the design is full width; the build is capped at about 820 px, with extra padding and larger card titles;
      - **Corrected (row 10): not a gap.** The This computer line is deliberate and keeps "runs commands on this computer" (D6, D31), because the command runner starts programs with no shell. The design's shell wording is a kept difference, listed in `docs/design-notes.md` §7;
      - the breadcrumb reads "Projects /Add project": wrong spacing, and the current crumb is not highlighted.
    - **Folder and checks:**
      - the design shows the checks and "Rules for this project" side by side on one page, the checks as compact rows with icons, a full-width folder field, and "Add and open";
      - the build has boxed check cards in a narrow column, a Project name field, and the rules on their own step 3.

      Merging step 3 into step 2 would change D47's three steps, so it was decided in row 10's planning: **two steps (D49)**, with the rules beside the checks, as the design draws them.
- From `p4-ssh-server-add`:
  - **Merged:** `36d9eb5` (PR #39), after the PR's CI run (`46423874902`) passed on all four jobs. It took two fixes on the branch after the close:
    - **Linux e2e (`2703c41`).** The first run (`46421330864`) failed the new `ssh-server-add.spec.ts` on Linux. The test launched the app without `HARNESS_ALLOW_WEAK_SECRETS=1`, so with no keyring the secret store refused the password (D25) and Save was refused. The test now sets the switch, as the spike e2e does.
    - **macOS unit (`323188d`).** The second run (`46423056705`) failed `tests/unit/env-local.test.ts` "reports a change in the folder and stops after close()" on macOS, with no watch event in 10 s. This branch does not edit that test or `local.ts`. It had passed on macOS in every earlier run, including this branch's first run, so it was not shown to be flaky before. The test now writes a fresh file every 250 ms until the first event, which covers the case where macOS FSEvents starts its stream after the first write. If it fails on macOS again, treat it as a possible regression in the env layer (this branch changed `src/main/env/index.ts` and `ssh-transport.ts`), not as a flake.
    - **Runner queue.** In the third run, the macOS job waited more than 10 minutes in GitHub's queue for a runner. GitHub's status page showed all systems operational, and no other run of this repository was active.
  - **The build.** One spec revision (Save only saves) and two review rounds. R1-1 (minor) was fixed: the dialog dropped the secret from its state after a successful add. Runtime checks from the review: focus return and the Escape and Not now paths, and the key-file picker on each OS.
  - **Save and the probe are separate clicks.** The first draft probed straight after Save, and the add call had used the click, so the probe was refused `no-gesture`. Revision 1 (the user's choice, option 1) made Save only save and gave the probe its own Check host key click (Design §5 "Before a probe"; D48). Each call takes one gesture, so a probe after a save always needs a click of its own.
  - **Not in this subtask:** editing a saved server, a server management screen, removing a trusted server, replacing a changed host key (waits for an edit flow), re-probing a trusted server, and browsing folders on the server.
  - **The probe map is in memory.** A restart clears it, so a trust needs a fresh probe first (the fingerprint must be less than five minutes old).
  - **The live SSH path is not checked by CI.** The e2e uses the `HARNESS_SSH_PROBE_FAKE` probe, so the real `appSshTransport` probe and sign-in with a password or agent are checked only by hand (the live walk still uses a key). Extending `pnpm test:live` to a probe is a later choice.
  - **The card's Check host key path is covered by unit tests only.** The e2e drives Add server and Save, then Check host key in the dialog. The card's own Check host key (which opens the before-a-probe panel) is not in the e2e.
- From `p4-add-project-wizard`:
  - **Merged:** `f898d85` (PR #38). The pull request was merged about 24 s after its CI run (`46346876980`) started, before any job finished. That run then passed on all four jobs, as did the push run on `main` (`46346922049`). This is the third merge in a row made before CI finished: wait for the four green checks before merging.
  - **The build.** No spec revision. Review round 1 passed with no findings. The orchestrator re-ran typecheck, lint, format:check and `pnpm test` (101 files, 2245 passed, 69 skipped); the implementor's `pnpm e2e` gave 25 passed and 2 skipped. Runtime checks from the review: a save refusal in the Rules dialog stays shown until the next Save, so it can hide the live commit-format reason; the dialog's focus return was read in code only.
  - **Built (D47).** The five wizard calls in `src/main/projects/add.ts`, the `change-rules` handler, the wizard in `src/renderer/projects/add/`, the Rules dialog, the e2e test and the docs. Not run on a live machine here: the WSL, SSH and container cards, the reconnect of an SSH or container place, and the folder dialog with a real picker. The e2e asserts none of the WSL, SSH or container cards, and it does not drive the native dialog.
  - **A repository with no commit fails the git check.** `currentBranch` runs `git rev-parse --abbrev-ref HEAD`, which fails before the first commit, so a bare `git init` gets "Git did not answer" (D45). The spec's e2e fixture assumed `git init` alone passes; the fixture makes one empty commit instead. Whether a repository with no commit should pass, or say that it has none, is a product decision for the user.
  - **The Docker call's log label** is `docker detection`, not `docker`, so the environment boundary scan (which reads a bare `'docker'` string before a comma as a program name) stays clean. The line is `add project docker detection: ...`.
  - **Readings of the spec.** `where` and `docker` log only their refusals, as their paragraph says, although the call rule says one line per call. A server that is saved but not trusted gives the SSH card's "Host key not trusted yet" detail. `checks` answers an invalid request with code `invalid`. `browse` also refuses a `.` or `..` segment on the share path, which the spec does not name. A container project's root starts at `/workspaces/<name>`, and its folder is the container's label.
  - **Add project appears twice on the Projects screen,** in the header and in the empty-state card, as the spec says. The e2e scopes its locator to the list.
- From `p4-projects-screen`:
  - **Merged:** `cc1c53c` (PR #37). The pull request was merged while its CI run (`46164029024`) was still running; it then passed on all four jobs, as did the push run on `main` (`46164059497`).
  - **The build.** One spec revision (revision 1), raised at T1 before any review: Shipped this week includes unreachable projects. Review round 1 passed with no findings. Runtime checks: the cost of the recompute on a container project (one full scan per watcher refresh); Row 8 enabled the button and left design-notes §9 unchanged, as its spec says (D47).
  - The store-write follow-up is half done: rename and remove reach the store through the gesture-checked project actions (D46). Rules editing (`setRules` and `change-rules`) and the add call were done in `p4-add-project-wizard` (row 8, D47).
  - `buildOptionsFor` still has no caller. The build start in the phase 7 build view must pass the project's round limit and commit format.
  - The checks reach the wizard in row 8 (D47). The projects screen still does not run `runProjectChecks`, and no IPC reaches it.
  - Freshness limit (D46): a change inside another feature's folder, such as a PLAN.md status, shows at that project's next refresh, state change or action. Nothing polls to hide it.
  - The disabled actions wait for phase 5 (Approve spec, Approve spec again, Decide, Review result, Continue planning, New feature) and phase 7 (Start build, Watch build). Add project is enabled by row 8 (D47).
- From `p4-project-checks`:
  - Done in row 8 (D47): the wizard calls `runProjectChecks(env, root)` and shows its five results; the projects screen does not show them.
  - The design's "signed in" line for the code host is not shown: the checks never sign in or probe the remote (D45).
  - The Connect tracker button has nothing to connect yet. The tracker check only infers a name and says "Not connected"; connecting comes later.
  - On a dev container the checks cost several `wsl.exe` round trips (each docker call is one), and the marker-file read adds more. The wizard and the projects screen should not re-run the checks on every poll.
- From `p4-env-container`:
  - Done in row 8 (D47): the wizard calls `detectDocker` and shows the container's fixed reasons; no detection runs at start.
  - The container backend's live walk is slow: each docker call is a `wsl.exe` process (about 0.5 s), and the lock watcher lists the spec folders about once a second. The walk on a container takes tens of minutes, so `pnpm test:live` runs it with a 90-minute limit. The projects screen and the phase 7 build view should not poll a container through the watcher more than needed.
  - A program that stops after its marker but before its exit is not reported as the container being gone. The next call finds the container gone, so the project turns unreachable then.
  - Decided in revision 1: the group kill is `kill -s KILL -- -<pgid>`, and the gone-container lines are docker's own, by line start. Not taken: `kill -KILL -<pgid>` (not verified on a live group), and the literal substring patterns, which a program's output could match.
  - A gone-container result during a files call reads the whole stderr; during a program it reads only the stderr before the marker.
  - `started: false` from docker on a files, git or connect call also marks the container unreachable (an interpretation; the spec only names gone-container results).
  - The container's remote user must be a POSIX user name (D43 pattern); other values are ignored and the image's default user runs programs.
  - **The build.**
    - One spec revision (revision 1), raised at T4 before any review: the kill form and the gone check.
    - Review round 1 passed with no findings.
    - `container-scripts.test.ts` passed 51 of 51 in dash, and found a GNU `realpath` case that is now fixed.
    - The live walk passed once, in 735 s, in a throwaway labelled container in WSL Docker, which was removed afterwards.
  - **Runtime checks:**
    - the file error codes on BusyBox (a write into a read-only parent gives `ENOENT`, and a failed rename gives `EIO`);
    - the marker as the first line under real `docker exec` output ordering;
    - UTF-16 error text from docker through `wsl.exe` when the engine is down.
  - **The WSL and SSH kill form.** The WSL and SSH backends still send `kill -KILL -- -<pgid>`. Dash refuses that form, so check whether it can reach dash there (for example, an SSH server whose login shell is dash).

- From `p4-project-store`:
  - Nothing calls `buildOptionsFor` yet. The build start (D39, with its UI or IPC, in the phase 7 build view) must pass the project's round limit and commit format, and must not build a runner without the project.
  - Row 8 (D47) gave the store its UI: the wizard's add call and the `change-rules` handler reach it. `p4-projects-screen` added the list, rename and remove calls (D46), each with the user gesture check; `p4-add-project-wizard` adds the add and rules calls.
  - The model policy is stored and validated, and nothing routes on it yet (phase 8).
  - A stored project whose folder has moved or been removed stays listed until a request for it is refused by its handlers. `p4-project-checks` reports it.
  - The e2e launch has no projects, so the e2e suite covers only the refusal of an unknown project. Done in `p4-projects-screen`: the e2e suite seeds the store file through `HARNESS_USER_DATA` (D46).
  - The `dev` project exists only in an unpackaged run with `HARNESS_SPIKE_ROOT` set. A packaged app has no dev project and no project until one is added through the wizard (row 8, D47).
  - The build was clean: review round 1 passed with no findings, with no spec revisions. The reviewer listed two runtime checks:
    - a saved project and the `dev` project that share a root get two watchers;
    - the filesystem-dependent store tests, which run with 15 s and 20 s timeouts, plus a case-only duplicate test that runs on Windows and macOS only.
- From `p4-env-local`:
  - **Decided in revision 1 of `p4-env-local`: the secret store's save.** The secret store keeps its own synchronous save, with mode `0o600`, unchanged. Only the project store's atomic save uses the shared helper (`localEnvironment().files`). The helper is asynchronous and has no mode option, so moving the secret store would have made it async and dropped its file mode. Not taken: a `mode` option on the async helper with an async secret store, or a synchronous form of the helper in the local backend. `src/main/secrets/store.ts` is not changed by this subtask.
  - **Interface members beyond the Design's list.** `files.readlink`, `files.symlink` and `files.rmdir` (the protected-set restore needs them), and `process.networkLevel()`, which the command runner calls before it locks the spec folder, so the network rule event keeps its place. `readFile` with a byte cap refuses a larger file with `EFBIG`.
  - **Probes moved.** The `unshare` and `sandbox-exec` probes are in `src/main/env/probes.ts`, so `src/main/commands/network.ts` is pure (AC2). Two test files import `probeNetwork` from the new path; their assertions are unchanged.
  - **`node:path` left in moved modules.** `src/main/commands/lookup.ts` (`posix` and `win32`, to pick the PATH separator and file names by platform) and `src/main/agent/host.ts` (`join`, for the path of the agent script, not a project path). The local backend is the path flavour itself.
  - **Modules that took the environment beyond the Design's list.** `build-loop.ts` calls the lock helpers, so it takes the environment in its controller options. `spec-folders.ts`, `spec-lock.ts`, `spec-watch.ts`, `spec-handlers.ts`, `ship.ts` and `ship-handlers.ts` take the full `Environment` (they need `watch` or `git`), and the tools, the commands and the agent host take `ToolEnvironment`.
  - **Registry.** A project whose environment cannot be made is refused by `handlerFor` and by `removeProject` as an unknown project, so it cannot be removed from the list until the environment exists. Decided by `p4-env-ssh` (D43, revision 1): a project whose environment cannot be made stays listed and removable, its requests are refused as an unknown project, and `reconnect(id)` tries to make it again; a project that was made but cannot be reached is refused with `PROJECT_UNREACHABLE`.
  - **Headless walk under load.** The walk (`tests/unit/headless-e2e.test.ts`) failed once in several full runs with `the build step could not finish`, which the controller reports for any exception in a step. It did not reproduce in the later full runs or in a heavy-file run. The controller hides the cause, so `p4-projects-screen` or the phase 7 build view should log the error text there.
  - **The build.** One spec revision, on the secret store's save, before any review. Review round 1 found two minor gaps in the AC2 boundary scan (import forms without `node:`, and `./network` inside `commands`), both fixed. Round 2 passed. The reviewer listed two runtime checks:
    - on Windows, a timed-out tree is dead before the result returns (the async `taskkill` path);
    - the headless walk under parallel load.
  - **Agent host environment.** `src/main/index.ts` starts the agent host with `environmentFor({ kind: 'local' })`, not the dev project's environment, because the host starts even without a dev project. Once jobs are started per project (D39, the build start), the host should take that project's environment.
- From `p4-env-wsl`:
  - **Rename retry (revision 1).** The spec lock's `writeAtomic` uses the shared atomic writer and its rename retry, because a rename over an existing file fails with `EPERM` now and then on the share and under parallel load. The WSL files part's own `rename` still makes one attempt and passes the code through. Not taken: a retry only in the WSL files part, or `mv -f` through `wsl.exe` for every WSL rename.
  - **Git timeout.** A timed-out git call stops `wsl.exe`, but the Linux git process may keep running, because git is not started through the group launcher. Fixing it needs git through the launcher, which the spec's argument form does not allow.
  - **Symlink tests.** The symlink cases in `tests/unit/env-wsl.test.ts` skip where Windows does not let the process create symbolic links, so they were not run on this machine. They need a runtime check on a machine that can make links.
  - **Real wsl.exe quoting.** The fake transport checks the argument arrays, but not how Windows quotes an argument with quotes when it reaches the distribution. Checked live only with bash-quoted arguments.
  - **Watching cost.** Each WSL project lists its spec folder about once a second. The plan's risk: recorded here, to measure if it matters.
  - **Share names.** A Linux name with a backslash or a colon cannot be reached through the share (`ENOENT`).
  - **Detection is wired in row 8 (D47).** `detectWsl` runs when the wizard's where call is made, on Windows only.
  - **Stopped distributions.** A stopped distribution gives a code for each call, not an unreachable state. Decided by `p4-env-ssh` (D43): the unreachable and read-only states cover WSL too (a missing share root or a run that cannot start), and `reconnect()` starts a stopped distribution. The Reconnect button and the read-only look are `p4-projects-screen`.
  - **WSLENV.** The wsl.exe process gets `WSLENV` set to the crossing names, which replaces the app's own `WSLENV` for that process.
  - **Live walk on this machine.** `pnpm test:live` runs the WSL walk, and it needs Windows with WSL and git in the default distribution (or `HARNESS_WSL_DISTRO`). It is skipped elsewhere.
  - **The build.** One spec revision (the rename retry), paused before any review. Review round 1 found one stale comment in `spec-lock.ts`, which was fixed, and round 2 passed. The live WSL walk passed three runs in a row (about 16 s each). The reviewer listed two runtime checks: the group kill of a hung command on real WSL, and a Linux git process outliving a killed `wsl.exe`.
  - **Linux CI failures.** The `check (Linux)` Unit tests failed on `main` from this subtask's merge (runs `45759188885` and `45759278127`, and again on `4965bb1`). They are fixed by `p4-ci-linux-fix`: the share-result mapping in `linuxResult` and the WSL name check in `environmentFor`. The last case, the env-recording WSL `run_command` test (run `45862070215`, a non-executable fixture on Linux), is fixed by `p4-ci-linux-fix-2`: the fixture is written with mode `0o755`. Merged: `p4-ci-linux-fix` in `b827150` (PR #31), `p4-ci-linux-fix-2` in `576a991` (PR #32); `check (Linux)` is green on PR #32's run `45863794358`.
- From `p4-env-ssh`:
  - **Not wired to a UI: resolved (D48, `p4-ssh-server-add`).** The Add server dialog reaches the server store, `trustHostKey` and the probe through the five gesture-checked server calls. The projects screen (`p4-projects-screen`, D46) shows the unreachable state and the Reconnect button, which reaches `reconnect` through the project action channel; the read-only sessions wait for phase 5.
  - **Stop before the marker.** A timeout or an abort that comes before the launcher's group marker closes only the channel, as the spec says, so a remote program can keep running (review R1-2; documented in `docs/environments.md`).
  - **Packaging.** `electron-builder.yml` has `npmRebuild: false`, and `pnpm-workspace.yaml` has `allowBuilds` entries, so the optional native `cpu-features` of `ssh2` is never built. A native module added later would need the rebuild back.
  - **Runtime checks.**
    - The ssh2 event order when a host key is refused (`error` before `close`). Otherwise an unpinned or changed key shows as unreachable.
    - The group kill on macOS and on Linux servers other than WSL Ubuntu.
    - Password and agent sign-in, since the live walk used a key.
  - **Live walk.** `tests/live/ssh-walk.live.test.ts` needs `HARNESS_SSH_HOST`, `HARNESS_SSH_USER`, `HARNESS_SSH_KEY` and `HARNESS_SSH_ROOT` (optional `HARNESS_SSH_PORT`, `HARNESS_SSH_FINGERPRINT`). It passed once, taking 144 s, against a throwaway sshd in WSL Ubuntu on 127.0.0.1:2222. That sshd, a test key in WSL `~/.ssh/authorized_keys`, `/tmp/sddssh/` and a key copy in Windows temp were left on the build machine.
  - **Interface additions.** These are beyond the spec's list:
    - `SshTransport.platform()`, `identity()` and `connectionId()`;
    - `SshSftp.unlink`;
    - `WslTransport.rediscover()`;
    - `ServerStore.load()`.

    The WSL share root is read on each call. A missing WSL distribution is recognised only in `reconnect()`.

  - **The build.**
    - One spec revision, at T12 before any review: the registry refuses by cause, so the existing registry test held.
    - Review round 1 had two minor findings, both rejected. The stray crash dump predates the feature. The stop before the marker matches the spec and is now documented.
    - Round 2 passed.
    - The live walk caught and fixed a transport bug: `stat` never settled for a missing path.
- From `p4-macos-ci-fix` (the app run on macOS, Apple Silicon, Node 24):
  - **Merged:** `c95bb6d` (PR #33, merged by Claude on the user's request after run `45900985835` passed all four jobs, including the macOS unit step, which the `p4-macos-container-scripts` fix (PR #35) unblocked). It has no sdd spec folder; the merge notes are in [`docs/merge-notes-p4-macos-ci-fix.md`](../merge-notes-p4-macos-ci-fix.md).
  - **Merge notes for the pull request** are in [`docs/merge-notes-p4-macos-ci-fix.md`](../merge-notes-p4-macos-ci-fix.md): the commit list, the command that verifies each claim, what was proved against what was only inferred, what was never verified, the merge steps, how to tell the two flaky watch cases from a real failure, and the three things not to "clean up". Read it before merging PR #33.
  - **Checked on macOS and green.** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm e2e` (19 passed, 4 skipped: the Windows and Linux window-chrome cases), `pnpm package` for `darwin/arm64`, a launch of the packaged app, `pnpm dev` with the full helper process tree, the secret store against the macOS keychain, and `pnpm test:live` skipping without its variables. WSL detection stays off, since `wsl-detect.ts` answers `installed: false` on any platform but Windows.
  - **The unit tests now run on all three OSes.** They used to run only in `check (Linux)`, which is exactly why the macOS failures fixed here stayed invisible until someone ran the suite by hand. The matrix job is renamed `unit, e2e and package` and runs `pnpm test` as its first test step. On Linux that step sits **before** the sysctl that allows unprivileged user namespaces, so `unshare` stays unavailable there and the Linux unit run follows the same path `check` takes rather than a third one. Typecheck, lint and format:check stay in `check (Linux)` alone: they are platform-independent, so paying for them three times buys nothing.
  - **A unit run on three OSes also exposed two things no one knew about.** The Windows unit tests had never run anywhere and failed the stand-in-root cases too, for a second reason: the tests resolved the temp root with `realpathSync` while the fakes and the WSL backend use `realpathSync.native`, and on Windows the two resolvers disagree. Both sides now use `realpathSync.native` and Windows is green. And the watch tests are load-sensitive: `tests/unit/spec-watch.test.ts` and the `the local watch part` case of `tests/unit/env-local.test.ts` each fail now and then in a full parallel run, pass on rerun, and pass alone. Both poll behind a wall-clock window. Putting them on fake timers is the open item; until then a lone red watch job is a rerun, not a regression.
  - **A writer's command that cannot start is reported as run, not refused, under the OS network wrapper.** Not fixed here, because the honest fix is in the product, not the assertion: `tests/unit/command-acceptance.test.ts` expects `the program could not be started`, and on macOS it gets `ok` with `exit code 71` and `sandbox-exec: execvp() … failed` on stderr, because `sandbox-exec` is the program that started. `runChild` decides "could not start" only from a spawn error raised before a pid exists. The same masking should happen on Linux wherever `unshare` works, so that case passes on `check (Linux)` only because `unshare` is unavailable there and the writer falls back to the proxy-only level with no wrapper. Whoever takes this should decide the rule once for both wrappers rather than loosen the test. Until it is taken, that one case is skipped wherever a wrapper is in place (`WRAPPED` in the test file, taken from `chooseNetwork` and `probeNetwork`), which keeps CI green on macOS with that path uncovered. The assertion itself is untouched, and the case still runs on every OS without a wrapper and for the reviewer, who never gets one.
  - **Two notes for the runtime checks.** `safeStorage` logs that `isEncryptionAvailable` and `encryptString` are deprecated in favour of the async forms, in the unpackaged `pnpm secrets:*` runs. `pnpm package` on macOS is unsigned and uses the default Electron icon, so a distributed build needs a Developer ID certificate, notarisation and an app icon.
- From `p4-macos-container-scripts`:
  - After PR #33 (`p4-macos-ci-fix`) merges, its CHANGELOG macOS entry and its `docs/environments.md` checklist line should say `realpathSync.native(tmpdir())`, not `realpathSync(tmpdir())`. Both texts existed only on PR #33's branch, so this subtask did not change them. Done after PR #33 merged: both now say `realpathSync.native(tmpdir())`.
  - The macOS behaviour of the stat skip is checked by PR #33's macOS job after this merges. Linux runs all 51 scenarios; the skip logic was also checked in a Linux container with a `stat` that rejects `-c` (6 skipped, 45 run).
  - **Merged:** `57f6b63` (PR #35; work `77f9b9e`, close `9aca0dd`), with the [SUMMARY](../specs/p4-macos-container-scripts/SUMMARY.md). It merged while the Windows and macOS e2e jobs of its run (`45900176570`) were still running; `check (Linux)` and the Linux e2e job had passed.
- From `p4-projects-design-match` (row 10, D49):
  - **Merged:** `fc5e94f` (PR #40). The PR's CI run (`46434244313`) passed on all four jobs, macOS included. That pass confirms the spec-watch fix on macOS (AC10). The PR merged before `/sdd:close` ran, so the close (`e5e5737`) was committed on `main` afterwards.
  - **The build.** No spec revision. One review round passed with no findings. Runtime notes from the review:
    - a long folder name is cut to 80 characters rather than refused, because `defaultProjectName` truncates, so `folderName`'s length branch never triggers;
    - the screens and the focus after Back were checked through the 1440×900 captures and the e2e, not with `pnpm dev`.
  - **Spec wording.** Design §3 says `defaultProjectName('C:\')` is empty, but it returns `C:`. `folderName` treats a bare drive letter as no usable name, so the specified outcome holds.
  - **The three Projects screens, compared with their PNGs at 1440×900** (`Projects`, `Projects2Env` and `Projects3Setup`): the layout, the title bar, the amber decisions and the two-step wizard match. Each difference that remains is listed in `docs/design-notes.md` §7 with its reason.
  - **Spec-watch macOS failure (run `46426282182`, commit `e1c1ff5`).** The test "reports changed through onChange within 2 s after an approved SPECS.md is edited" failed on the macOS job. The same code had passed on macOS in run `46426100202` (`36d9eb5`), and the commit changed only this file. The test made one edit right after the watch started, which macOS FSEvents can miss. The fix is in the test only: it edits again every 250 ms until `changed` is seen, within 2 s. `src/main/workflow/spec-watch.ts` is unchanged. The test passes five local runs in a row. If the macOS job fails again, treat it as a possible defect in the watcher and record it here.

## Phase summary

Phase 4 delivered F3, projects and environments, in ten subtasks and four CI fix branches (PRs #27–#40). Each project is reached through its environment: this computer, WSL, a server over SSH, or a dev container. The Projects screen lists the projects with their stage, their one action and a Needs you queue. A project is added in two steps (D49), with automatic checks and its own rules, and saved SSH servers are added with a confirmed host key.

- `p4-project-store`: the projects in `projects.json`, the rules model, and the registry that routes each human-only request to its project (D40).
- `p4-env-local`: one environment interface for files, programs, git and watching, with the local backend and the one atomic writer (D41).
- `p4-env-wsl`: the WSL backend, with detection and the share paths (D42).
- `p4-env-ssh`: the SSH backend, with saved servers, the secret store, host-key pins and the connection part with Reconnect (D43).
- `p4-env-container`: the dev container backend through the docker CLI, found by its devcontainer label (D44).
- `p4-project-checks`: the five project checks (D45).
- `p4-projects-screen`: the Projects screen, its overview model and the project actions (D46).
- `p4-add-project-wizard`: the Add project wizard and the rules change (D47).
- `p4-ssh-server-add`: the Add server dialog and the host-key trust (D48).
- `p4-projects-design-match`: the three screens matched to their designs, and the wizard reduced to two steps (D49).
- **CI fixes:** `p4-ci-linux-fix` (PR #31), `p4-ci-linux-fix-2` (PR #32), `p4-macos-ci-fix` (PR #33) and `p4-macos-container-scripts` (PR #35).

Decisions D40–D49 were added, and D47 was amended by D49.

Definition of done, checked on `main` at `e5e5737`:

- [x] **All F3 acceptance criteria pass, with one part carried to Phase 5.**
  - "Removing a project never deletes files" holds: `tests/e2e/projects-screen.spec.ts` checks the folder is kept after Remove.
  - "An unreachable environment shows Reconnect" holds: `tests/unit/project-overview.test.ts` and `project-actions.test.ts`, and the backends' reconnect tests.
  - "Opens sessions read-only" can't be tested until sessions exist, so it is carried to Phase 5's Definition of done. The user agreed to carry it on 2026-11-30.
- [x] **The three Projects screens match the designs.** PR #40 compared the built app with `Projects`, `Projects2Env` and `Projects3Setup` at 1440×900, and its e2e checks the layout at that size. Each difference that remains is listed in `docs/design-notes.md` §7 with its reason.
- [x] **A project in each environment type runs the phase 3 headless flow.**
  - Local and dev container (fake docker) run in `tests/unit/headless-e2e.test.ts`.
  - The live walks: WSL passed three runs, SSH once (144 s) and the container once (735 s).

Open follow-ups for later phases are listed above. The main ones:

- **Read-only sessions for an unreachable project (Phase 5).**
- **A repository with no commit fails the git check.** It's a product decision whether it should pass or say it has none.
- **Live checks not run here:**
  - the live SSH probe, and password and agent sign-in;
  - the WSL, SSH and container cards of the wizard;
  - the native folder and key-file pickers on each OS.
- **Leftovers on this machine** from the earlier SSH live walk (sshd on 127.0.0.1:2222).
