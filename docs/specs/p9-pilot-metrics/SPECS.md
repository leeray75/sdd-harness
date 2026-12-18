---
status: approved
ticket:
---

# p9-pilot-metrics

## Problem

The PRD success table has five metrics, and the pilot must measure each of them (Phase 9 Definition of done). Today the app records token usage (D69) but nothing about time to approval, missed gates, wrongly blocked tool calls or first-ship help, and it has no way to hand the numbers to anyone. The phase settled that the data stays on the user's computer, with no telemetry, and leaves the computer only in a file the user sends by hand.

## Goals

- **G1:** The app records, on this computer only, the events the five metrics need, and keeps them 13 months.
- **G2:** The Usage and budgets tab shows the five metrics with their targets, and the user can enter the baseline median.
- **G3:** The user can mark a blocked tool call as wrongly blocked, and undo it.
- **G4:** Export pilot report saves one Markdown file of counts and times that holds no code, prompts, paths or names.
- **G5:** The decision (D73), the PRD open question and the docs are recorded.

## Non-goals

- Sending anything over the network, or any opt-in upload.
- Merging reports from several people.
- Metrics for features that went through the app before this ships.
- A period picker for the metrics: the period is from the first record to now.
- Signed builds, auto-update and the pilot checklist (rows 6 and 7).
- A listening test with a real screen reader (manual, `docs/accessibility-checks.md`).

## Acceptance criteria

- **AC1 (record):** A pilot record `pilot-metrics.json` in the app-data folder is read and written through the local environment with an atomic write, as `usage-settings.json` is; no file under `src/main/pilot/` imports `node:fs`, `node:fs/promises` or `node:child_process`, and `tests/unit/env-boundary.test.ts` passes unchanged. A missing file reads as empty; an unreadable or invalid file is logged, kept aside under a new name and read as empty. Entries older than 13 months are dropped on load.
- **AC2 (events):** The record gets, each with its time: the first app start (once); per feature, spec ready (the first time the feature's stage offers Approve spec), spec approved (the lock's `approvedAt`), result approved, and marked done; each refused tool call with its job and tool only; each wrongly-blocked mark and undo; the gate checks at Approve result; and the first-ship answer. A feature is identified in the record by its project id and feature slug, which never leave the record.
- **AC3 (gate checks):** At Approve result, before the commit, the app records two checks: (a) the spec's hash equals the approved hash, and (b) the branch head equals the head recorded at spec approval, or a later head made by the app's own commit or push. A shipped feature with a failed check, or with no head recorded at spec approval, counts as a missed gate.
- **AC4 (metric 1):** On the shipped card of the first feature marked done on this computer, the card asks once "Did you need help or the docs to ship this?" with Yes, No and Skip. The answer is recorded and the question never shows again. The metric shows the answer (No meets the target) and the time from the first start to the first ship.
- **AC5 (metric 2):** The metric is the median, in hours, of spec approved minus spec ready over features approved in the period. The user can enter a baseline median in hours (a positive number, saved in the record, clearable). With a baseline, it shows the change as a percentage; the target is met at 50% lower or better. Without one, it shows the median and "Enter the baseline to compare".
- **AC6 (metric 3):** The metric is shipped features without a missed gate over shipped features, as a count and a percentage; the target is 100%.
- **AC7 (metric 4):** Every line in the Builds page Activity panel for a refused tool call has a "Mark as wrongly blocked" button; once marked, it reads "Marked as wrongly blocked" with an Undo button, and the mark survives Start build and close because it is kept in the pilot record. The metric is marked over refused calls, as a percentage; the target is under 1%.
- **AC8 (metric 5):** The metric is the tokens of the writes-code job on servers marked private over all writes-code tokens in the period, read from the usage store; the target is at least 60%. With no writes-code tokens on a private server it shows "Not used".
- **AC9 (section):** A "Pilot metrics" section at the end of the Usage and budgets tab lists the five metrics, each with its value, target and one word: "On target", "Not yet" or "No data". It shows the period's start and end dates, the baseline field and an "Export pilot report" button. It updates when the record changes.
- **AC10 (export):** Export pilot report opens the OS save dialog with the name `sdd-harness-pilot-report-<YYYY-MM-DD>.md` and writes one Markdown file: the app version, the OS, the period, the five metrics with their counts, targets and words, and one row per feature with its durations, numbered "Feature 1", "Feature 2" and so on. A unit test proves the file holds no project, feature, branch, file, model or provider name, no tool target and no prompt text from a record that contains them. Cancel writes nothing. The section announces "Pilot report saved" or the failure through the announcer (D72).
- **AC11 (action menu):** The Ctrl/Cmd+K action menu has "Export pilot report", which runs the same export.
- **AC12 (accessibility and layout):** The new controls have accessible names, visible focus and keyboard use; the axe scan in `tests/e2e/accessibility.spec.ts` covers the section and the Activity mark with no violations; the e2e tests pass at a 680 px high window.
- **AC13 (tests):** Unit tests cover the pure metrics and report, the record, the calls and each event hook; e2e tests cover the section, the baseline, the mark and undo, the first-ship question and an export to a temp folder. `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass, and CI is green on all four jobs.
- **AC14 (docs):** D73 in `docs/decisions.md`; a new `docs/pilot-metrics.md` (what each metric counts, how to take the two-week baseline by hand, what the report holds and never holds); the PRD open question answered (the user alone for now; the baseline starts after this feature is merged); `CHANGELOG.md` under `## [Unreleased]`; `CLAUDE.md` (D1–D73 and the new files); `README.md`, `docs/design-notes.md` and `docs/phases/phase-09-progress.md` where they are stale.

## Open questions

- None.
