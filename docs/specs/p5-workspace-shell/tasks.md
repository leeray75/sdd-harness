# Tasks: p5-workspace-shell

Work in order. After each task, run its check, then tick the box.

- [x] **T1: Overview history.**
  - Add `history: ShippedFeature[]` to `ProjectOverview` (`src/shared/project-overview.ts`).
  - Build it in `factsOf` and copy it in `list()` (`src/main/projects/overview.ts`), per Design §4.
  - Fix every fixture that builds a `ProjectOverview`.
  - Extend the overview unit test.
  - (AC4, AC10)

  **Check:** `pnpm test -- overview` passes, and `pnpm typecheck` passes.

- [x] **T2: Sidebar derivations.**
  - Add `src/shared/workspace-sidebar.ts` (`featureItem`, `NEW_FEATURE_ITEM`, `inProgressItems`, `historyItems`, `filterByName`, `READ_ONLY_TEXT`, `NEW_FEATURE_READ_ONLY_REASON`), per Design §3.
  - Add `tests/unit/workspace-sidebar.test.ts`.
  - (AC4, AC5, AC10)

  **Check:** `pnpm test -- workspace-sidebar` passes.

- [x] **T3: Pages, rail and title bar.**
  - The `page` state in `App.tsx`, with the four pages.
  - `NavRail` takes `current` and `onNavigate`, with all four items enabled.
  - The Builds and Models placeholder pages.
  - The title-bar location per page.
  - (AC1, AC2)

  **Check:** `pnpm dev`: the rail moves between the four pages, and the title bar follows.

- [x] **T4: Workspace screen and sidebar.**
  - Add `src/renderer/workspace/`: `WorkspaceScreen`, `Sidebar`, `ProjectSwitcher` and the lists, per Design §5–§6, with token-only CSS.
  - The project and feature selection rules, and the New feature item.
  - The read-only banner and Reconnect.
  - The rail below 1024 px.
  - (AC1, AC3, AC4, AC5, AC7, AC9)

  **Check:** `pnpm dev` at 1440×900, compared with `docs/design/png/Flow0Empty.png`; the window narrowed below 1024 shows the rail.

- [x] **T5: Shortcuts.**
  - Add the Ctrl/Cmd+P and Ctrl/Cmd+N listener in `App.tsx`, per Design §7.
  - (AC6)

  **Check:** `pnpm dev`: both shortcuts work from the Projects page.

- [x] **T6: Projects screen opens the Workspace.**
  - Enable Continue planning and New feature in `cardView`, and wire `onOpenWorkspace` through `ProjectCard`, `ProjectsScreen` and `App`, per Design §8.
  - Update the `cardView` unit tests.
  - (AC8)

  **Check:** `pnpm test -- project-overview` passes; `pnpm dev`: Continue planning opens the Workspace with the feature selected.

- [x] **T7: e2e.** _(Revised in revision 1: the unreachable project is an SSH project on a server that can't be reached.)_
  - Add `tests/e2e/workspace.spec.ts`, per Design §9.
  - Update `smoke`, `projects-screen` and `design-tokens`.
  - (AC3, AC10)

  **Check:** `pnpm e2e` passes.

- [x] **T8: Docs.**
  - The CHANGELOG entry.
  - D50 in `docs/decisions.md`.
  - design-notes §7, with the kept differences.
  - The `history` field in `docs/workflow-engine.md`.
  - PRD F4 "Built so far".
  - CLAUDE.md, README.md and `docs/workflow.md` where stale, and the progress file's follow-ups.
  - (AC11)

  **Check:** `pnpm format:check` passes, and `git diff --stat` lists each doc named in Design §10.

- [x] **T9: Full check.**
  - Run `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm e2e`.
  - (AC10)

  **Check:** every command exits 0.
