# Plan: Approve result and Start build wait their turn

Ticket:
Status: approved
Date: 2026-12-13

## Objective

`p9-fix-pause-race` made Continue, Stop, Revise and Ask for changes wait while a build is still saving. Approve result and Start build do not wait yet. This fix makes them follow the same rule, so one feature never has two of these steps running at once.

## Scope

- **In:**
  - **Approve result and Mark as done** wait for a build that is still saving. The commit then holds the new report, not the previous round's.
  - **Start build** waits for a build that is still saving, and a second Start build for the same feature is refused while the first is starting or running.
  - **Ask for changes and Start build** wait while Approve result or Mark as done is committing and pushing, so the writer can't edit files during the commit.
  - Tests that hold the save, the start and the commit open on purpose, so each gap is hit every time.
- **Out:**
  - Any change to the workflow's nodes, the ledger format, git's steps, the window or its texts.
  - Two different features of one project working in the same folder at once.

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Fix now or later? | Now (the user, 2026-12-13) | Before the pilot builds |
| Include Ask for changes during an approval? | Yes: the same fix covers it, and the gap lasts as long as the commit and the push | Leave it as a follow-up |
| What does a click in the gap do? | It waits, checks again, then runs or gives the existing refusal | Refuse it at once: the user has to click again for no reason they can see |
| A second Start build? | Refused with the existing "already running" reason | Ignore it silently |
| Base branch | `main`, on `feature/p9-fix-approve-start-race` | None |
| New D-number? | No: this repairs D38, D59 and D60 and settles nothing new | None |

## Approach

1. In `src/main/workflow/build-calls.ts`, reuse the record of each feature's call in flight that `p9-fix-pause-race` added.
2. `start` waits for the call in flight, checks again that no build is live, and takes the feature's place with no wait in between. It keeps the place until the build's own call takes over, or until the start is refused or fails.
3. A new function on the build calls runs a ship step in the feature's place and gives the place back at the end, also when the step fails.
4. The ship handlers run Approve result and Mark as done through it. A build at work is still refused at once. The user-gesture checks are unchanged and still run first.
5. Tests, then docs.

## Verified assumptions

All from reading the code; none was reproduced yet. The new tests show each one failing before the change.

| Assumption | Evidence |
| --- | --- |
| Approve can read the old report | `gate` in `ship.ts` looks at the node only. `finish` in `build-loop.ts` writes `SUMMARY.md` last, after the node and the ledger already say done |
| Two builds can start | `start` in `build-calls.ts` checks for a live build, then awaits several steps before it stores the new controller |
| Start build can overlap a build that is saving | A controller at `build-done` is not live, so `start` accepts |
| Ask for changes can overlap an approval | `changes` checks the node only, and an approval is not recorded as a call in flight |
| The window does not rule these out | The Next bar disables only the button that was pressed, and Ask for changes is sent from the review card |

## Risks

- A wait that never ends would block the feature. Git's steps have time limits (30 s for a local step, 2 minutes for a push), so an approval always gives the place back. A hung save already blocks the build today.
- Ask for changes sent during a slow push can wait up to those limits before the round starts.

## Open questions

None.
