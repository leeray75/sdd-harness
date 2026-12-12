# Build ledger: p8-routing-and-self-hosted-only

state: done
revision: 0
resume on approve: no
current round: 2 of 3, in revision 0
phase: reviewing
Implementor: a1252f6e9933703e5, haiku Reviewer: af59c1048dba30ed5, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Spec problems

none

## Carried findings

none

## Revision 0, round 1  (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 | minor (optional) | bash.exe.stackdump (repo root) | REJECT | The file predates the build and no task produces it; the user's standing rule says it is never deleted and never committed. Kept out of the commit by staging feature files by name. | none |

Reviewer notes on the implementor's deviations 1-9: all judged consistent with the spec; deviation 8 (banner at derivation level) acceptable, with a runtime check suggested.

## Revision 0, round 2  (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

Reviewer accepted the rejection of R1-1. Loop ended clean after round 2. T9 and T10 stay open: `pnpm format:check` fails on 16 files until they are reformatted (Prettier's write was denied to the implementor; waiting on the user).
