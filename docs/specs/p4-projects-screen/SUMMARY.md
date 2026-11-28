# Summary Report: p4-projects-screen

Ticket: none   Date: 2026-11-28
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The app's first real screen. Projects is now the home page, beside a left rail (Workspace, Builds, Projects, Models), where only Projects is enabled.

- **Shared model (G1).** `src/shared/project-overview.ts` holds the overview model. Pure functions derive from it: each card's stage, state text and one action, plus Needs you, Running and Shipped this week. The texts are fixed, with no internal ids.
- **Overview source (G2).** `src/main/projects/overview.ts` builds the overview through each project's environment and caches it per project. It recomputes a project only after:
  - its spec watcher refreshes (the new `onRefresh`, through the registry's `onSpecsRefresh`);
  - its connection state changes;
  - an action runs on it.

  It then pushes `harness:projects-changed`. Nothing polls, and an unreachable project is never scanned.
- **IPC (G3).** `harness:projects-list` is read-only, with the sender check. `harness:project-action` handles Rename, Remove and Reconnect with the sender check, a strict guard and the gesture check, logs one line per call, and refuses with fixed reasons (`src/main/projects/actions.ts`).
- **The screen (G4).** It has:
  - filter tabs with counts;
  - cards with a six-segment stage bar;
  - the side panel;
  - the empty state;
  - the unreachable card, where Reconnect works.

  A card menu holds Rename and Remove, through native dialogs. The other actions are visible and disabled, each with its reason.
- **Docs and e2e (G5).** D46 and the docs record the rules. The e2e suite seeds the store through the dev-only `HARNESS_USER_DATA`.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/project-overview.ts | created | The overview model: types, labels, `cardView`, `needsYou`, `running`, `shippedThisWeek`, the stage bar helpers, filters, location and the action guard; no Node, Electron or DOM import | T1 |
| tests/unit/project-overview.test.ts | created | Every `cardView` row, the derivations, the unreachable rules, the stage bar, filters, location, the no-node-id rule, the guard | T1 |
| src/main/workflow/spec-watch.ts | edited | Optional `onRefresh`, called after each completed refresh, never after close; a throw is contained | T2 |
| src/main/projects/registry.ts | edited | `startLock(env, root, onRefresh)`, `onSpecsRefresh`, `renameProject` (through the store); close clears the refresh listeners | T2 |
| tests/unit/spec-watch.test.ts | edited | `onRefresh` cases | T2 |
| tests/unit/project-registry.test.ts | edited | The third `startLock` argument; cases for `onSpecsRefresh` and `renameProject` | T2 |
| src/main/projects/overview.ts | created | The overview source: the per-project cache, its triggers, one recompute at a time with a merged follow-up, the 7-day window, `list()`; no `node:fs` import | T3 |
| tests/unit/projects-overview-source.test.ts | created | The fake registry, scan and clock cases of AC4 | T3 |
| src/main/projects/actions.ts | created | `list(sender)` and `handle(sender, raw)`: sender, guard, gesture, then the registry call, with one log line and `invalidate` only after success | T4 |
| tests/unit/project-actions.test.ts | created | The AC5 cases | T4 |
| src/shared/bridge.ts | edited | The two invoke channels, the event channel and `HarnessBridge.projects` | T5 |
| src/preload/index.ts | edited | Exposes `projects.list`, `action` and `onChanged` (no IPC event passed on) | T5 |
| src/main/index.ts | edited | Passes `onRefresh` through (T2). `HARNESS_USER_DATA` (unpackaged, absolute, before the stores); the overview, the handler and their channels; the push to the window; close at quit (T5) | T2, T5 |
| tests/unit/bridge.test.ts | edited | The exposed keys include `projects`; a case for the project channels | T5 |
| src/renderer/App.tsx | edited | The title bar, then the rail and the Projects screen as home; the gallery stays behind `#gallery`; the version test id is kept in the rail | T6 |
| src/renderer/styles/base.css | edited | The `.sr-only` utility | T6 |
| src/renderer/shell/NavRail.tsx, NavRail.css, Shell.css | created | The left rail and the two-column shell, tokens only | T6 |
| src/renderer/projects/ProjectsScreen.tsx, ProjectsScreen.css | created | The header, filters, grid, side panel, and the empty and error states; reloads on each push with a newest-request gate | T6 |
| src/renderer/projects/ProjectCard.tsx, ProjectCard.css | created | The card, Reconnect with its refusal alert, the menu and the dialogs | T6 |
| src/renderer/projects/StageBar.tsx, StageBar.css | created | The six segments, with `role="img"` and an aria label | T6 |
| src/renderer/projects/LaterAction.tsx | created | A disabled action with a title and an sr-only reason | T6 |
| src/renderer/projects/ProjectMenu.tsx, ProjectMenu.css | created | Rename and Remove; closed by Escape or an outside click, with focus returned | T6 |
| src/renderer/projects/RenameDialog.tsx, RemoveDialog.tsx, Dialog.css | created | Native dialogs with `showModal()` | T6 |
| src/renderer/projects/view.ts | created | Plain view helpers: labels, date, tone, menu rules, the newest-request gate | T6 |
| tests/unit/projects-view.test.ts | created | The view helper tests | T6 |
| tests/e2e/projects-screen.spec.ts | created | The seeded-store e2e of AC7 and the empty state | T7 |
| tests/e2e/smoke.spec.ts | edited | The Projects heading replaces the empty-shell text; the bridge keys include `projects` | T7 |
| tests/e2e/design-tokens.spec.ts | edited | Waits for the Projects heading | T7 |
| tests/e2e/window-chrome.spec.ts | edited | The foreign-navigation test expects the h1 "Projects" (it asserted the empty shell; beyond the spec's named tests) | T7 |
| docs/decisions.md | edited | D46 · Projects screen | T8 |
| docs/workflow-engine.md | edited | The "Projects" section: the overview, the recomputes, `onRefresh`, the action channel, the bridge | T8 |
| CHANGELOG.md | edited | `[Unreleased]` Added entry | T8 |
| docs/PRD.md | edited | F3 "Built so far" | T8 |
| CLAUDE.md | edited | D1–D46, the reading list, `HARNESS_USER_DATA` | T8 |
| README.md | edited | The status line and the decisions row (D1–D46) | T8 |
| docs/phases/phase-04-progress.md | edited | A D46 bullet, follow-ups for this subtask, stale lines updated | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p4-projects-screen/PLAN.md | created | The approved plan | plan |
| docs/specs/p4-projects-screen/SPECS.md | created | The approved spec, revision 1 | plan, revision 1 |
| docs/specs/p4-projects-screen/SUBTASK.md | created | The child-ticket draft (no tracker) | plan |
| docs/specs/p4-projects-screen/tasks.md | created | T1–T9, all ticked; T1 marked revised in revision 1 | plan, all |
| docs/specs/p4-projects-screen/build-ledger.md | created | The build ledger | build |
| docs/specs/p4-projects-screen/changes.md | created | The implementor's record | build |
| docs/specs/p4-projects-screen/SUMMARY.md | created | This report | build |

Git and `changes.md` agree file for file.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 shared model | Met | `project-overview.ts` imports only shared modules; the tests cover every `cardView` row (`it.each`), every derivation and the no-node-id rule (reviewer read row by row) |
| AC2 guard | Met | Exact key sets per action, plain-object check, `isProjectId`, a name of at most 200 characters; fixed reasons (tests and review) |
| AC3 watcher and registry | Met | `onRefresh` cases in `spec-watch.test.ts`; `onSpecsRefresh` and `renameProject` cases in `project-registry.test.ts`; the existing tests pass with the new `startLock` |
| AC4 overview source | Met | `projects-overview-source.test.ts`: the 7-day boundaries, three invalidates during a run giving two scans, no scan while unreachable or with a null environment, a throwing scan, close, `list` never rejecting |
| AC5 action handler | Met | `project-actions.test.ts`: the check order, each registry call, refusals and a throw, `invalidate` only on success, one log line with no name |
| AC6 bridge | Met | Channels in `bridge.ts`, the preload, and `index.ts`; `HARNESS_USER_DATA` only unpackaged and absolute, at module load before the stores (review) |
| AC7 screen | Met | `tests/e2e/projects-screen.spec.ts` passes: home, rail, "This computer 3", Alpha's card, its disabled Approve spec with its description, `Stage: Spec, 3 of 6`, "Needs you · 1", Rename, Remove with the folder still on disk, the dev card's disabled items, the empty state |
| AC8 unreachable | Met | Unit tests on the model and `menuRules`; Reconnect is wired to `projects.action` with a `role="alert"` refusal line (review) |
| AC9 look and access | Met | No hex literal in the new CSS (grep); real controls; titles with sr-only reasons; `showModal()` dialogs with focus returned; the design-token e2e passes |
| AC10 boundary | Met | No new `node:fs`, `node:fs/promises` or `node:child_process` import under `src/main/`; `env-boundary.test.ts` passes; the human channel is unchanged |
| AC11 docs | Met | D46, workflow-engine "Projects", CHANGELOG, PRD F3, CLAUDE.md, README and the progress follow-ups (reviewer read each). Design-notes §7, the phase doc and `workflow.md` were checked; for design-notes §9, see the note below |
| AC12 checks | Met locally; CI pending | Re-run by the orchestrator after the review: typecheck, lint and format:check pass; `pnpm test` 98 files, 2140 passed, 69 skipped; `pnpm e2e` 24 passed, 2 skipped (macOS-only window cases) |

## Needs a runtime check

- The Rename and Remove e2e flows rely on the gesture tracker seeing the click before the invoke. This passed locally; CI on Windows, macOS and Linux will confirm it.
- The cost of the recompute on a container project (one full folder scan per watcher refresh). The unit tests count scans, but no live container run was done.
- Design-notes §9 still describes the no-projects state as a "Centered card with Add project". The approved spec puts the disabled Add project button in the header and the empty card has none, so design-notes was left as it is. Change it, or the screen, when the wizard (row 8) enables the button.
- `ProjectMenu`'s `aria-controls` points to a panel that exists only while the menu is open. This is harmless.

## Review ledger

### Revision 1, round 1 (PASS)

No findings. The reviewer's first pass skipped the shared model, most renderer files, the new tests and three docs. The orchestrator asked it to finish those files within round 1, and the restated review, based on them, passed.

## Spec revisions

- **Revision 1.** The implementor stopped at T1 with NEEDS-SPEC-CHANGE. §1 listed "every shipped feature of every project", but §9 tested Shipped this week with "unreachable excluded". The user chose **Revise the spec**, including unreachable projects in Shipped this week (not taken: excluding them, or marking them). The implementor's two interpretations were confirmed in Open questions: a running item's title is `<project> · <feature>`, and ties keep the registry order.

## Rejected findings

None.

## Open issues

None.

## Git state

feature/p4-projects-screen; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push. Then open the pull request and merge it when every CI job is green.
