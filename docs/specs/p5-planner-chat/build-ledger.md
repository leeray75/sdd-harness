# Build ledger: p5-planner-chat

state: done
revision: 0
resume on approve: no
current round: 1 of 3, in revision 0
phase: reviewing (loop ended: clean)
Implementor: a83480cb015ea633f, haiku Reviewer: a38e534203b48c858, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation (Mode 1)

- Ticked: T1, T2, T3, T4, T5, T8.
- Not ticked:
  - T6: built and `pnpm build` passes; the visual check was against `Main.png` only, not `Main.dc.html`.
  - T7: `pnpm e2e` gave 39 passed, 1 failed, 2 skipped. The failure is the Copy clipboard read in `tests/e2e/chat-sessions.spec.ts:231`, which reads back an empty string on this machine; this was not checked against a baseline. The planner-chat e2e passed 5 of 5.
  - T9: not met, because of the e2e failure.
- Checks: typecheck, lint, format:check and `pnpm test` (2488 passed) all exit 0.
- Deviations:
  - The `launch` helpers in `design-tokens.spec.ts` and `projects-screen.spec.ts` now set a keyless vllm model at `127.0.0.1:9`.
  - `Shell.css` was appended through a Bash heredoc.
  - Prettier rewrote 12 files.

## Revision 0, round 1  (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

Reviewer notes, which need a runtime check:
- AC9: the Copy e2e at `tests/e2e/chat-sessions.spec.ts:231` fails locally. The orchestrator reran it on its own and it failed the same way, with the clipboard read returning "". The Copy code is unchanged, so CI decides.
- A real model through the spike address, and Stop within 2 s on a real stream.
- A visual comparison with Main.dc.html, and the Projects frame with the banner shown.

## Spec problems

- None.

## Carried findings

- None.
