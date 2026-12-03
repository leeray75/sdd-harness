# Chat blocks: question cards that drive planning, receipts, progress steps, event lines and pickers

**Parent:** none: no parent chosen
**Spec:** docs/specs/p5-chat-blocks/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p5-chat-blocks

## Context

The planner chat (D52) answers in plain text, and the planner asks its questions inside the reply. This work makes the planner ask through an `ask_user` tool, which shows a question card or a picker. The user's click or typed answer starts the next planner run (D53). It also adds:

- click receipts;
- progress steps;
- event lines.

All of them are saved in the session file, restored on reopen, and shown read-only for an unreachable project.

## Required work

- T1 Shared contract.
- T2 Loop, gate and job runner.
- T3 Store.
- T4 Runs.
- T5 Main wiring and the spec-locked event.
- T6 Renderer.
- T7 e2e.
- T8 Docs.
- T9 Full check.

## Acceptance criteria

- **AC1:** D53 is recorded in `docs/decisions.md` with the outcome, why, the alternatives not taken and what it leaves out.
- **AC2:** The planner has an `ask_user` tool, and no other job does. It is checked by the gate. Its arguments are checked with fixed reasons. A valid call ends the run as `asked`, and a second call in the same reply is refused.
- **AC3:** A reply that asks is saved with its card. The card shows as a blue-outlined fieldset with its question, "Question n of m" when given, and its options with the recommended one first and marked.
- **AC4:** Clicking an option of the open card saves an answer line, shows a blue receipt, and starts a run whose prompt is `Answer to "<question>": <label>`. The answer is accepted only through the main-window `sessions.answer` call. It is refused, with no write, while a run is going, with no model, on an unreachable project, for a card that is not open, or for an out-of-range choice.
- **AC5:** While a card is open, a typed message answers it. The card shows "Answered in your own words", and the run's prompt is the typed text. Only the last reply's card is answerable; older unanswered cards show "Not answered" and are disabled.
- **AC6:** A `pick` card shows a search field that filters, radio rows and one Confirm button. Confirm answers it, and the receipt reads `Picked <label>`.
- **AC7:** Progress steps show live while a reply runs (spinner, then check), and are saved on the reply: fixed texts, refused calls marked, at most 30 plus `+<n> more`. A reopened session shows them.
- **AC8:** The event lines "Started the feature <slug>" (on the claim) and "Spec locked · code changes are now allowed" (once per approval, for sessions linked to the approved feature) are saved and shown.
- **AC9:** The session file keeps version 1. The new keys and lines parse as Design §2, and bad ones are skipped and counted. A restart restores every block, the open card and the answers.
- **AC10:** An unreachable project's session shows every block, with every input and button disabled.
- **AC11:** Model-given text in blocks renders as plain text. No path, label or question is logged. No agent tool or IPC path lets the planner answer a card.
- **AC12:** The blocks use tokens only, with real form elements and the focus ring. A built-app screenshot at 1440×900 is compared with the chat area of `Main.dc.html` and `Flow1Start.dc.html`, and the kept differences are recorded in design-notes.
- **AC13:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass, and `env-boundary` holds.
- **AC14:** Every doc of Design §10 is updated in the same change.

## Out of scope

- **Rows 5 and 6:**
  - the tracker, the real `read_ticket` and the ticket picker's list (`p5-tracker-read`);
  - the start screen (`p5-new-feature-flow`).
- **Phase 6:**
  - the documents pane, the Next bar and the stage stepper;
  - the approve buttons, and the amber and green receipts they produce;
  - stage-change events other than the two in Design §6;
  - moving Stop out of the message box.
- **Phase 8:** cost in $.
- **Not planned:**
  - the build card;
  - editing or retracting an answer;
  - answering a card that is not in the session's last assistant reply.

## Links

- Plan: docs/specs/p5-chat-blocks/PLAN.md
- Spec and tasks: docs/specs/p5-chat-blocks/SPECS.md, docs/specs/p5-chat-blocks/tasks.md
