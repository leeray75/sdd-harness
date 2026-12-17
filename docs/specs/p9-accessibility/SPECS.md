---
status: approved
ticket:
---

# p9-accessibility: The accessibility pass

## Problem

Section 10 of `docs/design-notes.md` and the Focus row of section 9 say how the app must work with a keyboard, a screen reader and reduced motion, at WCAG 2.2 AA. Most of it holds: a scan with axe-core on 2026-12-17, run after each click in 14 of the e2e files, found two kinds of failure. But two controls show no focus, the focus is lost on some page changes, several messages are not read out reliably, one spinner ignores reduced motion, the edge of a text field is too faint, and the Ctrl/Cmd+K menu is not built. The Builds page's side panel also floats inside the page, where the design draws it at full height.

## Goals

- **G1: Focus is always visible.**
  - While the project switcher's list has the focus, its active option shows the 2 px `accent` ring, inside its edge.
  - While the sidebar's search field has the focus, its box (`.ws-search`) shows the 2 px `accent` ring with the 2 px offset.
- **G2: Focus is never lost on a page change.** After the page changes, the focus stays on the control that had it if that control still shows. If it is gone or hidden, the focus goes to the main area (`main`, `tabIndex` -1), which then shows its ring inside its edge for a keyboard user. A control on the new page that takes the focus itself (the switcher's list, the message box, a heading) keeps it.
- **G3: The action menu, Ctrl/Cmd+K.**
  - Ctrl, or Cmd on macOS, with K and no Alt or Shift, opens it from any page, also from a text field. The same keys, Esc and a click outside close it, and the focus goes back to where it was.
  - It is a native modal `dialog` named "Actions", with a search field and a list under it. The field is a `combobox` that controls a `listbox`; the active option is named by `aria-activedescendant`. The first option is active at opening and after each change of the search.
  - Typing filters by the text of the entry, in any case. Up and Down move and stop at the ends, Home and End go to the first and the last, Enter runs the active entry, and a click runs the one clicked. With no match it says "No actions match", in a status region that is in the dialog from its opening.
  - Its entries, in this order: Go to Workspace, Go to Builds, Go to Projects, Go to Models and agents, Go to Usage and budgets, New feature, Switch project, Add project, then "Open <feature>" for each open feature of the project the Workspace shows, in the overview's order.
  - New feature and Switch project show their shortcut (Ctrl+N and Ctrl+P, or ⌘N and ⌘P on macOS). They are left out when there are no projects, and New feature also when the project is unreachable.
  - An entry does exactly what its button or shortcut does today. The menu closes first, then the entry runs, so the focus rules of the target win.
  - It has no human-only action (D3) and runs nothing typed (D11).
- **G4: No shortcut acts behind a dialog.** While a modal dialog or the reader is open, Ctrl/Cmd+K, P and N do nothing. The one exception is Ctrl/Cmd+K in its own menu, which closes it.
- **G5: Messages are read out reliably.** A screen reader reads a live region only when it was on the page before its text.
  - One polite announcer is on the page from the app's start, empty, and not visible. Two messages that arrive together are both read, and the same message twice is read twice.
  - The No providers bar and the budget bar are read through it once, when they appear. The budget bar is read again when its spoken sentence changes (a level or the set of providers), and not when only an amount changes. The bars themselves have no live region any more.
  - These status lines are read through it and stay visible as they are: Builds (the refusal and the failed read), the ticket status on the Workspace, the documents pane's banners, "Copied" and "Opened in your browser" on the shipped card, the Add a server wizard's three lines, and the skeleton's loading text, which is read only if the skeleton is still there after its 200 ms wait.
  - Inside a modal dialog the page behind is silent, so a dialog with a status line (Add provider, Add server) has its own region from the moment it opens.
  - Alerts (`role="alert"`) do not change.
- **G6: Logs read only what is new.**
  - The Activity log is a `role="log"` region that is there before its lines. A new line is read once. Opening the page, the end of the first read, a change of filter and old lines that drop off read nothing.
  - The chat's list reads messages that arrive while it is shown. Opening a chat, changing the chat and the end of its first read do not read its history. The reply being written is read once, when it is finished.
- **G7: Reduced motion.** With `prefers-reduced-motion: reduce`, no spinner turns and the tab does not pulse. Today the spinner of the progress steps still turns.
- **G8: Contrast.**
  - A new token, `border/field` (`#667080`, `--border-field`), is the border of every text field, text area and select, and of the two boxes that hold a field (the sidebar's search and the message box). On hover it goes to `text/muted`. Buttons, cards and panels keep `border/control` and `border/strong`.
  - Text on a hovered selected row of the History list passes 4.5:1. Today its date is 4.26:1.
  - A unit test works out the contrast from the tokens: at least 4.5:1 for each text pair of section 2 that the app uses, and at least 3:1 for `border/field` and for the `accent` ring on every surface they sit on.
- **G9: The scan's other findings.**
  - The chat's scroll area can be scrolled with the keyboard: it takes the focus and has a name.
  - The documents pane's preview and the reader's body have a role that allows their name. The "writing…" pill has no `aria-label`; its text is enough.
  - `aria-describedby` and `aria-controls` name only an element that is on the page: the repository field of the Connect GitHub Issues dialog (`TrackerDialog.tsx`), which names a hint that is not always drawn, and the menu button of a project card while its menu is closed.
- **G10: The Builds side panel is full height,** as `docs/design/png/Build.png` draws it and as Projects does it: it reaches the top and bottom of the main area and the window's right edge. The header and the main column start 28 px from the rail. With a bar above, the page starts below the bar, and the bar's sides are 28 px, as on the other pages. A long build still scrolls, and at 1024 by 680 nothing is cut off.
- **G11: The scan stays.** `axe-core` is a dev dependency, pinned like the others and not shipped in the app. `tests/e2e/accessibility.spec.ts` scans with the WCAG 2.0, 2.1 and 2.2 A and AA rules, target size included, and fails on a violation.
- **G12: Docs, in the same change:**
  - `docs/decisions.md`: D72, with the defaults of the plan.
  - `docs/design-notes.md`: `border/field` in section 2, the field border in section 6, the action menu in section 6, a "Built so far" note for the Focus row of section 9 and for section 10, the side panel taken off the kept differences of `p9-states`, and the line that says there is no Ctrl/Cmd+K menu.
  - `CHANGELOG.md`; `CLAUDE.md` (the D range and the new files); `README.md`, the PRD, the workflow documents and the phase files where this work makes them stale; the progress file's row and follow-ups.
  - `docs/accessibility-checks.md`, a new short page: the steps for a person to check the app with Narrator, NVDA or VoiceOver, and what each step should say.

## Non-goals

- A light or high contrast theme, or a setting for text size.
- A button that opens the action menu.
- Human-only actions, commit or push in the action menu.
- Other ways to resize the documents pane. Dragging and the arrow keys stay, and Open full shows the whole text with one click.
- A check by a person with a real screen reader, as part of the build. G12's page is for that.
- Any change to the workflow, the main process, the calls to main or stored data.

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

## Design

1. **Focus.** `Workspace.css` replaces the two `outline: none` rules. In `App.tsx`, an effect on the page and the wizard's view checks `document.activeElement` after the new page has drawn, and focuses `main` only when that element is `body` or does not show.
2. **The menu.** `src/shared/action-menu.ts` is pure: the entries from the projects overview, the project in view and the platform, and the filter. `src/renderer/shell/ActionMenu.tsx` and `.css` draw them. It reads `window.harness.projects.list()` when it opens; the fixed entries show at once, and the features when the read ends. A failed read shows the fixed entries only. `App.tsx` runs an entry with the functions it has (`setPage`, `openWizard`, `openWorkspace`, `setCommand`).
3. **Open dialogs.** The shortcut listener asks one function whether a modal is open (`dialog[open]` or `[aria-modal="true"]`).
4. **The announcer.** `src/renderer/shell/announcer.ts` keeps the queue, and `Announcer.tsx` draws the region once in `App.tsx`. A message is its own element, added to a region with `aria-live="polite"` and `aria-atomic="false"`, and removed later. A small `StatusLine` component draws the visible line and sends its text.
5. **Logs.** A region that must not read its first content is drawn as a new element (a React key made of the chat or filter and of "first read ended"), because a region that arrives with its content is not read. Activity lines get a key from their record, not from their place in the list.
6. **Builds.** The page cancels the main column's padding with negative margins and starts below a bar, the same way as `ProjectsScreen.css`. `Shell.css` loses `.app-main--builds` and its rule, and `mainClassOf` its case.
7. **axe-core** is injected with `page.evaluate`, so the app's content security policy does not change. The pointer is moved off the controls before each scan, except in the one that checks a hovered selected row.

## Open questions

- None.
