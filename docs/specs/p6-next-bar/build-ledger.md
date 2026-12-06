# Build ledger: p6-next-bar
state: done
revision: 2
resume on approve: no
current round: 2 of 3, in revision 2
phase: reviewing
Implementor: a7f3fed743a296267, haiku    Reviewer: a19cb0ad552b289a3, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation (Mode 1)
T1–T4 and T6 done and ticked; T5 and T7 not met. typecheck, lint, format:check pass; unit 2999 passed, 69 skipped. Full e2e: 76 passed, 5 failed, 2 skipped (chat-blocks 1 and 3, chat-sessions copy: layout; smoke key list: since fixed; add-project 1440: flaky, passes alone). next-bar.spec.ts 7/7 in targeted runs. Full e2e not re-run after the fixes.

## Implementation (Mode 3, after revision 2)
T4b, T5, T6 and T7 done; all seven tasks ticked. typecheck, lint, format:check pass; unit 140 files, 3004 passed, 69 skipped; full e2e 82 passed, 0 failed, 2 skipped (macOS-only window chrome). Implementor deviations: aria-valuenow is the saved height and can exceed aria-valuemax (the cap) in a short window (recorded in the progress follow-ups); documents-pane e2e (h) now expects collapsed at 820 px and expanded at 1100 px; the pane chrome falls back to 200 px before the first open.

## Revision 2, round 1  (ISSUES)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: two design-notes lines still say Stop is in the message box (p5 Built so far, Kept differences); dead `.message-box__send--stop` rule in Chat.css | minor | docs/design-notes.md:241, :250; src/renderer/workspace/Chat.css:279 | ACCEPT | Both lines stale under AC11; the rule is unused | Both lines now say Stop is on the Next bar (p6-next-bar, D58) and Send is disabled while a reply is written; the dead rule and comment removed from Chat.css |
| R1-2: a drag starts from the saved height, not the shown body, so under an automatic cap the first move jumps the body to the cap and saves it | minor | src/renderer/workspace/DocumentsPane.tsx onSeparatorDown/onSeparatorMove | ACCEPT | Confirmed: the drag began from the saved height | The drag starts from `bodyHeight`, the body shown at pointer-down. Runtime check confirmed by next-bar (h). Also found while checking: next-bar (h) raced the re-measure after a resize (test-only fix: skip from the content size, the body check polls up to 5 s, the return to 800 px polls innerHeight); (h) passed 3 of 3. Checks: typecheck, lint, format:check pass; documents-pane unit 68 passed; documents-pane + next-bar e2e 16 passed. Full e2e not re-run this round |

Reviewer accepted deviations 1–8 (5 as documented in the follow-ups). Runtime check: the first drag move switches from the automatic cap to the user's cap.

## Revision 2, round 2  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | The reviewer verified R1-1 and R1-2 and read the (h) test change as timing and robustness only, with no weakened assertion. Runtime note: the full e2e was not re-run after the round 1 fixes; CI confirms it | |

## User-requested round U1 (after result approval; not counted against the cap)  (PASS)
| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| U1-1: CI run 47622524688 (PR #51): windows-latest and macos-latest fail next-bar e2e (h) at line 431, with the chat at 126.36 and 86.36 px against the 160 px floor; the runners' windows can't reach 800 px of content height | major (CI red) | tests/e2e/next-bar.spec.ts (h) | ACCEPT (test-side cause) | The product holds the spec (floor kept or pane collapsed); the test assumed an 800 px window | Test only: (h) reads the content height with getContentSize after asking for 1280x800; the 800 px checks run only when it reached 800 and are otherwise skipped with a "not checked" annotation; Expand ≥ 120 and the drag's valuenow == valuemax and max < 300 hold at any height and stay; 160 and 120 not lowered; the 1100 px part unchanged. Local: typecheck, lint, format:check pass; next-bar + documents-pane e2e 16 passed. Reviewer: PASS, no findings (note: the skip path runs only on CI) |

## Spec problems
- Revision 0 pause (from the implementation step): SPECS §6 "placed directly above the message box" and AC2 "It is never absent", with D57's "collapsed under 800 px of window height, else 210 px". At the default 1280 by 800 window the documents pane is 405 px, so adding the 87 px bar leaves the chat 0 px and the message box runs past the window bottom (message box bottom 848 in an 800 px viewport). Three chat e2e tests that click chat items fail. The spec does not say which region gives way. Candidates: (1) keep the layout, the chat-item tests set 1440 by 900; (2) pane collapsed under 900 px instead of 800; (3) cap the pane's height at a share of the main column; (4) a compact one-row bar, plus 1, 2 or 3. User chose: Revise the spec. Revision 1 decisions: cap the pane's body so the chat keeps at least 160 px (`docsBodyCap`, Design §6 "The chat keeps room", AC12, amends D57's height rule; new task T4b, T5 adds scenario (h), T6 unticked for the D57 amendment); keep the design's two-line bar. Awaiting the user's `/sdd:approve p6-next-bar`.

- Revision 1 pause (from the Mode 3 step; no edits that round): SPECS §7 (h) "at a 1280 by 800 window with the pane open, the chat region is at least 160 px tall" conflicts with §6's cap. Measured at 1280 by 800: main inner 602 px; header and stepper 95, gaps 28, pane chrome 195, minimum body 120, chat 160, bar 87, message box 71 = 756 px. The cap collapses the pane below about 960 px of window height, and the documents-pane e2e tests that open the pane at 800 px would find Expand disabled. Candidates: (1) keep the cap, restate (h) as collapsed at 800 and open at 1280 by 1000; (2) the main column scrolls; (3) D57 default collapsed under 960 px; (4) smaller CHAT_MIN_HEIGHT and a one-row bar, plus 1 or 3. User chose: Revise the spec (revision 2, the last allowed). Decision: the 160 px chat floor applies only when the app chooses the height (load, resize), so the pane starts collapsed below about 960 px of window height; an explicit Expand or drag opens it with a body of at least 120 px, the chat may shrink, and the message box stays inside the window. (h) and AC12 restated; T4b revised; the documents-pane e2e helper clicks Expand. Awaiting the user's `/sdd:approve p6-next-bar`.

## Carried findings
- Deviations reported by the implementor (not findings): `planApprovedPrompt(feature)` is a function in chat-sessions.ts, not a constant; `NEXT_BAR_TEXTS.failed` added for a rejected call without a reason; the approved-spec receipt wrap in index.ts is covered by e2e (d) only; README's status paragraph is still phase 5 wording (only the decisions range updated).
