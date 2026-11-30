# Make the three Projects screens match their designs, with a two-step Add project wizard

**Parent:** none: no parent chosen
**Spec:** docs/specs/p4-projects-design-match/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p4-projects-design-match

## Context

Phase 4's Definition of done says the three Projects screens match their designs, and a capture at 1440×900 showed they don't. The Projects screen has an inset side panel, grey decision buttons and no breadcrumb. The Where step is width-capped. The wizard has the rules on a separate third step, and the design draws them beside the checks. This work makes the screens match. The wizard becomes two steps with the name taken from the folder (D49, amending D47), and every difference that is kept is listed with its reason. It also fixes the macOS CI failure of `tests/unit/spec-watch.test.ts` (run 46426282182) in the test only.

## Required work

- T1 Spec-watch macOS test
- T2 Title bar breadcrumb
- T3 Projects screen layout
- T4 Card and Needs you buttons
- T5 Where step width and spacing
- T6 Two-step model
- T7 Page 2
- T8 E2E
- T9 Capture and compare
- T10 Docs
- T11 Full checks

## Acceptance criteria

- **AC1:** The Projects screen at 1440×900 matches `Projects.png` in layout:
  - the side panel is full height and flush right (the e2e bounding-box check);
  - Add project has its "+" icon, above the grid at the right;
  - the chip is at the card's right;
  - the decision buttons are filled with the warning token;
  - the title bar shows "Projects".
- **AC2:** The Where step at 1440×900 has no width cap (the e2e width check) and matches `Projects2Env.png` in spacing and type sizes. The breadcrumb reads "Projects / Add project", with a space on each side of "/" and the current crumb in the primary text token.
- **AC3:** The wizard has two steps (two pills). Page 2 shows:
  - the full-width folder row;
  - the checks as rows with an icon and an `sr-only` status word, with no box per check;
  - "Rules for this project" beside them, with the same controls and values as the old Rules step;
  - a Next bar titled "Add <name>".

  Add project there adds the project, and Back returns to Where with the place kept.
- **AC4:** The project name is `defaultProjectName(root)`. A folder with no usable name blocks Add project with `FOLDER_NAME_REASON`. The `add` request's shape and main's checks are unchanged (`tests/unit/add-project-calls.test.ts` passes unchanged).
- **AC5:**
  - The Add project reason follows the order in Design §3, covered by unit tests.
  - Focus moves to the new step's heading on Continue and on Back.
  - Every control is a real element with a visible focus ring.
  - Status is never shown by colour alone.
- **AC6:** Only design tokens are used in the changed CSS: no ad-hoc hex, and the `design-tokens` e2e passes.
- **AC7:** A capture of the built app at 1440×900 has been compared with the three PNGs. Every remaining difference is listed in design-notes §7 with its reason.
- **AC8:** Docs (Design §6):
  - D49 is in `decisions.md`, and D47 is marked amended;
  - CLAUDE.md reads D1–D49;
  - design-notes §7, workflow-engine, PRD F3 and README say two steps wherever they named the steps;
  - CHANGELOG `[Unreleased]` has an entry;
  - the progress file's follow-ups are updated.

  All of it is done on the feature branch.
- **AC9:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
- **AC10:** The `spec-watch.test.ts` edit test edits again every 250 ms until `changed` is seen, within the 2 s `WAIT_MS`, with its assertions unchanged (Design §7). `src/main/workflow/spec-watch.ts` is unchanged. The test passes locally five runs in a row, and the PR's CI run passes on all four jobs, macOS included.

## Out of scope

- New IPC, and any change to the five wizard calls, the `add` request (`environment`, `name`, `root`, `rules`), the rules model, `parseRules` or main's git gate.
- The Add server dialog's content (it has no design), and the SSH card's Add server, Check host key and Remove controls beyond spacing.
- Connecting a tracker: the tracker row's Connect stays disabled with its reason.
- Opening the project after the add (phase 5), sessions, and "opens sessions read-only" (carried to phase 5).
- A Project name field. The card's Rename changes the name after the add.
- Other phases' screens, and the empty state's design (it is drawn nowhere; it keeps its current layout inside the new frame).
- Light theme, and any new design token.

## Links

- Plan: docs/specs/p4-projects-design-match/PLAN.md
- Spec and tasks: docs/specs/p4-projects-design-match/SPECS.md, docs/specs/p4-projects-design-match/tasks.md
