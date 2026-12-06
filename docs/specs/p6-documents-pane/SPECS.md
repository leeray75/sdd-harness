---
status: approved
ticket:
---

# p6-documents-pane

## Problem

The Workspace shows the feature's header and its chat, but not the feature's documents. To see the plan, the spec, the tasks, the child-ticket draft or the report, the user has to open the files outside the app, and they cannot tell which document waits on them or what changed since they last looked. Every flow design (Flow0Empty to Flow6Closed and Main) puts an always-visible documents pane under the stepper. PRD F4 needs it to follow file changes within 2 seconds.

## Goals

- **G1:** A documents pane under the stepper with six tabs (Story, Plan, Spec, Tasks, Ticket and Report). Each tab has a status icon and a status text derived from the engine's node and the feature's files, as in design-notes §6.
- **G2:** A preview of the selected document. It renders the Markdown safely as plain elements, beside a facts column, with Open full as an in-app reader.
- **G3:** Live updates: a change to a document on disk shows within 2 seconds, through a watch of the selected feature's folder in the project's environment, and new or changed lines are highlighted.
- **G4:** The pane picks the stage's document, and it can be collapsed and resized, with the height and collapsed state remembered.

## Non-goals

- The Next bar and its buttons: Approve spec, Ask for changes and Stop (`p6-next-bar`).
- Compare with plan, Comment on a line and View diff. They are left out, and design-notes §7 records it.
- The Tasks rows' build states (Now, Paused, Issue left, Proposed), the round a task finished in, and the reviewer's ticking (`p6-build-start`, phase 7). The Tasks panel's All / Open switch (phase 7, the Build view).
- Creating the child ticket in a tracker (v1.1, D8).
- Editing any document from the pane.

## Design

### 1. D57: the documents pane's rendering and reads

Add D57 to `docs/decisions.md`. It records three choices:

- **Markdown is rendered by an in-house subset parser into React elements, never as HTML.** Raw HTML, links, autolinks and images are shown as text. There is no `dangerouslySetInnerHTML`, `innerHTML` or `<a>` in the pane, so the pane has no scripts, remote loads or navigation by construction.
- **Main reads a feature's documents only through the project's environment (D41),** each capped at `MAX_SPEC_FILE_BYTES` (256 KiB), with fixed refusal texts. It watches only the selected feature's folder, through `env.watch.watchDir`, with no polling.
- **The highlight baseline is the text the pane last showed for that document in this run of the app,** kept in renderer memory. The pane's height and collapsed state are kept in the renderer's `localStorage`.

### 2. Markdown subset: `src/shared/markdown-lite.ts` (new; pure, imports only from `src/shared/`)

`parseMarkdown(text: string): MdBlock[]`. Each block carries `startLine` and `endLine`, the zero-based source lines it covers.

**Block kinds:**

- `heading` (levels 1 to 6, `#` to `######` followed by a space);
- `paragraph` (consecutive non-blank lines);
- `list` (bullet `-`, `*` or `+`, or ordered `1.`), whose items may carry a task box, `[ ]` or `[x]` and `[X]`; nesting is by two-space or tab indent, at most 4 levels, and deeper levels are flattened to level 4;
- `code` (a fenced block, ``` or ~~~, with an optional info word that is ignored, unclosed to the end of the text);
- `table` (a header row, a `|---|` delimiter row, then body rows; cells split on unescaped `|`; a row with more cells is cut, and one with fewer is padded);
- `rule` (`---`, `***` or `___` on its own line, when it is not a table delimiter);
- `quote` (lines starting with `>`, parsed as paragraphs inside).

A YAML front matter block at the very start (`---` to `---`) is a `frontmatter` block, shown as a code block.

**Inline kinds:**

- `text`;
- `strong` (`**` or `__`);
- `em` (`*` or `_` at word boundaries);
- `code` (backticks, matched by count).

A Markdown link `[label](target)` becomes the text `label (target)`. An autolink `<https://…>` and a bare URL stay text. An image `![alt](src)` becomes the text `alt`, and nothing is loaded. Any HTML tag, comment or entity stays the literal characters. A backslash escape gives the escaped character.

**Limits.** The parser never throws, and it is linear in the input. Text over `MAX_SPEC_FILE_BYTES` is not given to it, because main caps the reads.

### 3. Shared pane derivations: `src/shared/documents-pane.ts` (new; pure)

- **`DOC_TABS`**: `story`, `plan`, `spec`, `tasks`, `ticket` and `report`, in that order, with their names Story, Plan, Spec, Tasks, Ticket and Report, and their files: none, `PLAN.md`, `SPECS.md`, `tasks.md`, `SUBTASK.md` and `SUMMARY.md`.
- **`docTabsOf(input): DocTab[]`.** The input:
  - `node`: a path node, or null for the New item;
  - `files`: each of the five file states, present or absent;
  - `planApproved`: from the parsed PLAN.md;
  - `tasks`: the checked and open counts;
  - `ledgerRunning`: the ledger's `state: running`;
  - `story`: the Story source kind, `ticket`, `file`, `paste`, `message` or `none`.

  Each `DocTab` has an `id`, a `name`, `status` (`check`, `amber`, `spinner`, `lock`, `grey` or `dashed`), `text` and `enabled` (false only for `dashed`). The table:

  | Tab | `dashed` (absent; text) | Other states |
  | --- | --- | --- |
  | Story | `none`: "where it started" | `check`: "read from GitHub" (ticket), "from a file", "pasted", "from your message" |
  | Plan | "written with you" | `spinner` "being written" at `planning` with PLAN.md absent (disabled); `amber` "needs your approval" when present and not approved; `check` "approved" when approved |
  | Spec | "you approve it" | `spinner` "being written" at `plan-approved` with SPECS.md absent (disabled); `amber` "needs your approval" at `spec-drafted` and `spec-changed`; `lock` "approved · locked" at `spec-approved`, `implementing`, `reviewing`, `paused` and `build-done`; `check` "closed" at `closed`; `grey` "draft" at any other node with SPECS.md present |
  | Tasks | "checklist" | `grey` "n tasks" (1 task) before `spec-approved`; from `spec-approved` on, `check` "n of m done" when every box is checked and m > 0, else `grey` "n of m done" |
  | Ticket | "child ticket" | `grey` "draft · copy to GitHub" |
  | Report | "after the build" | `spinner` "being written" while the ledger is running and SUMMARY.md is absent (disabled); `amber` "ready for you" at `build-done`; `check` "final" at `closed`; `grey` "draft" otherwise |

  A `spinner` tab whose file is absent is disabled. The New item (`node` null) gives six `dashed` tabs. No text contains a node id, an event id or a file path.
- **`stageDocOf(node, files)`**:
  - `story` at null, `idle` and `planning`;
  - `plan` at `plan-approved` while SPECS.md is absent;
  - `spec` at `plan-approved` with SPECS.md, and at `spec-drafted` and `spec-changed`;
  - `tasks` at `spec-approved`, `implementing`, `reviewing` and `paused`;
  - `report` at `build-done` and `closed`.

  When the picked tab is disabled, it falls back to the nearest enabled tab before it, else `story`.
- **`taskRowsOf(text)`.** Gives the tasks.md rows: each top-level checkbox line, with its id (`T1` from a leading `**T1` or `T1`, else ''), its title (the bold title when present, without the id and the trailing period, else the line's text, cut at 200 characters) and `done`. It also gives `next`, the index of the first open row, or -1, and `done` and `total` counts that match `parseTasks`.
- **`changedLinesOf(before, after): Set<number>`.** The zero-based indexes of the `after` lines that are new or changed. It is a line LCS. When `before` is null, or `before.length * after.length` exceeds 4,000,000, it returns an empty set (no highlight).
- **`specChecksOf(text)`.** Gives `{ goals: boolean, criteria: number }` for the Spec facts: whether a `## Goals` section has at least one item, and how many `**ACn:**` items there are.
- **`STORY_NOTE`**: "Read from GitHub as plain text. Claude treats it as data, not instructions."
- **`DOC_TEXTS`**: the fixed refusal and empty texts, in one place:
  - `unreachable`: "The project can't be reached. Showing the last documents read.";
  - `noDocs`: "Nothing written yet. The documents appear here as they are written.";
  - `unreadable`: "This document could not be read.";
  - `truncated`: "Only the first 256 KiB of this document is shown.";
  - `request`: "The request was not accepted.".

### 4. Main: feature documents: `src/main/workflow/feature-docs.ts` (new), `spec-folders.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/shared/bridge.ts`

- **Factor out the capped read.** `inspect` and `readCapped` in `spec-folders.ts` become exported (`inspectSpecFile(env, path, wantText)`), unchanged in behaviour. The scanner and the new module share them.
- **`readFeatureDocs(env, root, feature, approval)`** gives `FeatureDocs | null`:
  - for each of PLAN.md, SPECS.md, tasks.md, SUBTASK.md and SUMMARY.md: `{ state, text, mtimeMs, truncated }`, with `text` null unless present;
  - `node` (from `detectFolder`, as the scanner does) and `ledgerRunning`.

  It is null for a bad slug, or a missing or symlinked `docs/specs/` or feature folder.
- **IPC.** Each handler:
  - checks the sender with `isTrustedSender`;
  - takes a plain object with exactly the listed keys;
  - checks the project id against the registry and the feature with `isFeatureSlug`;
  - answers `{ ok: false, reason }` with a `DOC_TEXTS` text on any refusal.

  The channels:

  | Channel | Request | Answer |
  | --- | --- | --- |
  | `harness:feature-docs` | `{ projectId, feature }` | `{ ok: true, docs: FeatureDocs \| null }`, or `{ ok: false, reason }`. An unconnected project answers `DOC_TEXTS.unreachable`. |
  | `harness:feature-docs-watch` | `{ projectId, feature }`, or `null` to stop | `{ ok: true }` |
  | `harness:feature-docs-changed` (push) | none | `{ projectId, feature }` |
  | `harness:story-source` | `{ projectId, sessionId }` | `{ ok: true, story }`, where `story` is `{ kind, title, text, at }`, or `{ ok: false, reason }` |

  `harness:story-source` reads the session through the session store:
  - **ticket:** `trackerService.ticketSource(projectId).read(String(n))`. On failure it gives `{ kind: 'ticket', title: '#n <title from the start line>', text: '', note: reason }`.
  - **file:** the start line's path, read through the project's environment with `inspectSpecFile`'s cap. The path must be inside the project root after normalising, or it is refused.
  - **paste:** the start line's text.
  - **no start line:** the session's first user message.
  - **no message:** `{ kind: 'none' }`.
- **The watcher.** `createFeatureDocsWatcher({ env, root, feature, debounceMs = 150, onChange })` watches the feature's folder (and `docs/specs/`, so the folder's creation is seen) with `env.watch.watchDir`, and calls `onChange` after the debounce. An erroring watch is re-armed on the next event or on `refresh()`. `close()` stops everything. Main keeps one watcher for the window and replaces it on each `harness:feature-docs-watch`. It also closes it when the window closes, when the project is removed, and when the project's connection state leaves `connected`. When the state comes back to `connected`, it re-arms the watcher and sends a push.
- **No new `node:fs`, `node:fs/promises` or `node:child_process` import under `src/main/`.** `tests/unit/env-boundary.test.ts` passes unchanged.
- **Logs** name the outcome key only. They never hold a path, a document's text, an issue body or a pasted text.

### 5. The renderer: `src/renderer/workspace/DocumentsPane.tsx`, `MarkdownView.tsx`, `TasksRows.tsx`, `DocReader.tsx`, `DocumentsPane.css` (new); `WorkspaceScreen.tsx`

**Placement.** A `section aria-label="Feature documents"` under the header and stepper, above the chat. It takes the selection: the New item, a chat-only session, or a feature with its project, its node and its session id when one is linked.

**Header row.**

- the label "Documents", and the muted text "always here · updates live";
- a Collapse button (`aria-expanded`, `aria-controls` the panel), whose text is "Collapse" or "Expand".

**Tabs.**

- A `div role="tablist" aria-label="Documents"` of `button role="tab"` elements with `aria-selected`, `aria-controls` and a roving tabindex.
- The keys: Left and Right move between enabled tabs and wrap, Home and End go to the ends, and the selection follows focus.
- Each tab shows its name and the status row: an icon and the text. The icon is decorative and the text carries the meaning.
- A disabled tab is `disabled` with a dashed border, and `aria-disabled`.
- The selected tab uses the Spec tab's selected style in Main (blue border, `accent/active-card` fill).

**The pulse.** When a tab's status becomes `amber` (it was not amber in the previous derivation for the same selection), the tab gets a one-time pulse class (two pulses at most, about 1.2 s, then removed). Under `prefers-reduced-motion: reduce` there is no animation.

**The panel** (`role="tabpanel"`, labelled by its tab) has three parts.

- **The preview header:** the document's title (the tab name, or for the Story the source label such as "GitHub · #123"), the path in mono (`docs/specs/<feature>/<file>`, none for the Story), and Open full (a `button`).
- **The body:** a scrolling region (`tabIndex=0`, `aria-label` "<name> preview") of the current height, with a padding of 14/16. It renders `MarkdownView` of the text.
  - The Story shows its text as Markdown under `STORY_NOTE` for a ticket.
  - The Tasks tab shows `TasksRows`: done rows with a green check circle and a struck title in `text/faint`; to-do rows with an empty grey ring; the first to-do row also says "up next". Each row starts with its id in mono. "n of m done" and a green progress bar (a `role="progressbar"` with `aria-valuenow` and `aria-valuemax`) sit above the rows.
  - The Ticket tab shows SUBTASK.md and a Copy button ("Copy", then "Copied" with `role="status"` for 2 s). Copy calls `navigator.clipboard.writeText` with the exact file text.
  - A truncated file shows `DOC_TEXTS.truncated` above the text, an unreadable file shows `DOC_TEXTS.unreadable`, and an unreachable project shows `DOC_TEXTS.unreachable` above the last text, read-only.
- **The facts column** (a `dl`, flex 1 1 220px, `bg/sunken` or the nearest token for `#111317`):

  | Tab | Facts |
  | --- | --- |
  | Story | Source ("GitHub · #n", "File", "Pasted" or "Your message"), Read (the time) |
  | Plan | Status (the tab's text), Updated (the file's time) |
  | Spec | Status ("Waiting for your approval", "Approved and locked", "Closed" or "Draft"), Checks ("Goals ✓ · n acceptance criteria ✓", ✗ for a missing part), Updated |
  | Tasks | Progress ("n of m done"), Child ticket ("Draft · Copy in the Ticket tab") |
  | Ticket | Status ("Draft · not in GitHub yet") |
  | Report | Status (the tab's text), Updated |

  Times are local `h:mm AM/PM`, with the date when it is not today.

**The highlight.**

- The pane keeps, per `projectId/feature/tab`, the text it last showed, in a `useRef` map.
- When a new text arrives for the shown tab, it computes `changedLinesOf(last, next)`. Every block whose line range holds a changed line gets the highlight style (`bg` `#1A2333`, or its token) and a small "new" label (`aria-label` "new or changed").
- The highlight lasts until the next text of that document. Switching tabs keeps each document's own highlight.
- The first text shown for a document has no highlight.

**Auto-pick.**

- The pane shows `stageDocOf(...)`.
- When the user picks a tab, that tab stays until `stageDocOf` gives a different tab than when they picked it, which then takes over.
- A change of selection (another feature or session) resets the pick.

**Collapse and resize.**

- **Collapsed:** the header row and the tab row only. The panel is not rendered, and the statuses and the pulse still show.
- **The separator:** a `div role="separator" aria-orientation="horizontal" aria-label="Resize documents" aria-valuenow aria-valuemin aria-valuemax tabIndex=0`, 40×4, below the panel.
  - Drag with the pointer (pointer capture).
  - Up and Down move the height by 16 px; Home and End go to the minimum and maximum.
  - The range is 120 px to `max(120, floor(window.innerHeight / 2))`.
- **Saved:** `localStorage` keys `harness.docsPane.height` (a number) and `harness.docsPane.collapsed` (`"1"` or `"0"`), read once on mount and written on change. A bad value is ignored.
- **The default:** collapsed when `window.innerHeight < 800`, else 210 px expanded.

**Open full.** `DocReader` is a `dialog` (`role="dialog" aria-modal="true"`, labelled by its title) over the main column. It holds the title, the path, the whole text through `MarkdownView` (with the highlight), and a Close button. Escape closes it, focus is trapped, and focus returns to Open full. It is opened with a React state, never a new window.

**Live data.**

- On a selection with a project and a feature, the pane calls `featureDocs` and `featureDocs.watch(projectId, feature)`.
- On `featureDocsChanged` for the same pair, it reads again.
- On a selection without a feature, it calls `watch(null)`.
- The Story text comes from `storySource(projectId, sessionId)` when a session is linked, read again when the session list changes.
- A chat-only session (no feature) shows the Story from its session and five dashed tabs.

**Styles.** Tokens only (no hex in the new CSS). The sizes and spacing follow Main's documents section: header padding 12/24/0, a gap of 10, the tab buttons, a body height of 210 by default, and a facts column with flex 1 1 220px. A value the tokens don't hold uses the nearest token, listed in design-notes §7.

### 6. Tests

**Unit (`tests/unit/`):**

- `markdown-lite.test.ts`: every block and inline kind, plus:
  - the line ranges;
  - nesting cut at 4;
  - unclosed fences and tables with odd rows;
  - raw HTML, `<script>`, an `<img>` tag, `[x](javascript:…)`, autolinks and images all come out as text;
  - the four sdd templates (`TEMPLATES` in `spec-docs.ts`) parse without a throw.
- `markdown-view-render.test.ts` (a `.tsx` render test, included in `tsconfig.web.json` and excluded from `tsconfig.node.json` as the existing render tests are): rendering a document with HTML and links gives no `a`, `img`, `script` or `iframe` element, and the literal text is present.
- `documents-pane.test.ts`:
  - every row of the `docTabsOf` table, and the New item;
  - `stageDocOf` for all eleven path nodes and null, including the fallback;
  - `taskRowsOf` against a real `tasks.md` of a closed spec in this repo;
  - `changedLinesOf` (insert, change, delete, a null baseline, the size guard);
  - `specChecksOf`;
  - no text holds a node id.
- `feature-docs.test.ts`, with a fake env:
  - `readFeatureDocs` reads the five files;
  - it is null for a bad slug or a symlinked folder;
  - the cap marks `truncated`;
  - the watcher debounces, re-arms after an error, and closes.
- `feature-docs-calls.test.ts`:
  - the handlers refuse a bad sender, a bad shape, extra keys, an unknown project, a bad slug and an unconnected project, each with its fixed text;
  - `story-source` covers ticket, file, paste, first message and none;
  - a file path outside the root is refused;
  - log lines hold no path or text.

**e2e (`tests/e2e/documents-pane.spec.ts`):**

- **(a)** The New item shows six dashed tabs. A chat-only session shows the Story with "from your message". A feature with PLAN.md and SPECS.md drafted shows the Spec tab selected, with "needs your approval".
- **(b)** Write a new line to SPECS.md on disk; the pane shows it within 2 s.
- **(c)** After (b), the new line's block carries the "new" label.
- **(d)** Click the Plan tab, then write the state file so the spec is approved; the pane switches to Tasks.
- **(e)**
  - Collapse hides the panel and keeps the tabs.
  - Expand restores it.
  - The separator's Up key changes `aria-valuenow` by 16.
  - A reload keeps the height.
- **(f)** The Ticket tab's Copy puts SUBTASK.md's text on the clipboard, read back through Electron's `clipboard` in the main process via `electronApp.evaluate`.
- **(g)** A 1440 by 900 screenshot of the Spec stage, saved under `test-results/documents-pane/`.

Existing e2e tests still pass with the pane above the chat.

### 7. Docs (in the build, on the feature branch)

- `CHANGELOG.md`: an entry under `## [Unreleased]`.
- `docs/decisions.md`: D57 (Design §1).
- `docs/design-notes.md`:
  - §6 Documents pane: a "Built so far" paragraph, including that the Ticket tab says "copy to GitHub";
  - §7: a "Kept differences from the documents pane design (p6-documents-pane, AC9)" list (Compare with plan, Comment on a line and View diff left out; "copy to GitHub"; the nearest tokens used; the All / Open switch left out). Also remove or update the stale lines that say the documents pane comes later;
  - §11: the small-screen default question closed: collapsed under 800 px, else 210 px.
- `docs/workflow-engine.md`: under "Document layer", the documents pane's read, watch and story-source calls, and `markdown-lite.ts` and `documents-pane.ts`; under "Where the code is", the new files.
- `docs/PRD.md`: F4's "Built so far" names the documents pane.
- `CLAUDE.md`: read-before-planning item 5 names D57 and its files, and the D-range in item 2 becomes D1–D57.
- `README.md` and `docs/workflow.md`: updated where they describe the Workspace or the documents and are now stale; unchanged otherwise.
- `docs/phases/phase-06-progress.md`:
  - "Decisions added" gets D57;
  - the markdown question moves out of "Still open";
  - the follow-ups from this row.

## Acceptance criteria

- **AC1:** The pane shows under the stepper for the New item (six dashed tabs), a chat-only session (Story plus five dashed tabs) and a feature. It has the six tabs in order, each with the status icon and text of Design §3's table. A missing document is a disabled dashed tab that says what it will be. Unit tests cover every row, and e2e (a) covers the three selections.
- **AC2:** The preview renders the selected document through `parseMarkdown` and `MarkdownView`:
  - no `dangerouslySetInnerHTML`, `innerHTML` or `<a>` in the pane's code;
  - raw HTML, scripts, links, autolinks and images appear as text, with no remote load or navigation;
  - unit and render tests show it.
- **AC3:** A change to a feature's document on disk appears in the pane within 2 seconds, through the folder watch in the project's environment, with no polling. e2e (b) covers it.
- **AC4:** New or changed lines are highlighted against the text the pane last showed for that document in this run, with the "new" label. The first view has no highlight. Unit tests cover `changedLinesOf`, and e2e (c) sees the highlight.
- **AC5:** The pane shows `stageDocOf`'s tab for the node. A tab the user picked stays until the stage document changes, and a new selection resets it. Unit tests cover `stageDocOf`, and e2e (d) covers the switch.
- **AC6:** Collapse:
  - Collapse leaves the header and the tab row with statuses.
  - An amber tab pulses once when it becomes amber, with no animation under `prefers-reduced-motion`.
  - The separator has `role="separator"` and `aria-valuenow`, and it works with Up, Down, Home and End.
  - The height and collapsed state persist in `localStorage`. The default is collapsed under 800 px of window height, else 210 px.
  - e2e (e) covers it.
- **AC7:** The Tasks tab shows "n of m done", a green progress bar and the rows (done, to do, "up next", with ids). The Ticket tab's Copy copies SUBTASK.md's exact text. Unit tests cover `taskRowsOf`, and e2e (f) checks the clipboard.
- **AC8:** Document reads:
  - Document and Story reads go through the project's environment (and, for a ticket, the tracker service) only, capped at 256 KiB.
  - Each refusal is a fixed `DOC_TEXTS` text.
  - An unreachable project shows its last documents with `DOC_TEXTS.unreachable`, or the empty state.
  - The handlers check the sender and the exact request shape.
  - `tests/unit/env-boundary.test.ts` passes unchanged.
  - Log lines hold no path or document text.
  - Unit tests cover each refusal.
- **AC9:** At 1440 by 900 the pane matches the documents section of Main.dc.html and Flow3Approved, Flow4Building, Flow5Done and Flow6Closed in tokens, sizes and texts, except the kept differences in design-notes §7. It uses a real `tablist` and `tab` with arrow keys, Home and End, tokens only (no hex in the new CSS), status in words as well as colour, and the focus ring of design-notes §9 (WCAG 2.2 AA). e2e (g) gives the screenshot.
- **AC10:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass, and the existing e2e tests pass with the pane in place.
- **AC11:** Docs, done in the build on the feature branch: every item in Design §7 is written. That includes the CHANGELOG entry under `## [Unreleased]`, D57 in `docs/decisions.md`, the stale docs updated (CLAUDE.md, PRD F4, design-notes §6, §7 and §11, workflow-engine.md, README.md and workflow.md where stale), and the progress file's decisions and follow-ups.

## Open questions

- none
