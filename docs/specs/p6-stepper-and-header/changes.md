# Changes: p6-stepper-and-header

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/stage-stepper.ts | created | The stepper derivation (stepperOf, STAGE_LINES) and the lock state (lockOf, LOCK_TEXTS), per Design §2. | T1 |
| tests/unit/stage-stepper.test.ts | created | Covers every current-stage row, the closed case, every path node's lock state and the no-id check (AC1, AC2, AC4). | T1 |
| src/shared/project-overview.ts | edited | Adds `ticket` to OpenFeature and ShippedFeature, and ticketTextOf (strip control characters, trim, cut to 64, trim again). | T2 |
| src/main/projects/overview.ts | edited | factsOf fills `ticket` from the parsed SPECS.md on open and shipped features. | T2 |
| src/shared/tracker.ts | edited | Adds issueNumberFor (`<n>`, `#<n>`, `<owner>/<name>#<n>` for the project's repository) and the TRACKER_TEXTS entry `noTicket` (AC7, D56). | T2, T3 |
| tests/unit/overview-ticket.test.ts | created | Tests ticketTextOf: trim, control characters, the 64-character cut (AC6). | T2 |
| tests/unit/tracker-issue-number.test.ts | created | Tests issueNumberFor: the three forms, other repositories, bad numbers, null repo (AC7). | T2 |
| tests/unit/projects-overview-source.test.ts | edited | The folder helper carries a SPECS.md ticket (its parsed value was `{}`, which factsOf would now read); existing expectations gain `ticket: ''`; a new test checks the cleaned ticket on open and shipped features. | T2 |
| tests/unit/project-overview.test.ts | edited | Fixtures gain `ticket: ''` so they match OpenFeature and ShippedFeature. | T2 |
| tests/unit/projects-view.test.ts | edited | Fixtures gain `ticket: ''`. | T2 |
| tests/unit/workspace-sidebar.test.ts | edited | Fixtures gain `ticket: ''`. | T2 |
| src/main/tracker/calls.ts | edited | Adds openTicket: sender, request shape (exactly projectId and feature), the ticket from the overview, the repository from repoOf, issueNumberFor, the D56 URL pattern, the injected opener, and an outcome-key log line (AC8). | T3 |
| src/main/tracker/service.ts | edited | Adds repoOf(projectId): the project's `owner/name` (override, else origin), or null. | T3 |
| src/shared/bridge.ts | edited | Adds the channel `harness:open-ticket` (trackerOpenTicket) and `openTicket(projectId, feature)` on the HarnessBridge type. | T3 |
| src/main/index.ts | edited | Imports shell; registers the open-ticket handler; passes ticketOf (from overview.list()), `shell.openExternal` and the logger to the tracker calls. | T3 |
| src/preload/index.ts | edited | Bridges `harness.tracker.openTicket`, which passes only `{ projectId, feature }`. | T3 |
| tests/unit/tracker-calls.test.ts | edited | Fake service gains repoOf; callsWith supplies the new deps; new tests for the open-ticket call (sender, shape, unknown or empty ticket, no repo, other repo, exact URL once, opener throws, log keys only). | T3 |
| tests/unit/tracker-shared.test.ts | edited | The fixed-text count test now expects fifteen texts, for noTicket. | T3 |
| src/renderer/workspace/StageStepper.tsx | created | The `ol` named Progress with one item per stage, aria-current on the current one, dots, labels, status lines and joining lines (Design §6). | T4 |
| src/renderer/workspace/HeaderChips.tsx | created | LockChip (allowed and locked states) and TicketChip (a button named `Open <ticket> on GitHub` only when it opens an issue of the repo; plain text otherwise) (AC9). | T4 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Header rebuilt: title row (name, ticket chip, lock chip), refusal line (role=status), stepper. Derives the stepper input from the selection, overview and shown chat; reads the repository once per project selection; calls openTicket. | T4 |
| src/renderer/workspace/Workspace.css | edited | Header, title row, chips, refusal line and stepper styles, tokens only (no hex). | T4 |
| tests/unit/stage-stepper-render.test.ts | created | Render tests: the stepper's list and aria-current, the two ticket chip forms, the two lock states (AC3, AC9). | T4 |
| tsconfig.node.json | edited | Excludes tests/unit/stage-stepper-render.test.ts, as it already excludes chat-blocks-render.test.ts, because it imports .tsx components. | T4 |
| tsconfig.web.json | edited | Includes tests/unit/stage-stepper-render.test.ts, as it already includes chat-blocks-render.test.ts. | T4 |
| tests/e2e/stage-stepper.spec.ts | created | Scenarios (a) to (g): PLAN.md only, SPECS.md on disk, the approval lock, a closed feature from History, New feature, the ticket chip as a button (never clicked), and the 1440 by 900 screenshot under test-results/stage-stepper/. | T5 |
| docs/decisions.md | edited | Adds D56: the ticket chip opens only a GitHub issue of the project's repository, built and checked in main. | T6 |
| CHANGELOG.md | edited | Entry under `## [Unreleased]` for the stepper, the lock chip and the ticket chip. | T6 |
| docs/design-notes.md | edited | "Built so far" under §6 Stage stepper and §7 Workspace; a "Kept differences from the header design" list under §7; the p5 header line updated, as it is no longer true. | T6 |
| docs/workflow-engine.md | edited | The stepper and lock derivation under "Projects"; the open-ticket call and issueNumberFor under "Tracker" (channel count now six); the new files under "Where the code is". | T6 |
| docs/PRD.md | edited | F4's "Built so far" names the stepper, the lock chip and the ticket chip. | T6 |
| CLAUDE.md | edited | Read-before-planning item 5 names D56 and its files. | T6 |
| docs/phases/phase-06-progress.md | edited | Decisions added (D56) and the follow-ups from row 1. The row's status is left for the merge. | T6 |
| docs/specs/p6-stepper-and-header/tasks.md | edited | Ticks T1 to T7 after each check passed. | T1, T2, T3, T4, T5, T6, T7 |
