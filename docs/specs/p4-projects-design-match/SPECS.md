---
status: approved
ticket:
---

# p4-projects-design-match

## Problem

Phase 4's Definition of done says the three Projects screens match their designs (`docs/design/screens/Projects.dc.html`, `Projects2Env.dc.html`, `Projects3Setup.dc.html`). A capture of the built app at 1440×900, compared with `docs/design/png/`, showed they don't (`docs/phases/phase-04-progress.md`, first follow-up):

- **Projects screen.** The side panel is inset rather than full height and flush right. Add project sits in the corner with no "+". The decision buttons are grey, not amber. The environment chip isn't at the card's right. The title bar has no "Projects" breadcrumb.
- **Where step.** It is capped at 880 px. The breadcrumb's spacing is wrong, and the current crumb isn't highlighted.
- **Folder and checks.** The design shows one page with the checks and the rules side by side, and the wizard has the rules on a separate third step.

## Goals

- **G1:** The Projects screen matches `Projects.dc.html`:
  - the layout, with a full-height side panel flush right;
  - the header with Add project and its "+";
  - the card, with the chip at the right and amber decision buttons;
  - the title-bar breadcrumb.
- **G2:** The Where step matches `Projects2Env.dc.html`: full content width, the design's spacing and type sizes, and the breadcrumb "Projects / Add project" with the current crumb highlighted.
- **G3:** The wizard has two steps, as `Projects3Setup.dc.html` draws:
  - Where, then one page with a full-width folder row;
  - the checks as compact rows on the left;
  - "Rules for this project" on the right;
  - a Next bar that adds the project.

  The project name comes from the folder. This is D49, which amends D47's three steps.
- **G4:** Every difference from the designs that is kept is listed in design-notes §7 with its reason. The docs say two steps everywhere they said three.
- **G5:** The macOS unit failure in `tests/unit/spec-watch.test.ts` is fixed (Design §7). The test "reports changed through onChange within 2 s after an approved SPECS.md is edited" failed on macOS in the push run [46426282182](https://github.com/leeray75/sdd-harness/actions/runs/46426282182). That run was commit `e1c1ff5`, which changed only the progress file. The same code had passed on macOS in run 46426100202 (`36d9eb5`).

## Non-goals

- New IPC, and any change to the five wizard calls, the `add` request (`environment`, `name`, `root`, `rules`), the rules model, `parseRules` or main's git gate.
- The Add server dialog's content (it has no design), and the SSH card's Add server, Check host key and Remove controls beyond spacing.
- Connecting a tracker: the tracker row's Connect stays disabled with its reason.
- Opening the project after the add (phase 5), sessions, and "opens sessions read-only" (carried to phase 5).
- A Project name field. The card's Rename changes the name after the add.
- Other phases' screens, and the empty state's design (it is drawn nowhere; it keeps its current layout inside the new frame).
- Light theme, and any new design token.

## Design

### 1. Projects screen (`Projects.dc.html`)

- **Frame.** `ProjectsScreen` has two columns that fill the main area's full height:
  - The main column holds the header, the filters, the grid or the empty state, and the alert. It uses the design's padding.
  - The `aside` ("Needs you, running and shipped") is full height and flush with the right edge of the window. It has the design's width, a left border in the border token and the side-panel background token, and it scrolls on its own.
  - The grid has three columns at 1440×900, as drawn, and wraps to fewer at the window's minimum width (1024).
- **Header.** The title and subtitle are on the left. Add project is on the right, as a primary button with a "+" icon (an inline SVG, `aria-hidden`), placed above the grid as drawn. The empty state keeps its own Add project in the list.
- **Card.**
  - The name and the environment chip share the first row, with the chip at the right. The "…" menu (Rules, Rename, Remove; D46, D47) follows the chip as a quiet icon button, and stays a kept difference.
  - Under that row come the monospace path, the stage bar, and then the state line with the card's one action at the right.
  - A decision action (approve or decide) uses the filled warning button: the warning token's background and the dark text token, as drawn. The other actions keep the secondary style.
  - The colours of the selected, running and unreachable cards follow the design's border and background tokens.
- **Needs you items** use the same filled warning button. Their rows, and the Running and Shipped this week sections, follow the design's sizes and spacing.
- **Title bar.** `App.tsx` passes `['Projects']` to `TitleBar` on the Projects view, and `['Projects', 'Add project']` on the wizard, as now. In `TitleBar`'s CSS, the "/" gets space on both sides, the current crumb (`aria-current="page"`) uses the primary text token, and the earlier crumbs use the muted token.

### 2. Where step (`Projects2Env.dc.html`)

- Remove the `max-width: 880px` cap. The wizard fills the main area's width with the design's padding.
- The title, the subtitle and the step pills use the design's sizes.
- The four cards form a two-column grid with the design's card padding, title size and line spacing.
- The selects (distribution, server, Docker host) and the Next bar use the design's widths.
- The card texts stay as `whereCards` in `src/shared/add-project.ts` gives them. The This computer line stays "`<OS>` · runs commands on this computer" (D6, D31), and it is a kept difference.

### 3. Two steps (D49, amends D47)

- **Types.**
  - `WizardStep` becomes `1 | 2`.
  - `STEP_LABELS` becomes `Where` and `Folder and checks`, so the pills are two. They are drawn and announced as now: done is green with a check, current is blue, and they are not buttons.
  - `RulesStep` is no longer a step of its own.
- **Page 2 layout.**
  - The header: "Add a project", then the place's name (`placeName`).
  - Then the pills, and the Folder label above a full-width row: the folder input in monospace, filling the row, with Browse at the right for This computer and WSL only (D47). A typed folder for SSH and containers works as now.
  - Then a two-column grid (each column 1fr, with the design's gap):
    - **Left:** "Checks" with the muted note "run automatically", then one row per check.
    - **Right:** "Rules for this project" with the muted note "enforced by the app", then the rule rows.
  - Then the Next bar.
- **A check row** has three parts:
  - a status icon at the left, an inline SVG coloured by status, plus the status word in `sr-only` text from `checkStatusText`, so the status is never colour alone;
  - the title and detail;
  - the check's action at the right, which for the tracker is Connect tracker, disabled with its reason as now.

  The rows are separated by a border line, with no box per check. A running check shows its loading state in the row.
- **A rule row** has the title and detail on the left and the control on the right:
  - Code changes need an approved spec: a locked switch;
  - Review before every result: a locked switch;
  - Automatic review rounds: a select;
  - Models: a select, with Custom disabled with its reason;
  - Commit message: a full-width monospace input under its title.

  The controls, their labels, their reasons (`aria-describedby`) and their values are the ones `RulesStep` has today.
- **The name.** The Project name field is removed. The name sent in `add` is `defaultProjectName(root)`. `name` is no longer wizard state; it is derived from the folder.
- **The Next bar on page 2:**
  - the label "NEXT", and the title "Add <name>", or "Add a project" while the folder is empty;
  - the reason or detail line;
  - the primary button **Add project** (a kept difference from "Add and open": opening is phase 5);
  - **Back**, which returns to Where with the place kept.
- **The reason Add project waits for** is one function, `addBlock(root, checks, commitFormat)`, in this order:
  1. no folder: `FOLDER_REASON`;
  2. the folder has no usable name;
  3. a git check that is not ok (`checksBlockAdd`);
  4. a commit message `parseRules` refuses.

  The no-usable-name case is a new reason, `FOLDER_NAME_REASON` = "Choose a folder with a name, not a drive or the file system root". It covers `defaultProjectName(root)` being empty (`C:\`, `/`), and a name with a line break (`nameProblem`'s rule). `folderBlock` and `nameProblem` merge into it, or are removed if nothing else uses them. The reason is shown in the Next bar and set as the button's `title`, as today.
- **Focus.** Showing page 2 moves focus to its heading, as the step change does today. Back moves it to the Where heading.
- **What doesn't change:** the checks still run after the folder edit delay (`CHECK_DELAY_MS`), main still runs the git gate again, and the `add` request's shape and the rules passed are the same.

### 4. Kept differences (design-notes §7)

These are listed in §7 with their reasons:

- the This computer line;
- "Add project" rather than "Add and open";
- the card's "…" menu;
- no Project name field (the name is the folder's last part, and Rename changes it);
- Connect tracker disabled;
- the SSH card's Add server and untrusted-server rows (D48);
- the empty state;
- any other difference found in the final capture, each with its reason.

### 5. Tests

- **`tests/e2e/add-project.spec.ts`:**
  - two pills;
  - no Project name field;
  - the Next bar title "Add <folder name>";
  - Add project on page 2 adds the project, and the card shows the folder's name;
  - Back from page 2 returns to Where.
- **`tests/e2e/projects-screen.spec.ts`:**
  - the title bar's location nav reads "Projects";
  - at a 1440×900 window, the aside's right edge equals the viewport width, its top meets the main area's top, and its bottom meets the main area's bottom (bounding boxes, within 1 px);
  - Add project has its icon.
- **`tests/e2e/add-project.spec.ts`, at 1440×900:** the Where page's card grid is wider than 1100 px (no cap), and on page 2 the checks and rules columns sit side by side (the rules column's left edge is greater than the checks column's right edge).
- **`tests/e2e/ssh-server-add.spec.ts`, `smoke.spec.ts` and `design-tokens.spec.ts`:** changed only if a selector or text they use changes.
- **`tests/unit/add-project-view.test.ts`:** `stepPills` with two steps, and `addBlock` in its order, including `FOLDER_NAME_REASON` for `C:\`, `/` and a name with a line break.
- **The `design-tokens` rule still holds:** no ad-hoc hex in the changed CSS.

### 6. Docs

- **`docs/decisions.md`:** D49, "Add project wizard: two steps, name from the folder". It amends D47's three steps, with the alternatives not taken (keep three steps; keep a name field). D47 gets an "Amended by D49" line.
- **`CLAUDE.md`:** D1–D49 in "Read before planning", and the Projects mention in point 5 if it names the steps.
- **`docs/design-notes.md` §7:**
  - the Projects (page 4) and Add project (D47) sections now say two steps, with the name from the folder and the kept-differences list (§4 above);
  - "Three steps, not one page" is replaced;
  - "The last button reads Add project" is kept.
- **Also updated:**
  - `docs/workflow-engine.md` ("Projects"), wherever it says three steps or Rules and models;
  - `docs/PRD.md` F3, if it names the steps;
  - `README.md`, if it describes the wizard.
- **`CHANGELOG.md` `[Unreleased]`:** the Projects screen layout, and the two-step wizard.
- **`docs/phases/phase-04-progress.md`:**
  - D49 under Decisions added;
  - the Definition of done follow-up is corrected: the This computer line is deliberate and not a gap;
  - a new `p4-projects-design-match` follow-up block lists what was done and any difference left;
  - the spec-watch macOS failure and its fix (§7), with the run ids.

### 7. The spec-watch macOS test (CI fix)

- **Evidence.** The test failed on the macOS job of run 46426282182, and passed on Linux and Windows in the same run. The commit changed only `docs/phases/phase-04-progress.md`, so its code is the code of `36d9eb5`, whose run (46426100202) passed on macOS. One tree passed and failed this test on macOS. That points to timing in the test, not to a change in `spec-watch.ts`. It is the same kind of failure as the `env-local` watch test fixed in `323188d`: a single edit, made right after the watch starts, with no event reported.
- **The fix, in the test only:**
  - After `refresh()` reports `approved`, start waiting for a `changed` value (`nextMatching`, still bounded by `WAIT_MS`, 2 s).
  - While none has arrived and less than `WAIT_MS` has passed, edit `p3-x/SPECS.md` with new text every 250 ms.
  - The assertions stay as they are: the value is `{ feature: 'p3-x', approval: 'changed' }`, and `current()` agrees.
  - A comment says why: macOS FSEvents can start its stream after the first edit.
- **No product change.** `src/main/workflow/spec-watch.ts` and the local watch backend are not edited. If the test still fails on macOS after this fix, treat it as a possible defect in the watcher, not as timing, and record it in the progress file.
- **The other tests in the file are unchanged.** The closed-watcher, no-callback-after-close and refresh tests don't wait for a real event.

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

## Open questions

- Settled in planning (2026-11-30):
  - **Two steps, as drawn (D49).** Not taken: keep three steps.
  - **The name comes from the folder.** Not taken: keep a name field.
  - **The This computer line stays "runs commands on this computer".** Not taken: the design's shell wording.
  - **The spec-watch macOS CI failure is fixed in this subtask (the user asked).** It is a test-only fix (Design §7), not a separate subtask.
  - **Defaults:** the "…" menu stays, the last button stays "Add project", and Connect tracker stays disabled.
