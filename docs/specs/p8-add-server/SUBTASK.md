# p8-add-server: the Add a server wizard, Add provider and Remove

**Parent:** none: no parent chosen
**Spec:** docs/specs/p8-add-server/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main, feature branch feature/p8-add-server

## Context

Row 1 (D64) built the models store and the Models page overview, but its Add provider button and Add a self-hosted server card are disabled, so the user cannot add, test or remove a provider. The overview's snapshot also sends server header values to the window.

This work adds:

- the Add a server wizard's first two steps;
- Test connection, run in main with the key in memory only;
- an Add provider dialog for Anthropic and OpenAI keys;
- Remove on each card.

The window gets header names only.

## Required work

- T1: The shared form rules.
- T2: The snapshot without header values, and the store fix.
- T3: The main calls and the bridge.
- T4: The wizard.
- T5: Add provider and Remove.
- T6: The e2e and the design check.
- T7: Docs.
- T8: Full checks.

## Acceptance criteria

- **AC1:** The shared form rules (`src/shared/add-server.ts`, pure) are unit-tested. They give:
  - the eight step-1 cards with the G1 detail lines, in `SERVER_PRESETS` order;
  - the step-2 prefill (name, address and hint) per preset;
  - the format choice only for two-format presets;
  - the form checks with fixed reasons (name, address required without a default, address rule, a reserved header such as `Authorization`, an empty header name);
  - whether a test result matches the current field values;
  - the fixed Test connection texts per failure kind;
  - the vendor defaults for Add provider.
- **AC2:** The main calls are unit-tested with an injected fake fetch.
  - Each rejects a sender that is not the app window.
  - `testConnection` returns the listed models, or the fixed text for a refused key, an unreachable address and a timeout.
  - A failure whose error text holds the key, a header value or the address yields a result and log lines that hold none of them.
  - `addServer` and `addHosted` save the key only to the secret store as `provider-<id>` and record the given check.
  - `remove` drops the provider and its key.
  - No call result carries a key.
- **AC3:** The snapshot from `models.overview` and from the `harness:models-changed` push carries header names and no header value, key or secret name. This is shown by a unit test with a stored server whose header value and key are distinctive strings.
- **AC4:** The store's `update` clears `lastCheck` when a server's address, preset or format changes, and keeps it when only the name or private flag changes (unit test).
- **AC5:** The e2e `tests/e2e/models.spec.ts` covers:
  - **The wizard flow.** It runs against a local fake model server serving `/v1/models` that is started and closed by the test. From the overview, the user opens the wizard, picks vLLM, sets the address to the fake server, runs Test connection and sees the listed model ids, then clicks Next. The overview shows the new card online with its model count, and the key typed in the form is not in `models.json`.
  - **A reserved header.** An `Authorization` header shows the refusal and is not saved.
  - **Remove.** Remove with the modal's confirm takes the card away.
  - **Add provider.** The dialog opens with the vendor radio, name and key fields. Its Test connection and save are covered by AC2's unit tests, not against the real vendors.
- **AC6:** `tests/e2e/smoke.spec.ts` lists the new bridge members, and the smoke and models e2e specs are run locally in the build (pre-approved for Phase 8) and pass. CI passes on every job.
- **AC7:** The wizard's step 1 and step 2 at 1440 by 900 match `Models2Add.png` and the values of `Models2Add.dc.html`, or each kept difference is recorded in design-notes. They use:
  - dark theme tokens only;
  - real `button`, `input` and `label` elements;
  - the key and header-value fields never prefilled from main.
- **AC8:** The G9 docs are updated: D65, the CHANGELOG under `## [Unreleased]`, `CLAUDE.md`, `docs/workflow-engine.md`, `docs/design-notes.md` and the progress file's follow-ups. Each other named doc is updated or confirmed not stale in `changes.md`. `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test` pass.

## Out of scope

- Wizard step 3 (Test and assign) and the chat, tool-use and edit-and-run probes: row 3, `p8-test-and-assign`.
- Editing a provider from the UI; a wrong one is removed and added again.
- Using the store's providers for the planner chat or build jobs (row 4), self-hosted-only enforcement (row 4) and the backup switch-over (row 5).
- The agent-process `run-probes` and `probe-result` protocol messages.
- Reaching the real Anthropic or OpenAI API in any test.

## Links

- Plan: docs/specs/p8-add-server/PLAN.md
- Spec and tasks: docs/specs/p8-add-server/SPECS.md, docs/specs/p8-add-server/tasks.md
