# Summary Report: p9-signed-builds

Ticket: none   Date: 2026-12-18
Outcome: Clean
Review rounds: 2 of 3 per revision; revisions: 0 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

A pushed `v*` tag that matches the `package.json` version now runs `.github/workflows/release.yml`:

- a tag check;
- one draft GitHub Release, created once;
- a three-OS matrix that builds the installers into that draft: Windows NSIS x64, macOS dmg and zip for arm64 and x64, Linux AppImage and deb x64;
- a final job that adds `SHA256SUMS.txt` and the signing lines to the release body.

Each OS signs, and macOS notarizes, only when electron-builder's standard secrets are set. Today none are, so every build is unsigned and the notes say so. A `workflow_dispatch` dry run builds all three and keeps the files as workflow artifacts. The rules live in a pure, unit-tested module, `scripts/release/`. D74, the new `docs/releasing.md` and the other docs record the decision and explain how to open unsigned builds.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| `scripts/release/release.ts` | created | Pure release rules: signing state per OS, notes lines, tag check, installer filter, `SHA256SUMS.txt` text, signing records, body merge (AC5) | T1 |
| `scripts/release/cli.ts` | created | Thin CLI the workflow runs; reads secret presence as `HAS_<NAME>` booleans only (AC5) | T1 |
| `tests/unit/release-module.test.ts` | created | 25 unit tests, including partly set macOS secrets and a `v0.1.0-rc1` tag (AC5) | T1 |
| `electron-builder.yml` | edited | AC1 targets, artifact names, `publish: github` draft; non-personal `linux.maintainer` (R1-1) | T2 |
| `.github/workflows/release.yml` | created | Tag check, `create-draft` (R1-2), three-OS build with the secrets only in `env`, checksums and notes, dry-run artifacts (AC2–AC4, AC6) | T3 |
| `docs/decisions.md` | edited | D74 | T4 |
| `docs/PRD.md` | edited | Code-signing open question answered with D74 | T4 |
| `docs/releasing.md` | created | Cutting a release, the dry run, the secrets, opening unsigned builds, checking sums | T4 |
| `CHANGELOG.md` | edited | Entry under `## [Unreleased]` | T4 |
| `CLAUDE.md` | edited | D1–D74, reading-list item for releasing, Release section beside CI | T4 |
| `README.md` | edited | Download and install section, docs-table row, D1–D74 | T4 |
| `docs/phases/phase-09-usage-and-pilot.md` | edited | Definition of done: pilot builds install, signed when accounts exist (D74) | T4 |
| `docs/phases/phase-09-progress.md` | edited | Row 6 follow-ups: macOS auto-update limit, dry run only after the merge, first tag as the check | T4 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| `docs/specs/p9-signed-builds/PLAN.md` | created | Approved plan | — |
| `docs/specs/p9-signed-builds/SPECS.md` | created | Approved spec | — |
| `docs/specs/p9-signed-builds/SUBTASK.md` | created | Child-ticket draft (not published; tracker unset) | — |
| `docs/specs/p9-signed-builds/tasks.md` | created | T1–T5, all ticked | all |
| `docs/specs/p9-signed-builds/build-ledger.md` | created | Build ledger | — |
| `docs/specs/p9-signed-builds/changes.md` | created | Implementor's file list | — |
| `docs/specs/p9-signed-builds/SUMMARY.md` | created | This report | — |

Every file git shows matches `changes.md`. The untracked `bash.exe.stackdump` is not part of the work.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | `electron-builder.yml`: the targets, the artifact names, `publish: github` draft, no signing identity (reviewer confirmed) |
| AC2 | Met | `release.yml`: tag and `workflow_dispatch` `dry_run` triggers; `check-tag` runs before any build and is skipped on a dry run |
| AC3 | Met | Matrix on three OSes with `ci.yml`'s setup, `--publish always` or `never`, dry-run artifacts, `fail-fast: false` |
| AC4 | Met | Secrets only in the build steps' `env`; `CSC_IDENTITY_AUTO_DISCOVERY=false` when `CSC_LINK` is empty; `.p8` written to `$RUNNER_TEMP` only; nothing echoed or uploaded |
| AC5 | Met | `scripts/release/` and 25 passing unit tests |
| AC6 | Met (static) | `checksums-and-notes` job: downloads the installers, uploads `SHA256SUMS.txt`, edits the body; dry-run artifact |
| AC7 | Met | typecheck, lint, format:check and test pass (4443 passed); `pnpm package` built the Windows unpacked app; `ci.yml` unchanged |
| AC8 | Deferred | GitHub offers a manual run only for workflows already on the default branch, so the dry run cannot run before the merge. The first dry run after the merge is the check; this is noted in the progress file's follow-ups |
| AC9 | Met | D74, PRD, `docs/releasing.md`, CHANGELOG, CLAUDE.md, README, the phase doc and the progress follow-ups |

## Needs a runtime check

- The Linux deb build with the new maintainer, and the macOS build of both arches with their upload of `latest-mac.yml`.
- Whether electron-builder reuses the pre-created draft, and whether the `gh release` commands find it by its tag (R1-3).
- That electron-builder skips Windows signing cleanly when `WIN_CSC_LINK` is an empty string.
- Asset names: GitHub turns the space in "SDD Harness" into a dot. In a tag run, `SHA256SUMS.txt` uses the downloaded (dotted) names. In a dry run it uses the spaced names.
- `${{ inputs.dry_run && 'never' || 'always' }}` gives `always` on a tag push.
- The `gh api --paginate --jq` lookup with the tag interpolated into the filter.

## Review ledger

### Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: the deb target needs a maintainer email | major | electron-builder.yml, package.json | ACCEPT | No `linux.maintainer` or `author` existed | Added `linux.maintainer: SDD Harness <sdd-harness@users.noreply.github.com>` |
| R1-2: parallel publishes may create several drafts | major | release.yml | ACCEPT | Nothing created the draft before the matrix | New `create-draft` job; `build` needs it |
| R1-3: `gh release` by tag may miss a draft | minor | release.yml | REJECT | Optional, only needed if the first run fails; `create-draft` confirms the draft through the API | No change |

### Revision 0, round 2 (PASS)

No findings. R1-1 and R1-2 are resolved, the dry-run path still runs, and the reviewer accepted the R1-3 rejection.

### CI fix after the push (PASS)

CI-1 (major): the bare `release/` rule in `.gitignore` and `.prettierignore` also matched `scripts/release/`, so the first push left out the release module, and CI failed. The rule is now `/release/` in both files. The implementor accepted and fixed it, and the reviewer confirmed with `git check-ignore`. This round was requested after the result was approved, so it does not count toward the 3-round limit.

### Dry-run fix after the merge (PASS)

DR-1 (major): the first AC8 dry run on `main` ([run 50360966578](https://github.com/leeray75/sdd-harness/actions/runs/50360966578)) built Windows and Linux. macOS failed because an empty `CSC_LINK` was read as a certificate path. The macOS and Windows build steps now unset empty signing variables. The implementor accepted, and the reviewer passed it. A second dry run on the fix branch is the check, and it is recorded in the follow-up PR.

## Spec revisions

none

## Rejected findings

- R1-3: the reviewer marked it optional, to be fixed only if the first tag run fails. The implementor argued that `create-draft` already confirms the draft through the releases list API.

## Open issues

- AC8, the dry run, waits until after the merge, as noted above.

## Git state

Branch `feature/p9-signed-builds`; approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, then open the PR. After the merge, run the release workflow once as a dry run (Actions → Release → Run workflow, dry run on). That run is the AC8 check.
