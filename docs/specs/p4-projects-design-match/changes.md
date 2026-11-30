# Changes: p4-projects-design-match

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| tests/unit/spec-watch.test.ts | edited | The edit test edits again every 250 ms until `changed` arrives, within `WAIT_MS`, with a why-comment (macOS FSEvents can start after the first edit). Assertions unchanged. | T1 |
| src/renderer/App.tsx | edited | Passes `['Projects']` to `TitleBar` on the Projects view (`PROJECTS_LOCATION`). | T2 |
| src/renderer/titlebar.css | edited | Each crumb is a flex row, so "/" has a space on each side; the current crumb (`aria-current`) uses the primary text token. | T2 |
| src/renderer/projects/ProjectsScreen.tsx | edited | Header (with Add project and its "+" icon) and the alert move into the main column; the aside is a sibling column, full height. | T3 |
| src/renderer/projects/ProjectsScreen.css | edited | Root grid cancels the app main's padding so the aside is flush right and full height; main column has the design's padding and scrolls; card grid minmax 300 px; side panel tokens; decision buttons keep the warning fill. | T3, T4 |
| src/renderer/projects/ProjectCard.css | edited | Name takes the free space so the chip sits at the right; action 12 px semibold; a disabled decision keeps the warning fill. | T4 |
| src/renderer/projects/add/AddProject.css | edited | Wizard: no 880 px cap and no doubled padding (the app main pads); sizes from Projects2Env (subtitle, card title and radius, Next bar). Page 2: full-width folder row, two-column grid, check rows with no box, rule rows, token switch, selected card on `--accent-soft`. | T5, T7, T9 |
| src/renderer/projects/add/NextBar.tsx | edited | The arrow is a 16 px inline SVG, as drawn, instead of a text character. | T5 |
| src/renderer/projects/add/view.ts | edited | `WizardStep` is 1 or 2 and `STEP_LABELS` has two labels; `FOLDER_NAME_REASON`; `folderName` (a drive letter and a line break count as no usable name); `addBlock(root, checks, commitFormat)` in the Design §3 order; `folderBlock`, `nameProblem` and `NAME_REASON` removed. | T6 |
| tests/unit/add-project-view.test.ts | edited | Two pills; `folderName` cases; `addBlock` order, including `C:\`, `/` and a line break. | T6 |
| src/renderer/projects/add/AddProjectWizard.tsx | edited | Two steps; the name is the folder's (`defaultProjectName` in the request); page 2 gets the rules as its right column; Next bar titled "Add <name>" (or "Add a project"), with Add project then Back; focus moves to the heading on each step change. | T7, T9 |
| src/renderer/projects/add/FolderStep.tsx | edited | Full-width folder row; Project name field removed; check rows with a status SVG and an `sr-only` status word; the two-column grid with the rules slot. | T7 |
| src/renderer/projects/add/RulesStep.tsx | edited | The right column "Rules for this project": the same switches, selects, reasons and commit field, in the design's row layout. | T7 |
| src/renderer/projects/add/StepPills.tsx | edited | Comment says two pills (D49). | T7 |
| tests/e2e/add-project.spec.ts | edited | Two pills; no Project name field; Next bar "Add <name>"; Add project on page 2 adds the card; Back returns to Where with focus on the heading; 1440×900: Where cards wider than 1100 px and checks and rules side by side. | T8 |
| tests/e2e/projects-screen.spec.ts | edited | Empty-state Add project scoped to `.projects__empty`; new 1440×900 test: breadcrumb "Projects", aside flush right and full height (within 1 px), Add project icon, amber decision buttons. | T8 |
| tests/e2e/ssh-server-add.spec.ts | edited | Selector changed: Add project in the empty state is scoped to `.projects__empty`, because the header button now sits in the same "Project list" region. | T8 |
| tests/e2e/window-chrome.spec.ts | edited | The location slot reads "Projects" on the Projects home (Design §1) instead of being empty. Not in Design §5's list, but the old assertion contradicts Design §1. | T8 |
| docs/decisions.md | edited | D49 added after D48 (two steps, name from the folder, alternatives); D47 gets an "Amended by D49" bullet. | T10 |
| CLAUDE.md | edited | "settled decisions D1–D49". | T10 |
| README.md | edited | Decisions table row reads D1–D49. | T10 |
| docs/design-notes.md | edited | §7: Projects two-step wizard, name from the folder, the replaced one-step-per-page note, and a new "Kept differences" list with reasons (AC7). | T9, T10 |
| docs/workflow-engine.md | edited | Wizard paragraph notes D49: the name is the folder's and the request shape and main's gate are unchanged. | T10 |
| docs/PRD.md | edited | F3: the wizard is two steps (D49) and the project is named after its folder. | T10 |
| docs/phases/phase-04-projects.md | edited | Wizard scope line: where, then the folder with its checks and rules on one page (D49). | T10 |
| CHANGELOG.md | edited | Unreleased, Changed: Projects screen layout and the two-step wizard; Added D47 entry now says two steps. | T10 |
| docs/phases/phase-04-progress.md | edited | D49 under Decisions; the This computer line corrected as deliberate, not a gap; the folder-and-checks note says two steps (D49); new follow-up block with the spec-watch macOS run ids and the fix. | T10 |
| docs/specs/p4-projects-design-match/tasks.md | edited | Ticks T1 to T11 (each after its check passed). | T1-T11 |
| docs/specs/p4-projects-design-match/changes.md | created | This record. | T1-T11 |
