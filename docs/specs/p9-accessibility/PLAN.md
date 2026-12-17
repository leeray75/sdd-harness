# Plan: The accessibility pass

Ticket:
Status: approved
Date: 2026-12-17

## Objective

Section 10 of `docs/design-notes.md` and the Focus row of section 9 say how the app must work with a keyboard, a screen reader and reduced motion, at WCAG 2.2 AA. Most of it is built. This work finds and closes the gaps, adds the Ctrl/Cmd+K action menu, and draws the Builds side panel at full height. This is row 4 of Phase 9.

## What the code has today

| Area | Today | Missing |
| --- | --- | --- |
| Focus ring | One 2 px `accent` ring for every control (`base.css`) | Two places remove it: the project switcher's list and the sidebar's search field. Neither has a replacement: the switcher's active option is only a slightly lighter fill, and the search field shows nothing |
| Focus after a page change | The focus stays on the button that was pressed | On the Workspace at 1024 px and wider the left rail is hidden, so pressing Workspace in the rail, or Models & settings in the sidebar, loses the focus |
| Shortcuts | Ctrl/Cmd+P and Ctrl/Cmd+N work from any page | Ctrl/Cmd+K. P and N also act behind an open dialog and change the page under it |
| Next bar | Takes focus when it changes to a human-only action, unless the message box holds text | Nothing |
| Live regions | The chat's messages, the Next bar, the alerts, the dialogs | The Activity log has none. The No providers bar, the budget bar and about ten status lines are added to the page with their text already in them, which screen readers often do not read. Opening a chat can read out its whole history |
| Reduced motion | Six of the seven spinners, and the tab pulse | The spinner of a reply's progress steps keeps turning (`ChatBlocks.css`) |
| Text contrast | By calculation, the muted, faint, link and status text colours pass 4.5:1 on the surfaces of section 2, except faint text on `accent/selected` (4.15) and on `amber/chip` (4.45) | A check that those two pairs are not used, and a test that keeps the rest true |
| Field borders | `border/control`, 1.3 to 1.4:1 against the surface | WCAG 2.2 AA asks for 3:1 for the edge of a field (1.4.11) |
| Builds side panel | Floats 22 px from the top and bottom and 28 px from the right | Full height and flush right, as the design draws it and as Projects does it |

## Scope

- **In:**
  - Focus: a ring on the switcher's active option and around the search field, and a place for the focus to go after a page change.
  - The Ctrl/Cmd+K action menu.
  - No shortcut acts while a dialog or the reader is open.
  - Live regions: the two bars, the status lines, the Activity log and the chat.
  - Reduced motion for the last spinner.
  - A 3:1 border on every text field, text area and select.
  - The Builds side panel at full height, and the bars above it at the page's own 28 px.
  - An automatic accessibility scan of every page, the main dialogs and the menu in the e2e suite, with the problems it finds fixed.
  - Docs: CHANGELOG, D72, sections 2, 9 and 10 of the design notes, and every doc the work makes stale.
- **Out:**
  - A light theme or a high contrast theme.
  - New screens, and any change to the workflow, the main process or stored data.
  - Approve, Mark as done and the other human-only actions in the menu. They stay buttons the user presses where the facts are shown (D3).
  - A full pass by a person with a screen reader. The tests check what the app gives to a screen reader; listening to it is a check for a person (see Risks).

## Decisions

All of these are defaults chosen by Claude, because the user asked for sensible defaults and few questions. The user approves or changes them with this plan.

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| What the menu holds | Go to Workspace, Builds, Projects, Models and agents, and Usage and budgets; New feature; Switch project; Add project; and one entry for each open feature of the project in view. New feature and Switch project show their shortcut | Only the pages; every button of the app |
| How the menu works | A dialog with a search field and a list. Typing filters, the arrows move, Enter runs, Esc closes and gives the focus back. Ctrl/Cmd+K again closes it | A menu with no search |
| Showing that it exists | No new button. The design draws none | A button in the title bar |
| Typed commands (D11) | The field only filters a list of actions. Nothing is run by typing a command | None |
| Focus after a page change | Stays where it is if that control still shows; otherwise goes to the main area of the new page | Always to the page's heading |
| Status lines | One quiet live region that is always on the page reads them; the visible lines stay. Inside a dialog the region is in the dialog, because the page behind it is silent | A live region in each place |
| Bars above the pages | Each is read once when it appears, and the budget bar again only when its level changes | Read on every change of the amount |
| The streaming reply | Read once, when it is finished. Reading each piece as it arrives would be noise | Read while it streams |
| Activity log | New lines are read politely. Opening the page or changing the filter reads nothing | Read the whole list |
| Field border | A new token, `border/field` `#667080`, at least 3.3:1 on every surface a field sits on. Buttons keep `border/control`, because their label identifies them. Hover uses `text/muted` | Make `border/control` lighter everywhere; keep the design's border and record it as a gap |
| The scan | `axe-core` as a dev dependency (MPL-2.0, not shipped in the app), run in the e2e suite | By hand only |
| Resizing the documents pane | Stays as it is: drag, or the arrow keys. Someone who can do neither has Open full, which shows the whole text with one click | Extra taller and shorter buttons |

## Approach

1. **Scan first.** Add `axe-core` and an e2e spec, `tests/e2e/accessibility.spec.ts`, that scans each page, the main dialogs and the reader for the WCAG 2.0 to 2.2 A and AA rules. Its findings are fixed in the steps below.
2. **Focus.** `Workspace.css` (the ring on `.ws-switcher__option--active` while the list has focus, and on `.ws-search` while its field has it), and the page change in `App.tsx`.
3. **The menu.** A pure list of entries and its filter in `src/shared/action-menu.ts`, with unit tests; `src/renderer/shell/ActionMenu.tsx` over the native `dialog`; the shortcut in `App.tsx`, beside P and N, with the rule for open dialogs. The Workspace reports its open features to `App.tsx`.
4. **Live regions.** One announcer in `src/renderer/shell/`, used by the two bars and the status lines outside dialogs; `role="log"` on the Activity log; the chat's list reads only what is new.
5. **Motion and contrast.** The spinner in `ChatBlocks.css`; the new token in `tokens.css` and `src/shared/tokens.ts`; the fields and their hover in `controls.css`; a unit test that works out the contrast of the token pairs.
6. **Builds.** `BuildsPage.css` cancels the page's padding the way `ProjectsScreen.css` does, and `Shell.css` loses its separate Builds rule. The e2e test that expects the bar at 56 px changes to 28 px.
7. **Checks.** Captures at 1440 by 900 and at 1024 by 680, compared with `Build.png`, and a keyboard-only walk: open the menu, go to each page, switch project, open and close a dialog.
8. **Docs.**

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| Only two rules remove the focus ring | `src/renderer/workspace/Workspace.css:148` and `:217`; no other `outline: none` in the renderer |
| Ctrl/Cmd+K is free | `src/renderer/App.tsx` handles P and N only |
| The rail is hidden on the Workspace at 1024 px and wider, the smallest window | The comment in `NavRail.tsx`; `src/main/index.ts:301` (`minWidth: 1024`) |
| The No providers bar and the budget bar are added with their text in them | `App.tsx` renders each only while it shows, and the `role="status"` is inside |
| The Activity log has no live region | `src/renderer/builds/ActivityLog.tsx` |
| The progress steps' spinner ignores reduced motion | `ChatBlocks.css:101`; the file has no reduced-motion rule |
| The contrast figures | Worked out from `tokens.css` with the WCAG formula |
| Dialogs keep the focus inside and close with Esc | All but the reader are native `dialog` with `showModal`; the reader has its own rule (`DocReader.tsx`) |

## Risks

- **The scan can find more than this plan lists.** Small findings are fixed here. A finding that needs a change of design pauses the build and comes to the user.
- **Nobody has listened to it yet.** The tests check that each text arrives in a region that was already on the page. How Narrator, NVDA or VoiceOver speaks it needs a person, so the report will list short steps for that check.
- **Field borders change the look** of every field, and differ from the design's drawings on purpose.
- **The Builds layout** can add a scroll bar or cut the panel on a small window. The captures at both sizes would show it.

## Open questions

None.
