# Test models and assign them to jobs: the edit-and-run probe, stored results, the tool-use rule and the wizard's step 3

**Parent:** none: no parent chosen (vibe planning, tracker unset)
**Spec:** docs/specs/p8-test-and-assign/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p8-test-and-assign

## Context

The app can save a provider and list its models (D64, D65), but it can't test what a model can do or assign models to jobs. The wizard's step 3 can't be reached, and the "edit a file and run tests" probe doesn't exist. Nothing stops a model that can't use tools from writing or reviewing code.

This work adds the third probe and runs all three in main. It stores each model's results, and main refuses Writes code and Reviews code for a model that hasn't passed Use tools. It also builds step 3, reached from the wizard and from a Test models button on each provider card.

## Required work

- T1 The edit-and-run probe
- T2 The runner and the recorder
- T3 The stored summaries and the tool-use rule
- T4 The calls and the bridge
- T5 The derivation
- T6 Step 3 and its entry points
- T7 The tools-table follow-up
- T8 The e2e
- T9 Docs
- T10 Final checks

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
  - a job already using the suggestion.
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

## Out of scope

- **Row 4:** jobs using the assignments. The planner chat and build jobs keep the dev spike model (D52).
- **Row 4:** self-hosted-only enforcement.
- **Row 5:** the backup switch-over and the offline state.
- **The overview:** no warnings for slots saved before this build with untested models.
- Editing a provider.
- Cancelling a running probe. Each call runs to its timeout.
- A real file or a real command in the edit probe.
- A hosted vendor change clearing its check (row 2's follow-up). There's no update UI.
- The D28 agent-protocol messages `run-probes` and `probe-result`.

## Links

- Plan: docs/specs/p8-test-and-assign/PLAN.md
- Spec and tasks: docs/specs/p8-test-and-assign/SPECS.md, docs/specs/p8-test-and-assign/tasks.md
