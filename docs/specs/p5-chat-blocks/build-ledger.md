# Build ledger: p5-chat-blocks

state: done
revision: 1
resume on approve: no
current round: 1 of 3, in revision 1
phase: reviewing (loop ended: clean)
Implementor: a10052216d1d7cb2d, haiku Reviewer: abcd85c490842053a, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation

- **Revision 0 (Mode 1, partial).** T1–T5 ticked. T6 built, but its screenshot check was not taken. T7–T9 not started. The implementor reported NEEDS-SPEC-CHANGE (below).
- **Revision 1 (Mode 3).** T6–T9 ticked. All checks exit 0: typecheck, lint, format:check, test (118 files, 2607 passed, 69 skipped), e2e (46 passed, 2 skipped, the macOS-only window tests) and build.
- **Deviations:**
  - `tsconfig.node.json` excludes, and `tsconfig.web.json` includes, `tests/unit/chat-blocks-render.test.ts`, because the test imports JSX.
  - The ask_user fixtures were corrected to the string-array schema.
  - e2e scenario 4 seeds a session file with an older unanswered card.
  - Prettier (`pnpm format`) rewrote formatting in several files.

## Revision 1, round 1 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

**Reviewer notes, which need a runtime check:**
- a real model calling `ask_user`;
- AC12's visual comparison with `Main.dc.html` and `Flow1Start.dc.html`;
- the focus ring and tab order on the radios inside a disabled fieldset.

## Spec problems

- **Revision 0 pause (from the implementation report).**
  - **The conflict:** Design §4 said "`rule-event.ts` gives it a target text of `question`", but §5 and AC11 say no question is logged.
  - **User chose:** Revise the spec, with the default target `-` (revision 1, re-approved 2026-12-03).

## Carried findings

- None.
