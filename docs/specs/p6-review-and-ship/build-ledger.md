# Build ledger: p6-review-and-ship
state: done
revision: 0
resume on approve: no
current round: 2 of 3, in revision 0
phase: reviewing
Implementor: a8935762e04aea69f, haiku    Reviewer: aa888f9a8e9460366, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Revision 0, round 1  (ISSUES)
Reviewer did not read the renderer, reviewer prompt, build-reports, build-docs, docs or tests (AC1, AC2, AC6, AC8, AC9, AC11 not confirmed this round).
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 build-finished saved for a failed build too | minor | src/main/workflow/build-calls.ts:156-175 | REJECT | Spec §6: saved "once each time a live controller reaches build-done"; a failed build reaches build-done via END_BUILD; unit test asserts both lines | None; kept as a follow-up in phase-06-progress.md for the user |
| R1-2 appendShipReceipt splits appendApprovedSpecReceipt from its JSDoc | minor | src/main/index.ts:~794-812 | ACCEPT | Confirmed | Moved appendShipReceipt above the JSDoc; no behaviour change |
| R1-3 (runtime note) AC9 kept differences missing from design-notes §7 | — | docs/design-notes.md §7 | ACCEPT | AC9 requires them written | Added three bullets |
| (runtime note) second "Approved the result" on Push again | — | src/main/index.ts | no change | Spec §6 saves on ok or pushKept; open for the user | None |

Needs a runtime check: Push again saves a second "Approved the result" receipt; AC9 kept differences (no "Claude · time" header, inline commit row, no check tile on the shipped card) may be missing from design-notes §7.

## Revision 0, round 2  (PASS)
No findings. R1-2 fix and the design-notes §7 kept differences confirmed; R1-1 rejection stands (spec §6). AC1–AC9 and AC11 confirmed statically; AC10 by the implementor's runs.
Needs a runtime check: an edited message is lost on restart and the card's commit row then falls back to the proposed message; `copyTicketNow` has no try/catch around clipboard.writeText; Push again saves a second "Approved the result" receipt.

## Spec problems
- none

## Carried findings
- none
