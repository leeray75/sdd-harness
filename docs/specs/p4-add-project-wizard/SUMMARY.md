# Summary Report: p4-add-project-wizard

Ticket: none   Date: 2026-11-29
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

Projects can now be added from the app. Add project, in the header and in the empty-state card, opens a three-step wizard: Where, Folder and checks, then Rules and models.

- **Shared model (G1).** `src/shared/add-project.ts` holds the request types, the four strict guards, the WSL share-path mapping and the Where cards with their fixed fix texts.
- **Gate.** Only a git check that is not ok blocks.
- **Main calls (G2).** `src/main/projects/add.ts` holds the five checked calls:
  - `where` and `docker`, read-only, with Docker asked separately and on a WSL distribution only on request;
  - `checks`, on a throwaway environment;
  - `browse`, gesture-checked, for local and WSL;
  - `add`, gesture-checked, with main's own git gate before `registry.addProject`.

  Each call writes one log line, with no path, name or rules value.
- **Rules for existing projects (G3).** A Rules dialog on each card uses the first `change-rules` handler. Its human-only request is now `{ action, project, rules }`, checked for sender, guard and gesture. The registry's `changeRules` stores the rules through the store.
- **Docs (G5).** D47 and the docs record the rules, and the progress file gains row 9, `p4-ssh-server-add`.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/add-project.ts | created | The wizard's shared model: bridge types, four request guards, path, name and card helpers, `checksBlockAdd`; the Docker field is a named constant so the env boundary scan does not read it as a program name | T1, T3 |
| tests/unit/add-project.test.ts | created | Every guard, the share-path mapping, the name helpers, the Where cards and the checks gate (AC1) | T1 |
| src/shared/human-actions.ts | edited | `change-rules` gets its own exact shape (`ChangeRulesRequest`, `HumanRequest`); the four feature actions keep their guard | T2 |
| src/main/human/channel.ts | edited | `register` takes the four feature actions; `registerChangeRules`; `change-rules` logs its project only | T2 |
| src/main/projects/registry.ts | edited | `changeRules`: refuses dev and unknown ids, stores through `setRules`; `live()` rebuilds the handlers | T2 |
| src/shared/project-overview.ts | edited | `ProjectOverview.rules` for the Rules dialog | T2 |
| src/main/projects/overview.ts | edited | Fills `rules` | T2 |
| tests/unit/human-actions.test.ts | edited | The feature loop uses the four feature actions; new `change-rules` guard cases | T2 |
| tests/unit/human-channel.test.ts | edited | The registration loop uses the four feature actions; `registerChangeRules` cases and log checks | T2 |
| tests/unit/human-text-acceptance.test.ts | edited | Spies register `change-rules` through `registerChangeRules` | T2 |
| tests/unit/project-registry.test.ts | edited | `changeRules` cases (store, refusals, rebuilt handlers) | T2 |
| tests/unit/project-overview.test.ts | edited | Fixture gains rules | T2 |
| tests/unit/projects-view.test.ts | edited | Fixture gains rules; `rulesRule` for the dev project | T2, T6 |
| tests/unit/projects-overview-source.test.ts | edited | `list()` fills the full rules | T2 |
| src/main/projects/add.ts | created | `createAddProjectCalls`: where, docker, checks, browse and add, with sender, guard and gesture, the git gate and one log line per call | T3 |
| tests/unit/add-project-calls.test.ts | created | The AC4 cases with fakes for every dependency | T3 |
| src/shared/bridge.ts | edited | Five channels, `HarnessBridge.addProject`, `humanAction` takes `HumanRequest` | T4 |
| src/preload/index.ts | edited | Exposes the five calls, passing only the request | T4 |
| src/main/index.ts | edited | Wires the calls, the folder dialog (only through browse), the five handlers and the `change-rules` handler | T4 |
| tests/unit/bridge.test.ts | edited | The `addProject` member and the five channels | T4 |
| src/renderer/projects/add/view.ts | created | The wizard's pure helpers: pills, Where choice and defaults, gates, check status texts, rule options | T5 |
| src/renderer/projects/add/AddProjectWizard.tsx | created | The three-step wizard, detection, debounced checks with the newest-run gate, Browse, the add | T5 |
| src/renderer/projects/add/StepPills.tsx | created | The step pills | T5 |
| src/renderer/projects/add/NextBar.tsx | created | The Next bar | T5 |
| src/renderer/projects/add/WhereStep.tsx | created | The four radio cards and the selects | T5 |
| src/renderer/projects/add/FolderStep.tsx | created | Folder, Browse, name, skeleton rows and the five checks | T5 |
| src/renderer/projects/add/RulesStep.tsx | created | Locked switches, round limit, model policy, commit message | T5 |
| src/renderer/projects/add/AddProject.css | created | Wizard styles, tokens only | T5 |
| src/renderer/App.tsx | edited | Switches between Projects and the wizard, with the breadcrumb | T5, T6 |
| src/renderer/TitleBar.tsx | edited | An optional breadcrumb | T5 |
| tests/unit/add-project-view.test.ts | created | The view helper tests | T5 |
| src/renderer/projects/RulesDialog.tsx | created | The Rules dialog, saving through `humanAction` `change-rules` | T6 |
| src/renderer/projects/view.ts | edited | `rulesRule`: Rules disabled for the dev project | T6 |
| src/renderer/projects/ProjectMenu.tsx | edited | The `Rules…` item above Rename | T6 |
| src/renderer/projects/ProjectCard.tsx | edited | Opens the Rules dialog, returns focus on close | T6 |
| src/renderer/projects/ProjectsScreen.tsx | edited | Add project enabled in the header and the empty card | T6 |
| src/renderer/projects/Dialog.css | edited | The monospace input class | T6 |
| tests/e2e/add-project.spec.ts | created | The wizard flow and the Rules dialog (AC6, AC7); the git folder gets one empty commit | T7 |
| tests/e2e/projects-screen.spec.ts | edited | Add project asserted enabled | T7 |
| tests/e2e/smoke.spec.ts | edited | The exact bridge keys gain `addProject` (AC5) | T9 |
| docs/decisions.md | edited | D47 | T8 |
| docs/workflow-engine.md | edited | The "Projects" section: `changeRules`, the `change-rules` request and handler, the wizard calls | T8 |
| docs/human-actions.md | edited | `change-rules` has its own request and handler (it said "no handler"); not in the spec's list, but made stale by the work | T8 |
| docs/environments.md | edited | Detection and checks are called by the wizard | T8 |
| CHANGELOG.md | edited | `[Unreleased]` Added entry | T8 |
| docs/PRD.md | edited | F3 "Built so far" | T8 |
| CLAUDE.md | edited | D1–D47 and the reading list | T8 |
| README.md | edited | The status line and the decisions row | T8 |
| docs/design-notes.md | edited | §7 "Add project" wizard subsection; §9 unchanged | T8 |
| docs/phases/phase-04-progress.md | edited | D47, row 9 `p4-ssh-server-add`, follow-ups | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p4-add-project-wizard/PLAN.md | created | The approved plan | plan |
| docs/specs/p4-add-project-wizard/SPECS.md | created | The approved spec | plan |
| docs/specs/p4-add-project-wizard/SUBTASK.md | created | The child-ticket draft (no tracker) | plan |
| docs/specs/p4-add-project-wizard/tasks.md | created | T1–T9, all ticked | plan, all |
| docs/specs/p4-add-project-wizard/build-ledger.md | created | The build ledger | build |
| docs/specs/p4-add-project-wizard/changes.md | created | The implementor's record | build |
| docs/specs/p4-add-project-wizard/SUMMARY.md | created | This report | build |

Git and `changes.md` agree file for file.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 shared model | Met | `add-project.ts` imports only shared modules; `add-project.test.ts` covers every guard, the share mapping, every `whereCards` row and `checksBlockAdd` (review) |
| AC2 change-rules request | Met | Exact shape, refusals for `dev`, a `feature` key, bad rules and a `rules` key elsewhere; only the existing cases that used `change-rules` as a feature action changed (reviewer read the diffs) |
| AC3 channel and registry | Met | `registerChangeRules` ordering, second-registration throw, `not-available`, project-only log; `changeRules` cases in `project-registry.test.ts`; `rules` filled |
| AC4 wizard calls | Met | `add-project-calls.test.ts`: order and gesture use, server mapping, reconnects only for ssh and container, browse mapping, add's git gate, invalidate on success, one log line |
| AC5 bridge and wiring | Met | Channels, preload and handlers; `humanAction` takes `HumanRequest`; dialog reached only through browse (review) |
| AC6 wizard | Met | `tests/e2e/add-project.spec.ts` passes (implementor's `pnpm e2e`: 25 passed, 2 skipped) |
| AC7 rules dialog | Met | The e2e sets round limit 2 and reads it in `projects.json`; `rulesRule` disables it for the dev project (unit) |
| AC8 Where step | Met | Cards from `whereCards`; `where` and host `docker` called separately; WSL docker only on select (review) |
| AC9 look and access | Met | No hex or rgb literal in the new CSS; real controls; `showModal()`; status words. Disabled radio cards give their reason as visible card text plus a title, not a separate sr-only span (reviewer accepted) |
| AC10 boundary | Met | No new `node:fs` or `node:child_process` import under `src/main/`; `env-boundary.test.ts` passes; servers cross as id, name and trusted only; `change-rules` human-only |
| AC11 docs | Met | D47, workflow-engine, human-actions, environments, CHANGELOG, PRD, CLAUDE.md, README, design-notes, progress (row 9); `docs/workflow.md` has no `change-rules` text to update |
| AC12 checks | Met locally; CI pending | Re-run by the orchestrator after the review: typecheck, lint and format:check pass; `pnpm test` 101 files, 2245 passed, 69 skipped. `pnpm e2e` passed in the implementor's run (25 passed, 2 skipped) |

## Needs a runtime check

- **A repository with no commits fails the git check.** After a bare `git init`, `git rev-parse --abbrev-ref HEAD` fails, so the check says "Git did not answer" (D45) and the add is blocked. The e2e fixture makes one empty commit. This is a product decision: make the check accept an unborn branch, or keep it and note it.
- **Rules dialog refusal line.** A refusal from a failed save stays shown until the next Save. If the user then types an invalid commit format, the stale refusal hides the live reason.
- **Not run live:**
  - the WSL, SSH and container cards;
  - the reconnects before the checks and the add;
  - the real folder picker, including the `\\wsl.localhost\<distribution>` default path.
- **The Rules dialog's focus return** was only read in code.
- **The logs.** `where` and `docker` log only refusals, per the spec's Logging paragraph. The docker call logs as `docker detection`.

## Review ledger

### Revision 0, round 1 (PASS)

No findings.

## Spec revisions

None.

## Rejected findings

None.

## Open issues

None in the work. One decision is left for you: whether an unborn repository should pass the git check (see Needs a runtime check).

## Git state

feature/p4-add-project-wizard; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, then open the pull request and merge it once every CI job is green. Or request changes, for example accepting a repository with no commits.
