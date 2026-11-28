# Projects screen: cards with stage and one action, Needs you panel, Reconnect, Rename and Remove

**Parent:** none: no parent chosen
**Spec:** docs/specs/p4-projects-screen/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p4-projects-screen

## Context

F3 needs a Projects screen, but the renderer is an empty shell, and nothing that crosses the bridge reaches the projects. This work adds:

- a shared overview model with pure derivations for cards, Needs you, Running and Shipped this week;
- a main-side overview that recomputes only on watcher refreshes, state changes and actions, and pushes a change event (no polling);
- a read-only list call, and a gesture-checked project action call for Rename, Remove and Reconnect;
- the app shell's rail, with the Projects screen as home.

Only Reconnect, Rename and Remove work. The other actions are shown disabled until the workspace and build view exist. The rules are recorded as D46.

## Required work

- T1 Shared model and guard
- T2 Watcher and registry
- T3 Overview source
- T4 Action handler
- T5 Bridge and main wiring
- T6 Renderer
- T7 e2e
- T8 Docs
- T9 Full checks

## Acceptance criteria

- **AC1 — Shared model:** `src/shared/project-overview.ts` has no Node, Electron or DOM import and exports the types, labels, derivations and guard of Design §1–2. Unit tests cover every row of the `cardView` table and every derivation, and no derived text contains a node id.
- **AC2 — Guard:** `parseProjectActionRequest` accepts exactly the three request shapes and refuses:
  - extra or missing keys;
  - a non-plain object;
  - a bad project id;
  - a non-string or over-long name;
  - an unknown action.

  Its reasons never contain a value from the input (unit tests).
- **AC3 — Watcher and registry:**
  - `onRefresh` fires after each completed refresh, even with an unchanged value, never after `close()`, and a throw from it is contained;
  - the registry's `onSpecsRefresh` reports the project id, and `renameProject` renames through the store and refuses the dev project and unknown ids;
  - the existing registry and watcher tests pass with the new `startLock` signature.
- **AC4 — Overview source:** unit tests show:
  - recompute only on a refresh, a state change, `invalidate` or a first `list`;
  - one `onChanged` per finished recompute;
  - no scan for an unreachable project or a null environment (the fake counts scans), with the last facts kept;
  - shipped limited to 7 days;
  - a throwing scan keeping the previous facts;
  - concurrent requests merged;
  - removed projects dropped;
  - silence after `close()`;
  - `list()` never rejecting.
- **AC5 — Action handler:** unit tests show:
  - the order sender, then guard, then gesture, with no gesture consumed on an untrusted or invalid call;
  - each action calling its registry method;
  - fixed reasons for each refusal and for a throw;
  - `invalidate` only after success;
  - exactly one log line per call, never containing the name;
  - `list` rejecting an untrusted sender.
- **AC6 — Bridge:**
  - the two invoke channels and the event channel are in `bridge.ts`, exposed by the preload, and handled or sent in `src/main/index.ts`;
  - `onChanged`'s callback gets no IPC event;
  - `HARNESS_USER_DATA` is honoured only unpackaged, with an absolute path, before the stores load.
- **AC7 — Screen:** the e2e test passes on the seeded store. It shows:
  - Projects as home;
  - the rail state;
  - the filter counts;
  - the card's state text, the disabled decision action with its reason, and the stage bar label;
  - the Needs you item;
  - Rename updating the card;
  - Remove confirming, then dropping the card and leaving the folder on disk;
  - the dev card's disabled menu items;
  - the empty state on a second launch.
- **AC8 — Unreachable:** unit tests on the pure model show:
  - the unreachable card is "Can't reach the folder" with an enabled Reconnect;
  - Rename is disabled with "Reconnect first";
  - Remove stays enabled;
  - an unreachable project adds nothing to Needs you or Running.

  The card code wires Reconnect to `projects.action({ action: 'reconnect', … })` and shows a refusal in a `role="alert"` line (reviewed in code).
- **AC9 — Look and access:**
  - the renderer CSS uses only token variables (no hex literal in the new CSS files);
  - every control is a real `button`, `input` or `dialog`;
  - each disabled action has a visible-on-hover title and an sr-only reason;
  - the dialogs use `showModal()` and return focus;
  - the existing design-token e2e test passes.
- **AC10 — Boundary:** no new file under `src/main/` imports `node:fs`, `node:fs/promises` or `node:child_process`, and `tests/unit/env-boundary.test.ts` passes. No new agent tool, and no human-only action is added or wired; the human channel is unchanged.
- **AC11 — Docs:**
  - D46 is in `docs/decisions.md`;
  - the workflow-engine "Projects" section is updated;
  - the CHANGELOG `[Unreleased]` entry;
  - PRD F3 "Built so far", CLAUDE.md (D1–D46, the reading list, `HARNESS_USER_DATA`), README and the progress follow-ups are updated;
  - the design-notes, the phase doc and `workflow.md` are checked, and no doc is stale.
- **AC12 — Checks:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.

## Out of scope

- Wiring Approve spec, Approve spec again, Decide, Review result, Watch build, Start build, Continue planning or New feature. They open in the workspace (phase 5) or the build view (phase 7). `buildOptionsFor` keeps no caller.
- Running `runProjectChecks` from this screen; the wizard (row 8) shows the checks.
- Rules editing and the `change-rules` handler; the Add project wizard (row 8). Add project is shown disabled.
- Read-only sessions: there are no sessions yet (phase 5). The unreachable card's read-only look is the whole of it here.
- The Workspace, Builds and Models screens; their rail items are disabled.
- Feature titles: the card shows the feature slug.
- Seeing changes to a spec folder that the project's watcher does not watch (see the Design's "Freshness").

## Links

- Plan: docs/specs/p4-projects-screen/PLAN.md
- Spec and tasks: docs/specs/p4-projects-screen/SPECS.md, docs/specs/p4-projects-screen/tasks.md
