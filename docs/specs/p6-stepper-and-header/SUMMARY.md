# Summary Report: p6-stepper-and-header

Ticket: none   Date: 2026-12-05
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The Workspace header now has three new parts:

- **The stage stepper**, under the feature name. Six stages, each done, current or future. The current one is blue while work is under way, and amber with "waiting on you" when the user must act, including while a planner question card is open. It is derived from the engine's node by `stepperOf` in `src/shared/stage-stepper.ts` (G1).
- **The lock chip**, which reads "Code changes allowed" while the spec is approved, and "Code locked until a spec is approved" otherwise (G2).
- **The ticket chip**, which shows SPECS.md's `ticket:`. When the ticket is an issue of the project's GitHub repository, the chip opens it through `harness:open-ticket`. Main builds and checks the URL itself and opens it with `shell.openExternal`, as D56 records (G3).

All three follow the existing overview and session pushes. The e2e test shows a file change on disk moving the stepper and switching the lock chip within 2 s (G4).

## Files changed

Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/stage-stepper.ts | created | The stepper derivation (stepperOf, STAGE_LINES) and the lock state (lockOf, LOCK_TEXTS), per Design §2. | T1 |
| tests/unit/stage-stepper.test.ts | created | Covers every current-stage row, the closed case, every path node's lock state and the no-id check (AC1, AC2, AC4). | T1 |
| src/shared/project-overview.ts | edited | Adds `ticket` to OpenFeature and ShippedFeature, and ticketTextOf (strip control characters, trim, cut to 64, trim again). | T2 |
| src/main/projects/overview.ts | edited | factsOf fills `ticket` from the parsed SPECS.md on open and shipped features. | T2 |
| src/shared/tracker.ts | edited | Adds issueNumberFor (`<n>`, `#<n>`, `<owner>/<name>#<n>` for the project's repository) and the TRACKER_TEXTS entry `noTicket` (AC7, D56). | T2, T3 |
| tests/unit/overview-ticket.test.ts | created | Tests ticketTextOf: trim, control characters, the 64-character cut (AC6). | T2 |
| tests/unit/tracker-issue-number.test.ts | created | Tests issueNumberFor: the three forms, other repositories, bad numbers, null repo (AC7). | T2 |
| tests/unit/projects-overview-source.test.ts | edited | The folder helper carries a SPECS.md ticket; existing expectations gain `ticket: ''`; a new test checks the cleaned ticket on open and shipped features. | T2 |
| tests/unit/project-overview.test.ts | edited | Fixtures gain `ticket: ''` so they match OpenFeature and ShippedFeature. | T2 |
| tests/unit/projects-view.test.ts | edited | Fixtures gain `ticket: ''`. | T2 |
| tests/unit/workspace-sidebar.test.ts | edited | Fixtures gain `ticket: ''`. | T2 |
| src/main/tracker/calls.ts | edited | Adds openTicket: sender, request shape (exactly projectId and feature), the ticket from the overview, the repository from repoOf, issueNumberFor, the D56 URL pattern, the injected opener, and an outcome-key log line (AC8). | T3 |
| src/main/tracker/service.ts | edited | Adds repoOf(projectId): the project's `owner/name` (override, else origin), or null. | T3 |
| src/shared/bridge.ts | edited | Adds the channel `harness:open-ticket` (trackerOpenTicket) and `openTicket(projectId, feature)` on the HarnessBridge type. | T3 |
| src/main/index.ts | edited | Imports shell; registers the open-ticket handler; passes ticketOf (from overview.list()), `shell.openExternal` and the logger to the tracker calls. | T3 |
| src/preload/index.ts | edited | Bridges `harness.tracker.openTicket`, which passes only `{ projectId, feature }`. | T3 |
| tests/unit/tracker-calls.test.ts | edited | Fake service gains repoOf; new tests for the open-ticket call (sender, shape, unknown or empty ticket, no repo, other repo, exact URL once, opener throws, log keys only). | T3 |
| tests/unit/tracker-shared.test.ts | edited | The fixed-text count test now expects fifteen texts, for noTicket. | T3 |
| src/renderer/workspace/StageStepper.tsx | created | The `ol` named Progress with one item per stage, aria-current on the current one, dots, labels, status lines and joining lines (Design §6). | T4 |
| src/renderer/workspace/HeaderChips.tsx | created | LockChip (allowed and locked states) and TicketChip (a button named `Open <ticket> on GitHub` only when it opens an issue of the repo; plain text otherwise) (AC9). | T4 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Header rebuilt: title row (name, ticket chip, lock chip), refusal line (role=status), stepper; the stepper input from the selection, overview and shown chat; the repository read once per project selection. | T4 |
| src/renderer/workspace/Workspace.css | edited | Header, title row, chips, refusal line and stepper styles, tokens only (no hex). | T4 |
| tests/unit/stage-stepper-render.test.ts | created | Render tests: the stepper's list and aria-current, the two ticket chip forms, the two lock states (AC3, AC9). | T4 |
| tsconfig.node.json | edited | Excludes the new .tsx render test, as it already excludes chat-blocks-render.test.ts. | T4 |
| tsconfig.web.json | edited | Includes the new .tsx render test, as it already includes chat-blocks-render.test.ts. | T4 |
| tests/e2e/stage-stepper.spec.ts | created | Scenarios (a) to (g), the ticket chip never clicked, and the 1440 by 900 screenshot under test-results/stage-stepper/. | T5 |
| docs/decisions.md | edited | Adds D56: the ticket chip opens only a GitHub issue of the project's repository, built and checked in main. | T6 |
| CHANGELOG.md | edited | Entry under `## [Unreleased]` for the stepper, the lock chip and the ticket chip. | T6 |
| docs/design-notes.md | edited | "Built so far" under §6 Stage stepper and §7 Workspace; a "Kept differences from the header design" list under §7; the stale p5 header line updated. | T6 |
| docs/workflow-engine.md | edited | The stepper and lock derivation under "Projects"; the open-ticket call and issueNumberFor under "Tracker"; the new files under "Where the code is". | T6 |
| docs/PRD.md | edited | F4's "Built so far" names the stepper, the lock chip and the ticket chip. | T6 |
| CLAUDE.md | edited | Read-before-planning item 5 names D56 and its files. | T6 |
| docs/phases/phase-06-progress.md | edited | Decisions added (D56) and the follow-ups from row 1. | T6 |

Workflow files (group 2: PLAN.md, SPECS.md, SUBTASK.md, tasks.md, build-ledger.md, changes.md, this report):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p6-stepper-and-header/PLAN.md | created | The approved plan. | planning |
| docs/specs/p6-stepper-and-header/SPECS.md | created | The approved spec. | planning |
| docs/specs/p6-stepper-and-header/SUBTASK.md | created | The child-ticket draft (not published; tracker none). | planning |
| docs/specs/p6-stepper-and-header/tasks.md | created | The tasks, T1 to T7 ticked. | T1–T7 |
| docs/specs/p6-stepper-and-header/build-ledger.md | created | The review ledger. | build |
| docs/specs/p6-stepper-and-header/changes.md | created | The implementor's file list. | build |
| docs/specs/p6-stepper-and-header/SUMMARY.md | created | This report. | build |

Git also shows the untracked `bash.exe.stackdump` in the repo root. It predates this build, it is not part of the work, and it is left out of the commit (R1-1).

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `stepperOf` in `src/shared/stage-stepper.ts` follows the Design §2 table, and closed gives six done items. `tests/unit/stage-stepper.test.ts` covers every row and the no-id check. The reviewer confirmed it. |
| AC2 | Met | `lockOf`: allowed for the five approved nodes, locked for the rest and for null. Unit tests cover all eleven nodes and null. |
| AC3 | Met, visual match needs a runtime check | Header title row and stepper in `WorkspaceScreen.tsx` and `StageStepper.tsx`: `ol aria-label="Progress"`, with aria-current on the current item only. Render test and e2e (a)–(e). The screenshot is (g). Kept differences are in design-notes §7. |
| AC4 | Met | `questionOpen` comes from `openCardOf`; a session has started when it has a start line or a message. Unit tests and reviewer check. |
| AC5 | Met | It re-derives from the existing pushes, with no new polling. e2e (b) and (c) pass within 2 s. |
| AC6 | Met | `ticketTextOf` and the `factsOf` fill; `tests/unit/overview-ticket.test.ts` and `projects-overview-source.test.ts`. |
| AC7 | Met | `issueNumberFor`; `tests/unit/tracker-issue-number.test.ts`. |
| AC8 | Met | `openTicket` in `src/main/tracker/calls.ts` runs the six steps in order, re-checks the D56 pattern, and logs outcome keys only. `tests/unit/tracker-calls.test.ts` checks the exact URL, opened once, and every refusal. |
| AC9 | Met | TicketChip is a button only when it opens an issue, plain text otherwise, and absent when empty. Render test and e2e (f). |
| AC10 | Met | No hex in the new CSS. Status is shown in words. The focus ring comes from the global `:focus-visible` rule. |
| AC11 | Met | Implementor's T7: typecheck, lint, format:check and test pass; `pnpm e2e` 66 passed, 2 skipped (macOS only). CI has not run yet. |
| AC12 | Met | CHANGELOG, D56, design-notes, workflow-engine, PRD F4, CLAUDE.md and the phase 6 progress follow-ups are all in the diff. |

## Needs a runtime check

- **The 1440 by 900 visual match** with Main and Flow3–Flow6 (AC3). The screenshot is `test-results/stage-stepper/spec-waiting-1440x900.png`, written by e2e (g). The kept differences are:
  - the header is inset by the main column's 28 px padding;
  - the nearest tokens are used for the future dot outline and the allowed lock chip;
  - there are no Models or More buttons until phase 8.
- **The 2 s latency** of e2e (b) and (c): it passed locally, and needs the CI runs on Windows, macOS and Linux.
- **The ticket chip's click** opening the real browser: e2e never clicks it, by design.
- **A chat-only session linked to a feature the overview does not list yet** reads Plan once it has started. This is the implementor's reading of a spec gap, recorded in workflow-engine.md and the follow-ups.

## Review ledger
Covers every revision, copied from `docs/specs/p6-stepper-and-header/build-ledger.md`.

### Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: untracked Git Bash crash dump not in changes.md and not ignored; a `git add -A` would commit it | minor (optional) | bash.exe.stackdump (repo root) | REJECT (the deletion) | The file is dated 2026-12-02, before this build; it is a user's crash dump, not written by the build, and out of the spec's scope. The commit risk is handled at ship by staging explicit paths. | None; no file deleted. Ship stages explicit paths. |

### Revision 0, round 2  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | The reviewer accepted the R1-1 rejection. | |

## Spec revisions

none

## Rejected findings

- **R1-1 (the deletion of `bash.exe.stackdump`):** rejected, because the file predates the build and is not this feature's to delete. It stays untracked and out of the commit. Delete it yourself, or add `*.stackdump` to `.gitignore` if you want it gone.

## Open issues

none

## Git state

Branch feature/p6-stepper-and-header; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, then commit and push. Or request changes, or choose not yet.
