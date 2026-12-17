# Changes: p9-accessibility

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p9-accessibility/tasks.md | edited | Ticked T1 to T10 and T12, T13 after the checks passed; T11 left open for the orchestrator's captures. | T1–T13 |
| docs/specs/p9-accessibility/changes.md | created | This record. | all |
| src/renderer/styles/tokens.css | edited | Added `--border-field` (`#667080`), the border of every text field (G8). | T1 |
| src/shared/tokens.ts | edited | Added `border/field` to the TypeScript tokens, equal to tokens.css. | T1 |
| tests/unit/tokens.test.ts | edited | The expected token list gets `border/field`, and the count is 88. | T1 |
| tests/unit/field-border.test.ts | created | The contrast of section 2's text pairs and of the field border and accent ring (3:1), the text colours not used on accent/selected and amber/chip, and every field having `border/field` (AC8). | T1 |
| src/renderer/projects/add/AddProject.css | edited | `.add-input` border is `border/field` (G8). | T1 |
| src/renderer/models/AddServerWizard.css | edited | `.add-server__input` border is `border/field`. | T1 |
| src/renderer/projects/Dialog.css | edited | `.dialog__input` border is `border/field`. | T1 |
| src/renderer/models/UsagePage.css | edited | `.usage__select` border is `border/field`. | T1 |
| src/renderer/workspace/ChatBlocks.css | edited | `.picker__input` border is `border/field`; the progress steps' spinner stops under reduced motion. | T1, T3 |
| src/renderer/workspace/ReviewResultCard.css | edited | The review-card inputs and text area take `border/field`. | T1 |
| src/renderer/workspace/StartScreen.css | edited | `.start-view__textarea` border is `border/field`. | T1 |
| src/renderer/workspace/Workspace.css | edited | The sidebar search box takes `border/field`; the selected History row's date takes `text/muted` (4.5:1); the switcher's active option and the search box get their focus rings in place of `outline: none` (G1). | T1, T2 |
| src/renderer/workspace/Chat.css | edited | The message box composer takes `border/field`; a disabled Send's text is `text/muted` (no rule uses faint text on accent/selected). | T1 |
| src/renderer/styles/controls.css | edited | Field hover goes to `text/muted`; the message box's hover moves to the composer; the action menu's option and field rules were added (G8, G3). | T1, T7 |
| tests/unit/reduced-motion.test.ts | created | Every endless animation in the styles is stopped under reduced motion (AC7). | T3 |
| src/renderer/shell/Shell.css | edited | `.app-main:focus-visible` ring sits inside its edge (G2); the `.app-main--builds` rule is removed (G10). | T2, T9 |
| src/renderer/App.tsx | edited | Focus moves to the main area when a page change loses it (G2); the Announcer region; the action menu with Ctrl/Cmd+K, the rule for open dialogs and `runEntry` (G3, G4); `mainClassOf` loses its Builds case (G10). | T2, T4, T7, T9 |
| tests/unit/focus-ring.test.ts | created | Every outline removal has its replacement ring (AC1). | T2 |
| src/renderer/shell/announcer.ts | created | The announcer's queue: each message is its own entry, two kept together, the same text twice added twice, removed after 10 s (G5). | T4 |
| src/renderer/shell/AnnouncerRegion.tsx | created | The one polite region of the app, drawn once in App.tsx (G5). Named differently from `Announcer.tsx`, which the resolver takes for announcer.ts on Windows and macOS. | T4 |
| src/renderer/shell/StatusLine.tsx | created | The visible status line that sends its text to the announcer when it arrives (G5). | T4 |
| tests/unit/announcer.test.ts | created | The queue, the region before any text, the status lines without a live region of their own, and the dialog's region (AC5). | T4 |
| src/renderer/shell/NoProvidersBanner.tsx | edited | No live region; its sentence goes to the announcer once when the bar appears (G5). The first write used a Bash heredoc; the same content was then written with Write. | T4 |
| src/renderer/shell/UsageWarningBar.tsx | edited | No live region; the announcer gets the level sentence when it appears and when it changes (G5). | T4 |
| src/renderer/components/Skeleton.tsx | edited | The loading text goes to the announcer only after the 200 ms wait (G5). | T4 |
| src/renderer/builds/BuildsPage.tsx | edited | The two refusal and failure lines use StatusLine (G5); the page is full height (G10, see BuildsPage.css). | T4, T9 |
| src/renderer/builds/BuildsPage.css | edited | The root cancels the main area's padding, starts below a bar and is full height (G10). | T9 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | The ticket status line uses StatusLine (G5). | T4 |
| src/renderer/workspace/DocumentsPane.tsx | edited | The banners use StatusLine (G5); the preview is a `region` with its name (G9). | T4, T8 |
| src/renderer/workspace/ShippedCard.tsx | edited | "Copied" and "Opened in your browser" use StatusLine (G5). | T4 |
| src/renderer/models/AddServerWizard.tsx | edited | The three status lines use StatusLine (G5). | T4 |
| src/renderer/models/AddProviderDialog.tsx | edited | R1-1, round 1 (mode 2): the region is visually hidden, so it adds no gap to the form; the visible lines are aria-hidden. The dialog's own status region is in the dialog from its opening (G5). | T4, R1-1 round 1 |
| src/renderer/projects/add/ServerDialog.tsx | edited | The dialog's own status region is its first child; the visible lines are hidden from screen readers so each is read once (G5). | T4 |
| tests/unit/usage-warning-bar.test.ts | edited | The bar has no live region; the announced sentence keeps the level in words (AC5). | T4 |
| tests/unit/builds-page-render.test.ts | edited | The refusal line has no live region of its own. | T4 |
| tests/unit/skeleton.test.ts | edited | The loading text is visually hidden with no live region. | T4 |
| tests/unit/usage-page-render.test.ts | edited | The loading state has no `role="status"`. | T4 |
| tests/unit/add-server-wizard.test.ts | edited | The Add provider dialog's status region is there, empty and visually hidden, when it opens. | T4, R1-1 round 1 |
| src/renderer/builds/ActivityLog.tsx | edited | A `log` region that holds the list or the empty text; a new region on the first records and on a filter change; lines keyed by their record (G6). | T5 |
| src/renderer/workspace/ChatView.tsx | edited | The chat list is keyed by the chat and the end of its first load (G6); the scroll area takes the focus with a name (G9); the "writing" pill has no aria-label (G9). | T5, T8 |
| tests/unit/log-regions.test.ts | created | The log region, the keys of the lines, and the keys of the chat list and the Activity log (AC6). | T5 |
| src/shared/action-menu.ts | created | The entries and their order, the entries left out, the shortcut texts on both platforms and the filter (G3). | T6 |
| tests/unit/action-menu.test.ts | created | Unit tests of the entries, the ones left out, the shortcut texts and the filter (AC3). | T6 |
| src/renderer/shell/modal-open.ts | created | `modalIsOpen`: a native open dialog or an aria-modal element (G4). | T7 |
| src/renderer/shell/ActionMenu.tsx | created | The native dialog named Actions, with the combobox, the listbox, the status region and the keys (G3). | T7 |
| src/renderer/shell/ActionMenu.css | created | The menu's layout, from tokens only. | T7 |
| tests/unit/action-menu-render.test.ts | created | The dialog's name, the combobox and listbox, the active option, the status region and the shortcut rule (AC3, G4). | T7 |
| tsconfig.node.json | edited | The new render tests import renderer files, so they are type-checked in the web project. | T7 |
| tsconfig.web.json | edited | Adds the three render tests, which import renderer files. `types` stays `[]`: the renderer sees no Node types (O5). | T4, T7, O5 round |
| src/renderer/projects/TrackerDialog.tsx | edited | The repository field names its hint only while the hint is drawn (G9). | T8 |
| src/renderer/projects/ProjectMenu.tsx | edited | `aria-controls` names the panel only while it is open (G9). | T8 |
| src/renderer/workspace/DocReader.tsx | edited | The reader's body is a `region` with its name (G9). | T8 |
| tests/unit/scan-findings.test.ts | created | The chat's scroll area, the pill, the preview and reader regions, and the two references (G9). | T8 |
| tests/unit/states-layout-css.test.ts | edited | The Builds rule of the bars is replaced by the check that no Builds class remains (G10). | T9 |
| tests/unit/builds-side-panel-css.test.ts | created | The side panel's full-height style rules and mainClassOf (AC10). | T9 |
| tests/e2e/states.spec.ts | edited | The Builds bar is measured at 28 px, not 56 px (G10). | T9 |
| package.json | edited | `axe-core@^4.14.1` added as a dev dependency (G11). | T10 |
| pnpm-lock.yaml | edited | The lock entry for axe-core 4.14.1 only (G11). | T10 |
| tests/e2e/accessibility.spec.ts | created (CI on macOS, short window: the Workspace scan waits for the documents pane's toggle and expands it before "Open full"; the side panel test checks the aside's bottom against the content's height at any window height, and "does not scroll" only when `innerHeight` is 900; openPage's comment says the window can be shorter. O16, round of the AC9 dialog gap: the Projects card menu and the Rename project dialog are scanned, and the Connect GitHub Issues dialog is scanned before and after a made-up token is saved, with the repository field visible; `launchWith` takes an optional fake GitHub address and runs with the mock keychain, as new-feature-flow does. Round 3, O10–O12: the No providers recorder from the document's start with the region's empty state, the chat list on the feature's row, the build scripts for the side panel, the 12 px and 28 px bar insets, the Next bar and agent spinners checked before "none running", the aside's edges at 1440 by 900 and with a bar, the chat's progress-step spinner with and without reduced motion) | The axe scan of the pages and dialogs (with a build, a chat reply and the Usage dialog), the focus rings, the rail and sidebar focus, the action menu, the shortcuts behind a dialog, the announcer (the No providers sentence and the budget bar, read once), the Activity log and the chat's list regions, reduced motion during a build, the Builds measures at 1440 by 900 and 1024 by 680, and the captures (AC1–AC7, AC9–AC11). Its fixtures and fake-server scripts follow build-view, usage-budgets and planner-chat. Not run here: the orchestrator runs it. Round 2: O8 and O9 added. | T10, O8/O9 round |
| tests/unit/dialog-regions-source.test.ts | created | ServerDialog's status region is its first child, and its visible lines are hidden (G5). Source check, node config, because the file reads the document. | T4, O5 round |
| tests/unit/log-regions-source.test.ts | created | The Activity log's region key and the page's end-of-first-read prop; the chat list's key (G6, O4). Source checks, node config. | T5, O4 round |
| tests/unit/action-menu-source.test.ts | created | The Ctrl/Cmd+K toggle and the modal rule in App.tsx; the menu's cancel handling, the backdrop press rule and onMouseMove (O2, O7, O15). Source checks, node config. | T7, O2/O7 round, O15 round |
| src/renderer/shell/ActionMenu.tsx | edited | A backdrop click closes the menu only when the press started on the backdrop too (O15, round 1 of mode 2). Esc is handled by the state (`onCancel`, preventDefault, then the parent is told); the dialog's close event is not listened to (O2). The active option follows the pointer's movement, not its presence (O7). | T7, O2/O7 round |
| src/renderer/App.tsx | edited | Ctrl/Cmd+K toggles the menu from the state; with no dialog open it opens the menu even if the state is stale (O2). The Activity log's `read` prop comes from BuildsPage. | T7, O2, O4 round |
| src/renderer/shell/ActionMenu.css | edited | The dialog is centred (`margin: 0 auto`) and, open, a column of at most 70vh: the search field stays at its top and the list scrolls (O1). | T7, O1 round |
| src/renderer/shell/announcer.ts | edited | `announceOnce`: a loading text already in the region is not added again, so skeletons with the same text are read once (O3). | T4, O3 round |
| src/renderer/shell/StatusLine.tsx | edited | A status line is announced only when its element shows (checkVisibility), so a line on a hidden page is silent (O3). | T4, O3 round |
| src/renderer/components/Skeleton.tsx | edited | The loading text is announced after 200 ms only if the skeleton shows, and through `announceOnce` (O3). | T4, O3 round |
| src/renderer/builds/ActivityLog.tsx | edited | The region is replaced on the page's end of the first read (`read` prop), not on "there are records now" (O4). | T5, O4 round |
| src/renderer/builds/BuildsPage.tsx | edited | Passes `read` to the Activity log, true once the log has been read for this build (O4). | T5, O4 round |
| src/renderer/workspace/ChatView.tsx | edited | The scroll area is named "Chat messages", apart from the section "Chat" (O6). | T8, O6 round |
| tests/unit/announcer.test.ts | edited | Drops its file-reading check (moved to dialog-regions-source); adds the announceOnce cases (O3, O5). | T4, O3/O5 round |
| tests/unit/log-regions.test.ts | edited | Drops its file-reading checks (moved to log-regions-source); adds the markup check for `read` (O4, O5). | T5, O4/O5 round |
| tests/unit/action-menu-render.test.ts | edited | Drops the file-reading check of App.tsx (moved to action-menu-source) (O5). | T7, O5 round |
| tests/unit/scan-findings.test.ts | edited | The chat scroll area's name is "Chat messages" (O6). | T8, O6 round |
| tests/e2e/planner-chat.spec.ts | edited | The No providers bar is found by its class, since it has no live region (G5). | T10 |
| tests/e2e/models.spec.ts | edited | The header-rule refusal is checked in the wizard's problem line, not the whole page (the announcer reads it too) (O13). | O13 round |
| tests/e2e/planner-chat.spec.ts | edited | The "writing" pill is found by `.chat-msg__pill` with its text; the pill has no aria-label any more (O13). | O13 round |
| tests/e2e/review-ship.spec.ts | edited | "Copied" is found on the shipped card's status line (G5). | T10 |
| tests/e2e/design-tokens.spec.ts | edited | The message box's border is `border/field` (G8). | T10 |
| docs/decisions.md | edited | D72 added after D71 (G12). | T12 |
| CHANGELOG.md | edited | Entries under Unreleased: the accessibility pass (added) and the Builds side panel (changed) (G12). | T12 |
| CLAUDE.md | edited | The decision range is D1–D72, and the new files of the pass are listed after D71's (G12). | T12 |
| README.md | edited | The status paragraph, the decision range and the docs table with `docs/accessibility-checks.md` (G12). | T12 |
| docs/design-notes.md | edited | `border/field` in section 2, the field border and the action menu in section 6, the Focus and Ctrl/Cmd+K built-so-far notes in section 9, section 10's notes, the side panel off the kept differences, and the menu line (G12). Round 1 of mode 2 (O14): a "Kept different (p9-accessibility, D72)" note after section 10's notes (the field border, the menu, the two rings). | T12, O14 round |
| docs/accessibility-checks.md | created | The steps for a person with Narrator, NVDA or VoiceOver, and what each should announce (G12). Round 1 of mode 2 (O14): steps 3, 14, 18 and 19 match the code (the field's name, the made-up key, "Chat messages", the reduced-motion settings). | T12, O14 round |
| docs/phases/phase-09-progress.md | edited | Row 4 is in progress with its spec and no commit; D72 added; the row 4 follow-up is fixed; the Ctrl/Cmd+K note is updated (G12). | T12 |
| docs/phases/phase-05-progress.md | edited | The earlier note on the action menu says it was built in p9-accessibility (G12). | T12 |
| src/renderer/shell/Announcer.tsx | deleted | Created earlier in this pass and removed, because its name clashes with announcer.ts on Windows and macOS; it is AnnouncerRegion.tsx now. | T4 |
