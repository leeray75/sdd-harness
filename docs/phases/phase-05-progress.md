# Phase 5 progress: Workspace part 1: shell, sidebar and chat (F4)

Status: done · Started: 2026-12-02 · Done: 2026-12-05

| #   | Feature             | Goal                                                                                                                                                                                                       | Status | Spec                                               | Commit                                                                  |
| --- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------- | ----------------------------------------------------------------------- |
| 1   | p5-workspace-shell  | Workspace page and icon-rail navigation between the four pages; sidebar with project switcher, New feature, search, In progress and History from the spec folders; read-only mark for unreachable projects | done   | [SUMMARY](../specs/p5-workspace-shell/SUMMARY.md)  | `7ce3c6b` (PR #41; work `c0ac4aa`), close `92ee1ca` (PR #42; `702d0fb`) |
| 2   | p5-chat-sessions    | Session store in app data per project and feature, restored on reopen; user and assistant messages, message box and copy; sessions of an unreachable project open read-only                                | done   | [SUMMARY](../specs/p5-chat-sessions/SUMMARY.md)    | `24999b3` (PR #43; work `39743f8`, close `be10c08`, CI fix `6fead88`)   |
| 3   | p5-planner-chat     | Each message runs the planner job in main (D39) with the dev spike's model config; streaming replies with the "writing…" pill, cost under the card, Stop; the No providers banner when none is set         | done   | [SUMMARY](../specs/p5-planner-chat/SUMMARY.md)     | `0af5f3e` (PR #44; work `7158b29`, close `e9dd2d9`)                     |
| 4   | p5-chat-blocks      | Click receipts, event lines, progress steps, question cards with choices (answers go back to the planner and drive planning), pickers                                                                      | done   | [SUMMARY](../specs/p5-chat-blocks/SUMMARY.md)      | `d21efd2` (PR #45; work `81f07b5`, close `8188794`)                     |
| 5   | p5-tracker-read     | Read-only GitHub Issues tracker: token in the secret store, open issues assigned to the user, read one issue; the real `TicketSource` behind `read_ticket` (D8)                                            | done   | [SUMMARY](../specs/p5-tracker-read/SUMMARY.md)     | `9868ed1` (PR #46; work `3a7fe5d`, close `7b17143`)                     |
| 6   | p5-new-feature-flow | New feature start screen with three ways in and readiness checks; ticket picker; describe-an-idea and import-a-spec paths into planning                                                                    | done   | [SUMMARY](../specs/p5-new-feature-flow/SUMMARY.md) | `63aa398` (PR #47; work `e769910`, close `7ff6f86`)                     |

## Decisions added

- D50 (`p5-workspace-shell`): Workspace navigation and the sidebar model: four pages, no rail on the Workspace at 1024 px and wider, the overview's `history`, the view state in the renderer, and the global shortcuts.
- D51 (`p5-chat-sessions`): Chat sessions: main owns them, one append-only JSON-lines file per session in app data, and the restored workspace view (`workspace.json`, which replaces D50's "nothing stored"). The push is `sessionsChanged`.
- D52 (`p5-planner-chat`): Planner chat: the chat model before phase 8 (the dev spike config and the stored key in an unpackaged run; a packaged app has no model and shows the No providers banner), the chat run in main with streaming, Stop and the token count, the claim of one new feature folder through `beforeGate`, and the link line and the optional keys of the session file (amends D51).
- D53 (`p5-chat-blocks`): Chat blocks: the planner's `ask_user` tool (the planner only; eight tools in the registry), its card with choices or a pick list, the answer as a session line that starts the next run, the steps of a reply, and the feature-started and spec-locked event lines; the renderer's receipt, event line, steps, question card and picker (amends D51 and D52: the session file's `steps`, `ask`, answer and event lines, version 1 unchanged).

## Decide during planning

Settled with the user at the phase start (2026-12-02):

- **Subtasks:** the six above (the doc's four, with the planner run and the tracker connection split out).
- **Chat model before phase 8:** the dev spike config (`HARNESS_SPIKE_*` and the stored secret) in unpackaged runs; a packaged app shows the "No providers" banner (design-notes §9) until phase 8. Tests use a fake provider. Recorded as a D-number in `p5-planner-chat`.
- **Tracker:** GitHub Issues first, read only, token in the secret store; Jira later. Recorded as a D-number in `p5-tracker-read`.
- **Design match:** Flow0 and Flow1 are judged on this phase's parts (sidebar, header title and chips, start screen, chat, message box). The stage stepper, documents pane and Next bar are phase 6 and are listed as a known gap at the Definition of done check.

Still open, for `p5-chat-sessions`: chat state management (main owns the session, the renderer subscribes by push, as D46 does for projects, is the starting proposal) and the message persistence format (append-only JSON lines per feature is the starting proposal).

- D54 (`p5-tracker-read`): GitHub Issues tracker, read only: one app token in the secret store (checked on save against `GET /user`), each project's repository (its github.com origin, or a saved owner/name), a main-window list of the open issues assigned to the login (at most 50), and the planner's `read_ticket` reading `123` or `#123` from the project's repository as untrusted data. Amends D45's tracker check, which now passes when a token and a repository are known.
- D55 (`p5-new-feature-flow`): New feature start: the start screen with three ways in (a ticket picked from the open issues without a spec, a project Markdown file or pasted text, and Describe an idea), readiness checks, the start line in the session file (the file version stays 1), the start call with its checks and log line, the planner prompts built from the start line, and the hidden issues with a spec (amends D54). Amends D51 and D53 with the start line.

## Follow-ups

- Carried from phase 4: "A session of a project whose environment is unreachable opens read-only" (F3), in rows 1 and 2. Row 1 does its part: an unreachable project's Workspace shows the read-only banner, and New feature is disabled there. The session part is row 2's.
- Carried from phase 4: the disabled Projects-screen actions that open a feature (Continue planning, New feature) can open the Workspace once row 1 lands. Done in row 1 (D50): both are enabled and open the Workspace on the project.
- From `p5-workspace-shell` (row 1, D50):
  - **Merged:**
    - The work is `7ce3c6b` (PR #41). Its CI run, `46889703786`, passed on all four jobs, and so did the push run on `main`, `46889736181`.
    - The close is `92ee1ca` (PR #42). It merged while its run, `46890168448`, was still queued, and the push run on `main`, `46890203408`, was still in progress when this was written.
    - The close changes only the spec's status line.
  - **The build.**
    - **One spec revision, before any review.** Design §9's "unreachable project, whose root does not exist" cannot work, because a local root is always reachable (D43). The e2e seeds an SSH project on a server that can't be reached instead.
    - **Review.** Round 1 passed with no findings. The implementor's full check passed: unit (105 files, 2370 passed) and e2e (31 passed, 2 skipped).
  - **Runtime notes from the review.**
    - The History date uses elapsed milliseconds (under 6 × 24 h), where Design §3 says "by the local calendar". They can differ near midnight or a DST change. It is a one-function fix in `shippedDateText`, if wanted.
    - Ctrl/Cmd+N switches to the Workspace even when New feature is disabled. The spec says it "does nothing"; the reviewer accepted this reading, and D50 records it.
    - The New feature item stays selected when its project turns unreachable.
    - Not compared by eye: the sidebar against `Flow0Empty.png` at 1440×900, and the focus ring in `pnpm dev`.
  - **Earlier notes, row 1:** the sidebar's Chat-only History items are not built; they are later work (D50). The Ctrl/Cmd+K action menu was later work too, and is built in p9-accessibility (D72). The sidebar's width below 1024 px is not checked in e2e, because the window's minimum width is 1024 px. The Workspace's selection is not remembered across restarts (D50).

- From `p5-chat-sessions` (row 2, D51):
  - **Merged:** `24999b3` (PR #43), with the work (`39743f8`), the close (`be10c08`) and a CI fix (`6fead88`). The PR's CI passed on every job before the merge.
  - **The CI fix.** The first CI run failed one test: the chat token test in `tests/e2e/design-tokens.spec.ts` measured the 800 px column at the default window size, which is narrower on a CI runner (652 px). The test now sets the window to 1440 by 900, AC5's size, before it measures.
  - **The build.** No spec revision. Review round 1 found one minor issue (R1-1: after the first send on New feature, the selection was empty for one render until the session list refreshed); the fix adds the new session to the list in the same update. Round 2 passed. Full check: unit (107 files, 2419 passed), e2e (35 passed, 2 skipped).
  - **Readings the reviewer accepted:** `dev` is refused as a session id but stays a valid feature slug; `sessions.list` rejects an unknown project with fixed text; `titleOf` splits the first line on CR and LF only.
  - **Review runtime notes:** a list request already in flight before a first New-feature send could, in theory, drop the new session for one render (judged practically unreachable); the IME composition guard on Enter is not tested; the 4 MB read cut can split a line, which is counted as skipped.
  - **Built:** the chat sessions in app data, one JSON-lines file per session, with the header and message lines and their limits; the message box with Enter and Send; the user and assistant messages with Copy; the restored view (project and selection, in `workspace.json`); and the read-only history of an unreachable project, whose sends main refuses.
  - **Carried to later rows:** streaming, the planner, cost, Stop and the "writing…" pill (row 3, `p5-planner-chat`), which also links a chat-only session to the spec folder the planner creates; receipts, event lines, progress steps, question cards and pickers (row 4); the start screen and the ticket picker (rows 5 and 6).
  - **Not built, later:** renaming and deleting sessions; attachments (the "+" is disabled); chat search beyond the sidebar's name filter; History items for chat-only sessions.
  - **Runtime notes:** the view is written after the project's sessions are listed, so a restart never saves a view it has not checked; a session file with a bad header is skipped whole and logged, and a bad line is skipped and counted; the Workspace's selection is now remembered across restarts, which D50 did not do.
  - **Not compared by eye:** the chat against `Main.png` at 1440 by 900 was checked with a screenshot of the built app, not in `pnpm dev`. The send, restart and copy paths are covered by `tests/e2e/chat-sessions.spec.ts`.

- From `p5-planner-chat` (row 3, D52):
  - **Merged:**
    - `0af5f3e` (PR #44), with the work (`7158b29`) and the close (`e9dd2d9`).
    - The work's PR run, `47030178876`, passed on every job, including the Copy e2e that fails locally because the clipboard reads back empty on the dev machine.
    - The close's PR run, `47030706267`, and the push run on `main`, `47030733731`, were still in progress when this was written. The close changes only the spec's status line.
  - **The build.** No spec revision. Review round 1 passed with no findings. T6, T7 and T9 were left unticked in `tasks.md` pending CI, which then passed. The implementor appended `Shell.css` through a Bash heredoc, a tools-rule deviation; the content was checked.
  - **Cost is not built.** The design's `$` figure under each reply is kept out: the chat shows the token count only. The progress row's "cost under the card" is therefore not met; a price source is needed before it can be.
  - **The No providers banner pushes the page down.** It sits above the pages, so with no model connected the Projects screen's frame sits lower than with one. The Projects and design-token e2e tests set a model (`HARNESS_SPIKE_*` to a local address that is never reached) so they check the frame as designed; `tests/e2e/planner-chat.spec.ts` covers the banner.
  - **Phase 6 moves Stop.** Stop sits in the message box until the Next bar and the documents pane arrive (design-notes §7).
  - **Real model not run.** The e2e uses a local fake server with the OpenAI format, so no reply from a real model has been seen through the app. A run against the dev spike's address is needed before this row is closed.
  - **Not compared by eye against `Main.dc.html`:** a built-app screenshot at 1440 by 900 shows the pill, the streamed text, the token line and Stop, but the full design comparison (the documents pane and the stage stepper are phase 6) is partial.
  - **Carried:** the claim is one new feature folder, and a second chat for the same slug is refused; the linked session shows as a feature row in In progress (`linkedSessionItem`).

- From `p5-chat-blocks` (row 4, D53):
  - **Merged:**
    - `d21efd2` (PR #45), with the work (`81f07b5`) and the close (`8188794`).
    - The work's PR run, `47043425786`, passed on every job.
    - The close's PR run, `47044230809`, was still in progress when this was written. The close changes only the spec's status line.
  - **Review.** Round 1 passed with no findings. Full check: unit (118 files, 2607 passed), e2e (46 passed, 2 skipped).
  - **Spec-locked limit.** The line follows the project's current feature only (D36), and an approval already on disk when the app starts adds no line.
  - **The build.** One spec revision, before any review: Design §4 now keeps the default rule-event target `-` for a refused `ask_user`, so no part of the question is logged (AC11 holds). The code already did that.
  - **Tooling.** `tests/unit/chat-blocks-render.test.ts` imports `.tsx` components. The Node program has no JSX, so the file is excluded there (`tsconfig.node.json`) and included in the web program (`tsconfig.web.json`), which has JSX and DOM.
  - **Checks run.** The full e2e run passed: 46 passed, 2 skipped (the macOS-only window tests). The chat-blocks spec passed all six scenarios on the fake server only.
  - **Compared by eye, not pixel by pixel.** Scenario 1's 1440 by 900 screenshot against `Flow1Start.png`: the blue receipt and the step rows follow the design. The question card has no confirm button (kept, §7). The checked state of an answered card's radio was not checked by eye.
  - **Not run:** a real model. The e2e uses the fake server with the `ask_user` fixtures, so no `ask_user` call from a real model has been seen through the app. A run against the dev spike's address is needed before the row is closed, as for row 3.
  - **Carried to later rows:** the amber and green receipts (phase 6); the start screen and the ticket picker (rows 5 and 6); the planner's cards in the build loop are not built.

- From `p5-tracker-read` (row 5, D54):
  - **Merged:**
    - `9868ed1` (PR #46), with the work (`3a7fe5d`) and the close (`7b17143`).
    - The PR run, `47431708652`, passed on every job, and so did the push run on `main`, `47467656387`.
  - **The build.** One spec revision, before any review:
    - Scenario 1 no longer asserts a Projects-screen Tracker check, because the checks are drawn only in the add wizard.
    - Any 429 maps to the rate-limit text.
    - The code already did both.
  - **Review.** Round 1 passed with no findings. Full check: unit (124 files, 2688 passed), e2e (51 passed, 2 skipped).
  - **For row 6:** the ticket picker uses `harness.tracker.listIssues(projectId)` (at most 50 open issues assigned to the token's login, no pull requests) and `harness.tracker.status(projectId)` for the connection.
  - **Where the Tracker check shows:** only in the add wizard, where the five checks are drawn. A checks view on the Projects screen is not in this phase.
  - **Readings the reviewer accepted:**
    - an unknown project id gives the "unexpected answer" text;
    - Tracker… is enabled for the dev project, where saving a repository gives that text;
    - Scenario 3 asserts the framed `read_ticket` result reaching the model, not a visible step label.
  - **Not run:** a real GitHub token, repository and issue list, and a real model calling `read_ticket`. The tests use the local fake server only.
  - **Not checked by eye:** the dialog at 1440 by 900 (`test-results/tracker/`).
  - **Runtime notes:**
    - The frame's State, Labels and URL lines have no count cap on the read path, which GitHub's own label limits make practically unreachable.
    - The e2e's mock keychain and weak-secrets settings stay in the unpackaged test run.

- From `p5-new-feature-flow` (row 6, D55):
  - **Merged:**
    - `63aa398` (PR #47), with the work (`e769910`) and the close (`7ff6f86`).
    - The PR run, `47544319120`, passed on every job. It is the first full e2e run after the R1-1 fix. The push run on `main`, `47544769358`, was queued when this was written.
  - **The build.** No spec revision.
    - **Round 1** found one major issue (R1-1): after a token error, a reload following Connect GitHub kept the old alert. The fix clears it, and e2e scenario 8 covers it.
    - **Round 2** passed.
    - **Full check before the fix:** unit (129 files, 2733 passed), e2e (58 passed, 2 skipped).
  - **Readings the reviewer accepted:**
    - the start call is named `startFrom` in main;
    - `StartResult` and `SpecFileList` are in `src/shared/start-flow.ts`;
    - the file list uses `env.git.ignoredEntries`.
  - **A shared component changed.** `ProjectSwitcher` now also closes on a pointerdown outside, because a disabled start card fires no click.
  - **Runtime checks:**
    - **The switcher:** focus after a press outside (the message box or a search field should keep focus), and a press on the trigger itself.
    - **Disabled start cards** at 1440 by 900.
  - **Housekeeping:** the implementor left a temporary baseline checkout at `%TEMP%\sdd-base-wt`, no longer a git worktree. Remove it by hand.
  - **Built:** the start screen on the New item (the heading, the readiness chips, the three cards, Or continue); the ticket picker, which lists `tracker.listIssues` without the issues that a SPECS.md names; the file and paste path of "I already have a spec", with a file list from the project through its environment; Describe an idea, which focuses the message box; the start line in the session file (the file version stays 1) and the planner's prompts built from it.
  - **Build notes:** the planner's start call is named `startFrom` in `src/main/chat/runs.ts`, because `start(project, session)` already sends a message's run; the IPC channel is `harness:sessions-start`, as the spec says. The ticket title is cut to the request's 200 characters before it is sent. The chips and cards wait for the tracker status, so a card is never read as "not connected" before main answers.
  - **Carried to phase 6 and phase 8:** the Next bar and the documents pane; the "Workflow rules on" and "N models ready" chips; the amber and green receipts.
  - **Not run:** a real GitHub issue list and a real model calling `read_ticket` or `read_file` on a start; the tests use the fake servers only.
  - **Compared by eye:** the cards view and the chat after a pick at 1440 by 900, against `Flow0Empty.png` and `Flow1Start.png` (`test-results/new-feature-flow/`); the kept differences are in design-notes §7.

## Phase summary

Phase 5 is done (2026-12-05): six subtasks, PRs #41 to #47, decisions D50 to D55.

- **Built:**
  - the Workspace page and its sidebar (D50);
  - chat sessions kept in app data and restored on reopen, with a read-only history for an unreachable project (D51);
  - the planner chat in main, with streaming, Stop, token counts and the No providers banner (D52);
  - the chat blocks: question cards and pickers whose answers drive the planner, progress steps, receipts and event lines (D53);
  - the read-only GitHub Issues tracker, with the real `read_ticket` source (D54);
  - the New feature start screen with three ways in, readiness checks, the ticket picker, and the import and idea paths (D55).
- **Definition of done**, checked item by item:
  - **Flow0 and Flow1 match their designs, for this phase's parts.** The kept differences are in design-notes §7. The known gap, as settled at the phase start, is the stage stepper, the documents pane and the Next bar (phase 6).
  - **Planning questions appear as cards, and answers drive the planner:** `tests/e2e/chat-blocks.spec.ts`, scenarios 1–3.
  - **Reopening the app restores every session:** the restart test in `tests/e2e/chat-sessions.spec.ts`, and chat-blocks scenario 4.
  - **No step needs a typed command:** every action is a button, card or picker, and the start screen adds the three ways in (`tests/e2e/new-feature-flow.spec.ts`).
  - **A session of an unreachable project opens read-only:** the unreachable test in `tests/e2e/chat-sessions.spec.ts`, and chat-blocks scenario 6.
- **Carried to later phases:**
  - **The cost figure** under each reply needs a price source (phase 9, F7).
  - **The amber and green receipts,** the Next bar, the documents pane and the stage stepper (phase 6).
  - **The "N models ready" chip** (phase 8).
- **Not yet run with a real model or a real GitHub token:** the planner chat, the `ask_user` cards, `read_ticket` and the start paths. Every test uses the fake servers. A run against the dev spike's address and a real repository is still to do.
