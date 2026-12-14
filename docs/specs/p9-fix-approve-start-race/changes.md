# Changes: p9-fix-approve-start-race

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| tests/unit/build-calls.test.ts | edited | Generalised the write hold (`holdFileWrite`, `holdSummaryWrite`) and added the tests of AC1 to AC6: ship steps waiting for a held SUMMARY.md write, running one after the other, Ask for changes and Start build waiting for a held ship step, Start build waiting for a held ledger write, two starts together, and a start that throws or is refused. | T1 |
| tests/unit/ship-handlers.test.ts | edited | Tests that both handlers run their whole work (step, lock refresh, deletion of the log) through the injected `runStep`, and that its throw reads as a refusal. | T1 |
| src/main/workflow/build-calls.ts | edited | `start` waits for the call in flight, checks again for a live build or a start holding the place, and takes the place with no wait between; the place ends when `settle` replaces it, or on a refusal or throw. New `shipStep` runs a ship step as the call in flight. | T2 |
| src/main/human/ship-handlers.ts | edited | New optional `runStep`; both handlers run their whole work through it, or at once without it. | T3 |
| src/main/index.ts | edited | Wires `runStep` to `buildCalls.shipStep(project.id, feature, work)`. | T3 |
| CHANGELOG.md | edited | Fixed entry under Unreleased. | T4 |
| docs/workflow-engine.md | edited | The build calls and "Ship and close" describe the wait and the turn. | T4 |
| docs/phases/phase-09-progress.md | edited | Row 1b, and the two row-1a follow-ups marked fixed. | T4 |
| docs/specs/p9-fix-approve-start-race/tasks.md | edited | Ticked the tasks whose checks pass. | T1 to T5 |
