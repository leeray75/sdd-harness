# Tasks: p9-states

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Base styles and layout.** Set the dark colour scheme and the scroll bar colours in `base.css`, make the Workspace's no-padding rule apply in `Shell.css`, and line up the two bars with each page's content (G9, G10). **Check:** a unit test covers AC10 and the rule order.
- [x] **T2 — The skeleton.** Add `src/renderer/components/Skeleton.tsx` and its styles (G2). **Check:** the unit tests cover AC5.
- [x] **T3 — The busy Button.** Add `busy` to the shared Button and use it in every place G5 names (G5). **Check:** the unit tests cover AC6.
- [x] **T4 — The shared card and banner.** Move the No projects card and the unreachable banner into components, and use them on Projects, the Workspace and Builds, with Reconnect and the new read on Builds (G6, G7). Revised in revision 1: a Builds read that fails with no reason says "The build could not be read." **Check:** the render tests cover AC7 and the render part of AC8, with that text.
- [x] **T5 — Projects and the Workspace: not read, failed, read.** Keep the three states apart in a pure function, and draw the skeletons, the alert and Try again (G3). **Check:** the unit tests cover AC3.
- [x] **T6 — The other first loads.** Put the skeleton in the chat, the documents pane, Builds, Models and agents, step 3 and the start screen, and show a failed chat read (G4). **Check:** the render tests cover AC4.
- [x] **T7 — Hover and pressed.** Add the missing rules, fix the selected rows, and write the control list test (G1). **Check:** the unit tests cover AC1 and the style part of AC2.
- [x] **T8 — The pulse.** Run it once and leave room for its ring (G8). **Check:** the unit test covers AC9.
- [x] **T9 — The budget word.** Change the word and every test and living doc that has it (G11). **Check:** the unit tests cover AC12, and a search for "80% used" finds only closed specs and D70.
- [x] **T10 — The gallery.** Show the new parts (G12). **Check:** the gallery's e2e still passes, and the parts render in a unit test.
- [x] **T11 — The e2e.** Write `tests/e2e/states.spec.ts`, and update the specs that read a moved class or text. The user is asked before any local run. **Check:** it and the specs of the changed pages pass, locally if allowed and in CI (AC2, AC8, AC11, AC13).
- [x] **T12 — The look at the captures.** Compare each capture with the design's and with section 9, and fix what is off. **Check:** `docs/design-notes.md` names what was kept different.
- [x] **T13 — Docs.** Add D71 and the `CHANGELOG.md` entry, and update the docs named in G13. **Check:** AC14.
- [x] **T14 — Final checks.** Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test`. **Check:** all four pass (AC15).
