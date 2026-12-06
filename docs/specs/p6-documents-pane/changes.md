# Changes: p6-documents-pane

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/markdown-lite.ts | created | The Markdown subset: parseMarkdown and parseInline, linear, never HTML (D57, Design §2). | T1 |
| tests/unit/markdown-lite.test.ts | created | Every block and inline kind, line ranges, HTML, link and image cases, and the four sdd templates. | T1 |
| docs/specs/p6-documents-pane/tasks.md | edited | Ticked T1 after its check passed. | T1 |
| src/shared/documents-pane.ts | created | The pane's derivations: DOC_TABS, docTabsOf, stageDocOf, taskRowsOf, changedLinesOf, specChecksOf, STORY_NOTE and DOC_TEXTS (Design §3). | T2 |
| tests/unit/documents-pane.test.ts | created | Every docTabsOf row, the New item, stageDocOf and its fallback, taskRowsOf on a closed tasks.md, changedLinesOf, specChecksOf, and no node id in any text. | T2 |
| docs/specs/p6-documents-pane/tasks.md | edited | Ticked T2 after its check passed. | T2 |
| src/main/workflow/spec-folders.ts | edited | Exported inspectSpecFile (was inspect) and readCapped, with the same behaviour, for the documents read (Design §4). | T3 |
| src/main/workflow/feature-docs.ts | created | readFeatureDocs (the five documents, capped, node detected like the scanner) and createFeatureDocsWatcher (debounced watch of docs/specs and the feature folder, re-arm, close). | T3 |
| src/main/workflow/feature-docs-calls.ts | created | The handlers for harness:feature-docs, harness:feature-docs-watch and harness:story-source, with the sender and exact-shape checks, fixed refusals, the window's one watch, and the Story sources. | T3 |
| src/shared/bridge.ts | edited | The three IPC channels, the featureDocsChanged event, the FeatureDocs and FeatureStory types, and the featureDocs bridge members. | T3 |
| src/main/index.ts | edited | Registers the three handlers, builds the calls with the registry, pushes changes to the window, and closes the watch on window close, project removal and connection change. | T3 |
| src/preload/index.ts | edited | Exposes harness.featureDocs (read, watch, onChanged, storySource) with only each call's own fields. | T3 |
| tests/unit/feature-docs.test.ts | created | readFeatureDocs on temp folders (five files, node, the junction refusal, the cap), and the watcher on a fake watch part (debounce, re-arm, close). | T3 |
| tests/unit/feature-docs-calls.test.ts | created | Every refusal text, the exact shapes, the watch lifecycle, the five Story sources, a path outside the root, and log lines with no path or text. | T3 |
| docs/specs/p6-documents-pane/tasks.md | edited | Ticked T3 after its check passed. | T3 |
| src/renderer/workspace/DocumentsPane.tsx | created | The pane: header, tablist with arrow keys, status tabs, the pulse, the panel, the facts, the highlight, auto-pick, collapse, the separator, localStorage, Copy and Open full (Design §5). Round 1 fixes: the Story's fixed note shows as a banner and an empty Story shows the empty state; a blank stored height is ignored. | T4; R1-3, R1-4, round 1 |
| src/renderer/workspace/MarkdownView.tsx | created | Renders parseMarkdown's blocks as React elements, with the highlight and the "new" label; no HTML, no link element. | T4 |
| src/renderer/workspace/TasksRows.tsx | created | The Tasks tab's progress bar, count and rows (done, to do, up next, ids). | T4 |
| src/renderer/workspace/DocReader.tsx | created | The Open full dialog: title, path, the whole text, Close, Escape and focus trap. | T4 |
| src/renderer/workspace/DocumentsPane.css | created | The pane's styles, tokens only, with the motion off under prefers-reduced-motion. | T4 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Places the pane between the header and the chat, and computes its selection (New item, chat-only session, feature, or none). | T4 |
| tests/unit/markdown-view-render.test.ts | created | Render checks: hostile HTML, scripts, links and images give no a, img, script or iframe element; the literal text is shown; the highlight label. | T4 |
| tsconfig.web.json | edited | Includes the render test (as the other render tests). | T4 |
| tsconfig.node.json | edited | Excludes the render test (as the other render tests). | T4 |
| docs/specs/p6-documents-pane/tasks.md | edited | Ticked T4 after its check passed. | T4 |
| tests/e2e/documents-pane.spec.ts | created | Round 1 fix: the main-process clipboard read in (f) is polled, as the chat Copy test does. The e2e scenarios (a) to (g) of Design §6: the three selections, live update, the highlight, the stage switch, collapse, resize and reload, the Ticket copy (with a renderer-side record of the text handed to the clipboard), and the 1440 by 900 screenshot. Round 1: the main-process clipboard read is polled. User round U1-1: the open-panel state is set explicitly by openPanel() before each preview read ((b), (c), (e), (f)); (h) checks the default on every OS (collapsed under 800 px, expanded at 820 px with aria-valuenow 210); (f) compares the readback with CRLF normalised to LF (Windows clipboard line endings). | T5; R1-1, round 1; U1-1, user round |
| tests/e2e/smoke.spec.ts | edited | The bridge's member list gains featureDocs, as the bridge does (the test checks the exact list). | T5 |
| tests/e2e/design-tokens.spec.ts | edited | The chat column's centring is measured against the scroll box's visible width: the documents pane above the chat brings a scrollbar into the scroll box, which the centre must not count. The check is the same. | T5 |
| tests/unit/bridge.test.ts | edited | The exposed member list gains featureDocs, as the bridge does (the test checks the exact list). | T3 |
| CHANGELOG.md | edited | An entry under Unreleased for the documents pane. | T6 |
| docs/decisions.md | edited | D57: the Markdown rendering, the environment reads and watch, and the highlight baseline. | T6 |
| docs/design-notes.md | edited | §6 "Built so far" paragraph; §7 kept differences for the pane; the stale phase-6 lines updated; §11 small-screen default closed. | T6 |
| docs/workflow-engine.md | edited | "Documents pane" section (the derivations, the Markdown subset, the reads, the watch, the handlers, the Story and the pane) and the new files in "Where the code is". | T6 |
| docs/PRD.md | edited | F4's "Built so far" names the documents pane (D57). | T6 |
| CLAUDE.md | edited | The decision range is D1–D57, and read-before-planning item 5 names the pane's section and files. | T6 |
| docs/phases/phase-06-progress.md | edited | D57 added to the decisions; the markdown question removed from "Still open"; follow-ups from row 2. | T6 |
| docs/specs/p6-documents-pane/tasks.md | edited | Ticked T6 after its check passed. | T6 |
