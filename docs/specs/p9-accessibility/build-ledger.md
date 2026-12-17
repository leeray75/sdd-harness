# Build ledger: p9-accessibility

state: done
revision: 0 (revisions started so far; cap 2)
resume on approve: no
current round: 3 of 3, in revision 0
phase: reviewing
Implementor: a6e5fba8a8d346340, haiku Reviewer: af1a3995e04dd84d4, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Local e2e: allowed by the user for this build.
Respawns: none

## Before review round 1: completing the implementation

The implementor's report left T10 short of AC5 to AC7 and AC9 to AC11, and T11 open. The orchestrator ran `accessibility.spec.ts` and `states.spec.ts` (18 passed, 3 failed) and looked at the captures. Sent back to the implementor:

| Finding | What |
| --- | --- |
| O1 | The action menu sits at the window's left edge (`margin: 0`) |
| O2 | After Esc, Ctrl/Cmd+K at once does not open the menu again (the late `close` event) |
| O3 | Skeletons and status lines of the hidden Workspace are announced on other pages, and several skeletons with one text are read several times |
| O4 | The Activity log does not read the first line of a build whose log was read empty |
| O5 | `tsconfig.web.json` gives the whole renderer the Node types |
| O6 | Two regions inside each other are both named "Chat" |
| O7 | A still pointer takes the menu's active option while the arrows scroll the list |
| O8 | Two new e2e tests click the rail on the Workspace, where it is hidden |
| O9 | The e2e does not cover: a build on Builds, a chat with a reply, a Usage dialog, the budget bar, the logs, a spinner under reduced motion, the panel below a bar, the captures at 1024 by 680 |

All nine were fixed. The second run: `accessibility.spec.ts` 19 passed and 4 failed, the other specs 124 passed, 4 failed and 2 skipped. The captures of Builds at both sizes, the menu, the rings and a dialog were compared with the design and are right. Sent back again, tests only:

| Finding | What |
| --- | --- |
| O10 | Four errors in the new tests: the observer starts after the bar was read, the linked chat is listed under its feature's name, a build without a server script, and a gap of 0 px where the app keeps 12 |
| O11 | Checks that could pass without checking: the reduced motion test does not prove that a spinner was on the page, the side panel's own top and right edges are not measured, the second reply of the budget test is not waited for, and the announcer is not shown to be empty first |
| O12 | No reduced motion check while a chat reply is written (`chat-blocks.spec.ts` has a fixture with a progress step) |
| O13 | `models.spec.ts` and `planner-chat.spec.ts` read the old markup |

The third run of the changed specs: 34 of 37 passed, and `full-walk.spec.ts` failed on a locator changed in O13. All four are test errors with a known cause (a missing ledger on disk, the delay on the wrong response twice, the wrong status line), sent back with the cause.

O14, found while reading the docs, to go with the review's findings: `docs/accessibility-checks.md` has wrong names and steps (3: the field is "Search features and chats"; 14: Test connection is disabled with no key; 18: the region is "Chat messages"; 19: garbled), and the design notes do not list the field border under the kept differences (AC11).

The two clipboard tests (`chat-sessions.spec.ts`, `documents-pane.spec.ts`) read an empty clipboard, as they did before on a locked screen. They are run again at the end.

Kept: `AnnouncerRegion.tsx` in place of the spec's `Announcer.tsx`, because two file names that differ only in case are one file on Windows and macOS. "Copied" in the documents pane stays: its region is on the page before its text.

## Revision 0, round 1 (ISSUES)

O14 and O15 are the orchestrator's: O14 is above, and O15 comes from the reviewer's note on the menu.

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor | `src/renderer/models/AddProviderDialog.tsx:199` (the empty status region adds a 12 px gap to the dialog) | ACCEPT | The form is a flex column with a 12 px gap, so an empty item adds one | The region is hidden from view (`sr-only`) and the visible lines are `aria-hidden`, as in the server dialog |
| O14 | minor | `docs/accessibility-checks.md` steps 3, 14, 18 and 19; the kept difference in `docs/design-notes.md` | ACCEPT | The steps did not match the code, and the note was missing | Steps rewritten, note added |
| O15 | minor | `src/renderer/shell/ActionMenu.tsx` (`onDialogClick`: a text selection released outside the panel closes the menu) | ACCEPT | Such a press gives a click on the dialog itself | The menu closes only when the press also started outside the panel |

## Revision 0, round 2 (PASS)

No findings. The orchestrator checked O15 and R1-1 in the running app: a selection released outside keeps the menu open, a click outside closes it, and the dialog has no extra gap.

## Revision 0, round 3 (PASS)

Before it, the orchestrator found O16: the scan left out the Projects and Workspace dialogs (AC9). The implementor added two tests and changed no app code; the run had 28 of 28 passed. The review had no findings. Its optional note, to assert that the repository field has no description in that state, was not taken up.

## After the push: CI

The first CI run of pull request 73 (50158948871) passed on Windows, Linux and `check`, the two clipboard tests included, and failed on macOS in two new e2e tests. The runner's screen caps the window at 680 px high, and the tests assumed 900: the documents pane starts collapsed on a short window, and the Builds page scrolls there, as it should. The capture from macOS shows the app is right. Only `tests/e2e/accessibility.spec.ts` changed: it opens the pane first, and it measures the side panel against the content at any height. Run locally with the window capped at 680 px: 28 of 28 passed. At 900 px: 27 passed, and one test stopped when the Playwright worker process crashed (code 3221226505).

That crash was seen twice on this computer, in two different tests, with no failed check. It did not come back in 72 repeats of those tests, and it is in none of the last five CI runs. Its cause is not known.

## Spec problems

none

## Carried findings

none
