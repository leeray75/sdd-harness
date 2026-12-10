# The Builds page's Activity log: the build's tool calls, rule events and app events, recorded and filtered

**Parent:** none: no parent chosen
**Spec:** docs/specs/p7-activity-log/SPECS.md
**Repo and base branch:** sdd-harness, base `main`, feature branch `feature/p7-activity-log`

## Context

F5 asks the build screen for an activity log with All, Files, Tests and Rules filters and red Rule lines. Today a build's tool calls and rule events only go to the app log, and the build loop's steps are recorded nowhere.

This work does four things:
- records the build's events per feature, in a new app-data store (D62: the latest build only, capped at 2,000 records, deleted at close);
- pushes them to the window;
- shows them in the Builds page's side panel as the Activity log;
- adds the filters, with rule lines marked by text as well as colour.

## Required work

- T1 Records and the derivation
- T2 Recorder and runner hooks
- T3 Build-loop app events
- T4 The store
- T5 Wiring, call and push
- T6 The Activity panel
- T7 e2e
- T8 Design check
- T9 Docs

## Acceptance criteria

- **AC1:** D62 records:
  - the app-data store;
  - the latest-build lifetime, the 2,000-record cap and the delete at close;
  - the batched writes;
  - the options not taken.
- **AC2:** Every tool call (allowed and refused), every denial, revert and proxy-only network event, and every build-loop app event is recorded with its time, job and fields. Unit-tested.
- **AC3:** The store batches writes, trims to 2,000, clears at Start build, deletes at close, and skips bad lines. Unit-tested.
- **AC4 (F5):** The Activity panel shows the lines, newest at the bottom, live within 2 s (e2e).
- **AC5 (F5):** The All, Files, Tests and Rules filters are right. Rule lines show the "rule" actor and a "blocked:" text. Unit tests and an e2e.
- **AC6:** Nothing secret is recorded: no argument values beyond the sanitized target, no file content, no command output. Unit-tested. The env-boundary test passes.
- **AC7:** Tokens only, real buttons, a labelled group with `aria-pressed`, status never colour alone, WCAG 2.2 AA.
- **AC8:** typecheck, lint, format:check and `pnpm test` pass locally.
  - The e2e passes on CI.
  - A local e2e runs only after the user is asked, or while they have pre-approved it.
  - The 1440 by 900 capture is compared with Build.png, and the kept differences are listed in design-notes §7.
- **AC9 (docs):**
  - CHANGELOG under `## [Unreleased]`;
  - D62;
  - design-notes §6 and §7;
  - workflow-engine.md;
  - CLAUDE.md;
  - the other stale docs;
  - the progress file's follow-ups.

## Out of scope

- The decision screens (p7-decision-screens).
- Elapsed and cost.
- Policy, gate or rule changes.
- The reviewer's streamed text.
- Test counts from command output.
- Planner chat activity.
- Activity after the close.

## Links

- Plan: docs/specs/p7-activity-log/PLAN.md
- Spec and tasks: docs/specs/p7-activity-log/SPECS.md, docs/specs/p7-activity-log/tasks.md
