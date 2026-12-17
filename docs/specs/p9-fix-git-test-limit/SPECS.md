---
status: approved
ticket:
---

# p9-fix-git-test-limit: Git tests allow for a slow Windows runner

## Problem

CI run 49973921626 on `main` (attempt 1) failed on Windows with one unit test: "a failed commit puts the Git state line back, and a retry then commits" in `tests/unit/ship.test.ts`. It stopped at the 20-second limit (`SLOW = 20_000`). The same test took 3.1 s in the green run before it (49968820910) and passes 5 of 5 times locally, in about 4 s. The runner stalled: tests just after it in the same file took 7 to 9 s as well, and the file took 122 s instead of 82 s. The second error in the log, `EPERM` on the temp folder, follows from the timeout. `tests/unit/git.test.ts` also runs real git under the same 20-second limit.

## Goals

- **G1:** A stall of a Windows CI runner like this one does not fail the tests that run real git.

## Non-goals

- Any change to the app, to what the tests check, or to the CI workflow.
- Automatic retries of unit tests, which would hide a real failure.
- Faster git tests.

## Acceptance criteria

- **AC1:** `SLOW` is `60_000` in `tests/unit/ship.test.ts` and in `tests/unit/git.test.ts`, each with a comment that says why. Nothing else in the two files changes.
- **AC2:** `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm format:check` pass.
- **AC3:** Docs: `CHANGELOG.md` has an entry under `## [Unreleased]`, `### Fixed`, and `docs/phases/phase-09-progress.md` has a row `3a` for this fix. No other document names the limit, so none goes stale, and no new document is needed.

## Open questions

- None.
