# Tasks: p9-fix-approve-start-race

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Tests first.** Add the tests of AC1 to AC6 to `tests/unit/build-calls.test.ts` and `tests/unit/ship-handlers.test.ts`, with held writes, starts and ship steps. Run them on the unchanged product code and note which fail. **Check:** the tests of AC1, AC2, AC3 and AC5 fail before T2, with the result in the report.
- [x] **T2 — Start build and the ship step.** In `src/main/workflow/build-calls.ts`, make `start` wait and take the feature's place (G1, G2), and add the function that runs a ship step in it (G3). **Check:** `pnpm exec vitest run tests/unit/build-calls.test.ts` passes.
- [x] **T3 — The ship handlers.** Run both handlers through the injected function in `src/main/human/ship-handlers.ts`, and wire it in `src/main/index.ts` (G4). **Check:** `pnpm exec vitest run tests/unit/ship-handlers.test.ts tests/unit/build-calls.test.ts` and `pnpm typecheck` pass.
- [x] **T4 — Docs.** Update `CHANGELOG.md` (Fixed, under `## [Unreleased]`), the build calls and "Ship and close" in `docs/workflow-engine.md`, and `docs/phases/phase-09-progress.md` (row 1b, the two follow-ups of row 1a). Check `CLAUDE.md`, `README.md`, `docs/PRD.md` and `docs/workflow.md`, and change them only if stale. **Check:** each file is in the diff or named in the report as not stale.
- [x] **T5 — Full check.** **Check:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` all pass.
