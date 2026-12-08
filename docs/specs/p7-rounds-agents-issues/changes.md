# Changes: p7-rounds-agents-issues

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/build-docs.ts | edited | reviewSection writes the `Failing criteria:` line and a Problem column (cell-escaped) as the findings table's last column, so the older six-column positions stay put (G4). | T1 |
| src/shared/spec-docs.ts | edited | parseLedger reads the models of the header, and every review section with its findings and failing criteria; a table is read by its header names, and a ledger without the Problem column gives null problems (G4, AC4). | T1 |
| tests/unit/build-docs.test.ts | edited | Expectations for the Problem column and the Failing criteria line; the header test now checks the models and reviews. | T1 |
| tests/unit/spec-docs-parse.test.ts | edited | Added the new-format, old six-column and p7-tasks-panel ledger reads; the two full-object expectations gained the new fields. | T1 |
| tests/unit/build-tasks.test.ts | edited | Added the new-format versus old-format rows check and the p7-tasks-panel ledger derivation (AC4). | T1 |
| src/shared/build-main.ts | created | The pure main-column derivation: round cards, agent cards, issue rows, files summary and rows (G8). It imports effectiveTools from the pure policy module src/main/policy/tightening.ts, the one cross-layer import (no Node API). | T2 |
| tests/unit/build-main.test.ts | created | Unit tests for every round state, agent status, issue status (raised again, old ledger), a removed tool, the files match and both flags, and the purity of the module (AC1 to AC3, AC5). | T2 |
| src/shared/bridge.ts | edited | Added the LineCount type and FeatureDocs.lineCounts (G5). | T3 |
| src/main/git/git.ts | edited | Added diffStat (tracked numstat against HEAD plus each untracked file's count through the launcher), the numstatOf and untrackedCountOf parsers, and the exitOneIsOk launch option so `diff --no-index` exit 1 is an answer (G5). | T3 |
| src/main/env/types.ts | edited | GitPart gained diffStat (G5). | T3 |
| src/main/env/local.ts | edited | The local git part exposes diffStat (G5). | T3 |
| src/main/env/ssh.ts | edited | The SSH git launcher accepts exit 1 only for a call that sets exitOneIsOk (G5). | T3 |
| src/main/env/wsl.ts | edited | The WSL git launcher accepts exit 1 only for a call that sets exitOneIsOk (G5). | T3 |
| src/main/env/container.ts | edited | The container git launcher accepts exit 1 only for a call that sets exitOneIsOk (G5). | T3 |
| src/main/workflow/feature-docs.ts | edited | lineCountsOf reads the counts at the implementing, reviewing and build-done nodes and returns FeatureDocs.lineCounts; null elsewhere or on failure (G5). No IPC call added. | T3 |
| tests/unit/git.test.ts | edited | Parser tests (rename, binary, untracked, empty) and real-git diffStat tests (tracked, rename, binary, untracked, ignored, not-a-repo, no commit) (AC5). | T3 |
| tests/unit/feature-docs-lines.test.ts | created | The node rule, the failed and thrown reads, and the lineCounts field of readFeatureDocs (AC5). | T3 |
| tests/unit/project-checks.test.ts | edited | The fake git part gained diffStat so the GitPart type holds (T3). | T3 |
| src/shared/bridge.ts | edited | FeatureBuild gained changesText, so the Builds page reads changes.md with the documents read (G5). | T4 |
| src/main/workflow/feature-docs.ts | edited | Reads changes.md into FeatureBuild.changesText, beside the ledger (G5). | T4 |
| src/renderer/builds/BuildMain.tsx | created | The main column's four sections: RoundCards, AgentCards, IssuesTable and FilesChanged, drawn from build-main.ts with text for every status (G1 to G3, G5, AC7). | T4 |
| src/renderer/builds/BuildMain.css | created | The main column's styles from Build.dc.html's values, through tokens only; the spinner stops under prefers-reduced-motion; a focus ring on the scrollable issues table (AC7). | T4 |
| src/renderer/builds/BuildsPage.tsx | edited | The placeholder is replaced by the main column; the container derives it with buildMainOf, reads build.state with the documents, and draws the page's own Next bar through the shared calls and nextBarOf (G1 to G6). | T4, T5 |
| src/renderer/builds/BuildsPage.css | edited | Removed the placeholder's rule, which no longer draws. | T4 |
| tests/unit/builds-page-render.test.ts | edited | The placeholder assertion now checks the four sections; the buildMainOf import was added. | T4 |
| tests/unit/build-main-render.test.ts | created | Render tests for each card state, the table and the files flags, the page's main column, and the page and Workspace Next bar for the same input (AC2, AC3, AC5, AC6). | T4, T5 |
| tests/unit/build-main-css.test.ts | created | The stylesheet checks: no hex or rgb or hsl colour, the reduced-motion rule and the focus ring (AC7). | T4 |
| tsconfig.node.json | edited | Excludes tests/unit/build-main-render.test.ts from the node program, as the other render tests are (its .tsx imports need the web program). | T4 |
| tsconfig.web.json | edited | Includes tests/unit/build-main-render.test.ts in the web program. | T4 |
| src/renderer/workspace/next-bar-calls.ts | created | The Next bar's shared actions (approve plan, approve spec, approve result, mark done, start, pause, resume, revise, open pull request, copy ticket) and nextBuildOf, used by the Workspace and the Builds page (G6, AC6). | T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Its handlers call the shared actions and nextBuildOf instead of their own copies; the behaviour is unchanged (G6). | T5 |
| src/renderer/App.tsx | edited | BuildsPage gets noModel, so its bar reads the same model state as the Workspace's (G6). | T5 |
| tests/e2e/build-view.spec.ts | edited | Added (g), a seeded ledger with an accepted issue, changes.md and the untracked file, checking the round cards, agents, issues table, files matching git and the page's Next bar, with a 1440 by 900 capture; and (h), a real build on the fake server whose round passes and whose files match git (AC6, AC8). Typechecked; the local run was refused by the permission check, so CI runs it. | T6 |
| CHANGELOG.md | edited | An entry under ## [Unreleased] for the main column, the ledger's Problem column and Failing criteria line, and the git line counts (AC9). | T8 |
| docs/design-notes.md | edited | §6 gained "Build main column (p7-rounds-agents-issues)"; §7 gained "Kept differences from the Build design (p7-rounds-agents-issues)", and the stale placeholder bullet of the p7-tasks-panel list now points to this feature (AC9). | T8 |
| docs/workflow-engine.md | edited | The ledger's Problem column and Failing criteria line, the main-column derivation, the diffStat read and FeatureDocs.lineCounts, the page's Next bar, and the code map entries (AC9). | T8 |
| CLAUDE.md | edited | The reading list's Build view paragraph names src/shared/build-main.ts, the components, diffStat and next-bar-calls.ts (AC9). | T8 |
| docs/phases/phase-07-progress.md | edited | The placeholder follow-up is resolved; this feature's follow-ups are added (AC9). | T8 |
| docs/specs/p7-rounds-agents-issues/tasks.md | edited | Ticked T1 to T6 and T8 after their checks passed (T6: the typecheck of the spec, the run is on CI; T8: format:check and this record). T7 stays open: its capture comes from the CI e2e. | T1, T2, T3, T4, T5, T6, T8 |
| src/renderer/builds/builds-bar.ts | created | The Builds page's Next bar handlers, all through next-bar-calls.ts; Ask for changes, Start next feature, Not now and Not yet return to the feature's chat (G6, AC6, revision 1). | T5, revision 1 |
| src/renderer/builds/BuildsPage.tsx | edited | The bar's handler block moved to builds-bar.ts; the page passes buildsBarHandlers to NextBarView, so Not now and Not yet return to the chat instead of doing nothing (G6, revision 1). | T5, revision 1 |
| src/shared/build-main.ts | edited | The files comparison leaves out the lock state file docs/specs/.sdd-state.json, as well as the feature's docs (G5, revision 1). | T2, revision 1 |
| tests/unit/build-main.test.ts | edited | Test that the lock state file is left out of git's list and of changes.md, with no "not in changes.md" flag (T2, revision 1). | T2, revision 1 |
| tests/unit/build-main-render.test.ts | edited | Test that the four return-to-chat handlers call onBackToChat and See every step opens the ledger, and that an action with no feature in view is refused (T5, revision 1). | T5, revision 1 |
| tests/e2e/build-view.spec.ts | edited | The files summary is "1 file · +3 −0 · matches git" as the app writes it; the model check now asserts the model is not "not recorded" (T6, revision 1). | T6, revision 1 |
| CHANGELOG.md | edited | The entry names the four return-to-chat buttons (AC9, revision 1). | T8, revision 1 |
| docs/design-notes.md | edited | §6 and §7 name the four return-to-chat buttons; §7 gained the differences seen in the captures (T7, revision 1). | T7, T8, revision 1 |
| docs/workflow-engine.md | edited | The Next bar and the files comparison name the return-to-chat buttons and the lock state file (T8, revision 1). | T8, revision 1 |
| docs/phases/phase-07-progress.md | edited | The follow-up names Not now and Not yet with the two exceptions (T8, revision 1). | T8, revision 1 |
| src/renderer/builds/BuildMain.tsx, src/renderer/builds/BuildsPage.tsx, src/shared/build-main.ts, tests/e2e/build-view.spec.ts, other src and tests | edited by pnpm format | Prettier rewrote formatting only in the files listed above, so that format:check passes (T8). No content change. | T8 |
