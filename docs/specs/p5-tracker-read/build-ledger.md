# Build ledger: p5-tracker-read

state: done
revision: 1
resume on approve: no
current round: 1 of 3, in revision 1
phase: reviewing (loop ended: clean)
Implementor: a82b2e521abc2aa5f, haiku Reviewer: aab451c39c9ed8cd5, sonnet
Data agent: none yet
Models: chosen by the user at the start of the build; reused on resume, not asked again.
Respawns: none

## Implementation

- **Revision 0 (Mode 1).** T1–T9 are ticked.
  - **Checks:** typecheck, lint, format:check, test (124 files, 2688 passed, 69 skipped), build, and e2e (51 passed, 2 skipped, the macOS-only window tests). The first e2e run failed once, on the smoke bridge list; `tracker` was added to it.
  - The implementor reported NEEDS-SPEC-CHANGE (below).
- **Revision 1 (Mode 3).** The code already matched the revised spec. One doc line was fixed in `docs/workflow-engine.md` (the 429 rule). `format:check` passed, and the 4 affected unit files passed (101 tests).
- **Deviations** (none conflicts with the spec, per the reviewer):
  - Scenario 3 asserts the framed `read_ticket` result that reaches the model, not a visible step label.
  - The check's "pass" is the existing `ok` CheckStatus.
  - An unknown project id gives `unexpected`.
  - Tracker… is enabled for the dev project, where Save repository gives `unexpected`.
  - The handlers are in a new `src/main/tracker/calls.ts`.
  - There are extra unit tests, plus `tests/fixtures/chat/read-ticket.sse`.
  - The e2e sets `HARNESS_ALLOW_WEAK_SECRETS=1` and the mock keychain switches, as the spike e2e does.

## Revision 1, round 1 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

**Reviewer notes, which need a runtime check:**
- The frame's State, Labels and URL lines have no count cap on the read path. A huge label list could crowd out the body. GitHub's own label limits make this practically unreachable.
- Confirm in CI that the e2e's mock keychain and weak-secrets settings stay in the unpackaged test run.

## Spec problems

- **Revision 0 pause (from the implementation report, NEEDS-SPEC-CHANGE).**
  - **The quote:** SPECS.md §9, Scenario 1: "The Projects screen's Tracker check reads connected."
  - **What is wrong:** the checks are drawn only in the add-project wizard, so the assertion had nothing to read.
  - **User chose:** Revise the spec (revision 1, re-approved 2026-12-04).
    - Scenario 1 ends when the repository is saved, and AC8 names the wizard as where the check shows.
    - Any 429 maps to `rateLimited`.
    - Both match what was built.

## Carried findings

- None.
