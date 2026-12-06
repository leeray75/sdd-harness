# Phase 6 progress: Workspace part 2: documents pane, Next bar and the full flow (F4)

Status: in progress · Started: 2026-12-05

| #   | Feature                  | Goal                                                                                                                                                                                                     | Status  | Spec                                                 | Commit                                                                  |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------- | ----------------------------------------------------------------------- |
| 1   | p6-stepper-and-header    | Stage stepper (six dots, status lines, amber when the stage waits on the user) under the feature name, and the header's lock state ("Code changes allowed") from the engine                              | done    | [SUMMARY](../specs/p6-stepper-and-header/SUMMARY.md) | `c1fa63a` (PR #48; work `fce3346`), close `3f72ba5` (PR #49; `0570645`) |
| 2   | p6-documents-pane        | Documents pane: Story, Plan, Spec, Tasks, Ticket and Report tabs with statuses, a live preview that follows file changes within 2 s, highlighted changes, collapse and resize, facts column, Ticket Copy | done    | [SUMMARY](../specs/p6-documents-pane/SUMMARY.md)     | `8a6ad83` (PR #50; work `fc5eebd`, CI fix `5dd02d9`, close `97b6df1`)   |
| 3   | p6-next-bar              | Next bar driven by the engine's node (four styles); Stop moves there; Approve plan; Approve spec and Ask for changes through the human-only channel; amber and green receipts                            | done    | [SUMMARY](../specs/p6-next-bar/SUMMARY.md)           | `a9a0864` (PR #51; work `a3b7e45`, CI fix `9d311f7`, close `321b5fb`)   |
| 4   | p6-build-start           | The build loop wired into the app: Start build, the "Who does what" card, the live build card, tasks ticking off in the Tasks tab, Pause and the paused choices                                          | pending |                                                      |                                                                         |
| 5   | p6-review-and-ship       | Review result: four headline numbers, the Report tab, an editable commit message (amends D38), Approve and push, Ask for changes, Not yet, Mark as done, the shipped summary and Copy ticket             | pending |                                                      |                                                                         |
| 6   | p6-next-feature-and-walk | Start next feature with a short summary carried forward; a clicks-only e2e walk from start to shipped; Main and Flow3–Flow6 checked against their designs                                                | pending |                                                      |                                                                         |

## Decisions added

- D56 (row 1, `p6-stepper-and-header`): the ticket chip opens only a GitHub issue of the project's repository, and main builds and checks the URL.
- D57 (row 2, `p6-documents-pane`): the documents pane draws Markdown as plain elements (no HTML, no links, no images), reads and watches a feature's documents through the project's environment with a 256 KiB cap, and keeps the highlight baseline in the renderer's memory.
- D58 (row 3, `p6-next-bar`): the Next bar is a pure derivation of the node and the chat's state; Approve plan is a user event with its own call (`harness:approve-plan`) that sets only the plan's Status line, not a human-only action; Approve spec keeps its human-only channel, and the amber and green receipts are saved session lines with fixed keys.

- D59 (row 4, `p6-build-start`): the build runs from the Workspace. Start build, Pause and the paused choices are user events with their own calls, the controller runs in main with the app's runner and the chat model for both jobs, a `PAUSE` event (kind user) takes effect after the current step, and a build is live only while its controller is in memory: a ledger left running or paused is interrupted after a restart.

## Decide during planning

Settled with the user at the phase start (2026-12-05):

- **Subtasks:** the six above. The doc's `p6-flow-wiring` is split into rows 4 to 6, because the build loop is not created anywhere in the app yet (`buildControllers` in `src/main/index.ts` stays empty) and an editable commit message amends D38.

Still open, each for the row that needs it:

- **Model for the writer and reviewer before phase 8** (row 4): the starting proposal is the dev spike config, as for the planner (D52).
- **How "Start next feature" builds its summary and what context it drops** (row 6).

## Follow-ups

- Carried from phase 5: Stop moved from the message box to the Next bar, and the amber and green receipts are saved (both done in row 3, D58); the "Workflow rules on" chip (row 1 or 3); a real-model run of the planner chat and the start paths is still to do.
- From row 1 (`p6-stepper-and-header`): the Models button and the More button of the header, and the "N models ready" chip, come in phase 8 (row 1 keeps the title row's space for them). The future dot outline and the allowed lock chip use the nearest tokens (`border/strong`, `green/chip`), not the design's values; design-notes §7 lists them. The repository of the ticket chip is read once per project selection, so a repository set on the Projects screen shows on the next selection. A session linked to a feature that the overview does not list yet is shown as a chat-only session; check it against the real flow in row 6.
  - **Merged:** the work is `c1fa63a` (PR #48), whose CI passed on all four jobs (`check`, and `unit, e2e and package` on Windows, macOS and Linux). The close is `3f72ba5` (PR #49), and it changes only the spec's status line. The push run on `main`, `47552274461`, was still in progress when this was written.
  - **The build:** two review rounds, no spec revision. R1-1 (an untracked `bash.exe.stackdump` in the repo root) was rejected: the file predates the build, and the commits stage explicit paths. Implementor's full check: unit tests pass, e2e 66 passed, 2 skipped.
  - **Not checked by eye:** a real click on the ticket chip (e2e never clicks it). The 1440 by 900 screenshot of the Spec stage was compared with Main.
  - **Housekeeping:** git and `gh` now run through WSL2 (the user's choice); `bash.exe.stackdump` is still untracked in the repo root.
- From row 2 (`p6-documents-pane`): Compare with plan, Comment on a line and View diff are left out (design-notes §7). The Tasks panel's All / Open switch and the rows' build states come with the Build view in row 4.
- From row 2: the highlight compares lines with an LCS that is skipped above 4,000,000 cells (`changedLinesOf`), so a document of more than about 2,000 lines in both versions shows no highlight. Check it against a real long spec in row 6.
- From row 2: the e2e checks that read the system clipboard back (`documents-pane.spec.ts` (f) and the chat's Copy check in `chat-sessions.spec.ts`) fail on a machine where Electron's clipboard read returns nothing even for its own write. Run them on CI or the user's desktop before the row is closed. Done: both passed on CI for PR #50.
  - **Merged:** `8a6ad83` (PR #50) holds the work `fc5eebd`, the CI fix `5dd02d9` and the close `97b6df1` (which changes only the spec's status line). CI run `47595184908` on `5dd02d9` passed all four jobs (`check`, and `unit, e2e and package` on Windows, macOS and Linux), and so did the run on `97b6df1`.
  - **The build:** two review rounds, no spec revision; round 1 had four minor findings, all accepted and fixed, and round 2 passed. User round U1 fixed the first CI run (`47593450692`): macOS and Windows failed e2e (b), (c), (e) and (f) because the pane starts collapsed below 800 px of window height (the specified default) and the runners' windows are shorter. The tests now open the pane explicitly, and new scenario (h) checks the default. The fix touched only tests.
  - **Not checked by eye:** the pane against Main and Flow3–Flow6 beyond the 1440 by 900 screenshot, and the 2 s live update on a WSL, SSH or dev container project (the watch goes through `env.watch.watchDir`; e2e covers the local backend only). Check both in row 6.

- From row 3 (`p6-next-bar`): the bar's buttons for the build, the review and the ship are not drawn yet (Start build, Not now, Pause, See every step, Approve and push, Mark as done, Start next feature, Open pull request, Copy ticket, and Ask for changes after the build). Their nodes show their style, sentence and explanation with no button until rows 4 to 6.
- From row 3: the "Workflow rules on" chip is not built. The phase 5 note named row 1 or 3 for it; row 3's spec leaves it to phase 8.
- From row 3: the approved-spec receipt is saved by a wrapper of the `approve-spec` registration in `src/main/index.ts`, which cannot be unit-tested in isolation, so e2e (d) is its only check. The handler and the channel are unchanged.
- From row 3: the planner's prompt after Approve plan is `planApprovedPrompt(feature)` in `src/shared/chat-sessions.ts`, the spec's fixed text with the slug. The text is the spec's, not a new one.
- From row 3: the e2e runs use the fake model server. A real-model run of Approve plan and Approve spec is still to do, with the planner chat's carry-over.
- From row 3: the design comparison is by eye. The 1440 by 900 captures of the amber spec and the working bar are in `test-results/next-bar/`, compared with Main and Flow1Start. The blue style's tile shows a dot, which no design capture draws.

- From row 3 (revisions 1 and 2): the documents pane's height caps (D57 amended) keep the chat room. At 1280 by 800 and 1440 by 900 the pane starts collapsed; an Expand or a drag opens it with a body of at least 120 px, and then the chat may shrink. Follow it up in the review and on the user's desktop.
- From row 3: the documents-pane e2e test (h) now expects collapsed at 820 px and expanded at 1100 px (its threshold moved from 800 px with the cap). `openPanel` opens the pane by an explicit Expand after the load.
- From row 3: the separator's `aria-valuenow` is the saved height, and `aria-valuemax` is the cap in force. When the window is shorter than the saved height, valuenow is above valuemax; the separator's value text should be checked with a screen reader.
- From row 3: the Next bar's two-line layout is kept (no compact bar), so the chat's room depends on the pane's cap.
- From row 4 (`p6-build-start`): a real-model run of the build is still to do (every job uses the fake server in the e2e); the Who does what card's Change, the choice of models and the project defaults wait for phase 8; the build card has no time and cost line until the app times and prices a build; the review's round limit choice and the build's Build view (phase 7) are not built; the workflow diagrams (`docs/workflow/*.png`) are images and still show no PAUSE edge (the text does); a true resume after a restart is not built (a new build starts at Mode 1); the e2e captures in `test-results/build-start/` are cleared by each Playwright run, so copy them to keep them.
- From row 4: the headless walk's edit after a revise is now accepted (D59), not refused, so `tests/support/headless-walk.ts` and the walk's paragraph in `docs/workflow-engine.md` were changed with the row.
  - **Merged:** `a9a0864` (PR #51) holds the work `a3b7e45`, the CI fix `9d311f7` and the close `321b5fb` (which changes only the spec's status line). CI run `47625138604` on `9d311f7` passed all four jobs (`check`, and `unit, e2e and package` on Windows, macOS and Linux), and so did run `47625647605` on `321b5fb`. The push run on `main` is `47625685057`.
  - **The build:** two spec revisions (the cap of 2). Revision 1 capped the pane so the chat keeps 160 px; revision 2 applied that floor only when the app chooses the height, so an explicit Expand or drag opens the pane with at least 120 px (D57 amended). In revision 2, round 1 had two minor findings, both accepted (R1-1: stale design-notes lines and a dead Stop rule; R1-2: a drag started from the saved height, not the shown body), and round 2 passed. User round U1 fixed the first CI run (`47622524688`): Windows and macOS failed next-bar e2e (h) because the runners' windows are shorter than 800 px of content height. (h) now runs the 800 px checks only when the window reaches 800 px and otherwise records "not checked"; the fix touched only the test.
  - **Not checked by eye:** the collapsed default of the pane on the user's desktop, the separator's ARIA values with a screen reader, and a real-model run of Approve plan and Approve spec. Check them in row 6.

## Phase summary

(written when the phase is done)
