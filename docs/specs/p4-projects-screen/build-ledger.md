# Build ledger: p4-projects-screen
state: done
revision: 1
resume on approve: no
current round: 1 of 3, in revision 1
phase: reviewing
Implementor: ab270a3df104baf2f, haiku    Reviewer: abe15e3f25ed91f24, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation, revision 0 (paused at T1)
T2 done (watcher `onRefresh`, registry `startLock(env, root, onRefresh)`, `onSpecsRefresh`, `renameProject`, tests). T1 stopped on NEEDS-SPEC-CHANGE; T3 to T9 not started (they depend on T1).

## Implementation, revision 1 (Mode 3)
T1, T3 to T9 done; T2 unchanged. Interpretations reported: a refused throw logs one line with `error=<ErrorName>` appended; Remove is disabled for the dev project with the dev reason; the Needs you action is the decision's own label, disabled with the later-phase reason. Extra test edits: `tests/unit/bridge.test.ts`, `tests/e2e/smoke.spec.ts`, `tests/e2e/design-tokens.spec.ts`, `tests/e2e/window-chrome.spec.ts` (each asserted the old empty shell or the old bridge keys).

## Revision 1, round 1  (PASS)
No findings. The first pass did not open the shared model, most renderer files, the new tests or D46, the workflow-engine section and the progress file. The orchestrator asked the same reviewer to finish them within round 1, and the restated review, now based on those files, passed. Notes, not defects: design-notes §9 still says the no-projects state is a "Centered card with Add project" (the spec keeps the disabled button in the header); `ProjectMenu`'s `aria-controls` names a panel that exists only while the menu is open.

## Spec problems
- Revision 0 pause (from the implementation step, T1): §1 said `shippedThisWeek` lists "every shipped feature of every project", but §9 tested `needsYou`, `running` and `shippedThisWeek` with "unreachable excluded". Candidates: (1) include them; (2) exclude them; (3) include them, marked unreachable. User chose: Revise the spec (revision 1), including them. §1 and §9 now agree; the two interpretations (running title, stable ties) were added to Open questions.

## Carried findings
none
