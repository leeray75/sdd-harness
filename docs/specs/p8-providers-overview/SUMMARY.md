# Summary Report: p8-providers-overview
Ticket: none   Date: 2026-12-10
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built
The models store (D64): `models.json` in app data holds hosted providers and self-hosted servers, each one's last saved check, and a model plus a backup per job, read and written through the local environment with keys only in the secret store as `provider-<id>` (G1). A pure derivation in `src/shared/models-overview.ts` gives the provider cards, the Who does what rows with their warnings and fixed notes, and the tools table derived from `BASE_TOOLS` with a drift test (G2). Main serves it through `harness:models-overview` and pushes `harness:models-changed` after each write, with no key or secret name crossing (G3). The Models page replaces the placeholder, with the add controls disabled and a single tab, checked at 1440 by 900 against `Providers.png` (G4, G5), and the docs are updated with D64 (G6).

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/models-overview.ts | created | Shared types and the pure overview derivation | T1 |
| tests/unit/models-overview.test.ts | created | AC3 cases and the BASE_TOOLS drift test | T1 |
| src/agent/provider/address.ts | created | The D27 address rule moved out of `factory.ts` so main can use it without the SDK adapters; unchanged rule and texts | T2 |
| src/agent/provider/factory.ts | edited | Imports the moved address rule | T2 |
| src/main/models/store.ts | created | The models store (D64) | T2 |
| tests/unit/models-store.test.ts | created | AC1 and the store half of AC2 | T2 |
| src/main/models/calls.ts | created | The overview call with the sender check, and the push after each write | T3 |
| tests/unit/models-calls.test.ts | created | Sender refusal, no key in payloads, push after each write | T3 |
| src/shared/bridge.ts | edited | The two channels and the bridge's `models` member | T3 |
| src/preload/index.ts | edited | Exposes `models.overview()` and `models.onChanged()` | T3 |
| src/main/index.ts | edited | Loads the store at start, registers the call and the push | T3 |
| tests/unit/bridge.test.ts | edited | The exposed member list gains `models` | T3 |
| src/renderer/models/view.ts | created | The page's texts and update functions | T4 |
| src/renderer/models/ModelsPage.tsx | created | The Models page | T4 |
| src/renderer/models/ModelsPage.css | created | The page's layout, tokens only | T4 |
| tests/unit/models-page.test.ts | created | The rendered page and the push update | T4 |
| tests/unit/models-page-css.test.ts | created | No hex colour in the stylesheet | T4 |
| src/renderer/App.tsx | edited | Routes to the page; breadcrumb "Settings / Models and agents" | T4 |
| tsconfig.node.json | edited | Excludes the new render test | T4 |
| tsconfig.web.json | edited | Includes the new render test | T4 |
| tests/e2e/models.spec.ts | created | AC4 and the 1440 by 900 capture | T5 |
| tests/e2e/workspace.spec.ts | edited | The Models page check reads the new heading instead of the placeholder text | T5 |
| CHANGELOG.md | edited | Entry under `## [Unreleased]` | T6 |
| docs/decisions.md | edited | D64 | T6 |
| docs/design-notes.md | edited | §7 built and kept differences | T6 |
| docs/workflow-engine.md | edited | The "Models (D64)" part | T6 |
| CLAUDE.md | edited | The read list names the Models part | T6 |
| README.md | edited | Status paragraph | T6 |
| docs/PRD.md | edited | F6 "Built so far" | T6 |
| docs/phases/phase-08-progress.md | edited | Row 1 follow-ups | T6 |
| docs/phases/phase-08-models-agents-ui.md | edited | Points to the follow-ups | T6 |

Not changed but now unused: `src/renderer/shell/PlaceholderPage.tsx` and `.css` (no importer left; listed as a follow-up). `docs/workflow.md` was checked and is not stale.

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p8-providers-overview/PLAN.md | created | The approved plan | planning |
| docs/specs/p8-providers-overview/SPECS.md | created | The approved spec | planning |
| docs/specs/p8-providers-overview/SUBTASK.md | created | The child-ticket draft (not published; tracker none) | planning |
| docs/specs/p8-providers-overview/tasks.md | created | T1–T7; T4 left unticked | all |
| docs/specs/p8-providers-overview/build-ledger.md | created | The build ledger | build |
| docs/specs/p8-providers-overview/changes.md | created | The implementor's file notes | build |
| docs/specs/p8-providers-overview/SUMMARY.md | created | This report | build |

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 The store | met | `tests/unit/models-store.test.ts`; reviewer read `store.ts` |
| AC2 Keys stay out | met | `models-store.test.ts`, `models-calls.test.ts`; env-boundary test passes |
| AC3 The derivation | met | `tests/unit/models-overview.test.ts` incl. the drift test |
| AC4 The page | met | `tests/e2e/models.spec.ts` passed locally on Windows (user pre-approved); the push is covered by `models-calls.test.ts` and `models-page.test.ts`; CI pending |
| AC5 The design | met | capture `test-results/models/providers-1440x900.png` compared with Providers.png; kept differences in design-notes §7 |
| AC6 Docs | met | the G6 docs in the diff; `docs/workflow.md` confirmed not stale |
| AC7 Checks | met locally | typecheck, lint, format:check pass; `pnpm test` 3,547 passed, 69 skipped; e2e on CI pending |

## Needs a runtime check
- T4's last check: `pnpm dev` with an empty store, to see the loading state and the empty card row before the first read returns.
- The 1440 by 900 capture was compared by the implementor only.

## Review ledger
### Revision 0, round 1  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | | |

## Spec revisions
none

## Rejected findings
none

## Open issues
- T4 is unticked: its `pnpm dev` empty-store check was not run (all its other checks pass).
- Spec gaps the implementor noted and logged as follow-ups in `docs/phases/phase-08-progress.md`: server header values reach the renderer (decide in p8-add-server whether to show them); a provider's last check is kept when its address or preset changes; the tools table shows — for the planner's "Edit source files" although `BASE_TOOLS` gives it `edit_file` (the spec's fixed qualifiers); the unused placeholder page files.

## Git state
feature/p8-providers-overview; approved; committed and pushed in the commit that adds this report.

## Next steps
Approved by the user; open a pull request, merge it when CI is green, then run /sdd:close.
