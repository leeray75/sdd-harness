# Let one model both write and review code

**Parent:** none: no parent chosen
**Spec:** docs/specs/p9-same-model-review/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main, feature branch feature/p9-same-model-review

## Context

A user with one working model can't set a reviewer in the Test and assign step, and the Models page warns when both jobs use one model. This work lets one model have both jobs. A different reviewer is still suggested first when one qualifies, and a plain note says why it is better.

## Required work

- T1 Reviewer rules
- T2 Who does what
- T3 The card
- T4 Build with one model
- T5 E2E
- T6 Docs
- T7 Full check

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

## Out of scope

- The Use tools requirement for writing and reviewing code: the store keeps enforcing it (D66).
- The backup rules, including "Backup is the same model".
- Routing, Self-hosted only and the backup switch-over.
- The reviewer's prompt, tools and separate context.
- A free choice of model on every job card.

## Links

- Plan: docs/specs/p9-same-model-review/PLAN.md
- Spec and tasks: docs/specs/p9-same-model-review/SPECS.md, docs/specs/p9-same-model-review/tasks.md
