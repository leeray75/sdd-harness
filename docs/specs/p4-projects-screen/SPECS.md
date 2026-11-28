---
status: approved
ticket:
---

# p4-projects-screen

## Problem

F3 needs a Projects screen, but the renderer is an empty shell ("Empty shell. No screens yet."). Nothing that crosses the bridge reaches the projects: the store, the registry's connection state and Reconnect are all main-only. So a user cannot see their projects, their stages or the decisions waiting on them, and cannot bring back an unreachable one. The progress file's follow-ups also ask for the store's write calls behind the user-gesture check. This subtask takes rename and remove; rules go with the wizard (row 8).

## Goals

- **G1:** A shared, pure overview model. It holds each project's facts (environment, location, connection state, open features with their stage, features shipped in the last 7 days). Pure functions derive from it: the card's state text and one action, Needs you, Running and Shipped this week, with no internal id in any text.
- **G2:** Main builds the overview through each project's environment (D41). It recomputes a project only after its spec watcher refreshes, after its connection state changes, or after an action on it, and then pushes one `projects-changed` event. Nothing polls, and an unreachable project is never scanned.
- **G3:** Two new IPC calls: a read-only list, with the sender check, and a project action (`rename`, `remove`, `reconnect`), with the sender check, a strict guard and the gesture check, logged with fixed reasons, as in the human channel (D33).
- **G4:** The app shell's left rail, and the Projects screen as the home page, matching `Projects.dc.html`:
  - filter tabs;
  - cards with a six-segment stage bar, state and one action;
  - the Needs you, Running and Shipped this week panel;
  - the empty and unreachable states;
  - Rename and Remove (with a confirmation) from a card menu.

  Only Reconnect, Rename and Remove work. The other actions are visible and disabled, each with its reason.
- **G5:** D46 and the docs record these rules, and the e2e suite seeds the store through a dev-only `HARNESS_USER_DATA`.

## Non-goals

- Wiring Approve spec, Approve spec again, Decide, Review result, Watch build, Start build, Continue planning or New feature. They open in the workspace (phase 5) or the build view (phase 7). `buildOptionsFor` keeps no caller.
- Running `runProjectChecks` from this screen; the wizard (row 8) shows the checks.
- Rules editing and the `change-rules` handler; the Add project wizard (row 8). Add project is shown disabled.
- Read-only sessions: there are no sessions yet (phase 5). The unreachable card's read-only look is the whole of it here.
- The Workspace, Builds and Models screens; their rail items are disabled.
- Feature titles: the card shows the feature slug.
- Seeing changes to a spec folder that the project's watcher does not watch (see the Design's "Freshness").

## Design

### 1. Shared model: `src/shared/project-overview.ts` (new; no Node, Electron or DOM import)

```ts
export const ENVIRONMENT_KINDS = ['local', 'wsl', 'ssh', 'container'] as const;
export type EnvironmentKind = (typeof ENVIRONMENT_KINDS)[number];
export const ENVIRONMENT_LABELS: Record<EnvironmentKind, string> =
  { local: 'This computer', wsl: 'WSL', ssh: 'Server', container: 'Container' };
/** The filter tab labels, plural where the design has it. */
export const FILTER_LABELS: Record<'all' | EnvironmentKind, string> =
  { all: 'All', local: 'This computer', wsl: 'WSL', ssh: 'Servers', container: 'Containers' };

export interface OpenFeature { feature: string; node: PathId; stage: StageView; round: number | null; newestMtime: number; }
export interface ShippedFeature { feature: string; closedAt: number; } // SUMMARY.md mtime, ms
export interface ProjectOverview {
  id: string; name: string; kind: EnvironmentKind;
  location: string;            // see §2
  state: 'connected' | 'unreachable';
  removable: boolean;          // false for the dev project (not in the store)
  roundLimit: RoundLimit;
  open: OpenFeature[];         // nodes other than idle and closed
  shipped: ShippedFeature[];   // closed, closedAt within the last 7 days of the overview's `now`
}
export interface ProjectsOverview { projects: ProjectOverview[]; now: number; }
```

The derivations are pure functions in the same file:

- **`isDecision(node)`:** true for `spec-drafted`, `spec-changed`, `paused` and `build-done`.
- **`cardFeature(project)`:** the open feature to show. It is the decision feature with the newest `newestMtime` if there is one, else the newest open feature, else null.
- **`cardView(project)`:** `{ stage: StageView, stateText, action }`. Here `action` is `{ label, tone: 'decision' | 'normal', enabled, reason }`. The texts are fixed and the feature slug is the only inserted value (`<f>`):

| Condition | stage | stateText | action label | tone | enabled |
| --- | --- | --- | --- | --- | --- |
| `state === 'unreachable'` | stage of the card feature, else Start | `Can't reach the folder` | `Reconnect` | normal | yes |
| `spec-drafted` | Spec | `<f> · spec needs you` | `Approve spec` | decision | no |
| `spec-changed` | Spec | `<f> · spec changed since approval` | `Approve spec again` | decision | no |
| `paused` | Build, paused | `<f> · build paused, spec problem` | `Decide` | decision | no |
| `build-done` | Review | `<f> · result ready for review` | `Review result` | decision | no |
| `implementing`, `reviewing` | Build | `<f> · round <n> of <limit>` (`<f> · building` when round is null) | `Watch build` | normal | no |
| `spec-approved` | Build | `<f> · spec approved, build not started` | `Start build` | normal | no |
| `planning`, `plan-approved` | Plan | `<f> · planning` | `Continue planning` | normal | no |
| no open feature | Start | `Nothing in progress` | `New feature` | normal | no |

Every disabled action has the reason `Opens in the workspace in a later phase`. Reconnect has the reason `''`.

- **`needsYou(overview)`:** one item for every open decision feature of every connected project. The order is newest `newestMtime` first. Each item is `{ projectId, title: '<project name> · <f>', line, action label }`. The line is `Approve the spec`, `The spec changed since it was approved`, `Build paused for a spec problem` or `Review the result`. Unreachable projects add no item.
- **`running(overview)`:** one item for every `implementing` or `reviewing` feature of every connected project. Each item is `{ title, line }`, where the line is `Build round <n> of <limit>` or `Review round <n> of <limit>` (`Building` or `Reviewing` when the round is null).
- **`shippedThisWeek(overview)`:** every shipped feature of every project, unreachable ones included (shipped is history, and their facts stay cached, §4), with the newest `closedAt` first. Each is `{ title: '<f>', projectName, closedAt }`. The renderer formats the date.
- **`stageSegments(view)`:** six entries, each `'done' | 'current' | 'paused' | 'todo'`. Stages before the current one are done, and the current one is `current`, or `paused` when `view.paused`. `stageAriaLabel(view)` is `Stage: <stageLabel(view)>, <index+1> of 6`.
- **`filterCounts(overview)`:** `{ all, local, wsl, ssh, container }`. `filterProjects(overview, filter)` keeps the store order (the dev project first when present, as `registry.projects()` lists it).

### 2. Project action guard (same file)

```ts
export const PROJECT_ACTION_IDS = ['rename', 'remove', 'reconnect'] as const;
export type ProjectActionRequest =
  | { action: 'rename'; project: string; name: string }
  | { action: 'remove' | 'reconnect'; project: string };
export type ProjectActionResult =
  | { ok: true } | { ok: false; code: 'untrusted-sender' | 'invalid' | 'no-gesture' | 'refused'; reason: string };
export const MAX_ACTION_NAME_LENGTH = 200;
export function parseProjectActionRequest(value: unknown):
  { ok: true; request: ProjectActionRequest } | { ok: false; reason: string };
```

The guard accepts a plain object (its prototype is `Object.prototype` or null) with exactly these keys:

- `action` and `project` for remove and reconnect;
- `action`, `name` and `project` for rename.

`action` must be in the list, `project` must pass `isProjectId`, and `name` must be a string of at most 200 characters. The store makes the real name check. The reasons are fixed and never echo a value.

The location is `project.root` for every kind except SSH. An SSH project shows `<server name>:<root>` when its saved server is found, and `root` otherwise.

### 3. The spec watcher and the registry

- **`createSpecLockWatcher`** (`src/main/workflow/spec-watch.ts`) gains an optional `onRefresh?: () => void`. It is called after every completed refresh, whether or not the value changed, but never after `close()`. A throw from it is caught. Nothing else changes.
- **`createProjectRegistry`** (`src/main/projects/registry.ts`):
  - `deps.startLock` becomes `(env, root, onRefresh: () => void) => SpecLockWatcher`. The registry passes a callback that notifies its refresh listeners with the project id.
  - It adds `onSpecsRefresh(listener: (projectId: string) => void): () => void`.
  - It adds `renameProject(id, name): Promise<ProjectResult>`, which calls `store.rename` and updates the entry's project. The dev project and unknown ids get the store's refusal, or `no project with this id`.
  - `src/main/index.ts` passes `onRefresh` through to `createSpecLockWatcher`.

### 4. Main overview: `src/main/projects/overview.ts` (new)

```ts
export interface ProjectsOverviewDeps {
  registry: Pick<ProjectRegistry, 'projects' | 'environmentOf' | 'stateOf' | 'onStateChange' | 'onSpecsRefresh'>;
  scan: (env: Environment, root: string) => Promise<{ folders: SpecFolder[] }>; // scanSpecFoldersWithLock in the app
  serverName: (serverId: string) => string | null;
  now: () => number;
  onChanged: () => void;
}
export interface ProjectsOverviewSource {
  list(): Promise<ProjectsOverview>;   // computes any project not yet cached, then answers from the cache
  invalidate(projectId: string): void; // recompute this project now (after an action)
  close(): void;                        // stops both listeners; no onChanged after this
}
```

- **The cache.** Facts are cached per project id. A recompute of a project:
  - reads its state;
  - if it is `unreachable`, or its environment is null, keeps the cached `open` and `shipped` (empty when none) and sets the state;
  - otherwise calls `scan` once.

  From the folders it builds:
  - `open`: features whose `detection.node` is not `idle` or `closed`, with `detection.stage`, `detection.round` and `newestMtime`;
  - `shipped`: `closed` folders whose `SUMMARY.md` state is `present`, with `closedAt` = its `mtimeMs`, when `now() - closedAt` is from 0 to 7 days.

  A scan that throws keeps the previous facts.
- **One at a time.** Recomputes of one project run one after another. A request that arrives while one is running is merged into a single follow-up recompute.
- **Triggers.** `onSpecsRefresh(id)` and `onStateChange({ projectId })` each start a recompute of that project. Each finished recompute calls `onChanged()` once, and a throw from it is caught.
- **`list()`:**
  - builds the answer in `registry.projects()` order;
  - drops cached ids that are no longer listed;
  - computes uncached projects in parallel;
  - sets `removable` to `id !== DEV_PROJECT_ID`, `roundLimit` from the project's rules, `location` as in §2, and `now`.

  It never rejects: a failure leaves that project with empty `open` and `shipped`.
- **No other import.** The module imports no `node:fs`, `node:fs/promises` or `node:child_process`.

### 5. Project action handler: `src/main/projects/actions.ts` (new; pure, no Electron import)

`createProjectActions({ isTrustedSender, tracker, logger, registry, overview })` returns `{ list(sender), handle(sender, raw) }`.

- **`list(sender)`:** refuses an untrusted sender, throwing a fixed `Error('the call did not come from the app window')`, so the invoke rejects. Otherwise it returns `overview.list()`.
- **`handle(sender, raw)`:** the checks run in order and stop at the first refusal:
  1. **Sender.** An untrusted sender gets `untrusted-sender`, `the call did not come from the app window`.
  2. **Guard.** An invalid request gets `invalid`, with the guard's reason.
  3. **Gesture.** `tracker.consume()`. With no gesture, it returns `no-gesture`, `no user gesture in the app window just before the call`.
  4. **The registry call:** `renameProject`, `removeProject` or `reconnect`. A refusal gets `refused` with the registry's or store's fixed reason. A throw gets `refused`, `the action failed`; the throw is logged by its error name only.
- **On success:** `overview.invalidate(project)`.
- **The log line.** Each call writes exactly one line: `project action <action|invalid>: accepted|refused (<code>) project=<id>`. The project is omitted while it is unknown, and the name never appears.
- **The gesture tracker** is the one the human channel uses, so each gesture is used by one request across both channels.

### 6. Bridge, preload and main wiring

- **`src/shared/bridge.ts`:**
  - `IPC_CHANNELS.projectsList = 'harness:projects-list'` and `IPC_CHANNELS.projectAction = 'harness:project-action'`;
  - `EVENT_CHANNELS.projectsChanged = 'harness:projects-changed'`;
  - `HarnessBridge.projects: { list(): Promise<ProjectsOverview>; action(request: ProjectActionRequest): Promise<ProjectActionResult>; onChanged(cb: () => void): () => void }`.
- **`src/preload/index.ts`** exposes them. `onChanged` passes no argument to the callback.
- **`src/main/index.ts`:**
  - It creates the overview, with `scanSpecFoldersWithLock`, the server store's name lookup and `Date.now`. Its `onChanged` sends `projectsChanged` to the main window when it exists and is not destroyed.
  - It creates the action handler and registers both invoke channels with the same sender check as `humanAction`.
  - It closes the overview at quit.
- **`HARNESS_USER_DATA`.** It is read only when `!app.isPackaged`. When it is an absolute path, `app.setPath('userData', value)` runs before any `app.getPath('userData')` call and before the stores load. Otherwise it is ignored, and a packaged app always ignores it.

### 7. Renderer

- **`App.tsx`.** The title bar is unchanged. Under it, a two-column shell holds the `NavRail` and the active screen, which is Projects; the gallery stays behind `#gallery`. The version element keeps `data-testid="app-version"`, now as muted text at the foot of the rail.
- **`NavRail`.** It is `<nav aria-label="Main">`, with real buttons Workspace, Builds, Projects and Models, each with an icon and a label.
  - Projects has `aria-current="page"`.
  - The other three are `disabled`, with the title and an sr-only description `Comes in a later phase`.
- **`ProjectsScreen`.** It loads `projects.list()` on mount and again on each `projects.onChanged`; a newer response replaces an older one. It shows:
  - **The header:** the `h1` "Projects", the subtitle "Each project is a repo folder on this computer, in WSL, on a server or in a container.", and an Add project button. The button is disabled, with the reason `Comes with the Add project wizard`.
  - **The filters:** buttons with `aria-pressed`, labelled by `FILTER_LABELS` and their counts, for example "This computer 2".
  - **The grid:** a `ProjectCard` for each project in the filter.
  - **The side panel:** `<aside>` with "Needs you · n" (the line "Decisions waiting across all projects. Only you can make these."), "Running · n" and "Shipped this week · n". Each section is hidden when its count is 0, except Needs you, which shows "Nothing needs you right now."
  - **The empty state:** when there are no projects at all, it shows "No projects yet" and "Add a repo folder on this computer, in WSL, on a server or in a container." The disabled Add project button stays in the header.
  - **Load errors:** a `role="alert"` line, "The projects could not be loaded."
- **`ProjectCard`.** It is an `<article>` with a heading (the name), a `Chip` (the environment label), the location in monospace, the `StageBar`, the state text, the action button and a menu button `More actions for <name>`.
  - Decision actions use the amber accent. Disabled actions are real `disabled` buttons, with the reason as `title` and an sr-only description.
  - Unreachable cards use the error border and text tokens. Reconnect is enabled and calls `projects.action({ action: 'reconnect', project })`. On a refusal, it shows the reason in a `role="alert"` line on the card.
- **The card menu.** A popover with Rename and Remove. Escape or a click outside closes it, and focus returns to the menu button.
  - Rename is disabled for `removable: false` (reason `This project comes from the dev settings`), and for unreachable projects (reason `Reconnect first`).
  - Remove is disabled only for `removable: false`.
- **`RenameDialog`.** A native `<dialog>` opened with `showModal()`, holding a labelled name input (prefilled, `maxLength` 80), Save and Cancel. Save sends `rename`. A refusal shows its reason in the dialog, and success closes it.
- **`RemoveDialog`.** A native `<dialog>` with the text "Remove <name> from the app? Its files stay where they are." and the buttons Remove and Cancel. Remove sends `remove`. Success closes the dialog, and the list reloads on the pushed event.
- **`StageBar`.** Six segments with `role="img"` and `aria-label` from `stageAriaLabel`. The colours: done is the success token, current is the accent token, paused is the amber token, and todo is the border token.
- **Styles.** CSS uses only the tokens in `src/renderer/styles/tokens.css` (no ad-hoc hex), and the existing `Button` and `Chip` components are reused. The view logic that is not a component is in plain `.ts` files under `src/renderer/projects/` (for example the date format `Nov 12`, via `toLocaleDateString('en-US', { month: 'short', day: 'numeric' })`), and is unit-tested.

### 8. Freshness

A project's watcher watches `docs/specs/` and the locked feature's folder (D36). A refresh therefore follows:

- a change to the state file or to the spec-folder list;
- a change in the locked feature's folder, which includes its ledger during a build.

A change inside another feature's folder (for example a PLAN.md status) shows at the project's next refresh, connection-state change or action. This limit is recorded in D46 and the follow-ups, and nothing polls to hide it.

### 9. Tests

- **`tests/unit/project-overview.test.ts`:** every row of the `cardView` table, `cardFeature` precedence, `needsYou` and `running` (order, unreachable excluded), `shippedThisWeek` (order, unreachable included), `stageSegments` and `stageAriaLabel`, filters and counts, location for each kind (SSH with and without a server name), and the guard (each key set, extra keys, non-plain objects, bad ids, a long name, reasons that echo nothing).
- **`tests/unit/projects-overview-source.test.ts`:** a fake registry and a fake scan that records its calls. It covers:
  - list order and caching;
  - recompute on a refresh and on a state change, each followed by one `onChanged`;
  - no scan while unreachable or with a null environment, keeping the last facts;
  - the 7-day shipped window;
  - a throwing scan keeping the previous facts;
  - the merged follow-up recompute;
  - dropping removed projects;
  - no `onChanged` after `close()`.
- **`tests/unit/project-actions.test.ts`:**
  - the order of the checks: the sender, then the guard, then the gesture (the tracker is not consumed on an invalid request);
  - each registry call, refusals and a throw;
  - `invalidate` only on success;
  - exactly one log line per call, with no name in it;
  - `list` refusing an untrusted sender.
- **The existing registry and watcher tests** gain `renameProject`, `onSpecsRefresh` and `onRefresh` cases, and the `startLock` fakes are updated to the new signature.
- **`tests/unit/projects-view.test.ts`:** the renderer's plain `.ts` view helpers.
- **`tests/e2e/projects-screen.spec.ts`:** temp user data through `HARNESS_USER_DATA`, seeded with a `projects.json` in the store's own format (two local projects with temp roots), and `HARNESS_SPIKE_ROOT` set to a third temp folder (the dev project). One project's root has `docs/specs/feat-a/SPECS.md` with no lock, which makes `spec-drafted`. It asserts:
  - Projects is the first screen;
  - the rail's current item and the disabled items;
  - the filter "This computer 3";
  - the spec-drafted card's state text, its disabled "Approve spec" and its stage bar label `Stage: Spec, 3 of 6`;
  - "Needs you · 1" with that item;
  - Rename through the dialog updates the card;
  - Remove asks first, then the card is gone and the folder still exists;
  - the dev card's Rename and Remove are disabled.

  A second launch with empty user data and no spike root shows the empty state.
- **The smoke and design-token e2e tests** are updated only where they asserted the old empty-shell text.

### 10. Docs

- **`docs/decisions.md`:** D46, Projects screen. It covers the overview model and the derivations in the shared module; push not poll, with the freshness limit; the two IPC channels and their checks; Reconnect, Rename and Remove as gesture-checked actions (not human-only actions under D3); the other actions shown disabled until their phase; and `HARNESS_USER_DATA`, unpackaged only.
- **`docs/workflow-engine.md`:** its "Projects" section covers the overview, the action channel and the watcher's `onRefresh`.
- **`docs/design-notes.md` §7 "Projects":** updated only if a sentence is now wrong.
- **`CHANGELOG.md`:** an `[Unreleased]` Added entry.
- **`docs/PRD.md`:** F3 "Built so far".
- **`CLAUDE.md`:** D1–D46; the reading list names the overview and the actions; the commands section names `HARNESS_USER_DATA` (e2e only, unpackaged).
- **`README.md`:** the status line and the decisions row.
- **`docs/phases/phase-04-progress.md`:**
  - a D46 bullet;
  - the follow-ups: the store-write follow-up is half done (rename and remove; rules open); `buildOptionsFor` still has no caller; the checks are still for row 8; the freshness limit; the disabled actions wait for phases 5 and 7; the e2e test that adds a project through the store is now done (it seeds the store file).
- **The phase doc and `docs/workflow.md`** are checked for stale text.

## Acceptance criteria

- **AC1 — Shared model:** `src/shared/project-overview.ts` has no Node, Electron or DOM import and exports the types, labels, derivations and guard of Design §1–2. Unit tests cover every row of the `cardView` table and every derivation, and no derived text contains a node id.
- **AC2 — Guard:** `parseProjectActionRequest` accepts exactly the three request shapes and refuses:
  - extra or missing keys;
  - a non-plain object;
  - a bad project id;
  - a non-string or over-long name;
  - an unknown action.

  Its reasons never contain a value from the input (unit tests).
- **AC3 — Watcher and registry:**
  - `onRefresh` fires after each completed refresh, even with an unchanged value, never after `close()`, and a throw from it is contained;
  - the registry's `onSpecsRefresh` reports the project id, and `renameProject` renames through the store and refuses the dev project and unknown ids;
  - the existing registry and watcher tests pass with the new `startLock` signature.
- **AC4 — Overview source:** unit tests show:
  - recompute only on a refresh, a state change, `invalidate` or a first `list`;
  - one `onChanged` per finished recompute;
  - no scan for an unreachable project or a null environment (the fake counts scans), with the last facts kept;
  - shipped limited to 7 days;
  - a throwing scan keeping the previous facts;
  - concurrent requests merged;
  - removed projects dropped;
  - silence after `close()`;
  - `list()` never rejecting.
- **AC5 — Action handler:** unit tests show:
  - the order sender, then guard, then gesture, with no gesture consumed on an untrusted or invalid call;
  - each action calling its registry method;
  - fixed reasons for each refusal and for a throw;
  - `invalidate` only after success;
  - exactly one log line per call, never containing the name;
  - `list` rejecting an untrusted sender.
- **AC6 — Bridge:**
  - the two invoke channels and the event channel are in `bridge.ts`, exposed by the preload, and handled or sent in `src/main/index.ts`;
  - `onChanged`'s callback gets no IPC event;
  - `HARNESS_USER_DATA` is honoured only unpackaged, with an absolute path, before the stores load.
- **AC7 — Screen:** the e2e test passes on the seeded store. It shows:
  - Projects as home;
  - the rail state;
  - the filter counts;
  - the card's state text, the disabled decision action with its reason, and the stage bar label;
  - the Needs you item;
  - Rename updating the card;
  - Remove confirming, then dropping the card and leaving the folder on disk;
  - the dev card's disabled menu items;
  - the empty state on a second launch.
- **AC8 — Unreachable:** unit tests on the pure model show:
  - the unreachable card is "Can't reach the folder" with an enabled Reconnect;
  - Rename is disabled with "Reconnect first";
  - Remove stays enabled;
  - an unreachable project adds nothing to Needs you or Running.

  The card code wires Reconnect to `projects.action({ action: 'reconnect', … })` and shows a refusal in a `role="alert"` line (reviewed in code).
- **AC9 — Look and access:**
  - the renderer CSS uses only token variables (no hex literal in the new CSS files);
  - every control is a real `button`, `input` or `dialog`;
  - each disabled action has a visible-on-hover title and an sr-only reason;
  - the dialogs use `showModal()` and return focus;
  - the existing design-token e2e test passes.
- **AC10 — Boundary:** no new file under `src/main/` imports `node:fs`, `node:fs/promises` or `node:child_process`, and `tests/unit/env-boundary.test.ts` passes. No new agent tool, and no human-only action is added or wired; the human channel is unchanged.
- **AC11 — Docs:**
  - D46 is in `docs/decisions.md`;
  - the workflow-engine "Projects" section is updated;
  - the CHANGELOG `[Unreleased]` entry;
  - PRD F3 "Built so far", CLAUDE.md (D1–D46, the reading list, `HARNESS_USER_DATA`), README and the progress follow-ups are updated;
  - the design-notes, the phase doc and `workflow.md` are checked, and no doc is stale.
- **AC12 — Checks:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.

## Open questions

- 2026-11-28, revision 1: Shipped this week includes the cached shipped features of unreachable projects; Needs you and Running still exclude them. §1 and §9 now say so (they disagreed). Not taken: excluding them, or including them marked unreachable.
- 2026-11-28, revision 1 (the implementor's interpretations, confirmed): a running item's title is `<project name> · <f>`, as in Needs you; ties on `newestMtime` in `needsYou` and `running` keep the registry's project order (a stable sort).
