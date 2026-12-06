# Plan: p6-review-and-ship: the review result, approve and push, and mark as done

Ticket: (none: planned from a chat description, Phase 6 row 5)
Status: approved
Date: 2026-12-06

## Objective

After a build (row 4, D59), the feature stops at `build-done`. The Next bar shows "Review the result" with no buttons, and `closed` shows a sentence with nothing to do. The ship step (D38: `approve-result` and `mark-done`, `src/main/workflow/ship.ts`) already works through the human-only channel, but nothing in the Workspace calls it.

This row makes the user review the result and ship it from the Workspace (design-notes §7 steps 6 and 7; Flow5Done and Flow6Closed):

- **The review result:** four headline numbers, the Report tab with a pass row per acceptance criterion, and an editable commit message.
- **The amber bar at `build-done`:** Approve and push, Ask for changes, and Not yet.
- **After the push:** Mark as done.
- **The shipped state:** the receipts, a shipped summary with the follow-ups, and Copy ticket.

## Scope

- **In:**
  - **Results per acceptance criterion, from the reviewer.**
    - **The reviewer's report:** its output format gains an `### Acceptance criteria` section, a table with one row per AC of SPECS.md: AC id, `pass` or `fail`, and a short evidence line (`src/agent/jobs/reviewer.ts`).
    - **The parser:** `parseReview` (`src/shared/build-reports.ts`) reads the section into `criteria: { id, result, evidence }[]`. The section is optional: a report without it parses as before, with an empty list. Rows are capped like the other lists.
    - **The record:** the ledger keeps the criteria of each review, and `renderSummary` (`src/shared/build-docs.ts`) replaces the "The reviewer checked the acceptance criteria…" sentence with a table from the last review that has one (`| AC | Result | Evidence |`). With none, it writes "not reported".
  - **The four headline numbers,** computed by a pure function from the ledger and `changes.md`:
    - **criteria pass:** passing rows out of all rows in the last table, `n / m`;
    - **files changed:** the rows of `changes.md`;
    - **review rounds:** the review rounds the build ran;
    - **issues fixed:** accepted findings out of all findings.

    A number with no source shows "—" with its label. "Tests pass" from the design is a kept difference: nothing records a test count.
  - **The Report tab:**
    - the AC table, drawn as rows: the number, the criterion's title from SPECS.md, and a `pass` or `fail` chip;
    - the facts column: status ("Waiting for your approval", "Approved · not pushed", "Shipped"), the branch, and the commit id once committed.
  - **The review result card:** a saved chat line, `build-finished`, written when the build ends and drawn live (as in D59). It shows:
    - the four numbers;
    - a sentence that names the Report tab and says nothing is committed yet;
    - the commit message with **Edit**.

    Edit turns the message into a one-line text field with Save and Cancel; it is kept only in the renderer.
  - **The proposed commit message:** the message `approve-result` would write (D38: the format, the ticket and SUBTASK's heading). It comes back in the documents read as `ship.proposedMessage`, so the card shows what will be committed.
  - **The edited commit message (D60):**
    - The `approve-result` request gains an optional `message` field, accepted only on that action. Main checks it: one line, 1 to 200 characters after trimming, and no control characters.
    - When the field is set, `approveResult` commits with it verbatim instead of the formatted one.
    - The other three feature actions keep their exact three-key shape.
  - **The amber bar at `build-done`, before approval:**
    - **Approve and push** (amber) sends `approve-result` with the card's current message from the click (D3, D33).
    - **Ask for changes** opens a notes field in the review card: a text area, one change per line, with Send changes and Cancel. Send changes calls a new `harness:build-changes` call (sender check, exact shape: project, feature and items, 1 to 20 non-empty lines of at most 500 characters each). The call runs the live controller's `requestChanges(items)` in the background. A change round is a `user` event (D34) and needs no gesture. With no live controller (after a restart), the button is disabled with a fixed reason.
    - **Not yet** focuses the message box. Nothing else changes.
  - **After approval:** a new ship read gives the documents read a `ship` field:
    - `approval`: SUMMARY's Git state line, either not approved or approved;
    - `pushed`: whether the branch is up to date with its upstream, from git's `aheadOfUpstream` through the environment;
    - the commit id: a new `headCommit` in `src/main/git/git.ts`, `rev-parse --short HEAD`, read-only.

    The bar then shows one of two states:
    - **approved and pushed:** green "Committed and pushed" with **Mark as done** (amber; sends `mark-done` from the click);
    - **approved, push failed:** amber "The push failed" with **Push again**, which sends `approve-result` again (D38 retries only the push).

    So the buttons appear only in the order of design-notes §8 rule 4.
  - **The receipts:**
    - **Approved the result:** saved when `approve-result` succeeds. The reply under it says "Committed `<id>` · `<message>`", "Pushed `<branch>`" and "Child ticket draft ready to copy", or the push failure's fixed reason.
    - **Marked as done:** saved when `mark-done` succeeds, with the shipped summary card under it. The card shows:
      - "`<feature>` shipped";
      - the follow-ups: SUMMARY's "Needs a runtime check" items and "Open issues", or "No follow-ups";
      - **Copy ticket**, which copies SUBTASK.md's text.
  - **The bar at `closed`:** green, "Shipped." with **Copy ticket**. Start next feature and Open pull request are row 6.
  - **Docs:** the CHANGELOG, D60 in decisions.md, CLAUDE.md (D1–D60 and the new files), workflow-engine.md ("Ship and close" and "Build loop"), workflow.md where stale, design-notes §6 and §7 with the kept differences, the PRD F4 where stale, and the progress file's follow-ups.

- **Out:**
  - Start next feature and its summary carry-over, Open pull request, and the clicks-only walk (row 6).
  - The full Build view and the Tasks panel's build states (phase 7).
  - Choosing models, and the time and cost lines (phase 8).
  - Publishing the child ticket to the tracker (v1.1, D8).
  - A test count, a multi-line commit message, and keeping an edited message across a restart.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Source of the per-criterion results | The reviewer reports an Acceptance criteria table each round; the parser, ledger and SUMMARY carry it | List SPECS.md's criteria with no result; leave the rows to phase 7 |
| The four headline numbers | Criteria pass, files changed, review rounds, issues fixed; "tests pass" is a kept difference | A writer-reported test count (the writer's own word, not a run) |
| How the edited message reaches the commit (D60) | An optional `message` field on the `approve-result` request, checked in main | Saved to a file in the feature folder; only the summary part editable |
| Where the change notes are written | A notes field in the review card, one change per line | The next message in the message box; a modal dialog |
| Not yet | Focuses the message box (as Not now in D59) | (default) |
| A failed push | Amber "The push failed" with Push again (approve-result retry) | (default, D38) |
| Follow-ups in the shipped summary | SUMMARY's "Needs a runtime check" and "Open issues" | (default) |
| The review and shipped cards | Saved chat lines drawn live (as in D59) | (default) |
| Feature slug, repo, branch | `p6-review-and-ship`, sdd-harness, `feature/p6-review-and-ship` from `main` | (from the phase brief) |

## Approach

The work goes in this order:

1. **Engine and reports.**
   - `parseReview` gains `criteria`, and the reviewer's prompt gains the section.
   - The ledger's review entries keep the criteria, and `renderSummary` writes the table.
   - A pure `reviewHeadlines(state, changesText)` in `src/shared/build-docs.ts` computes the four numbers.
   - Unit tests.
2. **Git and ship.**
   - `headCommit` in `git.ts`, bound in the environment's git part for every backend (local, WSL, SSH, container).
   - `proposedCommitMessage` is split out of `approveInner`, and `approveResult` takes an optional message.
   - Unit tests, including `env-boundary`.
3. **The channel.**
   - `parseFeatureRequest` (`src/shared/human-actions.ts`) accepts the optional `message` on `approve-result` only, with the D60 checks and fixed reasons.
   - The ship handlers pass it through.
   - `bridge.ts` and the preload carry it.
   - Unit tests.
4. **Main.**
   - The ship read and the documents read's `ship` field (`feature-docs.ts`, `feature-docs-calls.ts`).
   - The `harness:build-changes` call in `src/main/workflow/build-calls.ts`.
   - The session lines `build-finished`, `approved-result` and `marked-done`, saved by the wrappers around the two handlers and by the controller's end (`src/shared/chat-sessions.ts`, `src/main/index.ts`).
   - Unit tests.
5. **The Next bar.** In `src/shared/next-bar.ts`, the `build-done` rows (before approval, approved and pushed, push failed) and the `closed` row, with their texts, actions and disabled reasons. Unit tests.
6. **The renderer.**
   - `ReviewResultCard` (the numbers, the message with Edit, the notes field) and `ShippedCard` (the summary, the follow-ups, Copy ticket).
   - The Report tab's AC rows and facts in `DocumentsPane`.
   - The wiring in `NextBar.tsx`, `WorkspaceScreen.tsx` and `ChatView.tsx`.
   - Tokens only.
7. **e2e** (`tests/e2e/review-ship.spec.ts`), with the fake model server scripted for a clean build whose review has an AC table, on a temp git repo with a local bare remote:
   - (a) the review card, its numbers and the Report rows;
   - (b) edit the message, then Approve and push: the commit has the edited message, and the receipt and Mark as done show;
   - (c) Mark as done: SPECS is `done`, the shipped card and Copy ticket show;
   - (d) Ask for changes runs a change round and comes back to `build-done`;
   - (e) a failed push shows Push again;
   - (f) Not yet focuses the message box;
   - (g) captures compared with Flow5Done and Flow6Closed.
8. **Docs** and the full check.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The ship step works and is registered on the human-only channel | `src/main/workflow/ship.ts` (`approveResult`, `markDone`); `src/main/index.ts:847-855`, `:979-980` |
| `approve-result` builds the message itself, and its request has exactly three keys | `ship.ts` `approveInner` (`formatCommitMessage`); `src/shared/human-actions.ts` `parseFeatureRequest` |
| A second approval retries only the push | `ship.ts` (`APPROVED_MARK` branch); D38 |
| git returns no commit id today | `src/main/git/git.ts:82-96` (no rev-parse) |
| No build step records a result per criterion, and SUMMARY has no AC table | `src/agent/jobs/reviewer.ts` output format; `src/shared/build-reports.ts` `ReviewReport`; `build-docs.ts:250-252` |
| No report records a test count | `ImplementationReport` and `ReviewReport` in `build-reports.ts` |
| The controller has `requestChanges` at `build-done`, a `user` round | `src/main/workflow/build-loop.ts:449-478` |
| The bar shows no buttons at `build-done` and `closed` | `src/shared/next-bar.ts:366-369` |
| The Report tab reads SUMMARY.md | `src/shared/documents-pane.ts:55` |
| SUMMARY has the Git state line that ship needs | `build-docs.ts:279-281` |
| The designs' content | `docs/design/screens/Flow5Done.dc.html`, `Flow6Closed.dc.html` |

## Risks

- **The reviewer may omit the AC table, or name criteria loosely.** The parser accepts the AC ids and keeps a row it can't match with its text. The report then shows "not reported", and the criteria number shows "—". The unit tests cover a missing and a malformed section.
- **Changing the D33 request shape widens a security boundary.** Only `approve-result` accepts the extra key; every other action keeps its exact shape. The text is checked in main and goes to git as one argument with no shell (D38). The unit tests refuse a message on the other actions and a message with a newline or a control character.
- **"Pushed" needs a git read on each documents read.** The read runs only at `build-done` and `closed`, and it fails closed: an unknown state shows as not pushed, so Mark as done stays hidden.
- **The e2e needs a real git repo with a remote.** A local bare repository serves as origin, so no network is used. The headless walk already commits and pushes this way, so its setup is the model.
- **Copy ticket's clipboard read-back fails on this machine** (known). It is confirmed on CI, as in row 4.

## Open questions

- (none)
