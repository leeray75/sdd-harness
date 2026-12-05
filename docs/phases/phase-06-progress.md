# Phase 6 progress: Workspace part 2: documents pane, Next bar and the full flow (F4)

Status: in progress · Started: 2026-12-05

| #   | Feature                  | Goal                                                                                                                                                                                                     | Status  | Spec | Commit |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---- | ------ |
| 1   | p6-stepper-and-header    | Stage stepper (six dots, status lines, amber when the stage waits on the user) under the feature name, and the header's lock state ("Code changes allowed") from the engine                              | pending |      |        |
| 2   | p6-documents-pane        | Documents pane: Story, Plan, Spec, Tasks, Ticket and Report tabs with statuses, a live preview that follows file changes within 2 s, highlighted changes, collapse and resize, facts column, Ticket Copy | pending |      |        |
| 3   | p6-next-bar              | Next bar driven by the engine's node (four styles); Stop moves there; Approve plan; Approve spec and Ask for changes through the human-only channel; amber and green receipts                            | pending |      |        |
| 4   | p6-build-start           | The build loop wired into the app: Start build, the "Who does what" card, the live build card, tasks ticking off in the Tasks tab, Pause and the paused choices                                          | pending |      |        |
| 5   | p6-review-and-ship       | Review result: four headline numbers, the Report tab, an editable commit message (amends D38), Approve and push, Ask for changes, Not yet, Mark as done, the shipped summary and Copy ticket             | pending |      |        |
| 6   | p6-next-feature-and-walk | Start next feature with a short summary carried forward; a clicks-only e2e walk from start to shipped; Main and Flow3–Flow6 checked against their designs                                                | pending |      |        |

## Decisions added

- (none yet)

## Decide during planning

Settled with the user at the phase start (2026-12-05):

- **Subtasks:** the six above. The doc's `p6-flow-wiring` is split into rows 4 to 6, because the build loop is not created anywhere in the app yet (`buildControllers` in `src/main/index.ts` stays empty) and an editable commit message amends D38.

Still open, each for the row that needs it:

- **Markdown preview** (row 2): a small in-house renderer, or a dependency with sanitized output.
- **Model for the writer and reviewer before phase 8** (row 4): the starting proposal is the dev spike config, as for the planner (D52).
- **How "Start next feature" builds its summary and what context it drops** (row 6).

## Follow-ups

- Carried from phase 5: Stop moves from the message box to the Next bar (row 3); the amber and green receipts (row 3); the "Workflow rules on" chip (row 1 or 3); a real-model run of the planner chat and the start paths is still to do.

## Phase summary

(written when the phase is done)
