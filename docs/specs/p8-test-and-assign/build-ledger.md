# Build ledger: p8-test-and-assign
state: done
revision: 1
resume on approve: no
current round: 1 of 3, in revision 1
phase: reviewing
Implementor: a45a3d54f83ab190b, haiku    Reviewer: a97e77d6b3628422f, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation (Mode 1)
All tasks T1 to T10 reported done. Checks: typecheck, lint and format:check passed; pnpm test passed (179 files, 3685 passed, 69 skipped); pnpm e2e on smoke.spec and models.spec passed (7 passed).

## Implementation (Mode 3, revision 1)
T5, T6 and T8 redone for the revision. Checks: typecheck, lint and format:check passed; pnpm test 179 files, 3690 passed, 69 skipped; pnpm e2e on smoke.spec and models.spec passed (7 passed).

## Revision 1, round 1  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | | |

Reviewer notes (not defects): suggestionsOf drops the unused assignments argument G6 names (reasonable); the edit-turn fixtures are hand-built and the live suite is unrun (recorded as follow-ups). Needs a runtime check: real models against the edit probe's strict checks; real stream shapes for the edit turns (`pnpm record:probes`); step 3 against Models3Test.png at 1440 by 900.

## User-requested changes (after round 1; not counted against the cap)  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| U1 | user | TestAssign.css | ACCEPT | `max-width: 960px` cut the content at about x=1050; the design reaches about x=1410 | max-width removed; recapture spans to x=1411 |
| U2 | user | Good for chips | ACCEPT | Design draws writing code and reviewing green, chat only plain | `goodToneOf` (ok, plain, bad for not usable) with token classes; red for not usable recorded in design-notes |
| U3 | user | breadcrumb | ACCEPT, extended | Design ends the crumb "Add server"; steps 1 and 2 lacked it too | ModelsPage `onCrumb` ("Add server" for the wizard, "Test models" from a card), cleared on unmount; App.tsx appends it; e2e checks it; design-notes records both |

Checks: typecheck, lint, format:check pass; pnpm test 3692 passed (build-calls.test.ts and tool-command.test.ts flaked once each on Windows during full runs, passed alone and on the third full run); pnpm e2e smoke+models 7 passed. Reviewer: PASS (optional cosmetic note: a JSDoc block in ModelsPage.tsx now sits above ModelsPageProps).

## Spec problems
- Revision 0 pause (from the Mode 1 implementation report): G4 says setAssignment refuses a writer or reviewer slot "(model or backup)" unless toolUse is passed. G7 says Save and use makes "its previous model" the backup. So when a job's previous writer or reviewer model never passed Use tools, Save and use is refused with the fixed text. Implementor's candidates: (a) clear the backup instead of setting it; (b) exempt the backup slot from the rule when the model already held the model slot; (c) leave the backup unchanged and say so. User chose: Revise the spec (revision 1) with "keep the old backup": when the previous writer or reviewer model has no tool-use passed, Save and use sets the model slot only, keeps the backup, and the card line says so. G4 unchanged. Spec G6, AC6 and Open questions edited; T5, T6, T8 unticked.

## Carried findings
Notes from the implementation report, for the reviewer with the first review:
- suggestionsOf(tested, providers) has no assignments argument, which G6 names (an unused parameter fails lint).
- The edit-turn fixtures are hand-built, not recorded; the live suite was not run.
- The store's speed bound is 1e9 tok/s (the spec gives none).
- probe lists the model first to take its context window (one extra /v1/models request per test).
- tsconfig.node.json and tsconfig.web.json changed for the new render test.
- Process: src/shared/test-assign.ts was first written through Bash (heredoc and a Node replace), against the edit rule; content read back and tested.
- Step 3 from a card shows no pills.
