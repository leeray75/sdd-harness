# Changes: p9-states

Implementation pass (mode 1), then the revision 1 pass (mode 3). The implementor did not run the e2e, so some rows below say "Not run". The orchestrator ran the whole suite afterwards, looked at the captures and ticked T10 to T12 (see SUMMARY.md). The orchestrator also merged a doubled comment in `src/renderer/projects/view.ts` and corrected two sentences of D71. The T11 spec covers every walk AC2, AC8, AC11 and AC13 name (round 2 added the unreachable Builds walk). The "Task" column names the revision where a row changed; R2 is round 2 of the review fixes.

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-states/tasks.md | edited | Ticks T1 to T9, T13 and T14 as each check passed (T10 to T12 open). | T1–T9, T13, T14 |
| src/renderer/styles/base.css | edited | `color-scheme: dark` and the scroll bar colours from tokens on `:root`. | T1 |
| src/renderer/shell/Shell.css | edited | The Workspace no-padding rule moved after `.app-main`; bar margins for padded pages, the Workspace and Builds. | T1 |
| src/renderer/shell/UsageWarningBar.css | edited | Budget bar: 12 px above and below, no side margin on padded pages. | T1 |
| src/renderer/App.tsx | edited | `mainClassOf` gives Builds its own main class, so its bars take the header's inset. | T1 |
| src/renderer/projects/ProjectsScreen.css | edited | Bar sibling rule keeps Projects from pulling over a bar; the card and alert rules moved to the shared parts. | T1, T4, T5 |
| src/renderer/workspace/Workspace.css | edited | `height: 100%` removed from `.workspace`; banner and empty rules moved to shared parts; sidebar rows hover to bg/raised. | T1, T4, T7 |
| tests/unit/states-layout-css.test.ts | created | Covers AC10, the rule order and the bar margins. | T1 |
| src/renderer/components/Skeleton.tsx | created | Still bars, `aria-hidden`, with one `role="status"` line for screen readers. | T2 |
| src/renderer/components/Skeleton.css | created | Bars appear after 200 ms by an opacity animation with no movement. | T2 |
| tests/unit/skeleton.test.ts | created | AC5 markup. | T2 |
| tests/unit/skeleton-css.test.ts | created | AC5 style (node-only, reads the file). | T2 |
| src/renderer/components/Button.tsx | edited | `busy` prop: keeps the label, spinner, `aria-busy`, `aria-disabled`, ignores a click or submit. | T3 |
| src/renderer/components/Button.css | edited | Hover and press skip aria-disabled buttons; spinner stops under reduced motion. | T3, T7 |
| tests/unit/button-busy.test.ts | created | AC6 markup and the click guard. | T3 |
| tests/unit/button-busy-css.test.ts | created | Busy style, and that each G5 place passes `busy` (node-only). | T3 |
| src/renderer/projects/ProjectCard.tsx | edited | Reconnect uses `busy` instead of `disabled`. | T3 |
| src/renderer/workspace/ProjectSwitcher.tsx | edited | `reconnecting` prop; the switcher's Reconnect is busy. | T3 |
| src/renderer/workspace/Sidebar.tsx | edited | `reconnecting` prop; `projectsLoad` draws skeleton rows or nothing, and the short "No projects yet" only after a good read. | T3, T5 |
| src/renderer/models/TestAssign.tsx | edited | Test is busy; step 3's list shows a skeleton with `TEST_LISTING_TEXT`. | T3, T6 |
| src/renderer/models/AddServerWizard.tsx | edited | Test connection is busy, with one label. | T3 |
| src/renderer/models/AddProviderDialog.tsx | edited | Test connection is busy, with one label. | T3 |
| src/renderer/workspace/StartScreen.tsx | edited | Refresh is busy; skeletons for the GitHub check and the issue list's first read; file list skeleton; `START_TEXTS`. Revision 1: the issue list and file list loading blocks are `IssueListLoading` and `FileListLoading`, so each can be rendered. | T3, T6, R1-T6 |
| src/renderer/projects/add/FolderStep.tsx | edited | Check again is busy; its reason is only an empty folder. | T3 |
| src/renderer/components/NoProjectsCard.tsx | created | The shared No projects card (G6). | T4 |
| src/renderer/components/NoProjectsCard.css | created | Card look, centred in the free space with `margin: auto`. | T4 |
| src/renderer/components/UnreachableBanner.tsx | created | The shared unreachable banner with Reconnect and the refusal reason (G7). | T4 |
| src/renderer/components/UnreachableBanner.css | created | Banner look, moved from Workspace.css. | T4 |
| src/renderer/projects/ProjectsScreen.tsx | edited | Container plus pure `ProjectsView` with the three load states, skeletons, the alert and Try again, the shared card. | T4, T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Shared banner; `overviewFailed` flag; `ProjectlessMain`; chat load and failed flags and a retry counter. | T4, T5, T6 |
| src/renderer/builds/BuildsPage.tsx | edited | Red banner with Reconnect for an unreachable project, reads again after a reconnect; other failures show their own text; skeleton until loaded. | T4, T6 |
| tests/unit/shared-card-banner-render.test.ts | created | AC7 card render and the AC8 render part (banner, refusal, other failure). Revision 1: a read with no reason shows "The build could not be read." with no Reconnect. | T4, R1-T4 |
| tests/unit/builds-page-render.test.ts | edited | The unreachable case now expects the banner, not the grey line (G7). | T4 |
| src/shared/projects-load.ts | created | Pure three-state derivation, the texts, and the no-projects rule (G3). | T5 |
| src/renderer/components/LoadFailed.tsx | created | A failed read: alert with its sentence and Try again. | T5 |
| src/renderer/components/LoadFailed.css | created | Red panel style for a failed read. | T5 |
| src/renderer/workspace/ProjectlessMain.tsx | created | The Workspace main column's three states, testable as a component. | T5 |
| src/renderer/projects/view.ts | edited | `filterLabel` takes a null count, so the waiting filters show no zero. | T5 |
| tests/unit/projects-load-render.test.ts | created | AC3 renders of Projects, the Workspace main column and the sidebar. | T5 |
| src/renderer/workspace/ChatView.tsx | edited | `loading` skeleton and `failed` text with Try again; `CHAT_LOAD_TEXTS`. | T6 |
| src/renderer/workspace/DocumentsPane.tsx | edited | Skeleton in the body until the feature's documents are read; `PULSE_MS` 600. Round 3: before the first read the head and facts show no text (a non-breaking space keeps their height), and Open full is disabled. | T6, T8, R3-P2 |
| src/renderer/builds/BuildsPage.css | edited | Round 3: `.builds-page` fills the space left under a bar (`flex: 1 0 auto`) instead of `min-height: 100%`, so no scroll bar is added. | R3-P1 |
| src/shared/documents-pane.ts | edited | `docsLoadingOf` and `DOCS_LOADING_TEXT`. | T6 |
| src/renderer/models/ModelsPage.tsx | edited | Providers tab shows a skeleton before its first read. | T6 |
| src/renderer/models/UsagePage.tsx | edited | Usage tab shows a skeleton before its first read. | T6 |
| src/renderer/models/ModelsPage.css | edited | Removed `.models__loading`, which has no user now. | T6 |
| tests/unit/first-loads-render.test.ts | created | AC4 renders: chat, pane, Builds, both Models tabs, step 3, the start screen's GitHub line, and (revision 1) the ticket list and file list loading. Round 3: the pane's blank head and disabled Open full. | T6, R1-T6, R3-P2 |
| tsconfig.web.json | edited | Lists the new render tests. | T3, T4, T5, T6, T10 |
| tsconfig.node.json | edited | Excludes the new render tests (they import components). | T3, T4, T5, T6, T10 |
| src/renderer/styles/controls.css | created | Pointer rules for every live control, with exclusions for disabled ones and selected fills (G1). | T7 |
| src/renderer/main.tsx | edited | Imports `controls.css` after `base.css`. | T7 |
| tests/unit/control-states.test.ts | created | AC1: finds every button, select, input, textarea and label row, and checks its rules. | T7 |
| tests/unit/selected-states-css.test.ts | created | AC2 style part: selected rows, tabs and filters keep their fill on hover and press (node-only). | T7 |
| src/shared/usage-page.ts | edited | Warning level word is "Near the limit" (G11, D71). | T9 |
| tests/unit/usage-page.test.ts | edited | The level word, and 99% reads "Near the limit". | T9 |
| tests/unit/usage-page-render.test.ts | edited | The level word in the render. | T9 |
| tests/e2e/usage-budgets.spec.ts | edited | The level word in the e2e checks and comments (not run). | T9 |
| tests/unit/documents-pulse-css.test.ts | created | AC9: the pulse runs once, its timer matches, the row has room for the ring (node-only). | T8 |
| src/renderer/workspace/DocumentsPane.css | edited | Pulse runs once; `.docs-tabs` has 6 px room with an equal negative margin. | T8 |
| src/renderer/Gallery.tsx | edited | States section: busy buttons, skeleton shapes, No projects card, unreachable banner, failed line (G12). | T10 |
| src/renderer/Gallery.css | edited | Skeleton column style for the gallery. | T10 |
| tests/unit/gallery-states-render.test.ts | created | The gallery's new parts render. | T10 |
| tests/e2e/states.spec.ts | created | e2e walks (not run): no projects on both pages; pointer checks on a transparent, a selected and a filled control (pressed, released away); the Workspace column measure; the No providers bar's inset and 12 px gaps on Projects, Models and agents, and Builds; captures at 1440 by 900 into test-results/states/; the gallery's States section. Round 2 rewrote it; see the R2-E2–E6 row below. | T11, R1-T11 |
| docs/decisions.md | edited | D71, in the format of D69 and D70. | T13 |
| docs/design-notes.md | edited | Section 6 shared states; section 9 "Built so far (p9-states, D71)"; the level word. | T13 |
| CHANGELOG.md | edited | Unreleased entries for the states and the layout; the level word. | T13 |
| CLAUDE.md | edited | Decisions range D1–D71 and the new files in item 5. | T13 |
| docs/PRD.md | edited | The level word; "Built so far, continued (p9-states, D71)". | T13 |
| docs/phases/phase-09-progress.md | edited | Removed the two row 3 follow-ups; added the D71 bullet. Row 3's status is unchanged. Round 2: a row 4 follow-up about the Builds side panel. | T13, R2-O1, R2-doc |
| src/renderer/styles/controls.css | edited | Round 2: the offline Models button, the selected cards (add-card--selected, add-server__card--chosen), the open tab (:not(.models__tab--other)), label rows (:not(:has(:disabled))), the menu and switcher surfaces, the field wrappers (.ws-search, .message-box__inner), the start-card border, and the text colours moved in from the component files. | R2-O1a–i |
| src/renderer/builds/ActivityLog.css | edited | Round 2: removed the hover colour rule; it is in controls.css. | R2-O1i |
| src/renderer/projects/ProjectMenu.css | edited | Round 2: removed the trigger and item hover rules; they are in controls.css (item on bg/raised takes bg/chip). | R2-O1e, R2-O1i |
| src/renderer/shell/NavRail.css | edited | Round 2: removed the item hover rule; it is in controls.css. | R2-O1i |
| src/renderer/titlebar.css | edited | Round 2: removed the caption hover rules; they are in controls.css (Close stays red). | R2-O1i |
| src/renderer/workspace/StartScreen.css | edited | Round 2: removed the start-card border hover; it is in controls.css. | R2-O1i |
| src/renderer/shell/Shell.css | edited | Round 2: bars on padded pages sit 12 px below the title bar (-10 px margin), second bar 12 px below the first. | R2-O2 |
| tests/unit/states-layout-css.test.ts | edited | Round 2: the bar margins and the sibling rule. | R2-O2 |
| tests/unit/control-states.test.ts | edited | Round 2: li role=option rows scanned; checks for the offline button, selected cards, the open tab and label rows with a disabled input. | R2-O1a–d |
| tests/unit/selected-states-css.test.ts | edited | Round 2: the sidebar row hover is checked in controls.css. | R2-O1 |
| src/shared/builds-reconnect.ts | created | Round 2: the banner decision and the reconnect outcome, as pure functions. | R2-O3 |
| tests/unit/builds-reconnect.test.ts | created | Round 2: the banner cases, and a good and a refused Reconnect (AC8). | R2-O3 |
| src/renderer/builds/BuildsPage.tsx | edited | Round 2: uses the pure banner and reconnect decisions; drops an unused import. | R2-O3 |
| tests/e2e/projects-screen.spec.ts | edited | Round 2: the card text is scoped to .projects__empty (E1). Not run. | R2-E1 |
| tests/e2e/states.spec.ts | edited | Round 2: rewritten. Waits for the app before the shortcut; reads colours from the locator; the bar's button name is "Open Models and agents"; the gallery Reconnect is scoped per row; the unreachable Builds walk (Gone chat, Models & settings, Builds, refused Reconnect) and its capture are written. Round 3: the chat row is found by its feature name (E1); the captures wait for content and for skeletons to settle (E2). Not run. | R2-E2–E6, R3-E1, R3-E2 |
| src/renderer/projects/view.ts | edited | Review round 1: `ACTION_FAILED_TEXT`, the one sentence shown when a reconnect call itself fails (R1-3). | R1-3 |
| src/renderer/projects/ProjectCard.tsx | edited | Review round 1: the reconnect clears its busy flag in a finally, and shows the failed sentence on a rejection (R1-3). | R1-3 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Review round 1: the chat shows its skeleton until the session list is read for a feature or session selection (R1-2); the reconnect clears its busy flag in a finally (R1-3). | R1-2, R1-3 |
| src/renderer/builds/BuildsPage.tsx | edited | Review round 1: the reconnect clears its busy flag in a finally, clears the old refusal on a new attempt, and shows the failed sentence on a rejection (R1-3); after a failed first read the body shows no "No build yet" (L2). | R1-3, L2 |
| src/renderer/workspace/DocumentsPane.tsx | edited | Review round 1: fact rows are keyed by position too, so the placeholder rows have distinct keys (L1). | L1 |
| src/renderer/styles/controls.css | edited | Review round 1: the selected switcher option keeps its fill on hover and press (R1-1). | R1-1 |
| tests/unit/control-states.test.ts | edited | Review round 1: a check for the selected switcher option (R1-1). | R1-1 |
| tests/unit/shared-card-banner-render.test.ts | edited | Review round 1: Builds after a failed first read shows no "No build yet", and after a good read it does (L2). | L2 |
| tests/e2e/states.spec.ts | edited | Review round 1: the unreachable walk expects no "No build yet" (L2). Not run. | L2 |
