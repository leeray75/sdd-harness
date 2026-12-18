# Build ledger: p9-signed-builds
state: done
revision: 0
resume on approve: no
current round: 2 of 3, in revision 0
phase: reviewing
Implementor: a26da012c021111c0, haiku    Reviewer: a5b3d881a45f4b6dd, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 (deb target needs a maintainer email) | major | electron-builder.yml:33, package.json | ACCEPT | No `linux.maintainer` or `author` existed | Added `linux.maintainer: SDD Harness <sdd-harness@users.noreply.github.com>` (project address, not a person's) |
| R1-2 (parallel publishes may create several drafts) | major | .github/workflows/release.yml:49-139 | ACCEPT | Nothing created the draft before the matrix | New `create-draft` job (tag runs only) creates the draft once if none exists; `build` needs it |
| R1-3 (`gh release` by tag may miss a draft) | minor | .github/workflows/release.yml:203,222,234,235 | REJECT | Optional, conditional on a first-run failure; `create-draft` already confirms the draft through the releases API | No change; the first tag run is the check |

## Revision 0, round 2  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | R1-1 and R1-2 resolved; dry-run path still runs (only the step inside `create-draft` is skipped); R1-3 rejection accepted | |

## User-requested round after the push: CI fix (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| CI-1 (bare `release/` ignore rule hid `scripts/release/`; CI typecheck and unit tests failed on PR 75) | major | .gitignore, .prettierignore | ACCEPT | The pattern matched any `release` folder | Anchored to `/release/` in both files; Prettier then formatted the two release modules (content unchanged). Reviewer confirmed with `git check-ignore` |

## User-requested round after the merge: dry-run fix (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| DR-1 (AC8 dry run 50360966578 on main failed macOS: an empty `CSC_LINK` was read as a path) | major | .github/workflows/release.yml | ACCEPT | A defined-but-empty signing variable is still read by electron-builder | The macOS and Windows build steps unset each empty signing variable before electron-builder; one sentence in docs/releasing.md |

## Spec problems
- none

## Carried findings
none
