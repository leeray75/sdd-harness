# Plan: p6-documents-pane: the always-visible documents pane with live previews

Ticket: (none: planned from a chat description, Phase 6 row 2)
Status: approved
Date: 2026-12-05

## Objective

Under the Workspace header's stepper, show the selected feature's documents in one pane that is always there and updates live. It has six tabs (Story, Plan, Spec, Tasks, Ticket and Report), each with a status line. Below them is a preview of the selected document, rendered safely from Markdown, beside a column of facts. A change to a document on disk shows within 2 seconds (PRD F4), and its new or changed lines are highlighted. The pane picks the document that matters at each stage, and it can be collapsed to its tab row or resized.

## Scope

- **In:**
  - **A pure derivation in `src/shared/`** of the six tabs from the node, the folder's file states, the parsed files and the Story source. Each tab gets a status kind (check, amber, spinner, lock, grey or dashed), a status text, enabled or disabled, and the facts.
  - **A pure Markdown subset parser in `src/shared/`.** It returns a block tree that the renderer turns into React elements, and nothing is ever set as HTML. A pure line diff for the highlight.
  - **A main call that reads one feature's documents through the project's environment.** It reads the six files the tabs show, each capped at 256 KiB, with fixed refusal texts.
  - **A push when the selected feature's folder changes.** It is driven by a watch on that folder through the environment (`env.watch.watchDir`), debounced, with no polling.
  - **The Story source.** It is the session's start line: for a ticket, the issue read through the existing tracker service as untrusted data; for a file, the imported file read through the environment, capped; for a paste, the pasted text. Without a start line it is the session's first user message, and with no session it is a dashed tab.
  - **The pane in the renderer.** It has:
    - the header ("Documents", "always here · updates live", Collapse);
    - a real tablist with arrow-key navigation;
    - the preview header (title, mono path, Open full);
    - the scrolling body, about 210 px tall;
    - the facts column;
    - the Tasks rows (done, to do, "up next"), with "n of m done" and a green bar;
    - the Ticket tab's Copy;
    - collapse, and a keyboard-operable resize separator;
    - a one-time pulse of an amber tab.
  - **Open full** as an in-app reader dialog.
  - **e2e and unit tests, and the docs**: the CHANGELOG, stale docs and D57.
- **Out:**
  - The Next bar and its buttons (Approve spec, Ask for changes, Stop): `p6-next-bar`.
  - Compare with plan, Comment on a line and View diff. They are left out, and design-notes §7 records it.
  - The Tasks rows' build states (Now, Paused, Issue left, Proposed), the round each task finished in, and the reviewer's ticking: `p6-build-start` and phase 7.
  - The All / Open switch of the Tasks panel header: phase 7, the Build view's panel. The tab shows every row.
  - Creating the child ticket in a tracker (v1.1, D8). Editing any document from the pane.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Markdown rendering | A small in-house parser of the subset the sdd templates use: headings, paragraphs, bullet and numbered lists, task checkboxes, bold and italic, inline code, fenced code blocks, tables and horizontal rules. It is pure, in `src/shared/`, and returns a block tree. The renderer maps the tree to React elements. Raw HTML is text, and a link shows its text and its target as plain text, never an `a`. Images show as their alt text. Nothing is set as HTML, so there are no scripts, remote loads or navigation by construction. Recorded as D57. | markdown-it with HTML off: a tested dependency, but its output is an HTML string that needs `dangerouslySetInnerHTML`, a sanitizer and link stripping |
| Highlight baseline | Per document, the text the pane last showed in this run of the app, kept in renderer memory. The first view has no highlight. After a change on disk, the new and changed lines are marked ("new" label, `bg` from the design) until the next change of that document. | The text at the last time the user viewed that tab; the last git commit (needs git outside `src/main/git/`, D38) |
| Open full | An in-app reader: a modal dialog over the main column with the whole document, the same renderer, a Close button and Escape. Focus is trapped and returns to the button. It never opens an editor, a shell or a browser. | Growing the pane over the chat; leaving it out |
| Story source with no start line | The session's first user message ("from your message"). With no session at all (a folder found on disk), a dashed "where it started" tab. | Always dashed without a start line |
| Height and collapse | Remembered per user (design-notes §5), in the renderer's `localStorage`, as a UI preference with no secrets. With nothing saved, a window under 800 px tall starts collapsed, and otherwise the preview is 210 px. The drag range is 120 px to half the window height, and the arrow keys move it in 16 px steps. This closes the design-notes §11 question. | A settings file in app data through main; always 210 px |
| Story from a GitHub issue | Main reads the issue through the existing tracker service (D54) when the Story is shown: title and body, the body cut at `MAX_BODY_CHARS`, rendered as plain text under the note "Read from GitHub as plain text. Claude treats it as data, not instructions." When the tracker is unreachable, the number and title from the start line, with the tracker's fixed reason. | Number and title only, with no tracker call from the pane |
| Ticket tab text | "draft · copy to GitHub", because the configured tracker is GitHub Issues; a kept difference from the designs' "copy to Jira" in design-notes §7 | "draft · copy to the tracker" |
| Repo, base branch, branch | This repository, base `main`, branch `feature/p6-documents-pane` | none (the convention of earlier phases) |

**Tab status per state** (texts from Main, Flow1Start and Flow3–Flow6; the rest follow design-notes §6):

| Tab | Not created (dashed, disabled) | States |
| --- | --- | --- |
| Story | "where it started" | check: "read from GitHub", "from a file", "pasted" or "from your message" |
| Plan | "written with you" | spinner "being written" at `planning` while PLAN.md is absent; amber "needs your approval" when PLAN.md is present and its status is not approved; check "approved" once PLAN.md says approved |
| Spec | "you approve it" | spinner "being written" at `plan-approved`; amber "needs your approval" at `spec-drafted` and `spec-changed`; lock "approved · locked" from `spec-approved` to `build-done`; check "closed" at `closed` |
| Tasks | "checklist" | grey "n tasks" before approval; check "n of m done" when all are done, and grey otherwise |
| Ticket | "child ticket" | grey "draft · copy to GitHub" |
| Report | "after the build" | spinner "being written" while the ledger is running and SUMMARY.md is absent; amber "ready for you" at `build-done`; check "final" at `closed` |

**Stage document** (which tab the pane picks): Story at `idle` and `planning`, Plan at `plan-approved` while SPECS.md is absent, Spec at `spec-drafted` and `spec-changed`, Tasks from `spec-approved` to `paused`, and Report at `build-done` and `closed`. A tab the user picks stays until the stage document changes.

**Facts column** (from the designs):

| Tab | Facts |
| --- | --- |
| Spec | Status (in words); Checks "Goals ✓ · n acceptance criteria ✓", or ✗ when missing, from the parsed SPECS.md; Version "Updated <time>" from the file's mtime |
| Tasks | Progress "n of m done"; Child ticket "Draft · Copy in the Ticket tab" |
| Story | Source and Status "Read <time>" |
| Plan | Status, and Updated |
| Ticket | Status "Draft · not in GitHub yet" |
| Report | Status, and Updated |

## Approach

1. **The shared derivations** (new `src/shared/documents-pane.ts`):
   - `docTabsOf(input)` gives the six tabs, with their status kind, text, enabled flag and facts.
   - `stageDocOf(node, files)` picks the stage's tab.
   - `taskRowsOf(text)` gives the tasks.md rows (id, title, done) and the "up next" row.
   - `changedLinesOf(before, after)` is an LCS line diff that returns the indexes of new or changed lines, with a size guard that falls back to "no highlight" for very large inputs.

   They use the node and stage data of `src/shared/workflow.ts` and `stage-stepper.ts`, and the parsers in `spec-docs.ts`. All are unit-tested.
2. **The Markdown subset** (new `src/shared/markdown-lite.ts`): `parseMarkdown(text)` gives a block tree whose blocks carry their source line ranges, so the highlight can mark the blocks that hold changed lines. Unit tests cover every construct, and they check that raw HTML, `<script>`, links, autolinks and images come out as text.
3. **Main: feature documents.** New `src/main/workflow/feature-docs.ts`:
   - `readFeatureDocs(env, root, feature)` reads PLAN.md, SPECS.md, tasks.md, SUBTASK.md, SUMMARY.md and build-ledger.md with the scanner's capped read and its symlink and regular-file checks. That code is factored out of `spec-folders.ts`, not copied.
   - The result gives each file's state, text and mtime, plus the detection.
   - A per-window watcher, `createFeatureDocsWatcher`, watches the selected feature's folder through `env.watch.watchDir`, debounces about 150 ms, re-reads, and pushes on the existing pattern.

   The new channels are:
   - `harness:feature-docs` (read: `{ projectId, feature }`, exact keys, sender check);
   - `harness:feature-docs-watch` (select what to watch, or clear it);
   - the push `harness:feature-docs-changed`;
   - `harness:story-source` (`{ projectId, sessionId }`). It returns the Story's text from the session's start line, or from the first user message. A ticket is read through the tracker service, and a file through the environment with the same cap.

   Every refusal is a fixed text. A project that is not connected returns `unreachable`, and the renderer keeps the last documents it had, marked read-only, or shows a clear empty state. No new `node:fs` import, so the env-boundary test still passes.
4. **Renderer.** New `src/renderer/workspace/DocumentsPane.tsx` (with `MarkdownView.tsx`, `TasksRows.tsx`, `DocReader.tsx` and `DocumentsPane.css`), placed under the stepper in `WorkspaceScreen.tsx`. It renders:
   - the tablist (role tablist and tab, `aria-selected`, roving tabindex, arrow keys, Home and End);
   - the tabpanel with the preview header, the body and the facts column;
   - the separator (`role="separator"`, `aria-orientation="horizontal"`, `aria-valuenow`, `aria-valuemin` and `aria-valuemax`, arrow keys);
   - Collapse (`aria-expanded`);
   - the amber pulse (once per change to amber; none under `prefers-reduced-motion`);
   - Copy (`navigator.clipboard.writeText`, as `ChatView.tsx` does, with a "Copied" status).

   The New feature item shows six dashed tabs. Tokens only.
5. **Tests.** Unit tests for the derivations, the parser, the diff and the main read and watch call (fake env). e2e tests:
   - (a) the pane and its tabs for the New item, a chat-only session and a feature;
   - (b) a write to SPECS.md shows the new text within 2 s;
   - (c) the highlight appears after a change;
   - (d) the auto-pick per stage and the kept user pick;
   - (e) collapse, and the separator's keys;
   - (f) the Ticket Copy through the clipboard;
   - (g) a 1440 by 900 screenshot for the design comparison.
6. **Docs:**
   - a CHANGELOG entry;
   - D57 in `docs/decisions.md`: the Markdown subset rendered as elements, the document read and watch through the environment, and the in-memory highlight baseline;
   - design-notes §6 "Built so far", §7 kept differences, and §11 closed;
   - workflow-engine.md "Document layer" and "Where the code is";
   - PRD F4 "Built so far";
   - CLAUDE.md item 5 (D57);
   - README.md if it lists features;
   - workflow.md if its documents line goes stale;
   - the phase 6 progress follow-ups.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The scanner already reads through the environment, with a 256 KiB cap and symlink checks | `src/main/workflow/spec-folders.ts` (`MAX_SPEC_FILE_BYTES`, `readCapped` and `inspect`) |
| The scanner reads only PLAN, SPECS, tasks and ledger texts; SUBTASK.md and SUMMARY.md need reading for the pane | `readSpecFolderAt`'s `wanted` set in `spec-folders.ts` |
| The lock watcher watches only `docs/specs/` and the lock's current feature, so the pane needs its own watch of the selected feature | `watchedDirs` in `src/main/workflow/spec-watch.ts` |
| The environment offers a directory watch | `watchDir(path, onEvent, onError)` in `src/main/env/types.ts:161` |
| `tasks.md` is parsed only into counts today; the rows need a new parser | `parseTasks` in `src/shared/spec-docs.ts:340` |
| The start line holds the way (ticket, file or paste) and its value | `StartLine` in `src/shared/start-flow.ts:72` |
| The tracker service can read one issue with a capped body | `MAX_BODY_CHARS`, `BODY_CUT_NOTE` and the ticket source's `read` in `src/main/tracker/service.ts` |
| No Markdown dependency exists, and the renderer copies with `navigator.clipboard` | `package.json` dependencies; `src/renderer/workspace/ChatView.tsx:76` |
| The design's pane values: header padding 12/24, bg `#111317`, a 210 px body and the facts column | `Feature documents` section of `docs/design/screens/Main.dc.html` and Flow1Start, Flow3–Flow6 |
| The height is remembered per user, and the small-screen default is open | `docs/design-notes.md` §5 "Resizing" and §11 |

## Risks

- **The 2 s latency on slower CI runners.** The watch fires within the debounce, and the e2e test waits on the text. Revealed by the CI matrix on Windows, macOS and Linux.
- **The taller main column** pushes the chat down, and existing e2e checks of the chat may need scrolling. Revealed by the existing e2e suite.
- **The in-house parser drifts from real Markdown** for odd inputs. It is limited to the template subset and falls back to paragraphs, and the unit tests cover the sdd templates verbatim.
- **Watch handles per window.** The watcher closes on project or feature change and on window close. Unit tests with a fake env check that it closes.

## Open questions

none
