# SDD Harness — Product Requirements

Draft v0.3 · 17 Nov 2026 · Owner: Ray Lee

SDD Harness is an Electron desktop app that runs a spec-driven workflow (plan, approve the spec, build and review, approve the result, ship) across many projects, with any hosted or self-hosted model per job. The workflow rules are built into the app and each agent gets only the tools its job needs, so the app does not depend on Claude Code hooks. All product decisions are settled (see [Decisions](#decisions) and [`decisions.md`](decisions.md)).

Related: [`design-notes.md`](design-notes.md) · [`workflow.md`](workflow.md) · [`design/`](design/README.md)

## Summary and problem

The sdd plugin proves the loop works, but it is tied to Claude Code. Hooks enforce its rules, slash commands drive it, only Claude models run its agents, and its state is spread across hook output, files and a side pane.

Four gaps:

- **Usability.** Users must learn eight `/sdd:` commands and read terminal text to notice that a step is waiting on them.
- **Model choice.** Agents are limited to the `haiku` and `sonnet` aliases; teams that want open-weight models for cost or privacy can't use them.
- **Multi-project work.** One terminal per repo; no single view of what needs a decision.
- **Fragile enforcement.** Hooks need bash and jq; where they can't run (native Windows without bash), nothing is guarded.

The harness keeps the plugin's workflow and rules and moves them into the product: a workflow engine, an agent runtime where each job has a fixed tool set, and buttons in place of commands.

## Goals and non-goals

**Goals (v1)**

1. Anyone can run the whole workflow with clicks: no commands to learn, one clear next action on every screen.
2. The app enforces the rules in code: tools per job, a locked spec after approval, human-only approvals, a review round limit, no commit before the result is approved.
3. Any model for any job, hosted or self-hosted, tested before it can be used.
4. Every document (story, plan, spec, tasks, ticket, report) stays visible and updates live.
5. Many projects across this computer, WSL, SSH servers and dev containers, with one "needs you" queue.

**Non-goals (v1)**

- A general IDE or code editor.
- Running on Claude Code or its plugin hooks.
- Team features: shared sessions, multi-user approval, cloud sync.
- Hosting or serving models.
- Mobile or web versions.

## Users and core use cases

| User                            | Need                                                          | Use case                                                                             |
| ------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Developer on a team using SDD   | Ship tickets through the gated loop without learning commands | Pick a ticket, answer questions, approve the spec, watch the build, approve and push |
| Tech lead running several repos | See which features wait on a human                            | Open Projects, act on the "Needs you" queue                                          |
| Privacy- or cost-sensitive team | Keep code on their own network                                | Add a vLLM or Ollama server, set a project to "self-hosted only"                     |
| Windows developer               | The same safety on every machine                              | Rules work the same everywhere because the app enforces them, not shell hooks        |

## Decisions

All decisions are settled as of 17 Nov 2026. The full record, with reasons, is in [`decisions.md`](decisions.md).

| #   | Decision                   | Outcome                                                                                                                                                                                                                                                             |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | What runs the agents       | The harness's own agent runtime with provider adapters. Workflow rules and tool permissions live in code; no Claude Code hooks at runtime                                                                                                                           |
| D2  | How models are reached     | Adapters for the Anthropic Messages API and OpenAI-compatible APIs. LiteLLM and agentgateway are supported as gateway providers                                                                                                                                     |
| D3  | Human-only actions         | Approve spec, approve result, close, change rules and edit an approved spec exist only as UI actions. No agent tool exists for them, and the main process accepts them only from a user gesture (a click, or an Enter or Space press) in the app's own window (D33) |
| D4  | Rule enforcement           | In code: review round limit (3 by default, a project can lower it), commit and push done by the app only after result approval, spec files read-only to every agent after approval                                                                                  |
| D5  | Reuse from the sdd plugin  | Port the prompts, the document templates (PLAN, SPECS, tasks, SUBTASK), the tracker guides and the workflow states and events. Keep the `docs/specs/<feature>/` layout so existing specs open as history                                                            |
| D6  | Limits on running commands | Per-project allowlist (detected test and build commands), spec folder read-only while commands run, no network for the code writer. An OS sandbox or container per build is a later option                                                                          |
| D7  | Where state lives          | Workflow state and the approved spec's hash in the repo (`docs/specs/<feature>/` plus a small state file). Sessions, providers and routing in app data; secrets in the OS keychain                                                                                  |
| D8  | Tracker scope              | v1 reads tickets for planning. Creating the child ticket and moving ticket status come in v1.1                                                                                                                                                                      |
| D9  | Distribution               | Internal first: signed builds for the pilot team. Decide on a public release after the success metrics are measured                                                                                                                                                 |
| D10 | Theme                      | Dark only in v1; colors are tokens, so a light theme can follow                                                                                                                                                                                                     |
| D11 | Typed commands             | None. Every workflow action is a button; there are no slash commands, hidden or otherwise                                                                                                                                                                           |
| D12 | Pilot platforms            | Windows, macOS and Linux builds for the first pilot                                                                                                                                                                                                                 |
| D13 | Pilot providers            | Anthropic, any OpenAI-compatible server, LiteLLM and agentgateway. Cloud platforms (Bedrock, Azure, Vertex) come later                                                                                                                                              |

## Scope: v1 features

Seven features, each small enough for one spec. F1 and F2 are the core and come first; the screens build on them.

Tracker writes are out of v1 (D8): the ticket picker and story reading ship in v1, while the child ticket stays as a draft in the Ticket tab for the user to copy until v1.1 adds creating it and moving its status. Reading for GitHub Issues is built (D54); Jira and the other trackers are not.

### F1 · Agent runtime and tool policy

Design: the "What each agent can do" table on `design/screens/Providers.dc.html`; Rule lines in the build activity log.

- Four jobs: plans and chats, writes code, reviews code, reads big files. Each has a fixed tool set from the policy table.
- Path rules: the spec folder is writable only by the planner and only before approval; source files only by the code writer and only after approval; no agent can run git, commit, push or approve.
- Commands: per-project allowlist of the detected test and build commands (D6, D31). The writer's commands get no network where the OS allows it (Linux and macOS); elsewhere that is best effort, and the level each command ran with is logged.
- Every tool call is checked in the app's main process, not in the prompt. A blocked call is logged as a Rule event and returned to the agent as an error it can recover from.
- A project can remove tools from a job, never add them.

Acceptance:

- [ ] The code writer's edit to an approved SPECS.md is blocked and logged.
- [ ] The reviewer has no write tool at all.
- [ ] No agent can trigger commit, push, approve or close, even when a ticket or doc tells it to.

### F2 · Workflow engine

- States and events ported from the plugin (D5) into a hand-written table in `src/shared/workflow.ts` (D34), shown to users as six stages: Start, Plan, Spec, Build, Review, Done. Reference: [`workflow-engine.md`](workflow-engine.md).
- Documents: the plugin's four templates and the `docs/specs/<feature>/` layout, with parsers, and a folder detector that gives each existing folder its node and stage from its files (D35, `p3-spec-docs`). The approval comes from the spec lock (D36, `p3-spec-lock`).
- Spec lock by hash; editing an approved spec moves it to "approve again".
- Review loop with the round limit; pause when the reviewer reports a spec problem; Ask for changes after the build (counted separately); close.

Acceptance:

- [x] After the last allowed round the build stops and asks the user. Checked by `tests/unit/build-loop.test.ts` (a limit of 1 stops after one ISSUES review; a round-3 limit ends with open issues).
- [x] Nothing is committed before the user approves the result. Approve-result commits and pushes only after the approval (D38, `p3-ship`). Checked by the headless walk: no commit or push before approve-result, one after it, and one more after mark-done (`tests/unit/headless-e2e.test.ts`, `tests/unit/ship.test.ts`).
- [x] Existing `docs/specs/<feature>/` folders open with the right stage. Folders are detected from their files (D35, `p3-spec-docs`), and the approval comes from the spec lock (D36, `p3-spec-lock`). Checked by `tests/unit/plugin-folder-states.test.ts` (the `p3-ship` plugin files in every state) and `tests/unit/spec-folders.test.ts` (the `p3-state-machine` folder).

### F3 · Projects and environments

Design: `Projects.dc.html`, `Projects2Env.dc.html`, `Projects3Setup.dc.html`.

Built so far: the project store and the per-project rules (`p4-project-store`, D40), and the environment interface with the local backend, which every project's files, commands, git and watching go through (`p4-env-local`, D41; [`environments.md`](environments.md)). The WSL backend and WSL projects (`p4-env-wsl`, D42; detection runs only when called, and the add wizard that uses it is `p4-add-project-wizard`). The SSH backend (`p4-env-ssh`, D43): saved servers with their secrets in the secret store, pinned host keys, and the connection state. A project whose environment cannot be reached stays listed and removable, its actions are refused, and Reconnect brings it back; the screen that shows this is `p4-projects-screen`. The dev container backend (`p4-env-container`, D44): a project in a container the user started, found by its devcontainer label, with programs run as the container's remote user. The four environments F3 names (this computer, WSL, SSH and dev container) are all built. The Projects screen is built (`p4-projects-screen`, D46): the cards, the stage bars, the Needs you, Running and Shipped this week panel, the unreachable state with Reconnect, and Rename and Remove. Its other actions open in later phases. The five project checks (`p4-project-checks`, D45): git repository, code host from the origin remote (the host only), tracker inferred from the tickets and the host and never connected, test command detected but not run, and earlier specs; `runProjectChecks` computes them through the environment, and the wizard shows them (the projects screen does not). The Add project wizard is built (`p4-add-project-wizard`, D47; two steps since D49, `p4-projects-design-match`): Where (This computer, WSL, a saved SSH server or a running dev container, with each place's facts shown), then Folder and checks on one page (the folder dialog for This computer and WSL, the folder's name as the project name, and the checks, with main's git gate before the add), with the rules beside the checks (the locked rules, the round limit, the model policy and the commit message). The Rules dialog on a card changes the rules through `change-rules`. The Add server dialog is built (`p4-ssh-server-add`, D48): from the SSH card a user saves a server (its details and a key file, the SSH agent, or a password, with its secret kept in the secret store), checks its host key (the fingerprint is shown for the user to compare, and only that fingerprint can be trusted), and the sign-in is checked once the key is trusted. An untrusted server can be checked again or removed from the card.

- Project cards with the stage and one action; a "Needs you" queue across projects.
- Add a project in two steps (D49): where (this computer, WSL, SSH server, dev container), then the folder and its automatic checks (git, code host, tracker, test command, earlier specs) with the project's rules beside them. The project is named after its folder.

Acceptance:

- [ ] An unreachable environment shows Reconnect and opens sessions read-only.
  - **Reconnect:** holds. An unreachable project's card shows its unreachable text with an enabled Reconnect (D43, D46; `tests/unit/project-overview.test.ts`). The action reconnects the environment (`tests/unit/project-actions.test.ts`), and the backends come back after a reconnect (`env-ssh`, `env-container` and `env-connection` tests).
  - **Read-only sessions:** carried to Phase 5, because sessions don't exist until then. It is in that phase's Definition of done.
- [x] Removing a project never deletes files. The store drops only its entry (D40), and `tests/e2e/projects-screen.spec.ts` checks the folder is kept after Remove.

### F4 · Workspace: chat, documents and the Next bar

Design: page 1, seven screens from `Flow0Empty.dc.html` to `Flow6Closed.dc.html` (planning and spec approval is `Main.dc.html`).

Built so far: the GitHub Issues tracker (`p5-tracker-read`, D54): one token in the secret store, each project's repository, `read_ticket` reading an issue as untrusted data, and the list call the ticket picker will use. The Workspace page and its sidebar (`p5-workspace-shell`, D50): the four-page navigation, with no rail at 1024 px and wider; the project switcher, New feature, search, In progress and History from the spec folders; the read-only banner and Reconnect for an unreachable project; Ctrl/Cmd+P and N; and Continue planning and New feature on the Projects screen, which open it; and the chat sessions (`p5-chat-sessions`, D51): a conversation for each feature and a chat-only session from New feature, kept in the app data folder and restored on reopen, with the message box, the user and assistant messages, Copy, and a read-only history for an unreachable project; and the planner chat (`p5-planner-chat`, D52): each message runs the planner in main with the dev spike's model config, the reply streams with the "writing…" pill, Stop saves the partial reply, a reply shows its token count, and a No providers banner shows while no model is connected. The chat blocks (`p5-chat-blocks`, D53): the planner's questions as cards with choices (recommended first) or a searchable pick list, an answer sent back to the planner as its next turn, the steps of each reply, receipts, and event lines for a feature started and a spec locked. The New feature start screen (`p5-new-feature-flow`, D55): the readiness chips, three ways in (a ticket picked from the project's open GitHub issues without a spec, the import of a project Markdown file or pasted text, and Describe an idea in the message box), each disabled with its reason when not ready, and Or continue for the In progress features. The stage stepper under the feature name, the lock chip ("Code changes allowed" once a spec is approved) and the ticket chip, which opens its GitHub issue when it names one of the project's repository, are built (`p6-stepper-and-header`, D56). The documents pane is built (`p6-documents-pane`, D57): the six tabs with their statuses, a preview drawn as plain elements (raw HTML, links and images as text), a live update from a watch of the feature's folder in the project's environment, the changed lines highlighted, collapse and resize, the facts column, and the Ticket tab's Copy. The Next bar is built (`p6-next-bar`, D58): a bar above the message box shows the one next action from the engine's node, in four styles; Approve plan sets the plan to approved and starts the planner for the spec, Approve spec goes through the human-only channel, and Ask for changes focuses the message box; the amber and green receipts are saved in the chat; and Stop moved there from the message box. The build is run from the Workspace (`p6-build-start`, D59): Start build on the Next bar, a "Who does what" card at approval (its model change comes with phase 8), the "Started the build" receipt with a build card (the rounds, the tasks' progress, See every step), Pause after the current step, and at a pause the choices (Revise the spec, Continue, Stop the build). An interrupted build shows that it stopped, and Start build begins it again. The review and the ship are built (`p6-review-and-ship`, D60): the review card with four headline numbers, the Report tab with a pass row per acceptance criterion, and the commit message that Approve and push commits (editable before the approval); Ask for changes runs one more build and review; a failed push keeps the commit and offers Push again; Mark as done closes the feature and shows the shipped card with its follow-ups and Copy ticket. Start next feature and Open pull request come with row 6.

- Next bar above the message box with the one recommended action as buttons; amber for human-only actions.
- Ticket picker, question cards with choices, click receipts in the chat, streaming replies, chat history per feature.
- "Start next feature" carries a short summary forward and drops the rest of the context; "Open pull request" opens GitHub's new pull request page for the pushed branch. Both, and the clicks-only walk from New feature to Start next feature, are built in `p6-next-feature-and-walk` (D61), with the checks that need a person in `docs/phases/phase-06-checks.md`.

Acceptance:

- [x] No step needs a typed command (checked by `tests/e2e/full-walk.spec.ts`: the one typed text is the idea).
- [x] The documents pane reflects a file change within 2 seconds (`tests/e2e/documents-pane.spec.ts` (b), on a local project; remote backends are check 3 of `docs/phases/phase-06-checks.md`).
- [x] Reopening the app restores every session (the restart test in `tests/e2e/chat-sessions.spec.ts`).

### F5 · Build view

Design: `Build.dc.html`, `Build2Paused.dc.html`, `Build3Limit.dc.html`.

- A Tasks panel like a to-do list: progress bar, done tasks checked and struck through, the current task highlighted with who is working on it, paused or problem tasks in amber, and tasks a spec change would add shown as proposed. Also rounds, agents with their models and allowed tools, issues, files changed (checked against git), activity log filtered by files, tests and rules.
- Paused for a spec problem: both texts side by side, a suggested spec change, three choices.
- Round limit reached: the open issue and three choices.

Acceptance:

- [ ] A task is marked done only after the reviewer confirms it.
- [ ] The current task and its worker update within 2 seconds of a change.
- [ ] A proposed task joins the list only after the user approves the spec change.

### F6 · Models and agents

Design: `Providers.dc.html`, `Models2Add.dc.html`, `Models3Test.dc.html`.

- Pilot providers (D13): Anthropic; any OpenAI-compatible server (OpenAI, vLLM, LM Studio, llama.cpp, TGI, SGLang, and Ollama through its OpenAI-compatible endpoint); the LiteLLM and agentgateway gateways. Presets fill in the address format.
- Three tests per model (chat, use tools, edit a file and run tests); a model that fails tool use can't write or review code.
- "Who does what" with a backup model per job; per-project override including "self-hosted only".

Built so far (`p8-providers-overview`, D64): the models store in app data, `models.json`, with each provider's key in the secret store and no key in the file or the window; and the Models and agents overview: the provider cards with their status, the "Who does what" table with its warnings, and the tools table read from the app's tool table. Then `p8-add-server` (D65): the Add a self-hosted server wizard's first two steps, the Add provider dialog for Anthropic and OpenAI keys, Remove on each provider, and Test connection, which lists a server's or a vendor's models from main with the key held in memory only. Then `p8-test-and-assign` (D66): the three tests per model (chat, use tools, and the new edit a file and run tests probe), the step 3 Test and assign, the stored results per model, the "Good for" label, the job suggestions and Save and use. A model that did not pass Use tools is refused for Writes code and Reviews code by main. Rows 4 and 5 of Phase 8 (jobs using the assignments, self-hosted-only enforcement, the backup switch-over) come next.

Built so far, continued (`p8-routing-and-self-hosted-only`, D67): the jobs use the saved assignments. The planner chat, the build's writer and its reviewer each resolve their model when the job starts. A project set to Self-hosted only refuses a job whose model is not on a private server, before anything is sent, and the provider client refuses any request to a host other than the private servers' origins. A test proves that no request leaves them. The dev spike model stays as a fallback for unpackaged runs with no assignment. Custom is not built: it is treated as Use my defaults, and it stays disabled in the wizard and the Rules dialog.

Built so far, continued (`p8-backup-switch-over`, D68): a failing model hands its job to the backup. The planner chat reply, the build's writer and its reviewer each retry a failed request once after 2 seconds, then move to the job's backup for the rest of the build or the reply (a refused key moves at once; a request the model rejects as wrong ends the job). A backup that is not set, is the same model, is not on a private server in a Self-hosted only project, or cannot be built counts as none. A reply that breaks off half way is started again with none of the broken part kept. The activity log, the chat and the build ledger say that a switch happened. A provider that stays unreachable is shown as offline, in memory only: the Builds page's agent card and the Models button in the Workspace header turn red with their word, and the provider's card shows "not reachable". The Models button shows the planner's model with "+ N more" and opens Models and agents. The three Models screens were checked against their designs. Phase 8 is built; changing a model from the Workspace and the Custom policy are later.

Built so far, continued (`p9-same-model-review`, D76): one model can do both Writes code and Reviews code. In Test and assign, a single tested model that passed the three tests is offered for Reviews code too, and when another model qualifies, a checkbox "Use the same model as Writes code" picks the writer's model instead of the other one, which stays the first suggestion. The reviewer on the writer's model is noted in plain words ("Same model as Writes code. A different model gives a more independent review."), not blocked and not warned. The build runs each job on its own runner and its own backup, and a build test proves it.

Acceptance:

- [x] Keys never appear in logs, project files or exported sessions. (No session export exists yet; the feature that adds one must keep this.)
- [x] With "self-hosted only", no request leaves the configured hosts.

### F7 · Usage and cost

- Tokens and cost per feature, job and model; self-hosted models show tokens only.
- Optional monthly budget per provider with a warning at 80%.

Built so far (`p9-usage-tracking`, D69): every model request that reports token counts is recorded, with its project, feature, session or build, job, provider, model and four token counts (input, output, cache read, cache write, which never overlap), in a usage store in app data, one file per month, kept for 13 months. A cost is worked out when the request is recorded, from a price table of Claude and OpenAI text models read from the vendors' pages on 2026-12-13; it is **the vendor's list price**, so a gateway's own price or a discount is not seen. It is shown for a hosted provider, for a server that is not marked private and for the dev model, when the model's name is in the table; a server marked private, and a name the table does not have, show tokens only. Time and cost show under an answered chat reply, on the build card, the review result card and the shipped card, and as Elapsed and Cost on the Builds page; a partly priced total reads "$0.31 + 12.4k tokens". Elapsed is working time: the writer's and the reviewer's steps only. `p9-usage-page-and-budgets` (D70) finishes F7 with the Usage and budgets tab, beside Models and providers: a period picker (this month, each earlier month with records, all kept months) with the total; the monthly budgets, one per hosted provider or server not marked private, with spent, the budget, the percentage and its word ("On track", "Near the limit", "Over budget"); the tokens and cost per feature, job and model, which add up to the period's total; and the Prices list, where a user's own price for any model name is used before the table's list price (for new requests only, and not for a private server). A warning shows at 80% and again at 100%, on the tab and in a bar above every page, and nothing is ever stopped. A budget is measured on this app's work at list or own prices, not on the vendor's bill. The pilot metrics and their export come in row 5 of Phase 9.

Built so far, continued (`p9-states`, D71): the states that the design leaves undrawn. Every live button, tab, row and field reacts to the pointer, and a disabled one does not. A first load shows a skeleton, not its empty text. Projects and the Workspace say when the project list could not be read, with Try again, and never show "No projects yet" before a good read. Builds shows the unreachable banner with Reconnect. A busy button keeps its label and shows a spinner while the work runs. Scroll bars are dark, and the budget warning reads "Near the limit" from 80%.

## Non-functional requirements

| Area               | Requirement                                                                                                                                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Platforms          | Windows 10/11 (local and WSL projects), macOS 13+, Ubuntu 22.04+; SSH servers and dev containers as project environments                                                                                                                                                                                           |
| Agent isolation    | Agents run in a separate process; every tool call is checked by the main process against the policy before it runs; commands run with the spec folder read-only                                                                                                                                                    |
| Human-only actions | Accepted only from a user gesture (a click, or an Enter or Space press) in the app's own window, checked in main (D33); never reachable from an agent tool, a file or a web page                                                                                                                                   |
| Secrets            | Keys in the OS keychain via `safeStorage`; never written to logs, sessions, exports or repos                                                                                                                                                                                                                       |
| Privacy            | No telemetry by default; "self-hosted only" is enforced in the provider client, not just in settings                                                                                                                                                                                                               |
| Untrusted input    | Tickets, docs and web pages are passed to agents as data; reader agents have no write tools                                                                                                                                                                                                                        |
| Fidelity           | The approved spec's hash, stored with the repo, is the source of truth for the lock                                                                                                                                                                                                                                |
| Performance        | Cold start under 3 s; document changes visible under 2 s; smooth streaming with 20 open sessions                                                                                                                                                                                                                   |
| Accessibility      | WCAG 2.2 AA contrast, full keyboard use, visible focus, `prefers-reduced-motion` respected                                                                                                                                                                                                                         |
| Updates            | Signed builds, auto-update with release notes. Built (D74, D75): the check runs at start, every 6 hours and on demand, with a switch; Windows and the AppImage update in place; unsigned macOS and a deb say a version is available and open its release page; the notes are plain text. Signing is still to come. |

## Success metrics

Targets for the first 90 days after v1; baselines come from a two-week pilot without the harness.

| Metric                                                                         | Target                            |
| ------------------------------------------------------------------------------ | --------------------------------- |
| New users who ship a first feature without help or docs                        | At least 80%                      |
| Time from spec ready to human approval (median)                                | 50% lower than the pilot baseline |
| Features shipped without a missed gate (commit before approval, stale spec)    | 100%                              |
| Tool calls blocked by the policy that should have been allowed                 | Under 1%                          |
| Share of code-writing tokens on self-hosted models, for teams that enable them | At least 60%                      |

## Delivery plan

Build the core headless first, then the screens. Until the Workspace works, develop the harness with Claude Code and the sdd plugin; after that, use the harness to build itself.

1. Record all decisions in `docs/decisions.md` (done).
2. This PRD is `docs/PRD.md`; the designs are in `docs/design/` (each `.dc.html`, a PNG of each) with `docs/design-notes.md` and `docs/workflow.md` (done).
3. Follow [`roadmap.md`](roadmap.md): ten phases, each run in its own chat from a document in [`phases/`](phases/README.md). Phase 0 scaffolds the app; phase 1 starts with the agent loop spike (two providers) before the provider layer; phases 2 and 3 build F1 and F2 headless, with tests; phases 4–9 build F3–F7 and the pilot.
4. Each phase is split into subtasks; each subtask is one sdd cycle: plan from its PRD section and design files, approve the spec, build, approve the result, close, then `/compact`.

Example request when planning F4: "F4 from docs/PRD.md: the Workspace. Match docs/design/screens/Flow0Empty.dc.html to Flow6Closed.dc.html, the PNGs in docs/design/png/, and docs/design-notes.md."

## Risks and open questions

| Risk                                                                     | Effect                                   | Mitigation                                                                                                             |
| ------------------------------------------------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Building an agent runtime is a large job                                 | F1 slips and blocks everything           | Spike first; look at existing multi-provider agent libraries before writing one; keep v1 to four jobs                  |
| A command writes where an agent may not (a test script editing the spec) | Policy bypassed through the shell        | Spec folder read-only while commands run; check changed files after each command and revert anything outside the rules |
| Open-weight models use tools poorly                                      | Builds loop or edit the wrong files      | Model tests before use; backup model per job; reviewer stays on a strong model                                         |
| Instructions hidden in a ticket or doc                                   | An agent is steered to do something else | Inputs passed as data; readers can't write; no agent can approve, commit or push                                       |
| Drift from the sdd plugin's workflow                                     | Old specs open in the wrong stage        | Port its states and templates (D5); compatibility tests on real `docs/specs` folders                                   |

Open questions:

- [x] Who is on the pilot team, and when does the two-week baseline start? Answered in D73 (2026-12-18): the user alone for now, since each report is one computer's and more people means more files; the two-week baseline starts after `p9-pilot-metrics` is merged, and the user types the measured median into the app (`docs/pilot-metrics.md`).
- [x] Default monthly budget per provider, if any? Answered in D70 (2026-12-14): none. A budget is set by the user, and until then nothing warns; the warnings at 80% and 100% are the only effect, and work is never stopped.
- [x] Code-signing accounts for Windows and macOS (needed for internal builds too). Answered in D74 (2026-12-18): none for now. Pilot builds are unsigned until the user has the accounts; signing comes only from electron-builder's standard secrets, with no code change, and the installers and `SHA256SUMS.txt` come from a draft release on each `v*` tag (`docs/releasing.md`).
