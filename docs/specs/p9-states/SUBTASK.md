# The states that are not drawn, and dark scroll bars

**Parent:** none: no parent chosen
**Spec:** docs/specs/p9-states/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main, feature branch feature/p9-states

## Context

Section 9 of the design notes lists states the design does not draw, and several are missing or built only in part. Many controls do not react to the pointer, the Workspace says "No projects yet" while the projects are still being read, and the Builds page cannot reconnect an unreachable project. This work finishes those states, gives the app dark scroll bars, and fixes the Workspace gap, the bars above the pages and the budget word "80% used".

## Required work

- T1 Base styles and layout
- T2 The skeleton
- T3 The busy Button
- T4 The shared card and banner
- T5 Projects and the Workspace: not read, failed, read
- T6 The other first loads
- T7 Hover and pressed
- T8 The pulse
- T9 The budget word
- T10 The gallery
- T11 The e2e
- T12 The look at the captures
- T13 Docs
- T14 Final checks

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

## Out of scope

- The Focus row of section 9, tab order, a live region check, reduced motion beyond this work's own spinner, contrast, and the Ctrl/Cmd+K menu. They are row 4, `p9-accessibility`.
- A light theme, or custom drawn scroll bars.
- New screens, new tokens, or a change to the workflow, the main process, the calls to main or stored data.
- A moving shimmer on the skeletons.
- A different look for the states that are already built: Provider offline, Agent blocked by a rule, and the collapsed documents pane apart from its pulse.

## Links

- Plan: docs/specs/p9-states/PLAN.md
- Spec and tasks: docs/specs/p9-states/SPECS.md, docs/specs/p9-states/tasks.md
