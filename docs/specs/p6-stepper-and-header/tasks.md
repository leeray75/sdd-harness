# Tasks: p6-stepper-and-header

Work in order. After each task, run its check, then tick the box.

- [x] **T1: The shared stepper.**
  - Add `src/shared/stage-stepper.ts`: `StepperInput`, `StepperItem`, `STAGE_LINES`, `stepperOf`, `LOCK_TEXTS` and `lockOf` (Design §2).
  - Add `tests/unit/stage-stepper.test.ts`, covering every row of the table and the id check.
  - (AC1, AC2, AC4)

  **Check:** `pnpm test -- stage-stepper` passes; `pnpm typecheck` passes.

- [x] **T2: The ticket in the overview, and `issueNumberFor`.**
  - Add `ticket` to `OpenFeature` and `ShippedFeature`, filled in `factsOf` (Design §3), and update the fixtures.
  - Add `issueNumberFor` to `src/shared/tracker.ts` (Design §4), with unit tests.
  - (AC6, AC7)

  **Check:** `pnpm test -- overview tracker` passes; `pnpm typecheck` passes.

- [x] **T3: The open-ticket call (D56).**
  - Add `trackerOpenTicket` to the IPC channels, `repoOf` to the tracker service, and `openTicket` to `src/main/tracker/calls.ts`, with an injected opener and `ticketOf`, and `TRACKER_TEXTS.noTicket` (Design §5).
  - Wire `shell.openExternal` and the overview in `src/main/index.ts`, and bridge `harness.tracker.openTicket` in the preload and `global.d.ts`.
  - Add the unit tests.
  - (AC8)

  **Check:** `pnpm test -- tracker-calls` passes; `pnpm typecheck` passes.

- [x] **T4: The header and the stepper in the renderer.**
  - Add `StageStepper.tsx` and `HeaderChips.tsx`.
  - Rebuild the header in `WorkspaceScreen.tsx`: the stepper input from the selection, the overview and `openCardOf`; the repository from `tracker.status`.
  - Add the styles in `Workspace.css`, with tokens only (Design §6).
  - Add a render test for the ticket chip's two forms and for aria-current.
  - (AC3, AC4, AC9, AC10)

  **Check:** `pnpm typecheck && pnpm lint` pass; the render test passes.

- [x] **T5: The e2e tests and the design comparison.**
  - Add `tests/e2e/stage-stepper.spec.ts`, scenarios (a) to (g) (Design §7).
  - Fix any existing e2e test that the taller header shifts.
  - Compare the screenshot with `Main.png`, and the other flows' header values with their `.dc.html`.
  - (AC3, AC5, AC9, AC11)

  **Check:** `pnpm e2e` passes; the screenshot is saved under `test-results/stage-stepper/`.

- [x] **T6: The docs.**
  - Write the CHANGELOG entry, D56, design-notes "Built so far" and the kept differences, the workflow-engine sections and "Where the code is", PRD F4, CLAUDE.md and the progress file's follow-ups (Design §8).
  - (AC12)

  **Check:** `pnpm format:check` passes; `grep -n "D56" docs/decisions.md CLAUDE.md` shows both.

- [x] **T7: The full check.**
  - Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e`.
  - (AC11)

  **Check:** all five commands pass.
