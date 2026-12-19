# SDD Harness

An Electron desktop app for spec-driven development: plan a feature with an AI, approve its spec, let separate agents build and review it, approve the result, ship. Any hosted or self-hosted model per job; the workflow rules are enforced by the app.

Status: Phases 0–8 are done, and phase 9 (usage, cost and pilot release) is under way: `p9-usage-tracking` (D69) records the tokens of every model request, works out a cost where the model's price is known (the vendor's list price, not a gateway's own), and shows time and cost under a chat reply, on the build card, the review result card, the shipped card and the Builds page facts, and `p9-usage-page-and-budgets` (D70) finishes F7 with the Usage and budgets tab: totals per period, feature, job and model, your own model prices, and a monthly budget per hosted provider or server not marked private, with a warning at 80% and at 100% on the tab and in a bar above every page (nothing is ever stopped), and `p9-accessibility` (D72, row 4 of phase 9) adds a Ctrl/Cmd+K action menu over every page, a focus ring on every control, one announcer for the status lines, a 3:1 field border, reduced motion for the last spinner, a full-height Builds side panel, and an axe-core scan in the e2e suite (the checks by a person with a screen reader are in [`docs/accessibility-checks.md`](docs/accessibility-checks.md)). `p9-pilot-metrics` (D73, row 5 of phase 9) measures the PRD's five pilot metrics on this computer only, with a Pilot metrics section at the end of the Usage and budgets tab, a "Mark as wrongly blocked" on each refused line of the Activity panel, and Export pilot report, a Markdown file with counts and times and no names or code, which the user sends by hand ([`docs/pilot-metrics.md`](docs/pilot-metrics.md)). Phase 6 (Workspace part 2): `p6-stepper-and-header` (D56) adds the stage stepper and lock chip under the feature name, `p6-documents-pane` (D57) adds the documents pane with its height caps, and `p6-next-bar` (D58) adds the Next bar above the message box, with Approve plan, Approve spec, Ask for changes and Stop, and the amber and green receipts, and `p6-build-start` (D59) runs the build from the Workspace: Start build, See every step, Pause, the paused choices (Continue, Revise the spec, Stop the build), the "Who does what" and build cards in the chat, and an interrupted build that starts again, and `p6-review-and-ship` (D60) shows the review result at build-done (four headline numbers, the Report tab with a pass row per acceptance criterion, and the commit message, which you can edit before approving), approves and pushes the work with that message, offers Push again after a failed push, marks the feature done, and shows the shipped card. Phase 7 (Build view) adds `p7-activity-log` (D62): the Builds page's Activity panel, with the build's tool calls, refused calls and rule events, and its steps, kept per feature in app data until the feature closes, with All, Files, Tests and Rules filters. `p7-decision-screens` (D63) completes Phase 7: a build paused for a spec problem shows the spec and the conflicting source side by side with the three choices and the suggested spec change, and a build at the round limit shows its open issues with the three review actions. Phase 8 (Models and agents) is done: `p8-providers-overview` (D64) adds the models store (providers and each job's model and backup, with keys in the OS secret store) and the Models and agents overview, with the provider cards, the "Who does what" table with its warnings and the tools table, `p8-add-server` (D65) adds the Add a self-hosted server wizard and the Add provider dialog, `p8-test-and-assign` (D66) adds the three tests per model and the job assignments, `p8-routing-and-self-hosted-only` (D67) makes each job use its saved model and enforces Self-hosted only, and `p8-backup-switch-over` (D68) moves a job to its backup model when its own fails and shows an offline provider in red. Phase 5 (Workspace part 1) before it: `p5-workspace-shell` (D50) is done, `p5-chat-sessions` (D51) adds the chat sessions, kept in app data and restored on reopen, and `p5-planner-chat` (D52) makes the chat answer through the planner, with streaming replies, Stop and a No providers banner while no model is connected, and `p5-chat-blocks` (D53) adds the planner's questions as cards with choices or a pick list, with progress steps, receipts and event lines in the chat, and `p5-tracker-read` (D54) connects GitHub Issues: a token in the OS secret store, each project's repository, and the planner's `read_ticket` reading an issue as untrusted data, and `p5-new-feature-flow` (D55) adds the New feature start screen: a ticket picker of the project's open GitHub issues without a spec, the import of a project Markdown file or pasted text, a Describe an idea path, and readiness checks for each way in. **Phase 4 (projects and environments)** had nine subtasks: its first (`p4-project-store`, D40) adds the project store and the per-project rules, and its second (`p4-env-local`, D41) puts every file, command, git and watch call behind one environment interface with a local backend, with no change in behaviour ([`docs/environments.md`](docs/environments.md)), and its third (`p4-env-wsl`, D42) adds the WSL backend and WSL projects, detected on Windows and run by the headless walk, and its fourth (`p4-env-ssh`, D43) adds the SSH backend: saved servers with their secrets in the secret store, pinned host keys, and projects that stay listed, read-only and recoverable (Reconnect) when their environment cannot be reached, and its fifth (`p4-env-container`, D44) adds the dev container backend, which attaches to a container the user already started through the docker CLI, and its sixth (`p4-project-checks`, D45) computes the five project checks (git repository, code host, tracker, test command and earlier specs) through the environment, for the add wizard to show, and its seventh (`p4-projects-screen`, D46) adds the Projects screen, the home page: cards with a stage bar, the state and one action, the Needs you, Running and Shipped this week panel, and Reconnect, Rename and Remove, and its eighth (`p4-add-project-wizard`, D47) adds the Add project wizard (Where, Folder and checks, and Rules and models), with the five wizard calls in main and the Rules dialog that changes a project's rules through the human-only `change-rules` request, and its ninth (`p4-ssh-server-add`, D48) adds the Add server dialog: a user saves an SSH server from the wizard, checks its host key, trusts the fingerprint it shows and sees the sign-in checked. **Phase 5 (Workspace part 1)** is done: its first subtask (`p5-workspace-shell`, D50) adds the Workspace page, with the four-page navigation, the sidebar (the project switcher, New feature, search, In progress and History), the read-only mark of an unreachable project and the Ctrl/Cmd+P and N shortcuts. `p9-auto-update` (D75, row 7 of phase 9) makes an installed build learn of a newer published GitHub Release: the check runs at start, every 6 hours and on demand from the Ctrl/Cmd+K menu, with a bar above the pages that offers the update, the release notes as plain text, and a switch in the Updates section; Windows and the AppImage update in place, and unsigned macOS and a deb say a version is available. See [`docs/roadmap.md`](docs/roadmap.md) and [`docs/phases/phase-08-progress.md`](docs/phases/phase-08-progress.md) for the latest phase.

## Download and install

Pilot builds are installers on the GitHub Releases page, for Windows (NSIS, x64), macOS (disk image and zip, Apple silicon and Intel) and Linux (AppImage and deb, x64). Each release has a `SHA256SUMS.txt` to check the downloads against. The builds are unsigned until the signing accounts exist (D74), so Windows SmartScreen and macOS Gatekeeper warn on first run; [`docs/releasing.md`](docs/releasing.md) says how to open them and how to check the checksums, and how a release is cut. An installed build checks the published releases for a newer version at start, every 6 hours and on demand (D75): Windows and the Linux AppImage download it and offer "Restart to update", while unsigned macOS and a deb say that a version is available and open its release page. The check is on by default; the Updates section of the Usage and budgets tab turns it off, shows the last check, and checks now. [`docs/pilot-checklist.md`](docs/pilot-checklist.md) lists the steps to run the pilot end to end.

## Development setup

### Prerequisites

- **Node 24** (see `.nvmrc`, and `engines` `>=24 <25` in `package.json`). Newer Node releases do not bundle Corepack (seen on Node 26), so a machine whose default Node is newer has no `pnpm` and no `corepack` on `PATH`.
- **pnpm 12.21.0**, pinned in `package.json` and provided by Corepack. Run `corepack enable` once per machine, or prefix commands with `corepack` (`corepack pnpm install`). Where `corepack` is missing, use the Node in `.nvmrc`, which still bundles it.
- **Windows, macOS or Linux, natively.** The app was built on Windows. macOS has since been checked end to end on Apple Silicon: the unit tests, `pnpm e2e`, `pnpm package` and a launch of the packaged app all pass there. Linux is checked by CI.

### Install and run

```sh
pnpm install   # installs dependencies and downloads the Electron binary for this OS
pnpm dev       # opens the app with hot reload
```

| Command              | What it does                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`           | Run the app (electron-vite dev server, hot reload)                                                                                                                                                                                                                                                                                                                                                                                     |
| `pnpm build`         | Build main, preload and renderer to `out/`                                                                                                                                                                                                                                                                                                                                                                                             |
| `pnpm typecheck`     | Strict `tsc` for the Node side and the web side                                                                                                                                                                                                                                                                                                                                                                                        |
| `pnpm lint`          | ESLint                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `pnpm format`        | Prettier: rewrite files (`pnpm format:check` checks only)                                                                                                                                                                                                                                                                                                                                                                              |
| `pnpm test`          | Vitest unit tests                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `pnpm e2e`           | Build, then the Playwright-for-Electron tests                                                                                                                                                                                                                                                                                                                                                                                          |
| `pnpm test:live`     | Opt-in live suites: the spike loop and the model probes against the spike's address (`HARNESS_SPIKE_BASE_URL`, or the preset default), the WSL, SSH and dev container headless walks (`HARNESS_SSH_HOST`, `HARNESS_SSH_USER`, `HARNESS_SSH_KEY`, `HARNESS_SSH_ROOT`; `HARNESS_CONTAINER_FOLDER`, `HARNESS_CONTAINER_ROOT`, and `HARNESS_CONTAINER_WSL_DISTRO` for a container in WSL); each skipped without its variables, never in CI |
| `pnpm record:spike`  | Dev only: records the spike fixture from agentgateway (`AGENTGATEWAY_BASE_URL` without `/v1`, `AGENTGATEWAY_API_KEY`); `pnpm record:spike anthropic` for the Anthropic format                                                                                                                                                                                                                                                          |
| `pnpm record:probes` | Dev only: records the model probe fixtures (the chat, tool-use and edit-and-run turns) from agentgateway (`AGENTGATEWAY_BASE_URL` without `/v1`, `AGENTGATEWAY_API_KEY`); `pnpm record:probes anthropic` for the Anthropic format                                                                                                                                                                                                      |
| `pnpm package`       | Unsigned electron-builder build for the current OS                                                                                                                                                                                                                                                                                                                                                                                     |

### Run the spike (dev only)

The spike sends one prompt through the server named by `HARNESS_SPIKE_PRESET` (agentgateway by default), in the OpenAI-compatible format (the default) or the Anthropic Messages format (`HARNESS_SPIKE_PROVIDER=anthropic`, where the preset offers it). The spike runs as the reader job (D32), so the model may ask for one of its read-only tools (`read_file`, `list_files`, `search_text` or `read_ticket`). Main checks each call and runs it, file tools stay inside the folder below, and the model finishes its answer. Set these before `pnpm dev`:

| Variable                 | What it does                                                                                                                                                                                                                                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HARNESS_AGENT_SPIKE=1`  | The agent runs the spike loop once, when main sends its key message. The spike variables reach the agent only when this is `1`                                                                                                                                                                                  |
| `HARNESS_SPIKE_PRESET`   | The server type: `agentgateway` (the default), `vllm`, `ollama`, `lm-studio`, `llama-cpp`, `tgi-sglang`, `litellm` or `other` (presets in `src/shared/server-presets.ts`, D27). An unknown preset skips the spike with a message                                                                                |
| `HARNESS_SPIKE_BASE_URL` | The address, for example `http://spark-8013.taileaa4a8.ts.net:4100`. It may be unset when the preset has a default address. One address serves both formats: the openai format adds `/v1`, the anthropic format posts to `/v1/messages`                                                                         |
| `HARNESS_SPIKE_PROVIDER` | The wire format: `openai` or `anthropic`. The default is the preset's first format; a format the preset does not offer skips the spike with a message                                                                                                                                                           |
| `HARNESS_SPIKE_HEADERS`  | Extra headers as `Name: value`, one per line. `Authorization`, `x-api-key`, `anthropic-version`, `Content-Type`, `Content-Length` and `Host` are refused (D27)                                                                                                                                                  |
| `HARNESS_SPIKE_MODEL`    | The model name. Default `qwen3.8-flash-next-nothink` for openai, `claude-haiku-5-5` for anthropic                                                                                                                                                                                                               |
| `HARNESS_SPIKE_ROOT`     | The one folder `read_file` may read inside. Absolute paths and paths that leave it are refused. In an unpackaged run it is also the dev project (D40): its `docs/specs/` is read for the approval lock, and requests with `project: dev` reach the spec and ship handlers (D36, D38). A packaged app ignores it |

The provider key is not an environment variable. Store it in the app's secret store first (dev only; the value is never on the command line, and the script builds the app first when `out/` is missing):

```sh
pnpm secrets:set agentgateway     # hidden prompt, or piped stdin: echo value | pnpm secrets:set agentgateway
pnpm secrets:list                # names only
pnpm secrets:delete agentgateway
```

Main sends the stored `agentgateway` key to the agent once per run, in memory only (D25). With no stored key, the agent sends no key.

The streamed answer is written to the agent's output. `pnpm test:live` runs the same loop against `HARNESS_SPIKE_BASE_URL` when it is set. `pnpm record:spike` records the openai fixture from agentgateway, and `pnpm record:spike anthropic` records the Anthropic one (both in `tests/fixtures/spike/<format>/`).

### Windows and WSL

On Windows, run `pnpm` from **PowerShell** (or Git Bash) with Windows Node, not from WSL.

- `node_modules` holds OS-specific native files: the Electron binary, and the native parts of rolldown and esbuild. If you run `pnpm install` from WSL in a checkout under `/mnt/c/...`, it overwrites the Windows files with Linux ones in the same folder. After that, the app is broken on both sides.
- Electron opens a desktop window. Under WSL that needs WSLg plus Linux GUI libraries, and it hasn't been tested.
- Node is much slower on `/mnt/c` than on either native filesystem.

WSL is fine for tools that don't touch `node_modules`, such as `git` and `gh`. To develop inside WSL, clone the repo into the Linux filesystem (for example `~/repos/sdd-harness`) so it has its own `node_modules`. Never install from both sides into the same folder.

### Troubleshooting

**`Error: Electron uninstall` from `pnpm dev`.** The Electron binary is missing: `node_modules/electron/` has no `dist/` folder or `path.txt`. This usually happens after an install from another OS (see above) or an interrupted download. A first install can also leave `dist/` absent when the package's install script did not run; the binary then downloads on the first `require('electron')`, which prints `Downloading Electron binary...` (seen on macOS, where it arrives as a native `arm64` build). Reinstall from the OS you run the app on:

```sh
rm -rf node_modules            # PowerShell: Remove-Item -Recurse -Force node_modules
pnpm install --frozen-lockfile
node -e "console.log(require('electron'))"   # prints the path to the Electron binary
```

If the binary is still missing, run `node node_modules/electron/install.js` and read its error (often a proxy or network problem). Electron's install script is allowed to run in `pnpm-workspace.yaml` (`allowBuilds`), so don't remove that entry.

## Docs

| File                                                           | What it is                                                                                                                                                             |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`docs/PRD.md`](docs/PRD.md)                                   | Product requirements: goals, features F1–F7, acceptance criteria, delivery plan                                                                                        |
| [`docs/decisions.md`](docs/decisions.md)                       | Settled decisions D1–D74                                                                                                                                               |
| [`docs/design-notes.md`](docs/design-notes.md)                 | Design system, components, screen behaviour, states                                                                                                                    |
| [`docs/accessibility-checks.md`](docs/accessibility-checks.md) | The checks a person runs with Narrator, NVDA or VoiceOver, and what each should announce                                                                               |
| [`docs/pilot-metrics.md`](docs/pilot-metrics.md)               | What each pilot metric counts, how to take the two-week baseline by hand, and what the pilot report holds                                                              |
| [`docs/releasing.md`](docs/releasing.md)                       | How a release is cut, the dry run, the signing secrets, opening an unsigned build, checking `SHA256SUMS.txt`, and the update files and how installed apps update (D75) |
| [`docs/pilot-checklist.md`](docs/pilot-checklist.md)           | The steps to run the pilot end to end: a release, the checksums, each OS's first run, the baseline, the update from one release to the next, and the metrics report    |
| [`docs/workflow.md`](docs/workflow.md)                         | Workflow diagrams and who can do what                                                                                                                                  |
| [`docs/workflow-engine.md`](docs/workflow-engine.md)           | Workflow engine reference: nodes, events, transitions, stages, event kinds, the document layer, folder detection and the spec lock (table in `src/shared/workflow.ts`) |
| [`docs/design/`](docs/design/README.md)                        | 16 screens: HTML source and PNG renders                                                                                                                                |
| [`docs/roadmap.md`](docs/roadmap.md)                           | Ten phases from scaffold to pilot, with status                                                                                                                         |
| [`docs/phases/`](docs/phases/README.md)                        | One document per phase: open it in a new Claude Code chat to run that phase                                                                                            |
| `docs/specs/`                                                  | Feature specs written by the sdd plugin during development                                                                                                             |

## Building it with Claude Code and the sdd plugin

1. **Load the plugin** when starting Claude Code in this repo:

   ```bash
   claude --plugin-dir "/path/to/ai-skills/plugins/sdd-plugin"
   ```

2. **Optional plugin config.** Create `.claude/sdd/config` yourself (Claude can't write there; the folder is git-ignored). For example:

   ```text
   SDD_MODE=enforce
   SDD_TRACKER=none
   SDD_COMMIT_FORMAT={summary}
   ```

   Set `SDD_TRACKER=jira` (or `github`, `youtrack`) once the tracker for this project is decided, and `SDD_TEST_CMD="pnpm test"` for the test command (`pnpm e2e` runs in CI; see CLAUDE.md, CI).

3. **Add a remote** (for example a GitHub repo) as `origin`: each sdd cycle ends by pushing a feature branch.

4. **Run the phases in order**, one new chat each. Start Phase 0 by sending:

   ```text
   Read docs/phases/phase-00-scaffold.md and follow its instructions.
   ```

   Claude proposes the phase's subtasks and gives you, for each one, the brief to paste after `/sdd:start` and the `/compact` command to run after `/sdd:close`. See [`docs/phases/README.md`](docs/phases/README.md).
