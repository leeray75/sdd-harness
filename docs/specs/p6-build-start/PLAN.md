# Plan: p6-build-start: the build loop wired into the app

Ticket: (none: planned from a chat description, Phase 6 row 4)
Status: approved
Date: 2026-12-06

## Objective

The build controller (D37, `src/main/workflow/build-loop.ts`) is written and unit-tested, but nothing in the app creates one: `buildControllers` in `src/main/index.ts` stays empty. This row makes a build start, run and pause from the Workspace (design-notes §7 steps 4 and 5; Flow3Approved and Flow4Building):

- At `spec-approved`: the "Who does what" card and the Next bar's **Start build** and **Not now**.
- While building: a live build card in the chat, tasks ticking off in the Tasks tab, and **See every step** and **Pause** on the working bar.
- At a pause: the choice cards, and after a revision the re-approval that resumes the build.

## Scope

- **In:**
  - **Start build** (a `user` event, D34): a main call, `harness:build-start`, with the sender check and an exact request shape (project and feature). Main does the following:
    1. Creates the controller through `createBuildController` with the project's environment, root and round limit (`buildOptionsFor`) and a runner from `createAppJobRunner` (D39). The writer and reviewer models are the chat model (below).
    2. Stores the controller in `buildControllers`.
    3. Saves a "build started" line in the linked session.
    4. Runs `start()` in the background; the call returns at once.

    Refusals have fixed texts: no model, project unreachable, spec not approved, or a build already running.
  - **The models before phase 8:** both jobs use the dev spike model that the planner uses (D52, `resolveChatModel`). A packaged app has no model, so Start build is disabled with the No providers reason.
  - **The "Who does what" card** at `spec-approved`, in the linked session's chat, drawn from the node and not saved. It has three rows: Writes code, Reviews code and Reads big files, each with the model name and a **Change** button. Change is disabled with the reason "Choosing models comes with Models and settings" (phase 8).
  - **Not now:** focuses the message box. Nothing else changes.
  - **The live build card:** drawn under the saved "build started" line from the feature's ledger as it changes (through the documents watch, D57). It shows:
    - the round cards: done ones with their verdict, the live one outlined in blue with its phase (writing code or reviewing), and dashed future rounds up to the limit;
    - a progress bar of the tasks done (from `tasks.md`);
    - a See every step link.

    After the build it shows the outcome. This needs a small shared ledger reader (`parseLedger`) beside `renderLedger` in `src/shared/build-docs.ts`.
  - **Tasks tick off in the Tasks tab:** the writer ticks `tasks.md` (D37), and the pane already follows the file. This row checks it end to end.
  - **The working bar** while `implementing` or `reviewing`:
    - **See every step** opens `build-ledger.md` in the documents pane's Open full reader, which updates live.
    - **Pause** pauses the build after the current step (D59, below).
  - **Pause (new, D59):** a `PAUSE` event (kind `user`) from `implementing` or `reviewing` to `paused`. The controller does the following:
    - records the request, finishes the job step it is on, then stops with a "paused by you" record instead of a spec problem;
    - writes a `paused by:` line in the ledger (`you` or `spec problem`), so the Next bar and the cards can tell the two pauses apart;
    - at a user pause, Continue resumes from the stage it stopped at, and Stop ends the build as `Stopped by the user`.
  - **The paused choices:** at `paused`, choice cards in the linked session (design-notes §6 "Choice cards"), mirrored by the Next bar's buttons, through a main call `harness:build-resume` (CONTINUE, REVISE and STOP_BUILD are `user` events).
    - **A spec problem:** the problem text, then Revise the spec (recommended, only while fewer than 2 revisions have been made), Continue as a documented deviation, and Stop the build.
    - **A user pause:** Continue and Stop.
  - **Revise:**
    1. The click calls `harness:build-resume` with `revise` (REVISE, to `spec-changed`).
    2. The same click then sends the human-only `edit-approved-spec` (D3, D33), so the lock reads `changed` and the planner may write the spec. The edit check in `src/main/index.ts` (`onEditRequested`) allows the edit while that feature's controller is at `spec-changed` waiting for a revision approval.
    3. Main starts a planner run in the linked session with a fixed prompt naming the problem: settle each choice with the user, then edit `SPECS.md` and `tasks.md` (untick the tasks the change touches, with a "revised in revision N" note).
    4. The bar at `spec-changed` offers Approve spec. After the approval, the `approve-spec` wrapper in `src/main/index.ts` calls the controller's `approved()` in the background, which resumes the build with Mode 3.
  - **An interrupted build:** after a restart, a ledger in `running` (or a user pause) with no controller in this run is interrupted. Main reports which builds are live through the feature state. The Next bar says "The build stopped when the app closed", with Start build. A new build starts at Mode 1 on the code as it is and writes a fresh ledger. The chat keeps a saved "build interrupted" line.
  - **Chat during a build:** the message box stays enabled and the planner replies as it does now, with no build context.
  - **Docs:** the CHANGELOG entry, D59, design-notes §6 and §7, workflow-engine.md ("Build loop", "Next bar"), CLAUDE.md, PRD F4 if stale, workflow.md (the PAUSE event), README where stale, and the progress file's follow-ups.
- **Out:**
  - The review result, Approve and push, Ask for changes after the build, Not yet, and Mark as done (row 5).
  - Start next feature (row 6).
  - The full Build view and the Tasks panel's build states (Now, Paused, Issue left, Proposed, the All / Open switch) (phase 7).
  - The round-limit choice: the controller ends with Open issues remain, as now.
  - Choosing models (phase 8).
  - Answers about the build in the chat (from the changes and review notes).
  - A true resume after a restart.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature, repo, branch | `p6-build-start` in sdd-harness, from `main`, branch `feature/p6-build-start` | (conventional; from the progress file's row 4) |
| What Pause does | Pause after the current step: the job finishes its step, then the build waits at a "Paused by you" card with Continue and Stop. New `PAUSE` event (D59) | Pause now, aborting the job (the step is thrown away); Pause is Stop (no resume) |
| Writer and reviewer models; Change | Both use the dev spike model (D52); Change is disabled with a reason until phase 8 | Change picks from the spike server's model list; separate env vars per job |
| After a restart mid-build | Interrupted: the bar offers Start build again; a new build starts at Mode 1 and writes a fresh ledger | Resume with Mode 3 from the ledger; no handling |
| See every step | Opens `build-ledger.md` in the Open full reader, live | Go to the Builds page placeholder; leave it out |
| Who changes the spec after Revise | The planner: a run with the problem, then it edits SPECS.md and tasks.md after `edit-approved-spec`; you approve the changed spec and the build resumes with Mode 3 | You edit it yourself |
| How the cards are kept in the chat | A saved "build started" line, with the build card drawn live from the ledger under it; the "Who does what" card is drawn from the node and not saved | Both drawn from the node only (gone after the build) |
| Not now | Focuses the message box; nothing changes | Hide the card until reload |
| Chat during a build | Enabled, as now, with no build context | With the ledger as context; disabled |

## Approach

1. **Engine (D59):** add `PAUSE` to `src/shared/workflow.ts` (`implementing` and `reviewing` to `paused`, kind `user`), with its tests. Then update `docs/workflow-engine.md` and `docs/workflow.md`.
2. **Ledger:**
   - add the `paused by:` line to `renderLedger`, and a reader `parseLedger` (state, phase, round, limit, revision, paused by, the rounds with verdicts, the outcome) in `src/shared/build-docs.ts`;
   - `src/shared/spec-detect.ts` reads `paused by`, so the feature's detection says which pause it is.
3. **Controller:**
   - `pause()` in `build-loop.ts`: a flag checked between stages in `drive()`. It raises `PAUSE` and keeps the stage. `resume('continue')` at a user pause runs that stage again, raising `IMPLEMENTED` when the stage is a review.
   - `resume('revise')` is refused at a user pause.
   - Unit tests with the scripted runner.
4. **Main:**
   - a build-calls module, `src/main/workflow/build-calls.ts`, with start, pause, resume and the live list, following `plan-approve.ts` and the D41 boundary (no `node:fs`). Each call checks the sender and the exact shape;
   - `index.ts` wires the controllers, the runner (`createAppJobRunner`, rule events to the log), the background runs, the `approve-spec` wrapper's `approved()`, the edit check, the Revise planner run (`ChatRuns`, like `approvePlan`), and the session lines;
   - the preload and `src/shared/bridge.ts` get the calls.
5. **Session lines:** a build line kind in `src/shared/chat-sessions.ts` (`build-started`, `build-interrupted`), saved and parsed with an exact shape like the receipts (D58).
6. **Next bar:**
   - `nextBarOf` gets the buttons for `spec-approved` (Start build, Not now), the working bar's See every step and Pause, `paused` (the choices, by pause kind), `spec-changed` after a revision (Approve spec), and the interrupted state;
   - new inputs: build live or interrupted, and pause kind;
   - unit-tested.
7. **Renderer:** `WhoDoesWhatCard`, `BuildCard` and the paused `ChoiceCards` in `src/renderer/workspace/`, tokens only, real buttons, WCAG 2.2 AA. Also See every step's reader of the ledger.
8. **e2e:** `tests/e2e/build-start.spec.ts` with the fake model server scripted for the writer (an edit that ticks `tasks.md`, then its report) and the reviewer (PASS, or a spec-change finding). It covers Start build, the card, the ticks, Pause and Continue, a spec-problem pause with Stop, and the interrupted state after a restart. It also includes a 1440 by 900 comparison with Flow3Approved and Flow4Building.
9. **Docs and the full check.**

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| No controller is created in the app yet | `src/main/index.ts:685` (`buildControllers`), only read at 817 and 830 |
| The controller runs to the end or a pause in one call, and writes the ledger at every step | `build-loop.ts` `drive()` (400–416), `writeLedger()` in each step |
| The engine has no user pause event | `src/shared/workflow.ts:98–121` (transitions); `paused` is reached only by `SPEC_PROBLEM` |
| START_BUILD, REVISE, CONTINUE and STOP_BUILD are `user` events; REAPPROVE is human-only through `approve-spec` | `src/shared/workflow.ts:223–255` |
| The node is detected from the ledger on disk, so the UI can follow a build through the documents watch | `src/shared/spec-detect.ts:50–66` |
| The writer ticks `tasks.md` after each passing check | `src/agent/jobs/writer.ts:58` |
| The planner may write the spec only when the lock reads `changed`, which `edit-approved-spec` sets | `src/main/policy/context.ts:49` (`changed` → `draft`); `spec-handlers.ts:146` |
| The edit check refuses `EDIT_SPEC` unless the controller is at `spec-approved` | `build-loop.ts:364–372`, `index.ts:815–819` |
| The job runner takes an abort signal (not needed for Pause, kept for Stop) | `src/main/workflow/job-runner.ts:30` |
| The app's runner factory exists and is not called yet | `src/main/workflow/app-runner.ts:1–5` |
| The chat model is the dev spike config, none when packaged | `src/main/chat/model.ts` `resolveChatModel` |
| The Next bar shows no buttons from `spec-approved` on | `src/shared/next-bar.ts:193–208` |

## Risks

- **A long build in the main process** (D39) could stall the window. Each step awaits the provider, so nothing blocks; the e2e watches that the window stays responsive.
- **Two calls from one Revise click:** the human-only `edit-approved-spec` needs a fresh gesture. If the gesture window expires between the two calls, the edit is refused. The e2e clicks Revise and checks the lock reads `changed`.
- **The fake model server** has not scripted tool calls before; the writer's tick needs an `edit_file` call. It is found early by the e2e of Start build.
- **The scope is large for one row** (about 8 tasks). If the spec grows past that, split the paused choices and Revise into their own row before approval.
- **A fresh ledger after an interruption** replaces the old rounds; only the chat's saved line remains. That is accepted by the decision above.

## Open questions

None.
