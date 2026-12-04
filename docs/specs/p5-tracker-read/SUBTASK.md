# Read-only GitHub Issues tracker: token, project repository, assigned issues, and the real read_ticket source

**Parent:** none: no parent chosen
**Spec:** docs/specs/p5-tracker-read/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p5-tracker-read

## Context

The planner's `read_ticket` tool has only a "no tracker is configured" source today. This work connects GitHub Issues, read only:

- **the token:** one app-wide GitHub token in the OS secret store, checked on save;
- **the repository:** each project's repository, its github.com origin by default or one the user sets;
- **the list:** a main-window call that lists the open issues assigned to the user, for row 6's ticket picker;
- **the read:** a per-project source that reads one issue (`123` or `#123`) as untrusted, capped data.

The token never leaves main, and every error is a fixed plain-language text (D54).

## Required work

- T1 Shared contract.
- T2 GitHub client and fake server.
- T3 Store field and service.
- T4 read_ticket, the frame and the chat wiring.
- T5 Check, IPC and main wiring.
- T6 Renderer.
- T7 e2e.
- T8 Docs.
- T9 Full check.

## Acceptance criteria

- **AC1:** D54 is recorded in `docs/decisions.md` with the outcome, why, the alternatives not taken and what it leaves out.
- **AC2:** A token is saved only after GitHub accepts it. A bad token is refused and nothing is stored. A good one is kept only as the `github` secret, and the dialog shows "Connected as <login>". Replace and Remove work, and Remove shows its notice first.
- **AC3:** No result, IPC answer, push, log line, session, file other than the secret store, or error text contains the token.
- **AC4:** A project's repository is its override when set, else the github.com origin read through its environment. An unreachable project gives `unreachable`, and one with neither gives `noRepo`. The override is saved in `projects.json` (version 1).
- **AC5:** `tracker.listIssues` returns at most 50 open issues assigned to the user, newest updated first, with no pull requests and no body. It answers the main window only, and nothing is cached.
- **AC6:** `read_ticket` reads `123` or `#123` from the project's repository only. The result is the untrusted frame with the title, state, labels, URL and body, with the body cut at 20,000 characters. A bad id or a pull request is refused, and the gate still checks the call.
- **AC7:** Each failure (no token, bad token, no repo, no access, not found, pull request, rate limit, offline or timeout, unexpected) gives its fixed text, with no body, header, URL or token in it.
- **AC8:** The project check "Tracker" passes with "Connected to <owner/name>" when connected, with no network call, and warns as before otherwise.
- **AC9:** The Connect tracker dialog opens from the project menu's Tracker… item (disabled when unreachable) and the wizard's Connect tracker button (token-only mode). It uses tokens only, real form elements and the focus ring.
- **AC10:** Network calls are made from main only. `HARNESS_GITHUB_API_URL` is read only in unpackaged runs, and no test reaches the real GitHub API.
- **AC11:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass, and `env-boundary` holds.
- **AC12:** Every doc of Design §10 is updated in the same change.

## Out of scope

- Jira, GitLab and GitHub Enterprise Server.
- Any write to a tracker (v1.1, D8).
- The start screen and the ticket picker UI (row 6, `p5-new-feature-flow`).
- The Models and settings page (phase 8).
- A per-project token, a list cache, and filtering out issues that already have a spec.

## Links

- Plan: docs/specs/p5-tracker-read/PLAN.md
- Spec and tasks: docs/specs/p5-tracker-read/SPECS.md, docs/specs/p5-tracker-read/tasks.md
