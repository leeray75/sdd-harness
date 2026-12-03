# Planner chat: each message runs the planner in main, streamed, with tokens, Stop and the No providers banner

**Parent:** none: no parent chosen (Phase 5 row 3)
**Spec:** docs/specs/p5-planner-chat/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main, feature branch feature/p5-planner-chat

## Context

The Workspace chat saves and restores the user's messages (D51), but nothing answers them:
- the planner job exists, but nothing in the app runs it;
- the job runner has no streaming and no Stop;
- there is no rule for the chat's model before phase 8;
- a chat-only session can't get a feature, because the gate refuses every planner write while no feature is open.

This work runs the planner in the main process for each message (D39), with every tool call checked by the gate. The reply streams into an assistant card with the "writing…" pill, is saved once with its token count, and can be stopped within 2 seconds.

D52 makes the dev spike config the chat's model in unpackaged runs. A packaged app, or a run with no usable config, shows the "No providers" banner and refuses a send. A chat-only session is linked to the feature whose spec folder its planner creates.

## Required work

- T1: Shared contract.
- T2: Loop and job runner.
- T3: Store.
- T4: Chat model and runs.
- T5: Main wiring and IPC.
- T6: Renderer.
- T7: e2e.
- T8: Docs.
- T9: Full check.

## Acceptance criteria

- **AC1:** D52 in `docs/decisions.md` records:
  - the chat model before phase 8 and "no model";
  - the run's start, streaming, Stop and save-at-end;
  - the link line and the new keys, amending D51;
  - the alternatives not taken in Design §1.
- **AC2:** Sending a message runs the planner. Its reply streams into an assistant card with the "writing…" pill. When it ends, the reply is saved as one line in the session file and is restored after a restart (unit and e2e scenario 1).
- **AC3:** Every planner tool call is checked by `checkToolCall` in main. A write outside the four planning files of the session's feature is refused and logged as a rule event (unit, with the scripted provider).
- **AC4:** Stop ends the run within 2 seconds. The text so far is saved with `status: "stopped"` and shows "Stopped", and the message box is enabled again (unit and e2e scenario 2).
- **AC5:** With no model (a packaged run, or an unpackaged run where `chooseSpikeProvider` refuses or the agentgateway key is missing):
  - the "No providers" banner shows on every page;
  - the message box is disabled with the fixed reason;
  - a send is refused in main with the same reason, and nothing is written (unit and e2e scenario 3).
- **AC6:** Each saved answered reply with usage shows `tokensText` of its input plus output tokens under the card, beside Copy. There is no `$` figure.
- **AC7:** In a chat-only session, the planner's first write of a planning file in a new `docs/specs/<slug>/` folder links the session to `<slug>` by a link line. The write is then allowed, and the session lists under that feature. A claim of an existing folder, or of a slug another session holds, is refused (unit and e2e scenario 5).
- **AC8:**
  - Provider, loop and turn-limit failures, and a project going unreachable, save and show the fixed text for their kind.
  - No key, header, address, request or response body appears in any push, saved line, log line or UI text. The unit tests assert this with a known key value.
- **AC9:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass. The e2e uses only the local fake server, never a network model. `env-boundary` holds for `src/main/chat/`.
- **AC10 (docs):** everything in Design §10 is done in the build on the feature branch: the CHANGELOG entry, D52, every stale doc, and the progress file's follow-ups.

## Out of scope

- Question cards, choices, receipts, event lines, progress steps and pickers (`p5-chat-blocks`).
- The real `read_ticket` source and tracker reads (`p5-tracker-read`). The planner's `read_ticket` keeps the default source, which says none is configured.
- The start screen (`p5-new-feature-flow`).
- The Models and agents screen, per-job model routing, and prices (phase 8). The cost line shows tokens only.
- The documents pane, the Next bar and the stage stepper (phase 6). Stop sits in the message box until then.
- Rewording `PLANNER_SYSTEM`, apart from the one line in Design §4.
- Sending the run's tool turns again in later runs. Only message text is kept.

## Links

- Plan: docs/specs/p5-planner-chat/PLAN.md
- Spec and tasks: docs/specs/p5-planner-chat/SPECS.md, docs/specs/p5-planner-chat/tasks.md
