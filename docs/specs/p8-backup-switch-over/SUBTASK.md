# A failing model hands its job to the backup, and the app says so

**Parent:** none: no parent chosen
**Spec:** docs/specs/p8-backup-switch-over/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p8-backup-switch-over

## Context

"Who does what" keeps a backup model for each job, but nothing uses it. When a provider fails, the chat reply or the build ends with an error, and the app does not show that the provider is offline. This work moves a failing job to its backup after one retry, says so in the activity log or the chat, and shows the offline state in red.

## Required work

- T1 Routing resolves the backup
- T2 The restart event
- T3 The switch and the offline record
- T4 The chat and the build use it
- T5 Saying so
- T6 The no-leak test
- T7 The window
- T8 The e2e
- T9 The design check
- T10 Docs
- T11 Final checks

## Acceptance criteria

- **AC1:** Routing unit tests cover G1: a usable backup is returned for each of the three jobs; it is null when unset, the same as the main model, removed, with an unreadable key, or refused by the factory; under Self-hosted only a backup that is not on a private server is null and its adapter is never built; a refused main model is still refused; the dev fallback has no backup.
- **AC2:** Failover unit tests cover every row of G2's table, with the injected wait: one retry, then the switch; the model name each request uses; staying switched; no backup; a failing backup; a blocked request; and Stop during the wait.
- **AC3:** Loop, runner and chat-run unit tests cover G3: after a reply breaks off half way, the result, the live text and the saved reply hold only the new reply and the earlier ones, and no tool call runs twice.
- **AC4:** The offline record is unit-tested for each way it is set and cleared in G4, for the kinds that do not set it, and for the push on a change only.
- **AC5:** The activity log, the chat line and the ledger are unit-tested for G5: the texts for all four causes, reading them back, refusing a bad record, and reading a session file and a ledger from before this work.
- **AC6:** The no-leak test is extended. In a Self-hosted only project, with the main private server failing and a hosted backup saved, no request leaves the private servers. With a second private server as the backup, the job finishes on it.
- **AC7:** Render and derivation unit tests cover G6 and G7: the agent card, the Models button (one model, several, none, offline) and the provider card, each red state with its word. The colours are dark theme tokens only, and the button meets WCAG 2.2 AA (a real `button`, a name, a visible focus).
- **AC8:** An e2e with two fake servers on 127.0.0.1, closed in `finally`:
  - the main one fails and the backup answers: the planner's reply arrives, the chat shows the switch line, and the Models button is red and opens Models and agents;
  - the main one breaks off half way: the reply shows no text from the broken part;
  - the main one works again: the next reply comes from it, and the red state is gone.

  The smoke e2e, the models e2e and the workspace e2e also pass. The local runs are reported.

- **AC9:** A build-level test drives a whole build with a writer whose main model fails part way. The build finishes on the backup, the activity log has the line, and the ledger names the backup in use. The reviewer stays on its own main model.
- **AC10:** G8's comparison is done, and `docs/design-notes.md` has its result for each of the three screens.
- **AC11:** D68 is in `docs/decisions.md`, `CHANGELOG.md` has its entry under `## [Unreleased]`, and every doc in G9 is updated in the same change.
- **AC12:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Out of scope

- Changing a model from the Workspace, and the Custom model policy.
- Checking servers in the background.
- A backup for Reads big files, or for the dev model.
- A new time limit for a server that accepts a request and never answers.
- Refusing a reviewer whose backup is the writer's model. It stays allowed, as today.
- Any change to the format of `models.json`.

## Links

- Plan: docs/specs/p8-backup-switch-over/PLAN.md
- Spec and tasks: docs/specs/p8-backup-switch-over/SPECS.md, docs/specs/p8-backup-switch-over/tasks.md
