# Phase 8: Models and agents (F6)

> **How to use this document.** Start a **new** Claude Code chat in the `sdd-harness` repo with the sdd plugin loaded, and send:
>
> `Read docs/phases/phase-08-models-agents-ui.md and follow its instructions.`
>
> Claude will propose the subtasks, write a progress file, and tell you when to type `/sdd:start` and what to paste. Between subtasks, run the `/compact` command Claude gives you; the progress file keeps your place.

## Goal

The settings pages for providers, self-hosted servers, model tests and "who does what", plus self-hosted-only enforcement.

**Before this phase:** Phases 0–7 are done (check `docs/roadmap.md` and their progress files).

## Inputs

- **PRD:** `docs/PRD.md`: F6 (all)
- **Decisions:** `docs/decisions.md`: D2, D13
- **Design:** `docs/design/screens/Providers.dc.html`, `Models2Add.dc.html`, `Models3Test.dc.html`; design-notes section 7 "Models and agents"
- **Workflow:** `docs/workflow.md`

## In scope

- Overview: provider cards, Who does what with backups and warnings, read-only tool permissions table
- Add a server wizard with presets and keychain storage
- Test and assign: chat, tool use and edit-and-run probes, good-for labels, job assignment rules
- Per-project model policy including "self-hosted only", enforced in the provider client
- Backup model switch-over when a provider fails, logged in the activity log

## Out of scope

- Cloud platforms (later)

## Decide during planning

- None expected.

## Suggested subtasks

A starting point. Claude adjusts it in step 2 and you confirm.

| #   | Feature                           | Delivers                                                   |
| --- | --------------------------------- | ---------------------------------------------------------- |
| 1   | `p8-providers-overview`           | Overview page                                              |
| 2   | `p8-add-server`                   | Add a server wizard                                        |
| 3   | `p8-test-and-assign`              | Probes including edit-and-run, assignment rules            |
| 4   | `p8-routing-and-self-hosted-only` | Per-project routing, self-hosted-only enforcement          |
| 5   | `p8-backup-switch-over`           | Backup switch-over, the offline state and the screen check |

Row 4 is `p8-routing-and-self-hosted-only` (D67): the planner and the build's writer and reviewer resolve their models at each start from the saved assignments; the dev spike model is the fallback for unpackaged runs with no assignment; Self-hosted only refuses a job on a model that is not on a private server, and the provider client's host guard refuses any other origin; the window reads the model state live. The backup switch-over and the provider offline state are row 5.

Row 5 is `p8-backup-switch-over` (D68), the last row: routing carries each job's backup; a failing model is retried once after 2 seconds and then the job moves to its backup for the rest of the build or the chat reply; a reply that breaks off is started again with none of the broken part kept; a provider that stays unreachable is shown as offline (the agent card, the provider card and the new Models button in the Workspace header, each red with its word); the switch is told in the activity log, in a saved chat line and in the ledger; and the three Models screens were checked against their designs.

Row 3 was built as `p8-test-and-assign` (D66): the three probes per model (the new edit-and-run probe among them), the step 3 Test and assign, the stored results and the tool-use rule in the store. The probes run in main through calls, as Test connection does (D65), so the D28 `run-probes` and `probe-result` messages stay unbuilt.

## Definition of done

- [x] All F6 acceptance criteria pass (the evidence is in the phase summary of [`phase-08-progress.md`](phase-08-progress.md#phase-summary))
- [x] The three screens match their designs (checked in `p8-backup-switch-over`, D68; the kept differences are in `docs/design-notes.md`)
- [x] With self-hosted only, a test proves no request leaves the configured hosts (`tests/unit/self-hosted-only.test.ts`, D67; extended for a failing server and its backup in D68)

## Instructions for Claude (follow these in order)

You are running **Phase 8** of SDD Harness in this chat. The phase is split into subtasks; each subtask is one sdd plugin cycle (`/sdd:start` → plan → `/sdd:approve` → `/sdd:build` → result approval → `/sdd:close`), and the user runs `/compact` between subtasks. The progress file is the memory that survives `/compact`.

1. **Orient.** Read `CLAUDE.md`, `docs/roadmap.md`, `docs/decisions.md`, the PRD sections and design files listed under Inputs, and `git log --oneline -20`. If `docs/phases/phase-08-progress.md` exists, read it and **resume** from its next pending subtask (skip step 2).
2. **Propose the subtasks.** Start from "Suggested subtasks" below and adjust them to the code as it stands. Rules:
   - one subtask = one sdd feature, named `p8-<slug>` (lowercase letters, digits and dashes);
   - each is small enough for one build: about 3–8 tasks, testable and committable on its own;
   - ordered by dependency; together they meet the phase "Definition of done";
   - nothing outside this phase's scope.
     Before asking, explain in one or two sentences what is being decided. Then ask the user to confirm or change the list, with choices (recommended first). Also raise any item under "Decide during planning" that the first subtask needs.
3. **Write the progress file** `docs/phases/phase-08-progress.md` from the template at the end of this document (files under `docs/` are editable without a spec). Commit it on its own with message `docs: phase 8 plan`.
4. **Hand off the first pending subtask.** End your reply with a **Next step** block:
   1. Type `/sdd:start` (in its own code block).
   2. When asked, choose that no spec exists and that you will describe it in chat.
   3. Paste the subtask brief, which you give in a fenced block with: feature name, goal, in scope, out of scope, files and docs to read, acceptance criteria (from the PRD where they exist). The acceptance criteria include the docs item: the CHANGELOG entry under `## [Unreleased]`, every stale doc (`CLAUDE.md`, `README.md`, `docs/PRD.md`, `docs/workflow.md`, the phase doc and the progress file's follow-ups), and any useful new doc named in the spec, all done in the build on the feature branch.
5. **During the cycle** follow the sdd plugin exactly. Never write product code outside an approved spec. If planning needs a new decision, ask the user and add it to `docs/decisions.md` as the next D-number.
6. **After `/sdd:close`:** make sure the next subtask will start from this work. The sdd cycle commits and pushes a feature branch; ask the user, with choices, how to bring it into `main` (recommended: open a pull request and merge it; or merge locally with `git merge --ff-only` if there is no remote yet), and confirm `main` is up to date before handing off the next subtask. Then update the progress file (status `done`, commit hash, link to `docs/specs/<feature>/SUMMARY.md`, follow-ups, decisions added) and commit it with `docs: phase 8 progress`. Then give a **Next step** block with:
   1. the exact `/compact` command and focus message, in its own code block:
      `/compact Continue Phase 8. Read docs/phases/phase-08-models-agents-ui.md and docs/phases/phase-08-progress.md; next subtask is <name>.`
   2. `/sdd:start` and the next subtask brief, as in step 4.
7. **Phase complete:** when every subtask is done, check the Definition of done item by item and report any gap as a new subtask. When all items hold: mark the phase done in `docs/roadmap.md`, add a short phase summary to the progress file, commit both, and tell the user to start a new chat with `docs/phases/phase-09-usage-and-pilot.md`.

## Progress file template

```markdown
# Phase 8 progress: Models and agents (F6)

Status: in progress · Started: <date>

| #   | Feature | Goal | Status  | Spec | Commit |
| --- | ------- | ---- | ------- | ---- | ------ |
| 1   | p8-...  | ...  | pending |      |        |

## Decisions added

- (none yet)

## Follow-ups

- Row 1 (`p8-providers-overview`) follow-ups are listed in [`phase-08-progress.md`](phase-08-progress.md#follow-ups).

## Phase summary

(written when the phase is done)
```
