# Summary Report: p8-add-server
Ticket: none   Date: 2026-12-10
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The Models page can now add, test and remove providers (G1 to G5):

- **The Add a self-hosted server card** opens a full-page wizard: step 1 has the eight preset cards, and step 2 is the Connect form with the name, address, format, key, header rows and the private flag. Step 3 is shown as a future step.
- **Test connection** runs in main (D65). It builds the provider with `createProvider`, lists the models with `listServerModels` under a timeout, and returns the model list or one fixed plain text.
- **Next** saves the server, and saves the tested listing as its last check only when the test ran with the current field values.
- **Add provider** opens a modal for an Anthropic or OpenAI key, tested against the vendor's official address.
- **Remove** on each card deletes the provider, its key and its job slots, after a confirm.

The window's snapshot now carries header names only, never values, keys or secret names (G6). Reserved headers are refused in the form and again in main (G7). The store clears a server's last check when its address, preset or format changes (G8). D65 and the docs are added (G9).

## Files changed
Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/add-server.ts | created | The pure shared rules: the eight server cards and their detail lines, the step-2 prefill and format choice, the form checks with fixed reasons (the D27 header rule refuses reserved names), the test-matches-fields rule, the fixed Test connection texts, the vendor defaults and the hosted key rule, the wizard steps and the remove question | T1, T4, T5 |
| tests/unit/add-server.test.ts | created | Unit tests for every AC1 case, and the hosted test match | T1, T5 |
| src/shared/models-overview.ts | edited | The snapshot carries a server's header names only; the derivations read the shared `ProviderSummary` fields | T2 |
| src/main/models/store.ts | edited | `update` clears a server's `lastCheck` on an address, preset or format change (AC4) | T2 |
| src/main/models/calls.ts | edited | `snapshotProviderOf` (header names only); `testConnection`, `addServer`, `addHosted` and `remove`, each with the sender check and fixed texts only | T2, T3 |
| src/shared/bridge.ts | edited | The four `harness:models-*` channels and the `models` member's four calls | T3 |
| src/preload/index.ts | edited | The `models` member's four calls | T3 |
| src/main/index.ts | edited | The four `ipcMain.handle` handlers, each passing the sender | T3 |
| tests/unit/models-calls.test.ts | edited | AC2 and AC3 | T2, T3 |
| tests/unit/models-store.test.ts | edited | AC4 | T2 |
| tests/unit/models-overview.test.ts | edited | The test helper maps store providers through `snapshotProviderOf` | T2 |
| tests/unit/models-page.test.ts | edited | The `headerNames` fixture, the enabled add controls and the Remove buttons | T2, T5 |
| tests/unit/bridge.test.ts | edited | The `models` member's keys and channels | T3 |
| tests/e2e/smoke.spec.ts | edited | The window's `models` member keys (AC6) | T3 |
| src/renderer/models/AddServerWizard.tsx | created | The wizard's steps 1 and 2, Test connection and Next | T4 |
| src/renderer/models/AddServerWizard.css | created | The wizard's layout, with dark tokens only | T4 |
| tests/unit/add-server-wizard.test.ts | created | Static-markup tests of the wizard, the dialog and the Remove question | T4, T5 |
| tsconfig.node.json | edited | Excludes the `.tsx`-importing wizard test (same pattern as models-page.test.ts) | T4 |
| tsconfig.web.json | edited | Includes the wizard test in the web program | T4 |
| src/renderer/models/ModelsPage.tsx | edited | The add controls are enabled; the page switches to the wizard; Remove on each card | T4, T5 |
| src/renderer/models/ModelsPage.css | edited | The card's action row | T5 |
| src/renderer/models/view.ts | edited | `ADD_REASON` removed | T5 |
| src/renderer/models/AddProviderDialog.tsx | created | The Add provider modal | T5 |
| src/renderer/models/RemoveProviderDialog.tsx | created | The Remove confirm modal | T5 |
| src/renderer/models/ModelsDialogs.css | created | The two modals' layout, with dark tokens only | T5 |
| tests/e2e/models.spec.ts | edited | The wizard flow against a local fake `/v1/models` server, the reserved header, Remove, the Add provider dialog, and the 1440 by 900 captures | T6 |
| docs/decisions.md | edited | D65 | T7 |
| CHANGELOG.md | edited | The entry under `## [Unreleased]` | T7 |
| CLAUDE.md | edited | Item 5's Models part names the D65 files | T7 |
| docs/workflow-engine.md | edited | The Models section | T7 |
| docs/design-notes.md | edited | The "built so far" text, and the kept differences from Models2Add | T7 |
| docs/phases/phase-08-progress.md | edited | The follow-ups settled by D65, and the new notes for row 2 | T7 |
| docs/PRD.md | edited | The F6 "Built so far" line | T7 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p8-add-server/PLAN.md | created | The approved plan | plan |
| docs/specs/p8-add-server/SPECS.md | created | The approved spec | plan |
| docs/specs/p8-add-server/SUBTASK.md | created | The child-ticket draft (not published; the tracker is off) | plan |
| docs/specs/p8-add-server/tasks.md | created | The tasks, T1 to T8 ticked | all |
| docs/specs/p8-add-server/build-ledger.md | created | The build ledger | build |
| docs/specs/p8-add-server/changes.md | created | The implementor's change rows | build |
| docs/specs/p8-add-server/SUMMARY.md | created | This report | build |

Git and `changes.md` agree on every product file. The untracked `bash.exe.stackdump` is not part of this work and stays out of the commit.

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `tests/unit/add-server.test.ts`; `pnpm test` passes |
| AC2 | Met | `tests/unit/models-calls.test.ts`: sender rejects, fake-fetch listing, the fixed texts, no key, value or address in any result, saves to `provider-<id>`, remove |
| AC3 | Met | `tests/unit/models-calls.test.ts` (snapshot with distinctive header value and key); the reviewer confirmed `snapshotProviderOf` sends header names only, for both the overview call and the push |
| AC4 | Met | `tests/unit/models-store.test.ts` |
| AC5 | Met | `tests/e2e/models.spec.ts`: the wizard flow with a local fake server (closed in `finally`), the reserved header, Remove, and the Add provider dialog; local run 6 of 6 pass |
| AC6 | Met locally | The smoke and models e2e pass locally (6 of 6); CI runs after the push |
| AC7 | Met, with kept differences | Captures at 1440 by 900 compared with `Models2Add.png`. The kept differences are in design-notes: step 2 does not redraw the type cards, and Ollama uses the design's full detail line |
| AC8 | Met | D65 and the named docs are updated; README, workflow.md, the phase doc and environments.md were confirmed not stale in `changes.md`; typecheck, lint, format:check and test pass (174 files, 3,595 passed, 69 live skipped) |

## Needs a runtime check

- The wizard at 1440 by 900 against `Models2Add.png` (AC7) is a visual comparison. Screenshots are under `test-results/models/` after a local e2e run.
- That the provider's fetch accepts the e2e fake server's `http://127.0.0.1` address. The local e2e run passed.

## Review ledger

### Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | bash.exe.stackdump (untracked, repo root) | REJECT | Predates the build; user instruction: never deleted, never committed | None; left untracked, excluded from the commit |

### Revision 0, round 2  (PASS)
No findings; the reviewer accepted the R1-1 rejection.

## Spec revisions
none

## Rejected findings

- **R1-1** (delete the untracked `bash.exe.stackdump`): rejected. The file predates the build, and your standing instruction is that it is never deleted or committed.

## Open issues

None blocking. Implementor notes, kept as follow-ups in the progress file:

- A hosted provider's vendor change keeps its last check, because the store clears it for servers only.
- If the check write fails after a server is saved, the server stays saved without a check. This is documented in `calls.ts`.
- The Ollama detail line follows the design ("OpenAI-compatible · :11434/v1"), not the spec's shorter text.
- `src/shared/models-overview.ts` was edited once with a shell `sed` replacement, not the Edit tool. The result was checked.

## Git state
feature/p8-add-server; approved; committed and pushed in the commit that adds this report

## Next steps

Approve, then commit and push. After that, open the pull request, wait for CI to pass on every job, and run `/sdd:close p8-add-server`.
