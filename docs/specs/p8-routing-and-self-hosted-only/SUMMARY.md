# Summary Report: p8-routing-and-self-hosted-only

Ticket: none Date: 2026-12-11
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The planner chat and the build now take their models from the saved "Who does what" assignments, resolved at each job start (`src/main/models/routing.ts`). The writer and the reviewer each get their own model and runner. An unpackaged run with no assignment falls back to the dev spike model, and a packaged app never does.

A project set to Self-hosted only is checked twice:

- **At the start.** A job whose model isn't on a server marked private is refused, with a fixed text and nothing written.
- **In the provider client.** A host guard (`src/main/models/host-guard.ts`) checks each request's origin against the private servers' origins before it is sent. It refuses redirects and records a blocked request with no address.

`tests/unit/self-hosted-only.test.ts` proves no request leaves the configured hosts. The model state call is now per project. The No providers banner, the New feature chip, the message box and the Who does what card read it, and they update when the models or projects push. D67 records the design.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/self-hosted-only.ts | created | Fixed refusal texts, originOf, privateOrigins, isPrivateProvider, routingPolicyOf (custom reads as defaults) | T1 |
| src/main/models/host-guard.ts | created | createHostGuard: origin check before the real fetch, redirect error, fixed refusal, block report | T1 |
| tests/unit/host-guard.test.ts | created | AC3 guard tests | T1 |
| src/main/policy/rule-event.ts | edited | Blocked network level, JobId, model_request tool, makeBlockedRequestEvent | T2 |
| src/main/models/stored-config.ts | created | configOfStored moved out of calls.ts to be shared | T2 |
| src/main/models/calls.ts | edited | Imports configOfStored from stored-config.ts | T2 |
| src/main/chat/model.ts | edited | resolveChatModel renamed to resolveDevModel (the dev fallback, resolved once) | T2 |
| tests/unit/chat-model.test.ts | edited | Follows the rename | T2 |
| src/main/models/routing.ts | created | planRoute, createModelRouter.resolve, plannerConnected, projectModelState | T2, T6 |
| tests/unit/routing.test.ts | created | AC1 and AC2 routing tests | T2 |
| src/main/chat/runs.ts | edited | Takes a resolver; every start path resolves the planner first and writes nothing on refusal; new preflight | T3 |
| tests/unit/chat-runs.test.ts | edited | Resolver harness; start awaited | T3 |
| tests/unit/chat-runs-start.test.ts | edited | Resolver harness; start awaited | T3 |
| tests/unit/chat-runs-routing.test.ts | created | AC5 chat part | T3 |
| src/main/workflow/build-calls.ts | edited | Resolves writer and reviewer separately, one runner per job, both models in the ledger | T4 |
| tests/unit/build-calls.test.ts | edited | Resolver harness and AC5 build tests | T4 |
| tests/unit/self-hosted-only.test.ts | created | AC4 no-leak test (fails with the guard disabled, checked by hand) | T5 |
| src/main/models/state-call.ts | created | The model state call (G6) with its sender check; no adapter, no key | T6 |
| tests/unit/model-state.test.ts | created | AC6 tests | T6 |
| src/shared/chat-run.ts | edited | ModelState becomes { connected, project } with the job rows | T6 |
| src/shared/bridge.ts | edited | modelState takes the project | T6 |
| src/preload/index.ts | edited | modelState sends the project | T6 |
| src/main/index.ts | edited | Wires the dev model, the router, the state call, the send preflight and the build | T6 |
| src/shared/model-view.ts | created | The window's derivations and the Who does what texts | T7 |
| src/shared/start-flow.ts | edited | readinessOf takes the planner's refusal | T7 |
| tests/unit/start-flow.test.ts | edited | Follows the new input; adds the planner-refusal case | T7 |
| src/renderer/workspace/StartScreen.tsx | edited | Takes modelReason | T7 |
| src/renderer/workspace/MessageBox.tsx | edited | Disabled with the planner row's refusal | T7 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Takes the model state; reports the project in view | T7 |
| src/renderer/workspace/ChatView.tsx | edited | Build cards take the project's model rows | T7 |
| src/renderer/workspace/WhoDoesWhatCard.tsx | edited | Each job's model or refusal, subtitle per source, Not used yet, new Change reason | T7 |
| src/renderer/App.tsx | edited | Reads the state on mount, project change and both pushes; banner follows connected | T7 |
| tests/unit/model-view.test.ts | created | AC7 derivations | T7 |
| tests/unit/model-view-card.test.tsx | created | AC7 card render test | T7 |
| tsconfig.node.json | edited | Excludes the card render test | T7 |
| tsconfig.web.json | edited | Includes the card render test | T7 |
| tests/e2e/self-hosted-only.spec.ts | created | AC8 walk against a fake server on 127.0.0.1 | T8 |
| tests/e2e/build-start.spec.ts | edited | Reads the new Change reason | T8 |
| CHANGELOG.md | edited | Unreleased entry | T9 |
| docs/decisions.md | edited | D67 | T9 |
| CLAUDE.md | edited | Models reading list | T9 |
| docs/PRD.md | edited | F6 built-so-far; the self-hosted-only acceptance item ticked | T9 |
| docs/workflow-engine.md | edited | Routing, the dev fallback, the state call | T9 |
| docs/design-notes.md | edited | The card's kept differences and the live banner | T9 |
| docs/phases/phase-08-models-agents-ui.md | edited | Row 4 summary | T9 |
| docs/phases/phase-08-progress.md | edited | D67 and the row 4 follow-ups; row status left for the merge | T9 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p8-routing-and-self-hosted-only/PLAN.md | created | The approved plan | planning |
| docs/specs/p8-routing-and-self-hosted-only/SPECS.md | created | The approved spec | planning |
| docs/specs/p8-routing-and-self-hosted-only/SUBTASK.md | created | The child-ticket draft (not published; no tracker) | planning |
| docs/specs/p8-routing-and-self-hosted-only/tasks.md | created | T1 to T8 ticked; T9 and T10 open | all |
| docs/specs/p8-routing-and-self-hosted-only/build-ledger.md | created | The build ledger | all |
| docs/specs/p8-routing-and-self-hosted-only/changes.md | created | The implementor's record | all |
| docs/specs/p8-routing-and-self-hosted-only/SUMMARY.md | created | This report | all |

`bash.exe.stackdump` (untracked, repo root) predates the build and is not part of the work. It is not committed (the user's standing rule).

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | tests/unit/routing.test.ts |
| AC2 | Met | tests/unit/routing.test.ts (no adapter built on a refused start) |
| AC3 | Met | tests/unit/host-guard.test.ts |
| AC4 | Met | tests/unit/self-hosted-only.test.ts; it fails with the guard's check disabled (checked by hand) |
| AC5 | Met | tests/unit/chat-runs-routing.test.ts, tests/unit/build-calls.test.ts |
| AC6 | Met | tests/unit/model-state.test.ts |
| AC7 | Met, with a note | tests/unit/model-view.test.ts and model-view-card.test.tsx. The banner's live show/hide is tested at the derivation level, not by rendering App. |
| AC8 | Met | Local e2e: self-hosted-only 2/2, smoke 1/1, chat-sessions 3/3, planner-chat 8/8, new-feature-flow 8/8, build-start 7/7 (one expectation updated to the new Change reason) |
| AC9 | Met | D67, CHANGELOG and the named docs are updated; `pnpm format:check` passes after the 16 files were reformatted with the user's approval |
| AC10 | Met | typecheck, lint and format:check pass. In the full `pnpm test` run, two timing tests failed under load (`build-calls.test.ts`, the known flake, and `activity-store.test.ts`, not changed here); both files passed 3 of 3 runs on their own |

## Needs a runtime check

- The Builds page's start gate reads the writer and reviewer rows of the project the Workspace last reported (`projectId` in `App.tsx`). Builds is only opened from the Workspace's own project today; check it by hand.
- The No providers banner appearing and disappearing live after a models or projects push is covered only by the derivation test. Check it in the running app.

## Review ledger

### Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor (optional) | bash.exe.stackdump (repo root) | REJECT | The file predates the build and no task produces it; the user's standing rule says it is never deleted and never committed. Kept out of the commit by staging the feature's files by name. | none |

### Revision 0, round 2 (PASS)

No findings. The reviewer accepted the rejection of R1-1.

## Spec revisions

None.

## Rejected findings

- R1-1 (bash.exe.stackdump): rejected, under your standing rule (never deleted, never committed).

## Open issues

- **Formatting, fixed.** The 16 files the implementor could not reformat were reformatted with Prettier after the user approved it, and T9 and T10 were ticked once the four checks passed.
- **Flaky timing tests on Windows.** `build-calls.test.ts` and `activity-store.test.ts` each failed once under a full run and passed on their own; watch CI.
- **The implementor's deviations, all accepted by the reviewer:**
  - one runner per job, dispatched by job;
  - an async `start` with a send preflight, so a session being resolved counts as running;
  - the state's source when the planner doesn't resolve is the policy's mode if another job resolves;
  - a blocked request is a network rule event with a fixed target;
  - the state call checks its own sender.

## Git state

Branch feature/p8-routing-and-self-hosted-only; approved; committed and pushed in the commit that adds this report.

## Next steps

Open a pull request to main, merge it when CI is green, then run /sdd:close.
