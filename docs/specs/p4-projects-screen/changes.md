# Changes: p4-projects-screen

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/main/workflow/spec-watch.ts | edited | Added the optional `onRefresh` option, called after each completed refresh (also when the value is unchanged), never after close(), with a throw contained. | T2 |
| src/main/projects/registry.ts | edited | `startLock` now takes `onRefresh`, which notifies the new `onSpecsRefresh` listeners with the project id; added `renameProject` (through the store, updating the entry) and `onSpecsRefresh`; close() clears the refresh listeners. | T2 |
| src/main/index.ts | edited | T2: the `startLock` wiring passes `onRefresh` through to `createSpecLockWatcher`. T5: the `HARNESS_USER_DATA` override (unpackaged, absolute path, before any store loads); the overview and the action handler built in setUpProjects, with the overview's onChanged sending `projectsChanged` to the main window; the two invoke handlers with the same sender check as the human channel; the overview closed at quit. | T2, T5 |
| tests/unit/project-registry.test.ts | edited | The `startLock` fake takes the third argument and records it; the `startLock` call expectations accept it; new cases for `onSpecsRefresh`, listener isolation, `close()`, `renameProject` (rename, dev and unknown refusals, empty name). Prettier applied. | T2 |
| tests/unit/spec-watch.test.ts | edited | New cases: `onRefresh` after each refresh with an unchanged value, not after close() for a queued refresh, a throwing `onRefresh` contained. | T2 |
| docs/specs/p4-projects-screen/changes.md | created | This record of the build's changes. | T2 |
| docs/specs/p4-projects-screen/tasks.md | edited | Ticked T1 to T9, each after its check passed (T9 is the full set: typecheck, lint, format:check, test and e2e). | T1 to T9 |
| src/shared/project-overview.ts | created | The shared overview model: types, labels, filters, the card view, needsYou, running, shippedThisWeek, the stage bar helpers, filter counts, the location helper and the project action guard (Design §1-2). No Node, Electron or DOM import. | T1 |
| tests/unit/project-overview.test.ts | created | Unit tests for every cardView row, the derivations, the unreachable rules, the stage bar, filters, location, the no-node-id rule and the guard. | T1 |
| src/main/projects/overview.ts | created | The main-side overview source: per-project facts from the scan through the environment, the recompute triggers (spec refresh, state change, invalidate), one recompute at a time with a merged follow-up, the 7-day shipped window, and list(). No node:fs import. | T3 |
| tests/unit/projects-overview-source.test.ts | created | Fake registry, scan and clock: caching and order, triggers with one onChanged each, no scan while unreachable or without an environment, the window, a throwing scan, merged recomputes, dropped projects, silence after close, list never rejecting. | T3 |
| src/main/projects/actions.ts | created | The project action channel: list(sender) and handle(sender, raw) with the sender, guard, gesture and registry checks in order; one decision line per call with no name; invalidate only after success. A throw adds its error name to the one line (`error=<name>`). No Electron import. | T4 |
| tests/unit/project-actions.test.ts | created | The order of the checks, each registry call, refusals and a throw, invalidate only on success, one log line per call with no name, list rejecting an untrusted sender. | T4 |
| src/shared/bridge.ts | edited | Added the projects and project-action invoke channels, the projects-changed event channel, and the `projects` member of HarnessBridge (list, action, onChanged). | T5 |
| src/preload/index.ts | edited | Exposes `projects.list`, `projects.action` and `projects.onChanged`; onChanged's callback receives no argument. | T5 |
| tests/unit/bridge.test.ts | edited | The exposed-keys test now includes `projects` (the bridge gained the member the spec adds); a case checks the project channel names and that onChanged returns a stop function. | T5 |
| src/renderer/projects/view.ts | created | Plain view helpers: filter labels with counts, section headings, the shipped date (en-US), the card tone, the menu's rules with their reasons, and the newest-request gate. No React or DOM. | T6 |
| tests/unit/projects-view.test.ts | created | Unit tests for the view helpers (labels, date, tone, menu rules, the gate). | T6 |
| src/renderer/shell/NavRail.tsx | created | The left rail: `nav` Main with real buttons Workspace, Builds, Projects (aria-current) and Models (disabled, with the later-phase reason), and the version at its foot. | T6 |
| src/renderer/shell/NavRail.css | created | Rail styles, tokens only. | T6 |
| src/renderer/shell/Shell.css | created | The two-column shell under the title bar. | T6 |
| src/renderer/projects/ProjectsScreen.tsx | created | The Projects screen: header with the disabled Add project button, filter buttons with aria-pressed, the card grid, the empty and error states, and the side panel (Needs you, Running, Shipped this week). Loads on mount and on each pushed change; only the newest response is shown. | T6 |
| src/renderer/projects/ProjectsScreen.css | created | Screen layout and panel styles, tokens only. | T6 |
| src/renderer/projects/ProjectCard.tsx | created | The card: name, environment chip, location, stage bar, state text, one action (Reconnect enabled; others disabled with reason), refusal alert, and the rename and remove dialogs. | T6 |
| src/renderer/projects/ProjectCard.css | created | Card styles by tone, tokens only. | T6 |
| src/renderer/projects/StageBar.tsx | created | The six-segment stage bar with role img and the stage's aria label. | T6 |
| src/renderer/projects/StageBar.css | created | Segment colours: done, current, paused and todo tokens. | T6 |
| src/renderer/projects/LaterAction.tsx | created | A visible action not wired in this subtask: a real disabled button with the reason as title and an sr-only description. | T6 |
| src/renderer/projects/ProjectMenu.tsx | created | The card menu: Rename and Remove, closed by Escape or an outside click, focus back on its button. Disabled items carry their reason. | T6 |
| src/renderer/projects/ProjectMenu.css | created | Menu styles, tokens only. | T6 |
| src/renderer/projects/RenameDialog.tsx | created | Native dialog with showModal(): a labelled name input (80 max), Save sends rename, a refusal shows in the dialog, success closes it. | T6 |
| src/renderer/projects/RemoveDialog.tsx | created | Native dialog with showModal(): the confirmation text, Remove sends remove, Cancel closes. | T6 |
| src/renderer/projects/Dialog.css | created | Dialog styles, tokens only. | T6 |
| src/renderer/App.tsx | edited | The title bar, then the shell: the NavRail beside the Projects screen as the home page. The gallery stays behind #gallery; the version element keeps its test id, now in the rail. | T6 |
| src/renderer/styles/base.css | edited | Added the `.sr-only` utility for the screen-reader reasons. | T6 |
| tests/e2e/projects-screen.spec.ts | created | The seeded store through HARNESS_USER_DATA (two local projects, temp roots) with HARNESS_SPIKE_ROOT as the dev project: Projects as home, the rail, the filter counts, Alpha's card and Needs you, Rename, Remove (cancel and confirm, folder kept), the disabled dev menu items, and the empty state on a second launch. | T7 |
| tests/e2e/smoke.spec.ts | edited | The shell assertion now looks for the Projects heading (the empty shell's text is gone), and the bridge's exact member list includes `projects`. | T7 |
| tests/e2e/design-tokens.spec.ts | edited | The shell test waits for the Projects heading instead of the empty shell's "SDD Harness" heading. | T7 |
| tests/e2e/window-chrome.spec.ts | edited | The foreign-navigation test expects the first h1 to be Projects (it asserted the empty shell's text). | T7 |
| docs/decisions.md | edited | D46 added: the overview model, push not poll with the freshness limit, the two IPC calls and their checks, gesture-checked actions (not human-only), the disabled actions, shipped of unreachable projects, and `HARNESS_USER_DATA`. | T8 |
| CHANGELOG.md | edited | An `Added` entry under `[Unreleased]` for the Projects screen. | T8 |
| docs/PRD.md | edited | F3 "Built so far": the Projects screen is built, its other actions wait for later phases, and the project checks sentence no longer says the projects screen shows them. | T8 |
| CLAUDE.md | edited | D1–D46; the reading list names the overview, the derivations, the action channel and the refresh callback (D46); a section on `HARNESS_USER_DATA` (dev and e2e only, unpackaged). | T8 |
| README.md | edited | The status line names the seventh subtask (D46); the decisions row reads D1–D46. | T8 |
| docs/workflow-engine.md | edited | The "Projects" section: the overview, its derivations, the main-side recomputes, the watcher's refresh callback, the action channel and its checks, and the bridge members. | T8 |
| docs/phases/phase-04-progress.md | edited | A D46 bullet under the decisions; a follow-ups group for this subtask; the stale lines updated (the `buildOptionsFor` caller, the store-write item, the e2e seed item, the "not wired" item, and the row 7/8 checks item). | T8 |

Checked and left unchanged: `docs/design-notes.md` §7 (its Projects sentences still hold), §9 ("No projects" says "Centered card with Add project"; the screen's empty card has no button, and its Add project button is disabled in the header, as Design §7 states), `docs/workflow.md` (no projects text), and `docs/phases/phase-04-projects.md` (the plan, which points to the progress file's split).

## Revision 1 interpretations (decided by the implementor, confirmed in the spec's Open questions)

- The running item's title is `<project name> · <feature slug>`, as in Needs you.
- In needsYou and running, ties on newestMtime keep the registry order (stable sort). Running is sorted newest first.
- `shippedThisWeek` includes unreachable projects' cached shipped features, newest closedAt first (revision 1).
- T4: a throw is logged on the one decision line, as `project action <action>: refused (refused) project=<id> error=<ErrorName>`. The spec gives the error name without a place for it, so it is appended to that line rather than written as a second line.
- T6: the Remove menu item is disabled for the dev project with the dev reason, as the spec gives no reason for Remove. Rename's dev reason is checked before the unreachable one.
- T6: a Needs you item's action label is the decision's own label (Approve spec, Approve spec again, Decide, Review result), and it is a disabled button with the later-phase reason.
- T5: the bridge's exposed-keys test and the smoke test's key list now include `projects`, and the window-chrome and design-tokens tests look for the Projects heading, since each asserted the old empty shell.
