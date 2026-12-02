# Build ledger: p5-workspace-shell

state: done
revision: 1
resume on approve: no
current round: 1 of 3, in revision 1
phase: reviewing
Implementor: a78c59ab6388b8875, haiku Reviewer: ae68f01f61bb60dc5, sonnet
Data agent: none (not used)
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation (Mode 1)

All of T1–T9 are done and ticked. The full check passed: typecheck, lint, format:check, unit (105 files, 2370 passed, 69 skipped) and e2e (31 passed, 2 skipped).

## Revision 1, resume (Mode 3)

The fixture already matched the amended §9, so only the header comment of `tests/e2e/workspace.spec.ts` changed. T7 is re-ticked. `pnpm e2e` gave 31 passed and 2 skipped (exit 0).

## Revision 1, round 1 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| (none) | | | | | |

The reviewer accepted the implementor's interpretations (1) to (8). Runtime notes:

- `shippedDateText` uses elapsed milliseconds, where §3 says "by the local calendar".
- Below 1024 px only the shortcuts reach the switcher.
- The New feature item stays selected when its project turns unreachable.

## Spec problems

- **Revision 0 pause, from the implementation report (Mode 1).**
  - **The spec line.** SPECS.md Design §9 says "One unreachable project, whose root does not exist."
  - **What is wrong.** Under D43 (`src/main/env/local.ts`, "The local folder is always reachable"), a local project with a missing root reads as connected, so that seed cannot make a project unreachable.
  - **What was built instead.** The implementor seeded the project as SSH, on a saved server at 127.0.0.1:1 with no pinned host key, which is unreachable at once.
  - **The candidates.**
    - (a) Keep the SSH fixture, and amend §9's wording.
    - (b) Make a missing local root unreachable, which changes D43.
    - (c) Drop the e2e step, and cover AC7 with unit tests only.
  - **The user chose:** Revise the spec, with (a). Revision 1 amends Design §9 so that the unreachable project is an SSH project on a saved server that can't be reached. The decision is recorded under SPECS.md Open questions. T7 was unticked, then re-ticked in Mode 3.

## Carried findings

- None.
