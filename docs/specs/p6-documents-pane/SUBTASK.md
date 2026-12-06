# Add the always-visible documents pane to the Workspace, with safe live previews of the feature's documents

**Parent:** none: no parent chosen
**Spec:** docs/specs/p6-documents-pane/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p6-documents-pane

## Context

The Workspace shows the feature's header and its chat, but not the feature's documents. The user has to open the files outside the app, and cannot tell which document waits on them or what changed.

This work adds a documents pane under the stepper:

- **six tabs:** Story, Plan, Spec, Tasks, Ticket and Report, each with a status;
- **a preview of the selected document,** rendered safely from Markdown as plain elements, beside a facts column, with an in-app reader for the full text;
- **live updates:** a change on disk shows within 2 seconds through a watch of the feature's folder in the project's environment, and the changed lines are highlighted;
- **the stage's document:** the pane picks it at each stage;
- **collapse and resize:** the pane collapses and resizes, and the height is remembered (D57).

## Required work

- T1 The Markdown subset.
- T2 The shared pane derivations.
- T3 Main reads, watch and story source.
- T4 The pane in the renderer.
- T5 The e2e tests and the design comparison.
- T6 The docs.
- T7 The full check.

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

## Out of scope

- The Next bar and its buttons: Approve spec, Ask for changes and Stop (`p6-next-bar`).
- Compare with plan, Comment on a line and View diff. They are left out, and design-notes §7 records it.
- The Tasks rows' build states (Now, Paused, Issue left, Proposed), the round a task finished in, and the reviewer's ticking (`p6-build-start`, phase 7). The Tasks panel's All / Open switch (phase 7, the Build view).
- Creating the child ticket in a tracker (v1.1, D8).
- Editing any document from the pane.

## Links

- Plan: docs/specs/p6-documents-pane/PLAN.md
- Spec and tasks: docs/specs/p6-documents-pane/SPECS.md, docs/specs/p6-documents-pane/tasks.md
