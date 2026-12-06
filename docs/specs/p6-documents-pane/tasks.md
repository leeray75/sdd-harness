# Tasks: p6-documents-pane

Work in order. After each task, run its check, then tick the box.

- [x] **T1: The Markdown subset.**
  - Add `src/shared/markdown-lite.ts` with `parseMarkdown` and its block and inline types (Design §2).
  - Add `tests/unit/markdown-lite.test.ts`: every kind, the line ranges, the HTML, link and image cases, and the four sdd templates.
  - (AC2)

  **Check:** `pnpm test -- markdown-lite` passes; `pnpm typecheck` passes.

- [x] **T2: The shared pane derivations.**
  - Add `src/shared/documents-pane.ts`: `DOC_TABS`, `docTabsOf`, `stageDocOf`, `taskRowsOf`, `changedLinesOf`, `specChecksOf`, `STORY_NOTE` and `DOC_TEXTS` (Design §3).
  - Add `tests/unit/documents-pane.test.ts`.
  - (AC1, AC4, AC5, AC7)

  **Check:** `pnpm test -- documents-pane` passes; `pnpm typecheck` passes.

- [x] **T3: Main reads, watch and story source.**
  - Export `inspectSpecFile` from `spec-folders.ts`, with the same behaviour.
  - Add `src/main/workflow/feature-docs.ts` (`readFeatureDocs`, `createFeatureDocsWatcher`) and the handlers for `harness:feature-docs`, `harness:feature-docs-watch` and `harness:story-source`, plus the `harness:feature-docs-changed` push. They live in `src/shared/bridge.ts`, `src/main/index.ts` and `src/preload/index.ts`, with the handler logic in a testable module (Design §4).
  - Add `tests/unit/feature-docs.test.ts` and `tests/unit/feature-docs-calls.test.ts`.
  - (AC3, AC8)

  **Check:** `pnpm test -- feature-docs env-boundary spec-folders` passes; `pnpm typecheck` passes.

- [x] **T4: The pane in the renderer.**
  - Add `DocumentsPane.tsx`, `MarkdownView.tsx`, `TasksRows.tsx`, `DocReader.tsx` and `DocumentsPane.css`, and place the pane in `WorkspaceScreen.tsx` (Design §5): the tabs, the panel, the facts, the highlight, the auto-pick, collapse, the separator, `localStorage`, the pulse, Copy and Open full.
  - Add `tests/unit/markdown-view-render.test.ts` and the tsconfig include and exclude.
  - (AC1, AC2, AC4–AC7, AC9)

  **Check:** `pnpm test -- markdown-view-render` passes; `pnpm typecheck` and `pnpm lint` pass; no hex in `DocumentsPane.css`.

- [ ] **T5: The e2e tests and the design comparison.**
  - Add `tests/e2e/documents-pane.spec.ts`, scenarios (a) to (g) (Design §6).
  - Fix any existing e2e test that the taller main column affects, without weakening what it checks.
  - Compare the screenshot with Main and Flow3–Flow6.
  - (AC1, AC3–AC7, AC9)

  **Check:** `pnpm e2e` passes; `test-results/documents-pane/` holds the 1440 by 900 screenshot.

- [x] **T6: The docs.**
  - Write every item in Design §7: CHANGELOG, D57, design-notes §6, §7 and §11, workflow-engine.md, PRD F4, CLAUDE.md, README.md and workflow.md where stale, and the progress file.
  - (AC11)

  **Check:** each named doc is in `git diff --name-only`; `pnpm format:check` passes.

- [ ] **T7: The full check.**
  - Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e`.
  - (AC10)

  **Check:** all five pass.
