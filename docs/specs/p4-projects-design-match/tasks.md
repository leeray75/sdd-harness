# Tasks: p4-projects-design-match

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Spec-watch macOS test.** In `tests/unit/spec-watch.test.ts`, change only the test "reports changed through onChange within 2 s after an approved SPECS.md is edited" (Design §7): start `nextMatching` for `changed`, then edit `p3-x/SPECS.md` with new text every 250 ms until it settles or `WAIT_MS` passes. Keep its assertions, and add the why-comment. `src/main/workflow/spec-watch.ts` is not edited. **Check:** `pnpm vitest run tests/unit/spec-watch.test.ts` passes five runs in a row, and `git diff --stat src/main/workflow` is empty.
- [x] **T2 — Title bar breadcrumb.**
  - Pass `['Projects']` to `TitleBar` on the Projects view in `src/renderer/App.tsx`.
  - Style the crumbs (Design §1, Title bar): a space on each side of "/", the current crumb in the primary text token, the earlier crumbs muted.

  **Check:** `pnpm typecheck` and `pnpm lint` pass.
- [x] **T3 — Projects screen layout.**
  - Rework `ProjectsScreen.tsx` and `ProjectsScreen.css` (Design §1, Frame and Header): two full-height columns, the aside flush right and scrolling on its own, and the header with Add project and its "+" icon on the right.
  - Use the sizes and spacing from `Projects.dc.html`, with tokens only.

  **Check:** `pnpm typecheck` and `pnpm lint` pass, and a dev run shows the layout.
- [x] **T4 — Card and Needs you buttons.**
  - Rework `ProjectCard.tsx` and `ProjectCard.css`: the name and chip on one row, then the "…" menu; the path, the stage bar, and the state line with its action.
  - Give the decision actions on cards and in Needs you the filled warning button.

  **Check:** `pnpm vitest run tests/unit/projects-view.test.ts` passes, and `pnpm lint` is clean.
- [x] **T5 — Where step width and spacing.** Remove the 880 px cap in `AddProject.css`, and set the title, pills, cards, selects and Next bar sizes from `Projects2Env.dc.html` (Design §2). **Check:** `pnpm lint` passes, and a dev run at 1440×900 fills the width.
- [x] **T6 — Two-step model.** In `src/renderer/projects/add/view.ts` (Design §3):
  - set `WizardStep = 1 | 2`, and give `STEP_LABELS` two labels;
  - add `FOLDER_NAME_REASON`, and make `addBlock(root, checks, commitFormat)` follow the Design §3 order;
  - merge or remove `folderBlock` and `nameProblem`.

  Update `tests/unit/add-project-view.test.ts`, including `C:\`, `/` and a line-break name. **Check:** `pnpm vitest run tests/unit/add-project-view.test.ts` passes.
- [x] **T7 — Page 2.**
  - `FolderStep.tsx`: the full-width folder row, the check rows (an SVG icon plus an `sr-only` status word, the action at the right) and the two-column grid.
  - `RulesStep.tsx`: becomes the right column, with the same controls, labels, reasons and values.
  - `AddProjectWizard.tsx`: two steps, the name derived with `defaultProjectName(root)`, the Next bar "Add <name>" with Add project and Back, and focus on each step's heading.
  - `StepPills.tsx`: the comment says two pills.

  **Check:** `pnpm typecheck`, `pnpm lint` and `pnpm test` pass.
- [x] **T8 — E2E.**
  - Update `tests/e2e/add-project.spec.ts` and `tests/e2e/projects-screen.spec.ts` (Design §5): two pills, no name field, "Add <name>", Back, the breadcrumb, the aside bounding box, the Add project icon, the Where width, and the side-by-side columns at 1440×900.
  - Touch `ssh-server-add.spec.ts`, `smoke.spec.ts` and `design-tokens.spec.ts` only if a selector or text they use changed.

  **Check:** `pnpm e2e` passes.
- [x] **T9 — Capture and compare.**
  - Capture the built app at 1440×900: the Projects screen with seeded projects, the Where step, and page 2 with a git folder. Use `HARNESS_USER_DATA` and Playwright, with a script outside the repo.
  - Compare each capture with its PNG, and fix what differs. List what is kept, with reasons, for T10.

  **Check:** the captures are compared, and the kept list is written.
- [x] **T10 — Docs.** Do every item in Design §6:
  - D49, and D47's "Amended by D49" line;
  - CLAUDE.md D1–D49;
  - design-notes §7, including the kept differences;
  - workflow-engine "Projects", PRD F3 and README, wherever they name the steps;
  - CHANGELOG `[Unreleased]`;
  - the progress file: D49, the corrected Definition of done note, and a new follow-up block.

  **Check:** `grep -n "D49" docs/decisions.md CLAUDE.md` finds both, `grep -rn "three steps" docs CLAUDE.md README.md` finds only historical spec folders, and `pnpm format:check` passes.
- [x] **T11 — Full checks.** Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` (AC9, AC10). **Check:** all five pass.
