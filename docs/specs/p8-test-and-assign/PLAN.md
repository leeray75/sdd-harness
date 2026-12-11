# Plan: Test and assign (p8-test-and-assign)

Ticket: (none, vibe planning)
Status: approved
Date: 2026-12-11

## Objective

This is Phase 8, row 3 (F6). Row 2 built the wizard's first two steps. Step 2's Next saves the server and returns to the overview. Step 3, Test and assign, is drawn but can't be reached.

This work does three things:

- **Tests models.** It runs three probes on chosen models of a saved provider: chat, use tools, and a new "edit a file and run tests" probe.
- **Shows the results.** Status per probe, context, speed and a "Good for" label.
- **Assigns models.** The user can assign the tested models to jobs.

Main stores the results and enforces one rule: a model that hasn't passed tool use can't write or review code.

## Scope

- **In:**
  - **The edit-and-run probe** (`src/agent/probes/edit-run.ts`), a pure tool-call probe in the D28 style. It runs no real command and writes no real file:
    - **The setup.** It offers two tools, `edit_file` (path, old text, new text) and `run_command` (command). The prompt gives a small in-memory file with one bug (for example `sum.js`, where `a - b` should be `a + b`) and the test command to run (`node sum.test.js`).
    - **The run, up to three requests.**
      1. The first call must be `edit_file` on that path with an edit that fixes the bug. The probe applies the edit in memory and sends back a fixed "edited" result.
      2. The next call must be `run_command` with the given command. The probe works out the test result from the edited content itself and sends back a fixed result that holds a code ("tests passed, code ...").
      3. The reply passes when it contains that code.
    - **Failure codes.** New ones are fixed: `no-edit`, `bad-edit` (wrong path, or old text not found), `not-fixed` (the edit doesn't fix the bug), `no-run` and `wrong-command`. The existing codes still apply: `missing-token`, `timeout` and the provider error kinds.
    - **Tests.** Unit tests replay recorded or hand-built SSE fixtures through `createProvider` with an injected fetch. The fixtures are hand-built like the existing tool-use unit fixtures; `pnpm record:probes` is extended to record the new turns too, but CI doesn't need a live server.
  - **The runner.** `probeModel` also runs the edit probe, so the result carries `editRun: ProbeResult`, and its overall speed covers all three probes. The step-3 call uses **2 runs** per probe (D28's default of 3 stays for other callers).
  - **Stored results** (a store schema change, D66):
    - each provider keeps a per-model probe summary in `models.json` (time, the three statuses, context window and speed);
    - a probe write never touches the provider's other fields;
    - the summaries for a model are dropped when its provider is removed;
    - a server's address, preset or format change clears them, like `lastCheck`;
    - the snapshot carries them to the window, with no key, address or header value in them.
  - **The main calls** (each checks the sender is the app window, as in D65):
    - `models.listModels(providerId)` lists a saved provider's models with its stored key, for step 3's model picker.
    - `models.probe(providerId, modelId)` runs the three probes on one model in main (key in memory only), stores the summary and returns it. The window calls it once per chosen model, one after another, so each row updates as it finishes. A refused or failed call returns a fixed text.
    - `models.assign(changes)` saves the ticked jobs through the store's `setAssignment`.
    - `addServer` now returns the saved provider's id, so step 2 can open step 3.

    Each new bridge member is added to `tests/e2e/smoke.spec.ts`, and the smoke e2e is run in the build.
  - **The assignment rule, enforced in main.** `setAssignment` refuses a Writes code or Reviews code slot (model or backup) for a model with no stored tool-use result of `passed`. The refusal is a fixed text, one for "not tested yet" and one for "didn't pass Use tools". The UI disables those jobs with the same reason.
  - **The derivation** (`src/shared/test-assign.ts`, pure):
    - **Good for.** A fixed rule on the results:
      - all three passed: "writing code";
      - chat and tools passed, the edit probe didn't: "reviewing";
      - tools not passed: "chat only";
      - chat not passed: "not usable".
    - **Each job's suggested model.** In each case it's the fastest model that qualifies (ties go to list order):
      - Writes code: all three passed.
      - Reviews code: chat and tools passed, and not the model Writes code would get.
      - Plans and chats: all three passed, and a context window that isn't known to be under 64k.
      - Reads big files: chat passed, and the same context rule.
    - **Each job card's line:**
      - "<model> · replaces <old>, which becomes the backup";
      - "<model> · no model set yet";
      - "<model> · already used";
      - or the job's fixed reason when no tested model qualifies ("No model here passed all planning tests", ...).
  - **Step 3, Test and assign** (`Models3Test.dc.html`):
    - **The title row and step pills** use the same layout as step 2 (row 2's follow-up). The subtitle reads "<name> answered in <n> ms. Here is what each model can do."
    - **The model picker** lists the provider's models with checkboxes and a Test button. Up to 5 models can be ticked; a provider with 5 or fewer has them all ticked. This is a kept difference: the design has no picker.
    - **The Test results table** has the columns Model, Chat, Use tools, Edit a file and run tests, Context, Speed and Good for. Each row shows "testing…" while its call runs. Under the table: the note "Models that fail "Use tools" can't be picked for writing or reviewing code: agents need tools to do those jobs."
    - **"Use these models for"** shows four job cards with checkboxes. They start unticked. A job with no qualifying model is disabled, with its reason.
    - **The Next bar** reads "<name> is ready". **Save and use** does this for each ticked job: the suggested model becomes the job's model, and its previous model becomes the backup. If they're the same model, nothing changes. Then it returns to the overview. **Back** returns to the overview without assigning; the server is already saved.
    - **Entry points.** Step 2's Next saves the server and then opens step 3 for it. A new **Test models** button on each provider card opens the same step 3 for a saved provider, hosted or server.
  - **The tools table follow-up (row 1).** The planner's "until you approve" qualifier on "Write the plan and spec" stands for both `write_file` and `edit_file`, because the planner can write only the spec folder's files (`src/main/policy/gate.ts:35`). "Edit source files" stays "—" for the planner. The drift test checks both tools.
  - **D66 in `docs/decisions.md`:**
    - the edit-and-run probe's design;
    - 2 runs in step 3;
    - the stored probe summaries and when they clear;
    - the tool-use rule in main;
    - the Good for and suggestion rules;
    - the probes run in main through calls, not through the D28 `run-probes` and `probe-result` protocol messages, which stay unbuilt.
  - **Tests:**
    - unit tests for the probe, the runner, the store, the calls (sender check, fixed texts, no key or address in results), the derivation and the step 3 component;
    - an e2e that adds a server against a local fake model server (127.0.0.1, answering `/v1/models` and the streamed probe turns), runs step 3, assigns one job and sees it in Who does what.
  - **Docs:**
    - `CHANGELOG.md` under `## [Unreleased]`;
    - `CLAUDE.md`, `docs/workflow-engine.md` (the Models part), `docs/design-notes.md` (kept differences: the model picker and the Good for rule), `docs/PRD.md` (F6), and the phase doc;
    - the progress file's follow-ups (the tools-table one settled).
- **Out:**
  - **Row 4:** jobs actually using the assignments (the planner chat and build jobs still use the dev spike model), and self-hosted-only enforcement.
  - **Row 5:** the backup switch-over and the offline state.
  - Editing a provider.
  - Cancelling a running probe (each call runs to its timeout).
  - A hosted vendor change clearing its check (row 2's follow-up). There's no update UI yet, so it stays open.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| How the edit-and-run probe works | Tool calls only: an in-memory file and edit, and a computed, fixed test result. No disk and no process | A real temp folder and `node test.js` through the D31 runner |
| Runs per probe in step 3 | 2 (unreliable possible, faster) | 3 (the D28 default); 1 (no unreliable) |
| Which models step 3 tests | The user picks up to 5 (all, when 5 or fewer) | Every listed model; the first 5 listed |
| What blocks Writes code and Reviews code | Anything but a stored tool-use `passed` (failed, unreliable, untested), with fixed texts | Block failed only; block failed and unreliable |
| What "Good for" means | What the model can do, by a fixed rule on the results | The job step 3 suggests it for |
| What Save and use does | The new model becomes the main and the old main becomes the backup. Boxes start unticked | New main, backup unchanged |
| Testing a saved provider | A Test models button on each provider card opens step 3 | Only through the wizard |
| The tools-table follow-up | The planner's plan-and-spec qualifier covers write_file and edit_file. Edit source files stays "—" | Leave it to phase 9 |
| Feature slug, repo, base | `p8-test-and-assign`, this repo, `main`, branch `feature/p8-test-and-assign` | (defaults) |
| Where probes run | In main, one call per model, like Test connection (D65) | The D28 agent-protocol messages |

## Approach

1. **The probe.** Add `src/agent/probes/edit-run.ts` and its failure codes in `types.ts`. Run it from `probeModel` (`run.ts`), with unit tests on fixtures. Extend `scripts/record-probe-fixtures.ts` for the new turns.
2. **The store.** Add the per-model probe summaries to `src/main/models/store.ts`, with `recordProbe`, clearing and removal. The schema is shared in `src/shared/models-overview.ts`. The tool-use rule goes in `setAssignment`, with its fixed texts in `MODEL_REASONS`.
3. **The calls.** Add `listModels`, `probe` and `assign` to `src/main/models/calls.ts`, and the id return to `addServer`. They go through the bridge in `src/shared/bridge.ts`, `src/preload/index.ts` and `src/main/index.ts`, with the smoke test's keys updated.
4. **The derivation.** Add `src/shared/test-assign.ts`: Good for, the suggestions, the card lines, the disabled reasons and the assignment changes of Save and use.
5. **The UI.** Add a Test and assign step component, reached from `AddServerWizard.tsx`'s step 2 Next and from a Test models button on the cards in `ModelsPage.tsx`. Draw step 3's pill as reachable.
6. **The tools table.** Make the planner qualifier cover both write tools in `src/shared/models-overview.ts`, with the drift test.
7. **The e2e.** Extend `tests/e2e/models.spec.ts` with a fake server that streams the probe replies. Run the smoke and models e2e.
8. **The docs.** D66, the CHANGELOG and the stale docs.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The chat and tool-use probes and the runner exist, with plain result types | `src/agent/probes/run.ts` (`probeModel`, `listServerModels`), `types.ts` |
| Main already imports the probe runner and provider factory | `src/main/models/calls.ts:9-10` |
| The store has `setAssignment`, `recordCheck`, and per-provider `lastCheck` | `src/main/models/store.ts:104-125`, `:754` |
| Assignments are per job, a model and a backup | `src/shared/models-overview.ts` (`JobSlot`, `Assignments`) |
| `addServer` returns no id today | `src/main/models/calls.ts` (`return { ok: true }`) |
| The reader's context floor is 64k, and an unknown window doesn't warn | `src/shared/models-overview.ts:105`, `:229` |
| The planner can write only the spec folder's files | `src/main/policy/gate.ts:35` |
| The planner's base tools include write_file and edit_file | `src/shared/jobs.ts:25-34` |
| The design's step 3 layout | `docs/design/png/Models3Test.png`, `docs/design/screens/Models3Test.dc.html` |

## Risks

- **Real models may fail the edit probe** for reasons other than ability, such as a different edit argument shape. The prompt names the exact tool and arguments, and the old-text match trims whitespace. The live suite (`pnpm test:live`) shows it early.
- **The store schema change.** An older `models.json` has no probe summaries. It must read as "none", not be set aside. A unit test loads a row-2 file.
- **Speed figures stay noisy** (D28). The Speed column is indicative only.
- **Assignments saved before this build.** Existing writer or reviewer slots with untested models are kept as they are. The rule applies to new assignments only. The overview may warn later (row 4 or 5).

## Open questions

(none)
