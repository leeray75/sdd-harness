# New feature start screen: three ways in, the GitHub ticket picker, and the idea and import paths into planning

**Parent:** none: no parent chosen
**Spec:** docs/specs/p5-new-feature-flow/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p5-new-feature-flow

## Context

New feature in the Workspace opens an empty chat today. This work adds the design's start screen (Flow0Empty): three ways in, readiness chips and "Or continue" links.

- **Start from a ticket:** an app-drawn picker of the user's assigned open GitHub issues (D54), hiding issues that already have a spec. The planner reads the chosen issue with `read_ticket`.
- **I already have a spec:** a Markdown file in the project, or pasted text. The planner checks it for gaps.
- **Describe an idea:** the message box, as today.

A ticket or spec start writes a new start line to the session, shown as a receipt. Main builds the planner's first prompt from it (D55).

## Required work

- T1 The shared contract.
- T2 The session store and the start line.
- T3 The start call and the history.
- T4 The spec-file list and the tracker filter.
- T5 IPC and main wiring.
- T6 The renderer.
- T7 e2e.
- T8 Docs.
- T9 Full check.

## Acceptance criteria

- **AC1:** D55 is recorded, with the notes under D51, D53 and D54.
- **AC2:** The New item with no session shows the start screen: the heading, the three chips, the three cards and Or continue, with the message box below.
- **AC3:** Readiness:
  - no model disables every card with its reason;
  - an unreachable project disables them with the read-only text;
  - a tracker that is not connected turns the ticket card into Connect GitHub, which opens the Tracker dialog.
- **AC4:** The picker lists the assigned issues without a spec, searches, refreshes, and shows the loading, empty and fixed error states, plus the plain-text note.
- **AC5:** Use this ticket starts a session with the `Picked #n · title` receipt and the exact ticket prompt, and `read_ticket` reaches the tracker.
- **AC6:** A project Markdown file or pasted text starts a session with its receipt and exact prompt. The file list keeps its limits, and bad or missing paths are refused before any write.
- **AC7:** Describe an idea focuses the message box, and a typed send works as before.
- **AC8:** The start call refuses as `send` does, before any write, and logs one line with no path, title, number or text.
- **AC9:** A start line is accepted first-only, and a bad one is skipped and counted. Later turns send the start prompt once.
- **AC10:** No typed command is needed. Tokens only, real form elements, the focus ring and Escape-to-Back. The screen is compared by eye with Flow0Empty and Flow1Start at 1440×900, with the kept differences recorded.
- **AC11:** Network calls are made in main only. The tests use the fake servers only, and `env-boundary` holds.
- **AC12:** Every doc of Design §10 is updated in the same change.
- **AC13:** typecheck, lint, format:check, test and e2e pass.

## Out of scope

- The documents pane, the Next bar and the stage stepper (phase 6).
- Tracker writes (v1.1, D8), Jira, and the Models page (phase 8).
- Files outside the project, the OS file dialog, and online documents.

## Links

- Plan: docs/specs/p5-new-feature-flow/PLAN.md
- Spec and tasks: docs/specs/p5-new-feature-flow/SPECS.md, docs/specs/p5-new-feature-flow/tasks.md
