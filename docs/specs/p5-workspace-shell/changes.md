# Changes: p5-workspace-shell

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/project-overview.ts | edited | Added `history: ShippedFeature[]` to `ProjectOverview` (every closed feature with SUMMARY.md, no window); `CardAction` gains `target` (`reconnect`, `workspace` or `later`), and Continue planning and New feature are enabled with their workspace targets (Design §8). | T1, T6 |
| src/main/projects/overview.ts | edited | `factsOf` builds `history` in the same pass as `open` and `shipped`; `list()` copies it. | T1 |
| tests/unit/project-overview.test.ts | edited | Fixture gains `history: []`; cardView tests updated for the `target` field and the two enabled actions. | T1, T6 |
| tests/unit/projects-view.test.ts | edited | Fixture gains `history: []`. | T1 |
| tests/unit/projects-overview-source.test.ts | edited | Empty-facts expectations include `history`; new history tests (old closed folder kept, no-SUMMARY folder left out, unreachable keeps history); formatted by prettier. | T1 |
| src/shared/workspace-sidebar.ts | created | The sidebar's shared derivations: `featureItem`, `NEW_FEATURE_ITEM`, `inProgressItems`, `historyItems`, `shippedDateText`, `filterByName`, and the two read-only texts (Design §3). | T2 |
| tests/unit/workspace-sidebar.test.ts | created | Unit tests for every table row, both null-round forms, ordering and tie, filter, history dates, and no node id in text. | T2 |
| src/renderer/shell/NavRail.tsx | edited | Takes `current` and `onNavigate`; four enabled buttons in the order Workspace, Builds, Projects, Models, `aria-current="page"` on the current one; the `LATER` text is removed; exports `Page`; gets `nav-rail--workspace` on the Workspace (D50). | T3, T4 |
| src/renderer/shell/NavRail.css | edited | Removed the `:disabled` rule; a min-width 1024 px rule hides `nav-rail--workspace`. | T3, T4 |
| src/renderer/shell/PlaceholderPage.tsx | created | Builds and Models placeholder pages: title and "This page comes in a later phase." (D50). | T3 |
| src/renderer/shell/PlaceholderPage.css | created | Token-only styles for the placeholder page. | T3 |
| src/renderer/shell/Shell.css | edited | `app-main--flush` for the Workspace main column (T4); `app-page` and `app-page--hidden`, so the Workspace stays mounted while another page shows (T5). | T4, T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | created | Started as a stub in T3; in T4 the full page: overview reads on `projects.list()` and `onChanged`, the project and feature selection rules, New feature, the read-only banner, the header and the chat region; in T5 the `command` prop applied once during render; the title-bar location reported through `onLocation` (Design §2, §5). | T3, T4, T5 |
| src/renderer/workspace/Sidebar.tsx | created | The sidebar: switcher, New feature, search, In progress, History, the empty texts and the Models & settings foot (Design §5). | T4 |
| src/renderer/workspace/ProjectSwitcher.tsx | created | The project switcher: trigger, listbox popover with arrow, Home, End, Enter and Esc keys, outside-click close on `click` (so focus returns to the trigger), Reconnect and All projects (Design §6). | T4 |
| src/renderer/workspace/Workspace.css | created | Token-only styles for the sidebar (Flow0Empty values), the switcher, the lists, the banner and the main column; sidebar hidden below 1024 px. | T4 |
| src/renderer/App.tsx | edited | `page` state starting at Projects; the title-bar location per page (Design §2); the Workspace page, the Builds and Models placeholders; the wizard stays a Projects view (T3); the Workspace callbacks and the location (T4); one window keydown listener for Ctrl/Cmd+P and N, and the `command` state (T5); `openWorkspace` passed to Projects (T6). | T3, T4, T5, T6 |
| src/renderer/projects/ProjectCard.tsx | edited | `onOpenWorkspace` prop; the enabled action runs by its target: Reconnect, or the Workspace on the project and feature (Design §8). | T6 |
| src/renderer/projects/ProjectsScreen.tsx | edited | Takes `onOpenWorkspace` and passes it to each card. | T6 |
| tests/e2e/workspace.spec.ts | created | The e2e of Design §9: navigation, the title bar, the sidebar lists and words, the switcher by keyboard, selection, search, Ctrl/Cmd+N and P, Esc and click-outside, the unreachable project (an SSH project on a saved server that cannot be reached, 127.0.0.1:1 with no pinned host key, as Design §9 revision 1 sets; a project on this computer is always reachable, D43), All projects, Continue planning, Models & settings and the rail's Builds. | T7 |
| tests/e2e/projects-screen.spec.ts | edited | The rail test expects the Workspace, Builds and Models enabled. | T7 |
| tests/e2e/design-tokens.spec.ts | edited | New test: the Workspace sidebar's background, edge and foot colours are tokens, and the foot text meets 4.5:1 (AC3). | T7 |
| docs/specs/p5-workspace-shell/tasks.md | edited | Ticked T1 to T9 as each check passed. | T1, T2, T3, T4, T5, T6, T7, T8, T9 |
| CHANGELOG.md | edited | Workspace entry under `## [Unreleased]`; the Projects-screen entry's "disabled until their phases" wording updated (D50). | T8 |
| docs/decisions.md | edited | D50: Workspace navigation and the sidebar model. | T8 |
| docs/design-notes.md | edited | §7: the Workspace's built part, and its kept differences from Flow0Empty. | T8 |
| docs/workflow-engine.md | edited | Projects: the overview's `history` field, and the Workspace sidebar's derivations. | T8 |
| docs/PRD.md | edited | F4: a "Built so far" line. | T8 |
| CLAUDE.md | edited | Item 5 names D50 and `src/shared/workspace-sidebar.ts` among the workflow-engine sections. | T8 |
| README.md | edited | The status line: phases 0 to 4 done (phase 4 was still listed as in progress), and phase 5's first subtask. | T8 |
| docs/phases/phase-05-progress.md | edited | Decisions added: D50; follow-ups: the two carried items marked done or partly done, and the rows' known gaps. Row status and commit left for the merge. | T8 |
