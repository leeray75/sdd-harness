# Phase 9 progress: Usage, cost and pilot release (F7)

Status: in progress · Started: 2026-12-13

| #   | Feature                   | Goal                                                                                                                                                                                                                                                                             | Status      | Spec                                                     | Commit                                                                       |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | p9-usage-tracking         | A usage store in app data: the tokens of every model request with its project, feature, job, provider, model and private flag; the price source and the cost rule; the cost under a chat reply, and the time and cost on the build, review and shipped cards and the Builds page | done        | [SUMMARY](../specs/p9-usage-tracking/SUMMARY.md)         | `0fb5b6b` (PR #67; work `5b19c96`)                                           |
| 1a  | p9-fix-pause-race         | A choice made while a build is still saving (Continue, Stop, Revise, Ask for changes, the restart after an approval) waits for the save and then runs, and the tests hold the save open                                                                                          | done        | [SUMMARY](../specs/p9-fix-pause-race/SUMMARY.md)         | `9d6ab68` (PR #68; work `032d2fa`)                                           |
| 1b  | p9-fix-approve-start-race | Approve result, Mark as done and Start build wait for the feature's call in flight and take its place, so no approval commits an old report and no second build starts on the same files                                                                                         | done        | [SUMMARY](../specs/p9-fix-approve-start-race/SUMMARY.md) | `87d6d6a` (PR #69; work `fb2a15f`)                                           |
| 2   | p9-usage-page-and-budgets | The "Usage and budgets" tab of Models and agents: tokens and cost per feature, job and model, price editing, and an optional monthly budget per provider with a warning at 80%                                                                                                   | done        | [SUMMARY](../specs/p9-usage-page-and-budgets/SUMMARY.md) | `aabea8e` (PR #70; work `db68540`)                                           |
| 3   | p9-states                 | Every state of design-notes section 9 that is missing or partial (hover, pressed, loading, no projects, no providers, environment unreachable, documents pane collapsed), and dark scroll bars                                                                                   | done        | [SUMMARY](../specs/p9-states/SUMMARY.md)                 | `5a4f411` (PR #71; work `f30d0fc`, `211e86c`)                                |
| 3a  | p9-fix-git-test-limit     | The 20-second limit of the two unit suites that run real git is raised to 60 seconds, so a stalled Windows CI runner does not fail them                                                                                                                                          | done        | [SUMMARY](../specs/p9-fix-git-test-limit/SUMMARY.md)     | `cc5ae39` (PR #72; work `a7336d9`)                                           |
| 4   | p9-accessibility          | The accessibility pass against design-notes section 10 and WCAG 2.2 AA: tab order, focus, live regions, reduced motion, contrast, and the Ctrl/Cmd+K action menu                                                                                                                 | done        | [SUMMARY](../specs/p9-accessibility/SUMMARY.md)          | `bede0e5` (PR #73; work `5d7438c`, `211abd7`)                                |
| 5   | p9-pilot-metrics          | Every metric of the PRD success table measured on the user's computer, a way to mark a blocked tool call as wrongly blocked, and Export pilot report                                                                                                                             | done        | [SUMMARY](../specs/p9-pilot-metrics/SUMMARY.md)          | `70758b8` (PR #74; work `6a243be`, `0e27f6c`, `010a9f4`)                     |
| 6   | p9-signed-builds          | Installers for Windows, macOS and Linux from a tag-driven release workflow into a draft release, with SHA256SUMS.txt; unsigned until the signing secrets exist (D74)                                                                                                             | done        | [SUMMARY](../specs/p9-signed-builds/SUMMARY.md)          | `8511d4d` (PR #75), `d869baa` (PR #76); work `62552d3`, `a34f389`, `f94557d` |
| 7   | p9-auto-update            | Auto-update with release notes from the published releases, and the pilot checklist                                                                                                                                                                                              | done        | [SUMMARY](../specs/p9-auto-update/SUMMARY.md)            | `d139e62` (PR #77; work `e11867e`)                                           |
| 8   | p9-same-model-review      | One model for both jobs: one tested model can be given Writes code and Reviews code; a checkbox picks the writer model over a different reviewer, and a plain note replaces the "Must differ from the writer" warning (D76)                                                      | in progress | [SUMMARY](../specs/p9-same-model-review/SUMMARY.md)      | —                                                                            |

## Decisions added

- **D69** (row 1, `p9-usage-tracking`): the usage store as the fifth app-data store, the price table and its date, who is priced, the fixed cost, working time and the 13 months.
- **D70** (row 2, `p9-usage-page-and-budgets`): the usage page and budgets: the user's prices before the table (new requests only), the settings file `usage-settings.json`, one optional monthly budget per hosted provider or server not marked private (local calendar month, warnings at 80% and 100%, nothing stopped), and the defaults of the plan, including no default budget.

- **D72** (row 4, `p9-accessibility`): the accessibility pass: focus rings and the focus on a page change, the Ctrl/Cmd+K action menu, one announcer for the status lines, the log regions, reduced motion, the `border/field` token, the scan with axe-core, and the Builds side panel at full height.
- **D71** (row 3, `p9-states`): the states section 9 leaves undrawn. Every live control reacts to the pointer (`src/renderer/styles/controls.css`), one skeleton for first loads, the No projects card and the unreachable banner shared by the pages, a busy button, a failed load with Try again, dark scroll bars, and "Near the limit" as the budget level word. The word changes D70's text, and D70 stays as it was written.

- **D73** (row 5, `p9-pilot-metrics`): the pilot metrics on this computer only: the record file `pilot-metrics.json` kept 13 months, the events and the two gate checks at Approve result, the Pilot metrics section, the wrongly-blocked mark, the one-time first-ship question, and the export as one Markdown file with no names.
- **D74** (row 6, `p9-signed-builds`): pilot builds are unsigned until the signing accounts exist, a `v*` tag builds a draft release, and `SHA256SUMS.txt` covers all three OSes.
- **D76** (row 8, `p9-same-model-review`): one model for both jobs. Reviews code is offered the writer's model when no other tested model qualifies, a checkbox picks it over a different reviewer, and the note replaces the "Must differ" warning. It replaces D66's "never the writer's suggestion" rule.
- **D75** (row 7, `p9-auto-update`): the update check against the public GitHub Releases, in place on Windows and the AppImage, a notice only on unsigned macOS and a deb, on by default with a switch.

## Decide during planning

Settled with the user at the phase start:

- **Subtasks:** the seven above. The suggested four were adjusted: usage is split into recording and the page with budgets, the states and the accessibility pass are separate, the pilot builds are split into signing and auto-update, and the pilot metrics have their own row because the Definition of done needs them.
- **Code signing (row 6):** the user gets an Apple Developer Program membership and a Windows signing service or certificate. Both need lead time, so they are started now. Only the user creates the accounts and adds the GitHub secrets. Linux gets checksums.
- **Pilot metrics (row 5):** kept on the user's computer only, with no telemetry. An Export pilot report button saves a file of counts and times, with no code, prompts or names, that the user sends by hand. Row 5 records this as the next D-number.

- **Prices (row 1):** settled in D69: a price table shipped with the app, which row 2 lets the user edit; a server that is not private shows a cost when the model's name is in the table, and tokens only when it is not.

Still open, for the row that needs it:

- **Row 5:** who is on the pilot team, and when the two-week baseline starts (PRD open question). Settled in D73: the user alone for now, and the baseline starts after row 5 is merged.

Found while orienting:

- **Row 1:** every adapter reports token counts (`Usage` in `src/agent/provider/types.ts`) and the loop sums them (`LoopUsage` in `src/agent/loop.ts`). The chat keeps one total per reply (`src/main/chat/runs.ts`), and the build's usage is not kept.
- **Row 1:** a failed run returns `usage: null` (`src/main/workflow/job-runner.ts`), and a `restart` event drops the broken reply's usage, so tokens spent there are lost today.
- **Row 1:** with the backup switch-over (D68) one run can use two models. Its usage must be counted per request on the model that answered.
- **Row 1:** the build activity log (D62) is cleared at each Start build and deleted at close, so it can't hold usage. A fifth app-data store needs a decision and a change to `tests/unit/env-boundary.test.ts`.
- **Rows 3 and 4:** the shortcuts Ctrl/Cmd+P and Ctrl/Cmd+N are in `src/renderer/App.tsx`. Row 4 adds Ctrl/Cmd+K (D72). `color-scheme` is set in `base.css` (row 3).
- **Row 4 (`p9-accessibility`, D72):** the field border is the new token `border/field` (`#667080`); the action menu's entries are in `src/shared/action-menu.ts`; the announcer is `src/renderer/shell/announcer.ts` with `AnnouncerRegion.tsx` (named so on Windows and macOS, where `Announcer.tsx` and `announcer.ts` are one file to the resolver).
- **Row 7:** the repository is public, so GitHub Releases can be the update feed with no token in the app.

## Follow-ups

- **From row 7 (`p9-auto-update`, D75):**
  - The first real update, from one published release to the next, is not run by CI: it needs two published releases. It is step 5 of `docs/pilot-checklist.md`, done by the user after the merge on Windows and the AppImage; its result (the two versions and the OS) goes here.
  - The e2e walk (`tests/e2e/updates.spec.ts`) and the axe scan of the bar and What's new (`tests/e2e/accessibility.spec.ts`) run in CI with the e2e suite, on all three OSes. They use the fake updater only; no test reaches GitHub.
  - The macOS signing state is read with `codesign` through the environment's process part. A build that cannot be read, or one that is ad-hoc signed with no team identifier, is `notify`. Signing the macOS builds later changes the mode with no code change, but the first signed release must be checked with step 6 of the checklist.
  - The release notes are the GitHub release body with its HTML turned to text by a small rule: tags are dropped, block ends become line breaks, entities are decoded, and the text is capped at 20,000 characters. A release body that is not a string, or is a list, shows "No release notes.". A richer rendering is not part of this row.
  - An installed app is offered a version only once the draft is published (D75, `docs/releasing.md`). A draft that is published without its update files (`latest*.yml` and the blockmaps) is not found by the updater; the dry run keeps them as artifacts so this is seen before a tag.
  - Check for updates from the menu and the Updates section both use the snapshot's last-check time to show a finished result. A check that is already running is not repeated.

- **From row 1 (`p9-usage-tracking`):**
  - Row 2 reads `UsageStore.read()` and the pure totals in `src/shared/usage.ts` (`groupTotals`, `featureTotal`, `buildTotal`, `sessionTotal`); the price table is `src/shared/model-prices.ts`. It is shipped data with its date and two source addresses, so price editing there overrides it; past records keep the cost they were given.
  - A cost is the vendor's list price. A gateway's own price, a fast, batch or regional price and a discount are not seen.
  - The shipped table must be read again from the two vendor pages when prices change, until row 2 lets the user edit it. Models that are not in the table show tokens only.
  - Kept differences, listed in `docs/design-notes.md`: no time per review round, no estimate before a build, no "Session total" line, the review result card's "Build total" is a line in the card and not in a message footer.
  - A server that reports no token counts makes no record, so its work is missing from the totals. A crash loses up to half a second of records and the step it interrupts.
  - The usage of Test models and Test connection is not recorded (they belong to no project or job).
  - Runtime checks for a person with a real model: a chat reply and a build against a hosted model show a cost that matches the vendor's own usage page to within list-price rounding; a model behind a gateway shows tokens only unless its name is in the table.

- **From row 1a (`p9-fix-pause-race`), the check of Start build and Approve result (read, not changed):**
  - Approve result is not affected in a way that loses a click. `approveInner` gates on the controller's node only (`controllerNode`, `src/main/workflow/ship.ts:237-240`, then `ship.ts:364`), so in the gap after `build-done` and before `SUMMARY.md` is written it reads the file: a first build has none and is refused with the summary text (`ship.ts:370-375`), visible to the user. After a change round, though, the old `SUMMARY.md` is still on disk, so a click in that gap could approve and commit the previous round's report. It needs a click in a window of a few milliseconds, and no failure has been seen. A fix would make the ship handlers wait for the same call in flight (`flights` in `src/main/workflow/build-calls.ts`). **Fixed by `p9-fix-approve-start-race`** (row 1b): the ship handlers run through `shipStep`.
  - Start build is not affected by a lost click. `start()` refuses only while `liveController` is defined (`build-calls.ts:450`), and a controller at `build-done` is not live (`isLive`, `src/main/workflow/build-loop.ts:466-468`), so Start build in the gap is accepted and creates a second controller on the same files (`build-calls.ts:499`) while the first one's `finish` is still writing the ledger and `SUMMARY.md` (`build-loop.ts:885-896`). The new controller writes its own ledger at once, so the two can interleave their writes of one file. The window and the same tiny gap make it unlikely, and no failure has been seen. A fix would make `start` wait for the feature's call in flight too. **Fixed by `p9-fix-approve-start-race`** (row 1b): `start` waits for the call in flight and takes the place.

- **From row 2 (`p9-usage-page-and-budgets`):**
  - Settled (the PRD's open question on the default budget, D70): none. A budget is set by the user; nothing warns until then, and warnings are the only effect.
  - The Usage and budgets tab is built to the Models and providers page's classes and tokens. It was compared with `Providers.png` at 1440 by 900, and `docs/design-notes.md` lists the kept differences. The e2e walk is `tests/e2e/usage-budgets.spec.ts`.
  - Focus, Escape and Enter in the four dialogs and the bar's Dismiss are native-dialog behaviour, covered by the walk and not by a unit test (no DOM in the node test environment).
  - The page reads every kept month's records when it opens and after each push (at most once a second). A long history makes that read slower; the budget watch does not read the files again. Revisit if a large history feels slow.
  - The budget watch counts from its first read on, and a batch written during that read is counted once. It holds the current month only, so a crash before a batch is written loses up to half a second of records, as D69 says.
  - A removed provider's budget is removed; a budget saved for a server that later becomes private is ignored and kept, not deleted, so turning privacy off brings it back.
  - A price the user types is trusted as typed; nothing checks it against the vendor. The shipped table is still read again from the two vendor pages when prices change.
  - The settings file has a version of 1 and no migration. A file of another version is set aside, as `models.json` is.
  - A Prices list row is keyed by the normalized model name, so `vendor/name-2026-01-02` and `name` are one row and one price.
  - **For row 4 (`p9-accessibility`), from before row 3's work:** fixed by row 4 (D72). The Builds page cancels its padding as Projects does, so its side panel is full height and flush right.

- **From row 5 (`p9-pilot-metrics`):**
  - The first-ship question has no e2e test: its walk needs a closed feature with a marked-done receipt and a review result, a fixture the e2e suite does not seed yet. Its rules are unit tested (`tests/unit/pilot-calls.test.ts`, `tests/unit/pilot-metrics.test.ts`), and the card's render test shows no question before the app says it is open. Add the walk to `tests/e2e/full-walk.spec.ts` or a fixture with the shipped card.
  - Spec ready is recorded when the Projects overview scans a feature whose stage offers Approve spec. The overview recomputes on a watcher refresh, a connection change or an action, so a spec approved while the app was closed is recorded at the first scan after it, not at the moment it was written.
  - Metric 3's head check reads the branch head at the moment of Approve result. A commit the user makes by hand after the approval counts as a missed gate, as `docs/pilot-metrics.md` says. The retry of a kept push takes no new check.
  - Metric 2 with a median and no baseline reads "No data" with "Enter the baseline to compare"; no word is given without a comparison. Revisit if the pilot finds it unclear.
  - The Activity panel's mark is drawn only with a build's ledger (`build-ledger.md`) and tasks, as the Builds page shows a build; the e2e seeds both. The mark survives a restart through the pilot record.
  - The baseline is the user's own two-week measure (`docs/pilot-metrics.md`), taken after row 5 is merged. Nothing in the app computes it.

- **From row 6 (`p9-signed-builds`, D74):**
  - macOS auto-update limit for row 7: an unsigned macOS build cannot be updated in place, so row 7 can update macOS only once the four macOS signing secrets are set (`docs/releasing.md`). Windows and Linux are not limited this way.
  - AC8 was met by dry run 50363490932 on the feature branch, after the fix in PR #76 (the first dry run on `main`, 50360966578, failed on macOS because an empty `CSC_LINK` was read as a path; empty signing variables are now unset before electron-builder runs). All three OSes built, with `SHA256SUMS.txt` and the notes.
  - The first real tag (`v0.1.0` or the next version) is the check of the draft release, the checksums and the signing lines on all three OSes. Until then the build of the three OSes is confirmed only by the dry run.

## Definition of done check (2026-12-18)

Every row is done and merged. Two of the four items hold, and two need a person at the keyboard, so the phase stays in progress.

- **F7 acceptance criteria: hold.** Tokens and cost per feature, job and model, with private servers showing tokens only (`tests/unit/usage-totals.test.ts`, `usage-meter.test.ts`, `usage-page.test.ts`), and the optional monthly budget with its warning from exactly 80% (`usage-page.test.ts`, `usage-budgets.test.ts`, `usage-warning-bar.test.ts`). The comparison with a vendor's own usage page is still a manual check (follow-ups, row 1).
- **The pilot can measure every metric in the PRD success table: holds.** All five are in the Pilot metrics section and the report (`docs/pilot-metrics.md`, `tests/unit/pilot-metrics.test.ts`). The baseline for metric 2 is the user's two-week measure and has not been taken yet.
- **Pilot builds install on all three OSes: open.** The installers, with the updater in them, were built on `main` at `d853b5c` by [dry run 50423982145](https://github.com/leeray75/sdd-harness/actions/runs/50423982145): seven installers, all unsigned, with their checksums. None has been installed or started yet. Steps 1 to 3 of `docs/pilot-checklist.md`.
- **Installed builds learn of a newer release: built, not seen in a real install.** Unit tests and the e2e walk cover it with a fake updater. The real update needs two published releases, and none exists yet. Steps 5 and 6 of `docs/pilot-checklist.md`.

## Phase summary

(written when the phase is done)
