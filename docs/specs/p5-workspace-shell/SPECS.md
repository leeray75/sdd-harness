---
status: approved
ticket:
---

# p5-workspace-shell

## Problem

The app has one live page, Projects; the rail's Workspace, Builds and Models items are disabled. Phase 5 builds the Workspace, where a feature is planned and chatted about, and it has no frame yet. There is no navigation between pages, no sidebar listing a project's features, and no place a chat could go. The Projects screen's Continue planning and New feature are disabled because nothing opens. Phase 4 also carried a criterion here: a session of an unreachable project opens read-only.

## Goals

- **G1:** Navigation between the four pages (Workspace, Builds, Projects and Models), with Builds and Models as placeholder pages. The Workspace is drawn as Flow0Empty and Flow1Start draw it: a sidebar and no rail at 1024 px and wider. D50 records this.
- **G2:** The Workspace sidebar: the project switcher, New feature, search, In progress and History. They come from the selected project's spec folders, through the overview main already pushes (D46).
- **G3:** A main column with the selected feature's title and an empty chat area, ready for `p5-chat-sessions`.
- **G4:** An unreachable project is marked read-only in the Workspace, with Reconnect.
- **G5:** The Projects screen's Continue planning and New feature open the Workspace.

## Non-goals

- Chat, messages, sessions and their storage (`p5-chat-sessions`), and the start screen (`p5-new-feature-flow`).
- The stage stepper, the documents pane, the Next bar, and the header's chips and Models button (phase 6).
- Builds and Models page content (phases 7 and 8).
- Chat-only History items, the Ctrl/Cmd+K action menu, and remembering the selected project across restarts.
- Any change to the gesture-checked project actions or the human-only channel, beyond calling Reconnect from new places.
- New design tokens, and a light theme.
- The Workspace becoming the page shown at launch: Projects stays the first page.

## Design

### 1. Pages and navigation (D50)

- **Pages.** `App.tsx` keeps a `page` state, one of `workspace`, `builds`, `projects` and `models`, starting at `projects`. The Add project wizard stays a view of the Projects page, as now.
- **The rail** (`src/renderer/shell/NavRail.tsx`):
  - It takes `current` and `onNavigate`.
  - All four items are enabled buttons, in the order Workspace, Builds, Projects, Models.
  - The current item has `aria-current="page"`.
  - Clicking one, or pressing Enter or Space on it, switches the page.
  - The `LATER` text and its descriptions are removed.
- **Where the rail shows.**
  - On Builds, Projects and Models, always.
  - On the Workspace, only when the window is narrower than 1024 px: a CSS media query hides the sidebar and shows the rail in its place, with Workspace current.
- **Builds and Models** are placeholder pages, each with a page title ("Builds", "Models and agents") and one line, "This page comes in a later phase." They use tokens only.
- **Leaving the Workspace at 1024 px and wider** is through the switcher's "All projects" (Projects) and the sidebar foot's "Models & settings" (Models), as drawn.

### 2. Title bar

`TitleBar`'s `location` follows the page:

| Page | Location |
| --- | --- |
| Workspace with a project | the project's name, then its `location` from the overview (the root, or `<server>:<root>`); the last part is current |
| Workspace with no project | `Workspace` |
| Builds | `Builds` |
| Projects | `Projects` |
| Projects, with the wizard open | `Projects / Add project` (unchanged) |
| Models | `Models` |

### 3. Shared derivations: `src/shared/workspace-sidebar.ts`

The module imports only from `src/shared/`. No derived text contains a node id: the feature slug is the only inserted value.

- **`SidebarItem`:** `{ feature: string; word: string; tone: 'blue' | 'amber'; nextStep: string; isNew: boolean }`.
- **`featureItem(feature: OpenFeature, roundLimit: RoundLimit): SidebarItem`**, with the fixed texts below. `n` is the round and `L` is the limit; the text in brackets applies when the round is null.

  | Node | Word | Tone | Next step |
  | --- | --- | --- | --- |
  | planning | planning | blue | Planning with you |
  | plan-approved | planning | blue | Plan approved, spec next |
  | spec-drafted | needs you | amber | Approve the spec |
  | spec-changed | needs you | amber | Spec edited, approve again |
  | spec-approved | ready | blue | Start the build |
  | implementing | building | blue | Build round n of L (Building) |
  | reviewing | building | blue | Review round n of L (Reviewing) |
  | paused | needs you | amber | Build paused, spec problem |
  | build-done | needs you | amber | Review the result |

- **`NEW_FEATURE_ITEM`:** `{ feature: 'New feature', word: 'start', tone: 'blue', nextStep: 'Pick where it comes from', isNew: true }`.
- **`inProgressItems(project)`:** the project's open features as items, by newest `newestMtime` first; a tie keeps folder order.
- **`historyItems(project, now)`:** `{ feature, date }[]` from `project.history`, by newest `closedAt` first. The date text is:
  - the short English weekday (`Mon`) when `now - closedAt` is from 0 to under 6 days, by the local calendar;
  - otherwise the short month and the day (`Nov 12`);
  - a `closedAt` after `now` reads as its weekday.
- **`filterByName(items, query)`:** the items whose feature contains the trimmed query, case-insensitively. An empty query keeps every item. It works for both lists.
- **`READ_ONLY_TEXT`:** "Can't reach the folder. Read-only until it reconnects."
- **`NEW_FEATURE_READ_ONLY_REASON`:** "The project's folder can't be reached. Reconnect to start a feature."

### 4. The overview's history

- `ProjectOverview` gains `history: ShippedFeature[]`: every closed folder whose SUMMARY.md is present, with `closedAt` set to the SUMMARY.md modification time, and no time window.
- `factsOf` in `src/main/projects/overview.ts` builds it in the same pass as `open` and `shipped`, and `list()` copies it like the others.
- An unreachable project keeps its last `history`, like its other facts.
- `shipped` and its 7-day window are unchanged.
- The overview keeps being pushed through `projectsChanged` after a watcher refresh (D46). No new IPC, and nothing polls.

### 5. The Workspace screen: `src/renderer/workspace/`

- **`WorkspaceScreen`** has two parts: the sidebar (`aside`, 248–272 px, the `bg/rail` background and a right border in `border/subtle`), and the main column.
- **The main column has three parts:**
  - **The read-only banner**, when the selected project is unreachable: a red panel (`red/panel`, `red/panel-border`, `red/text`) with `READ_ONLY_TEXT` and a Reconnect button.
  - **The header:** an `h1` with the selected item's feature name ("New feature" for the new item). With nothing selected, it reads "Pick a feature or start a new one".
  - **An empty chat region** (`role="region"`, `aria-label="Chat"`), whose content comes in `p5-chat-sessions`.
- **It reads the overview** with `window.harness.projects.list()`, and again on `projects.onChanged`, as the Projects screen does.
- **The selected project starts as** the first connected project in overview order, else the first project, else none. When the selected project leaves the overview, the selection moves by the same rule.
- **The selected feature:**
  - It starts as none.
  - It is kept while it stays in either list.
  - It is cleared when the project changes, or when the feature leaves both lists.
- **The sidebar,** top to bottom, as in Flow0Empty:
  1. **The project switcher** (section 6).
  2. **New feature**, a primary button with a "+" icon.
     - It adds the one unsaved new item to the top of In progress and selects it; pressing it again selects the same item.
     - The item is dropped when the project changes, and on restart.
     - When the project is unreachable, the button is disabled, with `NEW_FEATURE_READ_ONLY_REASON` as its `title` and as an sr-only description.
  3. **Search:** a `label` holding the icon and `input type="search"` with the accessible name and placeholder "Search features and chats". It filters both lists through `filterByName`. A list that had items but has no match shows "No features match".
  4. **In progress:** the section label, then the items. Each item is a button with two lines:
     - the name (600 weight when active, 500 otherwise), with the word right-aligned in `accent/soft-text`, or `amber/text` for amber;
     - the next step, in `text/muted`.
     - The active item has the `accent/soft` background and the `accent/active-card-border` border, and `aria-current="true"`.
     - With no items and no query, the list shows "No features in progress".
  5. **History:** the section label, then one-line buttons: the name in `text/secondary`, and `shipped · <date>` in `text/faint` at 11 px. With none, it shows "Nothing shipped yet".
  6. **A spacer**, then **Models & settings:** a button with the gear icon and a top border, which opens the Models page.
- **No projects.** The sidebar shows "No projects yet" and an Add project button, which opens the wizard on the Projects page. The main column shows the same.
- **The values come from Flow0Empty's `<aside>`:** padding 14/12, a gap of 14, a 10 px item padding and an 8 px radius, a section label at 11 px, 600 weight, uppercase, `letter-spacing-label` and `text/faint`.
- **Every colour is a token.** The switcher's initial tile uses `accent/selected` with `accent/soft-text`. The design's `#1F3150` is not a token, so this is a kept difference, listed in design-notes §7.

### 6. The project switcher

- **The trigger** is a `button` with `aria-haspopup="listbox"` and `aria-expanded`. It holds:
  - a 30 px tile with the project's first letter, upper-cased;
  - the name, in 13 px semibold;
  - the environment label from `ENVIRONMENT_LABELS`, in 11 px muted;
  - an up/down chevron.
- **The popover** is a `listbox` (`aria-label="Projects"`). Each project is an `option` with its name, its environment label and, when it is unreachable, `UNREACHABLE_TEXT` in `red/text`. The current project has `aria-selected="true"`.
- **Under the options:**
  - a Reconnect button for the current project when it is unreachable;
  - an "All projects" button, which opens the Projects page.
- **Keys and clicks:**
  - The arrow keys move the active option, and Home and End go to the first and last.
  - Enter, or a click, picks a project and closes the popover.
  - Esc, or a click outside, closes it and returns focus to the trigger.
  - Tab reaches the Reconnect and All projects buttons.
- **Reconnect** calls `window.harness.projects.action({ action: 'reconnect', project })` from the click, as the card does. A refusal shows its reason in a `role="alert"` line, under the button or in the banner; success arrives as a pushed change.

### 7. Keyboard shortcuts

`App.tsx` has one `keydown` listener on `window`. With Ctrl held (Cmd on macOS, from `window.harness.platform`), and no Alt or Shift:

- **`P`** switches to the Workspace and opens the switcher.
- **`N`** switches to the Workspace and does what New feature does. It does nothing when the button is disabled, or when there is no project.

Each calls `preventDefault()`. A key pressed while focus is in a text field still works, as both combinations type nothing.

### 8. The Projects screen

- In `cardView`, `Continue planning` (the `planning` and `plan-approved` cases) and `New feature` (no open feature) become enabled. They are still listed under the same labels.
- `ProjectCard` takes `onOpenWorkspace(projectId, feature | null)`, passed down from `ProjectsScreen` and `App`:
  - Continue planning passes the card feature's slug: the Workspace opens on that project, with the feature selected;
  - New feature passes null: the Workspace opens on that project, with the new item selected.
- Every other later action keeps `LATER_REASON`, and the Needs you actions are unchanged.

### 9. Tests

- **Unit, `tests/unit/workspace-sidebar.test.ts`:**
  - every row of the table in section 3, including both null-round forms;
  - the ordering and the tie;
  - `filterByName`: case, trim and empty;
  - the history dates: today, 5 days, 6 days, and a future date;
  - no node id appears in any text.
- **Unit, the overview test:** `history` lists every closed folder with SUMMARY.md, including those older than 7 days, and leaves out a closed folder without SUMMARY.md. `shipped` is unchanged.
- **Unit, the `cardView` tests:** updated for the two enabled actions.
- **e2e, `tests/e2e/workspace.spec.ts`,** seeding through `HARNESS_USER_DATA`:
  - **Two connected projects:** `alpha`, with an open `feat-a` (SPECS.md, no lock) and a closed `old-b` (SUMMARY.md), and `beta`, with a planning feature.
  - **One unreachable project:** an SSH project on a saved server that cannot be reached (for example `127.0.0.1:1`, with no pinned host key). A project on this computer is always reachable (D43), even with a missing root, so it cannot be the unreachable one.
  - **The steps:**
    1. Open the Workspace from the rail.
    2. Check the title bar, the items, the words and History.
    3. Switch to `beta` with the switcher by keyboard.
    4. Select a feature, and check the `h1`.
    5. Filter with the search.
    6. Press Ctrl/Cmd+N, and check that the New feature item is selected.
    7. Press Ctrl/Cmd+P, then Esc, and check that the popover closes.
    8. Pick the unreachable project, and check the banner and the disabled New feature.
    9. Go to Projects through All projects, and click Continue planning on `beta`, which opens the Workspace with its feature.
    10. Open Builds and Models through the rail.
- **e2e updates:** `smoke`, `projects-screen` and `design-tokens`, where they assume disabled rail items or one page. `design-tokens` also covers the Workspace sidebar.

### 10. Docs

- `CHANGELOG.md` under `## [Unreleased]`.
- **`docs/decisions.md` D50:** Workspace navigation and the sidebar model. It covers:
  - no rail on the Workspace at 1024 px and wider;
  - the switcher's All projects and the Models & settings link;
  - the rail elsewhere and below 1024 px;
  - the title bar per page;
  - the overview's `history`;
  - the view state in the renderer, with nothing stored yet;
  - the global shortcuts.
- **`docs/design-notes.md` §7:** the Workspace's built part, and the kept differences (the tile colour; the header without chips, stepper and Models until phase 6).
- **`docs/workflow-engine.md` "Projects":** the `history` field.
- **`docs/PRD.md` F4:** a "Built so far" line.
- **CLAUDE.md, README.md and `docs/workflow.md`,** where stale.
- **`docs/phases/phase-05-progress.md`:** follow-ups; the phase doc only if it is stale.

## Acceptance criteria

- **AC1:** Navigation.
  - The rail shows on Builds, Projects and Models, with all four items enabled. A click, Enter or Space moves to that page, and the current item has `aria-current="page"`.
  - At 1024 px and wider the Workspace shows the sidebar and no rail. Below 1024 px it shows the rail and no sidebar.
  - "All projects" opens Projects, and "Models & settings" opens Models.
- **AC2:** The title bar names the page per Design §2. On the Workspace it shows the selected project's name and location, with the location as the current crumb.
- **AC3:** At 1440×900 the sidebar matches Flow0Empty's `<aside>`:
  - the order and the sizes;
  - the active-item style and the amber word;
  - the section labels;
  - the foot link.

  It uses tokens only, which `design-tokens` checks. The kept differences are listed in design-notes §7.
- **AC4:** In progress shows each open feature of the selected project with the word, tone and next step of Design §3's table, newest first. History shows every closed feature with SUMMARY.md, newest first, with `shipped · <date>`, older than 7 days included. Both update within 2 s of a spec folder change, through the pushed overview, with no polling.
- **AC5:** Search filters both lists by feature name, ignoring case. The switcher lists every project and changes the selected project and both lists. Arrow keys, Enter, Esc (which returns focus to the trigger) and a click outside all work.
- **AC6:** Shortcuts.
  - Ctrl/Cmd+P opens the switcher, and Ctrl/Cmd+N adds and selects the New feature item, from any page, switching to the Workspace.
  - Selecting a feature sets the `h1` to its name.
  - The New feature item is "start · Pick where it comes from".
- **AC7:** For an unreachable selected project:
  - the switcher shows "Can't reach the folder" with Reconnect;
  - the Workspace shows the read-only banner with Reconnect;
  - New feature is disabled, with its reason as the title and as an sr-only description;
  - Reconnect sends the gesture-checked `reconnect` action, and a refusal is shown in a `role="alert"` line.
- **AC8:** On the Projects screen, Continue planning opens the Workspace on that project with the feature selected, and New feature opens it with the New feature item selected. The other later actions are still disabled with `LATER_REASON`.
- **AC9:** No step needs a typed command (D11). Every control is a real `button`, `input` or `label`, with a full tab order and the 2 px accent focus ring. The text pairs meet WCAG 2.2 AA.
- **AC10:** The unit tests in Design §9 and `tests/e2e/workspace.spec.ts` pass in `pnpm test` and `pnpm e2e`, with the updated `smoke`, `projects-screen` and `design-tokens`. `pnpm typecheck`, `pnpm lint` and `pnpm format:check` pass.
- **AC11:** Docs. The docs of Design §10 are done on the feature branch:
  - the CHANGELOG entry under `## [Unreleased]`;
  - D50 in `docs/decisions.md`;
  - design-notes §7 with the kept differences;
  - `docs/workflow-engine.md`'s `history`;
  - the PRD F4 "Built so far";
  - every other stale doc (CLAUDE.md, README.md, `docs/workflow.md`, the phase doc and the progress file's follow-ups).

## Open questions

- None open.
- **Settled 2026-12-02, revision 1.** The e2e's unreachable project is an SSH project on a saved server that cannot be reached, not a local project with a missing root. A local root is always reachable (D43). The user chose to revise the spec. Not taken: making a missing local root unreachable (it would change D43), and covering AC7 with unit tests only.
