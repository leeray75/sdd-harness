---
status: approved
ticket:
---

# p5-tracker-read

## Problem

The planner's `read_ticket` tool is an interface only. Its default `TicketSource` answers "no tracker is configured", so planning from a ticket is not possible. Nothing in the app stores a tracker token, names a project's issue repository, or lists the issues a user could start from, which the ticket picker in row 6 needs. The add-project wizard's Connect tracker button is disabled, and the project check "Tracker" always warns "not connected".

## Goals

- **G1:** The user connects GitHub Issues once: a token kept in the OS secret store, checked on save, and replaced or removed in the app.
- **G2:** Each project reads one repository: by default its github.com origin, or an owner/name the user sets.
- **G3:** Main lists the open issues assigned to the user in that repository, through one main-window IPC call that row 6's picker will use.
- **G4:** The planner's `read_ticket` reads one issue of the project's repository as untrusted, capped data.
- **G5:** The token and the ticket text cannot leak: the network is called from main only, and the errors are fixed texts.

## Non-goals

- Jira, GitLab, GitHub Enterprise Server or any other tracker.
- Any write to a tracker: child tickets and status moves come in v1.1 (D8).
- The start screen and the ticket picker UI (row 6, `p5-new-feature-flow`).
- The Models and settings page (phase 8).
- A token per project.
- A cache of the issue list.
- Filtering out issues that already have a spec.
- Reading another repository than the project's own.

## Design

### 1. D54: the GitHub Issues tracker, read only

Record D54 in `docs/decisions.md`:

- **Outcome:**
  - one app-wide GitHub token, stored as the secret `github` and checked on save against `GET /user`;
  - each project's repository: its github.com origin by default, with an optional saved override;
  - a main-window list call (at most 50 open issues assigned to the token's login, with no pull requests and no cache);
  - a per-project GitHub `TicketSource` behind `read_ticket`, with ids `123` or `#123` in the project's repository only and the body cut at 20,000 characters;
  - github.com only, with the test address in `HARNESS_GITHUB_API_URL` for unpackaged runs;
  - the Connect tracker dialog from the project menu and the wizard;
  - the Tracker check shows connected with no network call.
- **Why:**
  - Reading is the planning value (D8).
  - One token matches one account.
  - The project's own repository keeps a ticket's text from pointing the planner at other repositories.
  - Row 6 gets its list call ready to use.
- **Alternatives not taken:**
  - a temporary settings section, or a dev-only `secrets:set` entry;
  - a token per project;
  - origin only, or a typed field only;
  - `owner/name#123` ids;
  - a 2-minute cache;
  - 100 issues with the body up to the frame cap;
  - saving without a check;
  - Enterprise hosts;
  - a main-only list function;
  - leaving the check inferred.
- **Not in this decision:** writes, other trackers, the picker UI, the Models page, and spec-aware filtering.
- **Amends:** D45's tracker check, which is no longer "always warn" once connected.

### 2. Shared contract: `src/shared/tracker.ts` (new)

- **The limits.**

  | Name | Value | What it limits |
  | --- | --- | --- |
  | `MAX_ISSUES` | 50 | The open issues one list returns |
  | `MAX_BODY_CHARS` | 20,000 | The issue body, before the frame |
  | `MAX_TOKEN_LENGTH` | 255 | The token's length |
  | `REQUEST_TIMEOUT_MS` | 15,000 | One request |

- **`parseRepo(text)`.**
  - **Accepts:** `owner/name` after trimming. The owner is 1–39 characters of letters, digits and `-`. The name is 1–100 characters of letters, digits, `.`, `_` and `-`, and is not `.` or `..`.
  - **Returns:** `{ owner, name }` or null.
- **`repoFromOrigin(url)`.** Returns owner/name for a github.com origin in https or ssh form (`https://github.com/o/n(.git)`, `git@github.com:o/n(.git)`, `ssh://git@github.com/o/n(.git)`), or null for any other host or shape. It never returns user info or a token from the URL.
- **`parseTicketId(text)`.** Accepts `123` or `#123` after trimming: a positive integer below 2^31 with no leading zero. Returns the number or null.
- **`TRACKER_TEXTS`.** The fixed texts. None contains a token, a header, a URL or a body.

  | Key | Text |
  | --- | --- |
  | `noToken` | GitHub is not connected. Add a token from the project's menu. |
  | `badToken` | GitHub did not accept the token. Replace it from the project's menu. |
  | `noRepo` | This project has no GitHub repository. Set one from the project's menu. |
  | `noAccess` | The repository was not found, or the token can't read it. |
  | `notFound` | There is no issue with this number in the project's repository. |
  | `isPullRequest` | This number is a pull request, not an issue. |
  | `rateLimited` | GitHub's rate limit was reached. Try again in a few minutes. |
  | `offline` | GitHub could not be reached. Check the connection and try again. |
  | `unexpected` | GitHub sent an answer the app could not read. |
  | `badId` | A ticket id is an issue number, such as 123 or #123. |
  | `badRepoText` | A repository is written as owner/name. |
  | `badTokenText` | The token must be 1 to 255 characters with no spaces or line breaks. |
  | `unreachable` | The project's environment can't be reached. |
  | `removeNotice` | Removing the token disconnects GitHub for every project. |

- **The types.**
  - `TrackerStatus`: `{ connected: boolean; login: string | null; repo: string | null; repoSource: 'set' | 'origin' | null; originRepo: string | null }`.
  - `IssueListItem`: `{ number: number; title: string; labels: string[]; updatedAt: string }`. Titles are cut to 512 characters and labels to 20 of at most 50 characters each.
  - `TrackerResult<T>`: `{ ok: true; value: T } | { ok: false; reason: string }`, where `reason` is always one of `TRACKER_TEXTS`.

### 3. The GitHub client: `src/main/tracker/github.ts` (new)

- **`createGithubClient({ baseUrl, fetch, timeoutMs })`.** It uses the injected `fetch` (the global `fetch` in the app) and runs in main only.
- **The headers:** `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28` and `User-Agent: sdd-harness`. It sends no other header.
- **The calls:**
  - `user(token)` → `GET /user` → the login;
  - `listAssigned(token, repo, login)` → `GET /repos/{o}/{r}/issues?state=open&assignee={login}&sort=updated&direction=desc&per_page=50` → the items, dropping any with a `pull_request` key, at most `MAX_ISSUES`;
  - `issue(token, repo, number)` → `GET /repos/{o}/{r}/issues/{n}` → `{ title, body, state, labels, url }` (`html_url`), and `isPullRequest` when the item has `pull_request`.
- **Path parts** are URL-encoded, and the login comes from GitHub, not from the user.
- **Mapping the answer to a text:**

  | Answer | Text |
  | --- | --- |
  | A fetch error, a timeout or an abort | `offline` |
  | 401 | `badToken` |
  | Any 429, or a 403 with `x-ratelimit-remaining: 0` or a `retry-after` header | `rateLimited` |
  | Any other 403, or a 404 on the repository or list | `noAccess` |
  | A 404 on an issue | `notFound` |
  | A JSON answer that fails the defensive parse, or any other status | `unexpected` |

- **The parse:** every field is type-checked, a null body becomes `''`, and each label is the label's `name`.
- **No echo:** the response body, the status text and the error message are never put in a result, a thrown error or a log line.
- **The base address.** `resolveGithubBaseUrl(env, isPackaged)` returns `HARNESS_GITHUB_API_URL` when the app is unpackaged and the value is an absolute `http:` or `https:` URL. Otherwise it returns `https://api.github.com`.

### 4. The tracker service: `src/main/tracker/service.ts` (new)

- **`createTrackerService({ secrets, client, projects, envFor, logger })`.** `envFor` gives a project's environment, the one the registry routes to (D41, D43).
- **The token:** it is read from the secret store (`github`) each time it is needed. Reading registers it with the redactor, and it is never kept in any other field.
- **The login:** it is held in memory after a successful `user()` call, and cleared on save and remove. When it is unknown, `listIssues` calls `user()` first.
- **The calls:**
  - **`status(projectId?)`:** the token present, the login (checked with `user()` only if unknown and a token is present; a failure leaves `connected: false` with no throw), and the project's repo and its source.
  - **`saveToken(token)`:**
    - checks the shape (`badTokenText`);
    - calls `user(token)`, and on failure returns its text and stores nothing;
    - on success, saves the secret and keeps the login;
    - a weak or missing secret backend gives the store's refusal as `TRACKER_TEXTS.unexpected` with nothing written. A failed or missing `safeStorage` refusal is logged by kind only.
  - **`removeToken()`:** deletes the `github` entry and clears the login.
  - **`setRepo(projectId, text | null)`:** null or blank clears the override; any other text must pass `parseRepo`, and is saved through the project store.
  - **`repoOf(project)`:**
    - the override when it is set;
    - otherwise `repoFromOrigin` of the origin, read through the project's environment (`env.git.originUrl`);
    - an unreachable environment gives `unreachable`, and there is never a local fallback;
    - no origin repo gives `noRepo`.
  - **`listIssues(projectId)`:** the token, then the repo, then the login, then `listAssigned`.
  - **`ticketSource(projectId)`:** a `TicketSource` whose `read(id)` parses the id (`badId`), resolves the repo, calls `issue()`, and refuses a pull request. It returns `{ ok: true, title, body, state, labels, url }` with the body cut to `MAX_BODY_CHARS` plus the line `[issue body cut at 20,000 characters]`.
- **The log:** log lines name the call and the outcome key only, never the repo text, issue text, login, token or URL.

### 5. `read_ticket` and the frame: `src/main/tools/read-ticket.ts`

- **`TicketReadResult`'s success** gains optional `state`, `labels` and `url` fields. The type check still requires the title and body strings, and ignores an extra field that is malformed.
- **`frameTicket(title, body, meta?)`** adds the lines `State: <state>`, `Labels: <a, b>` and `URL: <url>` after the title, when they are given. Each is a single line, escaped like the title and cut to 512 characters. The URL is kept only if it starts with `https://github.com/`. The 64 KB cap and the escaping are unchanged.
- **`defaultTicketSource`** stays for jobs and runs with no project. Its reason text is unchanged.
- **The wiring.** `AppJobRunnerOptions` and the job runner options gain an optional `ticketSource`, passed to `makeToolRunner`. The chat run (`src/main/chat/runs.ts`) passes `trackerService.ticketSource(projectId)`. The gate, the job tool sets and the tool spec are unchanged, and `read_ticket` stays checked before it runs.

### 6. The project store and the check

- **The store.** `Project` gains an optional `tracker?: { repo: string }`.
  - `load` keeps a valid one and drops a bad one, logged by kind.
  - `setTrackerRepo(id, repo | null)` writes through the same atomic save as `setRules`, and refuses a repo that fails `parseRepo` with `badRepoText`.
  - The file version stays 1.
- **The check.** `trackerCheck` in `src/main/projects/checks.ts` takes a `tracker` input: a token present, and the project's override or its origin repo.
  - **Connected** (a token is stored and a repo is known): `pass`, with the title "Tracker: GitHub Issues", the detail "Connected to <owner/name>" and no fix.
  - **Otherwise:** as today (`warn`), with the fix text "Connect it from the project's menu".
  - It makes no network call. The checks are shown only in the add-project wizard, which runs before the project exists, so there it uses the origin repo and the token's presence (revision 1).

### 7. IPC and main wiring

- **The channels.** They are added to `src/shared/bridge.ts` and `src/preload/index.ts` as `tracker.*`. Each handler checks `isTrustedSender` (main window only) and validates its input, and answers a non-main sender with a fixed refusal and no effect.

  | Channel | Name | Returns |
  | --- | --- | --- |
  | `trackerStatus` | `tracker.status(projectId?)` | `TrackerStatus` |
  | `trackerSaveToken` | `tracker.saveToken(token)` | `TrackerResult<{ login }>` |
  | `trackerRemoveToken` | `tracker.removeToken()` | `TrackerResult<null>` |
  | `trackerSetRepo` | `tracker.setRepo(projectId, repo \| null)` | `TrackerResult<TrackerStatus>`; also pushes `projectsChanged` |
  | `trackerListIssues` | `tracker.listIssues(projectId)` | `TrackerResult<IssueListItem[]>` |

- **The token:** it crosses renderer → main once, in `saveToken`. No channel returns it, no push carries it, and `projectsChanged` never includes it.
- **`src/main/index.ts`** builds the service with the app's secret store, the client from `resolveGithubBaseUrl`, the project store and the registry's environments. It passes the service to the chat runs and the project checks.

### 8. The renderer: the Connect tracker dialog

- **`src/renderer/projects/TrackerDialog.tsx`** (new). A modal, like `RulesDialog`, titled "Connect GitHub Issues".
  - **Token, when not connected:** a `password` input labelled "GitHub token" (personal access token with read access to issues), with Save.
  - **Token, when connected:** the line "Connected as <login>", with Replace (which shows the input again) and Remove. Remove first shows `removeNotice` and a Remove token / Cancel pair.
  - **Repository** (project mode only): a text input labelled "Repository (owner/name)", whose placeholder is the origin repo, or "owner/name" when there is none. A muted line says "From the origin remote" or "Set for this project". Save repository sets it; an empty field goes back to the origin.
  - **Errors:** each shows as the fixed text in an inline `role="alert"` line.
  - **Plain text:** the login and the repo render as plain text.
  - **The modes:** the dialog has a project mode and a token-only mode.
- **Where it opens.**
  - **`ProjectMenu.tsx`:** a new item, **Tracker…**, between Rules… and Rename, which opens the dialog for that project. It is disabled for an unreachable project, with its reason (D43).
  - **`add/FolderStep.tsx`:** Connect tracker is enabled, and opens the dialog in token-only mode. On close, the wizard's checks run again.
- **Design:** tokens only, real `button`, `input` and `label` elements, the focus ring, and Escape to close.

### 9. Tests

- **`tests/support/fake-github-server.ts`** (new): a local HTTP server on `127.0.0.1` with scripted routes. It records each request's path and query, and whether an `Authorization` header was present, never its value. It can script 200, 401, 403 with the rate-limit headers, 429, 404, a pull request item, a null body, a malformed JSON answer and a hang.
- **Unit tests:**
  - `parseRepo`, `repoFromOrigin` (https, ssh, other hosts, a token in the URL) and `parseTicketId`;
  - the client's status mapping, the headers, the query, pull request filtering and the 50 cap, the timeout as `offline`, and no echo;
  - the service: save, check, remove, status, the repo resolution order, unreachable and no origin, and the source's cut body and pull-request refusal;
  - **a leak test:** a known token sent through every error path is absent from every result and log line;
  - the frame's new lines, escaping and the URL rule;
  - the store field (load, drop bad, set, clear) and the check (connected, warn);
  - `resolveGithubBaseUrl` (packaged ignores the variable);
  - `env-boundary` still holds.
- **e2e:** `tests/e2e/tracker.spec.ts`, with the fake GitHub server and `HARNESS_GITHUB_API_URL` only, never the real network.
  - **Scenario 1:** from the project menu, open Tracker…, save a bad token (refused, nothing stored), then a good one ("Connected as <login>"), then set the repository. The scenario ends when the repository is saved (revision 1: the Projects screen draws no checks).
  - **Scenario 2:** `tracker.listIssues` from the main window returns the scripted assigned issues, with no pull requests.
  - **Scenario 3:** a planner chat turn, from the fake SSE server, calls `read_ticket` with `#7`. The tool result holds the framed issue, and the step shows.
  - **Scenario 4:** Remove the token with its notice; the check warns again, and a list call returns `noToken`.
  - **Scenario 5:** the wizard's Connect tracker opens the dialog in token-only mode.

### 10. Docs (in the build, on the feature branch)

- `docs/decisions.md`: D54, and the note on D45's tracker check.
- `CHANGELOG.md`: an entry under `## [Unreleased]`.
- `CLAUDE.md`:
  - D1–D54;
  - the tracker files (`src/shared/tracker.ts`, `src/main/tracker/`) in the read-before-planning item on `docs/workflow-engine.md`;
  - `HARNESS_GITHUB_API_URL` noted beside `HARNESS_USER_DATA`.
- `README.md`: the status and the decisions range.
- `docs/PRD.md`: F4 built so far, and the D8 note (reading built for GitHub Issues).
- `docs/workflow-engine.md`: a "Tracker" section covering the token, the repo resolution, the calls, the texts, the source and the IPC.
- `docs/design-notes.md`: the Connect tracker dialog. Remove the kept difference "Connect tracker stays disabled", and change the Next bar line if it still says the tracker is not connected.
- `docs/agent-jobs.md`: the `read_ticket` source, if it is described there.
- The phase doc if stale, and `docs/phases/phase-05-progress.md`'s D54 line and follow-ups.

## Acceptance criteria

- **AC1:** D54 is recorded in `docs/decisions.md` with the outcome, why, the alternatives not taken and what it leaves out.
- **AC2:** A token is saved only after GitHub accepts it.
  - A bad token is refused with `badToken` and nothing is stored.
  - A good one is stored only as the `github` secret, and the dialog shows "Connected as <login>".
  - Replace and Remove work, and Remove shows its notice first.
- **AC3:** No result, IPC answer, push, log line, session, file other than the secret store, or error text contains the token. The unit leak test and a review of each channel confirm it.
- **AC4:** A project's repository is its override when set, else the github.com origin read through the project's environment. An unreachable project gives `unreachable` and no local fallback; a project with neither gives `noRepo`. The override is saved in `projects.json` (still version 1), and clearing it returns to the origin.
- **AC5:** `tracker.listIssues` returns at most 50 open issues assigned to the token's login, newest updated first, with no pull requests and no body. It is answered only for the main window, and nothing is cached.
- **AC6:** The planner's `read_ticket` reads `123` or `#123` from the project's repository only.
  - The result is the untrusted frame with the title, state, labels, URL and body, with the body cut at 20,000 characters with its note.
  - Other id shapes give `badId`, and a pull request gives `isPullRequest`.
  - The gate still checks the call, and the job tool sets are unchanged.
- **AC7:** Each failure gives its fixed text from `TRACKER_TEXTS`: no token, bad token, no repo, no access, not found, pull request, rate limit (any 429, or a 403 with the rate-limit headers), offline or timeout, and unexpected answer. None of them contains a body, a header, a URL or the token.
- **AC8:** The project check "Tracker" passes with "Connected to <owner/name>" when a token and a repository are known, and warns as before otherwise. It makes no network call. The check is shown in the add-project wizard, where it reads the origin and the token; unit tests cover the connected pass.
- **AC9:** The Connect tracker dialog opens from the project menu's Tracker… item, which is disabled for an unreachable project, and from the wizard's enabled Connect tracker button, which opens it in token-only mode. It uses tokens only, real form elements and the focus ring, and Escape closes it.
- **AC10:** Network calls are made from main only. `HARNESS_GITHUB_API_URL` is read only in an unpackaged run, and no unit or e2e test reaches the real GitHub API.
- **AC11:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass, and `env-boundary` holds.
- **AC12:** Every doc of Design §10 is updated in the same change.

## Open questions

- **Revision 1 (2026-12-04): the Tracker check in Scenario 1.**
  - **The problem:** the project checks are drawn only in the add-project wizard, so "the Projects screen's Tracker check reads connected" had nothing to assert.
  - **Decided:**
    - Scenario 1 ends when the repository is saved.
    - AC8 names the wizard as where the check shows.
    - The connected pass is unit-tested.
  - **Not taken:**
    - passing a project id to the checks call;
    - a Tracker line on the Projects card.
- **Revision 1 (2026-12-04): a bare 429.** Any 429 maps to `rateLimited`, as does a 403 with the rate-limit headers. Not taken: a bare 429 as `unexpected`.
