# Build ledger: p9-usage-page-and-budgets

state: done
revision: 0
resume on approve: no
current round: 3 of 3, in revision 0
phase: reviewing
Implementor: ada2e373944188316, haiku Reviewer: ab886d2ccab226b21, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation

All 13 tasks are done. T8, T10 and T11 were finished after round 1, when the e2e could run.
E2e: models, planner-chat, smoke and usage 14 of 14; usage-budgets failed first (the test looked for a button the Workspace hides at that width), then passed after the test was fixed.

## Revision 0, round 1 (ISSUES)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| R1-1: the e2e's seeded `models.json` has no `format` and no `hasKey`, so the store refuses the file and the walk cannot pass | major | `tests/e2e/usage-budgets.spec.ts:46-76` | ACCEPT | The store returns null for both, so the whole file was set aside | Both providers seeded with `format`, `hasKey` and `lastCheck: null` |
| R1-2: dismissed warnings are never forgotten, so the bar stays hidden when the same budget is removed and set again | minor | `src/renderer/App.tsx:58`, `:188`, `src/shared/usage-page.ts:643-650` | ACCEPT | The set only grew; G8 says a budget change brings the bar back | New `seenKeptFor`, applied on every warnings read and push, with tests |
| R1-3: the page's error notice is never cleared | minor | `src/renderer/models/UsagePage.tsx:428-435`, `usage-view.ts:85-88` | ACCEPT | It was carried through every later state | Cleared when an action starts, a dialog opens or a new answer arrives, with a test |
| R1-4: `bash.exe.stackdump` is untracked in the repo root | minor | repo root | REJECT | It predates this build and is not part of it | None; left out of the commit |

## Revision 0, round 2 (PASS)

No findings. The orchestrator then found two layout defects in the captures and sent them to the implementor:

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| O2-1: the tab makes the window scroll as well as the page, so two scroll bars show | minor | the Usage tab at 1440 by 900 | ACCEPT | Hidden table captions were placed against the window and made it scroll | `.app-main` is positioned; the e2e checks that the window does not scroll |
| O2-2: the warning bar has no margin, so it touches the page title and, on the Workspace, the window's edges | minor | `src/renderer/shell/UsageWarningBar.css` | ACCEPT | The No providers bar has margins | The same margins, and space below |

## Revision 0, round 3 (PASS)

No findings.

## Spec problems

None.

## Carried findings

None.
