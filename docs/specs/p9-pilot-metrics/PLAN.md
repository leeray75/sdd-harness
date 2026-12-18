# Plan: p9-pilot-metrics

Ticket: none (Phase 9 row 5, planned without a ticket)
Status: approved
Date: 2026-12-18

## Objective

The pilot must be able to measure every row of the PRD success table. The app records what it needs on this computer only, with no telemetry, shows the five metrics on the Usage and budgets tab, lets the user mark a blocked tool call as wrongly blocked, and saves an Export pilot report file of counts and times (no code, prompts, paths or names) that the user sends by hand. This is recorded as D73.

## Scope

- **In:**
  - A pilot record in app data (`pilot-metrics.json`), written like `usage-settings.json` through the local environment and `writeFileAtomic`, so no new store touches the file system directly and `tests/unit/env-boundary.test.ts` is unchanged.
  - Recording, with times: the app's first start; per feature, spec ready, spec approved, result approved, marked done; every refused tool call (job and tool only); each "wrongly blocked" mark; each gate check at Approve result; the answer to the first-ship question.
  - The five metrics, computed by a pure module `src/shared/pilot-metrics.ts`.
  - A "Pilot metrics" section at the end of the Usage and budgets tab: the five rows with value, target and word (on target, not yet, no data), a field for the baseline median, and Export pilot report.
  - "Mark as wrongly blocked" (and undo) on each blocked line of the Builds page Activity panel.
  - A one-time question on the shipped card of the first feature shipped on this computer.
  - An "Export pilot report" entry in the Ctrl/Cmd+K action menu.
  - Docs: D73, `docs/pilot-metrics.md` (what each metric counts, how to take the two-week baseline by hand, what the file holds), the PRD open question answered, CHANGELOG, CLAUDE.md, README, design notes, progress file.
- **Out:** sending anything over the network; merging reports from several people; metrics for features finished before this ships (no history to read); signed builds and auto-update (rows 6 and 7); a listening test with a real screen reader (manual, `docs/accessibility-checks.md`).

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Feature slug, base | `p9-pilot-metrics`, branch `feature/p9-pilot-metrics` from `main` (carries the two unpushed progress commits) | — |
| Pilot team (user) | Just the user for now; the report is per computer, so more people later means more files | A small team; decide later |
| Baseline start (user) | The two weeks start after this feature is merged; the user types the measured median into the app | Already measured; decide later |
| Where the data lives (phase decision) | On this computer only, no telemetry; export by hand | Opt-in upload |
| Where the metrics show (default) | A section at the end of the Usage and budgets tab | A third tab; a page of its own |
| Metric 1: first feature without help (default) | On the shipped card of the first feature shipped on this computer, one question "Did you need help or the docs to ship this?" (Yes / No / skip); the report also gives the time from first start to first ship | Infer from Help or docs opens; no measure |
| Metric 2: spec ready to approval (default) | Spec ready = the time the spec stage first shows Approve spec for the feature; approval = the lock's `approvedAt`. Median in hours over features approved in the period, against the baseline median the user types (none entered: no comparison) | Plan approval as the start |
| Metric 3: missed gate (default) | At Approve result the app records two checks: the spec hash still matches the approved one, and the branch head equals the head recorded at spec approval plus only the app's own commits. A shipped feature with a failed check counts as missed | Count refused ship steps only |
| Metric 4: wrongly blocked (default) | Every refused tool call counts (job and tool, no target); marks are kept in the pilot record because the activity log is cleared at Start build. Share = marked / refused | Count denials only, with no mark |
| Metric 5: self-hosted share (default) | From the usage store: tokens of the writes-code job on servers marked private / all writes-code tokens in the period; "Not used" when there are none on private servers | Count requests instead of tokens |
| Period (default) | Since the first record, with the start and end dates in the report | A period picker |
| Export format (default) | One Markdown file, `sdd-harness-pilot-report-<date>.md`, saved through the OS save dialog: app version, OS, period, the five metrics with their counts, and the per-feature durations with features numbered, not named | JSON; both |
| What a report never holds | Project, feature, file, branch, model and provider names, prompts, code, targets of tool calls, secrets | — |
| Retention (default) | 13 months, as the usage store (D69) | Forever |

## Approach

1. **Shared rules** `src/shared/pilot-metrics.ts`: the record types and parser, the five computations, the target words, and the report text (pure, unit tested).
2. **Pilot record** `src/main/pilot/store.ts` (local environment + `writeFileAtomic`, injected clock and folder) and `src/main/pilot/calls.ts` (the `harness:pilot` read, the baseline save, the mark and the first-ship answer, the export with the save dialog, and a push on change).
3. **Hooks where events happen:** the app start (`src/main/index.ts`); spec ready and spec approved (the spec lock and the stage derivation, `spec-lock.ts`, `spec-handlers.ts`); result approved and done with the gate checks (`ship.ts`, using `headCommit` in `src/main/git/git.ts`); refused tool calls (the activity recorder `src/main/activity/recorder.ts`, where a denied gate decision is already recorded).
4. **Window:** the section in `UsagePage.tsx` with its view rules in `usage-view.ts`; the mark on blocked lines in `ActivityLog.tsx`; the question in `ShippedCard.tsx`; the entry in `src/shared/action-menu.ts`. Accessible names, focus and announcements follow D72; the axe scan in `tests/e2e/accessibility.spec.ts` covers the new section.
5. **Tests:** unit tests for the pure module, the store, the calls and each hook; e2e for the section, the mark, the question and the export (to a temp folder). The e2e must hold at a 680 px high window (macOS runner).
6. **Docs** as listed in Scope.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| The success table has five rows and baselines come from a two-week pilot without the harness | `docs/PRD.md:193-203` |
| Pilot team and baseline start are the open PRD question | `docs/PRD.md:228`; `docs/phases/phase-09-progress.md:38` |
| A settings file can live in app data without joining the env-boundary list | `src/main/usage/settings.ts:8-13` (local environment and `writeFileAtomic`) |
| Refused tool calls are already seen in one place | `src/main/activity/recorder.ts:39,111`; text "blocked: …" in `src/shared/build-activity.ts:378` |
| The activity log can't hold marks | cleared at Start build, deleted at close (D62; progress file, row 1 notes) |
| The approval time is stored | `approvedAt` in `src/shared/spec-state.ts:33` |
| The ship step can read the branch head | `headCommit` in `src/main/git/git.ts` (CLAUDE.md, D60) |
| Writes-code tokens and the private flag are in the usage store | D69; `src/shared/usage.ts` |

## Risks

- "Spec ready" depends on the stage derivation; a feature imported with a spec already written starts at the first time the app sees it. The unit tests pin this.
- The branch-head check could flag the user's own manual commit made on purpose; it is still a missed gate by the PRD's wording, and the doc says so.
- A new section on an already long tab must still pass the axe scan and fit a 680 px window.

## Open questions

None.
