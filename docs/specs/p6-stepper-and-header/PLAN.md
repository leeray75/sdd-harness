# Plan: p6-stepper-and-header: the stage stepper and the feature header with its lock state and ticket chip

Ticket: (none: planned from a chat description, Phase 6 row 1)
Status: approved
Date: 2026-12-05

## Objective

Show where the selected feature is in the workflow at the top of the Workspace. Under the feature's name, a six-stage stepper (Start, Plan, Spec, Build, Review, Done) shows each stage as done, current or future. The current stage is blue when Claude or the agents are working, and amber when it waits on the user. The header adds two chips from the designs: the lock chip, which says whether code changes are allowed, and the ticket chip, which opens a GitHub issue. Everything is derived from the engine's node and the spec folder, and it updates live through the existing overview push.

## Scope

- **In:**
  - A pure derivation in `src/shared/` from a path node, an "open question" flag and the no-feature cases to six stepper items. Each item has a state (done, current, future), a tone (green, blue, amber, grey) and a status text.
  - The stepper in the Workspace header, as an ordered list, matching the seven flow designs.
  - The lock chip, with its two texts.
  - The ticket chip from SPECS.md's `ticket:`. When the ticket is an issue of the project's GitHub repository, it opens that issue in the browser, through a new main call that checks every part of the URL itself.
  - Live updates through the overview push; e2e and unit tests.
  - The docs: the CHANGELOG, stale docs and D56.
- **Out:**
  - The documents pane and the Next bar, with their buttons: `p6-documents-pane` and `p6-next-bar`.
  - The Build view's copy of the stepper (phase 7). The project card's mini bar is already built (phase 4).
  - The Models button, the More button, and the "Workflow rules on" and "N models ready" chips (phase 8).
  - Opening tickets from other trackers. Jira is later (D54).

## Decisions

| Question                                     | Decision                                                                                                                                                                                                                                                                                                                                                                                                             | Alternatives considered                                                                                                                                                    |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Subtask split                                | This is row 1 of the six-row split settled at the phase start                                                                                                                                                                                                                                                                                                                                                         | The doc's four rows; five rows                                                                                                                                             |
| Ticket chip                                  | Shown from SPECS.md's `ticket:` when it is set. When it names an issue of the project's GitHub repository (`<n>`, `#<n>` or `<owner>/<name>#<n>` for that repository, as `ticketHasSpec` reads it), the chip is a button with the open icon, and main opens `https://github.com/<owner>/<name>/issues/<n>`. Main builds and checks the URL itself. Otherwise the chip is plain text. Recorded as D56. | A plain-text chip only; no chip (a kept difference)                                                                                                                        |
| Plan dot while a question waits              | Amber with "waiting on you" while the feature's chat has an open question card (`openCardOf`). Otherwise it is blue with "in progress".                                                                                                                                                                                                                                                                                | Always blue                                                                                                                                                                |
| Chat-only session (no spec folder yet)       | A session with a start line or any message shows Plan as current, with Start done. The New feature item shows Start as current and amber, with "waiting on you", as in Flow0Empty.                                                                                                                                                                                                                                       | Start stays current until a folder is claimed                                                                                                                              |
| Lock chip before approval and after closing  | Follow the designs: "Code locked until a spec is approved" (lock icon, `bg/chip`) for every node without an approved spec, closed included. "Code changes allowed" for spec-approved, implementing, reviewing, paused and build-done. This replaces the brief's "no chip before approval", which the designs contradict.                                                                                                       | No chip before approval (the brief's first wording)                                                                                                                        |
| Status texts                                 | Taken from the designs. Each stage has a fixed line: Start "pick a source", Plan "questions & plan", Spec "you approve", Build "code & review", Review "you approve", Done "ship & close". The current stage shows "waiting on you" (amber) or "in progress" (blue) in its place. A done stage keeps its fixed line, and closed shows all six as done, with no current item.                                                   | Status words per state, as in the brief's examples ("done")                                                                                                                |
| Repo, base branch, branch                    | This repository, base `main`, branch `feature/p6-stepper-and-header`                                                                                                                                                                                                                                                                                                                                                     | none (the convention of earlier phases)                                                                                                                                    |

**Tone per node** (design-notes §2, "Stages and color"):

| Node                                                    | Tone of the current stage                          |
| ------------------------------------------------------- | -------------------------------------------------- |
| idle / New feature                                      | Start, amber                                       |
| planning                                                | Plan, blue, or amber while a question card is open |
| plan-approved                                           | Plan, blue (the spec is being drafted)             |
| spec-drafted, spec-changed                              | Spec, amber                                        |
| spec-approved                                           | Build, amber (you start the build)                 |
| implementing, reviewing                                 | Build, blue                                        |
| paused                                                  | Build, amber                                       |
| build-done                                              | Review, amber                                      |
| closed                                                  | none: all six are done                             |

## Approach

1. **`src/shared/stage-stepper.ts`** (new, pure). `stepperOf(input)` takes `{ kind: 'new' }`, `{ kind: 'session', started: boolean, questionOpen: boolean }` or `{ kind: 'feature', node: PathId, questionOpen: boolean }`, and returns six items `{ stage, label, state, tone, status }`. It uses `STAGE_IDS`, `STAGE_LABELS` and `stageOf` from `src/shared/workflow.ts`. `lockOf(node | null)` gives the lock chip's text and kind. A test checks that no text contains a node or event id.
2. **Ticket in the overview.** `OpenFeature` and `ShippedFeature` in `src/shared/project-overview.ts` gain `ticket: string`, which is SPECS.md's `ticket:` trimmed and cut to 64 characters, or `''`. It is filled in `factsOf` in `src/main/projects/overview.ts` from the scan's parsed SPECS.md, which `parseSpecs` already reads.
3. **Opening a ticket (D56).** A new pure helper in `src/shared/tracker.ts`, `issueNumberFor(ticket, repo)`, returns the issue number or null, with the same forms as `ticketHasSpec`. A new IPC channel, `harness:open-ticket`, receives `{ project, feature }`, bridged as `harness.tracker.openTicket`. The handler:
   - checks the sender (`isTrustedSender`);
   - parses the request, with exactly two keys and the slug rule;
   - takes the feature's ticket from the overview, and the repository from the tracker service's repo state;
   - builds `https://github.com/<owner>/<name>/issues/<n>`, checks it once more against a strict pattern, and calls `shell.openExternal` through an injected opener;
   - returns one of a few fixed texts.

   No URL or ticket text crosses from the renderer. The renderer shows the open icon only when `issueNumberFor` gives a number for the repository from `harness.tracker.status(projectId)`.
4. **Renderer.** `src/renderer/workspace/StageStepper.tsx` is an `<ol aria-label="Progress">` with one `<li>` per stage and `aria-current="step"` on the current one. Each dot is a check, a number or an outline, and the joining lines are green once a stage is done. `HeaderChips.tsx` holds the ticket chip and the lock chip. The header in `WorkspaceScreen.tsx` becomes a column: the title row with its chips, then the stepper. The styles go in `Workspace.css` with tokens only. The question flag comes from the selected session's `openCardOf`.
5. **Tests.**
   - Unit tests for `stepperOf` (every node, the new and session cases, the question flag), for `lockOf`, for `issueNumberFor`, for the overview's `ticket`, and for the open-ticket handler (sender, parser, unknown project, no repository, a ticket not in the repository, and the opener called with the exact URL).
   - E2E in a new `tests/e2e/stage-stepper.spec.ts`:
     - the stepper and the chips on seeded folders at each stage;
     - a SPECS.md written on disk moves the stepper from Plan to Spec within 2 s;
     - writing `.sdd-state.json` switches the lock chip;
     - aria-current;
     - a 1440 by 900 screenshot for the design comparison.

     The open-ticket opener is faked in e2e, so no browser is launched.
6. **Docs.**
   - A CHANGELOG entry.
   - D56 in `docs/decisions.md`.
   - `docs/design-notes.md`: "Built so far" under §6 Stage stepper and §7 Workspace, and the kept differences, such as no Models button.
   - `docs/workflow-engine.md`: the stepper derivation under Projects, and the open-ticket call under Tracker.
   - `docs/PRD.md`: F4's "Built so far".
   - `CLAUDE.md`'s index line for D56.
   - The phase 6 progress file's follow-ups.
   - `README.md` and `docs/workflow.md` only if stale.

## Verified assumptions

| Assumption                                                                                          | Evidence                                                                                                                       |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The overview carries each open feature's node and stage view                                        | `src/shared/project-overview.ts:43-51` (`OpenFeature.node`, `stage`)                                                           |
| The overview has no ticket yet                                                                      | `grep ticket src/main/projects/overview.ts` gives no match                                                                    |
| SPECS.md's ticket is already parsed                                                                 | `docs/workflow-engine.md` "Parsers": `parseSpecs` reads `status` and `ticket`; `src/shared/spec-docs.ts:137`                  |
| The stage ids, labels and `stageOf` exist                                                           | `docs/workflow-engine.md` "Stages and labels"; `src/shared/workflow.ts`                                                        |
| The header today is only the title                                                                  | `src/renderer/workspace/WorkspaceScreen.tsx:586-588`                                                                           |
| The designs' stepper texts, colours and lock chip texts                                             | Extracted from `Flow0Empty`, `Flow1Start`, `Main` and `Flow3Approved`–`Flow6Closed.dc.html` (the `<ol aria-label="Progress">` and the header row) |
| No external-open path exists, and window.open and navigation are denied                             | `grep openExternal src` gives no match; `src/main/security.ts:38,46`                                                           |
| The tracker status reports the project's repository without a token                                 | `src/main/tracker/service.ts:174-200` (`repo` from the set repo or the origin)                                                 |
| The ticket forms for a repository are already defined                                               | `ticketHasSpec` in `src/shared/start-flow.ts:241`                                                                             |
| The open question card can be read in the renderer                                                  | `openCardOf` in `src/shared/chat-sessions.ts` (D53)                                                                            |

## Risks

- **The question flag follows the selected session only.** A feature whose newest session has no open card shows blue even if an older session left a card open. That is acceptable, because the feature's chat is its newest session (D51).
- **Header height grows.** The stepper adds about 44 px, so the chat region gets shorter. Existing e2e checks of the 800 px column or the frame could shift. The full e2e run will reveal it.
- **`shell.openExternal` is new surface.** A bug in the URL check could open the wrong URL. The handler unit test pins the exact URL, and a strict pattern is checked again before the call.
- **The overview's `ticket` field changes a shared type.** Existing overview tests and fixtures need the new key.

## Open questions

none
