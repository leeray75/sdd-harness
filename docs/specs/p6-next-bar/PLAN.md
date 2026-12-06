# Plan: p6-next-bar: the Next bar, driven by the engine's node

Ticket: (none: planned from a chat description, Phase 6 row 3)
Status: approved
Date: 2026-12-05

## Objective

Put the Next bar directly above the message box in the Workspace: a rounded bar with an icon tile, a small "Next" label, the next action as a sentence, a one-line explanation and up to three buttons. Its content comes from the selected feature's workflow node, plus whether a reply is being written and whether a question card is open. It has four styles: amber (a human-only decision), blue (a normal next step), blue with a spinner (Claude is working) and green (finished), and it never disappears (design-notes §6 "Next bar"). This row wires the actions that belong to planning and the spec:

- **Stop** moves from the message box to the Next bar.
- **Approve plan.**
- **Approve spec**, through the human-only channel (D3, D33).
- **Ask for changes.**

The approvals leave amber and green receipts in the chat.

## Scope

- **In:**
  - **A pure derivation `nextBarOf` in `src/shared/next-bar.ts`.** It takes the input below and returns the style, the sentence, the explanation and the buttons. Each button has an id, a label, a variant (gate, primary, secondary or ghost) and an enabled or disabled state with a reason. Its inputs:
    - the node, or none for a chat-only or new session;
    - the start screen;
    - a reply being written;
    - an open question card;
    - PLAN.md present;
    - the project read-only;
    - no model.
  - **Every node has a bar.** The sentences and explanations come from the designs where they exist (Main, Flow1Start, Flow3Approved, Flow4Building, Flow6Closed), and the spec writes the rest. Buttons that work in this row:
    - Stop, on any reply being written;
    - Approve plan and Ask for changes, at `planning` once PLAN.md exists and no reply or question is open;
    - Approve spec and Ask for changes, at `spec-drafted`.

    From `spec-approved` on (Start build, building, paused, review, shipped), the bar shows the style, sentence and explanation, with no buttons; rows 4 to 6 add theirs.
  - **Stop moves to the Next bar.** While a reply is written, the bar is blue with a spinner, says Claude is working, and holds Stop. That Stop calls the existing stop path (D52). The message box loses its Stop button and stays disabled while a reply is written, as today.
  - **Approve plan** (a `user` event, D34): a main call, `harness:approve-plan`, with the sender check and an exact request shape (project and feature). It works like this:
    - **The write:** main rewrites only the `Status:` line of the feature's PLAN.md to `approved`, through the project's environment, with an atomic write. It refuses with fixed texts when the folder or file can't be read, the plan is already approved, or the project is unreachable. The engine then reads `plan-approved`.
    - **The nudge:** main starts a planner run in the feature's session with a fixed message asking it to write the spec, the tasks and the child-ticket draft (through the existing run path, D52).
    - **The receipt:** a green "Approved the plan" receipt, saved in the session.
    - **The decision:** this is new, so it gets D58.
  - **Approve spec:** the renderer calls `window.harness.humanAction({ action: 'approve-spec', project, feature })` from the button's click, through the existing human-only channel and handler (D33, D36). On success, an amber "Approved the spec" receipt is saved in the session; the existing "Spec locked" event line still follows. A refusal is shown on the bar with the channel's reason.
  - **Ask for changes:** focuses the message box and sets its placeholder to "Say what to change". The next message goes to the planner as usual. No receipt.
  - **Receipts in the session:** a new saved timeline line, `receipt`, with a fixed text key, a tone (amber or green), the feature and the time. It is parsed with an exact shape like the other lines (D53) and drawn with the existing `Receipt` component's tones. The text is chosen from a fixed table, never free text.
  - **Accessibility:** the bar is a labelled region with real buttons. When it changes to an amber decision, it takes focus (design-notes §11).
  - **Placement:** in `WorkspaceScreen.tsx`, between the chat and the message box. It also shows on the start screen and for a chat-only session, where it says what to do next and has no button.
  - **Tests:** unit tests for `nextBarOf`, the receipt line parser, the approve-plan call and the plan Status rewrite; e2e for the bar's styles, Stop, Approve plan, Approve spec and Ask for changes, against the seeded fake model and a temp project.
  - **Docs:** CHANGELOG, D58, design-notes §6, §7 and §11, workflow-engine.md, PRD F4 where stale, CLAUDE.md, and the progress file's follow-ups.
- **Out:**
  - **Row 4 (`p6-build-start`):** Start build, Not now, the "Who does what" card, the live build card, Pause, See every step and the paused choices.
  - **Row 5 (`p6-review-and-ship`):** Approve and push, Ask for changes after the build, Not yet and Mark as done.
  - **Row 6:** Start next feature, Open pull request and Copy ticket on the green bar.
  - **The spec-change and round-limit choice cards:** with the build rows.
  - **An Approve button inside the planner's reply.** Approval happens only on the Next bar.
  - **The "Workflow rules on" and "N models ready" chips:** phase 8.

## Decisions

| Question                                                | Decision                                                                                                                                                                                                       | Alternatives considered                                                                                                                                                    |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What Approve plan does                                  | Main rewrites only PLAN.md's `Status:` line to `approved` through the environment, then starts a planner run with a fixed message to write the spec, tasks and ticket draft; a green receipt is saved (D58) | Only message the planner and let it edit PLAN.md (the approval would depend on the model); only set the Status line and let the user ask for the spec |
| What Ask for changes does (plan and unapproved spec)    | Focus the message box with the placeholder "Say what to change"; the next message goes to the planner                                                                                                         | Send a fixed "ask me what to change" prompt to the planner                                                                                                                 |
| The bar in stages wired by later rows                   | The design's style, sentence and explanation for every node, with only working buttons; rows 4 to 6 add theirs                                                                                                 | Show the design's buttons disabled with "Comes in a later update"                                                                                                          |
| Where the amber and green receipts live                 | Saved in the session as a new timeline line, so they survive a restart                                                                                                                                         | Renderer only, gone on reload                                                                                                                                              |
| Feature slug, repo and base branch                      | `p6-next-bar`, this repo, branch `feature/p6-next-bar` from `main` at `8b888c1`                                                                                                                                | (conventional default)                                                                                                                                                     |
| Stop                                                    | Moves to the Next bar (the phase 5 follow-up); the message box keeps no Stop                                                                                                                                   | Keep Stop in both places                                                                                                                                                   |

## Approach

1. **`src/shared/next-bar.ts`:** the types, the fixed texts and `nextBarOf`, with unit tests over every node and the running, question, read-only and no-model inputs.
2. **The `receipt` session line** in `src/shared/chat-sessions.ts`: the type, the fixed text table, the parser, and the view item. Add a store call in `src/main/sessions/store.ts` to append it; render it in `ChatView` with `Receipt`'s tone.
3. **Approve plan in main:**
   - **The Status rewrite:** a new `src/main/workflow/plan-approve.ts` with a pure rewrite of the `Status:` line, next to `parsePlan` in `src/shared/spec-docs.ts`. It reads and writes through the environment, the same way `spec-handlers.ts` reads and writes SPECS.md.
   - **The call:** a handler module with the sender check and an exact request shape, wired in `bridge.ts`, `src/main/index.ts` and `preload/index.ts`. It appends the receipt and starts the planner run through `src/main/chat/runs.ts`.
4. **Approve spec in the renderer:** the button calls `humanAction`. Main appends the amber receipt after the `approve-spec` handler succeeds (where `spec-locked.ts` already adds the event line), so the receipt comes from the same success.
5. **`NextBar.tsx` and `NextBar.css`** in `src/renderer/workspace/`, tokens only. Place the bar in `WorkspaceScreen.tsx`, move Stop out of `MessageBox.tsx`, add Ask for changes' focus and placeholder, and focus the bar on an amber change.
6. **e2e** (`tests/e2e/next-bar.spec.ts`), and fix the existing chat e2e tests that click Stop in the message box. Compare the bar with Main and Flow1Start at 1440 by 900.
7. **Docs and the full check.**

## Verified assumptions

| Assumption                                                                                           | Evidence                                                                                                         |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| The engine reads `plan-approved` from PLAN.md's Status `approved`                                    | `src/shared/spec-detect.ts:75`                                                                                   |
| APPROVE_PLAN is a `user` event, and APPROVE_SPEC a human-only one carried out by `approve-spec`        | `src/shared/workflow.ts` EVENT_KINDS and HUMAN_EVENT_ACTIONS                                                     |
| The `approve-spec` handler is registered and reachable from the renderer through `humanAction`        | `src/main/index.ts:899`, `src/preload/index.ts:57`, `src/main/human/spec-handlers.ts:82`                         |
| Nothing in the renderer calls `approve-spec` yet                                                     | `grep approve-spec src/renderer` is empty (only `RulesDialog` uses `humanAction`)                               |
| The Receipt component already has amber and green tones, unused                                     | `src/renderer/workspace/Receipt.tsx:7`                                                                           |
| Stop is in the message box today                                                                     | `src/renderer/workspace/MessageBox.tsx:156`                                                                      |
| The workspace knows the feature's node and the open question                                         | `src/renderer/workspace/WorkspaceScreen.tsx:572,581`                                                             |
| The designs' Next bar texts                                                                          | Main: "Approve the spec so Claude can start coding"; Flow1Start: "Claude is reading the story" with Stop; Flow3Approved, Flow4Building, Flow6Closed |

## Risks

- **Approve plan starts a planner run.** It needs a model, so with no model the button is disabled with the No providers reason. The e2e uses the seeded fake model.
- **Moving Stop can break the existing chat e2e tests.** The build fixes them without weakening what they check.
- **The receipt line is a new saved line kind.** An older app reading a newer session would skip or refuse it. The parser keeps the existing rule for unknown lines.
- **Focus on an amber change could take focus from someone typing.** The bar takes focus only when the style changes to amber, not on every render, and never while the message box has text in it.

## Open questions

- none
