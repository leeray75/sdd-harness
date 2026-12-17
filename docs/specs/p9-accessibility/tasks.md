# Tasks: p9-accessibility

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — The field border and the contrast test.** Add `border/field` to the tokens, use it on every field and on the two boxes that hold one, change the hover, and fix the date on a hovered selected History row (G8). **Check:** the unit tests cover AC8.
- [x] **T2 — Focus.** Replace the two `outline: none` rules with a ring, and move the focus to `main` when a page change loses it (G1, G2). **Check:** the unit test of AC1 passes.
- [x] **T3 — Reduced motion.** Stop the progress steps' spinner (G7). **Check:** the unit test of AC7 passes, and fails with the new rule taken out.
- [x] **T4 — The announcer.** Add the queue, the region and the status line component, and use them for the two bars and the status lines of G5. Give the two dialogs their own region (G5). **Check:** the unit and render tests cover AC5.
- [x] **T5 — The logs.** Make the Activity log a `log` region and the chat's list read only what is new (G6). **Check:** the tests cover AC6.
- [x] **T6 — The action menu's entries.** Write `src/shared/action-menu.ts`: the entries, their order, the ones left out, the shortcut texts and the filter (G3). **Check:** the unit tests of AC3 pass.
- [x] **T7 — The action menu.** Build `ActionMenu.tsx`, the Ctrl/Cmd+K shortcut and the rule for open dialogs (G3, G4). **Check:** the render tests cover the roles and names of the dialog, the field, the list and the empty text.
- [x] **T8 — The scan's other findings.** Fix the chat's scroll area, the three names and the two references (G9). **Check:** render tests cover each.
- [x] **T9 — The Builds side panel.** Draw it at full height, and the bars at 28 px (G10). **Check:** the unit test of AC10 passes.
- [x] **T10 — The e2e.** Add `axe-core` as a dev dependency and write `tests/e2e/accessibility.spec.ts`: the scan, the focus, the menu, the shortcuts behind a dialog, the announcer, reduced motion, the Builds measures and the captures. Update the specs that read a moved class, role or inset (G11). The user is asked before any local run. **Check:** it and the specs of the changed pages pass, locally if allowed and in CI (AC1 to AC7, AC9, AC10).
- [x] **T11 — The look at the captures.** Compare each capture with the design, and fix what is off. **Check:** `docs/design-notes.md` names what was kept different (AC11).
- [x] **T12 — Docs.** Add D72, the `CHANGELOG.md` entry and `docs/accessibility-checks.md`, and update the docs named in G12. **Check:** AC12.
- [x] **T13 — Final checks.** Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test`. **Check:** all four pass (AC13).
