# Changes: p9-signed-builds

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| `scripts/release/release.ts` | created | Pure release rules: signing state per OS from the set secret names, release-notes lines, the `v` + version tag check, the installer filter, `SHA256SUMS.txt` text, the signing records and the release body merge (AC5). | T1 |
| `scripts/release/cli.ts` | created | Thin CLI the workflow runs (`tag-check`, `signing-record`, `checksums`, `notes`); reads secret presence as `HAS_<NAME>` booleans only, never values (AC5). | T1 |
| `tests/unit/release-module.test.ts` | created | Unit tests for each pure function, including the partly set macOS case and the `v0.1.0-rc1` tag (AC5). | T1 |
| `electron-builder.yml` | edited | AC1 targets (NSIS x64; dmg and zip arm64 and x64; AppImage and deb x64), `artifactName` with product name, version and arch, `publish: github` with `releaseType: draft`; comments updated for D74. No signing identity. Round 1: `linux.maintainer` set to a non-personal project address, since the deb target refuses to build without one. | T2; R1-1, round 1 |
| `.github/workflows/release.yml` | created | Release workflow: tag check job (AC2), three-OS build matrix with secrets only in build-step `env` and `CSC_IDENTITY_AUTO_DISCOVERY=false` when the macOS certificate is empty (AC3, AC4), checksums and notes job with dry-run artifacts (AC6). Round 1: a `create-draft` job makes the tag's draft once before the three OS jobs (which now need it), so parallel publishes land in one draft; a dry run makes none. | T3; R1-2, round 1 |
| `docs/decisions.md` | edited | D74 added after D73: unsigned until accounts exist, signing from electron-builder's standard secrets, draft releases from `v*` tags, checksums on all three OSes (AC9). | T4 |
| `docs/PRD.md` | edited | Code-signing open question marked answered with D74 (AC9). | T4 |
| `docs/releasing.md` | created | Cutting a release, the dry run, each signing secret and how to turn signing on, opening unsigned builds on Windows, macOS and Linux, checking `SHA256SUMS.txt` (AC9). | T4 |
| `CHANGELOG.md` | edited | Entry under `## [Unreleased]` for the release workflow and installers (AC9). | T4 |
| `CLAUDE.md` | edited | D-range to D74, reading-list item 9 for `docs/releasing.md` and D74, and a Release section beside the CI section (AC9). | T4 |
| `README.md` | edited | Download and install section linking `docs/releasing.md`, a docs-table row for it, and D1–D74 (AC9). Prettier re-aligned the docs table. | T4 |
| `docs/phases/phase-09-usage-and-pilot.md` | edited | Definition of done now reads that pilot builds install on all three OSes, signed when the accounts exist (D74) (AC9). | T4 |
| `docs/phases/phase-09-progress.md` | edited | Follow-ups for row 6: the macOS auto-update limit for row 7, the dry-run-from-default-branch note, and the first tag as the real check. Row 6 status left pending until the merge (AC9). | T4 |
| `docs/specs/p9-signed-builds/tasks.md` | edited | Ticked T1 to T5 after each check passed. | T1, T2, T3, T4, T5 |
| `.gitignore` | edited | `release/` changed to `/release/` so only electron-builder's root output folder is ignored; the bare pattern also matched `scripts/release/`, so those files were never committed (CI-1). | CI-1, round 1 (CI fix) |
| `.github/workflows/release.yml` | edited | DR-1: the macOS and Windows build steps remove each empty signing variable before electron-builder runs, so an empty `CSC_LINK` is no longer read as a path and fails the macOS dry run. | DR-1, dry-run fix |
| `docs/releasing.md` | edited | One sentence in "Signing secrets" saying the build steps remove empty signing variables (DR-1). | DR-1, dry-run fix |
| `.prettierignore` | edited | Same anchoring as `.gitignore`, so Prettier checks `scripts/release/` too (CI-1). | CI-1, round 1 (CI fix) |
