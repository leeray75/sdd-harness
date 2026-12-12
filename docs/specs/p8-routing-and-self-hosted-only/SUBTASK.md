# Jobs use the saved models, and self-hosted only is enforced (p8-routing-and-self-hosted-only)

**Parent:** none: no parent chosen
**Spec:** docs/specs/p8-routing-and-self-hosted-only/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main; feature branch feature/p8-routing-and-self-hosted-only

## Context

No job reads the saved "Who does what" assignments yet:
- The planner chat and the build still use the dev spike model, resolved once at app start (D52).
- The build gives that one model to both the writer and the reviewer.

Projects have a "Self-hosted only" policy and servers have a private flag, but nothing enforces them, so code could still go to a hosted vendor.

This work:
- resolves each job's model from the saved assignments when the job starts;
- refuses non-private models for self-hosted-only projects;
- guards the provider client so that no request leaves the private servers' hosts.

The window then shows each project's own models.

## Required work

- T1 The host guard and the allowed origins.
- T2 Routing.
- T3 The chat runs use routing.
- T4 The build uses routing.
- T5 The no-leak test.
- T6 The model state call and the wiring.
- T7 The window.
- T8 The e2e.
- T9 Docs.
- T10 Final checks.

## Acceptance criteria

- **AC1:** Routing is unit-tested. With a fake store, rules and key reader, it resolves:
  - the planner, writer and reviewer from their own assignments;
  - the dev fallback for a null slot in an unpackaged run, and none in a packaged run;
  - the no-model refusal with no assignment and no fallback;
  - the can't-be-reached refusal for a removed provider or a factory refusal, with no fallback taken;
  - `custom` as defaults.
- **AC2:** With Self-hosted only, routing refuses a hosted vendor, a non-private server and the dev fallback with G3's fixed text, and allows a private server. A unit test shows the refused start builds no adapter, so no fetch is made.
- **AC3:** The host guard is unit-tested:
  - a string, a URL and a `Request` to an allowed origin reach the real fetch, with `redirect: 'error'`;
  - a request to another origin (another host, another port, another scheme) is refused with the fixed text, and the real fetch is not called;
  - the error message holds no address;
  - the allowed set is the private servers' origins, and a non-private server's origin is not in it.
- **AC4:** The no-leak test, `tests/unit/self-hosted-only.test.ts`. A Self-hosted only project with a private server (a fake fetch on its origin) and a hosted provider and a non-private server also saved. A planner run and a build (writer and reviewer) are driven through routing and the guard. Every request the fake fetch saw went to the private server's origin. A job assigned to the hosted provider is refused before any request. A forced request to another host through the guarded adapter is refused and never reaches the fake fetch.
- **AC5:** The chat runs and the build calls are unit-tested with the resolver:
  - each refusal (no model, can't be reached, self-hosted only) returns its text and writes nothing;
  - the writer's and the reviewer's turns go to their own models;
  - the ledger names both models;
  - a rules change between two starts changes the second start's result.
- **AC6:** The model state call is unit-tested for G6:
  - the `connected` flag with and without a planner assignment and the fallback;
  - the per-project rows and source for each policy;
  - an untrusted sender is refused;
  - the result holds no address, header or key.
- **AC7:** The window is unit-tested:
  - the banner shows and hides as the state changes after the push;
  - the chip and the message box use the project's planner row;
  - the Who does what card shows each job's model or refusal, the subtitle per source, the disabled Change with its new reason, and Reads big files as "Not used yet".

  The card uses dark theme tokens only and meets WCAG 2.2 AA.
- **AC8:** The e2e. The existing e2e specs that use the spike model pass unchanged. A new e2e (in `tests/e2e/models.spec.ts` or its own spec) seeds `models.json` and a project:
  - set to Self-hosted only, with the planner assigned to a non-private server, sending a chat message is refused with G3's text;
  - after the server is marked private, the planner replies from a fake server on 127.0.0.1.

  The fake server is closed in `finally`. The smoke e2e is run if a bridge member changes. The local runs are reported.
- **AC9:** D67 is in `docs/decisions.md`. `CHANGELOG.md` has an entry under `## [Unreleased]`. The docs named in G8 are updated in the same change, including the progress file's follow-ups.
- **AC10:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Out of scope

- The Custom model policy (a project picking its own model per job).
- Backup models, the switch-over when a provider fails, and the provider offline state (row 5).
- The Change button's model picker.
- Routing for Reads big files: no job runs it yet.
- Applying the policy to the Models page's own calls (Test connection, list models, the probes): they are not project jobs.
- Any change to the store's file format.

## Links

- Plan: docs/specs/p8-routing-and-self-hosted-only/PLAN.md
- Spec and tasks: docs/specs/p8-routing-and-self-hosted-only/SPECS.md, docs/specs/p8-routing-and-self-hosted-only/tasks.md
