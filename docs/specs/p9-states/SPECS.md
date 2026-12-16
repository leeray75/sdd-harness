---
status: approved
ticket:
---

# p9-states: the states that are not drawn, and dark scroll bars

## Problem

Section 9 of `docs/design-notes.md` lists the states the design does not draw. Several are missing or built only in part. About half of the app's controls do not react to the pointer. The Workspace says "No projects yet" while the projects are still being read, and also when the read fails, so a user can believe their work is gone. The Builds page shows an unreachable project as one grey line with no way to reconnect. Scroll bars are white on the dark theme.

Three small problems noted for this row belong here too: a gap around the Workspace, the bars above the pages that do not line up with the page, and the budget word "80% used" beside a real figure of 84%.

This is row 3 of Phase 9.

## Goals

- **G1: Hover and pressed.** Every enabled control follows section 9. Colours come from the tokens only, and a disabled control never changes.
  - **Filled controls:** 6% lighter on hover, 6% darker on press, with the `color-mix` rule of `Button.css`.
  - **Transparent or outlined buttons:** `bg/chip` on hover, `bg/raised` on press.
  - **List rows** (the sidebar's features and history, menu items, switcher options, and the label rows that hold a radio or a checkbox): `bg/raised` on hover, `bg/chip` on press. A row that sits on a `bg/raised` surface uses the two the other way round, so its hover can be seen.
  - **A selected row, tab or filter** keeps its selected fill and border, 6% lighter on hover and 6% darker on press. It never takes the plain row's hover.
  - **Text fields and selects:** the border goes from `border/control` to `border/strong` on hover. They have no pressed state. A focused field keeps its focus look.
  - **Title bar:** the caption buttons keep their hover and gain a pressed state. The Close button stays red.
- **G2: One skeleton.** A `Skeleton` component in `src/renderer/components/` draws still bars in `bg/chip` with the shapes line, row and card.
  - The bars are `aria-hidden`. Beside them is a `role="status"` line for screen readers only, with the loading text the screen has today, or a plain one where there was none.
  - The bars show 200 ms after they are added, by CSS alone. They do not move.
  - It is used for a first load only. While something is already on screen, a new read leaves it there.
- **G3: Projects and the Workspace tell three states apart:** not read yet, failed, and read.
  - **Not read yet:** skeletons. Projects shows cards in place of the grid, filters with no counts, and no "Nothing needs you right now." The Workspace shows them in its sidebar and main column.
  - **Failed with nothing read before:** "The projects could not be loaded." as an alert, with Try again, on both pages. Never "No projects yet".
  - **Failed after a good read:** the last projects stay. Projects shows the alert with Try again above them, as it shows its alert today. The Workspace stays as it is.
  - **Read with no projects:** the card of G6.
- **G4: Other first loads show a skeleton, never an empty text:**
  - **The chat:** until the shown session is read. If that read fails, "The chat could not be read." with Try again, and not "No messages yet."
  - **The documents pane:** until the feature's documents are read. Its tab row keeps its place.
  - **Builds:** until the target is read.
  - **Models and agents, both tabs;** the model list of step 3.
  - **The start screen:** the GitHub check, the ticket list and the file list.
  - **The short notes in dialogs and in the Add project wizard** ("Looking for Docker…", "Checking the host key…") stay as text.
- **G5: Busy buttons.** The shared `Button` takes a `busy` prop. A busy button keeps its label, shows a spinner before it, has `aria-busy`, and ignores a second click. It keeps focus, so it uses `aria-disabled` and not `disabled`. The spinner does not turn under `prefers-reduced-motion`.
  - It is used for Reconnect (the project card, the Workspace's banner, the switcher and Builds), Test connection, Test in step 3, Refresh in the ticket list, and Check again in the Add project wizard.
  - A button that changes its label today ("Testing…") keeps one label instead. The status line beside it still says what is going on.
- **G6: One No projects card,** shared by Projects and the Workspace, centred in the free space: the heading "No projects yet", "Add a repo folder on this computer, in WSL, on a server or in a container.", and Add project as the primary button. The Workspace's sidebar keeps its short version.
- **G7: One unreachable banner,** shared by the Workspace and Builds: the red panel, the read-only text, Reconnect, and the reason if Reconnect is refused. On Builds it replaces the grey line. After Reconnect works, the page reads its documents again by itself. What is disabled while a project is unreachable does not change. A read that fails for another reason keeps its own text, with no Reconnect. If that read gives no reason, Builds says "The build could not be read."
- **G8: The document tab's pulse.** A tab that turns amber pulses once, for 0.6 s, with its whole ring visible in the tab row, with the pane open or collapsed.
- **G9: Dark scroll bars.** `color-scheme: dark` on the root, and the scroll bars' thumb and track in token colours, set once in `base.css`. Native parts such as select lists and number steppers turn dark with it.
- **G10: Layout.**
  - The Workspace fills its column with no gap, and the page itself does not scroll around it.
  - The No providers bar and the budget bar line up with the left and right edges of the page's content on Projects, Add project, Builds and Models and agents, and have the same 12 px space above and below. On the Workspace they keep their 16 px from the edges.
- **G11: The budget word.** The level from exactly 80% to under 100% reads "Near the limit". The thresholds, the other two words, the percentage and the bar's sentences do not change.
- **G12: The gallery.** The dev gallery (`#gallery`) also shows the busy buttons, the skeleton shapes, the No projects card and the unreachable banner.
- **G13: Docs, in the same change:**
  - `docs/decisions.md`: D71, with the defaults of the plan and the change to D70's word.
  - `docs/design-notes.md`: a "Built so far" note under section 9 for each row, the new components in section 6, and the places that say "80% used".
  - `CHANGELOG.md`; `CLAUDE.md` (the D range and the new files); the PRD, the workflow documents and the phase files where this work makes them stale; the progress file's row and follow-ups.

## Non-goals

- The Focus row of section 9, tab order, a live region check, reduced motion beyond this work's own spinner, contrast, and the Ctrl/Cmd+K menu. They are row 4, `p9-accessibility`.
- A light theme, or custom drawn scroll bars.
- New screens, new tokens, or a change to the workflow, the main process, the calls to main or stored data.
- A moving shimmer on the skeletons.
- A different look for the states that are already built: Provider offline, Agent blocked by a rule, and the collapsed documents pane apart from its pulse.

## Acceptance criteria

- **AC1:** A unit test finds every `button`, `select`, text `input`, `textarea` and label row in `src/renderer/**/*.tsx` by its class and checks that the styles have its hover rule, and its pressed rule for buttons and rows. It fails for a new control without them. Exceptions are a short list in the test, each with a reason. Disabled controls are excluded from every hover and pressed rule.
- **AC2:** A selected row of the Workspace sidebar, a selected document tab and a pressed filter keep their selected fill on hover. Sidebar rows use `bg/raised` on hover. The e2e checks one hover and one press of a computed colour for a filled, a transparent and a selected control.
- **AC3:** Render tests show that Projects and the Workspace draw skeletons before the first read, "The projects could not be loaded." with Try again after a failed first read, and the last projects after a later failure. "No projects yet" and a zero count show only after a good read with no projects. Try again reads again.
- **AC4:** Render tests show that the chat, the documents pane, Builds, both tabs of Models and agents, step 3's list and the start screen's three reads draw a skeleton and not their empty text before their first read ends, and keep what is shown during a later read. A failed chat read shows "The chat could not be read." with Try again.
- **AC5:** The skeleton's bars are `aria-hidden` with one `role="status"` line beside them, and its style has the 200 ms wait and no movement.
- **AC6:** A busy Button has `aria-busy="true"`, `aria-disabled="true"`, its label and its spinner, and does not call its handler on a click or submit a form. Each place named in G5 uses it.
- **AC7:** Projects and the Workspace draw the same No projects card, and its Add project opens the wizard from both.
- **AC8:** With the project unreachable, Builds shows the red banner with Reconnect. A refused Reconnect shows its reason there. After a good one the banner goes and the documents are read again. A read that fails with no reason shows "The build could not be read." and no Reconnect.
- **AC9:** The pulse's style runs once, and the tab row leaves room for its ring.
- **AC10:** The computed `color-scheme` of the root is `dark`, and the scroll bar colours come from tokens.
- **AC11:** The e2e measures that the Workspace's column starts at the rail's edge and ends at the window's edges, and that with a bar shown, the bar's left and right edges match the page's content on Projects and on Models and agents.
- **AC12:** A provider at exactly 80% and at 99% reads "Near the limit", under 80% "On track", and from 100% "Over budget". "80% used" is gone from `src/`, `tests/` and the living docs. Closed specs, and D70's own text, keep it.
- **AC13:** A new e2e, `tests/e2e/states.spec.ts`, walks: no projects on both pages, an unreachable project on Builds with a refused Reconnect, the hover and press checks of AC2, and the measures of AC11. It saves captures at 1440 by 900 of the gallery's new parts and of Projects, the Workspace, Builds and both tabs of Models and agents. I look at each capture, and what is found is fixed or written down. The other e2e specs pass in CI on Windows, macOS and Linux.
- **AC14:** The docs of G13 are done. `CHANGELOG.md` has its entries under `## [Unreleased]`, and no living doc says these states come later.
- **AC15:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Open questions

None open.

- **Settled in revision 1 (2026-12-16):** what Builds says when a read fails with no reason. The spec gave no text. It is "The build could not be read.", in the form of the app's other read errors (G7, AC8).
