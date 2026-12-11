# Tasks: p8-add-server

Work in order. After each task, run its check, then tick the box.

**Local e2e runs:** the user pre-approved local e2e for Phase 8. Run only the specs a task names (`pnpm e2e tests/e2e/<spec>`), and report each run.

- [x] **T1: The shared form rules.** Add `src/shared/add-server.ts` (pure, no Node, Electron or DOM import). It holds:
  - the step-1 cards and their detail lines;
  - the step-2 prefill and hint per preset;
  - the format choice for two-format presets;
  - the form checks with fixed reasons, reusing the D27 header rule so reserved names are refused;
  - the test-matches-fields check;
  - the fixed Test connection texts per failure kind;
  - the vendor defaults and official addresses.

  **Check:** `pnpm test tests/unit/add-server.test.ts` covers every AC1 case.
- [x] **T2: The snapshot without header values, and the store fix.** Change the snapshot type in `src/shared/models-overview.ts` and `snapshotOf` in `src/main/models/calls.ts` to carry header names only, and update the overview derivation and page to read it. In `src/main/models/store.ts`, `update` clears `lastCheck` when a server's address, preset or format changes. **Check:** the unit tests for AC3 and AC4 pass, along with the existing models tests.
- [x] **T3: The main calls and the bridge.**
  - Add `testConnection`, `addServer`, `addHosted` and `remove` to `src/main/models/calls.ts`, with the sender check, and `createProvider`, `listServerModels` and fetch injected.
  - Wire the `harness:` channels in `src/main/index.ts`, the preload and `src/shared/bridge.ts`.
  - Add the new members to `tests/e2e/smoke.spec.ts` and `tests/unit/bridge.test.ts`.

  **Check:** `pnpm test tests/unit/models-calls.test.ts` covers AC2; `pnpm test tests/unit/env-boundary.test.ts` passes.
- [x] **T4: The wizard.** Add `src/renderer/models/AddServerWizard.tsx` and its CSS:
  - steps 1 and 2 with the `Models2Add.dc.html` values;
  - enable the Add a self-hosted server card in `ModelsPage.tsx`;
  - the page switches between the overview and the wizard;
  - Test connection shows the model list or the fixed text;
  - Next saves (with the check when it matches) and returns.

  **Check:** `pnpm typecheck` and `pnpm lint` pass, and a unit test covers the wizard's state steps.
- [x] **T5: Add provider and Remove.**
  - Add `src/renderer/models/AddProviderDialog.tsx` (modal, vendor radio, name, key, Test connection, Save, Cancel) and enable the Add provider button.
  - Add Remove with its confirm modal to each provider card.

  **Check:** `pnpm typecheck` and `pnpm lint` pass, and the unit tests for the dialog's form state pass.
- [x] **T6: The e2e and the design check.**
  - Extend `tests/e2e/models.spec.ts` for AC5, with a local fake `/v1/models` server closed in teardown.
  - Capture the wizard's steps at 1440 by 900 and compare them with `Models2Add.png` and `Models2Add.dc.html`. Fix each difference or record it in design-notes.
  - Run `pnpm e2e tests/e2e/smoke.spec.ts tests/e2e/models.spec.ts` locally.

  **Check:** both specs pass locally (report the run), and the kept differences are in design-notes.
- [x] **T7: Docs.** Update the G9 docs:
  - D65 in `docs/decisions.md`;
  - the CHANGELOG under `## [Unreleased]`;
  - `CLAUDE.md`, `docs/workflow-engine.md` and `docs/design-notes.md`;
  - the progress file's follow-ups.

  Also update `README.md`, `docs/PRD.md`, `docs/workflow.md` and the phase doc where they are stale. **Check:** `pnpm format:check` passes, and each named doc is updated or confirmed not stale in `changes.md`.
- [x] **T8: Full checks.** Run the whole check job. **Check:** `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test` passes.
