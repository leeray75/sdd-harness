# Summary Report: p6-documents-pane

Ticket: none   Date: 2026-12-05
Outcome: Open issues remain (the review passed; T5 and T7 wait for a green e2e run, see Open issues)
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The Workspace now has the documents pane under the stepper, as D57 records. It has the following parts.

- **Six tabs** (G1): Story, Plan, Spec, Tasks, Ticket and Report. Each shows a status icon and text derived from the node and the feature's files by `docTabsOf`. Missing documents are disabled dashed tabs that say what they will be.
- **The preview** (G2): it renders the document through an in-house Markdown subset (`parseMarkdown` and `MarkdownView`), as React elements only. Raw HTML, links and images show as text. Beside it is a facts column. Open full opens an in-app reader dialog.
- **Live updates** (G3): main reads the documents through the project's environment, each capped at 256 KiB. It watches the selected feature's folder with `env.watch.watchDir` and pushes a change. The pane re-reads and highlights the lines that are new or changed since the text it last showed.
- **Stage and layout** (G4): the pane picks the stage's document, keeping a tab the user picked until the stage changes. It collapses to its tab row, and resizes through a keyboard-operable separator. The height and collapsed state are kept in `localStorage`.
- **The Story tab**: it shows the session's start line (a GitHub issue read through the tracker, a file or a paste), else the first message.
- **The Ticket tab**: Copy copies SUBTASK.md.

## Files changed

Product files (group 1):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/markdown-lite.ts | created | The Markdown subset: parseMarkdown and parseInline. It is linear and never produces HTML (D57, Design §2). | T1 |
| tests/unit/markdown-lite.test.ts | created | Every block and inline kind, line ranges, the HTML, link and image cases, and the four sdd templates. | T1 |
| src/shared/documents-pane.ts | created | DOC_TABS, docTabsOf, stageDocOf, taskRowsOf, changedLinesOf, specChecksOf, STORY_NOTE and DOC_TEXTS (Design §3). | T2 |
| tests/unit/documents-pane.test.ts | created | Every docTabsOf row, the New item, stageDocOf and its fallback, taskRowsOf on a real tasks.md, changedLinesOf, specChecksOf, and no node id in any text. | T2 |
| src/main/workflow/spec-folders.ts | edited | Exports inspectSpecFile (was inspect) and readCapped, with the same behaviour. | T3 |
| src/main/workflow/feature-docs.ts | created | readFeatureDocs (five documents, capped, node detected) and createFeatureDocsWatcher (debounce, re-arm, close). | T3 |
| src/main/workflow/feature-docs-calls.ts | created | The feature-docs, feature-docs-watch and story-source handlers: the sender and exact-shape checks, fixed refusals, the window's one watch, and the Story sources with a path check inside the root. | T3 |
| src/shared/bridge.ts | edited | The three channels, the featureDocsChanged event, the types and the featureDocs bridge members. | T3 |
| src/main/index.ts | edited | Registers the handlers, pushes changes, and closes the watch on window close, on project removal and on a connection change. | T3 |
| src/preload/index.ts | edited | Exposes harness.featureDocs (read, watch, onChanged, storySource), passing only each call's own fields. | T3 |
| tests/unit/feature-docs.test.ts | created | The read on temp folders (files, node, the junction refusal, the cap), and the watcher on a fake watch (debounce, re-arm, close). | T3 |
| tests/unit/feature-docs-calls.test.ts | created | Every refusal text, the exact shapes, the watch lifecycle, the Story sources, a path outside the root, and log lines with no path or text. | T3 |
| tests/unit/bridge.test.ts | edited | The exposed member list gains featureDocs. | T3 |
| src/renderer/workspace/DocumentsPane.tsx | created | The pane (Design §5). Round 1 added the Story failure banner and the empty state (R1-3), and made a blank stored height ignored (R1-4). | T4; R1-3, R1-4 |
| src/renderer/workspace/MarkdownView.tsx | created | The block tree as React elements, with the highlight and the "new" label; no HTML and no link element. | T4 |
| src/renderer/workspace/TasksRows.tsx | created | The Tasks tab's progress bar, count and rows. | T4 |
| src/renderer/workspace/DocReader.tsx | created | The Open full dialog: Close, Escape and the focus trap. | T4 |
| src/renderer/workspace/DocumentsPane.css | created | The pane's styles: tokens only, no motion under prefers-reduced-motion. | T4 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Places the pane between the header and the chat, and computes its selection. | T4 |
| tests/unit/markdown-view-render.test.ts | created | Hostile HTML, scripts, links and images render as text, with no a, img, script or iframe element. | T4 |
| tsconfig.web.json | edited | Includes the render test. | T4 |
| tsconfig.node.json | edited | Excludes the render test. | T4 |
| tests/e2e/documents-pane.spec.ts | created | Scenarios (a) to (g). The clipboard read in (f) is polled after round 1 (R1-1). | T5; R1-1 |
| tests/e2e/smoke.spec.ts | edited | The bridge member list gains featureDocs. | T5 |
| tests/e2e/design-tokens.spec.ts | edited | The chat column's centre is measured against the scroll box's visible width, since the pane brings in a scrollbar. The check means the same; the reviewer confirmed it. | T5 |
| CHANGELOG.md | edited | An entry under Unreleased. | T6 |
| docs/decisions.md | edited | D57. | T6 |
| docs/design-notes.md | edited | §6 "Built so far"; the §7 kept differences; the stale phase 6 lines; §11 closed. | T6 |
| docs/workflow-engine.md | edited | The "Documents pane" section and the new files in "Where the code is". | T6 |
| docs/PRD.md | edited | F4's "Built so far" names the documents pane. | T6 |
| CLAUDE.md | edited | Decision range D1–D57; read-before-planning item 5 names the pane's section and files. | T6 |
| docs/phases/phase-06-progress.md | edited | D57 added, the markdown question removed from "Still open", and the follow-ups from row 2. | T6 |

Workflow files (group 2):
| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p6-documents-pane/PLAN.md | created | The approved plan. | planning |
| docs/specs/p6-documents-pane/SPECS.md | created | The approved spec. | planning |
| docs/specs/p6-documents-pane/SUBTASK.md | created | The child-ticket draft, not published (tracker none). | planning |
| docs/specs/p6-documents-pane/tasks.md | created | T1–T4 and T6 ticked; T5 and T7 open. | T1–T7 |
| docs/specs/p6-documents-pane/build-ledger.md | created | The review ledger. | build |
| docs/specs/p6-documents-pane/changes.md | created | The implementor's file list. | build |
| docs/specs/p6-documents-pane/SUMMARY.md | created | This report. | build |

Git shows every file above and nothing else, except the untracked `bash.exe.stackdump` in the repo root. That file predates the work and stays out of the commit.

README.md and docs/workflow.md are unchanged. The implementor found neither stale: the README status line is a phase 5 summary, and workflow.md line 17 is still accurate.

## Acceptance criteria
| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | docTabsOf matches the Design §3 table row by row (reviewer). Unit tests in documents-pane.test.ts; e2e (a) passes. |
| AC2 | Met | No dangerouslySetInnerHTML, innerHTML or `<a>` in the pane (reviewer). markdown-lite.test.ts and markdown-view-render.test.ts show HTML, scripts, links and images as text. |
| AC3 | Met locally | The folder watch through the environment; e2e (b) passes within 2 s. Needs the CI matrix. |
| AC4 | Met | changedLinesOf with its size guard, unit-tested; e2e (c) passes. |
| AC5 | Met | stageDocOf covers all eleven nodes and null; e2e (d) passes. |
| AC6 | Met | Collapse, the separator's ARIA and keys, localStorage, the default under 800 px, and the pulse with reduced motion (reviewer); e2e (e) passes, including the reload. |
| AC7 | Partly verified | taskRowsOf is unit-tested. The Copy writes SUBTASK.md's exact text: the renderer-side record in e2e (f) passes. The main-process clipboard readback in (f) reads "" on this machine, so it is not green yet (see Open issues). |
| AC8 | Met | Sender and exact-shape checks, fixed DOC_TEXTS refusals, the path checked inside the root, no path or text in logs, and the watch closed on removal and state change; feature-docs-calls.test.ts. env-boundary.test.ts passes unchanged. |
| AC9 | Met, visual match needs your check | Tablist and tab roles with keys, tokens only, status in words. The screenshot is test-results/documents-pane/spec-stage-1440x900.png; the kept differences are in design-notes §7. |
| AC10 | Not yet | typecheck, lint, format:check and test pass (2931 passed). e2e: 71 passed, 2 skipped, 2 failed, both clipboard readbacks (see Open issues). |
| AC11 | Met | CHANGELOG, D57, design-notes §6, §7 and §11, workflow-engine.md, PRD F4, CLAUDE.md and the progress file are in the diff. README.md and workflow.md were checked and are not stale. |

## Needs a runtime check

- `pnpm e2e` on CI, or on a desktop session where Electron's clipboard reads back. It should show both clipboard tests passing: chat-sessions.spec.ts:231, which this work doesn't touch and which passed on CI for PR #48, and documents-pane (f).
- An Electron worker exit (code 3221226505) seen once during (f). It didn't reproduce; CI should confirm it was a flake.
- The 1440 by 900 screenshot against Main and Flow3–Flow6. Whether the one-time pulse on first load looks right.
- The live watch on a real WSL, SSH or dev container project.

## Review ledger
Covers every revision, copied from `docs/specs/p6-documents-pane/build-ledger.md`.

### Revision 0, round 1  (ISSUES)
The reviewer's first round 1 report covered only the main wiring and the bridge. I asked the same reviewer to finish round 1 on the renderer, the derivations and the unit tests; the table holds its complete report.

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: scenario (f) reads the system clipboard once, unpolled, unlike the chat Copy test | minor | tests/e2e/documents-pane.spec.ts:362 | ACCEPT | Confirmed: a single read, and the copy is async | The readback now uses `expect.poll(...)`; the renderer-side record is unchanged. The poll still reads "" on this machine (environment). |
| R1-2: T5 and T7 unticked; e2e has 2 failures (AC10 not met) | minor | docs/specs/p6-documents-pane/tasks.md:34,48 | ACCEPT (process item) | Confirmed | The e2e rerun gives 71 passed, 2 skipped, 2 failed (the clipboard readbacks). T5 and T7 stay unticked until CI runs. |
| R1-3: the Story's failure note from main is never shown | minor | src/renderer/workspace/DocumentsPane.tsx:481-500, 693-699 | ACCEPT | Confirmed: `storyNow.note` was unused | A banner shows the note; an empty Story shows DOC_TEXTS.noDocs. |
| R1-4: a blank stored height clamps to 120 instead of being ignored | minor | src/renderer/workspace/DocumentsPane.tsx:118-127 | ACCEPT | `Number('')` is 0 | A blank or whitespace value is treated as absent. |

### Revision 0, round 2  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | The reviewer verified R1-1 to R1-4 and found no new defect. It judged the clipboard failures environmental and listed them as a runtime check. | |

## Spec revisions

none

## Rejected findings

none

## Open issues

- **T5 and T7 are not ticked, and AC10 is not met yet.** `pnpm e2e` on this machine gives 71 passed, 2 skipped, 2 failed. Both failures are main-process clipboard readbacks that return "":
  - documents-pane (f), the Ticket Copy;
  - chat-sessions.spec.ts:231, the existing chat Copy test, which this work doesn't touch.

  The reviewer and the implementor both judge this environmental. A probe showed Electron's `clipboard.readText()` returns "" here even for its own write, and the chat test passed on CI for PR #48. The renderer-side check in (f), the exact text handed to the clipboard, passes. The CI run on the pull request will settle it. If CI is green on every job, T5 and T7 can be ticked at close.
- **Implementor's note:** a spinner tab whose file is absent is disabled. That follows Design §3's explicit spinner rule; the reviewer found it matches the table.

## Git state

Branch feature/p6-documents-pane; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, then commit and push; CI on the pull request decides the clipboard tests. Or request changes, or choose not yet.
