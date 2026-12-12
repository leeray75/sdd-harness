# Plan: Routing and self-hosted only (p8-routing-and-self-hosted-only)

Ticket: (none, vibe planning)
Status: approved
Date: 2026-12-11

## Objective

This is Phase 8, row 4 (F6). Rows 1 to 3 built the models store, the Add a server wizard, the probes and the saved "Who does what" assignments. Nothing uses those assignments yet. The planner chat and the build jobs still use the dev spike model, which main resolves once at start (`resolveChatModel`, D52), and the build gives the same model to the writer and the reviewer.

This work makes the jobs use the saved assignments, and makes a project's "Self-hosted only" policy real. The policy is checked when a job starts, and it is enforced again in the provider client that main builds, so no request can leave the configured hosts. A test proves that. The window then shows the models the project actually gets.

## Scope

- **In:**
  - **Routing in main.** A job's model is resolved from the store each time a job starts, not once at app start:
    - the planner chat uses the Plans and chats assignment;
    - the build's writer uses Writes code, and its reviewer uses Reviews code.

    The resolver builds the adapter in memory with the stored key, as row 3's probes do (`configOfStored` and `buildStored` in `src/main/models/calls.ts`). A job with no assignment, or with an assignment whose provider is gone or refused by the factory, gets no model, and the start is refused with the existing no-model reason. The ledger and the build card name the writer's and reviewer's own models.
  - **The dev fallback.** In an unpackaged run, a job with no assignment falls back to the dev spike model, as today. A packaged app never uses it. The existing e2e specs keep their spike setup.
  - **Self-hosted only, at the start.** For a project whose model policy is Self-hosted only, a job is refused, and nothing is sent, when its assigned model's provider is not a server marked private. That covers a hosted vendor, a server without the private flag, and the dev spike fallback. The refusal is one fixed text that says the model isn't on a private server.
  - **Self-hosted only, in the provider client.** For such a project, the adapter is built with a guarded fetch. The allowed hosts are the origins of the addresses of the servers marked private. A request to any other origin is refused before it is sent, and the refusal names no address. This second check holds even if the first one is wrong. A unit test drives a planner run and a build through the guard with a fake fetch, and proves every request went to an allowed origin and that a request to another host is refused without being sent.
  - **The policy is read live.** A change of the project's rules (the human-only rules change, D47) applies to the next job start. Use my defaults applies the saved assignments with no host check.
  - **The window.**
    - **The model state call** takes the project. It reports whether that project has a planner model, and the model's name.
    - **The No providers banner** shows while no planner model is available at all: no assignment and no dev fallback. It follows the store live through `harness:models-changed`, instead of being read once at start.
    - **The Model ready chip** follows the project's state.
    - **The Workspace's Who does what card** shows each job's own model. Its subtitle names the source: "from your defaults" or "self-hosted only". A job refused by the policy shows the refusal text in its row. Change stays disabled, with its reason reworded to point to Models and agents.
  - **A decision, D67,** records the routing, the dev fallback, the two self-hosted-only checks and the allowed hosts.
  - **Docs:** `CHANGELOG.md` under `## [Unreleased]`; `CLAUDE.md` (the Models part of the reading list); `docs/PRD.md` (F6 "built so far"); `docs/workflow-engine.md` and `docs/design-notes.md` where they describe the dev model and the card; the phase doc and the progress file's follow-ups.
- **Out:**
  - The Custom model policy (each project picking its own model per job). It stays disabled with its reason and goes to the follow-ups.
  - The Reads big files job: nothing runs it yet, so it has no routing.
  - Backup models and the switch-over when a provider fails, and the provider offline state (row 5).
  - The Change button's model picker.
  - The Models page's own calls (Test connection, the probes): they are not project jobs, so the policy does not apply to them.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Build the Custom model policy in this row? | Keep Custom disabled; build Use my defaults and Self-hosted only | Build Custom too (a per-project Who does what, with a store field, a picker and tests) |
| Self-hosted only, but the assigned model is not on a private server | Refuse the job with a fixed reason, and also refuse any request to another host in the provider client | Automatically use another tested model on a private server |
| A job with no saved assignment | Unpackaged runs fall back to the dev spike model; packaged apps never do; Self-hosted only refuses it | Remove the spike for jobs, and seed `models.json` in every e2e that chats or builds |
| Update the window in this row? | Yes: the banner, the chip and the Who does what card read the store live | Main side only, with the window left for row 5 |
| Feature slug and branch (default) | `p8-routing-and-self-hosted-only` on `feature/p8-routing-and-self-hosted-only` from `main` | — |
| When the model is resolved (default) | At each job start, from the store and the project's rules | Once at app start, as D52 does now |
| Which hosts are "configured" (default) | The origins of the addresses of the servers marked private | Any localhost or private-network address |
| The banner's scope (default) | App-wide: no planner model at all. The chip, the card and the refusals are per project. | A banner per project |

## Approach

1. **Resolver (main, pure core).** A new `src/main/models/routing.ts` (or `src/main/chat/model.ts` grown into it) takes the store's providers and assignments, the project's model policy, the stored key reader, the dev fallback and the job, and returns the adapter and model name, or a fixed refusal. A pure helper in `src/shared/` derives the allowed origins and the policy check, so the window and main share the texts.
2. **Guarded fetch.** A wrapper around `fetch` that checks the request's origin against the allowed set before calling the real fetch, passed through the factory's existing `fetch` option (`FactoryOptions.fetch` in `src/agent/provider/factory.ts`). Unit tests cover allowed, refused, redirects off the allowed hosts (refused), and that the refusal text holds no address.
3. **Chat runs.** `createChatRuns` takes a resolver per project and job instead of one model (`src/main/chat/runs.ts`). The no-model refusals stay, and the policy refusal is added.
4. **Build calls.** `createBuildCalls` resolves the writer and the reviewer separately (`src/main/workflow/build-calls.ts`). The ledger's models line gets both names. The runner factory (`app-runner.ts`) takes a model per job.
5. **Wiring in `src/main/index.ts`.** The model state call takes the project, and the banner's state is pushed on `harness:models-changed`.
6. **Window.** `App.tsx`, `NoProvidersBanner.tsx`, the header chip, and `WhoDoesWhatCard.tsx`, with its texts.
7. **Tests.** Unit tests for the resolver, the guard and the two job paths. The e2e keeps the spike paths and adds one walk: a project set to Self-hosted only with a non-private assignment is refused with the fixed text, and with a private server it runs against a fake server on 127.0.0.1. The smoke e2e is run if the bridge changes.
8. **Docs and D67.**

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The chat model is resolved once at start from the spike config | `src/main/index.ts:1064` calls `resolveChatModel`; `src/main/chat/model.ts` |
| The build gives one model to the writer and the reviewer | `src/main/workflow/build-calls.ts:276-289` (`models: { writer: model.model, reviewer: model.model }`) |
| Projects already have a model policy with Self-hosted only | `src/shared/project-rules.ts:9` (`MODEL_POLICIES = ['defaults', 'self-hosted-only', 'custom']`) |
| Servers have a private flag that means "self-hosted only may use it" | `src/main/models/store.ts:203`, wizard text at `src/renderer/models/AddServerWizard.tsx:431` |
| A saved provider can be built in memory with its key | `configOfStored` and `buildStored` in `src/main/models/calls.ts:299-338` |
| The factory accepts an injected fetch | `FactoryOptions.fetch` in `src/agent/provider/factory.ts` |
| The window already gets a push when the store changes | `EVENT_CHANNELS.modelsChanged` in `src/shared/bridge.ts:248`, `src/preload/index.ts:321` |
| The model state call is app-wide today | `src/main/index.ts:722-726` (`sessionsModelState` returns one `{ configured, model }`) |
| Many e2e specs use the spike model | `grep -l HARNESS_SPIKE tests/e2e` lists 10 specs |
| The next decision number is D67 | the last heading in `docs/decisions.md` is D66 |

## Risks

- **The adapters may fetch more than one host.** A redirect or a second endpoint could escape the check. The guard checks every request, redirects are refused, and a test covers it.
- **Model state becoming per project touches the chat send path and many renderer tests.** The typecheck and the existing unit tests will show where.
- **Resolving at each start adds a keychain read per job.** It is cheap, but it must stay in main and never reach a log.
- **The e2e suites assume one global model.** The dev fallback keeps them as they are. Only the new walk seeds `models.json`.

## Open questions

None.
