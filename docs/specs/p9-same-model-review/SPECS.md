---
status: approved
ticket:
---

# p9-same-model-review

## Problem

A user with one working model can't set a reviewer in the Test and assign step. The step never offers the writer's model for Reviews code, so the card is disabled with "No other model here passed Use tools". The Models page also shows an amber "Must differ from the writer" warning when both jobs use one model. The store, the routing and the build already accept one model in both jobs, so only these screens stand in the way.

## Goals

- **G1:** One model can be given both Writes code and Reviews code from the Test and assign step, also when it is the only tested model.
- **G2:** A different model is still suggested for Reviews code when one qualifies, and the user can choose the writer's model instead.
- **G3:** The app says plainly, without a warning and without blocking, that a different model gives a more independent review.
- **G4:** A build with one model in both jobs is proven to work, with the writer and the reviewer as separate runs.
- **G5:** The decision (D76) and the docs are recorded.

## Non-goals

- The Use tools requirement for writing and reviewing code: the store keeps enforcing it (D66).
- The backup rules, including "Backup is the same model".
- Routing, Self-hosted only and the backup switch-over.
- The reviewer's prompt, tools and separate context.
- A free choice of model on every job card.

## Definitions

- **The writer's model** in the Test and assign step is the model Writes code will have after Save and use: its suggestion when Writes code is ticked and has one; otherwise its saved model; otherwise its suggestion; otherwise none.
- **A model qualifies to review** when it was tested here, its provider is still saved, and it passed Chat and Use tools. This is the rule of D66, unchanged.
- **The first suggestion** for Reviews code is the fastest model that qualifies and is not the writer's model. When there is none, it is the fastest model that qualifies, which is then the writer's model.

## Acceptance criteria

- **AC1:** With one tested model that passed all three tests, the Reviews code card is enabled and suggests that model. Ticking Writes code and Reviews code and pressing Save and use saves the model in both jobs.
- **AC2:** With two or more models that qualify, the first suggestion for Reviews code is not the writer's model. Ties and unknown speeds rank as in D66. Ticking or unticking Writes code updates the suggestion when the writer's model changes.
- **AC3:** When no tested model qualifies, the Reviews code card is disabled with the reason "No model here passed Use tools". The text "No other model here passed Use tools" is gone from `src/`.
- **AC4:** The Reviews code card shows a second checkbox, "Use the same model as Writes code", only when the writer's model qualifies to review and differs from the first suggestion.
  - It is off by default, and it stays visible after it is ticked.
  - While it is on, the card's line and the saved change both use the writer's model. While it is off or hidden, both use the first suggestion.
  - It does not tick Reviews code.
  - It is a real `input` with a `label`, works from the keyboard, and uses existing tokens only.
- **AC5:** When the model the Reviews code card would save is the writer's model, the card shows "Same model as Writes code. A different model gives a more independent review." Otherwise it does not. The note is part of the accessible description of the card's Reviews code checkbox.
- **AC6:** One pure function in `src/shared/test-assign.ts` gives the Reviews code model, and both the card and Save and use read it. Unit tests cover: one model; two models; Writes code ticked and unticked with a saved writer that differs from its suggestion; the new checkbox on, off and hidden; a writer's model that does not qualify; and a removed provider.
- **AC7:** In Who does what, a reviewer with the writer's model shows the AC5 note in the normal colour, not as a warning. The warnings for a removed provider, a backup that is the same model and a missing backup still come first. A reviewer with another model shows "Needs tools to read code and run tests". The text "Must differ from the writer" is gone from `src/`.
- **AC8:** A unit test starts a build with the same model and provider in both jobs. It shows that two runners are made, that each job has its own switch to its own backup, so one job moving to its backup leaves the other on the main model, and that the ledger names the model for the writer and the reviewer.
- **AC9:** The whole-flow test in `tests/e2e/models.spec.ts` also ticks Reviews code for its one tested model, and sees that model in both rows of Who does what. The reviewer's row shows the note, or the warning that comes before it under AC7 when the seeded backup calls for one.
- **AC10:** The docs are updated in the same change:
  - D76 in `docs/decisions.md`, which replaces the "never the writer's suggestion" rule of D66, with a pointer to D76 added in D66;
  - `CHANGELOG.md` under `## [Unreleased]`;
  - `docs/workflow-engine.md`, the Test and assign rules;
  - `docs/design-notes.md`: the checkbox, the note, and the kept difference from the design's "Must differ from the writer";
  - `docs/PRD.md`, `README.md`, `CLAUDE.md` (D1–D76 and the Test and assign entry) and `docs/phases/phase-09-usage-and-pilot.md` where they are stale;
  - row 8 in `docs/phases/phase-09-progress.md`.
- **AC11:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Open questions

None.
