# Plan: The states that are not drawn

Ticket:
Status: approved
Date: 2026-12-16

## Objective

Section 9 of `docs/design-notes.md` lists the states the design does not draw. Some are built, some only in part. This work finishes them, gives the app dark scroll bars, and fixes the small layout and wording problems noted for this row. This is row 3 of Phase 9.

## What the code has today

| State | Today | Missing |
| --- | --- | --- |
| Hover | The shared Button and Chip, and about half of the other controls | Document tabs, the message box's Send and "+", the picker's confirm, the review card's Edit, the two tabs and the Add a server card of Models and agents, the choice links, and the fields. A selected row in the Workspace sidebar loses its blue fill on hover. The sidebar's rows use `bg/chip` where section 9 says `bg/raised` |
| Pressed | The shared Button and Chip only | Every other control |
| Loading | A text line on most screens | Skeleton bars. The Workspace says "No projects yet" while the projects are still being read, and also when the read fails. The chat says "No messages yet" and the documents pane says "Nothing written yet" before their first read ends. The Projects page shows zero counts. The Builds page is blank |
| Spinner in a button | None | A button whose work is running only turns grey |
| No projects | Projects and the Workspace both have a message with Add project | Projects' card is not centred; the Workspace has no card and no line on environments |
| No providers | Built (D52) | Its margins add to the page's own padding, so it sits indented |
| Provider offline, blocked by a rule | Built (D68, D62) | Nothing |
| Environment unreachable | The red project card and the Workspace's red banner, both with Reconnect; the session is read-only | The Builds page shows one grey line with no Reconnect |
| Documents pane collapsed | Built: the tab row with its statuses, and the pulse | The pulse runs twice instead of once, and the tab row's scroll box cuts its ring off |
| Scroll bars | White on the dark theme | Dark ones |

## Scope

- **In:**
  - Hover and pressed for every control that lacks them, by the rules of section 9.
  - One shared skeleton, used for the first load of Projects, the Workspace (sidebar, chat and documents pane), Builds, both tabs of Models and agents, and the ticket and file lists of the start screen.
  - A load that fails says so and offers Try again on Projects and in the Workspace. It never reads as "No projects yet".
  - A busy Button with a spinner, used where a button starts work the user waits for: Reconnect, Test connection, Test (models), Refresh (tickets) and Check again.
  - One centred No projects card, shared by Projects and the Workspace.
  - The Builds page's red banner with Reconnect while its project is unreachable.
  - The document tab's pulse: once, and not cut off.
  - Dark scroll bars everywhere.
  - The related small problems: the gap around the Workspace, the indented bars above the pages, and the "80% used" wording.
  - The new parts in the dev gallery, so they can be looked at and captured.
  - Docs: CHANGELOG, D71, section 9 of the design notes, and every doc the work makes stale.
- **Out:**
  - Row 4: the focus row of section 9, tab order, live region checks, reduced motion, contrast and the Ctrl/Cmd+K menu. New motion in this work still respects `prefers-reduced-motion`.
  - Light theme.
  - New screens or any change to the workflow, the main process or stored data.

## Decisions

All of these are defaults chosen by Claude, because the user asked for sensible defaults and few questions. The user approves or changes them with this plan.

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Skeleton look | Still bars in `bg/chip` in the shape of what is coming, hidden from screen readers, beside a status line only they read | Moving shimmer; keep the text lines |
| When it shows | After 200 ms, so a fast load never flashes. Only for a first load: a refresh keeps what is on screen | At once; on every refresh |
| Scroll bars | The system's own scroll bars in dark (`color-scheme: dark`), with thumb and track colours from the tokens | Custom drawn scroll bars |
| Pressed on transparent controls | `bg/raised`, as the shared Button does today | A new token |
| Pressed on list rows | `bg/chip`, because their hover is already `bg/raised` | No pressed state on rows |
| Selected rows and tabs | Keep their selected colours on hover and press, about 6% lighter or darker | Take the plain row's hover |
| Fields on hover | The border goes from `border/control` to `border/strong`; no pressed state | No hover on fields |
| Busy button | Same label and width, a spinner before the label, and no second click | Change the label to "Reconnecting…" |
| No projects card | "No projects yet", "Add a repo folder on this computer, in WSL, on a server or in a container.", and Add project. The Workspace's sidebar keeps its short version | Different texts per page |
| Unreachable on Builds | The Workspace's banner and text, as one shared part | Only add a button to the grey line |
| Budget level word | "Near the limit" from 80%. "On track" and "Over budget" stay. The rule and the bar's sentence do not change. Recorded in D71, which changes D70's word | Keep "80% used"; "Close to budget" |

## Acceptance behaviors

1. Every enabled control in the app changes on hover, and every button and clickable row changes on press. Disabled controls never do. A test lists the controls and fails when one is added without both.
2. While the projects are being read, Projects and the Workspace show skeletons, never "No projects yet" and never zero counts. If the read fails, they say so with Try again, and Try again works. If projects were already shown, they stay.
3. Before their first read ends, the chat, the documents pane, Builds, both tabs of Models and agents, and the start screen's lists show skeletons and not their empty texts. A screen reader hears the same loading line as today.
4. A skeleton shows only after 200 ms, and a refresh never replaces what is on screen with one.
5. Reconnect, Test connection, Test, Refresh and Check again show a spinner while they work and can't be started twice.
6. With no projects, both pages show the same centred card, and its Add project opens the wizard.
7. With the project unreachable, the Builds page shows the red banner. Reconnect there works, and a refusal shows its reason.
8. With the documents pane collapsed, a tab that turns amber pulses once, with its whole ring visible.
9. Every scroll bar is dark.
10. The Workspace fills its column edge to edge. The No providers and budget bars line up with the content of the page under them.
11. A provider from 80% to under 100% of its budget reads "Near the limit". Nothing else about budgets changes.
12. The docs task is done, with D71 and a "Built so far" note under section 9.

## Technical approach

- **Hover and pressed:** CSS only, in each control's own file, with the `color-mix` rule the Button uses. A unit test reads the components and the styles, and keeps a short list of exceptions with a reason each (a checkbox, for example).
- **Skeleton:** one `Skeleton` component in `src/renderer/components/`, with a few shapes (line, card, row). The 200 ms wait is CSS, so no timer is needed.
- **Busy Button:** a `busy` prop on the shared Button.
- **Shared parts:** the No projects card and the unreachable banner move out of their screens into components of their own.
- **Loaded or not:** the Workspace keeps "not read yet", "failed" and "read" apart for the projects, the shown session and the documents. This is the one part with logic, and it gets its own pure functions and tests.
- **Gap and bars:** put the Workspace's no-padding rule after the general one, and set the bars' margins once for pages with padding and once for the Workspace.
- **Scroll bars:** `color-scheme: dark` and the scroll bar colours in `base.css`, from the tokens.

## Risks

- **The Workspace's layout moves** when the gap goes away, and the e2e tests measure positions there. Those tests run before approval, and I look at the captures of every page.
- **Many style files change.** The changes are small and the control list test covers them, but the captures are what show a wrong colour.
- **Loading is too fast to see in the real app.** The skeletons are checked through unit renders and the gallery, not by timing a real load.

## Tests

- Unit: the control list, the skeletons and empty states of each screen, the three load states of the Workspace, the busy Button, the shared card and banner, the level word, and the scroll bar and pulse rules.
- E2e: one new walk for no projects, a failed read if it can be caused without a test hook, an unreachable project on Builds, and captures of every page at 1440 by 900. I ask before running e2e on this computer.

## Open questions

None.
