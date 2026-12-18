# Pilot installers for Windows, macOS and Linux from a tag-driven release workflow, unsigned until signing secrets exist

**Parent:** none: no parent chosen (tracker unset)
**Spec:** docs/specs/p9-signed-builds/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p9-signed-builds

## Context

The pilot needs installers for Windows, macOS and Linux (D9, D12). Today the repo only makes an unpacked, unsigned build of the current OS. The user has no code-signing accounts and no plans to pay for them now. So pushing a `v*` tag builds all three into a draft GitHub Release with `SHA256SUMS.txt` and release notes that say which builds are signed. Signing (and macOS notarization) starts later when the standard secrets are added, with no code change.

## Required work

- T1 Release module
- T2 electron-builder targets
- T3 Release workflow
- T4 Docs
- T5 Full check

## Acceptance criteria

- AC1: Targets: Windows NSIS x64; macOS dmg and zip, arm64 and x64; Linux AppImage and deb x64. File names with version and arch. `publish: github`, `releaseType: draft`. No signing service or identity.
- AC2: `release.yml` runs on `v*` tags and `workflow_dispatch` with `dry_run`. A tag check (`v` + `package.json` version) stops the workflow before any build. A dry run needs no tag.
- AC3: Matrix build on Windows, macOS and Linux with the `ci.yml` toolchain setup. `--publish always` on a tag; `--publish never` plus workflow artifacts on a dry run. `fail-fast` false.
- AC4: Signing secrets are passed only from repository secrets. Unsigned builds when a set is missing (`CSC_IDENTITY_AUTO_DISCOVERY=false` on macOS). No secret value is echoed, uploaded or put in notes.
- AC5: Pure `scripts/release/` module (signing state, notes lines, tag check, `SHA256SUMS.txt` text) with a thin CLI and unit tests, including partly set macOS secrets and a `-rc1` tag.
- AC6: The final job uploads `SHA256SUMS.txt` and adds the signing lines to the draft release body; on a dry run, a workflow artifact.
- AC7: `pnpm package` and CI's `electron-builder --dir` are unchanged. Typecheck, lint, format check and unit tests pass.
- AC8: One dry run on the branch succeeds on all three OSes, with its link in `SUMMARY.md`. If it can't run before the merge, that is said, and the first run after the merge is the check.
- AC9: Docs: D74, the PRD open question, the new `docs/releasing.md` (release steps, secrets, opening unsigned builds, checking sums), `CHANGELOG.md`, `CLAUDE.md`, `README.md`, the phase doc's Definition of done, and the progress follow-ups.

## Out of scope

- Auto-update and the pilot checklist (row 7).
- Buying or setting up a certificate or Apple Developer account, or Azure Trusted Signing.
- A public release (D9), or publishing the draft release.
- Windows arm64 and Linux arm64 builds.
- Changing `pnpm package` or CI's `electron-builder --dir` step.

## Links

- Plan: docs/specs/p9-signed-builds/PLAN.md
- Spec and tasks: docs/specs/p9-signed-builds/SPECS.md, docs/specs/p9-signed-builds/tasks.md
