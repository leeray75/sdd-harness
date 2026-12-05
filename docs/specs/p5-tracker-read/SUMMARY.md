# Summary Report: p5-tracker-read

Ticket: none   Date: 2026-12-04
Outcome: Clean
Review rounds: 1 of 3 per revision; revisions: 1 of 2
Models: implementor haiku; reviewer sonnet; data agent not used (all chosen by the user); respawns: none

## What was built

The app now reads GitHub Issues, read only (D54).

- **The token.** One app-wide GitHub token is kept as the `github` secret.
  - It is stored only after GitHub's user endpoint accepts it.
  - It is added, replaced or removed in a new Connect GitHub Issues dialog. The dialog opens from the project menu's Tracker… item, or from the wizard's Connect tracker button, which is now enabled and opens it in token-only mode.
- **The repository.** Each project reads its github.com origin (through its environment, with no local fallback), or an owner/name saved on the project.
- **The list.** A main-window `tracker.listIssues` returns at most 50 open issues assigned to the user. It leaves out pull requests and bodies, and keeps no cache.
- **`read_ticket`.** The planner's `read_ticket` reads `123` or `#123` from the project's repository. The result is the untrusted frame with the title, state, labels, URL and body, and the body is cut at 20,000 characters.
- **Errors.** Every failure is a fixed text, and the token never leaves main.
- **The check.** The Tracker project check shows "Connected to owner/name", with no network call.

## Files changed

Product files (group 1):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/tracker.ts | created | Limits, `parseRepo`, `repoFromOrigin`, `parseTicketId`, `TRACKER_TEXTS` and the result types | T1 |
| src/main/tracker/github.ts | created | The GitHub client: user, listAssigned and issue; headers; status-to-text mapping; defensive parse; `resolveGithubBaseUrl` | T2 |
| src/main/tracker/service.ts | created | Token save, check and remove; status; repo resolution through the environment; `setRepo`; `listIssues`; the ticket source | T3 |
| src/main/tracker/calls.ts | created | The five main-window tracker IPC handlers, with input checks and the `projectsChanged` push | T5 |
| src/main/projects/store.ts | edited | Optional `tracker.repo` on `Project`, load keeps or drops it, `setTrackerRepo` | T3 |
| src/main/tools/read-ticket.ts | edited | The frame's State, Labels and URL lines; the optional metadata on the read result | T4 |
| src/main/workflow/job-runner.ts | edited | An optional `ticketSource` passed to `makeToolRunner` | T4 |
| src/main/workflow/app-runner.ts | edited | An optional `ticketSource` passed to the job runner | T4 |
| src/main/chat/runs.ts | edited | Each planner run passes its project's ticket source | T4 |
| src/main/projects/checks.ts | edited | The connected Tracker check, and the new fix text | T5 |
| src/shared/bridge.ts | edited | The five tracker channels and the bridge member | T5 |
| src/preload/index.ts | edited | Exposes `tracker.*` | T5 |
| src/main/index.ts | edited | Builds the service, registers the handlers, wires the chat runs and the wizard checks | T5 |
| src/renderer/projects/TrackerDialog.tsx | created | The Connect GitHub Issues dialog, in project and token-only modes | T6 |
| src/renderer/projects/TrackerDialog.css | created | The dialog's token-only layout | T6 |
| src/renderer/projects/Dialog.css | edited | The shared `dialog__hint` muted line | T6 |
| src/renderer/projects/ProjectMenu.tsx | edited | The Tracker… item, disabled when unreachable | T6 |
| src/renderer/projects/view.ts | edited | `trackerRule`, the item's enabled state and reason | T6 |
| src/renderer/projects/ProjectCard.tsx | edited | Opens the dialog from Tracker… | T6 |
| src/renderer/projects/add/FolderStep.tsx | edited | Connect tracker is enabled | T6 |
| src/renderer/projects/add/AddProjectWizard.tsx | edited | Opens the dialog in token-only mode, and runs the checks again on close | T6 |
| tests/support/fake-github-server.ts | created | A local scripted GitHub API fake | T2 |
| tests/fixtures/chat/read-ticket.sse | created | A fake model turn that calls `read_ticket` with `#7` | T7 |
| tests/e2e/tracker.spec.ts | created | Scenarios 1–5 of Design §9, on the fake servers only | T7 |
| tests/e2e/smoke.spec.ts | edited | The bridge member list includes `tracker` | T9 |
| tests/unit/tracker-shared.test.ts | created | The shared contract | T1 |
| tests/unit/tracker-github.test.ts | created | The client, including the no-echo leak test | T2 |
| tests/unit/tracker-service.test.ts | created | The service, including the leak test | T3 |
| tests/unit/tracker-store.test.ts | created | The store field | T3 |
| tests/unit/read-ticket-meta.test.ts | created | The frame's metadata lines and the runner's source | T4 |
| tests/unit/tracker-calls.test.ts | created | The handlers' refusals and shapes | T5 |
| tests/unit/chat-runs.test.ts | edited | `read_ticket` through the project's source | T4 |
| tests/unit/project-checks.test.ts | edited | The connected pass, and the new fix text | T5 |
| tests/unit/bridge.test.ts | edited | The bridge member list | T5 |
| docs/decisions.md | edited | D54, and the note on D45 | T8 |
| CHANGELOG.md | edited | The Unreleased entry | T8 |
| CLAUDE.md | edited | D1–D54, the tracker reading list, `HARNESS_GITHUB_API_URL` | T8 |
| README.md | edited | The status and the decisions range | T8 |
| docs/PRD.md | edited | F4 built so far, and the D8 note | T8 |
| docs/workflow-engine.md | edited | The Tracker section (the 429 line fixed in revision 1) | T8 |
| docs/design-notes.md | edited | The dialog note replaces "Connect tracker stays disabled", and the Next bar line | T8 |
| docs/agent-jobs.md | edited | The `read_ticket` source | T8 |
| docs/phases/phase-05-progress.md | edited | The D54 line and a follow-up | T8 |

Workflow files (group 2):

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| docs/specs/p5-tracker-read/PLAN.md | created | The approved plan | - |
| docs/specs/p5-tracker-read/SPECS.md | created | The approved spec, revision 1 | - |
| docs/specs/p5-tracker-read/SUBTASK.md | created | The child-ticket draft (tracker skipped) | - |
| docs/specs/p5-tracker-read/tasks.md | created | The tasks, all ticked | all |
| docs/specs/p5-tracker-read/build-ledger.md | created | The build ledger | - |
| docs/specs/p5-tracker-read/changes.md | created | The implementor's change rows | all |
| docs/specs/p5-tracker-read/SUMMARY.md | created | This report | - |

Git and `changes.md` agree on every file. `bash.exe.stackdump` is a stray untracked file and is not committed.

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | Met | D54 in docs/decisions.md |
| AC2 | Met | service and calls tests; e2e scenarios 1 and 4 |
| AC3 | Met | The leak tests in the client and service; the reviewer read every channel and log path |
| AC4 | Met | service tests (override, origin, unreachable, no repo); store tests |
| AC5 | Met | client tests (query, PR filter, 50 cap); calls tests; e2e scenario 2 |
| AC6 | Met | read-ticket-meta and chat-runs tests; e2e scenario 3 (the framed result); gate and tool sets unchanged |
| AC7 | Met | The client's status-mapping tests, including a bare 429 (revision 1) |
| AC8 | Met | project-checks tests; shown in the wizard (revision 1) |
| AC9 | Met | ProjectMenu and wizard wiring; e2e scenarios 1 and 5; T6 screenshots in test-results/tracker/ |
| AC10 | Met | `resolveGithubBaseUrl` tests; every test uses the fake server |
| AC11 | Met | typecheck, lint, format:check, test (2688 passed) and e2e (51 passed, 2 skipped) all exit 0 |
| AC12 | Met | Every doc of Design §10 is in the diff |

## Needs a runtime check

- **A real GitHub token:** a real token and repository through the dialog, a real assigned-issues list, and a real planner run calling `read_ticket`. The tests use the fake server only.
- **The frame:** its State, Labels and URL lines have no count cap on the read path, so a huge label list could crowd out the body. GitHub's own label limits make this practically unreachable.
- **The e2e secrets:** confirm in CI that the e2e's mock keychain and `HARNESS_ALLOW_WEAK_SECRETS=1` stay in the unpackaged test run.
- **The dialog:** compare it by eye at 1440×900 (`test-results/tracker/tracker-dialog.png`, and `tracker-dialog-focus.png` for the focus ring).
- **Scenario 3:** it asserts the framed result reaching the model, not a visible step label in the chat.

## Review ledger

### Revision 1, round 1 (PASS)

| Finding | Severity | Location | Implementor decision | Reasoning | Action |
| --- | --- | --- | --- | --- | --- |
| none | | | | | |

## Spec revisions

- **Revision 1 (2026-12-04).**
  - **The conflict:** Scenario 1 asserted "the Projects screen's Tracker check reads connected", but the checks are drawn only in the add-project wizard. The implementor raised it.
  - **The decisions:** Scenario 1 ends when the repository is saved, and AC8 names the wizard as where the check shows. Any 429 maps to the rate-limit text. Both match what was built.
  - **Re-approval:** `/sdd:approve`. The build resumed with the same instances.

## Rejected findings

None.

## Open issues

None. Minor readings that the reviewer accepted:
- an unknown project id gives the "unexpected answer" text;
- Tracker… is enabled for the dev project, where Save repository gives that text.

## Git state

Branch feature/p5-tracker-read. Approved; committed and pushed in the commit that adds this report.

## Next steps

Approve, commit and push, then check CI. Or request changes, or not yet.
