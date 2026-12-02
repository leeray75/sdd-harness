# Summary Report: p5-workspace-shell

Ticket: none Date: 2026-12-02
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

- **Navigation (D50).** The app moves between four pages: Workspace, Builds, Projects and Models.
  - The rail shows on Builds, Projects and Models, with all four items enabled. The Workspace has no rail at 1024 px and wider, as Flow0Empty and Flow1Start draw it.
  - Builds and Models are placeholder pages.
  - The title bar names the page. On the Workspace it shows the project's name and location.
- **The Workspace sidebar.** It has the project switcher (a keyboard listbox with Reconnect and All projects), New feature, search, In progress (word, tone and next step from a shared table) and History (every closed feature, with `shipped · <date>`).
  - The lists come from the overview's new `history` field, pushed as before. No new IPC, and nothing polls.
  - The main column shows the selected feature's title and an empty Chat region.
- **Unreachable projects** are read-only in the Workspace, with a banner, Reconnect and a disabled New feature.
- **Ctrl/Cmd+P and Ctrl/Cmd+N** work from any page.
- **The Projects screen's** Continue planning and New feature now open the Workspace.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/project-overview.ts | edited | `history` on `ProjectOverview`; `CardAction.target`; Continue planning and New feature enabled with workspace targets | T1, T6 |
| src/main/projects/overview.ts | edited | `factsOf` builds `history` in the same pass; `list()` copies it | T1 |
| src/shared/workspace-sidebar.ts | created | Sidebar derivations (Design §3) | T2 |
| src/renderer/App.tsx | edited | Page state, title-bar location per page, Ctrl/Cmd+P and N listener, Workspace wiring | T3–T6 |
| src/renderer/shell/NavRail.tsx | edited | `current` and `onNavigate`, four enabled items, `aria-current`, the Workspace variant | T3, T4 |
| src/renderer/shell/NavRail.css | edited | Removed the disabled rule; the rail is hidden on the Workspace at ≥1024 px | T3, T4 |
| src/renderer/shell/Shell.css | edited | Flush main column; hidden-but-mounted pages | T4, T5 |
| src/renderer/shell/PlaceholderPage.tsx | created | Builds and Models placeholder pages | T3 |
| src/renderer/shell/PlaceholderPage.css | created | Token-only styles | T3 |
| src/renderer/workspace/WorkspaceScreen.tsx | created | Overview reads, selection rules, New feature item, banner, header, Chat region, location | T3–T5 |
| src/renderer/workspace/Sidebar.tsx | created | Switcher, New feature, search, lists, empty texts, Models & settings | T4 |
| src/renderer/workspace/ProjectSwitcher.tsx | created | Listbox popover with keys, outside close, Reconnect, All projects | T4 |
| src/renderer/workspace/Workspace.css | created | Token-only Workspace styles from Flow0Empty; sidebar hidden below 1024 px | T4 |
| src/renderer/projects/ProjectCard.tsx | edited | `onOpenWorkspace`; enabled actions run by target | T6 |
| src/renderer/projects/ProjectsScreen.tsx | edited | Passes `onOpenWorkspace` to the cards | T6 |
| tests/unit/workspace-sidebar.test.ts | created | Derivation tests (table rows, ordering, filter, dates, no node ids) | T2 |
| tests/unit/project-overview.test.ts | edited | `history` in the fixture; cardView tests for the targets and the two enabled actions | T1, T6 |
| tests/unit/projects-view.test.ts | edited | `history` in the fixture | T1 |
| tests/unit/projects-overview-source.test.ts | edited | `history` tests: old closed kept, no SUMMARY left out, unreachable keeps history | T1 |
| tests/e2e/workspace.spec.ts | created | The Design §9 e2e, with the unreachable SSH project per revision 1 | T7 |
| tests/e2e/projects-screen.spec.ts | edited | The rail items are now enabled | T7 |
| tests/e2e/design-tokens.spec.ts | edited | Sidebar colours are tokens; foot text contrast | T7 |
| CHANGELOG.md | edited | Workspace entry under Unreleased; Projects-screen wording | T8 |
| CLAUDE.md | edited | Item 5 names D50 and `workspace-sidebar.ts` | T8 |
| README.md | edited | Status line: phases 0–4 done, phase 5 started (it still said phase 4 was in progress) | T8 |
| docs/decisions.md | edited | D50 | T8 |
| docs/design-notes.md | edited | §7 Workspace, built part, and the kept differences | T8 |
| docs/workflow-engine.md | edited | The overview's `history`, and the sidebar derivations | T8 |
| docs/PRD.md | edited | F4 "Built so far" | T8 |
| docs/phases/phase-05-progress.md | edited | D50 added; follow-ups | T8 |

Workflow files (group 2: PLAN.md, SPECS.md, SUBTASK.md, tasks.md, build-ledger.md, changes.md, this report):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p5-workspace-shell/PLAN.md | created | The approved plan | — |
| docs/specs/p5-workspace-shell/SPECS.md | created | The approved spec, revision 1 (Design §9's unreachable fixture) | — |
| docs/specs/p5-workspace-shell/SUBTASK.md | created | The child-ticket draft (kept local, no tracker) | — |
| docs/specs/p5-workspace-shell/tasks.md | created | T1–T9, all ticked; T7 re-ticked after revision 1 | T1–T9 |
| docs/specs/p5-workspace-shell/build-ledger.md | created | Build ledger | — |
| docs/specs/p5-workspace-shell/changes.md | created | The implementor's change rows | — |
| docs/specs/p5-workspace-shell/SUMMARY.md | created | This report | — |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Pass | NavRail has four enabled items with `aria-current`; the rail is hidden on the Workspace at ≥1024 px, and the sidebar below it; All projects and Models & settings are wired; the e2e navigates. Below 1024 px is not in the e2e, because the window's minWidth is 1024 |
| AC2 | Pass | App.tsx sets the location per page, and the Workspace reports the project name and location; covered by the e2e |
| AC3 | Pass (static, plus the token e2e) | Sidebar order and styles from Flow0Empty; design-tokens e2e. Not compared with the PNG by eye |
| AC4 | Pass | `factsOf` `history` with no window; the derivation table; unit tests; pushed through `projectsChanged` |
| AC5 | Pass | `filterByName` on both lists; the switcher listbox keys, Esc and outside close return focus; the e2e |
| AC6 | Pass | One keydown listener for Ctrl/Cmd with no Alt or Shift for P and N, with `preventDefault`; the e2e |
| AC7 | Pass | Banner, the switcher's Reconnect, the disabled New feature with title and sr-only reason, a `role="alert"` refusal; the e2e with the unreachable SSH project |
| AC8 | Pass | `cardView` targets plus `onOpenWorkspace`; other actions keep `LATER_REASON`; unit tests and the e2e |
| AC9 | Pass (static) | Real button, input and label elements, shortcut-free paths; the focus ring and contrast are not checked by eye (one contrast check is in the e2e) |
| AC10 | Pass | Typecheck, lint, format:check, unit (105 files, 2370 passed, 69 skipped) and e2e (31 passed, 2 skipped), all exit 0, as reported by the implementor |
| AC11 | Pass | CHANGELOG, D50, design-notes §7, workflow-engine, PRD F4, CLAUDE.md, README, progress file; `docs/workflow.md` not stale |

## Needs a runtime check

- **The History date** (`shippedDateText`) uses elapsed milliseconds (under 6 × 24 h). Design §3 says "by the local calendar". The two can differ near midnight or a DST change: a feature shipped 6 calendar days ago, late in the evening, can still show its weekday.
- **Below 1024 px** the Workspace has no sidebar, so the switcher, search and New feature are reached only by Ctrl/Cmd+P and N. The window's minimum is 1024, so this applies only if that minimum changes.
- **When the selected project turns unreachable** while the New feature item is selected, the item stays selected until the project changes.
- **The sidebar against `docs/design/png/Flow0Empty.png` at 1440×900** has not been compared by eye. Nor has the focus ring in `pnpm dev`.

## Review ledger

Covers every revision, copied from `docs/specs/p5-workspace-shell/build-ledger.md`.

### Revision 1, round 1 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | | |

The reviewer accepted the implementor's interpretations:

1. Ctrl/Cmd+N switches to the Workspace even when New feature is disabled, and only the action is skipped (recorded in D50).
2. The Workspace stays mounted while hidden.
3. The switcher's outside close listens to `click`.
4. `CardAction.target`.
5. The rail below 1024 px is not in the e2e.
6. The e2e replaces the `pnpm dev` checks.
7. The README status fix.
8. `smoke.spec.ts` and `docs/workflow.md` are unchanged.

## Spec revisions

- **Revision 1 (from the implementation report, before any review).**
  - **The problem.** Design §9's "One unreachable project, whose root does not exist" cannot work: a local root is always reachable (D43).
  - **The user chose** to revise the spec. §9 now seeds an SSH project on a saved server that can't be reached (127.0.0.1:1, no pinned host key).
  - **Not taken:** making a missing local root unreachable (it would change D43), and covering AC7 with unit tests only. The decision is recorded in SPECS.md Open questions.

## Rejected findings

none

## Open issues

none

## Git state

Branch `feature/p5-workspace-shell`: approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push; or request changes; or not yet.
