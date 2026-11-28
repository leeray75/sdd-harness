# Plan: p4-projects-screen

Ticket: none (vibe planning; Phase 4 row 7)
Status: approved
Date: 2026-11-28

## Objective

Build the app's first real screen, Projects (F3, `docs/design/screens/Projects.dc.html`, design-notes §7 "Projects"). Each project gets a card:

- its name;
- its environment chip;
- its path;
- a six-segment stage bar;
- its state in words;
- one action, in amber for decisions.

A right panel collects Needs you items across all projects, then Running and Shipped this week. An unreachable project shows the red state with Reconnect, which works, and a read-only look. Today nothing in the renderer can reach the projects. So this subtask adds:

- a read-only project overview IPC that main pushes updates for;
- Rename, Remove and Reconnect behind the sender and gesture checks.

It also adds the left rail of the app shell, with Projects as the home screen.

## Scope

- **In:**
  - **The overview model.** A shared, pure model and mapping in `src/shared/project-overview.ts`.
    - Per project, it holds: id, name, environment kind and label (This computer, WSL, Server, Container), the location shown (the root, with an SSH project shown as `<server name>:<root>`), and the connection state (`connected | unreachable`).
    - It holds the open features. Each one has: feature slug, node, stage view, round and round limit while building, the state text and the one action.
    - It holds the features shipped in the last 7 days. Each has its slug and close time (SUMMARY.md mtime).
    - The card shows one feature: the open feature that needs a decision first, else the newest open one (by `newestMtime`). With no open feature, the card says "Nothing in progress" and the action is New feature.
  - **Node to state and action.** Fixed mapping, plain language, no internal ids:
    - `spec-drafted` → Approve spec, decision (Needs you);
    - `spec-changed` → Approve spec again, decision (Needs you);
    - `paused` → Decide (spec problem), decision (Needs you);
    - `build-done` → Review result, decision (Needs you);
    - `implementing` and `reviewing` → Watch build, "round n of N" (Running);
    - `spec-approved` → Start build;
    - `planning` and `plan-approved` → Continue planning;
    - `idle` and `closed` → no open feature.
    - Unreachable overrides all of them: the state text is "Can't reach the folder" and the action is Reconnect.
  - **Main side.**
    - `src/main/projects/overview.ts` builds each project's summary through its environment (D41). It uses `scanSpecFolders` with the project watcher's approval, and caches the result per project.
    - It recomputes a project after its spec-lock watcher refreshes and on its connection-state change (`registry.onStateChange`). Then it sends one `harness:projects-changed` event with no payload.
    - Nothing polls. An unreachable project is not scanned: it keeps its last open features, marked unreachable, or none.
    - The watcher gains a refresh listener if it has none (checked in the spec).
  - **IPC.**
    - `harness:projects-list` (invoke) returns the overview of every project, plus the counts by environment kind. It has the sender check and no gesture check, because it is read-only.
    - `harness:project-action` (invoke) takes `{ action: 'rename' | 'remove' | 'reconnect', project, name? }`. A shared guard `parseProjectActionRequest` checks it: a plain object with exact keys, a project id, and a name only for rename. Then come the sender check, the guard and the gesture check, as in the human channel (D33). Each call logs one decision line and returns fixed reasons. It goes through the registry's `removeProject`, `reconnect` and a rename (the store's `rename`, through the registry).
    - The preload bridge gains `projects.list()`, `projects.action(request)` and `projects.onChanged(cb)`.
  - **Renderer.**
    - The shell: a left rail with Workspace, Builds, Projects and Models; only Projects is enabled, and the others are disabled with "Comes in a later phase". Projects replaces the empty home page; the gallery stays behind `#gallery`.
    - The Projects screen:
      - the title and subtitle;
      - Add project, disabled until the wizard (row 8), with its reason;
      - the filter tabs All, This computer, WSL, Servers and Containers, each with its count;
      - the card grid and the right panel (Needs you · n, Running · n, Shipped this week · n).
    - The cards: decision actions are amber. Approve spec, Decide, Review result, Watch build, Start build, Continue planning and New feature are visible but disabled, with "Opens in the workspace (later phase)". Only Reconnect works.
    - A card menu has Rename (a dialog with a name field and the store's 80-character rule) and Remove. Remove confirms first: "Removes the project from the app. Its files stay where they are." The dev project shows the menu with both items disabled, because it is not in the store.
    - The empty state: no projects, with a short line and the disabled Add project.
    - The unreachable card: red border and text, Reconnect enabled, every other action and Rename disabled, and Remove enabled.
    - Dark tokens only, real buttons and dialogs, focus kept in dialogs, WCAG 2.2 AA.
  - **Tests.**
    - Unit tests for the mapping and the card's feature choice (the pure module), the action guard, the main overview (fake environment: recompute on refresh and on state change, no scan while unreachable), and the IPC handler module (the sender, guard and gesture order, fixed reasons, one log line).
    - Pure renderer view logic (filters, counts, labels) in plain `.ts` modules, unit-tested.
    - e2e: the app opens on Projects. With a seeded store and a spike-root dev project:
      - the cards, stage bar and Needs you item show;
      - the disabled actions;
      - Rename works;
      - Remove asks first, drops the card, and leaves the folder in place;
      - the empty state.
    - The e2e seeds app data through a dev-only `HARNESS_USER_DATA` (unpackaged runs only; a packaged app ignores it), set before app data is read.
  - **Docs.**
    - D46 in `docs/decisions.md`: the overview model, push not poll, the projects IPC and its checks, Reconnect as a gesture-checked call, actions wired later;
    - the `docs/workflow-engine.md` "Projects" section;
    - design-notes §7 (only if its text is stale);
    - the CHANGELOG `[Unreleased]` entry;
    - PRD F3 "Built so far";
    - CLAUDE.md (D1–D46, the reading list, `HARNESS_USER_DATA`);
    - README (decisions row, status);
    - the progress follow-ups.
- **Out:**
  - Wiring Approve spec, Decide, Review result, Watch build, Start build, Continue planning and New feature. They open in the workspace (phase 5) or the build view (phase 7). This includes calling `buildOptionsFor`, which stays a follow-up for the build start.
  - Running `runProjectChecks` from this screen; the wizard (row 8) shows the checks.
  - Rules editing and the `change-rules` handler (row 8 or later), and the Add project wizard (row 8).
  - Read-only sessions beyond the unreachable card's look: there are no sessions yet (phase 5).
  - The Workspace, Builds and Models screens.
  - Feature titles: the card shows the feature slug, because SPECS.md has no parsed title.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature, repo, base | `p4-projects-screen`, sdd-harness, `main` → `feature/p4-projects-screen` | none |
| Card actions | Reconnect works. The other actions show their real labels, disabled, with "Opens in the workspace (later phase)". Add project is disabled until row 8 | Approve spec and Approve result straight from the card through the human channel (user would approve without seeing the spec); hide the actions that have nowhere to go |
| Store writes on this screen | Rename and Remove from a card menu (Remove confirms and says the files stay), through a new projects IPC with the sender and gesture checks; rules and `change-rules` go with the wizard | Rename, Remove and a Rules dialog here; read-only here with every write in row 8 |
| Freshness | The renderer loads the list once. Main pushes `projects-changed` on a watcher refresh or a connection-state change, and the renderer reloads. No polling | The renderer polls every few seconds |
| App shell | Left rail (Workspace, Builds, Projects, Models) with only Projects enabled; Projects is home; the gallery stays behind `#gallery` | Projects screen only, no rail |
| Checks | Not run on this screen; the wizard (row 8) wires `runProjectChecks` | A Checks item in the card menu, run on demand |
| Decision record | Add D46 | Document it in `workflow-engine.md` only |
| Defaults stated, not asked | Needs you = `spec-drafted`, `spec-changed`, `paused`, `build-done`; Running = `implementing`, `reviewing`; Shipped this week = `closed` with SUMMARY.md mtime within 7 days; Reconnect gesture-checked like Rename and Remove; an e2e seeding knob `HARNESS_USER_DATA` (unpackaged only) | — |

## Approach

1. **Shared:** `src/shared/project-overview.ts`, holding the types, the node mapping and the card's feature choice, and `parseProjectActionRequest` with fixed reasons. Pure, no Node import.
2. **Main:**
   - `src/main/projects/overview.ts`: per-project summaries through the environment, cached, recomputed on watcher refresh and state change, with one change callback. Its inputs are the registry (`projects()`, `environmentOf`, `stateOf`, `onStateChange`), `scanSpecFolders`, and the watcher's approval and refresh listener.
   - `src/main/projects/actions.ts`: the IPC handler module in the style of `src/main/human/channel.ts`. It is pure and takes the sender check, the gesture tracker, the logger and the registry as deps.
   - The registry gains `renameProject`, so the store is reached only through the registry.
   - `src/main/index.ts` wires the two channels and sends the event, and handles `HARNESS_USER_DATA` (unpackaged only, before the stores load).
3. **Bridge:** `src/shared/bridge.ts` gets the channel names and the `projects` member, and `src/preload/index.ts` exposes them. The callback gets no IPC event object.
4. **Renderer:** `NavRail`, `ProjectsScreen`, `ProjectCard`, `StageBar`, `SidePanel`, `RenameDialog` and `RemoveDialog`, with CSS on the tokens. The view logic is in plain `.ts` files for unit tests. It reuses the existing `Button` and `Chip` components.
5. **Tests:** unit tests, then e2e (`tests/e2e/projects-screen.spec.ts`).
6. **Docs:** as listed in Scope.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The renderer is an empty shell, with no screen to extend | `src/renderer/App.tsx` renders "Empty shell. No screens yet." |
| A folder's stage comes from existing code | `detectFolder` in `src/shared/spec-detect.ts:57`; `stageOf` and `STAGE_IDS` in `src/shared/workflow.ts:160-205`; `scanSpecFolders` in `src/main/workflow/spec-folders.ts:220`, which returns `detection` and `newestMtime` per folder |
| The registry has what the screen needs | `projects()`, `removeProject`, `reconnect`, `stateOf`, `onStateChange` and `environmentOf` in `src/main/projects/registry.ts:77-110`; the store has `rename` (`store.ts:85`) |
| The human channel shows the check order to copy | `src/main/human/channel.ts`: sender, then guard, then gesture, then handler, with one log line |
| Only `getVersion`, the window controls and `humanAction` cross the bridge today | `src/shared/bridge.ts` |
| A project holds an SSH server id, not its name | `ProjectEnvironment` in `src/main/projects/store.ts:36`; names are in `servers.ts` |
| No renderer component test library is installed | `package.json` has `react` but no `@testing-library` or `jsdom`; the UI is covered by e2e |
| Projects are read from `userData` | `src/main/index.ts:199` (`projects.json`), `:211` (servers) |

## Risks

- **Cost on remote projects.** A watcher refresh triggers a full folder scan, which is several round trips on a container. Debounce the recompute to one per refresh, and skip it when the project is unreachable. The container live walk would show the cost; the unit tests count scans.
- **Watcher refresh listener.** The watcher may have no refresh listener yet. If it has none, the spec adds one to `createSpecLockWatcher`, a small change in a D36 module.
- **`HARNESS_USER_DATA`.** It is a new dev-only knob. If `app.setPath('userData')` runs too late, the stores read the real app data. The e2e test asserts that the seeded projects appear.
- **Disabled buttons and accessibility.** Each disabled action needs its reason, as text or `aria-describedby`. The e2e checks the accessible names.

## Open questions

None.
