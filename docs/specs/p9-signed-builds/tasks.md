# Tasks: p9-signed-builds

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Release module.** Add `scripts/release/` with pure functions:
  - the signing state per OS from the set secret names;
  - the release-notes lines;
  - the tag-to-version check;
  - the `SHA256SUMS.txt` text.

  Add a thin CLI the workflow runs (run with `scripts/register-ts-resolve.mjs`, like the record scripts), and unit tests in `tests/unit/` (AC5). **Check:** `pnpm test` passes, including the new tests.
- [x] **T2 — electron-builder targets.** Set the AC1 targets, artifact names with version and arch, and `publish: github` with `releaseType: draft` in `electron-builder.yml`. No signing identity. **Check:** `pnpm package` still builds the unpacked app, and the file reads as AC1.
- [x] **T3 — Release workflow.** Add `.github/workflows/release.yml` with:
  - the tag check job (AC2);
  - the matrix build job, with the secrets passed only through `env` and `CSC_IDENTITY_AUTO_DISCOVERY=false` when the macOS certificate is empty (AC3, AC4);
  - the checksums and notes job (AC6), with dry-run artifacts.

  **Check:** `pnpm format:check` passes on the file, and a read-through shows no secret is echoed or uploaded.
- [x] **T4 — Docs.** Write D74 and answer the PRD open question. Add `docs/releasing.md`. Update `CHANGELOG.md`, `CLAUDE.md`, `README.md`, the phase doc's Definition of done and the progress file's follow-ups (AC9). **Check:** each file named in AC9 has the change, and `pnpm format:check` passes.
- [x] **T5 — Full check.** Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` (AC7). The dry run in AC8 is started by the orchestrator after the build, not by the agent. **Check:** all four commands pass.
