# Workspace shell: page navigation, sidebar and the unreachable read-only state

**Parent:** none: no parent chosen (Phase 5 row 1)
**Spec:** docs/specs/p5-workspace-shell/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main, feature branch feature/p5-workspace-shell

## Context

The app has one live page, Projects, and the rail's other items are disabled. The Workspace, where a feature is planned and chatted about, has no frame yet: no navigation between pages, no sidebar of a project's features, and no place for a chat. This work adds navigation between the four pages and the Workspace as Flow0Empty and Flow1Start draw it (D50). The sidebar has the project switcher, New feature, search, In progress and History, all from the pushed overview. A main column holds the feature title and an empty chat area. An unreachable project is read-only with Reconnect, and the Projects screen's Continue planning and New feature open the Workspace.

## Required work

- T1: Overview history.
- T2: Sidebar derivations.
- T3: Pages, rail and title bar.
- T4: Workspace screen and sidebar.
- T5: Shortcuts.
- T6: Projects screen opens the Workspace.
- T7: e2e.
- T8: Docs.
- T9: Full check.

## Acceptance criteria

- **AC1:** Navigation.
  - The rail shows on Builds, Projects and Models, with all four items enabled. A click, Enter or Space moves to that page, and the current item has `aria-current="page"`.
  - At 1024 px and wider the Workspace shows the sidebar and no rail. Below 1024 px it shows the rail and no sidebar.
  - "All projects" opens Projects, and "Models & settings" opens Models.
- **AC2:** The title bar names the page per Design §2. On the Workspace it shows the selected project's name and location, with the location as the current crumb.
- **AC3:** At 1440×900 the sidebar matches Flow0Empty's `<aside>`:
  - the order and the sizes;
  - the active-item style and the amber word;
  - the section labels;
  - the foot link.

  It uses tokens only, which `design-tokens` checks. The kept differences are listed in design-notes §7.
- **AC4:** In progress shows each open feature of the selected project with the word, tone and next step of Design §3's table, newest first. History shows every closed feature with SUMMARY.md, newest first, with `shipped · <date>`, older than 7 days included. Both update within 2 s of a spec folder change, through the pushed overview, with no polling.
- **AC5:** Search filters both lists by feature name, ignoring case. The switcher lists every project and changes the selected project and both lists. Arrow keys, Enter, Esc (which returns focus to the trigger) and a click outside all work.
- **AC6:** Shortcuts.
  - Ctrl/Cmd+P opens the switcher, and Ctrl/Cmd+N adds and selects the New feature item, from any page, switching to the Workspace.
  - Selecting a feature sets the `h1` to its name.
  - The New feature item is "start · Pick where it comes from".
- **AC7:** For an unreachable selected project:
  - the switcher shows "Can't reach the folder" with Reconnect;
  - the Workspace shows the read-only banner with Reconnect;
  - New feature is disabled, with its reason as the title and as an sr-only description;
  - Reconnect sends the gesture-checked `reconnect` action, and a refusal is shown in a `role="alert"` line.
- **AC8:** On the Projects screen, Continue planning opens the Workspace on that project with the feature selected, and New feature opens it with the New feature item selected. The other later actions are still disabled with `LATER_REASON`.
- **AC9:** No step needs a typed command (D11). Every control is a real `button`, `input` or `label`, with a full tab order and the 2 px accent focus ring. The text pairs meet WCAG 2.2 AA.
- **AC10:** The unit tests in Design §9 and `tests/e2e/workspace.spec.ts` pass in `pnpm test` and `pnpm e2e`, with the updated `smoke`, `projects-screen` and `design-tokens`. `pnpm typecheck`, `pnpm lint` and `pnpm format:check` pass.
- **AC11:** Docs. The docs of Design §10 are done on the feature branch:
  - the CHANGELOG entry under `## [Unreleased]`;
  - D50 in `docs/decisions.md`;
  - design-notes §7 with the kept differences;
  - `docs/workflow-engine.md`'s `history`;
  - the PRD F4 "Built so far";
  - every other stale doc (CLAUDE.md, README.md, `docs/workflow.md`, the phase doc and the progress file's follow-ups).

## Out of scope

- Chat, messages, sessions and their storage (`p5-chat-sessions`), and the start screen (`p5-new-feature-flow`).
- The stage stepper, the documents pane, the Next bar, and the header's chips and Models button (phase 6).
- Builds and Models page content (phases 7 and 8).
- Chat-only History items, the Ctrl/Cmd+K action menu, and remembering the selected project across restarts.
- Any change to the gesture-checked project actions or the human-only channel, beyond calling Reconnect from new places.
- New design tokens, and a light theme.
- The Workspace becoming the page shown at launch: Projects stays the first page.

## Links

- Plan: docs/specs/p5-workspace-shell/PLAN.md
- Spec and tasks: docs/specs/p5-workspace-shell/SPECS.md, docs/specs/p5-workspace-shell/tasks.md
