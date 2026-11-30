# Plan: p4-projects-design-match

Ticket: none (vibe planning; Phase 4 row 10, added by the Definition of done check)
Status: approved
Date: 2026-11-30

## Objective

The Phase 4 Definition of done requires the three Projects screens to match their designs, and they don't yet. The designs are `Projects`, `Projects2Env` and `Projects3Setup`. This subtask changes the Projects screen and the Add project wizard to match the drawings at 1440×900. It also merges the wizard's rules step into the folder step, as the design draws it. Every difference that is kept gets a reason in design-notes.

## Scope

- **In:**
  - **Projects screen.**
    - A full-height side panel flush right (Needs you, Running, Shipped this week).
    - Add project with a "+" icon, above the card grid at the header's right.
    - Filled warning (amber) decision buttons on the cards and in Needs you.
    - The environment chip at the card's right, beside the name.
    - The title-bar breadcrumb "Projects".
    - Spacing, type sizes and colours from `Projects.dc.html`.
  - **Where step.**
    - Full content width (no 880 px cap), with the design's padding, title sizes and card sizes.
    - The breadcrumb "Projects / Add project" spaced as drawn, with the current crumb highlighted.
  - **Folder, checks and rules page.**
    - One page: the folder field at full width with Browse, then two columns. The checks are on the left as compact rows with status icons and the row action at the right. "Rules for this project" is on the right: the two locked rules, the round limit, the model policy and the commit message.
    - The Next bar is "Add <name>" with Add project and Back.
  - **The wizard.** It has two steps and two pills: Where, then Folder and checks. This amends D47's three steps and is recorded as D49.
  - **The project name.** The Project name field is removed. The name is `defaultProjectName(root)`, the folder's last part. A name the store would refuse is the Next bar's reason, and the card's Rename changes the name later.
  - **Tests.**
    - The e2e: `projects-screen`, `add-project`, `ssh-server-add`, `smoke` and `design-tokens`.
    - The unit tests of the wizard view helpers.
    - Each is updated only where the layout, the step count or the text changes.
  - **Docs.**
    - CHANGELOG.
    - design-notes §7: the Projects and Add project sections, with every kept difference and its reason.
    - D49 in `decisions.md`, with D47 marked as amended.
    - The D-range in CLAUDE.md.
    - workflow-engine "Projects", wherever it says three steps.
    - PRD F3, if it names the steps.
    - The progress file's follow-ups.
- **Out:**
  - New behaviour beyond the step merge and the name source.
  - New IPC, or changes to the wizard calls, the `add` request or the rules model.
  - The Add server dialog's own content (there is no design for it).
  - Connecting a tracker (Connect stays disabled with its reason).
  - Opening the project after the add (phase 5), and sessions.
  - Other phases' screens.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Wizard steps | Two steps, as drawn: Where, then one page with the folder, the checks and the rules side by side, and Add project. Recorded as D49, amending D47's three steps; calls and rules model unchanged | Keep three steps, restyle each, and list the split as a kept difference |
| Project name | From the folder: drop the field, use `defaultProjectName(root)`, show it in the Next bar as "Add <name>", rename later from the card | Keep a name field under the folder row, as a kept difference |
| This computer line | Keep "<OS> · runs commands on this computer" (no shell, D6 and D31, already in design-notes §7). The DoD note that called it a gap is corrected | The design's "runs commands in PowerShell or Git Bash" |
| Card "…" menu (default, not asked) | Keep it (Rules, Rename, Remove: D46, D47), styled to sit quietly beside the chip; a kept difference | Remove it, or move its items elsewhere |
| Last button label (default) | Keep "Add project", not "Add and open": opening is phase 5 (design-notes §7) | "Add and open" |
| Connect tracker (default) | Stays in the tracker row, disabled with its reason, as now | An enabled Connect |
| Base branch (default) | `feature/p4-projects-design-match` from `main` (created) | none |

## Approach

1. **Projects screen.**
   - `src/renderer/projects/ProjectsScreen.tsx` and `.css`: the layout becomes a grid column plus a full-height aside with a left border and the `bg/panel` token. The header has the title and subtitle on the left and Add project (with a "+" icon) on the right.
   - `ProjectCard.tsx` and `.css`: the name and chip on one row, the chip at the right with the "…" menu next to it. The decision action uses the warning button style.
   - `src/renderer/App.tsx`: pass `['Projects']` to `TitleBar` on the Projects view.
   - `TitleBar` crumb CSS: the gap around "/" and the current crumb in primary text, the earlier crumbs muted.
2. **Where step.** In `AddProject.css`, remove the 880 px cap and set the padding and title sizes from `Projects2Env.dc.html`. The card text stays as `src/shared/add-project.ts` gives it.
3. **The second page.**
   - `FolderStep.tsx`: the full-width folder row, the checks as rows (icon, title, detail, action), and the two-column grid.
   - `RulesStep.tsx`: becomes the right column, under the "Rules for this project · enforced by the app" header. Its fields and checks are unchanged.
   - `AddProjectWizard.tsx`: `WizardStep` becomes 1 | 2, and Add project runs on step 2. The name is derived and not kept in state.
   - `StepPills.tsx`: two pills.
   - `view.ts`: the folder and add block reasons merge into one Next-bar reason. The order is no folder, then the git check, then the name, then the commit format.
4. **Tests.**
   - Update the wizard e2e (two pills, no name field, Add project on page 2) and the `projects-screen` e2e.
   - Update the unit tests of the view helpers for the merged reason.
   - Add a 1440×900 check that the aside's right edge meets the window edge and that the Where page fills the content width. Both are cheap bounding-box asserts in the e2e.
5. **Docs**, as listed under Scope. Then capture the built app at 1440×900 against the three PNGs, and list every difference that remains in design-notes with its reason.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The Projects view passes no breadcrumb | `src/renderer/App.tsx:49`: `location` is set only for `view === 'add'` |
| The Where page is width-capped | `src/renderer/projects/add/AddProject.css:8`: `max-width: 880px` |
| A default name helper already exists in shared code | `src/shared/add-project.ts:349`: `defaultProjectName(root)` |
| The add request is unchanged by dropping the field | `src/shared/add-project.ts:248`: the request is `environment`, `name`, `root`, `rules`; the renderer still sends a name |
| The This computer line is deliberate | `src/shared/add-project.ts:491` and design-notes §7, "The This computer line" |
| The wizard has three steps today | `AddProjectWizard.tsx:52, 273`: `step === 3` carries the add block |
| Connect tracker is already a disabled later action | `FolderStep.tsx:151-159` |

## Risks

- **Two-column page at narrow widths.** The window's minimum size may squeeze the columns. The spec sets a breakpoint where the rules column wraps below the checks. The e2e at 1440×900 and a manual look at the minimum size would reveal it.
- **A folder whose last part the store refuses.** Examples are a drive root like `C:\` and a name that is too long. The merged Next-bar reason must say so, and a unit test covers it.
- **The e2e selectors are tied to the old step text.** They are updated in the same change, so a failing e2e shows a missed spot.
- **Focus on the step change.** When step 2 shows, focus must move to its heading, as it does today. The e2e checks it.

## Open questions

None.
