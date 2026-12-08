# Summary Report: p7-rounds-agents-issues

Ticket: none   Date: 2026-12-07
Outcome: Clean
Review rounds: 1 of 3 in revision 1 (none in revision 0, which paused after Mode 1); revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The Builds page's main column replaces the placeholder:

- **Review rounds** (G1): a card per round of the current revision. The live round is highlighted with its phase, and later rounds read "Runs only if round n finds issues".
- **Who is working** (G2): three agent cards. Each has its model ("not used" for the reader), a status chip with text, its allowed tools from `effectiveTools` over `BASE_TOOLS`, and its denied chips.
- **Issues found** (G3): a table of each finding, with its problem, criterion, location and status (fixed in round n, checking, open or rejected).
- **Files changed** (G5): the changes.md files with their +/− counts from a new git read (`diffStat`, through the environment), checked against git. Each disagreement is flagged. The comparison leaves out the feature's own docs and the lock file.

The ledger the app writes gains a Problem column and a `Failing criteria:` line, and old ledgers still read (G4). All of this comes from one pure derivation, `src/shared/build-main.ts` (G8).

The page has its own Next bar, through handlers shared with the Workspace (`next-bar-calls.ts`) (G6). Ask for changes, Start next feature, Not now and Not yet return to the feature's chat.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/build-docs.ts | edited | `reviewSection` writes the Problem column (last, cell-escaped) and the `Failing criteria:` line | T1 |
| src/shared/spec-docs.ts | edited | `parseLedger` reads the header models and every review section with its findings and failing criteria, by header names; old tables give null problems | T1 |
| src/shared/build-main.ts | created | The pure main-column derivation: rounds, agents, issues, files; leaves out the feature's docs and `docs/specs/.sdd-state.json` | T2, rev 1 |
| src/shared/bridge.ts | edited | `LineCount`, `FeatureDocs.lineCounts`, `FeatureBuild.changesText`; no IPC call added | T3, T4 |
| src/main/git/git.ts | edited | `diffStat` (numstat against HEAD plus untracked counts), its parsers, the opt-in `exitOneIsOk` launch option | T3 |
| src/main/env/types.ts | edited | `GitPart.diffStat` | T3 |
| src/main/env/local.ts | edited | The local git part exposes `diffStat` | T3 |
| src/main/env/ssh.ts | edited | Exit 1 accepted only for a call with `exitOneIsOk` | T3 |
| src/main/env/wsl.ts | edited | Same | T3 |
| src/main/env/container.ts | edited | Same | T3 |
| src/main/workflow/feature-docs.ts | edited | Line counts at implementing, reviewing and build-done; changes.md text read beside the ledger | T3, T4 |
| src/renderer/builds/BuildMain.tsx | created | RoundCards, AgentCards, IssuesTable, FilesChanged | T4 |
| src/renderer/builds/BuildMain.css | created | Styles from Build.dc.html, tokens only, reduced motion, focus ring | T4 |
| src/renderer/builds/BuildsPage.tsx | edited | Placeholder replaced by the main column; the page's Next bar | T4, T5 |
| src/renderer/builds/BuildsPage.css | edited | Placeholder rule removed | T4 |
| src/renderer/builds/builds-bar.ts | created | The page's Next bar handlers through the shared calls; four buttons return to the chat | T5, rev 1 |
| src/renderer/workspace/next-bar-calls.ts | created | The Next bar actions shared by the Workspace and the Builds page | T5 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Its handlers call the shared actions; behaviour unchanged | T5 |
| src/renderer/App.tsx | edited | Passes `noModel` to the Builds page | T5 |
| tests/unit/build-docs.test.ts | edited | Problem column and Failing criteria line | T1 |
| tests/unit/spec-docs-parse.test.ts | edited | New-format, old and p7-tasks-panel ledger reads | T1 |
| tests/unit/build-tasks.test.ts | edited | Same rows from old and new formats | T1 |
| tests/unit/build-main.test.ts | created | Every round, agent and issue state; removed tool; files flags; lock-file exclusion | T2, rev 1 |
| tests/unit/git.test.ts | edited | numstat parse and real-git `diffStat` tests | T3 |
| tests/unit/feature-docs-lines.test.ts | created | The node rule, failed reads, `lineCounts` | T3 |
| tests/unit/project-checks.test.ts | edited | The fake git part gains `diffStat` | T3 |
| tests/unit/builds-page-render.test.ts | edited | The four sections replace the placeholder check | T4 |
| tests/unit/build-main-render.test.ts | created | Card states, table, files flags, Next bar parity, return-to-chat buttons | T4, T5, rev 1 |
| tests/unit/build-main-css.test.ts | created | No raw colours, reduced motion, focus ring | T4 |
| tests/e2e/build-view.spec.ts | edited | Tests (g) and (h): main column, files matching git, the page's Next bar, captures | T6 |
| tsconfig.node.json | edited | Excludes the new render test | T4 |
| tsconfig.web.json | edited | Includes the new render test | T4 |
| CHANGELOG.md | edited | `## [Unreleased]` entry | T8 |
| CLAUDE.md | edited | The reading list names `build-main.ts`, the components, `diffStat`, `next-bar-calls.ts` | T8 |
| docs/design-notes.md | edited | §6 "Build main column"; §7 kept differences (p7-rounds-agents-issues) from the captures | T7, T8 |
| docs/workflow-engine.md | edited | The ledger columns, the derivation, `diffStat` and `lineCounts`, the page's Next bar | T8 |
| docs/phases/phase-07-progress.md | edited | Follow-ups | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p7-rounds-agents-issues/PLAN.md | created | The approved plan | — |
| docs/specs/p7-rounds-agents-issues/SPECS.md | created | The spec, revised once (revision 1) | — |
| docs/specs/p7-rounds-agents-issues/SUBTASK.md | created | The child-ticket draft (tracker none, not published) | — |
| docs/specs/p7-rounds-agents-issues/tasks.md | created | T1–T8, all ticked | all |
| docs/specs/p7-rounds-agents-issues/build-ledger.md | created | The build ledger | — |
| docs/specs/p7-rounds-agents-issues/changes.md | created | The implementor's file list | — |
| docs/specs/p7-rounds-agents-issues/SUMMARY.md | created | This report | — |

Git matches `changes.md`. The only other entry is the untracked `bash.exe.stackdump`, which predates the work and is left out of the commit.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `roundsOf` and the card helpers in `build-main.ts`; `build-main.test.ts`; e2e (g) |
| AC2 | Met | `agentsOf` and `statusOf`; unit tests, including a removed tool; text status chips |
| AC3 | Met | `issuesOf`, `statusOfIssue` and `criterionOf`; unit tests, including a finding raised again and an old ledger |
| AC4 | Met | `reviewSection` and `parseLedger`; tests over new-format, six-column and p7-tasks-panel ledgers |
| AC5 | Met | `diffStat` in `src/main/git/` through `env.git`; parse and real-git tests; env-boundary test passes; e2e "1 file · +3 −0 · matches git" |
| AC6 | Met, with the revision-1 exceptions | Shared handlers; a render test for parity; a test that the return-to-chat buttons call `onBackToChat` |
| AC7 | Met | Tokens-only CSS (CSS test), real buttons and table, text statuses, reduced motion, focus ring |
| AC8 | Met locally; CI pending | typecheck, lint, format:check, `pnpm test` (3299 passed, 69 skipped); local e2e of `build-view.spec.ts` and `next-bar.spec.ts`: 16 passed (user pre-approved); captures compared with Build.png; the full e2e runs on CI after the push |
| AC9 | Met | CHANGELOG, CLAUDE.md, design-notes §6 and §7, workflow-engine.md, the progress file |

## Needs a runtime check

- `git diff --no-index` for untracked files on each OS (CI e2e (g) and (h) on Windows, macOS and Linux).
- The full e2e suite on CI. Only the two touched spec files ran locally.
- The 2 s update on WSL or SSH, now that the documents read also runs `diffStat` during a build.

## Review ledger

Covers every revision, copied from `docs/specs/p7-rounds-agents-issues/build-ledger.md`.

### Revision 0

Implementation in Mode 1 (T1–T6, T8). It paused on a spec problem before any review round.

### Revision 1, round 1 (PASS)

No findings. The reviewer accepted the implementor's six concerns. It noted that G6 and AC6 name two exceptions, while the code returns four buttons to the chat (Not now and Not yet too). A one-line spec update would align them; the reviewer marked it optional.

## Spec revisions

- **Revision 1 (implementor, Mode 1).** G6 and AC6 said "its buttons run the same actions as the Workspace's". Ask for changes and Start next feature need state that only the Workspace chat holds. The user chose **Revise the spec**: these two buttons return to the feature's chat.
- **Also in revision 1:** the files comparison leaves out `docs/specs/.sdd-state.json`. The local e2e run found it: tests (g) and (h) showed "differs from git", with the lock file flagged.

## Rejected findings

none

## Open issues

- **Spec wording gap:** Not now and Not yet also return to the chat (the only non-dead behaviour on the page), but SPECS.md G6 and AC6 name only two exceptions. The reviewer judged this acceptable.
- **Not yet confirmed on CI:** the full e2e has not run on CI. It runs after the push.

## Git state

feature/p7-rounds-agents-issues; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, and CI then runs the full e2e. Or request changes, or choose not yet.
