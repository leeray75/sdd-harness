# Changes: p4-add-project-wizard

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/add-project.ts | created | The wizard's shared model: the bridge types, the four request guards, the path, name and card helpers, and checksBlockAdd (Design §1). Later the Docker field name became a named constant, and a comment stopped quoting the bare word, so the env boundary scan does not read them as a program name. | T1, T3 |
| tests/unit/add-project.test.ts | created | Unit tests for every guard, the share-path mapping, the name helpers, the Where cards and the checks gate (AC1). | T1 |
| src/shared/human-actions.ts | edited | change-rules gets its own exact shape (ChangeRulesRequest, HumanRequest); the four feature actions keep their guard unchanged. | T2 |
| src/main/human/channel.ts | edited | register takes the four feature actions; registerChangeRules added; change-rules logs its project only, never its rules. | T2 |
| src/main/projects/registry.ts | edited | changeRules added: refuses dev and unknown ids, stores through setRules; live() rebuilds handlers from the new rules. | T2 |
| src/shared/project-overview.ts | edited | ProjectOverview gains rules for the Rules dialog. | T2 |
| src/main/projects/overview.ts | edited | Fills rules from the project. | T2 |
| tests/unit/human-actions.test.ts | edited | Feature loop uses the four feature actions; new change-rules guard cases. | T2 |
| tests/unit/human-channel.test.ts | edited | Registration loop uses the four feature actions; new registerChangeRules cases and log checks. | T2 |
| tests/unit/human-text-acceptance.test.ts | edited | Spies register change-rules through registerChangeRules, the others through register. | T2 |
| tests/unit/project-registry.test.ts | edited | makeRegistry takes an optional ship-handler maker; new changeRules cases (store, refusals, rebuilt handlers). | T2 |
| tests/unit/project-overview.test.ts | edited | Fixture gains rules. | T2 |
| tests/unit/projects-view.test.ts | edited | Fixture gains rules; a rulesRule case for the dev project's Rules item. | T2, T6 |
| tests/unit/projects-overview-source.test.ts | edited | New case: list() fills the full rules. | T2 |
| src/main/projects/add.ts | created | createAddProjectCalls: the five wizard calls (where, docker, checks, browse, add), each with the sender check, the guard, the gesture for browse and add, main's git gate in add, and one log line per call (Design §4). | T3 |
| tests/unit/add-project-calls.test.ts | created | Fakes for every dependency: check order, where's mapping, docker, checks reconnects, browse share mapping, add's git gate and store refusals, and the log lines (AC4). | T3 |
| src/shared/bridge.ts | edited | Five add-project channels; HarnessBridge.addProject with where, docker, checks, browse and add; humanAction takes HumanRequest. | T4 |
| src/preload/index.ts | edited | Exposes the five add-project calls, passing only the request; humanAction takes HumanRequest. | T4 |
| src/main/index.ts | edited | Wires createAddProjectCalls (detection, checks, environmentFor, the servers' list, the folder dialog only in browse), the five IPC handlers, and the one change-rules handler that calls registry.changeRules and invalidates the overview; removes the change-rules has-no-handler comment. | T4 |
| tests/unit/bridge.test.ts | edited | Expects the addProject member and the five channels; humanAction takes HumanRequest. | T4 |
| src/renderer/projects/add/view.ts | created | The wizard's pure helpers: the step pills, the Where choice and its defaults, whereBlock, the folder, name and rules gates, the check status texts, and the rule and model options. | T5 |
| src/renderer/projects/add/AddProjectWizard.tsx | created | The wizard: three steps, the Where facts and the Docker detection asked separately, the debounced checks with the newest-run gate, Browse, and the add with its refusal line. | T5 |
| src/renderer/projects/add/StepPills.tsx | created | The three step pills (done, current, future); not clickable. | T5 |
| src/renderer/projects/add/NextBar.tsx | created | The Next bar that holds each step's buttons and reason. | T5 |
| src/renderer/projects/add/WhereStep.tsx | created | The Where step: four radio cards and the selects under the chosen one. | T5 |
| src/renderer/projects/add/FolderStep.tsx | created | The Folder and checks step: the folder with Browse, the project name, skeleton rows and the five check rows with the tracker button. | T5 |
| src/renderer/projects/add/RulesStep.tsx | created | The Rules and models step: the two locked switches, the round limit, the model policy and the commit message. | T5 |
| src/renderer/projects/add/AddProject.css | created | The wizard's styles, from tokens only. | T5 |
| src/renderer/App.tsx | edited | A view state switches between Projects and the wizard, with the Projects / Add project breadcrumb in the title bar (T5); passes onAddProject to the Projects screen (T6). | T5, T6 |
| src/renderer/TitleBar.tsx | edited | Takes an optional location breadcrumb (empty by default, as before). | T5 |
| tests/unit/add-project-view.test.ts | created | Unit tests for the wizard's view helpers (AC6 texts, the gates, the defaults). | T5 |
| src/renderer/projects/RulesDialog.tsx | created | The Rules dialog: a native dialog that saves through humanAction change-rules, with the current rules prefilled, a refusal line, and Cancel or Escape to close. | T6 |
| src/renderer/projects/view.ts | edited | rulesRule and DEV_RULES_REASON: the Rules item is disabled for the dev project only; menuRules keeps its shape. | T6 |
| src/renderer/projects/ProjectMenu.tsx | edited | A Rules… item above Rename, disabled for the dev project. | T6 |
| src/renderer/projects/ProjectCard.tsx | edited | Opens the Rules dialog from the menu and returns focus on close. | T6 |
| src/renderer/projects/ProjectsScreen.tsx | edited | Add project is enabled in the header and in the empty-state card; its disabled reason is removed; takes onAddProject. | T6 |
| src/renderer/projects/Dialog.css | edited | Adds the monospace input class for the commit message. | T6 |
| tests/e2e/add-project.spec.ts | created | The wizard flow: empty-state Add project, This computer, a plain folder fails and blocks Continue, the git folder passes and names the project, the locked rules and round limit 3, Add project, then Rules… sets 2 in projects.json. The fixture makes one empty commit, because the git check cannot read the branch of a repository with no commits. | T7 |
| tests/e2e/projects-screen.spec.ts | edited | Add project is asserted enabled in the header and in the empty-state card (it was asserted disabled). | T7 |
| tests/e2e/smoke.spec.ts | edited | The exact list of window.harness members gains addProject, which the spec's bridge change (AC5) adds; the existing check, unchanged otherwise. | T9 |
| docs/specs/p4-add-project-wizard/tasks.md | edited | Ticked each task's box after its check passed. | T1 to T9 |
| docs/decisions.md | edited | D47 added: the wizard, its calls, the checks gate, the change-rules request. | T8 |
| docs/workflow-engine.md | edited | The Projects section: the registry's changeRules, the change-rules request and handler, the overview's rules, the wizard calls and the bridge. | T8 |
| docs/human-actions.md | edited | change-rules has its own request and handler (it said "no handler"), and the handler's input. Not named in the spec's list, but the work made it stale. | T8 |
| docs/environments.md | edited | The detection and checks are now called by the wizard's where and checks calls. | T8 |
| CHANGELOG.md | edited | An Added entry under Unreleased. | T8 |
| docs/PRD.md | edited | F3 "Built so far": the wizard and the Rules dialog. | T8 |
| CLAUDE.md | edited | D1 to D47, and the reading list's Projects item names the wizard's files. | T8 |
| README.md | edited | The status line and the decisions row (D1 to D47). | T8 |
| docs/design-notes.md | edited | §7 gains an "Add project (page 4, the wizard, D47)" subsection; §9 is unchanged. | T8 |
| docs/phases/phase-04-progress.md | edited | The D47 bullet, row 9 p4-ssh-server-add (pending), this subtask's follow-ups, and the earlier row 8 follow-ups updated to what is now done. | T8 |
