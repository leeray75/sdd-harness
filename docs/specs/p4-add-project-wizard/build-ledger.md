# Build ledger: p4-add-project-wizard
state: done
revision: 0
resume on approve: no
current round: 1 of 3, in revision 0
phase: reviewing
Implementor: a417efbb4a1727c14, haiku    Reviewer: a703de025fa7f62b3, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation, revision 0
T1–T9 done. Checks: typecheck, lint and format:check pass; `pnpm test` 101 files, 2245 passed, 69 skipped; `pnpm e2e` 25 passed, 2 skipped (one earlier failure in the smoke test's exact bridge keys, fixed by adding `addProject`). Notes from the report:
- A repository with no commits fails the git check ("Git did not answer", D45, `git rev-parse --abbrev-ref HEAD`), so the e2e fixture makes one empty commit. Product code unchanged; a decision for the user (not raised as NEEDS-SPEC-CHANGE).
- The docker call logs as `docker detection`, so the boundary scan's program-name check does not match.
- Readings: `where` and `docker` log only refusals; a saved but untrusted server shows "Host key not trusted yet"; an invalid checks request answers code `invalid`; browse refuses `.` and `..` segments on the share path; the Rules dialog's Save links to its reason.
- `docs/human-actions.md` was also stale on `change-rules` and was updated.
- Disabled radio cards give their reason as visible card text, not an sr-only span.
- Not run live: the WSL, SSH and container cards, reconnects and the real folder picker.

## Revision 0, round 1  (PASS)
No findings. The reviewer checked `changes.md` against git (they agree), and checked AC1–AC12 file by file: the sender, guard and gesture order; the log lines; the bridge shape; and `change-rules` staying human-only. Notes, not defects:
- `git init` with no commit fails the git check (a product decision);
- a stale save refusal in the Rules dialog can hide the live commit-format reason until the next Save;
- the WSL, SSH and container cards and the real folder picker were not run live;
- the Rules dialog's focus return was only read in code;
- D40's "`change-rules` keeps no handler" (`docs/decisions.md:500`) is a historical record that D47 amends.

## Spec problems
none

## Carried findings
none
