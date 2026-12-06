# Build ledger: p6-build-start
state: done
revision: 0
resume on approve: no
current round: 2 of 3, in revision 0
phase: reviewing
Implementor: a23e6e136fb2fb95e, haiku    Reviewer: ac77cabb58e38ca4a, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation (Mode 1)
T1–T5 and T7 done and ticked; T6 and T8 left unticked. typecheck, lint, format:check, build pass; unit 142 files, 3070 passed, 69 skipped. build-start e2e 7 passed (a–g; captures taken inside a and b). Full e2e 86 passed, 2 skipped, 3 failed: smoke (bridge list, since fixed and passing alone) and the two clipboard read-back tests (documents-pane (f), chat-sessions Copy), which fail on this machine because Electron's clipboard read returns "" (known environment limit, progress file row 2; they passed on CI for PR #50). Deviations 1–12 reported (extra accessors isPauseRequested/lastProblem; specProblemOf from the ledger; controller created before the interrupted line; round shown from 1; existing tests updated to the new contract: headless walk, next-bar (d), smoke, bridge; captures inside (a)/(b); receipt wrapper in index.ts; ModelState.model; workflow PNG diagrams not redrawn; chat list follows content via ResizeObserver; Revise sends edit-approved-spec after the resume IPC resolves).

## Revision 0, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: orphaned doc comment of the removed EDIT_REFUSED constant | minor | tests/support/headless-walk.ts:99 | ACCEPT | Confirmed: the comment sat above the scripted-replies banner with nothing under it | Comment deleted |
| R1-2: a paused build's card shows "Round n · now" with the live phase; no pause state in text | minor | src/renderer/workspace/BuildCard.tsx:37-55 | ACCEPT | Confirmed: a paused build keeps its controller, so build.live was true and pausedBy was never read; SPECS §7 needs status in text | `live` also requires ledger.pausedBy === ''; a paused build shows "Paused by you" or "Paused on a spec problem" (BUILD_CARD_TEXTS.paused, build-card__state), no live outline, no future rounds while paused. Checks: format:check, typecheck, lint, headless-e2e unit, build pass; build-start e2e 7 passed |

Reviewer note: the first round-1 report covered only the main side; on request the same reviewer completed round 1 over the shared, renderer, tests and docs rows. Not opened: WhoDoesWhatCard.tsx, ChatView.tsx, the CSS bodies (hex grep only), unit tests, doc prose. Runtime notes: pause on the last step ends as done; interrupted detection against a real ledger (scenario g); T6/T8 need CI.

## Revision 0, round 2  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | The reviewer verified R1-1 and R1-2 and also read WhoDoesWhatCard.tsx (and its CSS) and the ChatView.tsx diff, the two files not opened in round 1: they meet SPECS §7 and AC4, AC5, AC10. Runtime notes: the ResizeObserver keeping the card in view (scenario b); the by-eye comparison with Flow3Approved and Flow4Building is the user's | |

Orchestrator check after round 2: typecheck, lint, format:check pass; unit 142 files, 3070 passed, 69 skipped.

## Spec problems
- none

## Carried findings
- none
