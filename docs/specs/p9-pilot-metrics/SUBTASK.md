# Pilot metrics: measure the PRD success table on this computer and export a report

**Parent:** none: no parent chosen (tracker unset)
**Spec:** docs/specs/p9-pilot-metrics/SPECS.md
**Repo and base branch:** leeray75/sdd-harness, main, feature branch feature/p9-pilot-metrics

## Context

The pilot must measure the five PRD success metrics, and today the app records only token usage. The app will record the events the metrics need on this computer only, show them on the Usage and budgets tab, let the user mark a blocked tool call as wrongly blocked, and save a Markdown report of counts and times with no code, prompts, paths or names, sent by hand (D73).

## Required work

- T1 Pure metrics and report
- T2 Pilot record
- T3 Calls
- T4 Event hooks
- T5 Pilot metrics section
- T6 Mark as wrongly blocked
- T7 First-ship question
- T8 Action menu entry
- T9 e2e and accessibility
- T10 Docs
- T11 Full checks

## Acceptance criteria

AC1–AC14 as written in docs/specs/p9-pilot-metrics/SPECS.md (record, events, gate checks, the five metrics, the section, the export, the action menu entry, accessibility and layout, tests, docs).

## Out of scope

- Sending anything over the network, or any opt-in upload.
- Merging reports from several people.
- Metrics for features that went through the app before this ships.
- A period picker for the metrics.
- Signed builds, auto-update and the pilot checklist (rows 6 and 7).
- A listening test with a real screen reader.

## Links

- Plan: docs/specs/p9-pilot-metrics/PLAN.md
- Spec and tasks: docs/specs/p9-pilot-metrics/SPECS.md, docs/specs/p9-pilot-metrics/tasks.md
