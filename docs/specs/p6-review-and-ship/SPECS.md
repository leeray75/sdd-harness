---
status: approved
ticket:
---

# p6-review-and-ship: the review result, approve and push, and mark as done

## Problem

After a build (row 4, D59), the feature stops at `build-done`. The Next bar there says "Review the result" with no buttons, and at `closed` it shows a sentence with nothing to do. The ship step (D38: `approve-result` and `mark-done` in `src/main/workflow/ship.ts`) works through the human-only channel, but nothing in the Workspace calls it.

The review result itself has no data to show:
- no build step records a result per acceptance criterion;
- SUMMARY.md has no criteria table;
- the commit message can't be seen or edited before the commit;
- git returns no commit id to show after the commit.

These are design-notes §7 steps 6 and 7 (Flow5Done and Flow6Closed).

## Goals

- **G1:** The reviewer reports a result per acceptance criterion. The parser, the ledger and SUMMARY.md carry it, and the Report tab shows a pass row per criterion.
- **G2:** At `build-done`, the linked session shows the review result: four headline numbers and the commit message, which can be edited (D60).
- **G3:** The amber bar at `build-done` offers Approve and push (human-only, D3), Ask for changes (a change round through the live controller) and Not yet.
- **G4:** After approval, the bar follows design-notes §8 rule 4: Mark as done once the work is pushed, or Push again after a failed push.
- **G5:** The receipts "Approved the result" and "Marked as done" are saved, with the ship reply and the shipped summary (follow-ups and Copy ticket) under them. The bar at `closed` offers Copy ticket.

## Non-goals

- Start next feature and its summary carry-over, Open pull request, and the clicks-only walk (row 6).
- The full Build view and the Tasks panel's build states (phase 7).
- Choosing models, and the time and cost lines (phase 8).
- Publishing the child ticket to the tracker (v1.1, D8).
- A test count, a multi-line commit message, and keeping an edited message across a restart.

## Design

### 1. D60: the commit message the user approves

Add **D60** to `docs/decisions.md`. It amends D33 and D38:

- **The field:** the `approve-result` request may carry an optional `message`. It is the only feature action with a fourth key. `approve-spec`, `mark-done` and `edit-approved-spec` keep their exact three-key shape.
- **The checks:** main checks the message with `checkCommitMessage` in `src/shared/human-actions.ts`:
  - it is a string;
  - after trimming, it is 1 to 200 characters;
  - it holds no character below U+0020, no U+007F, and so no line break.

  A failed check refuses with a fixed reason that echoes nothing. `approveResult` runs the same check again before it uses the message.
- **The commit:** with a message, `approveResult` commits with the trimmed message verbatim. Without one, it commits with the formatted message, as today.
- **The proposed message:** what `approveResult` would write without a field. It is split out as `proposedCommitMessage(env, root, feature, commitFormat)` in `ship.ts` and shown to the user before the approval.
- **What is not kept:** the edited text lives only in the renderer until the click. A restart shows the proposed message again.
- **Why:**
  - The user approves exactly what is committed (D4, PRD F2), and one request carries the approval and the message, so nothing else can change it between the two.
  - The message goes to git as one argument with no shell (D38).
- **Alternatives not taken:**
  - saving the edit to a file in the feature folder (another write path, and a file in the commit);
  - letting the user edit only the summary after the ticket prefix.

### 2. Results per criterion: `src/agent/jobs/reviewer.ts`, `src/shared/build-reports.ts`, `src/shared/build-docs.ts`

- **The reviewer's prompt:** the output format gains a section after the summary:

  ```
  ### Acceptance criteria
  | AC | Result | Evidence |
  | --- | --- | --- |
  | AC1 | pass | <path:line or a short reason> |
  ```

  There is one row per AC of SPECS.md, and the result is `pass` or `fail`. "What to check" item 1 says to fill this table. A `fail` row does not by itself turn PASS into ISSUES: the findings decide the verdict, as now.
- **The parser:** `ReviewReport` gains `criteria: CriterionResult[]`, with `{ id: string; result: 'pass' | 'fail'; evidence: string }`. `parseReview` reads the table under `### Acceptance criteria`:
  - It keeps rows whose AC cell matches `AC\d+` and whose result is `pass` or `fail`, case-insensitive.
  - Evidence is capped at `TEXT_CAP`, and the rows at `LIST_CAP`.
  - A missing section or a malformed row gives no rows and does not fail the parse.
- **SUMMARY.md** (`renderSummary`):
  - **The Acceptance criteria section:** a table, `| AC | Result | Evidence |`, from the last review entry (round or change round) that has criteria. With none, it holds the line `not reported`.
  - **A new line,** `Findings: <a> fixed of <b>`, under `Review rounds:`.
    - `b` counts every finding in every review entry.
    - `a` counts the `ACCEPT` decisions recorded against them.
  - The rest of SUMMARY.md is unchanged, including the `## Git state` line D38 needs.
- **The ledger file** (`renderLedger`, `parseLedger`) is unchanged. The criteria reach SUMMARY.md through the controller's in-memory state.

### 3. Reading SUMMARY.md: `src/shared/spec-docs.ts`, `src/shared/documents-pane.ts`

- **`parseSummary(text: string | null): SummaryFile`** reads:
  - `outcome`;
  - `reviewRounds` (the number in `Review rounds:`);
  - `findings: { fixed, total } | null`;
  - `criteria: CriterionResult[] | null`, where null means the section says not reported or is missing;
  - `files`: the rows of the Files changed table, or null;
  - `gitState`: the line under `## Git state`;
  - `approved`: whether `gitState` holds `approved; committed and pushed`;
  - `runtimeChecks` and `openIssues`: the bullets of those two sections, without `none`.

  It never throws. A null or empty text gives every field empty or null.
- **`reviewHeadlines(summary)`** gives the four numbers as `{ label, value }`. A missing source gives `—`.
  - **criteria pass:** `n / m`, the passing rows out of all rows.
  - **files changed:** the number of files.
  - **review rounds:** the number of rounds.
  - **issues fixed:** `a / b`.
- **`criteriaRowsOf(summary, specsText)`** gives the Report tab's rows: the AC's number, its title and its result. The title is the AC's text in SPECS.md, cut at the first sentence end or 80 characters. An AC in the table that SPECS.md lacks keeps its id as its title.

### 4. Git and ship: `src/main/git/git.ts`, `src/main/env/`, `src/main/workflow/ship.ts`

- **`headCommit(root)`** in `git.ts`: `git rev-parse --short HEAD`, read-only, with the 30 s local timeout and the four failure codes. It returns the short id when it matches `^[0-9a-f]{4,40}$`, else `failed`. It is added to the `Git` interface and bound in the git part of every backend (local, WSL, SSH, container), the same way as `currentBranch`. The recording backend in `tests/support/recording-env.ts` gains it too.
- **`ShipOptions.message?: string`**, as in §1.
- **`readShipState(env, root, feature)`** returns `ShipState`:
  - `approved`: from SUMMARY's Git state line;
  - `pushed`: `true` when the branch has an upstream and is 0 ahead, `false` when it is ahead or has no upstream, and `null` when git fails;
  - `commit`: `headCommit`, or null;
  - `branch`: the current branch, or null;
  - `proposedMessage`: the message of §1, or null when the feature folder can't be read.

  It never throws, and a failure gives the null fields.

### 5. The channel and the calls: `src/shared/human-actions.ts`, `src/shared/build-run.ts`, `src/main/workflow/build-calls.ts`, `src/main/human/ship-handlers.ts`

- **`parseFeatureRequest`:**
  - accepts the sorted keys `action, feature, message, project` only when `action` is `approve-result`;
  - checks the message with `checkCommitMessage`;
  - returns `HumanActionRequest` with an optional `message`.

  The ship handlers pass `request.message` into `ShipOptions`.
- **`harness:build-changes`** (`parseBuildChangesRequest` in `build-run.ts`):
  - The sender is checked as for the other build calls, and the shape is exactly `project`, `feature` and `items`.
  - `items` is 1 to 20 strings, each 1 to 500 characters after trimming. A blank line given by the renderer is dropped before the send.
  - Refusals, with fixed texts in `BUILD_REASONS`:
    - the project is unreachable;
    - no build of this feature is live in the app, with the reason "Ask for changes needs the build from this session; it ended when the app closed";
    - the build is not done.
  - On success it runs the live controller's `requestChanges(items)` in the background and returns at once. It saves no receipt. The build card follows the change round from the ledger, as in D59.
- **The bridge and the preload** expose `buildChanges(request)` and pass `message` through `humanAction`.

### 6. Main: `src/main/index.ts`, `src/main/workflow/feature-docs.ts`, `src/main/workflow/feature-docs-calls.ts`, `src/shared/chat-sessions.ts`

- **The documents read** gains `ship: ShipState | null`. It is read only when the node is `build-done` or `closed`, and it is null otherwise.
- **The session lines** in `chat-sessions.ts`:
  - **A `build-finished` event,** with the text "Build finished". `onChange` saves it in the linked session once each time a live controller reaches `build-done`, so a change round that ends saves another.
  - **The `approved-result` receipt,** with the text "Approved the result" and the amber tone. The `approve-result` wrapper saves it when the handler returns ok, or when it refuses with `SHIP_REASONS.pushKept` (the commit exists).
  - **The `marked-done` receipt,** with the text "Marked as done" and the green tone. The `mark-done` wrapper saves it when the handler returns ok, or when it refuses with `pushKeptClose`.

  They are parsed like the existing events and receipts, and an unknown name is still dropped.

### 7. The Next bar: `src/shared/next-bar.ts`

The input gains `ship: ShipState | null` and `buildLive: boolean`. A reply being written still comes first (D59). Texts go in `NEXT_BAR_TEXTS`; a disabled button carries its reason.

| Node and state | Style | Sentence / explanation | Buttons |
| --- | --- | --- | --- |
| `build-done`, not approved | amber | "Approve the result to commit and push" / "Ask for changes sends your notes back for one more build and review." | **Approve and push** (gate), **Ask for changes** (disabled with the §5 reason when no build is live), **Not yet** |
| `build-done`, approved, `pushed` true | amber | "Committed and pushed. Mark the feature done" / "That closes the spec and unlocks the project for the next feature." | **Mark as done** (gate) |
| `build-done`, approved, `pushed` false or null | amber | "The push failed" / "The commit is kept. Push again to retry." | **Push again** (gate: `approve-result` again) |
| `closed` | green | "Shipped" / "Copy the child ticket to paste it into the tracker." | **Copy ticket** |
| `build-done`, a change round running | working | as D59's working rows | as D59 |

The actions are:
- **Approve and push** and **Push again** send `approve-result` from the click. Approve and push sends the card's current message; Push again sends none.
- **Mark as done** sends `mark-done`.
- **Ask for changes** opens the notes field in the review card and focuses it.
- **Not yet** focuses the message box.
- **Copy ticket** copies SUBTASK.md's text.

A refusal shows in the bar's alert line, as now.

### 8. The renderer: `src/renderer/workspace/`

- **`ReviewResultCard.tsx`** (and its CSS) is drawn under the last `build-finished` event while SUMMARY.md exists:
  - **The four numbers:** a list of four tiles, each with a value and a label.
  - **A sentence:** "The build is done and reviewed. The full report is in the Report tab. Nothing is committed yet. When you approve, the app commits with the message below and pushes the branch." Report is a button that selects the Report tab.
  - **The Commit row:** the message in mono, with **Edit**.
    - Edit swaps in a labelled one-line text input with **Save** and **Cancel**. Save keeps the edit for the Approve click and refuses an empty value with its reason.
    - The message comes from `ship.proposedMessage` until the user saves an edit.
  - **The notes field** (opened by Ask for changes): a labelled text area, one change per line, with **Send changes** and **Cancel**. Send calls `buildChanges` and closes the field when it is accepted. A refusal shows as an alert under it.

  After approval the card stays, read-only: the controls go, and the Commit row shows the committed message.
- **`ShipReply.tsx`** is drawn under the `approved-result` receipt, from the documents read's `ship`. Its lines are:
  - "Committed `<id>` · `<message>`";
  - "Pushed `<branch>`", or "The push failed; the commit is kept";
  - "Child ticket draft ready to copy".
- **`ShippedCard.tsx`** is drawn under the `marked-done` receipt. It shows:
  - "`<feature>` shipped";
  - the follow-ups, a list of SUMMARY's runtime checks and open issues, or "No follow-ups";
  - **Copy ticket**.
- **The Report tab** (`DocumentsPane`):
  - Above the Markdown body:
    - a one-line summary: "Built in n review rounds. a of m acceptance criteria pass. f files changed.";
    - the criteria rows from `criteriaRowsOf`: the number in mono, the title, and a `pass` or `fail` chip in the status tokens, with the text in words.
  - The facts column: Status ("Waiting for your approval", "Approved · push failed", "Committed and pushed" or "Shipped"), Branch, and Commit (the short id) once committed.
- **Tokens only,** real buttons and inputs, text for every status, and WCAG 2.2 AA. Focus moves to the field that opens, and back to its button on Cancel.

### 9. Tests

- **Unit tests:**
  - `parseReview` criteria: present, missing and malformed;
  - `renderSummary`: the table, `not reported` and the Findings line;
  - `parseSummary`, `reviewHeadlines` and `criteriaRowsOf`;
  - `checkCommitMessage` and `parseFeatureRequest`: a message accepted on approve-result, and refused on the other three actions, with a newline, a control character, empty, or over 200 characters;
  - `approveResult` with and without a message, and its re-check;
  - `headCommit` and `readShipState` with the recording backend;
  - `parseBuildChangesRequest` and the `build-changes` call;
  - the session lines;
  - the next-bar rows;
  - `env-boundary` still passes.
- **e2e,** `tests/e2e/review-ship.spec.ts`. A temp git repo with a local bare repository as origin, and the fake model server scripted for a clean build whose review has an AC table:
  - (a) The review card shows the four numbers, and the Report tab shows a row per criterion with pass.
  - (b) Edit the message, save it, and Approve and push. The repo's last commit has the edited message, origin has the branch, and the receipt and the ship reply show. The bar shows Mark as done.
  - (c) Mark as done. SPECS.md's status is `done`, the shipped card shows with its follow-ups, and Copy ticket puts SUBTASK.md's text on the clipboard. The bar is green with Copy ticket.
  - (d) Ask for changes, enter two lines and send. A change round runs and ends at `build-done` with a second "Build finished".
  - (e) With an origin that refuses the push, Approve and push shows "The push failed" with Push again.
  - (f) Not yet focuses the message box.
  - (g) Captures for (a), saved as `test-results/review-ship/review-result.png`, and (c), saved as `shipped.png`.

### 10. Docs (in the build, on the feature branch)

- `CHANGELOG.md`: an entry under `## [Unreleased]`.
- `docs/decisions.md`: D60 (§1), and a note under D38 pointing to it.
- `CLAUDE.md`: D1–D60, and the "Ship and close" pointer naming `readShipState`, `headCommit`, and the new renderer files.
- `docs/workflow-engine.md`:
  - "Ship and close": the message field, the ship read, and the receipts;
  - "Build loop": the criteria in the review report and SUMMARY.md;
  - "Next bar": the new rows.
- `docs/workflow.md`, where stale.
- `docs/design-notes.md`:
  - §6 "Next bar" and "Documents pane": built-so-far notes;
  - §7 steps 6 and 7: built-so-far notes;
  - kept differences from Flow5Done and Flow6Closed:
    - no "tests pass" number (review rounds instead);
    - no time or cost lines;
    - no View diff;
    - Files changed shown in the SUMMARY body, not as a list with line counts;
    - no Start next feature or Open pull request (row 6).
- `docs/PRD.md` F4 and `README.md`, where stale.
- `docs/phases/phase-06-progress.md`: the row 5 follow-ups, and D60 under Decisions added.

## Acceptance criteria

- **AC1:** The reviewer's prompt asks for the Acceptance criteria table. `parseReview` returns `criteria` from it, and a missing or malformed section parses with no rows. `renderSummary` writes the table from the last review that has one (or `not reported`) and the `Findings: a fixed of b` line. These are unit-tested.
- **AC2:** `parseSummary`, `reviewHeadlines` and `criteriaRowsOf` return the fields and values of Design §3, and they never throw. These are unit-tested.
- **AC3:** `approve-result` accepts an optional `message` that passes `checkCommitMessage`, and the commit uses it verbatim. Every other feature action refuses a fourth key, and a message with a line break, a control character, no text, or over 200 characters is refused with a fixed reason. With no message, the commit message is unchanged from D38. These are unit-tested, and D60 is in `docs/decisions.md`.
- **AC4:** `headCommit` is in the git part of every backend, and `readShipState` returns `approved`, `pushed`, `commit`, `branch` and `proposedMessage` as in Design §4 without throwing. Only `src/main/git/` runs git (`env-boundary` passes).
- **AC5:** `harness:build-changes` checks the sender and the exact shape, refuses with the fixed texts of Design §5, and runs `requestChanges` on the live controller in the background.
- **AC6:** At `build-done`, the linked session shows the "Build finished" event and the review card: the four numbers, the Report link, and the proposed commit message with Edit. The Report tab shows a row per criterion with its result in words, and the facts column of Design §8.
- **AC7:** The bar at `build-done` follows Design §7:
  - Approve and push (amber) commits with the card's message and pushes.
  - Ask for changes opens the notes field, and Send changes runs a change round.
  - Not yet focuses the message box.
  - After the push, only Mark as done shows. After a failed push, only Push again shows.
- **AC8:** Approve and push saves the "Approved the result" receipt with the ship reply. Mark as done closes the feature and saves the "Marked as done" receipt with the shipped card: the follow-ups and Copy ticket. The bar at `closed` is green with Copy ticket.
- **AC9:** The new renderer files use tokens only (no hex), real buttons and inputs, and text for every status, and meet WCAG 2.2 AA. The captures of Design §9 (g) are saved and compared by eye with Flow5Done and Flow6Closed, and the kept differences are written in design-notes §7.
- **AC10:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
- **AC11 (docs):** Every item in Design §10 is written on the feature branch: the CHANGELOG entry, D60, CLAUDE.md, workflow-engine.md, workflow.md, design-notes §6 and §7, PRD F4 and README.md where stale, and the progress file's follow-ups.

## Open questions

- None. The plan's decisions are recorded in `docs/specs/p6-review-and-ship/PLAN.md`.
