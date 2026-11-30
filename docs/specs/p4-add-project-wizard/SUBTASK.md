# Add project wizard (where, folder and checks, rules and models) and the Rules dialog

**Parent:** none: no parent chosen
**Spec:** docs/specs/p4-add-project-wizard/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p4-add-project-wizard

## Context

The Projects screen (D46) lists projects, but Add project is disabled. Nothing in the renderer reaches the store's add, `detectWsl`, `detectDocker` or `runProjectChecks`, and the human-only `change-rules` action has no handler. This work adds:

- a three-step Add project wizard for This computer, WSL, a saved SSH server or a running dev container;
- its checked main-side calls (detection, checks, browse and add, with main's own git gate);
- a Rules dialog for existing projects, through the first `change-rules` handler, whose request becomes `{ action, project, rules }`;
- Add project, enabled.

The rules are recorded as D47. Adding an SSH server is split off as row 9, `p4-ssh-server-add`.

## Required work

- T1 Shared model and guards
- T2 change-rules request, channel and registry
- T3 Wizard calls in main
- T4 Bridge, preload and main wiring
- T5 Wizard UI
- T6 Rules dialog and Add project
- T7 e2e
- T8 Docs
- T9 Full checks

## Acceptance criteria

- **AC1 — Shared model:** `src/shared/add-project.ts` has no Node, Electron or DOM import and exports the types, guards and helpers of Design §1. Unit tests cover:
  - each guard's acceptance and every refusal kind, with no reason containing input text;
  - the share-path mapping cases;
  - every `whereCards` row;
  - `checksBlockAdd` (only a non-ok git check blocks).
- **AC2 — change-rules request:** `parseHumanActionRequest` accepts `{ action: 'change-rules', project, rules }` exactly and refuses `dev`, a `feature` key, bad rules, and a `rules` key on any other action. The four other actions parse exactly as before. Only these existing test cases may change: the ones that send `change-rules` with a `feature` or register it with `register`. In `tests/unit/human-actions.test.ts` and `tests/unit/human-channel.test.ts` they move to the four feature actions plus new `change-rules` cases. Every other existing guard and channel case passes unchanged.
- **AC3 — Channel and registry:**
  - `registerChangeRules` registers one handler, runs it after the sender, guard and gesture checks, and answers `not-available` without one;
  - its log line names the project and no rules value;
  - `registry.changeRules` stores through `store.setRules`, refuses `dev` and unknown ids, and a later request uses handlers built from the new rules (unit tests);
  - `ProjectOverview.rules` is filled.
- **AC4 — Wizard calls:** unit tests with fakes show:
  - the order sender, guard, gesture for browse and add, with no gesture used on an untrusted or invalid call;
  - `where` exposes only id, name and trusted per server;
  - `docker` and `checks` behave as in Design §4, with the reconnect only for `ssh` and `container`;
  - `browse` maps or refuses WSL picks and returns null on a cancel;
  - `add` refuses a non-ok git check without calling the registry, passes the store's refusals on, refuses a throw with the fixed reason, and invalidates only on success;
  - exactly one log line per call, never with a path, name or rules value.
- **AC5 — Bridge and wiring:**
  - the five channels are in `bridge.ts`, exposed by the preload, and handled in `src/main/index.ts`;
  - `humanAction` takes `HumanRequest`;
  - the `change-rules` handler is registered and calls `registry.changeRules`, then invalidates the overview;
  - the folder dialog is opened only from the browse call.
- **AC6 — Wizard:** the e2e test passes:
  - the empty-state Add project opens the wizard;
  - This computer is chosen;
  - a plain folder fails the git check and blocks Continue with its reason;
  - the git folder passes and names the project;
  - the rules step shows the locked switches and round limit 3;
  - Add project returns to Projects with the new card.
- **AC7 — Rules dialog:** the e2e test changes the round limit to 2 through `Rules…`, and the store file then holds it. `Rules…` is disabled for the dev project (unit test on the menu rules, or e2e).
- **AC8 — Where step:** the card texts and availability come from `whereCards`. Docker detection is a separate call, so the other cards never wait for it, and a WSL Docker host is detected only when picked (reviewed in code; helpers unit tested).
- **AC9 — Look and access:**
  - the new CSS uses token variables only, with no hex literal (grep);
  - every control is a real `button`, `input`, `select`, `label` or `dialog`;
  - each disabled control has a title and an sr-only reason;
  - the dialog uses `showModal()` and returns focus;
  - status icons carry words;
  - the design-token e2e passes.
- **AC10 — Boundary:**
  - no new file under `src/main/` imports `node:fs`, `node:fs/promises` or `node:child_process`, and `tests/unit/env-boundary.test.ts` passes;
  - no agent tool reaches any new call, and `change-rules` stays human-only (sender, guard, gesture);
  - no secret, host-key value or server address crosses the bridge.
- **AC11 — Docs:** D47; the workflow-engine "Projects" section; `docs/workflow.md` and `docs/environments.md` where stale; CHANGELOG; PRD F3; CLAUDE.md (D1–D47, the reading list); README; design-notes §7; and the progress file (D47, row 9, follow-ups) are all updated, and the phase doc is checked.
- **AC12 — Checks:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.

## Out of scope

- Adding or editing an SSH server, its password or passphrase, and the host-key fingerprint confirm and trust (row 9, `p4-ssh-server-add`).
- Opening the project after the add (the workspace, phase 5), and sessions.
- Connecting a tracker; model routing behind the policy (phase 8); the Custom model policy (shown, disabled).
- Browsing a folder on an SSH server or in a container; building or starting a container (D44); running the test command (D45).
- Editing the rules of the dev project (it is not in the store).

## Links

- Plan: docs/specs/p4-add-project-wizard/PLAN.md
- Spec and tasks: docs/specs/p4-add-project-wizard/SPECS.md, docs/specs/p4-add-project-wizard/tasks.md
