# Build ledger: p9-states

state: done
revision: 1
resume on approve: no
current round: 2 of 3, in revision 1
phase: reviewing
Implementor: aa038f2cc112e3e79, haiku Reviewer: a9ae42719dafe272a, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Before the review

The orchestrator ran the e2e suite with the user's permission (2026-12-16) and looked at the captures. Two passes of fixes went to the implementor before round 1:

- **Product, pass 1 (O1 to O3):** the new pointer rules took the red from the offline Models button, the fill from selected cards and the look of the open tab, and changed disabled rows; menu items were invisible on hover; the bars had 34 px above them in place of 12. Fixed.
- **Product, pass 2 (P1, P2):** a needless scroll bar on Builds with a bar above it; "Nothing yet" in the documents pane during its first read. Fixed.
- **Tests (E1 to E6):** locators and waits in `states.spec.ts` and `projects-screen.spec.ts`, and the unreachable Builds walk. Fixed.

## Revision 1, round 1 (ISSUES: 3 minor)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1 the selected switcher option has no hover or press look | minor | `src/renderer/styles/controls.css:196` | ACCEPT | It was left out of the plain rules and had none of its own | Hover and press rules added, with a check in the control test |
| R1-2 the chat can show "No messages yet." before the session list is read | minor | `src/renderer/workspace/WorkspaceScreen.tsx:360` | ACCEPT | No session is known until the list is read, so it did not count as loading | A feature or session waiting for the list now shows the skeleton |
| R1-3 Reconnect stays busy for good if its call rejects | minor | `src/renderer/builds/BuildsPage.tsx:433`, and the same in `WorkspaceScreen.tsx` and `ProjectCard.tsx` | ACCEPT | The call can reject, which skipped the reset | The flag always clears, and a rejection says "The action failed." |
| L1 (orchestrator, from a capture) the documents pane keeps a blank facts row after its first read | minor | `src/renderer/workspace/DocumentsPane.tsx` | ACCEPT | The placeholder rows shared one key | Rows keyed by index and label |
| L2 (orchestrator, from a capture) Builds says "No build yet" for a feature it could not read | minor | `src/renderer/builds/BuildsPage.tsx` | ACCEPT | A failed first read is not a missing build | Only the banner or the failed line shows |

## Revision 1, round 2 (PASS)

No findings. One optional note, a doubled comment in `src/renderer/projects/view.ts`, was merged by the orchestrator, who also corrected two sentences of D71.

Last full e2e run: 126 passed, 2 skipped, 2 failed (the clipboard tests, with the screen locked).

## Spec problems

- Revision 1 pause (from the implementation report): G7, "A read that fails for another reason keeps its own text, with no Reconnect.", gives no text for a Builds read whose call fails with no reason. User chose: Revise the spec, with "The build could not be read."

## Carried findings

none
