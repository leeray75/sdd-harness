# Plan: p9-signed-builds

Ticket: none (Phase 9 row 6, planned without a ticket)
Status: approved
Date: 2026-12-18

## Objective

Pushing a version tag builds the pilot installers for Windows, macOS and Linux in a release workflow and uploads them, with SHA-256 checksums, to a draft GitHub Release. Each OS signs (and macOS notarizes) only when its signing secrets are set. The user has no signing accounts and no plans to pay for them now, so today every build is unsigned, the release notes say so, and a short install guide explains how to open an unsigned build on each OS. Adding the secrets later turns signing on with no code change. This is recorded as D74 and answers the PRD open question on code-signing accounts.

## Scope

- **In:**
  - `.github/workflows/release.yml`: runs on a pushed tag `v*` and on demand (`workflow_dispatch`, with a dry-run choice that builds and keeps the files as workflow artifacts without making a release). A first job checks that the tag equals `v` + the `package.json` version. A matrix job (Windows, macOS, Linux) sets up the toolchain as `ci.yml` does, runs `pnpm build`, then electron-builder with `--publish` to the draft release. A last job writes `SHA256SUMS.txt` for every installer and the release notes' signing lines, and uploads them to the same draft.
  - `electron-builder.yml`: targets Windows NSIS x64; macOS dmg and zip for arm64 and x64 (the zip is what macOS auto-update needs in row 7); Linux AppImage and deb x64. Artifact names with the version and arch. `publish: github` with `releaseType: draft`. Signing comes only from electron-builder's standard variables, so nothing is configured for a service the user does not have.
  - Signing wiring: the workflow passes the standard secrets when they exist (macOS: `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`; Windows: `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`). When a set is missing, that OS builds unsigned (`CSC_IDENTITY_AUTO_DISCOVERY=false` on macOS) and does not fail.
  - A small pure module, `scripts/release/` (TypeScript, run with the repo's existing ts loader): the signing state per OS from which secret names are set (never their values), the release-notes lines ("Windows: unsigned", "macOS: signed and notarized", …), the tag-to-version check, and the `SHA256SUMS.txt` text. Unit tested.
  - `pnpm package` stays the unsigned local `--dir` build; CI's `electron-builder --dir` step is unchanged.
  - Docs: D74; `docs/releasing.md` (how to cut a release, what each secret is, how to turn signing on later, and how to open an unsigned build on Windows SmartScreen, macOS Gatekeeper and Linux, and how to check a checksum); the PRD open question answered; CHANGELOG; CLAUDE.md (commands and CI section, the release workflow); README (download and install); the phase doc's Definition of done wording for unsigned pilot builds; progress file follow-ups.
- **Out:** auto-update and the pilot checklist (row 7); buying or setting up any certificate or Apple account; Azure Trusted Signing; a public release (D9); Windows arm64 and Linux arm64 builds; publishing the draft release (the user does that by hand).

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, base | `p9-signed-builds`, branch `feature/p9-signed-builds` from `main` (carries the two unpushed progress commits) | — |
| Missing signing secrets (user) | Build unsigned and say so in the release notes; signing starts when the secrets are added | Fail the release |
| Windows signing (user) | No paid signing now. Only electron-builder's standard certificate variables are wired, unused until set | Azure Trusted Signing; a .pfx; both |
| Trigger and destination (user) | A pushed `v*` tag builds all three OSes into a draft GitHub Release, published by hand | Manual run with artifacts only |
| Targets (user) | Windows NSIS x64; macOS dmg + zip, arm64 and x64; Linux AppImage + deb x64 | One installer per OS |
| Checksums (default) | `SHA256SUMS.txt` for every installer on all three OSes, not only Linux, since unsigned builds need another way to check them | Linux only |
| Version check (default) | The tag must equal `v` + `package.json` version, else the workflow stops before building | Take the version from the tag |
| Dry run (default) | `workflow_dispatch` with a dry-run input builds all three and keeps the files as artifacts, so the workflow can be tried without a tag | No manual run |
| How it is tested (default) | Unit tests for the pure release module; one dry run of the workflow on the branch after the build, with its link in the result | Unit tests only |

## Approach

1. **Release module** `scripts/release/` (pure functions plus a thin CLI): signing state, notes lines, tag check, checksums text. Unit tests in `tests/unit/`.
2. **electron-builder.yml**: targets, artifact names, `publish` with `releaseType: draft`; signing left to the standard variables.
3. **`.github/workflows/release.yml`**: the tag check job, the matrix build and publish job with the secrets passed only when set, and the checksums and notes job; `workflow_dispatch` with dry run.
4. **Docs** as listed in Scope, with D74 in `docs/decisions.md`.
5. **Check:** a dry run of the release workflow on the feature branch, its link in the summary.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The current config builds unsigned, one target per OS, to `release/` | `electron-builder.yml` |
| CI's package step is `electron-builder --dir` and must stay | `.github/workflows/ci.yml:127` |
| Distribution is internal-first, pilot on three OSes | `docs/PRD.md:63,66` (D9, D12) |
| Code-signing accounts are an open PRD question | `docs/PRD.md:230` |
| Row 7 needs published releases and the macOS zip for auto-update | `docs/phases/phase-09-progress.md:16`; electron-updater reads `latest*.yml` from GitHub releases |

## Follow-ups for row 7

- On macOS, Squirrel auto-update needs a signed app, so while builds are unsigned, macOS can only be told that a new version is out, not updated in place. Row 7 plans for that.
