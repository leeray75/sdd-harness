---
status: approved
ticket:
---

# p9-signed-builds

## Problem

The pilot needs installers for Windows, macOS and Linux (D9, D12), but today the repo only makes an unpacked, unsigned build of the current OS (`pnpm package`, and CI's `electron-builder --dir`). There is no release workflow, no installers, no checksums and no release notes. The user has no code-signing accounts and no plans to pay for them now, so the release must work unsigned today and start signing later, when secrets are added, with no code change.

## Goals

- **G1:** Pushing a `v*` tag that matches the `package.json` version builds the installers for all three OSes and uploads them to a draft GitHub Release.
- **G2:** Each OS signs (macOS also notarizes) only when its standard electron-builder secrets are set, and otherwise builds unsigned without failing.
- **G3:** Every release carries `SHA256SUMS.txt` for all its installers and release-notes lines saying which builds are signed.
- **G4:** A manual dry run builds all three OSes without making a release.
- **G5:** The decision (D74), the PRD open question and the docs, including how to open an unsigned build on each OS, are recorded.

## Non-goals

- Auto-update and the pilot checklist (row 7).
- Buying or setting up a certificate or Apple Developer account, or Azure Trusted Signing.
- A public release (D9), or publishing the draft release: the user publishes it by hand.
- Windows arm64 and Linux arm64 builds.
- Changing `pnpm package` or CI's `electron-builder --dir` step.

## Acceptance criteria

- **AC1:** `electron-builder.yml` builds Windows NSIS x64; macOS dmg and zip for arm64 and x64; Linux AppImage and deb x64. Each file name holds the product name, the version and the arch. It has `publish: github` with `releaseType: draft`, and names no signing service or identity.
- **AC2:** `.github/workflows/release.yml` runs on a pushed tag matching `v*` and on `workflow_dispatch` with a boolean `dry_run` input. Its first job stops the workflow before any build when the tag (or, on a manual run, the ref name when it is a tag) does not equal `v` + the `package.json` version. A manual dry run skips the check and needs no tag.
- **AC3:** A matrix job on `windows-latest`, `macos-latest` and `ubuntu-latest` sets up the toolchain as `ci.yml` does (checkout, `corepack enable`, `actions/setup-node` from `.nvmrc` with the pnpm cache, `pnpm install --frozen-lockfile`), runs `pnpm build`, then runs electron-builder for its OS. On a tag it uses `--publish always` into the draft release. On a dry run it uses `--publish never` and uploads the installers as workflow artifacts. `fail-fast` is false.
- **AC4:** The macOS step gets `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_API_KEY`, `APPLE_API_KEY_ID` and `APPLE_API_ISSUER` from repository secrets. When `CSC_LINK` is empty it sets `CSC_IDENTITY_AUTO_DISCOVERY=false` and builds unsigned without failing. The Windows step gets `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` the same way and builds unsigned when they are empty. No secret value is echoed, written to a file the workflow uploads, or put in the release notes.
- **AC5:** A pure module under `scripts/release/` exports:
  - the signing state per OS, from which secret names are set (macOS is "signed and notarized" only when the certificate and all three Apple API values are set, "signed, not notarized" with the certificate alone, else "unsigned"; Windows is "signed" or "unsigned"; Linux is always "unsigned, check the SHA-256 sum");
  - the release-notes lines from that state;
  - the tag check (`v` + version, exact);
  - the `SHA256SUMS.txt` text: one `<hex>  <file name>` line per installer, sorted by file name, in the `sha256sum` format.

  A thin CLI around it is what the workflow runs. Unit tests in `tests/unit/` cover each function, including the partly set macOS case and a tag that differs only by a suffix such as `v0.1.0-rc1`.
- **AC6:** On a tag, a final job, after all three builds succeed, downloads the release's installers (`.exe`, `.dmg`, `.zip`, `.AppImage`, `.deb`) and uploads `SHA256SUMS.txt` to the same draft release. It sets or extends the release body with the signing lines from AC5. On a dry run it writes both files as a workflow artifact instead.
- **AC7:** `pnpm package` and CI's `pnpm exec electron-builder --dir` still build an unsigned unpacked app, and `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.
- **AC8:** One dry run of the release workflow on the feature branch succeeds on all three OSes, producing the AC1 installers and `SHA256SUMS.txt`. Its run link is in `SUMMARY.md`. If the dry run cannot be started before the merge (a workflow on a new file runs on demand only from the default branch), `SUMMARY.md` says so, and the first run after the merge is the check, noted in the progress file's follow-ups.
- **AC9:** Docs, done in the build on this branch:
  - D74 in `docs/decisions.md`: pilot builds are unsigned until signing accounts exist; signing comes only from electron-builder's standard secrets; draft releases from `v*` tags; checksums on all three OSes.
  - The PRD open question on code-signing accounts is answered with D74.
  - New `docs/releasing.md`: cutting a release (bump the version, tag, push, check the draft, publish), the dry run, each secret and how to turn signing on later, and how to open an unsigned build on Windows SmartScreen, macOS Gatekeeper and Linux. Also how to check `SHA256SUMS.txt`.
  - `CHANGELOG.md` under `## [Unreleased]`.
  - `CLAUDE.md` (the release workflow beside the CI section, and the reading list), and `README.md` (download and install, linking `docs/releasing.md`).
  - The phase doc's Definition of done says pilot builds install on all three OSes, signed when the accounts exist (D74).
  - The progress file's follow-ups note the macOS auto-update limit for row 7.

## Open questions

- (none)
