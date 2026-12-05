# Plan: p5-tracker-read: read-only GitHub Issues tracker

Ticket: (none: planned from a chat description, Phase 5 row 5)
Status: approved
Date: 2026-12-04

## Objective

Connect the first tracker, read only. The app keeps one GitHub token in the OS secret store, and each project names the GitHub repository whose issues it reads. Main lists the open issues assigned to the user, for the ticket picker in row 6, and reads one issue. That read is the real `TicketSource` behind the planner's `read_ticket` tool and replaces today's "no tracker is configured" source. Ticket text stays untrusted data, and the token never leaves main. Recorded as D54.

## Scope

- **In:**
  - **The token.** One app-wide GitHub token, stored in the secret store (`safeStorage`) under the name `github`.
    - Saving it checks it against GitHub's user endpoint. A bad token is refused and not stored. A good one is stored, and the dialog shows "Connected as <login>".
    - Replace and Remove are in the same dialog. Remove deletes the app's token, which affects every project, so the dialog says so.
  - **The Connect tracker dialog.**
    - **From the project card:** opened from a new **Tracker…** item in the card's "…" menu. It sets the project's repository and adds, replaces or removes the token.
    - **From the add-project wizard:** its **Connect tracker** button is enabled. Before the project exists, the dialog sets only the token, and the repository defaults from the origin.
    - **Main window only:** every call is a user gesture in the main window, like the other project settings (D3, D46).
  - **The repository.**
    - **The default:** owner/name from a `github.com` origin remote, read through the project's environment when the dialog opens or a call needs it.
    - **The override:** the user can type another owner/name, which is saved as an optional field on the project in `projects.json`. Clearing the field goes back to the origin default.
  - **The list call:** a main-window `tracker.listIssues(projectId)` IPC call.
    - It returns the open issues assigned to the token's login in the project's repository, newest updated first, at most 50, with pull requests left out.
    - Each item has its number, title, labels and updated time. The body and the token are never in it.
    - It has no cache: each call goes to GitHub.
  - **The read.**
    - A GitHub `TicketSource` for the project, wired into the chat run's tool runner in place of `defaultTicketSource`.
    - Ids are `123` or `#123`, always in the project's repository. Anything else is refused with a fixed reason.
    - The frame carries the title, state, labels, URL and body. The body is cut at 20,000 characters with a note before framing, and the frame keeps its own 64 KB cap and its escaping.
  - **The gate:** `read_ticket` stays checked by the gate, with no change to which jobs have it.
  - **The project check "Tracker."** It passes as "Tracker: GitHub Issues" with "Connected to owner/name" when the token and the project's repository are both set. It makes no network call. Otherwise it warns as today, with the fix "Connect it from the project's menu".
  - **Errors.** A fixed plain-language text for each case:
    - no token;
    - bad or expired token;
    - no access to the repository, or the repository not found;
    - issue not found;
    - rate limit;
    - offline or no answer (with a timeout);
    - an unexpected answer.

    No text, log line or result contains the token, a header or a response body.
  - **The test address.** An unpackaged run reads `HARNESS_GITHUB_API_URL`, so unit and e2e tests use a local fake HTTP server. A packaged app ignores it and always uses `https://api.github.com`.
  - **Docs:** D54; `CHANGELOG.md` under `## [Unreleased]`; `CLAUDE.md` (D1–D54, the tracker files in the workflow-engine item); `README.md`; PRD F4 (built so far) and the D8 note; `docs/workflow-engine.md` (a Tracker section); design-notes (the Connect tracker dialog and the kept difference "Connect tracker stays disabled", which is now removed); `docs/agent-jobs.md` if it names the read_ticket source; the phase doc and the progress file's follow-ups.
- **Out:**
  - Jira, GitLab and GitHub Enterprise Server;
  - the start screen and the ticket picker UI (row 6, `p5-new-feature-flow`), which uses this row's list call;
  - the Models and settings page (phase 8);
  - any write to the tracker: child tickets and status moves come in v1.1 (D8);
  - a per-project token;
  - caching the list;
  - filtering out issues that already have a spec (row 6's picker decides that).

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Where the token is entered | A Connect tracker dialog, from the wizard's Connect tracker button and a new Tracker… item in the project card's menu | A temporary GitHub section on the Models page; dev-only `pnpm secrets:set github` |
| Token scope | One token for the app, the `github` entry | One token per project |
| How a project names its repository | The github.com origin by default, with an optional typed owner/name override saved on the project | Origin only; typed field only |
| Ticket id format | `123` or `#123`, always in the project's repository | Also `owner/name#123` for any repository the token can read |
| List cache | None: every list call goes to GitHub | In memory for 2 minutes |
| Limits | At most 50 issues (the pick card's limit), newest updated first, no pull requests; body cut at 20,000 characters before the frame | 100 issues and the body up to the 64 KB frame cap |
| Token check | Checked on save against GitHub's user endpoint; a bad one is not stored; the login is kept for "assigned to me" | Saved without a check |
| Hosts | github.com only (api.github.com) | GitHub Enterprise from the origin's host |
| List call to the renderer | Add the main-window `tracker.listIssues` IPC call now, tested end to end | A main-only function, with the channel added in row 6 |
| Tracker project check | Shows connected (no network) when the token and the repository are set | Leave it inferred and always warning |
| Slug and branch (default) | `p5-tracker-read`, on `feature/p5-tracker-read` from `main` | none |
| Test address (default) | `HARNESS_GITHUB_API_URL`, read only in an unpackaged run, so tests use a local fake server | none |

## Approach

1. **Shared contract**, in a new file `src/shared/tracker.ts`:
   - the repository parser and checker (owner/name), and the origin-to-repo mapping for `github.com` (https and ssh forms), building on `parseOrigin` in `src/shared/project-checks.ts`;
   - the ticket id parser (`123` / `#123`);
   - the fixed error texts;
   - the list item and the status view types (connected, login, repo, and its source: origin or set);
   - the limits.
2. **The GitHub client:** a new file, `src/main/tracker/github.ts`.
   - **Requests.** It uses the global `fetch` in main only, with a timeout, these headers (`Authorization: Bearer`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version`), and the injected base address.
   - **The three calls:** `GET /user`, `GET /repos/{o}/{r}/issues?state=open&assignee=<login>&sort=updated&per_page=50` (dropping items that have `pull_request`), and `GET /repos/{o}/{r}/issues/{n}`, refused when the item is a pull request.
   - **Results.** It maps status codes to the fixed texts: 401 is a bad token, 403 or 429 with rate-limit headers is the rate limit, 403 or 404 on the repo is no access, and 404 on an issue is not found. It parses defensively and never echoes a body.
3. **The tracker service:** `src/main/tracker/service.ts`.
   - It reads the `github` secret only when it needs it, so the value is registered with the redactor.
   - It keeps the login in memory after a check, with the login stored next to nothing else. If no login is known, `GET /user` runs before the list.
   - It resolves a project's repository: the override first, else its origin through the project's environment, never a local fallback (D41).
   - It makes the per-project `TicketSource`, and extends `frameTicket` in `src/main/tools/read-ticket.ts` with the state, labels and URL lines (still escaped).
4. **The project store:** an optional `tracker: { repo?: string }` on `Project`, with `setTrackerRepo(id, repo|null)` validated by the shared checker. Old files load unchanged.
5. **Main wiring** in `src/main/index.ts` and `src/main/projects/`:
   - the IPC channels `tracker.status(projectId?)`, `tracker.saveToken(token)`, `tracker.removeToken()`, `tracker.setRepo(projectId, repo|null)` and `tracker.listIssues(projectId)`, all main window only, in the bridge and preload;
   - the token goes renderer → main once, on save, and is never returned;
   - the chat run's tool runner (`src/main/chat/runs.ts` → `job-runner.ts` → `makeToolRunner`'s `ticketSource`) gets the project's source;
   - `trackerCheck` in `src/main/projects/checks.ts` gets a connected input.
6. **The renderer.** `TrackerDialog` in `src/renderer/projects/`:
   - **The token field:** a password input; after saving, only "Connected as <login>" is shown.
   - **The repository field:** shows the origin default as its placeholder.
   - **The buttons:** Save, Replace, Remove, and the remove notice.
   - **Where it opens:** the Tracker… item in `ProjectMenu.tsx`, and the wizard button in `add/FolderStep.tsx`.

   It uses tokens only, real form elements and the focus ring.
7. **Tests.**
   - **The fake server:** a new `tests/support/fake-github-server.ts`, a local HTTP server with scripted answers.
   - **Unit tests:** the parsers, the client's status mapping and no-echo, the service and its source, the frame, the store field, the check and env-boundary.
   - **e2e:** connect with a good and a bad token, set the repository, list through the IPC call, the planner's `read_ticket` reading an issue through the chat with the fake SSE server, and Remove.
8. **Docs**, as in Scope.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| `read_ticket` already runs through a pluggable `TicketSource` with the default "not configured" source, and frames ticket text as untrusted | `src/main/tools/read-ticket.ts:14-27`, `makeReadTicket`, `frameTicket` |
| The agent host takes an optional `ticketSource`, but the chat run's job runner does not pass one today | `src/main/agent/host.ts:79,150`; `src/main/workflow/job-runner.ts:128-133` |
| The frame's cap is 64 KB | `src/shared/agent-protocol.ts:20` (`MAX_TOOL_OUTPUT_LENGTH = 65_536`) |
| The secret store holds named entries encrypted with safeStorage and registers read values with the redactor | `src/main/secrets/store.ts:36-45` |
| A project has no tracker field yet; the store has per-field setters like `setRules` | `src/main/projects/store.ts:43-50,73-90` |
| The project check infers "GitHub Issues" from a GitHub origin and always warns "not connected" | `src/main/projects/checks.ts:36-38,165-175`; `src/shared/project-checks.ts:115-124` |
| The wizard has a disabled Connect tracker button, and the design draws it enabled with "connect later from the project's settings" | `src/renderer/projects/add/FolderStep.tsx:173`; `docs/design/screens/Projects3Setup.dc.html`; `docs/design-notes.md` (Kept differences, "Connect tracker stays disabled") |
| The project card's menu holds the project's settings items | `src/renderer/projects/ProjectMenu.tsx`, with `RulesDialog.tsx` and `RenameDialog.tsx` |
| The main window's sender check exists for gesture-only calls | `src/main/index.ts:98` (`isTrustedSender`) |
| Tests already use local fake servers, never the real network | `tests/support/fake-sse-server.ts` |
| The pick card's list limit is 50 | D53 (`ask_user` kind `pick`, up to 50 items) |

## Risks

- **The token in a log or an error.** A thrown fetch error or a GitHub error body could carry it. Mitigation: fixed texts only; the redactor registers the value on read; and a unit test sends a token through every error path and asserts it is absent from results and logs.
- **The origin through a remote environment.** The repo default needs the origin through WSL, SSH or a container. An unreachable project gives the "unreachable" text, not a local fallback; unit tests cover this with the fake transports.
- **Rate-limit detection.** GitHub signals it with 403 or 429 plus headers. The fake server scripts both forms.
- **The e2e chat path.** The planner calling `read_ticket` needs a scripted SSE turn that calls the tool; the existing chat fixtures show the pattern.
- **The scope.** It is wider than a typical row: a dialog, five channels, a client, a service and a store field. If the build grows, the dialog's wizard entry is the first thing to drop to row 6.

## Open questions

None.
