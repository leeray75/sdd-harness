# Pilot metrics

The pilot measures the five rows of the PRD success table on the user's computer, and nothing leaves it except a report the user saves and sends by hand (D73). There is no telemetry and no upload. The record is kept in `pilot-metrics.json` in the app-data folder, for 13 months. The Usage and budgets tab shows the metrics in a "Pilot metrics" section at its end.

Each metric has a value, its target and one word: **On target**, **Not yet**, or **No data** (nothing to count yet). The period is from the first record on this computer to now.

## What each metric counts

1. **First feature shipped without help.** On the shipped card of the first feature marked done on this computer, the app asks once: "Did you need help or the docs to ship this?" with Yes, No and Skip. The answer is saved and the question never shows again. The target is No. The report also gives the time from the first app start to the first ship (the first result approved).
2. **Time from spec ready to spec approved.** Spec ready is the first time a feature's stage offers Approve spec; spec approved is the approval time of its spec lock. The metric is the median, in hours, over the features approved in the period. Enter the baseline median (in hours) in the field and the section shows the change against it. The target is 50% lower than the baseline or better. With no baseline, the section says "Enter the baseline to compare".
3. **Shipped features without a missed gate.** At Approve result, before the commit, the app checks two things: (a) the spec's hash is still the approved one, and (b) the branch head is the head recorded when the spec was approved. A shipped feature with a failed check, or with no head recorded at spec approval, is a missed gate. The target is 100%. A commit you made by hand on the branch after the approval also fails check (b); the metric counts it as missed, as the PRD words the gate.
4. **Refused tool calls marked as wrongly blocked.** Every refused tool call of a build is counted (its job and its tool, never its target). In the Builds page's Activity panel, a refused line has "Mark as wrongly blocked"; Undo takes the mark back. The metric is the marked calls over the refused calls. The target is under 1%. The marks are kept in the pilot record, so they survive Start build, a close and a restart.
5. **Writes-code tokens on private servers.** The tokens of the writer job (writes code) on a server marked private, over all of its tokens in the period, read from the usage store (D69). The target is at least 60%. When no writer tokens are on a private server, the value is "Not used".

## Taking the two-week baseline by hand

The baseline for metric 2 is the median time from spec ready to spec approved before the harness, measured by the pilot user over two weeks.

1. Start the two weeks after this feature is merged, on the same computer and with the same kind of work as the pilot.
2. For each feature you plan and approve, note the time its spec was ready (the first time you were asked to approve it) and the time you approved it. Subtract the first from the second, in hours.
3. Note these times in a plain file for the two weeks. Do not use the app for it.
4. After two weeks, take the median of the hours, and type it into "Baseline median (hours)" in the Pilot metrics section, then Save baseline. Clear baseline removes it.

The baseline is the user's own measure: the app never computes it from a time before the harness was used.

## What the report holds, and what it never holds

**Export pilot report** opens the save dialog with the name `sdd-harness-pilot-report-<YYYY-MM-DD>.md` and writes one Markdown file. It holds:

- the app version and the operating system's name (Windows, macOS, Linux);
- the period's first and last day;
- the five metrics with their counts, values, targets and words;
- one row per feature, numbered "Feature 1", "Feature 2" and so on, with its durations (spec ready to approved, approved to shipped), whether its gate checks passed, and whether it was marked done.

It never holds a project name, a feature name, a branch, a file path, a model or provider name, a tool call's target, code, a prompt, a secret, or a commit message. A unit test (`tests/unit/pilot-metrics.test.ts`) checks this with a record that has all of them.

Cancel in the save dialog writes nothing. The file is never sent by the app: send it yourself.

## Limits

- The record is per computer. Reports from several people are not merged; each file is one computer's.
- Features that went through the app before this feature shipped have no record and are not counted.
- The branch-head check (metric 3) reads the head at the moment of Approve result. A commit made outside the app on the same branch will count as a missed gate.
- The 13-month retention drops older entries on load and on each save; a metric from a period longer than that is not kept.
- Nothing here is a listening test. The screen reader checks are in [`accessibility-checks.md`](accessibility-checks.md).
