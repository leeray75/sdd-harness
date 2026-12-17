# The accessibility pass and the Ctrl/Cmd+K action menu

**Parent:** none: no parent chosen
**Spec:** docs/specs/p9-accessibility/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main, feature branch feature/p9-accessibility

## Context

Section 10 of `docs/design-notes.md` and the Focus row of section 9 say how the app must work with a keyboard, a screen reader and reduced motion, at WCAG 2.2 AA. Most of it holds: a scan with axe-core on 2026-12-17, run after each click in 14 of the e2e files, found two kinds of failure. But two controls show no focus, the focus is lost on some page changes, several messages are not read out reliably, one spinner ignores reduced motion, the edge of a text field is too faint, and the Ctrl/Cmd+K menu is not built. The Builds page's side panel also floats inside the page, where the design draws it at full height.

## Required work

- T1 The field border and the contrast test
- T2 Focus
- T3 Reduced motion
- T4 The announcer
- T5 The logs
- T6 The action menu's entries
- T7 The action menu
- T8 The scan's other findings
- T9 The Builds side panel
- T10 The e2e
- T11 The look at the captures
- T12 Docs
- T13 Final checks

## Acceptance criteria

- **AC1:** No rule in `src/renderer` removes an outline without a replacement; a unit test reads the styles. The e2e checks the computed ring of the switcher's active option and of the search box while each has the focus.
- **AC2:** In the e2e, pressing Workspace in the rail and Models & settings in the sidebar with the keyboard leaves the focus on an element that shows, never on `body`. A press that leaves its button on screen keeps the focus on it.
- **AC3:** Unit tests cover the entries and their order, the entries left out (no projects, an unreachable project), the shortcut texts on both platforms, and the filter. The e2e opens the menu with the keyboard, filters, runs an entry that goes to a page, one that opens a feature and Switch project, and closes it with Esc and with the shortcut, with the focus back where it was. No entry is a human-only action.
- **AC4:** With a dialog open and with the reader open, the three shortcuts change nothing. The e2e checks one of each.
- **AC5:** Unit tests cover the announcer: the region is there before any text, two messages together are both kept, and the same message twice is added twice. Render tests show that the two bars and the status lines named in G5 have no live region of their own outside a dialog, and that the two dialogs have theirs while it is empty. The e2e checks that the announcer is on the page and empty before a bar appears, and then holds the bar's sentence, for the No providers bar and for the budget bar, and that a change of the amount alone adds nothing.
- **AC6:** Tests show that the Activity log's region is there with no lines, that a new line is added to it without a change of the lines before it, and that opening, a change of filter and the first read replace the region and do not add to it. The same holds for the chat's list on opening and on a change of chat.
- **AC7:** A unit test finds every endless animation in the styles and fails for one that reduced motion does not stop. The e2e, with reduced motion on, finds no running spinner while a reply is being written.
- **AC8:** The contrast test of G8 passes. Every field and the two boxes use `--border-field`, checked by a test that fails for a new field without it. `tokens.css`, `src/shared/tokens.ts` and the token test have the new token.
- **AC9:** `tests/e2e/accessibility.spec.ts` finds no violation on: Projects with and with no projects, the Add project wizard, the Workspace (New feature, a chat with a reply, a feature with its documents, the open switcher), the reader, Builds with a build and with none, both tabs of Models and agents, the Add a server wizard, one dialog of each page that has one, and the action menu. The three findings of G9 about names and references do not come back.
- **AC10:** The e2e measures the Builds side panel: its top, bottom and right edges are those of the main area, with no bar, and its top is below the bar when there is one. The bar's inset on Builds is 28 px. A unit test covers the style rules.
- **AC11:** Captures at 1440 by 900 and at 1024 by 680 of Builds during a build, and at 1440 by 900 of the action menu, the search field and the switcher with the focus, and a dialog with fields. I look at each one, and compare Builds with `Build.png`. What is found is fixed or written down.
- **AC12:** The docs of G12 are done. No living doc says that the menu is not built or that the side panel floats.
- **AC13:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass. The e2e suite passes in CI on Windows, macOS and Linux.

## Out of scope

- A light or high contrast theme, or a setting for text size.
- A button that opens the action menu.
- Human-only actions, commit or push in the action menu.
- Other ways to resize the documents pane. Dragging and the arrow keys stay, and Open full shows the whole text with one click.
- A check by a person with a real screen reader, as part of the build. G12's page is for that.
- Any change to the workflow, the main process, the calls to main or stored data.

## Links

- Plan: docs/specs/p9-accessibility/PLAN.md
- Spec and tasks: docs/specs/p9-accessibility/SPECS.md, docs/specs/p9-accessibility/tasks.md
