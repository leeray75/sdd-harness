# Plan: Start next feature, Open pull request and the clicks-only walk

Ticket: none (vibe planning; Phase 6 row 6, the last)
Status: approved
Date: 2026-12-06

## Objective

Finish the Workspace flow (F4). At `closed`, the shipped card and the green bar offer **Start next feature**, which starts a fresh session carrying a short summary of the shipped feature and dropping the rest of its context, and **Open pull request**, which opens GitHub's new pull request page for the pushed branch. One clicks-only e2e walk proves a feature runs from New feature to the next feature with no typed command beyond the idea itself. Main and Flow3–Flow6 are compared with captures from that walk. The three follow-ups left by row 5 are fixed. The by-eye checks no build can run go into a checklist for the user.

## Scope

- **In:**
  - **The summary**: Start next feature, and the summary it carries (built by main from the closed feature's files).
  - **The new session**: the carried-summary card, and the summary as background in the planner's first prompt.
  - **Open pull request**: the call that builds and checks the URL, and the new decision D61.
  - **The bar and the card**: the closed bar's three buttons in the design's order, and the shipped card's "Pull request ready to open" line and buttons.
  - **The three row 5 fixes**:
    - a failed build shows only "The build could not finish";
    - Push again does not save a second "Approved the result";
    - Copy ticket catches a clipboard error.
  - **The walk**: `tests/e2e/full-walk.spec.ts`, the clicks-only walk.
  - **The design check**: 1440 by 900 captures at the Main and Flow3–Flow6 moments, small gaps fixed, bigger ones written down as kept differences.
  - **The checklist**: `docs/phases/phase-06-checks.md`, the manual checks for the user.
  - **The docs** (CHANGELOG, D61, CLAUDE.md, workflow-engine.md, design-notes §6 and §7, PRD F4, workflow.md, the phase doc and the progress file's follow-ups).
- **Out:**
  - creating the pull request through the GitHub API (D38 has no git-host API);
  - a model-written summary;
  - the full Build view (phase 7);
  - models, the time and cost lines on the shipped card, and "Session total" (phase 8);
  - publishing the child ticket (v1.1, D8);
  - pull requests on hosts other than GitHub.
  - **Left to the user's checklist, not run in the build:**
    - real-model runs;
    - a real paste;
    - a real hosted push;
    - the pane on remote backends;
    - a screen-reader check.
  - **After the close, not in the build:** the phase summary and the roadmap update.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, repo, branch | `p6-next-feature-and-walk`, sdd-harness, base `main`, branch `feature/p6-next-feature-and-walk` | none (the phase's row name) |
| How the summary is built | From the files: main reads the closed feature's SUMMARY.md and SPECS.md and writes the name, the goal, the commit and branch, the criteria result and the follow-ups, capped at about 1,500 characters. No model call. The old chat, its steps, the spec text, the tasks and the review ledger are dropped. | Written by the model at close (costs a call, varies per run, needs a model to start) |
| What Start next feature opens | The New feature start screen for a fresh chat-only session, with the carried summary shown as a card. Every way in (ticket, file, paste, describe) gives the planner the summary as background in its first prompt. | The planner right away with the summary (skips the ticket and import choices) |
| Open pull request | Main builds GitHub's new pull request URL for the pushed branch from the project's repository and opens it with `openExternal`, checked like the ticket chip (D56). It is disabled with a fixed reason when the repository is not on GitHub or nothing was pushed. This is new decision D61. | Create the PR with the API and the stored token (amends D38 and D54); leave it out as a kept difference |
| Row 5 follow-ups | Fix all three: a failed build saves no "Build finished"; Push again saves no second "Approved the result"; Copy ticket catches a clipboard error with a fixed reason | Only the copy catch; leave all three to phase 7 |
| The walk | One e2e that uses clicks only: New feature → Describe → the planner's question cards → Approve plan → Approve spec → Start build → the review card → Approve and push → Mark as done → Open pull request (URL captured) → Start next feature (summary card shown). Fake model server, temp git repo, local bare origin. | Stop at Mark as done, with separate smaller tests |
| Design check | Captures at 1440 by 900 at each design's moment, compared by eye; small differences (tokens, spacing, copy) fixed; bigger ones written in design-notes §7 as kept differences | Captures and notes only, no UI changes |
| Manual by-eye checks | A checklist `docs/phases/phase-06-checks.md` with steps and what to look for, which the user runs after the merge; results go in the phase summary, and failures become follow-ups | Carry them to phase 9 as follow-ups |

## Approach

1. **The summary (main and shared).**
   - A pure `carrySummaryOf` in a new `src/shared/next-feature.ts` builds the text from `parseSummary` (`src/shared/spec-docs.ts`) and the spec's goal. It caps the text and never throws.
   - Main reads the two files through the project's environment (D41). The renderer names only the closed feature; it never sends summary text.
   - Main refuses with fixed reasons when:
     - the feature is not closed;
     - its files are missing;
     - the project is unreachable or read-only.
2. **The new session.**
   - The start request (`src/shared/start-flow.ts`, `parseStartRequest`) and the Describe send (`src/main/sessions/store.ts`) take an optional `carry: <feature>`.
   - The new session gets a `carry` line after its header, `{"kind":"carry","from","summary","at"}`, parsed in `src/shared/chat-sessions.ts`. The planner's first prompt is the way's prompt with the summary prepended as background, framed as data (`startPromptOf` and the Describe path in `src/main/chat/runs.ts`).
   - The renderer shows a "Carried from <feature>" card above the start screen and in the session. The start screen gets the carry from Start next feature (`StartScreen.tsx` and `WorkspaceScreen.tsx`).
3. **Open pull request (D61).**
   - The URL is `https://github.com/<owner>/<repo>/pull/new/<branch>`. The repository comes from the project's GitHub repository (`repoOf`, as for the ticket chip). The branch comes from `readShipState` (`src/main/workflow/ship.ts`), only when the push succeeded, with each path segment encoded.
   - A new call, next to `openTicket` in `src/main/tracker/calls.ts` or a sibling, checks the sender and the shape, builds and checks the URL in main, and opens it with `deps.openExternal`. A refusal is a fixed reason.
4. **The bar and the card.**
   - In `src/shared/next-bar.ts`, the `closed` row's sentence and explanation become the design's: "Shipped. Start the next feature?" and "Starts fresh with a short summary of this one." The buttons are, in order, Start next feature (primary), Open pull request and Copy ticket, each with its disabled reason.
   - `ShippedCard.tsx` gains the "Pull request ready to open from <branch>" line and the carry-over sentence.
5. **The row 5 fixes.**
   - `src/main/workflow/build-calls.ts` saves `build-finished` only when the build did not fail.
   - `src/main/index.ts` saves `approved-result` only on the first approval, not on Push again: it checks whether the session already holds the receipt since the last build-finished.
   - `copyTicketNow` in `WorkspaceScreen.tsx` catches a rejected `clipboard.writeText` and returns a fixed reason.
6. **The walk and the captures.**
   - `tests/e2e/full-walk.spec.ts` is scripted on the fake model server, with fixtures in `tests/fixtures/chat/`.
   - It saves captures to `test-results/full-walk/` and catches `openExternal` through the existing test hook used for the ticket chip.
   - The build compares the captures with Main, Flow3Approved, Flow4Building, Flow5Done and Flow6Closed, fixes the small gaps and writes the rest in design-notes §7.
7. **The docs and the checklist.**
   - The CHANGELOG, D61 in `docs/decisions.md`, CLAUDE.md, workflow-engine.md, design-notes §6 and §7 (removing the row 5 "No Start next feature and no Open pull request" kept difference), PRD F4's "Built so far" and acceptance, workflow.md where stale, the phase doc, and the progress file's follow-ups.
   - `docs/phases/phase-06-checks.md` gets the manual checks gathered from rows 1–5's "Not checked by eye" notes.

Order: the row 5 fixes first (small, independent), then the summary, the session, Open pull request, the bar and the card, the walk with the captures, and the docs, then the full check.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The design's closed bar and shipped card | `docs/design/screens/Flow6Closed.dc.html`: "Shipped. Start the next feature?", "Starts fresh with a short summary of this one.", buttons Start next feature, Open pull request, Copy ticket; card line "Pull request ready to open from feat/…" |
| The closed bar has only Copy ticket today | `src/shared/next-bar.ts:173-176` (`shipped`), and design-notes §7 line 278 |
| A browser open already exists and is checked in main | `src/main/tracker/calls.ts:30-31,165` (`openExternal`, D56), wired at `src/main/index.ts:948` |
| A start creates a chat-only session with a start line and a first prompt | `src/shared/start-flow.ts` (`StartRequest`, `StartLine`, `startPromptOf`), `src/main/sessions/store.ts:146,676-681` (`createStartedSession`) |
| The ship read gives the branch and the push state | `src/main/workflow/ship.ts` (`readShipState`, D60) |
| The build-finished line is saved on every arrival at build-done | `src/main/workflow/build-calls.ts:156-175` |
| The approved-result receipt is saved on ok and on a kept push | `src/main/index.ts:1008-1009` |
| `copyTicketNow` has no catch | `src/renderer/workspace/WorkspaceScreen.tsx:857` |
| SUMMARY.md is parsed into numbers and follow-ups | `parseSummary` in `src/shared/spec-docs.ts` (D60) |
| The e2e suite has a fake model server and review and ship fixtures to build on | `tests/e2e/review-ship.spec.ts`, `tests/fixtures/chat/review-*.sse` |

## Risks

- **The walk can be long and flaky on CI runners**, whose windows are shorter (rows 2 and 3 hit this with the pane's height). Open the pane explicitly in the walk, and keep the window-size checks conditional as next-bar (h) does.
- **Skipping the second "Approved the result" receipt needs the session's history**, so it could misjudge a second approval after Ask for changes. Its unit test covers approve, a failed push, Push again, then Ask for changes and approve again.
- **The carried summary comes from files the agents wrote.** It goes to the planner as framed background data, not as instructions, and it is capped.
- **Fixing design gaps can spread.** Fix only token, spacing and copy differences. Anything structural is written down as a kept difference.

## Open questions

- none
