# Plan: p5-workspace-shell

Ticket: none (vibe planning; Phase 5 row 1)
Status: approved
Date: 2026-12-02

## Objective

Phase 5 builds the Workspace, the page where a feature is planned and chatted about. This subtask builds its frame: navigation between the app's four pages, the Workspace layout, and its sidebar. The sidebar has the project switcher, New feature, search, and the In progress and History lists, all derived from the selected project's spec folders and pushed from main. The main column shows the selected feature's title, with an empty area that `p5-chat-sessions` fills. A project whose environment is unreachable is marked read-only, which starts the F3 criterion carried from phase 4.

## Scope

- **In:**
  - **Navigation (D50).**
    - The four pages: Workspace, Builds, Projects and Models.
    - Builds and Models are placeholder pages, saying they come in a later phase.
    - The rail (64 px, labels) shows on Builds, Projects and Models, and lists all four pages, Workspace included. It is real buttons, and the current page has `aria-current="page"`.
    - The Workspace has no rail at 1024 px and wider, as Flow0Empty and Flow1Start draw it. The sidebar's project switcher has "All projects" (opens Projects), and "Models & settings" at the sidebar's foot opens Models.
    - Below 1024 px the Workspace sidebar collapses to the rail (design-notes §5), and the rail's Workspace item is current.
  - **Title bar.**
    - On the Workspace: the selected project's name, then its location (the root, or `<server>:<root>`, as `locationOf` gives it), with the current crumb highlighted.
    - On the other pages: the page name (`Projects`, `Builds`, `Models`). The Add project wizard keeps `Projects / Add project`.
  - **Workspace layout.** A sidebar of 248–272 px, then the main column. The main column's header has the feature's title only: no stepper, chips or Models button. Under the header is an empty chat area that later subtasks fill.
  - **Sidebar (Flow0Empty, Flow1Start).**
    - **Project switcher.** A button showing the project's initial tile, its name and the environment label (`WSL`, `This computer` and so on). It opens a popover listing every project, each with its name, environment and state, plus "All projects". Unreachable projects show "Can't reach the folder" with Reconnect. Arrow keys move through it, Enter picks, and Esc closes it and returns focus. Ctrl/Cmd+P opens it from any page, switching to the Workspace first.
    - **New feature.** The primary button, also Ctrl/Cmd+N from any page. It adds one unsaved "New feature" item at the top of In progress (status `start`, next step "Pick where it comes from") and selects it. The main column's title is "New feature". The start screen itself is `p5-new-feature-flow`. The item lasts until the project changes or the app restarts; sessions persist it later.
    - **Search.** "Search features and chats" filters both lists by a case-insensitive substring of the feature name. With no match, a "No features match" line shows.
    - **In progress.** The selected project's open features, newest first. Each is a two-line item: the name, then a status word right-aligned and the next step (table below). The active item has the `accent/soft` background and the `#2B3E5E` border token.
    - **History.** Every closed feature with a SUMMARY.md, newest first, one line each: the name, then `shipped · <date>`. The date is the weekday (`Mon`) within the last 6 days, and `Nov 12` (month and day) before that. Chat-only items wait for sessions.
    - **Selecting.** A feature from either list opens it in the main column (title only).
    - **Empty states.** No projects: the sidebar says so, with Add project (opens the wizard). No features yet: one muted line under In progress.
  - **Status words and next steps,** derived in shared code from the node, with the fixed texts below. The feature slug is the only inserted value.

    | Node | Word | Tone | Next step |
    | --- | --- | --- | --- |
    | (unsaved new feature) | start | blue | Pick where it comes from |
    | planning | planning | blue | Planning with you |
    | plan-approved | planning | blue | Plan approved, spec next |
    | spec-drafted | needs you | amber | Approve the spec |
    | spec-changed | needs you | amber | Spec edited, approve again |
    | spec-approved | ready | blue | Start the build |
    | implementing | building | blue | Build round n of L (or Building) |
    | reviewing | building | blue | Review round n of L (or Reviewing) |
    | paused | needs you | amber | Build paused, spec problem |
    | build-done | needs you | amber | Review the result |

  - **The overview gains a `history` list:** every closed feature with a SUMMARY.md and its date, with no time window. It is built in the same scan as today, so it is pushed through the existing `projectsChanged` event within the watcher's refresh (D46): nothing polls. `shipped`, with its 7-day window, is unchanged.
  - **Workspace view state in the renderer.** The page, the selected project, the selected feature and the unsaved new-feature item live in the renderer. The first project shown is the first connected one in overview order, or else the first one. Nothing is stored: restoring on reopen is `p5-chat-sessions`.
  - **Unreachable project (F3, from phase 4).**
    - In the switcher: the state, with Reconnect (the existing gesture-checked project action).
    - In the Workspace: a read-only banner ("Can't reach the folder. Read-only until it reconnects", with Reconnect). New feature is disabled, with the reason as its title and an sr-only description. The cached lists stay visible and selectable.
  - **The Projects screen.** Continue planning (opens the Workspace on that project and feature) and New feature (opens the Workspace on that project with a new-feature item) become enabled. The other later actions stay disabled.
  - **Tests.**
    - Unit tests: the sidebar derivations (word, tone, next step, ordering, the search filter, history dates) and the overview's `history`.
    - An e2e test: navigate with the rail, switch project with the switcher and the keyboard, select a feature, the search filter, Ctrl/Cmd+N, an unreachable project's read-only state, and Continue planning from the Projects screen.
    - Update the existing e2e tests that assumed Projects is the only page.
  - **Docs.** The CHANGELOG, D50 in decisions, design-notes §7 Workspace (and any kept difference), PRD F4 "built so far", the phase doc and progress follow-ups, and CLAUDE.md, README.md and workflow.md where stale.
- **Out:**
  - Chat, messages, sessions and their persistence (`p5-chat-sessions`).
  - The start screen (`p5-new-feature-flow`).
  - The stage stepper, documents pane, Next bar, the header's chips and Models button (phase 6).
  - Builds and Models content (phases 7 and 8).
  - Chat-only History items.
  - The Ctrl/Cmd+K action menu.
  - Remembering the selected project across restarts.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug and branch | `p5-workspace-shell`, branch `feature/p5-workspace-shell` from `main` | (none) |
| Navigation on the Workspace | As designed: no rail at ≥1024 px; the switcher's "All projects" opens Projects and "Models & settings" opens Models; the rail shows on the other pages and replaces the sidebar below 1024 px | A 64 px rail on every page, as a kept difference |
| Title bar on the Workspace | Project name and location, as designed; page names elsewhere | "Workspace" as a page breadcrumb |
| Chat model, tracker and design-match scope (phase level) | Settled at the phase start; see the progress file. This subtask judges Flow0/Flow1 on the sidebar and title bar only | (phase level) |
| History source (default) | A new `history` list in the overview, all closed features with SUMMARY.md, built in the same scan | A separate IPC call per project; reusing the 7-day `shipped` |
| Where view state lives (default) | Renderer memory; nothing stored this subtask | A stored "last project" now |
| Ctrl/Cmd+P and Ctrl/Cmd+N (default) | Work from any page and switch to the Workspace | Workspace only |

## Approach

1. **Shared derivations** in a new `src/shared/workspace-sidebar.ts`, which imports only `src/shared`:
   - `featureItem(feature, roundLimit)`, giving the word, tone and next step;
   - `inProgress(project)`, newest first;
   - `historyItems(project, now)`, with the date text;
   - `filterByName(items, query)`;
   - `NEW_FEATURE_ITEM`;
   - the read-only reason text.
2. **Overview.** Add `history: ShippedFeature[]` to `ProjectOverview` (`src/shared/project-overview.ts`), and fill it in `factsOf` and `list()` (`src/main/projects/overview.ts`). Unit tests for both.
3. **Navigation.**
   - `App.tsx` gets a `page` state (`workspace | builds | projects | models`), with the wizard staying a view of Projects.
   - `NavRail` takes `current` and `onNavigate`, with all four items enabled.
   - The Builds and Models placeholder pages.
   - The `TitleBar` location for the Workspace.
   - A global keydown handler for Ctrl/Cmd+P and Ctrl/Cmd+N.
4. **Workspace** in `src/renderer/workspace/`:
   - `WorkspaceScreen` (layout, the read-only banner, the header and an empty chat area);
   - `Sidebar`, `ProjectSwitcher` (popover, with keyboard and Esc), `FeatureList` and `HistoryList`, with CSS from tokens only;
   - the projects overview from `window.harness.projects.list()` and `onChanged`, as the Projects screen does;
   - below 1024 px, a CSS media query hides the sidebar and shows the rail.
5. **The Projects screen** wires Continue planning and New feature to open the Workspace (an `onOpenWorkspace(projectId, feature | 'new')` prop). `cardView` marks those two actions enabled; the other later actions keep `LATER_REASON`.
6. **e2e:** a new `tests/e2e/workspace.spec.ts`, which seeds two projects with spec folders through `HARNESS_USER_DATA` (one of them unreachable), and updates to `smoke`, `projects-screen` and `design-tokens` where they assumed one page.
7. **Docs:** listed in Scope.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The overview already has each project's open features, kind, location, state and round limit, pushed through `projectsChanged` | `src/shared/project-overview.ts` (`ProjectOverview`), `src/shared/bridge.ts` `EVENT_CHANNELS.projectsChanged`, `src/main/projects/overview.ts` `onSpecsRefresh` |
| Closed features are only in `shipped`, within 7 days | `src/main/projects/overview.ts` `factsOf`, `SHIPPED_WINDOW_MS` |
| Reconnect is a gesture-checked project action that the renderer can already call | `ProjectCard.tsx:35` `projects.action({ action: 'reconnect' })` |
| The rail exists, with the four items, and Workspace, Builds and Models disabled | `src/renderer/shell/NavRail.tsx` `ITEMS`, `LATER` |
| The Workspace design has no rail: the sidebar's switcher links to Projects, "Models & settings" to Providers | `docs/design/screens/Flow0Empty.dc.html` `<aside>` (switcher `href="Projects.dc.html"`, foot link `href="Providers.dc.html"`) |
| Sidebar values: 248–272 px, 14/12 padding, active item `#1A2333` bg and `#2B3E5E` border, needs-you `#F5B862`, section label 11 px uppercase `#8B939E` | `Flow0Empty.dc.html` `<aside>` styles; design-notes §6 Lists |
| Continue planning and New feature are disabled "later" actions on the cards | `src/shared/project-overview.ts` `cardView` (`later('Continue planning')`, `later('New feature')`) |
| e2e can seed projects through `HARNESS_USER_DATA` | CLAUDE.md "Test data folder"; `tests/e2e/projects-screen.spec.ts` |
| The app installs no application menu or shortcuts of its own | no `Menu` or global `keydown` in `src/` (grep) |

## Risks

- **A default Electron menu accelerator could catch Ctrl/Cmd+N or P before the page does.** The e2e presses both on Windows, macOS and Linux CI.
- **Hiding the rail on the Workspace means Builds is reached only through other pages until phase 7 links it.** Accepted, as designed.
- **The e2e tests that click through Projects could break when the first page changes.** Decision: Projects stays the first page shown at launch, and the Workspace opens from the rail or a card.
- **Unreachable projects are not scanned, so their lists are the last cached facts** (empty if never connected). The banner says so.

## Open questions

None.
