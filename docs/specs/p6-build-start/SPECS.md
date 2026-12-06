---
status: approved
ticket:
---

# p6-build-start: the build loop wired into the app

## Problem

The build controller (D37, `src/main/workflow/build-loop.ts`) is written and unit-tested, but nothing in the app creates one: `buildControllers` in `src/main/index.ts` stays empty. After the spec is approved, the Next bar says "Start the build" with no button, and nothing can start, follow, pause or resume a build from the Workspace (design-notes §7 steps 4 and 5; Flow3Approved, Flow4Building).

## Goals

- **G1:** Start build on the Next bar creates and runs the feature's build controller in main (D39), with the dev spike model for both jobs, and Not now focuses the message box.
- **G2:** At `spec-approved` the linked session shows the "Who does what" card. While building, it shows the "Started the build" receipt with a live build card under it, and the Tasks tab ticks off as the writer ticks `tasks.md`.
- **G3:** The working bar has See every step (the ledger in the Open full reader) and Pause, which pauses after the current step (D59).
- **G4:** At a pause, the choice cards and the bar's buttons answer it: Revise the spec (the planner revises it and the re-approval resumes the build with Mode 3), Continue, and Stop.
- **G5:** A build cut off by a restart shows as interrupted, with Start build to begin again.

## Non-goals

- The review result, Approve and push, Ask for changes after the build, Not yet and Mark as done (row 5).
- Start next feature (row 6).
- The full Build view and the Tasks panel's build states: Now, Paused, Issue left, Proposed, and the All / Open switch (phase 7).
- The round-limit choice: the controller ends with "Open issues remain", as now.
- Choosing models: Change is disabled until phase 8.
- Answers about the build in the chat, from the changes and review notes.
- A true resume after a restart: the in-memory histories are lost, so a new build starts at Mode 1.
- Stopping a running step at once: Pause waits for the step, then Stop ends the build.

## Design

### 1. D59: the build in the app

The decision text, written to `docs/decisions.md`:

> **D59 (p6-build-start): the build runs from the Workspace.** Start build, Pause, and the paused choices (Continue, Revise, Stop) are `user` events (D34), each with its own main call that checks the sender and the exact request shape. They are not human-only actions. The controller runs in the main process (D39) with the app's runner (`createAppJobRunner`), and both jobs use the chat model until phase 8. A new `PAUSE` event (kind `user`) moves `implementing` or `reviewing` to `paused`. The pause takes effect after the current job step, and the ledger's `paused by:` line names a user pause or a spec problem. Revise sends the human-only `edit-approved-spec` from the same click, so the planner can revise the spec. The approval after a revision resumes the build through the `approve-spec` handler. A build is live only while its controller is in memory. After a restart, a ledger left in `running` or `paused-for-revision` is interrupted, and a new build starts at Mode 1 and writes a fresh ledger.

### 2. Engine and ledger: `src/shared/workflow.ts`, `src/shared/build-docs.ts`, `src/shared/spec-docs.ts`, `src/shared/spec-detect.ts`

- **The workflow table:**
  - add `PAUSE` to `EVENT_IDS`, with `implementing: { PAUSE: 'paused' }` and `reviewing: { PAUSE: 'paused' }`, and `PAUSE: 'user'` in the event kinds;
  - the from-`paused` transitions are unchanged: `CONTINUE` goes to `implementing`, `REVISE` to `spec-changed`, `STOP_BUILD` to `build-done`;
  - the workflow tests cover the new edges and that no other node takes `PAUSE`.
- **`BuildState`** gets `pausedBy: 'you' | 'spec problem' | ''` (`''` when not paused), and `renderLedger` writes `paused by: <value>` after the `phase:` line. `renderSummary` is unchanged.
- **`parseLedger`** in `spec-docs.ts` also reads the following. A malformed value goes to `problems` and is read as absent, as today:
  - `limit`: the `of <m>` of `current round:`;
  - `pausedBy`;
  - `rounds`: one item per `## Revision <r>, round <n> (<verdict>)` heading, in order, with revision, round and verdict;
  - `outcome`: the `Outcome:` of the ledger, when `renderLedger` writes one (if it doesn't, read it from SUMMARY.md's `Outcome:` line through the documents read).
- **The detection** in `spec-detect.ts` passes `pausedBy` through, so the feature's detection names the kind of pause. The node rules are unchanged.

### 3. The controller: `src/main/workflow/build-loop.ts`

- **New options:**
  - `onChange?: () => void`, called after every ledger write, after the summary, and after every node change;
  - `maxRevisions` is fixed at 2 (`MAX_REVISIONS`).
- **New methods:**
  - `pause(): { ok: true } | { ok: false; reason }`: legal only while a step runs at `implementing` or `reviewing`, and refused while a pause is already requested. It sets a flag. `drive()` checks the flag before each next stage: it raises `PAUSE`, sets `state: paused-for-revision` and `pausedBy: you`, keeps the stage, writes the ledger, and returns `{ kind: 'paused', problem: null }`. Change the type to `problem: SpecProblem | null`.
  - `pausedBy(): 'you' | 'spec problem' | null`.
  - `awaitingRevision(): boolean`: true at `spec-changed` with `resumeOnApprove`.
  - `revisionsLeft(): number`: `MAX_REVISIONS` minus the revisions made.
  - `isLive(): boolean`: true until the node is `build-done`.
- **`resume`:**
  - At a user pause, `continue` raises `CONTINUE` and runs the kept stage. When that stage is a review, `IMPLEMENTED` is raised first, so the node is `reviewing` again.
  - At a user pause, `revise` is refused with "There is no spec problem to revise".
  - `stop` ends the build as "Stopped by the user", with no open issue recorded for a user pause.
  - At a spec-problem pause, `revise` is refused with "The spec has been revised twice, which is the limit" when no revisions are left.
  - `pausedBy` is cleared on continue, revise and stop.
- **`requestEdit`** also returns ok while `awaitingRevision()` is true, without raising an event (the node is already `spec-changed`).
- **Unit tests** in `tests/unit/build-loop.test.ts` with the scripted runner:
  - a pause in the writer step and in the review step, then continue (the ledger and nodes in order);
  - a pause then stop;
  - pause refused when idle, or when already requested;
  - the revise cap;
  - `requestEdit` while awaiting a revision;
  - `onChange` called at each ledger write.

### 4. Main: `src/main/workflow/build-calls.ts` (new), `src/main/index.ts`, `src/shared/bridge.ts`, `src/preload/index.ts`

- **The calls,** each a `user` event (D59) that checks `isTrustedSender` and an exact request shape. The parsers are in `src/shared/build-run.ts` (new): `parseBuildStartRequest`, `parseBuildPauseRequest` and `parseBuildResumeRequest`.
  - **`harness:build-start` `{ project, feature }`:**
    - **Refusals,** in order, with fixed texts in `BUILD_REASONS`: project unknown; project unreachable (the read-only text); no model; a live build for the feature ("A build is already running for this feature"); spec not approved, or controller creation refused (its reason).
    - **On success:**
      1. When the ledger was interrupted (§6), save a `build-interrupted` event line in the linked session.
      2. Create the controller with `createBuildController`: the project's env, root and round limit from `buildOptionsFor`, `models: { writer: chatModel.model, reviewer: chatModel.model }`, and a runner from `createAppJobRunner` with the chat model, the project's live supplier (as the chat run builds it) and the main log as the rule logger.
      3. Store it in `buildControllers`.
      4. Save a `started-build` receipt in the linked session.
      5. Run `start()` without awaiting it.
      6. Return `{ ok: true }`.
    - The background outcome is logged in one fixed line. A `failed` outcome is also saved as an event line `build-failed` in the linked session.
  - **`harness:build-pause` `{ project, feature }`:** calls `pause()`. Refused with "No build is running for this feature" when there is no live controller, or with the controller's reason.
  - **`harness:build-resume` `{ project, feature, choice }`** (choice `continue`, `revise` or `stop`): calls `resume(choice)` in the background after a synchronous check that the node is `paused`, and returns at once. `revise` returns after the transition, before any planner run.
  - **`harness:build-state` `{ project, feature }`:** returns `{ live, pausedBy, revisionsLeft, pauseRequested }` for the window. A feature with no controller gives `{ live: false, pausedBy: null, revisionsLeft: 2, pauseRequested: false }`.
- **`onChange` of each controller:** invalidates the project's overview, so the node shows, and pushes `EVENT_CHANNELS.buildChanged` `{ project, feature }` to the window.
- **The `approve-spec` wrapper:** after a successful approval, when the feature's controller is awaiting a revision, it calls `approved()` without awaiting it. The amber receipt is saved as today.
- **The `edit-approved-spec` wrapper:** after a successful edit, when the feature's controller is awaiting a revision, it starts a planner run in the linked session with `specRevisePrompt(feature, problem)`. The run uses the same path as `ChatRuns.approvePlan`: a `ChatRuns.revise(project, session, feature, problem)` method. `specRevisePrompt` is in `src/shared/chat-sessions.ts`: fixed text with the slug and the problem quoted as data. It tells the planner to ask the user to settle each choice in the problem, one question at a time, then edit `SPECS.md` (recording each decision under Open questions with the date and "revision N") and `tasks.md` (untick the tasks the change touches, each with a "revised in revision N" note, and add new tasks as needed), and to say when the spec is ready to approve.
- **The boundary:** `build-calls.ts` imports no `node:fs`, `node:fs/promises` or `node:child_process` (D41; `tests/unit/env-boundary.test.ts`).
- **The model state:** the model state call gives the model name, so the "Who does what" card can show it (add `model: string | null` if absent).

### 5. Session lines and the documents read: `src/shared/chat-sessions.ts`, `src/main/workflow/feature-docs.ts`, `src/main/workflow/feature-docs-calls.ts`

- **A new receipt key `started-build`** in `RECEIPT_TEXTS`: "Started the build", blue tone. Add `blue` to the tone type if needed. It is parsed by the existing `parseReceiptLine`.
- **New event-line events `build-interrupted` and `build-failed`,** with fixed texts:
  - "The build stopped when the app closed";
  - "The build could not finish. Its report is in the Report tab."
- **The feature-docs result** gets a `build` field, read with the ledger it already reads:
  - `ledger`: the parsed ledger, including the rounds and `pausedBy`;
  - `ledgerText`: the ledger text, capped like the other documents, for See every step;
  - `tasks`: `{ checked, open }`;
  - `live`: from `buildControllers` through a dependency `buildLive(projectId, feature)`.

  The feature watch already pushes on any file change in the folder, including the ledger. Main also pushes the documents read again on `buildChanged`, so `live` follows the controller.
- **Interrupted:** `ledger.state` is `running` or `paused-for-revision`, `live` is false, and the lock is `approved`. A `paused-for-revision` with `resumeOnApprove` and the lock `changed` is a revision in progress, not interrupted.

### 6. The Next bar: `src/shared/next-bar.ts`

- **`NextBarAction`** adds `start-build`, `not-now`, `see-every-step`, `pause`, `continue`, `revise` and `stop-build`.
- **`NextBarInput`** adds:
  - `build: { live: boolean; interrupted: boolean; pausedBy: 'you' | 'spec problem' | null; pauseRequested: boolean; revisionsLeft: number; round: number | null; limit: number | null } | null`.
- **Bars,** after the reply-being-written rule, which still comes first:

  | Node and build | Style | Sentence | Explanation | Buttons |
  | --- | --- | --- | --- | --- |
  | `spec-approved` | blue | Start the build | Up to 3 review rounds. You approve the result before anything is committed. (the limit from the input when known) | Start build (primary), Not now (ghost) |
  | `implementing` or `reviewing`, interrupted | amber | The build stopped when the app closed | Start it again; it begins from the first step, on the code as it is. | Start build (primary) |
  | `implementing` or `reviewing`, live | working | Building · review round n of m (when round and limit are known, else "Building") | Keep chatting; you'll be notified when it needs you. | See every step (secondary), Pause (ghost) |
  | `paused`, interrupted | amber | as the interrupted row above | | Start build (primary) |
  | `paused`, paused by you | amber | The build is paused | It stopped after the last step. Continue, or stop the build. | Continue (primary), Stop the build (ghost) |
  | `paused`, spec problem | amber | The build is paused on a spec problem | Choose in the chat: revise the spec, continue, or stop. | Revise the spec (primary), Continue as a deviation (secondary), Stop the build (ghost) |
  | `spec-changed` | amber | unchanged | unchanged | Approve spec (gate), as today |

- **Disabled reasons,** checked in order:
  - read-only, then no model (Start build only), then the build's own reasons;
  - Pause while a pause is requested: "Pausing after this step";
  - Revise with no revisions left: "The spec has been revised twice, which is the limit".
  - See every step, Not now, Continue and Stop are never disabled except read-only.
- **The parsers of the three requests** are in `src/shared/build-run.ts` (§4).
- **Unit tests** cover every row, each reason, and the order.

### 7. The renderer: `src/renderer/workspace/`

- **`NextBar.tsx`** wires the new actions:
  - Start build calls `harness:build-start`;
  - Not now focuses the message box;
  - See every step opens the Open full reader (`DocReader`) with the ledger's text, titled "Build ledger" with its path; it updates as the documents read changes;
  - Pause, Continue and Stop call `harness:build-pause` and `harness:build-resume`;
  - Revise calls `harness:build-resume` with `revise`, then on success sends the human-only `edit-approved-spec` from the same click.

  A refusal shows in the bar's alert line, as today. `WorkspaceScreen.tsx` reads `harness:build-state` on selection and on `buildChanged`, and builds the input.
- **`WhoDoesWhatCard.tsx`** is drawn in the linked session's chat at `spec-approved` (not interrupted), after the last line. It is not saved.
  - Its heading is "Who does what", with "from the app's dev model" under it, because the design's "from your project defaults" comes with phase 8.
  - It has three rows: Writes code, Reviews code and Reads big files. Each row shows the model name and a **Change** button, disabled with the visible reason "Choosing models comes with Models and settings".
  - With no model, the rows say "No model connected".
- **`BuildCard.tsx`** is drawn under the latest `started-build` receipt of the feature, from the `build` field. It is a group named "Build" that shows:
  - one small card per round up to the limit: done rounds with "Round n" and their verdict ("passed" or "found issues"), the live round with a blue outline and "Round n · now" and its phase ("Writing code" or "Reviewing"), and future rounds dashed with "Round n only if needed";
  - a progress bar of the tasks, `role="progressbar"` with `aria-valuenow`, `aria-valuemin` 0, `aria-valuemax` the task count, and the text "n of m tasks done";
  - a See every step button.

  After the build, the live outline is gone and the outcome line shows: "Clean", "Open issues remain" or "Stopped by the user". Earlier `started-build` receipts show no card.
- **`BuildChoiceCards.tsx`** at `paused` (not interrupted), in the linked session's chat: large radio cards (design-notes §6 "Choice cards"), each with a title and a two-line explanation, the recommended one outlined in blue, and one confirm button that does what the matching bar button does.
  - **At a spec problem:** the problem text first (plain text), then the three choices. Revise is recommended, and disabled with its reason when no revisions are left.
  - **At a user pause:** Continue (recommended) and Stop.
- **The rules for all three:** tokens only (no hex in the new CSS files), real `button` and `input` elements, every status in text as well as colour, and WCAG 2.2 AA.
- **The Tasks tab** needs no change: it reads `tasks.md` through the watch. The e2e test checks that the count changes during a build.

### 8. Tests

- **Unit:**
  - `workflow` (PAUSE);
  - `build-loop` (§3);
  - `spec-docs` (`parseLedger`'s new fields) and `build-docs` (`paused by:`);
  - `spec-detect` (`pausedBy`);
  - `next-bar` (§6);
  - `build-run` (the parsers);
  - `build-calls`: sender, shape, each refusal, start in the background, the receipts and event lines saved;
  - `chat-sessions` (the new receipt key and events, `specRevisePrompt`);
  - `feature-docs` (the `build` field, interrupted);
  - `bridge`;
  - `env-boundary`.
- **e2e `tests/e2e/build-start.spec.ts`,** with the fake model server scripted for the writer (an `edit_file` call that ticks the first task of `tasks.md`, then its implementation report) and the reviewer (a report with PASS, or with a `spec-change` finding):
  - **(a)** at `spec-approved`: the "Who does what" card with the disabled Change and its reason, and the bar's Start build and Not now; Not now focuses the message box;
  - **(b)** Start build: the "Started the build" receipt, the build card, the working bar with See every step and Pause, the Tasks tab's count goes up, and the build ends (the bar leaves the working style);
  - **(c)** See every step opens the reader with the ledger;
  - **(d)** Pause during the writer step: the bar says "Pausing after this step", then "The build is paused"; Continue resumes and the build ends;
  - **(e)** a reviewer `spec-change` finding: the paused bar and the choice cards with the problem text; Stop the build ends it;
  - **(f)** Revise: the lock reads `changed` after the click, and a planner run starts in the session;
  - **(g)** interrupted: a project seeded with a ledger in `running` and no build shows "The build stopped when the app closed" with Start build;
  - **(h)** at 1440 by 900, captures of the "Who does what" card and the build card are saved to `test-results/build-start/`, for the by-eye comparison with Flow3Approved and Flow4Building.
- **The existing tests:** the next-bar, documents-pane and planner-chat e2e tests still pass.

### 9. Docs (in the build, on the feature branch)

- `CHANGELOG.md`: an entry under `## [Unreleased]`.
- `docs/decisions.md`: D59 (§1).
- `CLAUDE.md`: D1–D59, and the "Build loop" pointer naming `build-calls.ts`, `build-run.ts` and the new renderer files.
- `docs/workflow-engine.md`: the `PAUSE` event in the table and the human-action map's notes; "Build loop": the app's wiring, the calls, interrupted builds and Revise; "Next bar": the new rows.
- `docs/workflow.md`: the `PAUSE` edge in the diagrams and the table.
- `docs/design-notes.md`:
  - §6 "Chat blocks", "Choice cards" and "Next bar": built-so-far notes;
  - §7 step 4 and 5: built-so-far notes;
  - kept differences for the "Who does what" card (Change disabled, the subtitle, no estimate line), the build card (no time and cost line), and the choice cards.
- `docs/PRD.md` F4 and `README.md`, where stale.
- `docs/phases/phase-06-progress.md`: the row 4 follow-ups, and D59 under Decisions added.

## Acceptance criteria

- **AC1:** `PAUSE` moves `implementing` and `reviewing` to `paused` and is legal from no other node; it is a `user` event. The ledger writes and reads `paused by:`, and `parseLedger` returns the limit, the rounds with their verdicts, and `pausedBy`. These are unit-tested.
- **AC2:** The controller's `pause()` takes effect after the current job step. Continue resumes from the kept stage, Stop ends the build as "Stopped by the user", and Revise is refused at a user pause and after 2 revisions. `requestEdit` is allowed while a revision is awaited, and `onChange` runs after every ledger write. These are unit-tested with the scripted runner.
- **AC3:** `harness:build-start`, `harness:build-pause`, `harness:build-resume` and `harness:build-state` check the sender and the exact request shape, and refuse with the fixed texts of `BUILD_REASONS` in the order of Design §4. Start build creates the controller with `createAppJobRunner` and the chat model, saves the `started-build` receipt (and `build-interrupted` first when interrupted), and returns before the build ends. `build-calls.ts` imports no `node:fs`, `node:fs/promises` or `node:child_process`.
- **AC4:** At `spec-approved`, the Next bar shows Start build and Not now. Not now focuses the message box and changes nothing else. The linked session shows the "Who does what" card with three rows, the model name, and Change disabled with its visible reason.
- **AC5:** While a build runs, the linked session shows the "Started the build" receipt and the build card. The card's rounds follow the ledger, the live round is outlined with its phase, and the tasks' progress bar is a named `progressbar` with its values. The Tasks tab's count rises as the writer ticks `tasks.md`.
- **AC6:** While a build runs, the bar is the working style, with "Building · review round n of m", See every step and Pause. See every step opens the reader with `build-ledger.md`. Pause shows "Pausing after this step", and the build then pauses with the "The build is paused" bar, Continue and Stop.
- **AC7:** At a spec-problem pause, the chat shows the problem text and the choice cards (Revise recommended), mirrored by the bar. Continue and Stop work as the controller does. Revise moves the build to `spec-changed`, sends `edit-approved-spec` from the same click, and starts the planner's revise run. After Approve spec, the build resumes with Mode 3.
- **AC8:** After a restart, a feature whose ledger is in `running` or `paused-for-revision` (not a revision in progress), with no live build, shows "The build stopped when the app closed" with Start build. Starting again saves the `build-interrupted` line and writes a fresh ledger.
- **AC9:** The message box stays enabled during a build, and the planner replies as before. A reply being written still gives the working bar with Stop, ahead of the build's bar.
- **AC10:** The new renderer files use tokens only (no hex), real buttons and inputs, and text for every status, and meet WCAG 2.2 AA. The captures in Design §8 (h) are saved and compared by eye with Flow3Approved and Flow4Building, and the kept differences are written in design-notes §7.
- **AC11:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
- **AC12 (docs):** Every item in Design §9 is written on the feature branch: the CHANGELOG entry, D59, CLAUDE.md, workflow-engine.md, workflow.md, design-notes §6 and §7, PRD F4 and README.md where stale, and the progress file's follow-ups.

## Open questions

- None. The plan's decisions are recorded in `docs/specs/p6-build-start/PLAN.md`.
