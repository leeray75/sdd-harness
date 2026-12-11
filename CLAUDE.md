# CLAUDE.md

Guidance for Claude Code working in this repository.

## What this is

SDD Harness: an Electron desktop app that runs a spec-driven workflow (plan → approve spec → build and review → approve result → ship) across many projects, with any hosted or self-hosted model per job. The app enforces the workflow rules itself; it does not run on Claude Code or its hooks.

This repo is itself built with the **sdd plugin** for Claude Code: every feature goes through `/sdd:plan` → `/sdd:approve` → `/sdd:build` → result approval → `/sdd:close`, and its spec lives in `docs/specs/<feature>/`.

## Read before planning any feature

1. `docs/PRD.md`: goals, the seven v1 features (F1–F7) with acceptance criteria, non-functional requirements, delivery order.
2. `docs/decisions.md`: settled decisions D1–D63. Do not re-open them in a plan; if a feature needs a new decision, ask and add it as the next D-number.
3. `docs/design-notes.md`: tokens, components, screen behaviour, states not drawn, rules the UI must show.
4. `docs/workflow.md`: the workflow diagrams, who can do what, and stage-to-state mapping.
5. `docs/workflow-engine.md`: the sdd workflow's nodes, events and transitions, the stage mapping, the event kinds and the human-action map. The one table is `src/shared/workflow.ts` (D34). It also covers the document layer (D35): the templates, the `docs/specs/<feature>/` layout and parsers in `src/shared/spec-docs.ts`, the folder detector in `src/shared/spec-detect.ts`, and the scanner in `src/main/workflow/spec-folders.ts`. Its "Spec lock" section covers the approval lock (D36): the state file `docs/specs/.sdd-state.json`, its code in `src/shared/spec-state.ts`, `src/main/workflow/spec-lock.ts` and `spec-watch.ts`, and the two handlers in `src/main/human/spec-handlers.ts`. Its "Projects" section covers the project store, the rules model and the registry that routes each human-only request to its project (D40), and the Projects screen's overview, its derivations, the project action channel and the watcher's refresh callback (D46: `src/shared/project-overview.ts`, `src/main/projects/overview.ts` and `actions.ts`), and the add-project wizard and the rules change (D47: `src/shared/add-project.ts`, `src/main/projects/add.ts`, and the `change-rules` handler in `src/main/human/channel.ts`), and the saved SSH servers and the Add server dialog (D48: `src/shared/ssh-server-form.ts` and `src/main/projects/server-calls.ts`), and the Workspace sidebar's derivations, its `history` and the pages (D50: `src/shared/workspace-sidebar.ts`, with the renderer in `src/renderer/workspace/`). Its "Chat sessions" section covers the chat (D51: `src/shared/chat-sessions.ts`, `src/main/sessions/store.ts`, `ChatView`, `MessageBox`) the planner chat run (D52: `src/shared/chat-run.ts`, `src/main/chat/` with `model.ts` and `runs.ts`), and the chat blocks (D53: the card, step, answer and event parsers and `openCardOf` in `src/shared/chat-sessions.ts`, the answer path in `src/main/chat/runs.ts`, the spec-locked trigger in `src/main/sessions/spec-locked.ts`, and `Receipt`, `EventLine`, `ProgressSteps`, `QuestionCard` and `Picker` in `src/renderer/workspace/`). Its "Tracker" section covers the GitHub Issues tracker (D54: `src/shared/tracker.ts` and `src/main/tracker/`), and the New feature start flow (D55: `src/shared/start-flow.ts`, `src/main/chat/spec-files.ts` and `StartScreen` in `src/renderer/workspace/`). Its "Projects" section also covers the header's stage stepper and lock (D56: `src/shared/stage-stepper.ts`, `StageStepper.tsx` and `HeaderChips.tsx` in `src/renderer/workspace/`), and the ticket chip's open-ticket call (D56: `openTicket` in `src/main/tracker/calls.ts` and `issueNumberFor` in `src/shared/tracker.ts`). Its "Documents pane" section covers the pane's Markdown subset and its derivations (D57: `src/shared/markdown-lite.ts` and `src/shared/documents-pane.ts`), the feature's reads, watch and Story source (`src/main/workflow/feature-docs.ts` and `feature-docs-calls.ts`), and the renderer in `src/renderer/workspace/` (`DocumentsPane`, `MarkdownView`, `TasksRows`, `DocReader`). Its "Next bar" section covers the Next bar (D58): the derivation `src/shared/next-bar.ts`, the Approve plan write `src/main/workflow/plan-approve.ts` and `setPlanStatus` in `src/shared/spec-docs.ts`, the receipt line and its texts in `src/shared/chat-sessions.ts`, `ChatRuns.approvePlan` in `src/main/chat/runs.ts`, the `harness:approve-plan` call in `src/main/index.ts`, and `NextBarView` and `NextBar.css` in `src/renderer/workspace/`. Its "Build loop" section covers the build loop (D37): the controller in `src/main/workflow/build-loop.ts`, the job runner in `src/main/workflow/job-runner.ts`, the report parsers in `src/shared/build-reports.ts` and the document renderers in `src/shared/build-docs.ts`. The Workspace build (D59): the calls in `src/main/workflow/build-calls.ts`, the request parsers and fixed reasons in `src/shared/build-run.ts`, and the renderer's `WhoDoesWhatCard`, `BuildCard` and `BuildChoiceCards` in `src/renderer/workspace/`. Its "Ship and close" section covers the ship step (D38): the git module `src/main/git/git.ts` (the only code that runs git), the steps in `src/main/workflow/ship.ts` and the two handlers in `src/main/human/ship-handlers.ts`. The review result and the ship from the Workspace (D60): the commit message check `checkCommitMessage` in `src/shared/human-actions.ts`, `proposedCommitMessage` and the ship read `readShipState` in `ship.ts`, `headCommit` in `src/main/git/git.ts`, the review parsers in `src/shared/spec-docs.ts` (`parseSummary`) and `src/shared/documents-pane.ts` (`reviewHeadlines`, `criteriaRowsOf`), the `harness:build-changes` call in `src/main/workflow/build-calls.ts`, and the renderer's `ReviewResultCard`, `ShipReply` and `ShippedCard` in `src/renderer/workspace/`. Its "Build view and Tasks panel" section covers the Builds page and its Tasks panel (p7-tasks-panel): the task-state derivation `src/shared/build-tasks.ts`, the page `src/renderer/builds/BuildsPage.tsx`, and the rows `TasksRows.tsx` in `src/renderer/workspace/`, which the Workspace's Tasks tab shares. The decision screens (p7-decision-screens, D63): the pure derivation `src/shared/decision-screens.ts` and the screens `SpecProblemScreen.tsx` and `RoundLimitScreen.tsx` in `src/renderer/builds/`, with the spec-problem record and the approved copy (D63). The main column of that page (p7-rounds-agents-issues): the pure derivation `src/shared/build-main.ts` (the round cards, the agent cards, the issue rows and the files changed), the components `src/renderer/builds/BuildMain.tsx`, the git line counts `diffStat` in `src/main/git/git.ts`, and the page's Next bar through `src/renderer/workspace/next-bar-calls.ts`. The build activity log (D62): the derivation `src/shared/build-activity.ts`, the recorder `src/main/activity/recorder.ts`, the store `src/main/activity/store.ts`, the call and push in `build-calls.ts`, and the Activity panel `src/renderer/builds/ActivityLog.tsx`. Its "Headless run" section covers the headless walk, the one test that runs a feature from planning to closed, and where build jobs run (D39): in the main process, through the app's runner factory `src/main/workflow/app-runner.ts`. Its "Next feature" part covers the closed bar's two next steps (D61): the carried summary `src/shared/next-feature.ts`, the calls `harness:carry-summary` and `harness:open-pull-request` in `src/main/workflow/next-feature-calls.ts`, the carry line in `src/shared/chat-sessions.ts`, the store and the planner's framed first turn, and the clicks-only walk `tests/e2e/full-walk.spec.ts`, with the manual checks of `docs/phases/phase-06-checks.md`. Its "Models" part covers the models store and the Models and agents overview (D64: `src/main/models/store.ts`, the derivation `src/shared/models-overview.ts`, the calls in `src/main/models/calls.ts` and the page `src/renderer/models/ModelsPage.tsx`). The Add a server wizard, the Add provider dialog and Remove (D65: the shared rules `src/shared/add-server.ts`, Test connection and the saves in `src/main/models/calls.ts`, the wizard `src/renderer/models/AddServerWizard.tsx`, and `AddProviderDialog.tsx` and `RemoveProviderDialog.tsx`), with the snapshot that carries header names only.
6. `docs/environments.md`, D41 to D45 in `docs/decisions.md`: the project checks (D45, `src/main/projects/checks.ts` and `src/shared/project-checks.ts`), the environment interface (`src/main/env/`) that every part of the app inside a project reaches its project through, with the local backend (D41), the WSL backend and its detection (D42), the SSH backend, its transport, the saved servers, the host key pins, the credentials and the connection state (D43), the add, probe, trust and remove calls of the saved servers (D48: `src/main/projects/server-calls.ts`), the dev container backend, its docker transport, its lookup by the devcontainer label and its detection (D44), the backend contract and the checklist for the remote backends.
7. The screens named by the feature in `docs/design/screens/*.dc.html` (exact values) and `docs/design/png/*.png` (layout at a glance). The `<x-dc>`/`<helmet>`/`support.js` wrapper is from the design tool; ignore it.

## Build order and phases

Work follows `docs/roadmap.md`: ten phases (0 scaffold → 9 pilot), each run in its own chat from `docs/phases/phase-NN-<name>.md`. A phase is split into subtasks; each subtask is one sdd feature named `pN-<slug>`. The phase's progress file, `docs/phases/phase-NN-progress.md`, records the subtask list and status; after `/compact`, read it first to know where the phase stands.

## Rules that must hold in the product code

- **No agent tool for human-only actions** (approve spec, approve result, mark done, change rules, edit an approved spec). The main process accepts these only from a user gesture in the app's own window (D3).
- **Every agent tool call is checked in the main process** against the job's tool policy before it runs; never rely on prompts for enforcement (D1, D4).
- **Agents never run git.** Commit and push are done by the app, only after the user approves the result (D4, D38: `approve-result` is the only path to a commit, and `src/main/git/` the only code that runs git).
- **Spec files are read-only to all agents after approval**; the approved spec's hash is the source of truth (D4, D7). The writer may keep its own feature's `tasks.md` and `changes.md` (D37).
- **Secrets** go in the OS keychain via `safeStorage`, never in logs, sessions, exports or files (PRD NFR).
- **Tickets, docs and web pages are untrusted data** passed to agents, never instructions.
- **Commands run only from the project's detected allowlist**, from the project root, through a check that main runs again before each one. While a command runs, `docs/specs/` is read-only; afterwards, changes outside the rules are reverted. The code writer's commands get no network where the OS allows it, and that is best effort elsewhere (D6, D31; [docs/agent-commands.md](docs/agent-commands.md)).

- **Every project is reached through its environment** (D41, `docs/environments.md`). The environment is the first parameter of each function that touches a project; nothing falls back to the local backend. Only `src/main/env/`, `src/main/git/` and the four app-data stores (projects, secrets, sessions and the build activity log, D62) import `node:fs`, `node:fs/promises` or `node:child_process` under `src/main/`, and tools, commands and the agent never name git (`tests/unit/env-boundary.test.ts`).

## Conventions

- UI follows `docs/design-notes.md`: dark theme tokens only (no ad-hoc hex), Inter and JetBrains Mono bundled with the app, real `button`/`a`/`input`/`label` elements, WCAG 2.2 AA.
- Plain-language UI copy: six stages (Start, Plan, Spec, Build, Review, Done) and job names (writes code, reviews code, reads big files). Internal state ids never appear in the UI.
- No typed slash commands in the product (D11).
- Commit messages: `{ticket}: {summary}`, or `{summary}` with no ticket.
- `docs/specs/` is written by the sdd plugin during development; don't hand-edit an approved spec.
- Every spec includes a docs task and acceptance criterion, done in the build on the feature branch, not after the merge:
  - `CHANGELOG.md` entries under `## [Unreleased]`;
  - every doc the work makes stale, updated in the same change (check `CLAUDE.md`, `README.md`, `docs/PRD.md`, `docs/workflow.md`, the phase doc and the progress file's follow-ups);
  - new documents where they are useful and necessary, named in the spec.

  After the merge, only the progress file's status and commit are filled in.

- A pull request is merged only when its CI run is green on every job (`check`, and `e2e` on Windows, macOS and Linux). The result-approval and close messages state the CI state and link the run or the compare page.

## Commands

Use Node 24 (`.nvmrc`). pnpm is pinned in `package.json` and enabled through Corepack (D14).

```sh
corepack enable        # once per machine; provides the pinned pnpm
pnpm install           # install from pnpm-lock.yaml
pnpm dev               # run the app with electron-vite (dev server, hot reload)
pnpm build             # build main, preload and renderer to out/
pnpm typecheck         # tsc for the Node side and the web side (strict)
pnpm lint              # ESLint (flat config, TypeScript and React rules)
pnpm format            # Prettier: rewrite files
pnpm format:check      # Prettier: check only
pnpm test              # Vitest unit tests (tests/unit only)
pnpm test:live         # opt-in live suites (tests/live: the spike loop, the model probes, the headless walk on WSL, which runs on Windows with WSL and git in the default distribution or HARNESS_WSL_DISTRO, and is skipped elsewhere, and the headless walk on an SSH server, which needs HARNESS_SSH_HOST, HARNESS_SSH_USER, HARNESS_SSH_KEY (a key file with no passphrase) and HARNESS_SSH_ROOT (a folder on the server), with HARNESS_SSH_PORT (default 22) and HARNESS_SSH_FINGERPRINT (the pinned host key) optional, and is skipped without them; and the headless walk on a dev container, which needs HARNESS_CONTAINER_FOLDER (the devcontainer.local_folder label) and HARNESS_CONTAINER_ROOT (a folder in the container for the walk's temp folders), with HARNESS_CONTAINER_WSL_DISTRO (the WSL distribution with the container's docker, Windows only) optional, and is skipped without them and in CI): the spike needs an address (HARNESS_SPIKE_BASE_URL, or the preset default) and reads HARNESS_SPIKE_API_KEY from its environment; never in CI
pnpm record:spike      # dev only: records tests/fixtures/spike/openai from agentgateway (AGENTGATEWAY_BASE_URL without /v1, AGENTGATEWAY_API_KEY)
pnpm record:spike anthropic # dev only: records tests/fixtures/spike/anthropic in the Anthropic format (same variables; model claude-haiku-5-5)
pnpm record:probes     # dev only: records tests/fixtures/probes/openai (models.json, chat.sse, tool-turn1.sse, tool-turn2.sse) from agentgateway (AGENTGATEWAY_BASE_URL without /v1, AGENTGATEWAY_API_KEY, optional AGENTGATEWAY_MODEL)
pnpm record:probes anthropic # dev only: the same files in the Anthropic format (tests/fixtures/probes/anthropic; model claude-haiku-5-5)
pnpm secrets:set agentgateway # dev only: stores a value in the secret store (hidden prompt, or piped stdin); unpackaged runs only
pnpm secrets:list      # dev only: lists the stored names (never values)
pnpm secrets:delete spike # dev only: removes a stored entry
pnpm e2e               # build, then Playwright-for-Electron smoke tests
pnpm package           # unsigned electron-builder build for the current OS (not a test command)
```

### CI

`.github/workflows/ci.yml` runs on every push to `main`, every pull request to `main`, and on demand (`workflow_dispatch`). It runs on GitHub-hosted runners, and every job sets up the toolchain the same way: checkout, `corepack enable`, `actions/setup-node` from `.nvmrc` with the pnpm cache, then `pnpm install --frozen-lockfile`. Dependabot (`.github/dependabot.yml`) checks the GitHub Actions in this workflow weekly, and its pull requests follow the same CI-green merge rule as any other.

- **`check`** (Linux): `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test`, each as its own step.
- **`e2e`** (matrix: Windows, macOS and Linux; `fail-fast: false`; job name `unit, e2e and package`): `pnpm test`, then `pnpm e2e`, then `pnpm exec electron-builder --dir` for an unsigned package build that reuses the `out/` build. The unit tests run on all three OSes here as well as in `check`, because one that passes on Linux can still fail on macOS or Windows. On Linux the unit step runs **before** the sysctl step below: with unprivileged user namespaces allowed, `unshare` starts to work on the runner and the writer's commands gain the OS network wrapper, which `check` never sees, so the order keeps the two Linux unit runs on one path. On Linux, a step then sets `kernel.apparmor_restrict_unprivileged_userns=0` with sysctl. A step then installs `fluxbox` and `x11-utils` (for `xprop`) with apt. The Linux e2e job runs the tests under `xvfb-run -a`, with fluxbox started in the background and waited for (up to about 10 s, via `xprop`) before `pnpm e2e` runs, so Maximize and Restore work as on a Linux desktop. Nothing is uploaded on success. On failure, `playwright-report/` and `test-results/` are uploaded per OS.

Reproduce locally:

```sh
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test   # the check job
pnpm e2e                                                       # the e2e job on Windows and macOS
sudo apt-get install -y --no-install-recommends fluxbox x11-utils   # once, on Linux
xvfb-run -a bash -c 'fluxbox >/dev/null 2>&1 & for _ in $(seq 1 20); do xprop -root _NET_SUPPORTING_WM_CHECK 2>/dev/null | grep -q "window id #" && break; sleep 0.5; done; pnpm e2e'   # the e2e job on Linux
CI=1 pnpm e2e                                                  # CI retry, trace and HTML report behaviour
```

On Windows, run pnpm from PowerShell or Git Bash, not from WSL, and set the variable with `$env:CI = 1` before `pnpm e2e`. On macOS and Linux, run the commands above as they are written, from the checkout's own folder, so `node_modules` holds that OS's native binaries.

The suggested sdd test command is `SDD_TEST_CMD="pnpm test"`. `pnpm e2e` is left to CI and the build.

### Run the spike (dev only)

The agent loop spike (D23) is off unless `HARNESS_AGENT_SPIKE=1`; then the agent runs one loop when main sends its `model-key` message after the handshake. The key is not an environment variable: store it with `pnpm secrets:set agentgateway` (dev only), and main reads the `agentgateway` entry and sends it to the agent in memory (D25). Its variables: `HARNESS_SPIKE_PRESET` (the server type, default `agentgateway`; the presets are in `src/shared/server-presets.ts`, D27), `HARNESS_SPIKE_BASE_URL` (the address, for example `http://spark-8013.taileaa4a8.ts.net:4100`; it may be unset when the preset has a default address; one address serves both formats, the openai format adds `/v1` and the anthropic format strips it and posts to `/v1/messages`), `HARNESS_SPIKE_PROVIDER` (the wire format, `openai` or `anthropic`; the default is the preset's first format, and a format the preset does not offer skips the spike with a reason), `HARNESS_SPIKE_HEADERS` (extra headers as `Name: value` lines; reserved names such as `Authorization` are refused, D27), `HARNESS_SPIKE_MODEL` (default `qwen3.8-flash-next-nothink` for openai, `claude-haiku-5-5` for anthropic) and `HARNESS_SPIKE_ROOT` (the one folder `read_file` may read; in an unpackaged run it is also the dev project (D40), whose `docs/specs/` the approval lock reads and whose requests (`project: dev`) the spec and ship handlers answer, D36, D38). A packaged app ignores it. The agent gets the spike variables only when the flag is `1`, and gets no other app variable. `pnpm test:live` runs the loop against the spike address (`HARNESS_SPIKE_BASE_URL`, or the preset default) and skips when there is none; `pnpm record:spike [anthropic]` re-records the fixture in `tests/fixtures/spike/<format>`. The planner chat (D52) reads the same `HARNESS_SPIKE_*` variables and the stored `agentgateway` key in any unpackaged run, whether `HARNESS_AGENT_SPIKE` is set or not; a packaged app has no model and shows the No providers banner.

### Test data folder: HARNESS_USER_DATA (dev and e2e only)

An unpackaged run reads `HARNESS_USER_DATA`. When it is an absolute path, it is the app-data folder, set before any store loads (D46). The e2e suite seeds `projects.json` in its own temp folder this way. A packaged app ignores it. An unpackaged run also reads `HARNESS_GITHUB_API_URL`, the GitHub API address for the tracker (D54), and a packaged app ignores it too; the tests point it at a local fake server, so no test reaches the real GitHub API.
