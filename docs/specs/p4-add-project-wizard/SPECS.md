---
status: approved
ticket:
---

# p4-add-project-wizard

## Problem

The Projects screen (D46) lists projects, but nobody can add one. Add project is disabled, and nothing in the renderer reaches the store's add, the environment detection (`detectWsl`, `detectDocker`) or the project checks (`runProjectChecks`). A project's rules can be set only in code: the human-only `change-rules` action (D3) has no handler, and its request needs a feature slug that a rules change does not have.

## Goals

- **G1:** A three-step Add project wizard (Where, Folder and checks, Rules and models), as in `Projects2Env.dc.html`, `Projects3Setup.dc.html` and PRD F3. It adds a project on This computer, in WSL, on a saved SSH server or in a running dev container.
- **G2:** The wizard's main-side calls: detection, checks, folder browse and add. Each has the sender check, a strict guard and fixed reasons. Browse and add also need a user gesture. Main runs its own git check before an add.
- **G3:** A Rules dialog for an existing project, through the first `change-rules` handler on the human-only channel (D3, D33). Its request shape is `{ action: 'change-rules', project, rules }`.
- **G4:** Add project is enabled on the Projects screen, in the header and in the empty-state card.
- **G5:** D47 and the docs record the rules. Row 9, `p4-ssh-server-add`, is added to the progress file for the server form.

## Non-goals

- Adding or editing an SSH server, its password or passphrase, and the host-key fingerprint confirm and trust (row 9, `p4-ssh-server-add`).
- Opening the project after the add (the workspace, phase 5), and sessions.
- Connecting a tracker; model routing behind the policy (phase 8); the Custom model policy (shown, disabled).
- Browsing a folder on an SSH server or in a container; building or starting a container (D44); running the test command (D45).
- Editing the rules of the dev project (it is not in the store).

## Design

### 1. Shared model: `src/shared/add-project.ts` (new; no Node, Electron or DOM import)

**The types that cross the bridge:**

- `WizardEnvironment` is the store's descriptor shape, restated here because the store's type lives in main:
  - `{ kind: 'local' }`;
  - `{ kind: 'wsl'; distribution: string }`;
  - `{ kind: 'ssh'; server: string }`;
  - `{ kind: 'container'; folder: string; docker: { kind: 'host' } | { kind: 'wsl'; distribution: string } }`.
- `WhereInfo`:
  - `platform: HarnessPlatform`;
  - `wsl: { installed: false } | { installed: true; distributions: { name: string; isDefault: boolean }[] }`;
  - `servers: { id: string; name: string; trusted: boolean }[]`, where `trusted` is `hostKey !== null`. No host, user, auth, key path, fingerprint or secret crosses.
- `DockerInfo` mirrors `DockerDetection`: `{ cli: false } | { cli: true; engine: false } | { cli: true; engine: true; containers: { folder: string; name: string; running: boolean }[] }`.
- `AddProjectRequest`: `{ name: string; environment: WizardEnvironment; root: string; rules: ProjectRules }`.
- `ChecksRequest`: `{ environment: WizardEnvironment; root: string }`.
- `BrowseRequest`: `{ environment: { kind: 'local' } | { kind: 'wsl'; distribution: string } }`.
- `DockerRequest`: `{ docker: { kind: 'host' } | { kind: 'wsl'; distribution: string } }`.
- **The results:**
  - `AddProjectCallRefusal` is `{ ok: false; code: 'untrusted-sender' | 'invalid' | 'no-gesture' | 'refused'; reason: string }`.
  - `ChecksResult` is `{ ok: true; checks: ProjectCheck[] } | AddProjectCallRefusal`.
  - `BrowseResult` is `{ ok: true; path: string | null } | AddProjectCallRefusal`.
  - `AddProjectResult` is `{ ok: true; project: string } | AddProjectCallRefusal`.

**The guards.** Each is a pure function returning `{ ok: true; request } | { ok: false; reason }`: `parseAddProjectRequest`, `parseChecksRequest`, `parseBrowseRequest` and `parseDockerRequest`. They check:

- a plain object (prototype `Object.prototype` or null) with exactly the named keys at every level;
- every string a string;
- `root`: 1 to 4096 characters, with no NUL and no line break (`hasLineBreak`);
- `name`: 1 to 80 characters with no line break (the store's rule);
- the WSL distribution and the Docker host's distribution: 1 to 64 characters;
- the SSH `server`: a lowercase UUID;
- the container `folder`: 1 to 4096 characters, with no NUL and no line break;
- `rules` through `parseRules`.

The strict checks of each kind stay in main (`environmentFor`, the store). The reasons are fixed text and never contain a value from the input.

**Pure helpers:**

- `wslSharePrefixes(distribution)`: `\\wsl.localhost\<distribution>` and `\\wsl$\<distribution>`.
- `linuxPathFromShare(path, distribution)`: a Windows path under either prefix maps to the Linux path, compared without case on the prefix and the distribution. For example, `\\wsl.localhost\Ubuntu\home\me\repo` becomes `/home/me/repo`, and the share root becomes `/`. A path under another distribution, or not on the share, gives `null`.
- `lastSegment(path)`: the last non-empty segment for either separator, or `''`.
- `defaultProjectName(root)`: `lastSegment`, cut to 80 characters.
- `defaultContainerRoot(folder)`: `/workspaces/<lastSegment(folder)>`, or `/workspaces` when the segment is empty.
- `whereCards(where, docker | null)` gives the four cards in the order This computer, WSL, A server over SSH, A dev container. Each card is `{ kind, title, line, detail, tone: 'ready' | 'fix' | 'pending', available: boolean }`, with these fixed texts:
  - **This computer:** line `<OS> · runs commands on this computer` (Windows, macOS or Linux); detail `Ready`; available.
  - **WSL:**
    - line `Linux on this computer`;
    - not Windows: `WSL runs only on Windows`;
    - not installed: `WSL is not installed: install it to use this`;
    - no distribution: `No Linux distribution installed: install one to use this`;
    - otherwise `Found: <names joined by ", ">`, available.
  - **A server over SSH:**
    - line `Code and commands stay on the server`;
    - no server: `No saved server yet: adding one comes next`;
    - otherwise `Saved: <names>`, available when at least one server is trusted;
    - when none is trusted: `Host key not trusted yet: trust it to use this`.
  - **A dev container:**
    - line `Runs inside Docker from the repo's devcontainer.json`;
    - `docker === null`: `Looking for Docker…` with tone `pending`;
    - `cli: false`: `Docker is not installed: install it to use this`;
    - `engine: false`: `Docker not running: start it to use this`;
    - no container: `No dev container found: start one from the repo's devcontainer.json`;
    - no running container: `No running dev container: start one to use this`;
    - otherwise `Found: <n> running`, available.
- `checksBlockAdd(checks)`: the fixed reason when the git check is not `ok`, otherwise `null`. A git `fail` gives its own detail; `not-checked`, or no result yet, gives `Check the folder first`. No other check blocks.

### 2. Human-only request for `change-rules`: `src/shared/human-actions.ts`

- **The types.**
  - `HumanActionRequest` stays `{ action, project, feature }`, with `action` now `Exclude<HumanActionId, 'change-rules'>`.
  - The new `ChangeRulesRequest` is `{ action: 'change-rules'; project: string; rules: ProjectRules }`.
  - `HumanRequest` is the union of the two.
- **The guard.** `parseHumanActionRequest` returns `HumanRequest`.
  - A `change-rules` request must have exactly `action`, `project` and `rules`, with a project that is a project id (`dev` refused with `the dev project has no stored rules`) and rules that pass `parseRules`.
  - The other four keep exactly `action`, `project` and `feature`, as before: their parsing and every existing reason are unchanged.
  - A `change-rules` with a `feature` key, or another action with a `rules` key, is refused.
  - The reasons never echo the input.

### 3. Channel and registry

- **`src/main/human/channel.ts`.** `HumanActionHandler` keeps taking `HumanActionRequest`, and `register` now takes only the four feature actions (`Exclude<HumanActionId, 'change-rules'>`). A new `registerChangeRules(handler: (request: ChangeRulesRequest) => HumanActionResult | Promise<HumanActionResult>)` registers the one `change-rules` handler, and throws if one is already registered. The checks run in order: sender, guard, gesture, then the handler. With no handler, the request gets `not-available`, as today. The log line for `change-rules` is `human action change-rules: <outcome> (<code>) project=<id>`, with no feature, and never the commit format or other rules values.
- **`src/main/projects/registry.ts`.** A new `changeRules(id: string, rules: ProjectRules): Promise<ProjectResult>`:
  - it refuses the dev project and unknown ids with the store's `no project with this id`;
  - otherwise it calls `store.setRules`;
  - it works for an unreachable project too: the rules are stored, and `live()` rebuilds the handlers from them when the project's watcher runs.
- **`src/shared/project-overview.ts`.** `ProjectOverview` gains `rules: ProjectRules`, so the Rules dialog shows the current values. `src/main/projects/overview.ts` fills it from the project.

### 4. Main wizard calls: `src/main/projects/add.ts` (new; no Electron import, no `node:fs`, `node:fs/promises` or `node:child_process`)

`createAddProjectCalls(deps)` takes these dependencies:

- `isTrustedSender`;
- `tracker` (the shared gesture tracker);
- `logger`;
- `platform`;
- `detectWsl: () => Promise<WslInfo>`;
- `detectDocker: (host) => Promise<DockerDetection>`;
- `servers: () => SshServer[]`;
- `environmentFor: (descriptor) => EnvironmentResult` (the app's, with the same deps the registry gets);
- `runChecks: (env, root) => Promise<ProjectChecks>`;
- `chooseFolder: (defaultPath: string | undefined) => Promise<string | null>`;
- `registry: Pick<ProjectRegistry, 'addProject'>`;
- `overview: Pick<ProjectsOverviewSource, 'invalidate'>`.

It returns five calls. Each checks the sender first. A read-only call from an untrusted sender rejects with `the call did not come from the app window`. Browse and add answer `{ ok: false, code: 'untrusted-sender' }` instead.

- **`where(sender)`.** It returns `WhereInfo`: `detectWsl()` (it does nothing off Windows), and the servers mapped to id, name and trusted. It never rejects for a trusted sender; a throw from detection gives `wsl: { installed: false }`.
- **`docker(sender, raw)`.** It runs `parseDockerRequest`, then `detectDocker`, mapped to `DockerInfo` (`configFile` dropped). It rejects on an invalid request with the fixed reason. A WSL host off Windows answers `{ cli: false }` without running anything.
- **`checks(sender, raw)`.** It runs `parseChecksRequest`, then `environmentFor`; a refusal there gives `{ ok: false, code: 'refused', reason }`. For an `ssh` or `container` kind it calls `env.connection.reconnect()` first and ignores the result: an unreachable environment makes `runProjectChecks` answer every check `not-checked`. Then it runs `runChecks(env, root)`. Nothing is stored, no watcher starts, and the environment is dropped; an SSH one keeps the server's shared transport open, as a project would (D43). No gesture is needed.
- **`browse(sender, raw)`.** It checks the sender, then `parseBrowseRequest`, then the gesture, then calls `chooseFolder`:
  - for local, with no default path;
  - for WSL, with `\\wsl.localhost\<distribution>`.
  - A cancelled dialog gives `{ ok: true, path: null }`.
  - A local pick is returned as it is.
  - A WSL pick goes through `linuxPathFromShare`. `null` gives `{ ok: false, code: 'refused', reason: 'choose a folder inside this Linux distribution' }`.
  - Browse is refused off Windows for WSL.
- **`add(sender, raw)`.** It checks the sender, `parseAddProjectRequest`, then the gesture. Then:
  - main's own git gate: `environmentFor`, a reconnect for `ssh` and `container`, then `runChecks`. When the git check is not `ok`, it refuses with that check's detail (`not-checked` gives `the folder could not be checked`).
  - Then `registry.addProject({ name, environment, root, rules })`. The store's refusal is passed on as `refused` with its fixed reason. A throw gives `the action failed`.
  - On success it calls `overview.invalidate(project.id)` and returns `{ ok: true, project: project.id }`.

**Logging.** Every call writes exactly one line: `add project <call>: accepted` or `add project <call>: refused (<code>)`, with ` env=<kind>` once the request is known, and ` error=<ErrorName>` on a throw. The line never contains a path, name, folder, distribution, server id or rules value. `where` and `docker` log only a refusal of an untrusted sender or an invalid request.

### 5. Bridge, preload and main wiring

- **`src/shared/bridge.ts`.**
  - New invoke channels: `harness:add-project-where`, `harness:add-project-docker`, `harness:project-checks`, `harness:project-browse` and `harness:project-add`.
  - `HarnessBridge.addProject` has `where()`, `docker(request)`, `checks(request)`, `browse(request)` and `add(request)`.
  - `humanAction` takes `HumanRequest`.
- **`src/preload/index.ts`** exposes them, passing only the request.
- **`src/main/index.ts`** does the wiring:
  - It builds the calls with the shared sender check and tracker, the real `detectWsl`, `detectDocker`, `environmentFor` with the same deps as the registry, `runProjectChecks`, and the servers store's `list()`.
  - `chooseFolder` is `dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'], defaultPath })`. A cancel gives `null`. There is no main window: `null`.
  - It handles the five channels.
  - It registers the `change-rules` handler. The handler calls `registry.changeRules(request.project, request.rules)`; a failure gives `{ ok: false, code: 'refused', reason }`, and success calls `overview.invalidate(request.project)`.
  - The `change-rules has no handler` comment is removed.

### 6. Renderer

**The app.** `App.tsx` switches between the Projects screen and the wizard with a view state (no router). The title bar's breadcrumb reads `Projects / Add project` while the wizard shows. Cancel, or a successful add, returns to Projects.

**The Projects screen.** Add project is enabled in the header and in the empty-state card (`Add project`, under the existing line on environments). The disabled reason text is removed.

**The wizard, `src/renderer/projects/add/`.** It has the files `AddProjectWizard.tsx`, `StepPills.tsx`, `WhereStep.tsx`, `FolderStep.tsx`, `RulesStep.tsx`, `NextBar.tsx`, `view.ts` (plain helpers, unit tested) and CSS with tokens only.

- **Step pills.** `1 Where`, `2 Folder and checks`, `3 Rules and models`. A done step is green with a check; the current one is blue; a future one is dashed. Pills are not clickable; Back moves back one step.
- **Where.**
  - **Title and cards.** The title is `Add a project`, with the subtitle `Where does the code live?`. The four cards from `whereCards` are a radio group (`input type="radio"` inside a `label`). An unavailable card is disabled and shows its fix.
  - **Selects under the chosen card** (a `label` and a `select`):
    - `Linux distribution` (the default first);
    - `Server` (trusted servers only);
    - for a container, `Docker` (`This computer`, plus each WSL distribution on Windows) and `Container` (running containers by name; stopped ones disabled with `Start it to use this`). Changing Docker to a WSL distribution calls `docker({ docker: { kind: 'wsl', distribution } })`, and the card shows `Looking for Docker…` until it answers.
  - **On open.** The wizard calls `where()` and `docker({ docker: { kind: 'host' } })` separately, so the other cards never wait for Docker.
  - **The Next bar.** It reads `Next: choose the folder`, with Continue (enabled once an available card and its selects are set) and Cancel.
- **Folder and checks.**
  - **Header.** The subtitle names the place (`This computer`, `WSL · <distribution>`, `Server · <name>` or `Container · <name>`).
  - **Folder.** A `Folder` field (mono), with Browse for local and WSL. A container's field starts with `defaultContainerRoot`. A `Project name` field defaults to `defaultProjectName(root)` until the user edits it.
  - **When the checks run.** They run 600 ms after the last folder edit, after a Browse pick, and on Check again. Only the newest run's answer is shown (a request-number gate), and a run in progress shows skeleton rows.
  - **The checks list.** The five checks show a status icon and a word (status is never color alone), the title, the detail and the fix. The tracker row has a disabled `Connect tracker` button titled with its fix.
  - **Continue.** It is disabled while `checksBlockAdd` gives a reason, and the reason shows beside it. The name must also be 1 to 80 characters.
- **Rules and models.**
  - **Locked rules.** `Code changes need an approved spec` and `Review before every result` are checkboxes with `role="switch"`, checked and disabled, with their one-line explanations.
  - **Round limit.** `Automatic review rounds`, a select of 1, 2 and 3, default 3.
  - **Models.** A select: `Use my defaults`, `Self-hosted only`, and `Custom` (disabled, titled `Comes with model routing (later phase)`).
  - **Commit message.** A mono field, default `{ticket}: {summary}`, checked with `parseRules` on each change; the fixed reason shows under it.
  - **The Next bar.** It reads `Add <name>`, with the explanation `You can change these later from the project's menu`. **Add project** (primary) is disabled while the rules are invalid. **Back** returns to Folder and checks.
- **The add.** It calls `add(...)`. While it runs, the button shows a spinner and is disabled. A refusal shows in a `role="alert"` line. Success returns to Projects.

**Rules dialog.** `RulesDialog.tsx` is a native `dialog` opened with `showModal()`. It has the same round limit, models and commit fields, prefilled from `ProjectOverview.rules`. Save sends `humanAction({ action: 'change-rules', project, rules })`, and a refusal shows in a `role="alert"` line. Cancel or Escape closes it and returns focus. The card menu gains `Rules…` above Rename. It is disabled for the dev project with `The dev project's rules are fixed`.

**Look and access.** Token-only CSS (no hex literals). Real `button`, `input`, `select`, `label` and `dialog` elements. Every disabled control has a title and an sr-only reason, and the radio cards are keyboard-operable.

### 7. Tests

- **Unit, `tests/unit/add-project.test.ts`:**
  - every guard, both accepting and refusing: extra or missing keys, non-plain objects, wrong types, lengths, NUL and line breaks, a bad UUID, bad rules; no reason contains input text;
  - `linuxPathFromShare` with both prefixes, case, the share root, another distribution and a non-share path;
  - `lastSegment`, `defaultProjectName` and `defaultContainerRoot`;
  - every `whereCards` text and availability row;
  - `checksBlockAdd`.
- **Unit, the human channel (existing and new cases):**
  - the four actions parse exactly as before (the existing tests pass);
  - `change-rules` with its own shape;
  - its refusals: `dev`, a feature key, bad rules;
  - a `rules` key on another action refused;
  - `registerChangeRules` called twice throws;
  - with no handler, `not-available`;
  - the log line has the project and no rules value.
- **Unit, the registry:** `changeRules` stores through the store, refuses `dev` and unknown ids, and the handlers are rebuilt with the new commit format at the next request (as `live()` does).
- **Unit, `tests/unit/add-project-calls.test.ts`** (fakes for every dependency):
  - the check order sender, guard, gesture, with no gesture used on an untrusted or invalid call;
  - `where` maps the servers with no host or key;
  - `docker` off Windows for WSL runs nothing;
  - `checks` reconnects only for `ssh` and `container`, and passes a refusal from `environmentFor` on;
  - `browse` maps a WSL pick, refuses a pick outside the share, and returns null on a cancel;
  - `add` refuses on a git `fail` or `not-checked` without calling the registry, passes the store's refusal on, refuses a throw with the fixed reason, and calls `invalidate` only on success;
  - exactly one log line per call, with no path, name or rules value.
- **Unit, `tests/unit/add-project-view.test.ts`:** the renderer view helpers.
- **Unit, the bridge test:** the new keys and channels.
- **e2e, `tests/e2e/add-project.spec.ts`.** It seeds `HARNESS_USER_DATA` with an empty store and makes two temp folders: one a git repository (`git init`, created by the test), one plain. It then:
  - clicks Add project in the empty state, and sees the wizard with `1 Where` current and This computer available;
  - chooses This computer and Continues;
  - types the plain folder: the Git repository check fails, and Continue is disabled with its reason;
  - types the git folder: the check passes, and the name defaults to the folder name;
  - Continues, sees the locked switches and round limit 3, and clicks Add project;
  - is back on Projects, with the new card under This computer;
  - opens `Rules…` on the card, sets the round limit to 2, and saves; `projects.json` then has `roundLimit: 2` for the project.

  The test asserts nothing about the WSL, SSH or container cards' state, because CI runners differ.
- **e2e, the existing projects-screen tests.** They are updated only where they asserted Add project as disabled.

### 8. Docs

- `docs/decisions.md`: **D47 · Add project wizard and project rules.** It covers:
  - the three steps;
  - the five wizard calls and their checks (sender; guard; gesture for browse and add; one log line; fixed reasons);
  - detection only when asked (Docker on a WSL distribution only on request);
  - checks on a throwaway environment, never stored;
  - only a non-ok git check blocks, enforced again in main;
  - Browse for local and WSL only, with the share-path mapping;
  - the `change-rules` request `{ action, project, rules }` (amending D33's request for that action) and its handler through `registry.changeRules`;
  - adding is gesture-checked and not human-only (D3 is unchanged).
- `docs/workflow-engine.md`, the "Projects" section: the wizard calls, the Rules dialog and the `change-rules` handler.
- `docs/workflow.md`: update `change-rules` if it is described as having no handler.
- `docs/environments.md`: detection and the checks are now called by the wizard.
- `CHANGELOG.md` `[Unreleased]`: an Added entry.
- PRD F3 "Built so far": the wizard and the Rules dialog.
- `CLAUDE.md`: D1–D47; the reading list names `src/shared/add-project.ts` and `src/main/projects/add.ts` in the "Projects" item.
- `README.md`: the status line and the decisions row (D1–D47).
- `docs/design-notes.md` §7 "Add project": the steps are three pages, the This computer line, and Custom disabled. §9 is unchanged (the empty card now has Add project).
- `docs/phases/phase-04-progress.md`:
  - a D47 bullet;
  - row 9 `p4-ssh-server-add` (pending), whose goal is the add-server form in the wizard, the password or passphrase into the secret store, and the host-key fingerprint shown and trusted (a connect probe that returns the offered fingerprint);
  - this subtask's follow-ups, with the old row 8 follow-ups updated (checks, detection, rules, Add project, design-notes §9).

## Acceptance criteria

- **AC1 — Shared model:** `src/shared/add-project.ts` has no Node, Electron or DOM import and exports the types, guards and helpers of Design §1. Unit tests cover:
  - each guard's acceptance and every refusal kind, with no reason containing input text;
  - the share-path mapping cases;
  - every `whereCards` row;
  - `checksBlockAdd` (only a non-ok git check blocks).
- **AC2 — change-rules request:** `parseHumanActionRequest` accepts `{ action: 'change-rules', project, rules }` exactly and refuses `dev`, a `feature` key, bad rules, and a `rules` key on any other action. The four other actions parse exactly as before. Only these existing test cases may change: the ones that send `change-rules` with a `feature` or register it with `register`. In `tests/unit/human-actions.test.ts` and `tests/unit/human-channel.test.ts` they move to the four feature actions plus new `change-rules` cases. Every other existing guard and channel case passes unchanged.
- **AC3 — Channel and registry:**
  - `registerChangeRules` registers one handler, runs it after the sender, guard and gesture checks, and answers `not-available` without one;
  - its log line names the project and no rules value;
  - `registry.changeRules` stores through `store.setRules`, refuses `dev` and unknown ids, and a later request uses handlers built from the new rules (unit tests);
  - `ProjectOverview.rules` is filled.
- **AC4 — Wizard calls:** unit tests with fakes show:
  - the order sender, guard, gesture for browse and add, with no gesture used on an untrusted or invalid call;
  - `where` exposes only id, name and trusted per server;
  - `docker` and `checks` behave as in Design §4, with the reconnect only for `ssh` and `container`;
  - `browse` maps or refuses WSL picks and returns null on a cancel;
  - `add` refuses a non-ok git check without calling the registry, passes the store's refusals on, refuses a throw with the fixed reason, and invalidates only on success;
  - exactly one log line per call, never with a path, name or rules value.
- **AC5 — Bridge and wiring:**
  - the five channels are in `bridge.ts`, exposed by the preload, and handled in `src/main/index.ts`;
  - `humanAction` takes `HumanRequest`;
  - the `change-rules` handler is registered and calls `registry.changeRules`, then invalidates the overview;
  - the folder dialog is opened only from the browse call.
- **AC6 — Wizard:** the e2e test passes:
  - the empty-state Add project opens the wizard;
  - This computer is chosen;
  - a plain folder fails the git check and blocks Continue with its reason;
  - the git folder passes and names the project;
  - the rules step shows the locked switches and round limit 3;
  - Add project returns to Projects with the new card.
- **AC7 — Rules dialog:** the e2e test changes the round limit to 2 through `Rules…`, and the store file then holds it. `Rules…` is disabled for the dev project (unit test on the menu rules, or e2e).
- **AC8 — Where step:** the card texts and availability come from `whereCards`. Docker detection is a separate call, so the other cards never wait for it, and a WSL Docker host is detected only when picked (reviewed in code; helpers unit tested).
- **AC9 — Look and access:**
  - the new CSS uses token variables only, with no hex literal (grep);
  - every control is a real `button`, `input`, `select`, `label` or `dialog`;
  - each disabled control has a title and an sr-only reason;
  - the dialog uses `showModal()` and returns focus;
  - status icons carry words;
  - the design-token e2e passes.
- **AC10 — Boundary:**
  - no new file under `src/main/` imports `node:fs`, `node:fs/promises` or `node:child_process`, and `tests/unit/env-boundary.test.ts` passes;
  - no agent tool reaches any new call, and `change-rules` stays human-only (sender, guard, gesture);
  - no secret, host-key value or server address crosses the bridge.
- **AC11 — Docs:** D47; the workflow-engine "Projects" section; `docs/workflow.md` and `docs/environments.md` where stale; CHANGELOG; PRD F3; CLAUDE.md (D1–D47, the reading list); README; design-notes §7; and the progress file (D47, row 9, follow-ups) are all updated, and the phase doc is checked.
- **AC12 — Checks:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.

## Open questions

- 2026-11-29, planning: the This computer line reads `<OS> · runs commands on this computer`, not the design's "runs commands in PowerShell or Git Bash". The command runner starts programs with no shell (D6, D31), so the design's words would be wrong.
- 2026-11-29, planning: the wizard's last button reads Add project, not the design's "Add and open", because the workspace it would open is phase 5.
- 2026-11-29, planning: Docker detection is its own call (`harness:add-project-docker`), not part of `where`, so a slow docker answer never holds up the other three cards. It refines the plan's single detection call.
