# Phase 9 progress: Usage, cost and pilot release (F7)

Status: in progress · Started: 2026-12-13

| #   | Feature                   | Goal                                                                                                                                                                                                                                                                             | Status  | Spec | Commit |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---- | ------ |
| 1   | p9-usage-tracking         | A usage store in app data: the tokens of every model request with its project, feature, job, provider, model and private flag; the price source and the cost rule; the cost under a chat reply, and the time and cost on the build, review and shipped cards and the Builds page | pending |      |        |
| 2   | p9-usage-page-and-budgets | The "Usage and budgets" tab of Models and agents: tokens and cost per feature, job and model, price editing, and an optional monthly budget per provider with a warning at 80%                                                                                                   | pending |      |        |
| 3   | p9-states                 | Every state of design-notes section 9 that is missing or partial (hover, pressed, loading, no projects, no providers, environment unreachable, documents pane collapsed), and dark scroll bars                                                                                   | pending |      |        |
| 4   | p9-accessibility          | The accessibility pass against design-notes section 10 and WCAG 2.2 AA: tab order, focus, live regions, reduced motion, contrast, and the Ctrl/Cmd+K action menu                                                                                                                 | pending |      |        |
| 5   | p9-pilot-metrics          | Every metric of the PRD success table measured on the user's computer, a way to mark a blocked tool call as wrongly blocked, and Export pilot report                                                                                                                             | pending |      |        |
| 6   | p9-signed-builds          | Installers for Windows, macOS and Linux from a release workflow, signed on Windows and macOS (notarized), with checksums for Linux                                                                                                                                               | pending |      |        |
| 7   | p9-auto-update            | Auto-update with release notes from the published releases, and the pilot checklist                                                                                                                                                                                              | pending |      |        |

## Decisions added

- (none yet)

## Decide during planning

Settled with the user at the phase start:

- **Subtasks:** the seven above. The suggested four were adjusted: usage is split into recording and the page with budgets, the states and the accessibility pass are separate, the pilot builds are split into signing and auto-update, and the pilot metrics have their own row because the Definition of done needs them.
- **Code signing (row 6):** the user gets an Apple Developer Program membership and a Windows signing service or certificate. Both need lead time, so they are started now. Only the user creates the accounts and adds the GitHub secrets. Linux gets checksums.
- **Pilot metrics (row 5):** kept on the user's computer only, with no telemetry. An Export pilot report button saves a file of counts and times, with no code, prompts or names, that the user sends by hand. Row 5 records this as the next D-number.

Still open, for the row that needs it:

- **Row 1:** where prices come from (a table shipped with the app, prices the user enters, or both), how cached tokens are priced, and what a server that is not private shows (for example agentgateway in front of a hosted model).
- **Row 2:** the default monthly budget per provider, if any (PRD open question).
- **Row 5:** who is on the pilot team, and when the two-week baseline starts (PRD open question).

Found while orienting:

- **Row 1:** every adapter reports token counts (`Usage` in `src/agent/provider/types.ts`) and the loop sums them (`LoopUsage` in `src/agent/loop.ts`). The chat keeps one total per reply (`src/main/chat/runs.ts`), and the build's usage is not kept.
- **Row 1:** a failed run returns `usage: null` (`src/main/workflow/job-runner.ts`), and a `restart` event drops the broken reply's usage, so tokens spent there are lost today.
- **Row 1:** with the backup switch-over (D68) one run can use two models. Its usage must be counted per request on the model that answered.
- **Row 1:** the build activity log (D62) is cleared at each Start build and deleted at close, so it can't hold usage. A fifth app-data store needs a decision and a change to `tests/unit/env-boundary.test.ts`.
- **Rows 3 and 4:** the shortcuts Ctrl/Cmd+P and Ctrl/Cmd+N are in `src/renderer/App.tsx`; Ctrl/Cmd+K is not built. No `color-scheme` is set.
- **Row 7:** the repository is public, so GitHub Releases can be the update feed with no token in the app.

## Follow-ups

- (none yet)

## Phase summary

(written when the phase is done)
