---
status: approved
ticket:
---

# p8-test-and-assign: test models and assign them to jobs

## Problem

Rows 1 and 2 of Phase 8 built the models store (D64) and the first two steps of the Add a server wizard (D65). The app can save a provider and list its models, but it can't yet test what a model can do, and the user can't assign models to jobs from the app.

The wizard's step 3, Test and assign, is drawn but can't be reached. The D28 probes (chat, tool use) exist but are never run. The "edit a file and run tests" probe doesn't exist.

Nothing stops a model that can't use tools from being assigned to write or review code.

This is Phase 8, row 3. Jobs using the assignments and self-hosted-only (row 4), and the backup switch-over (row 5), come later.

## Goals

- **G1: The edit-and-run probe** (`src/agent/probes/edit-run.ts`). A pure tool-call probe in the D28 style. It imports no SDK and nothing from `src/main`, never logs, never reads the environment, writes no file and starts no process.
  - **Tools offered.** Two, with the app's registry argument shapes: `edit_file` (`path`, `old_text`, `new_text`) and `run_command` (`program`, `args`).
  - **The fixed prompt.** It gives:
    - an in-memory file, `sum.js`, whose body has one bug (`return a - b;` where `a + b` is meant);
    - the test command, `node sum.test.js`;
    - the instruction to fix the file with `edit_file`, run the tests with `run_command`, and reply with the code the tests print.
  - **A run is up to three streamed requests.**
    1. The first call must be `edit_file`, with `path` `sum.js` (trimmed). Its `old_text`, trimmed, must be found in the file. Applying the replacement in memory must leave a file whose sum line returns `a + b` (spaces ignored). Then the probe sends a fixed result: "Edited sum.js."
    2. The next call must be `run_command`, with `program` `node` and `args` exactly `["sum.test.js"]`. The probe sends a fixed result holding a fixed code: "1 test passed. Code: <EDIT_CODE>."
    3. The reply passes when its text contains the code, case-insensitively.
  - **New failure codes.**
    - `no-edit`: no tool call, or the first call is not `edit_file`.
    - `bad-edit`: arguments that don't parse, a wrong path, or `old_text` not found.
    - `not-fixed`: the edited file still doesn't return `a + b`.
    - `no-run`: no second call, or it is not `run_command`.
    - `wrong-command`: another program or other arguments.

    The existing codes also apply: `missing-token` (step 3), `timeout` and the provider error kinds.
  - **Exports.** The constants are exported (prompt, file, code, tool definitions), so the recorder and the fixtures match the probe.
- **G2: The runner.** `probeModel` (`src/agent/probes/run.ts`) runs chat, then tool use, then edit-and-run, each `runs` times, one after another. `ModelProbeResult` gains `editRun: ProbeResult`. Its overall `tokensPerSecond` is the median over the run speeds of all three probes. D28's default of 3 runs stays.
- **G3: Stored probe summaries** (`src/main/models/store.ts`, types in `src/shared/models-overview.ts`).
  - **What a provider holds.** `probes: ModelProbeSummary[]`, one per tested model. Each holds:
    - `model`, and `at` (an ISO time);
    - `chat`, `toolUse` and `editRun`, each a `ProbeStatus`;
    - `contextWindow` (a number or null);
    - `tokensPerSecond` (a number or null).

    The summary holds no failure list, no text from a server, no key, no address and no header value.
  - **`recordProbe(providerId, summary)`** checks the summary's fields and replaces any earlier summary for that model. It refuses with a fixed reason for an unknown provider or an invalid summary.
  - **When they clear.** The summaries go with their provider when it's removed. A server's address, preset or format change clears them, as `lastCheck` is cleared.
  - **Older files.** A `models.json` without `probes` (the row 2 format) reads as no summaries and is not set aside. The file version is unchanged.
  - **The snapshot** (`snapshotProviderOf`) carries `probes` to the window. The fields are copied one by one.
- **G4: The tool-use rule, in main.** The store's `setAssignment` refuses a `writer` or `reviewer` slot (model or backup) unless the provider's stored summary for that model has `toolUse: 'passed'`. There are two fixed reasons in `MODEL_REASONS`:
  - "this model has not been tested yet: test it before it writes or reviews code";
  - "this model did not pass Use tools, so it can't write or review code".

  A `null` ref (clearing a slot) is always allowed. Slots saved before this build are kept as they are.
- **G5: The calls** (`src/main/models/calls.ts`). Each rejects an untrusted sender with the fixed error (D65), and each returns fixed texts only.
  - **`listModels(providerId)`** builds the saved provider in main with its stored key (in memory only) and lists its models under `TEST_TIMEOUT_MS`. It returns `{ ok, latencyMs, models }` or a fixed `TEST_TEXTS` reason.
  - **`probe(providerId, modelId)`**:
    - builds the provider the same way;
    - runs `probeModel` with `runs: 2` and `maxRetries: 0`;
    - takes the context window from that listing's entry for the model, else null;
    - stores the summary through `recordProbe`, and returns it.

    A failure returns a fixed reason. No result, refusal or log line holds a key, a header value or an address.
  - **`assign(changes)`** takes a list of `{ job, slot, ref }` and applies them in order through `setAssignment`. It stops at the first refusal and returns that fixed reason, with the changes before it kept.
  - **`addServer`** now returns `{ ok: true, id }`.
  - **The bridge.** The channels go through `src/shared/bridge.ts`, `src/preload/index.ts` and `src/main/index.ts`, and the overview refreshes through the existing `harness:models-changed` push.
- **G6: The derivation** (`src/shared/test-assign.ts`, pure, shared).
  - **`goodForOf(summary)`:**
    - all three `passed`: "writing code";
    - chat and tool use `passed`, edit-and-run not: "reviewing";
    - tool use not `passed` (with chat passed): "chat only";
    - chat not `passed`: "not usable".
  - **`suggestionsOf(tested, assignments, providers)`.** For each job, the fastest tested model that qualifies. An unknown speed counts as slowest, and ties go to the tested order. A job with no qualifying model gets its fixed reason instead.
    - **writer:** all three passed. Reason: "No model here passed all three tests".
    - **reviewer:** chat and tool use passed, and not the writer's suggestion. Reason: "No other model here passed Use tools".
    - **planner:** all three passed, and a context window that isn't known to be under `READER_CONTEXT_FLOOR`. Reason: "No model here passed all planning tests".
    - **reader:** chat passed, and the same context rule. Reason: "No model here has the context to read big files".
  - **Each job card's line** is "<model> · " followed by one of:
    - "replaces <current model name>, which becomes the backup";
    - for Writes code and Reviews code, when the current model has no stored tool-use `passed` (revision 1): "replaces <current model name>, which can't be the backup because it hasn't passed Use tools";
    - "no model is set for this job yet";
    - "already used for this job".

    A model's name is its id, with its provider's name when that provider is not the one tested.
  - **`assignmentChangesOf(ticked, suggestions, assignments)`** gives, for each ticked job, two changes when the suggestion differs from the job's model: the model slot gets the suggestion, and the backup slot gets the previous model. A job with no model gets the model slot only (the backup is kept). A job whose model is already the suggestion gets no change. For `writer` and `reviewer`, when the previous model has no stored tool-use `passed`, the job gets the model slot only and its backup is kept as it is (revision 1), so Save and use never sends a backup that G4 would refuse.
- **G7: Step 3, Test and assign** (`Models3Test.dc.html`, `Models3Test.png`). A new component under `src/renderer/models/`, using the same title row and step pills as step 2 (step 2 does not redraw the type cards, row 2's kept difference).
  - **The title row.** "Add a self-hosted server" when reached from the wizard; the provider's name when reached from its card. The subtitle is "<name> answered in <n> ms. Here is what each model can do." (the listing's latency). The pills show Server type and Connect done, and 3 Test and assign current. From a card, the pills are not shown.
  - **The model picker.** The listed models with checkboxes and a Test button (primary). At most 5 can be ticked: the sixth box is disabled, with the hint "Test up to 5 models at a time". A provider with 5 or fewer models has them all ticked. A listing failure shows its fixed text, with a Try again button.
  - **The Test results table.**
    - **The heading:** "Test results", with the muted "3 small tasks per model".
    - **The columns:** Model, Chat, Use tools, Edit a file and run tests, Context, Speed and Good for.
    - **The status cells:** passed (green check), unreliable or failed (red cross), with the words always shown. A row being tested shows "testing…".
    - **Context and Speed.** Context reads as "<n>k", or "—" when it isn't known. Speed reads as "<n> tok/s", or "—".
    - **Good for:** a chip.
    - **The models are tested one after another** through `models.probe`. A failed call shows its fixed text in the row.
    - **The note under the table:** "Models that fail "Use tools" can't be picked for writing or reviewing code: agents need tools to do those jobs."
  - **"Use these models for"**, with the muted "you can change this later". Four job cards with checkboxes and the job titles (Writes code, Reviews code, Plans and chats, Reads big files), each with its line from G6.
    - The boxes start unticked.
    - A job with no suggestion is disabled, and its line is the reason.
    - The cards are shown once at least one model has been tested.
  - **The Next bar** (the design's style): "Next", then "<name> is ready", then "Saves the server and updates "Who does what"."
    - **Save and use** (primary) applies `assignmentChangesOf` through `models.assign`, then returns to the overview. A refusal shows its fixed text in the bar, and the page stays.
    - **Back** returns to the overview with no assignment (the provider is already saved).
  - **Entry points.**
    - Step 2's Next saves the server (`addServer` returns its id) and then opens step 3 for it. If the save fails, the page stays on step 2, as today.
    - A new **Test models** button (secondary) on each provider card opens step 3 for that provider, hosted or server.
- **G8: The tools-table follow-up** (row 1). In `TOOL_ROWS`, the planner's "until you approve" qualifier on "Write the plan and spec" stands for both `write_file` and `edit_file`: a qualifier may name a list of tools. The drift test checks that every named tool is in the job's `BASE_TOOLS`, and the planner's "Edit source files" cell stays "—". Settled because the planner can write only the spec folder's files (`src/main/policy/gate.ts`).
- **G9: Decision and docs.**
  - **D66 in `docs/decisions.md`:**
    - the edit-and-run probe;
    - 2 runs in step 3;
    - the stored summaries and when they clear;
    - the tool-use rule in main;
    - the Good for and suggestion rules;
    - that the probes run in main through calls, so the D28 `run-probes` and `probe-result` protocol messages stay unbuilt.
  - **`CHANGELOG.md`** under `## [Unreleased]`.
  - **The stale docs:**
    - `CLAUDE.md` (the Models part of item 5);
    - `docs/workflow-engine.md` (the Models part);
    - `docs/design-notes.md` (step 3's kept differences: the model picker, the Good for rule, the card subtitle and the hidden pills);
    - `docs/PRD.md` (F6 status);
    - the phase doc;
    - the progress file's follow-ups (the row 1 tools-table one marked settled).

## Non-goals

- **Row 4:** jobs using the assignments. The planner chat and build jobs keep the dev spike model (D52).
- **Row 4:** self-hosted-only enforcement.
- **Row 5:** the backup switch-over and the offline state.
- **The overview:** no warnings for slots saved before this build with untested models.
- Editing a provider.
- Cancelling a running probe. Each call runs to its timeout.
- A real file or a real command in the edit probe.
- A hosted vendor change clearing its check (row 2's follow-up). There's no update UI.
- The D28 agent-protocol messages `run-probes` and `probe-result`.

## Acceptance criteria

- **AC1:** The edit-and-run probe is unit-tested on fixtures replayed through `createProvider` with an injected fetch. Its cases:
  - a pass;
  - each new failure code (`no-edit`, `bad-edit`, `not-fixed`, `no-run`, `wrong-command`);
  - `missing-token`, `timeout` and a provider error.

  A test checks it imports no SDK and nothing from `src/main`, never logs, and has no `node:fs` or `node:child_process` import.
- **AC2:** `probeModel` returns `editRun`, with status, counts, medians and failures as for the other probes. The overall speed is the median over all three probes' runs. The existing probe tests still pass.
- **AC3:** The store records, replaces and returns probe summaries.
  - It refuses an unknown provider or an invalid summary with a fixed reason.
  - It drops a provider's summaries with the provider.
  - A server's address, preset or format change clears them; a name or private change keeps them.
  - It reads a row 2 `models.json` (no `probes`) without setting it aside.
- **AC4:** `setAssignment` refuses `writer` and `reviewer` (model and backup) for an untested model and for a model whose tool use is `unreliable` or `failed`, each with its fixed reason. It allows them for a model with tool use `passed`, and always allows `null`. `planner` and `reader` are not limited by it.
- **AC5:** The new calls reject an untrusted sender, and return the fixed texts. Unit tests with fake providers show that:
  - `probe` stores and returns the summary with `runs: 2`;
  - no result, refusal or log line contains the key, a header value or the address;
  - `assign` applies its changes in order and stops at the first refusal;
  - `addServer` returns the id.
- **AC6:** `goodForOf`, `suggestionsOf`, the card lines and `assignmentChangesOf` are unit-tested for each rule in G6. The tested cases include:
  - the reviewer never getting the writer's model;
  - an unknown context window;
  - an unknown speed;
  - a job with no model;
  - a job already using the suggestion;
  - a writer or reviewer job whose previous model hasn't passed Use tools: only the model slot changes, the backup is kept, and the card line says why (revision 1).
- **AC7:** Step 3 is unit-tested.
  - **The picker:** the cap of 5, and all ticked at 5 or fewer.
  - **The table:** testing rows, the statuses with words, "—" for unknown context and speed, the Good for chips and the note.
  - **The job cards:** disabled with their reason, unticked by default.
  - **Save and use** sends the expected changes; a refusal shows its text.
  - **Back** assigns nothing.
- **AC8:** Step 2's Next opens step 3 for the saved server. Each provider card has a Test models button that opens step 3 for it.
- **AC9:** Step 3 matches `Models3Test.png` at 1440 by 900, or each kept difference is recorded in design-notes. It uses dark theme tokens only and real form elements, and meets WCAG 2.2 AA (labelled checkboxes, words with every status colour).
- **AC10:** The models e2e (`tests/e2e/models.spec.ts`) goes through the whole flow against a local fake model server on 127.0.0.1 that answers `/v1/models` and streams the probe turns:
  1. add a server;
  2. reach step 3, test a model and see its row;
  3. tick a job and press Save and use;
  4. see the model in Who does what.

  Its fake server is closed in `finally`.
- **AC11:** Every new bridge member is in `tests/e2e/smoke.spec.ts`'s expected keys. The smoke and models e2e runs pass locally in the build, and the run is reported.
- **AC12:** The tools-table drift test checks qualifiers with a list of tools. The planner's plan-and-spec qualifier covers `write_file` and `edit_file`, and its Edit source files cell is "—".
- **AC13:** D66 is in `docs/decisions.md`. `CHANGELOG.md` has an entry under `## [Unreleased]`. The stale docs named in G9 are updated in the same change, including the progress file's follow-ups.
- **AC14:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Open questions

- (none open; settled in PLAN.md)
- **2026-12-11, revision 1:** G4 refuses an untested model as a writer or reviewer backup, but Save and use moved the previous model to the backup, so it was refused whenever the old writer or reviewer was untested. Decided: when the previous writer or reviewer model hasn't passed Use tools, Save and use sets the model slot only and keeps the backup as it is, and the card line says so (G6). G4 stays strict. Not chosen: clearing the backup; exempting the backup from the rule.
