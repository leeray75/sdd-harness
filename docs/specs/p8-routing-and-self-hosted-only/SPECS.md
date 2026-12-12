---
status: approved
ticket:
---

# p8-routing-and-self-hosted-only: jobs use the saved models, and self-hosted only is enforced

## Problem

Rows 1 to 3 of Phase 8 built the models store (D64), the Add a server wizard (D65), and the probes and the saved "Who does what" assignments (D66). No job reads those assignments yet.

The planner chat and the build still use the dev spike model. `resolveChatModel` (`src/main/chat/model.ts`, D52) resolves it once at app start, and a packaged app has no model at all. The build gives that one model to both the writer and the reviewer (`src/main/workflow/build-calls.ts`).

Projects already carry a model policy (`src/shared/project-rules.ts`: Use my defaults, Self-hosted only, Custom), and servers carry a private flag. Nothing enforces either, so a project set to Self-hosted only can still send code to a hosted vendor. The PRD needs "self-hosted only" enforced in the provider client, with no request leaving the configured hosts.

This is Phase 8, row 4. The backup switch-over and the provider offline state are row 5.

## Goals

- **G1: Routing per job, resolved at each start.** A new module, `src/main/models/routing.ts`, resolves a job's model when the job starts. It does not resolve once at app start.
  - **The jobs:**
    - the planner chat uses the `planner` assignment (Plans and chats);
    - the build's writer uses `writer` (Writes code);
    - the build's reviewer uses `reviewer` (Reviews code).
  - **The inputs:** the store's providers and assignments, the project's model policy, read live from the registry, the stored key (`provider-<id>`, read in main), and the dev fallback (G2).
  - **The build.** It uses the saved provider's config (`configOfStored`, D65/D66; moved to a module both the calls and routing can import) and its key, through `createProvider`. The key is held in memory only and never logged.
  - **The result** is `{ ok: true, provider, model, providerId, source }`, or a refusal with one fixed reason:
    - no assignment and no fallback: the existing no-model reason, `CHAT_RUN_REASONS.noModel`;
    - the assigned provider is gone, or the factory refuses it: a new fixed reason, "The model for this job can't be reached. Check it in Models and agents.";
    - the policy refuses it: G3's reason.
  - **Backups are not used.** That is row 5.
  - **The Custom policy** is not selectable (G7). A project file that holds `custom` is treated as Use my defaults by routing, and a unit test covers it.
- **G2: The dev fallback.**
  - **When it applies.** In an unpackaged run, a job with no assignment (a null model slot) uses the dev spike model. Main resolves that model once at start, as today: `resolveChatModel` is kept and renamed to the dev fallback.
  - **Packaged apps** never have a fallback.
  - **No other fallback.** A job whose assignment can't be built does not fall back; it is refused. So a saved choice is never silently replaced.
  - **Its source** is `dev`.
- **G3: Self-hosted only, at the start.** When the project's policy is `self-hosted-only`, routing refuses the job unless the provider is a server whose private flag is on. That covers a hosted vendor, a server that isn't private, and the dev fallback.
  - **The refusal** is one fixed text, shared with the window: "This project is set to self-hosted only, and the model for this job isn't on a private server. Mark the server private or choose another model in Models and agents."
  - **Nothing is sent and nothing is written** for a refused start, as for the existing no-model refusals: the chat's message is not saved, and the build doesn't start.
- **G4: Self-hosted only, in the provider client.** For a project whose policy is `self-hosted-only`, the adapter is built with a guarded fetch: `createHostGuard(allowed, fetch)` in `src/main/models/host-guard.ts`, passed through `FactoryOptions.fetch`.
  - **The allowed hosts** are the origins (scheme, host and port) of the addresses of every server marked private, worked out when the job starts. A pure helper in `src/shared/` derives them.
  - **Every request is checked before it is sent.** Its URL is read whether the request is a string, a URL or a `Request`. A request whose origin isn't in the set is refused with an error whose message is one fixed text, "Self-hosted only: a request to a host outside the private servers was blocked.", and the real fetch is never called. The message never holds the address.
  - **Redirects aren't followed.** The guard calls the real fetch with `redirect: 'error'`.
  - **The second check.** The guard applies even when G3 already allowed the job, so a wrong G3 check still cannot send a request off the allowed hosts.
  - **Recording.** A blocked request is recorded as a network rule event (D30) on the job's rule log, with no address in it.
  - **Use my defaults** builds the adapter with no guard.
- **G5: The planner chat and the build use routing.**
  - **The chat.** `createChatRuns` (`src/main/chat/runs.ts`) takes a resolver `(projectId, job) => Promise<ResolvedModel | refusal>` in place of one model. Each start, Approve plan's run and the revise run call it. A refusal returns its reason in the place the no-model refusal is returned today, with nothing written.
  - **The build.** `createBuildCalls` (`build-calls.ts`) resolves the writer and the reviewer separately. Either refusal refuses the start with that reason, and nothing starts.
  - **One runner per job.** The runner factory (`app-runner.ts`, `job-runner.ts`) takes a provider and model for each job, so the writer's turns go to the writer's model and the reviewer's turns to the reviewer's.
  - **The ledger and the build card** name each job's own model (`models: { writer, reviewer }`).
  - **Index wiring.** `src/main/index.ts` drops the single `chatModel` for jobs and wires the resolver.
- **G6: The model state the window reads.** The model state call (`sessionsModelState`) takes an optional project id and returns:
  - `connected`, which is true when a planner model is available app-wide: a `planner` assignment whose provider is saved, or the dev fallback;
  - for a given project, `source`: `defaults`, `self-hosted-only` or `dev` (the planner's, or `defaults` when no job resolves);
  - for a given project, a row per job (`planner`, `writer`, `reviewer`), with the model id or null, and the fixed refusal text or null.

  The state call works out these rows with the same rules as routing (G1 to G3). It reads the store and the rules, and builds no adapter and reads no key. The call checks the sender as the other calls do. It returns no address, no header and no key.
- **G7: The window.**
  - **The No providers banner** (`NoProvidersBanner.tsx`) shows while `connected` is false. App reads the state again on `harness:models-changed` and on the projects change push, so the banner appears and disappears without a restart.
  - **The New feature screen's model chip** (`start-flow.ts`) uses the project's planner row: "Model ready" when it has a model, else its refusal or the no-model text.
  - **The message box** uses the project's planner row: sending is disabled with the row's refusal text when there is no planner model.
  - **The Builds page and the start** use the writer and reviewer rows in place of the app-wide flag.
  - **The Workspace's Who does what card** (`WhoDoesWhatCard.tsx`) shows each job's own model, or its refusal text in the row:
    - its subtitle is "from your defaults", "self-hosted only" or "from the app's dev model", by `source`;
    - Change stays disabled, with the reason "Change models in Models and agents";
    - Reads big files shows "Not used yet".
  - **The Custom option** in the add-project wizard and the Rules dialog stays disabled with its reason.
- **G8: Docs and D67.** D67 in `docs/decisions.md` records:
  - routing at each start;
  - the dev fallback and its limits;
  - the two self-hosted-only checks, the allowed origins, and the guard's fixed text and its redirect rule;
  - the model state call's shape;
  - that Custom is treated as defaults until it is built.

  Also:
  - `CHANGELOG.md` gets an entry under `## [Unreleased]`;
  - `CLAUDE.md` adds this work to the Models part of the reading list;
  - `docs/PRD.md` F6 "built so far";
  - `docs/workflow-engine.md` where it describes the chat model and the build's model;
  - `docs/design-notes.md`: the Who does what card's kept differences and the banner's live behaviour;
  - the phase doc;
  - the progress file's follow-ups: Custom left for later, and the row-4 notes.

## Non-goals

- The Custom model policy (a project picking its own model per job).
- Backup models, the switch-over when a provider fails, and the provider offline state (row 5).
- The Change button's model picker.
- Routing for Reads big files: no job runs it yet.
- Applying the policy to the Models page's own calls (Test connection, list models, the probes): they are not project jobs.
- Any change to the store's file format.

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

## Open questions

- None. Settled in the plan (2026-12-11): Custom stays disabled; a non-private model under Self-hosted only is refused, never replaced; the dev spike stays as an unpackaged fallback; the window is updated in this row.
