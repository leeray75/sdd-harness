# Tasks: p9-fix-pause-race

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Tests that hold the save open.** In `tests/unit/build-calls.test.ts`, add an environment whose write of a named build document can be held, released or made to fail, and the tests of AC1 to AC7. Run them on the unchanged product code and note which fail. **Check:** the tests of AC1 to AC4 fail before T2, with the result in the report.
- [x] **T2 — Wait for the call in flight.** In `src/main/workflow/build-calls.ts`, keep the in-flight call per project and feature (the whole background follow-up, and Revise), and make `resume`, `changes` and `resumeAfterApproval` wait for it, check again, and only then call the controller (G1 to G3). **Check:** `pnpm exec vitest run tests/unit/build-calls.test.ts` passes.
- [x] **T3 — Remove the retry.** Take the retry and its comment out of the Revise test of `tests/unit/build-calls.test.ts`. Leave `tests/unit/usage-wiring.test.ts` as it is. **Check:** both files pass 20 times in a row.
- [x] **T4 — Read the two other paths.** Read whether Start build and Approve result can run while a finished build is still writing its files. Change neither. **Check:** the report and the progress file's follow-ups give the answer with `path:line`.
- [x] **T5 — Docs.** Update `CHANGELOG.md` (Fixed, under `## [Unreleased]`), the build calls in `docs/workflow-engine.md`, and `docs/phases/phase-09-progress.md` (a row for this fix, its follow-ups). Check `CLAUDE.md`, `README.md`, `docs/PRD.md` and `docs/workflow.md`, and change them only if stale. **Check:** each file is in the diff or named in the report as not stale.
- [x] **T6 — Full check.** **Check:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` all pass.
