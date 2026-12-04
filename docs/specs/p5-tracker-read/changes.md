# Changes: p5-tracker-read

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/tracker.ts | created | The shared contract: limits, parseRepo, repoFromOrigin, parseTicketId, TRACKER_TEXTS and the result types (D54). | T1 |
| tests/unit/tracker-shared.test.ts | created | Unit tests for the shared contract: parsers, origin forms, token-in-URL refusal, fixed texts and limits. | T1 |
| src/main/tracker/github.ts | created | The GitHub client: user, listAssigned and issue calls, headers, status-to-text mapping, defensive parse, and resolveGithubBaseUrl (D54). | T2 |
| tests/support/fake-github-server.ts | created | Local scripted GitHub API fake on 127.0.0.1 that records method, path, query and whether Authorization was present. | T2 |
| tests/unit/tracker-github.test.ts | created | Client tests: status mapping, headers, query, PR filter, 50 cap, cuts, timeout as offline, no-echo leak test, base URL rule. | T2 |
| src/main/projects/store.ts | edited | Optional tracker.repo on Project; load keeps a valid one and drops a bad one (logged by kind); setTrackerRepo through the same atomic save; copies carry it (D54). | T3 |
| src/main/tracker/service.ts | created | The tracker service: token save, check and remove, status, repo resolution through the environment, setRepo, listIssues and the ticket source with the body cut (D54). | T3 |
| tests/unit/tracker-service.test.ts | created | Service tests: token shape and checks, status and repo order, unreachable with no fallback, listIssues, ticket source, and the leak test. | T3 |
| tests/unit/tracker-store.test.ts | created | Store tests: setTrackerRepo, clear, refusal, load keeps or drops the field, and copies. | T3 |
| src/main/tools/read-ticket.ts | edited | The frame gains State, Labels and URL lines after the title (escaped, cut at 512, URL only from github.com); TicketReadResult gains optional state, labels and url; malformed metadata is ignored (D54). | T4 |
| src/main/workflow/job-runner.ts | edited | JobRunnerOptions gains an optional ticketSource, passed to makeToolRunner (D54). | T4 |
| src/main/workflow/app-runner.ts | edited | AppJobRunnerOptions gains an optional ticketSource, passed to the job runner (D54). | T4 |
| src/main/chat/runs.ts | edited | ChatRunsOptions gains an optional ticketSourceOf; each planner run passes its project's source to the runner (D54). | T4 |
| tests/unit/read-ticket-meta.test.ts | created | Tests for the frame's metadata lines, escaping, the URL rule, malformed fields, the output cap, and the tool runner's source. | T4 |
| tests/unit/chat-runs.test.ts | edited | Two planner-chat tests: read_ticket uses the project source with framed metadata, and the default says no tracker is configured. | T4 |
| src/main/projects/checks.ts | edited | The tracker check takes a tracker input: a stored token and the saved or origin repository gives "Connected to owner/name" (ok, no network call); otherwise the warning with the fix "Connect it from the project's menu" (D54). | T5 |
| src/main/tracker/calls.ts | created | The five tracker IPC handlers: the main-window check first, the request shape checked, a fixed refusal for other senders, and projectsChanged after a repository change (D54). | T5 |
| src/shared/bridge.ts | edited | Five tracker channels in IPC_CHANNELS and the tracker member of HarnessBridge (D54). | T5 |
| src/preload/index.ts | edited | The tracker member of the exposed bridge, passing each request to its channel (D54). | T5 |
| src/main/index.ts | edited | Builds the tracker service (app secret store, GitHub client from resolveGithubBaseUrl, the project lookup, the registry's environments), registers the five handlers, passes each project's ticket source to the chat runs, and gives the wizard's checks the token presence (D54). | T5 |
| tests/unit/tracker-calls.test.ts | created | Handler tests: refusals for other senders with no service call, the token given once, the repo and list shape checks, and the projectsChanged push only on success. | T5 |
| tests/unit/project-checks.test.ts | edited | The tracker fix text is now "Connect it from the project's menu"; new tests for the connected pass, the saved repo, and the warnings (D54). | T5 |
| tests/unit/bridge.test.ts | edited | The exposed member list now includes tracker. | T5 |
| src/renderer/projects/TrackerDialog.tsx | created | The Connect GitHub Issues dialog in project mode (token and repository) and token-only mode (wizard): saves, replaces and removes the token with its notice, sets or clears the repository, shows fixed texts in alerts (D54). | T6 |
| src/renderer/projects/TrackerDialog.css | created | Token-only layout for the dialog's sections (D54). | T6 |
| src/renderer/projects/Dialog.css | edited | Adds the shared dialog__hint class, a muted line in tokens (D54). | T6 |
| src/renderer/projects/ProjectMenu.tsx | edited | Adds the Tracker… item between Rules… and Rename, disabled for an unreachable project with its reason (D54). | T6 |
| src/renderer/projects/view.ts | edited | Adds trackerRule, the Tracker… item's enabled state and reason (D54). | T6 |
| src/renderer/projects/ProjectCard.tsx | edited | Opens TrackerDialog in project mode from the menu's Tracker… item (D54). | T6 |
| src/renderer/projects/add/FolderStep.tsx | edited | Connect tracker is enabled and calls onConnectTracker (D54). | T6 |
| src/renderer/projects/add/AddProjectWizard.tsx | edited | Opens TrackerDialog in token-only mode from the wizard, and runs the checks again when it closes (D54). | T6 |
| tests/e2e/tracker.spec.ts | created | Five e2e scenarios of Design §9 on the fake GitHub and model servers only: Tracker… with a refused then accepted token and the repository, listIssues, the planner's read_ticket, Remove with its notice, and the wizard's token-only dialog. Also saves screenshots to test-results/tracker/ (T6 check). | T7 |
| tests/fixtures/chat/read-ticket.sse | created | Fake model reply: one read_ticket call with id #7, used by the planner e2e scenario. | T7 |
| docs/decisions.md | edited | Adds D54 (outcome, why, alternatives not taken, what it leaves out, the amendment) and the amendment note on D45's Tracker check. | T8 |
| CHANGELOG.md | edited | An Unreleased entry for the GitHub Issues tracker. | T8 |
| CLAUDE.md | edited | D1–D54; the Tracker section of docs/workflow-engine.md in the reading list; HARNESS_GITHUB_API_URL beside HARNESS_USER_DATA. | T8 |
| README.md | edited | The status line now names p5-tracker-read (D54), and the decisions range is D1–D54. | T8 |
| docs/PRD.md | edited | F4 built-so-far names the tracker; the D8 note says reading for GitHub Issues is built (D54). | T8 |
| docs/workflow-engine.md | edited | A new Tracker section: the client, the token and repository, the calls and source, the IPC and the check (D54). Revision 1: the 429 mapping now reads "any 429, or a 403 with a rate-limit header". | T8, revision 1 |
| docs/design-notes.md | edited | The kept difference "Connect tracker stays disabled" becomes the Connect GitHub Issues dialog note; the Next bar line no longer says the tracker is not connected. | T8 |
| docs/agent-jobs.md | edited | The read_ticket source in the planner chat is the project's GitHub Issues source (D54). | T8 |
| docs/phases/phase-05-progress.md | edited | The D54 line in Decisions added, and a follow-up for row 6's picker and the wizard-only Tracker check. | T8 |
| tests/e2e/smoke.spec.ts | edited | The pinned list of the bridge's members now includes tracker (the new member of D54). | T9 |
| docs/specs/p5-tracker-read/tasks.md | edited | Ticked each task T1 to T9 after its check passed. | T1 to T9 |
