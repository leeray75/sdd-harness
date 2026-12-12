# Changes: p8-routing-and-self-hosted-only

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/self-hosted-only.ts | created | The fixed refusal texts, originOf, privateOrigins, isPrivateProvider and routingPolicyOf (custom reads as defaults). Shared by main and the window. | T1 |
| src/main/models/host-guard.ts | created | createHostGuard: checks each request's origin before the real fetch, calls it with redirect error, refuses with the fixed text and reports a block. | T1 |
| tests/unit/host-guard.test.ts | created | Unit tests for AC3: allowed string, URL and Request; refused host, port and scheme; no address in the refusal; the allowed set. | T1 |
| src/main/policy/rule-event.ts | edited | Adds the blocked network level, the job type JobId and the model_request tool to NetworkEvent, and makeBlockedRequestEvent (a blocked model request, D67). | T2 |
| src/main/models/stored-config.ts | created | configOfStored moved out of calls.ts so routing and the calls share it. | T2 |
| src/main/models/calls.ts | edited | Imports configOfStored from stored-config.ts instead of defining it. | T2 |
| src/main/chat/model.ts | edited | resolveChatModel renamed to resolveDevModel (DevModel, DevModelInput): the dev fallback, resolved once. | T2 |
| tests/unit/chat-model.test.ts | edited | Follows the rename to resolveDevModel and DevModelInput. | T2 |
| src/main/models/routing.ts | created | planRoute (pure plan per job), createModelRouter.resolve (saved assignment, dev fallback, can't-be-reached and self-hosted-only refusals, host guard for self-hosted-only), and the pure state derivation plannerConnected and projectModelState for G6. | T2, T6 |
| tests/unit/routing.test.ts | created | Unit tests for AC1 and AC2: each job's own model, dev fallback, refusals, custom as defaults, Self-hosted only refusals, no adapter built on refusal, guard and blocked log, rules change between starts. | T2 |
| src/main/chat/runs.ts | edited | createChatRuns takes a resolver (ChatModelResolver) instead of one model. start, answer, approvePlan, revise and startFrom resolve the planner first and write nothing on a refusal; a new preflight gives the send path the same check; a session being resolved counts as running. | T3 |
| tests/unit/chat-runs.test.ts | edited | The harness passes a resolver; start is awaited, since it now resolves the model first. | T3 |
| tests/unit/chat-runs-start.test.ts | edited | The harness passes a resolver; the start is awaited. | T3 |
| tests/unit/chat-runs-routing.test.ts | created | AC5 chat part: the resolver is asked for the planner; each refusal returns its text and writes nothing; a refused new feature start writes no session; a rules change between two starts changes the second. | T3 |
| src/main/workflow/build-calls.ts | edited | createBuildCalls takes a resolver; Start build resolves the writer and the reviewer separately (either refusal refuses the start); each job gets its own runner with its own model; the ledger names both models. | T4 |
| tests/unit/build-calls.test.ts | edited | The harness passes a resolver; new AC5 build tests: either refusal starts nothing, and the writer and reviewer run on their own models with both named in the ledger. | T4 |
| tests/unit/self-hosted-only.test.ts | created | AC4 no-leak test: a planner run and a build through routing and the guard with a fake fetch; every request to the private origin; a hosted or non-private assignment refused before any request; a forced request to another host refused. Checked once by hand: with the guard's check disabled, the forced-request test fails. | T5 |
| src/main/models/state-call.ts | created | createModelStateCall: the model state call (G6), with the sender check, reading the store and the policies through routing's pure plan. No adapter, no key. | T6 |
| tests/unit/model-state.test.ts | created | AC6 unit tests: connected with and without the planner assignment and the dev model; rows and source per policy; unknown project; untrusted sender refused and nothing read; no address, header or key in the result. | T6 |
| src/shared/chat-run.ts | edited | ModelState becomes { connected, project } with ProjectModelState and JobModelRow (G6). | T6 |
| src/shared/bridge.ts | edited | The modelState call takes the project (string or null). | T6 |
| src/preload/index.ts | edited | modelState sends { project } to the main process. | T6 |
| src/main/index.ts | edited | Resolves the dev model once; creates the model router for the jobs and the model state call; the chat runs, the send path (preflight), the build and the state handler use them. | T6 |
| src/shared/model-view.ts | created | The window's derivations: rowOf and jobRowOf, bannerShown, modelReasonOf, startReasonOf, chipModelText, modelCellOf, the Who does what texts and SOURCE_SUBTITLE (G7). | T7 |
| src/shared/start-flow.ts | edited | readinessOf takes the planner's refusal (modelReason) instead of a flag; the chip shows it, or Model ready. | T7 |
| tests/unit/start-flow.test.ts | edited | Follows the modelReason input; adds the chip and card test for a planner refusal. | T7 |
| src/renderer/workspace/StartScreen.tsx | edited | Takes modelReason (the planner's start reason) in place of noModel. | T7 |
| src/renderer/workspace/MessageBox.tsx | edited | Takes noModelReason; the box is disabled with the planner row's refusal as its reason. | T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Takes the model state and reports the project in view (onProjectChange); the planner row decides the start, the message box and the next bar. | T7 |
| src/renderer/workspace/ChatView.tsx | edited | The build cards take the project's model rows (models) in place of the model name and the flag. | T7 |
| src/renderer/workspace/WhoDoesWhatCard.tsx | edited | Shows each job's model or refusal, the subtitle per source, Reads big files as Not used yet, and Change disabled with the new reason. | T7 |
| src/renderer/App.tsx | edited | Reads the model state on mount, on the project change, on models and projects pushes; the banner follows connected; the Builds start uses the writer and reviewer rows. | T7 |
| tests/unit/model-view.test.ts | created | AC7 derivations: the banner sequence, the chip and send refusal from the planner row, no row blocks nothing, the start cards' wording for the no-model refusal. | T7 |
| tests/unit/model-view-card.test.tsx | created | AC7 Who does what card: each job's model or refusal, Not used yet, the subtitle per source, Change disabled with its reason, the no-model text before the read. | T7 |
| tsconfig.node.json | edited | Excludes the card render test (a .tsx file that imports React), as the other render tests are excluded. | T7 |
| tsconfig.web.json | edited | Includes the card render test, as the other render tests are included. | T7 |
| tests/e2e/self-hosted-only.spec.ts | created | AC8 walk: Self-hosted only with the planner on a non-private server is refused with the fixed text and nothing is sent or written; after the server is marked private, the planner replies from the fake server on 127.0.0.1. | T8 |
| tests/e2e/build-start.spec.ts | edited | Scenario (a) reads the new Change reason, Change models in Models and agents (G7 changes the text). | T8 |
| CHANGELOG.md | edited | An Added entry under Unreleased for the routing and Self-hosted only work. | T9 |
| docs/decisions.md | edited | D67: routing at each start, the dev fallback and its limits, the two self-hosted-only checks, the state call's shape, Custom treated as defaults. | T9 |
| CLAUDE.md | edited | The Models part of the reading list names the routing, guard, state call and the window's derivations. | T9 |
| docs/PRD.md | edited | F6 built-so-far paragraph for this row; the self-hosted-only acceptance item is ticked (the other item is not verified here and stays open). | T9 |
| docs/workflow-engine.md | edited | The build's model (one runner per job, routing), the chat run's model (routing, the dev fallback), the state call, and the file list. | T9 |
| docs/design-notes.md | edited | The Who does what card's kept differences (subtitle per source, its reason, the per-row refusal, Not used yet) and the banner's live behaviour. | T9 |
| docs/phases/phase-08-models-agents-ui.md | edited | Row 4 summary. | T9 |
| docs/phases/phase-08-progress.md | edited | D67 in the decisions list; the row 4 follow-ups (Custom left for later, the dev model resolution, Reads big files, the Change picker, backups left to row 5). Row status is left for the merge. | T9 |
| docs/specs/p8-routing-and-self-hosted-only/tasks.md | edited | Ticked T1 to T8 after their checks passed. T9 and T10 are left open (see the implementation report: pnpm format:check). | T1 to T8 |
| docs/specs/p8-routing-and-self-hosted-only/changes.md | created | This record. | all |
