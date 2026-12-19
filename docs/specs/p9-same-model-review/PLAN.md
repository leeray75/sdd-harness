# Plan: p9-same-model-review

Ticket: none (Phase 9 row 8, planned without a ticket)
Status: approved
Date: 2026-12-19

## Objective

Let the user give one model both the Writes code and the Reviews code jobs. Today the Test and assign step never offers the writer's model for Reviews code, so a user with one working model can't set a reviewer at all, and the Models page shows an amber "Must differ from the writer" warning. A different reviewer stays the first suggestion, and the app says why it is better, but it no longer stands in the way.

## Scope

- **In:**
  - **Suggestion fallback** (`src/shared/test-assign.ts`): Reviews code still gets the fastest qualifying model that is not the writer's model. When there is none, it gets the writer's model, if that passed Chat and Use tools. The card is disabled only when no tested model qualifies, with the reason "No model here passed Use tools".
  - **The choice on the card** (`TestAssign.tsx`, `test-assign-view.ts`): when the suggested reviewer differs from the writer's model, the Reviews code card also shows a checkbox, "Use the same model as Writes code", off by default. Ticking it makes the card's line, and what Save and use sends, use the writer's model.
    - "The writer's model" is the one the writer will have after saving: its suggestion when Writes code is ticked, otherwise its saved model, otherwise its suggestion.
    - The checkbox is hidden when that model has not passed Chat and Use tools, or is already the suggested reviewer.
    - Ticking it does not tick Reviews code; it only picks the model.
  - **The note on the card:** whenever the reviewer's model is the writer's model, the card shows "Same model as Writes code. A different model gives a more independent review."
  - **Who does what** (`src/shared/models-overview.ts`): the "Must differ from the writer" warning is removed. A reviewer with the writer's model shows the same note in the normal colour, not amber. The other warnings (removed provider, backup is the same model, choose a backup) come first, as now. The reviewer's usual note becomes "Needs tools to read code and run tests".
  - **Proof that a build works:** a unit test that a build with one model in both jobs makes two separate runners, each with its own switch to its own backup, and that the ledger names the model for both jobs. No build code is expected to change.
  - **Tests:** `test-assign.test.ts`, `test-assign-step.test.ts`, `models-overview.test.ts`, `build-calls.test.ts`, and the whole-flow test in `tests/e2e/models.spec.ts`, which also assigns its one tested model to Reviews code.
  - **Docs:** D76 (`docs/decisions.md`), which replaces D66's "never the writer's suggestion" rule; `CHANGELOG.md` under `[Unreleased]`; `docs/workflow-engine.md` (Test and assign rules); `docs/design-notes.md` (the new checkbox and note, and the kept difference from the design's "Must differ from the writer"); `docs/PRD.md`; `CLAUDE.md` (D1–D76 and the Test and assign entry); the phase doc; and row 8 in the progress file.
- **Out:**
  - The Use tools requirement for writing and reviewing code. The store keeps enforcing it.
  - The backup rules, including "Backup is the same model".
  - Routing, Self-hosted only and the backup switch-over.
  - The reviewer's prompt, tools and separate context.
  - A free choice of model for every job card.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| How to pick the same model when another one qualifies | A checkbox on the Reviews code card, off by default | A model list on the card; using the same model only when it is the only one |
| What is suggested first (default) | A different model when one qualifies, otherwise the writer's | Always the fastest model, even if it is the writer's |
| How the app treats the same model (default) | A plain note; nothing is blocked | An amber warning; a confirm dialog |
| Feature name, branch and base (default) | `p9-same-model-review`, `feature/p9-same-model-review`, cut from local `main` | none |

The branch also carries the three unpushed docs commits on local `main` (`b8297f1`, `c6530fb`, `1af58f8`).

## Approach

1. Change the rules in `src/shared/test-assign.ts` and their unit tests: the fallback, the reason text, and one pure function that gives the reviewer's final suggestion from the writer tick, the new checkbox and the saved assignments. The card and Save and use both read that one result, so they can't disagree.
2. Change the note rules in `src/shared/models-overview.ts` and their tests.
3. Add the checkbox and the note to the Reviews code card, as a real `input` and `label` with existing tokens.
4. Add the build test, and extend the e2e whole-flow test.
5. Update the docs and record D76.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The step is what blocks the choice: the reviewer's suggestion excludes the writer's | `src/shared/test-assign.ts`, `suggestionsOf`: `fastest('reviewer', writer.ref)` |
| The Models page only warns; it blocks nothing | `src/shared/models-overview.ts:284`, in `warningOf` |
| The store accepts the same model in both jobs; it checks only that the model was tested and passed Use tools | `src/main/models/store.ts:907`, `setAssignment` |
| A build resolves and runs each job on its own, so nothing compares the two models | `src/main/workflow/build-calls.ts`, `routesFor` and `runnerFor` |
| No other code or current doc states the rule | Search of `src`, `docs`, `tests`, `CLAUDE.md`, `README.md` and `CHANGELOG.md`: also `docs/workflow-engine.md:511`, `docs/design-notes.md:425` and D66 |

## Risks

- **The card and the saved result disagree** when Writes code is ticked or unticked after the new checkbox. One shared function feeds both, and unit tests cover each order.
- **A weaker review goes unnoticed.** The note shows on the card before saving and on the Models page afterwards.
- **The e2e test can't be confirmed locally without asking.** CI runs it on all three systems; a local run is asked for first.

## Open questions

None.
