# Tasks: p9-fix-git-test-limit

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Raise the limit.** Set `SLOW` to `60_000` in `tests/unit/ship.test.ts` and `tests/unit/git.test.ts`, with a one-line comment above each that says a Windows CI runner can stall (AC1). **Check:** `pnpm vitest run tests/unit/ship.test.ts tests/unit/git.test.ts` passes, and the diff of the two files shows only these lines.
- [x] **T2 — Docs.** Add the `CHANGELOG.md` entry under `### Fixed` and row `3a` in `docs/phases/phase-09-progress.md`, status in progress (AC3). **Check:** both files show the entry.
- [x] **T3 — Full check.** Run `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm format:check` (AC2). **Check:** all four pass.
