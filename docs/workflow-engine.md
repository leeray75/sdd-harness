# Workflow engine

The sdd workflow's states, events and transitions are one typed table in `src/shared/workflow.ts`. This page is the reference for that table: the nodes, the events, the transitions, the six stages a user sees, the event kinds and the map from the human-only events to the D33 actions. The decision and its reasons are in [`decisions.md`](decisions.md#d34--workflow-table-hand-written-stage-mapping-data-agent-overlay-event-kinds-and-human-map) (D34). The table is ported from the sdd plugin's `hooks/machine.ts` at v0.18.0, and a test holds a literal copy of that config to keep the two equal.

The table is plain data with pure functions. It imports nothing outside `src/shared/`, and it uses no Node, Electron or DOM API, so main and the renderer can both read it. The document layer (D35), which reads a feature's sdd documents and detects its node, is described in the last two sections.

## Nodes

There are twelve nodes (`NODE_IDS`). Eleven are the steps of one feature's path (`PATH_IDS`). The twelfth, `data-agent`, is an overlay: the read-only data agent runs beside planning and implementing and never moves the path.

| Node            | Path | Stage         | Meaning                                                                               |
| --------------- | ---- | ------------- | ------------------------------------------------------------------------------------- |
| `idle`          | yes  | Start         | No work yet. The initial node (`INITIAL_NODE`).                                       |
| `planning`      | yes  | Plan          | The plan is being written with the user.                                              |
| `plan-approved` | yes  | Plan          | The user approved the plan. The spec is next.                                         |
| `spec-drafted`  | yes  | Spec          | The spec is drafted and waiting for approval.                                         |
| `spec-approved` | yes  | Build         | The spec is approved and locked. The build can start.                                 |
| `spec-changed`  | yes  | Spec          | The approved spec was edited, and needs approval again.                               |
| `implementing`  | yes  | Build         | The writer is changing the code.                                                      |
| `reviewing`     | yes  | Build         | The reviewer is checking the code.                                                    |
| `paused`        | yes  | Build, paused | The build stopped for a spec problem or for the user's pause (D59). The user decides. |
| `build-done`    | yes  | Review        | The build and review are done. The user decides.                                      |
| `closed`        | yes  | Done          | The feature is closed.                                                                |
| `data-agent`    | no   | none          | The read-only data agent is running (overlay).                                        |

## Events

There are twenty-two events (`EVENT_IDS`): the plugin's eighteen, in the plugin's order, then `CONTINUE`, `STOP_BUILD` and `END_BUILD`, which the build loop adds (D37), then `PAUSE`, which the Workspace build adds (D59).

| Event             | Kind       | Meaning                                             |
| ----------------- | ---------- | --------------------------------------------------- |
| `START`           | user       | Start planning, or import.                          |
| `APPROVE_PLAN`    | user       | Approve the plan.                                   |
| `DRAFT_SPEC`      | app        | Draft the spec.                                     |
| `APPROVE_SPEC`    | human-only | Approve the spec and lock it.                       |
| `EDIT_SPEC`       | app        | An approved spec was edited.                        |
| `START_BUILD`     | user       | Start the build.                                    |
| `IMPLEMENTED`     | app        | The writer finishes a pass.                         |
| `REVIEW_ISSUES`   | app        | The review finds issues, and the code goes back.    |
| `REVIEW_PASSED`   | app        | The review passes, or the round limit ends.         |
| `SPEC_PROBLEM`    | app        | A spec problem pauses the build.                    |
| `REVISE`          | user       | Revise the paused spec.                             |
| `REAPPROVE`       | human-only | Approve the revised or changed spec again.          |
| `REQUEST_CHANGES` | user       | Ask for changes after the build.                    |
| `CLOSE`           | human-only | Close the feature.                                  |
| `START_NEXT`      | user       | Start the next piece of work.                       |
| `DATA_START`      | app        | A data agent starts, from planning or implementing. |
| `DATA_STOP`       | app        | The data agent stops, back to planning.             |
| `DATA_STOP_BUILD` | app        | The data agent stops, back to implementing.         |
| `CONTINUE`        | user       | Continue the paused build from its step (D37).      |
| `STOP_BUILD`      | user       | Stop the paused build; the build ends (D37).        |
| `PAUSE`           | user       | Pause the build after its current step (D59).       |
| `END_BUILD`       | app        | The build ends without a verdict (D37).             |

## Transitions

There are 28 legal transitions. Five of them were added by D37: `CONTINUE`, `STOP_BUILD` and `END_BUILD` from `paused`, and `END_BUILD` from `implementing` and `reviewing`. Two more were added by D59: `PAUSE` from `implementing` and from `reviewing`, to `paused`. Any other (node, event) pair is illegal. The table holds them as `TRANSITIONS`: for each node, the events it accepts and the node each one leads to.

| From            | Event             | To              |
| --------------- | ----------------- | --------------- |
| `idle`          | `START`           | `planning`      |
| `planning`      | `APPROVE_PLAN`    | `plan-approved` |
| `planning`      | `DATA_START`      | `data-agent`    |
| `plan-approved` | `DRAFT_SPEC`      | `spec-drafted`  |
| `spec-drafted`  | `APPROVE_SPEC`    | `spec-approved` |
| `spec-approved` | `EDIT_SPEC`       | `spec-changed`  |
| `spec-approved` | `START_BUILD`     | `implementing`  |
| `spec-changed`  | `REAPPROVE`       | `implementing`  |
| `implementing`  | `IMPLEMENTED`     | `reviewing`     |
| `implementing`  | `SPEC_PROBLEM`    | `paused`        |
| `implementing`  | `DATA_START`      | `data-agent`    |
| `implementing`  | `PAUSE`           | `paused`        |
| `reviewing`     | `REVIEW_ISSUES`   | `implementing`  |
| `reviewing`     | `REVIEW_PASSED`   | `build-done`    |
| `reviewing`     | `SPEC_PROBLEM`    | `paused`        |
| `reviewing`     | `PAUSE`           | `paused`        |
| `paused`        | `REVISE`          | `spec-changed`  |
| `paused`        | `REAPPROVE`       | `implementing`  |
| `build-done`    | `CLOSE`           | `closed`        |
| `build-done`    | `REQUEST_CHANGES` | `implementing`  |
| `closed`        | `START_NEXT`      | `planning`      |
| `data-agent`    | `DATA_STOP`       | `planning`      |
| `data-agent`    | `DATA_STOP_BUILD` | `implementing`  |

The functions are:

- `legalEvents(node)`: the legal events from a node, in `EVENT_IDS` order.
- `nextNode(node, event)`: the target node, or the same node when the event is illegal.
- `transition(node, event)`: `{ ok: true, node }` for a legal event, or `{ ok: false, node, reason }` for an illegal one. The node is unchanged, and the reason is fixed text that names only the two ids, for example `CLOSE is not a legal event from planning`.
- `isNodeId` and `isEventId`: guards that reject anything that is not an id.

No app event leaves `build-done`. From `build-done` only `CLOSE` (human-only) and `REQUEST_CHANGES` (user) are legal, so the build waits for the user.

## Stages and labels

The six stages a user sees are `STAGE_IDS`, in order: `start`, `plan`, `spec`, `build`, `review`, `done`. Their labels (`STAGE_LABELS`) are Start, Plan, Spec, Build, Review and Done. The paused variant of Build has the label `PAUSED_LABEL`, "Build, paused".

`stageOf(node)` gives the stage view `{ stage, paused }` of a path node. `stageLabel(view)` gives the label of that view.

| Node            | Stage  | `paused` | Label         |
| --------------- | ------ | -------- | ------------- |
| `idle`          | start  | false    | Start         |
| `planning`      | plan   | false    | Plan          |
| `plan-approved` | plan   | false    | Plan          |
| `spec-drafted`  | spec   | false    | Spec          |
| `spec-changed`  | spec   | false    | Spec          |
| `spec-approved` | build  | false    | Build         |
| `implementing`  | build  | false    | Build         |
| `reviewing`     | build  | false    | Build         |
| `paused`        | build  | true     | Build, paused |
| `build-done`    | review | false    | Review        |
| `closed`        | done   | false    | Done          |

`isOverlay(node)` is true only for `data-agent`, which has no stage. A caller that shows `data-agent` shows the stage of the path node it left.

The six stage labels never equal or contain an internal node or event id, and a test checks this case-sensitively. The paused label is exempt from that check, and a test checks its exact value, "Build, paused", because the word "paused" there is plain English, as in `docs/workflow.md`.

## Event kinds

Every event has one kind (`EVENT_KINDS`):

- **human-only:** only a person may trigger it, through a D33 human action in the app's window: `APPROVE_SPEC`, `REAPPROVE`, `CLOSE`.
- **user:** a person's choice in the UI: `START`, `APPROVE_PLAN`, `START_BUILD`, `REVISE`, `REQUEST_CHANGES`, `START_NEXT`, `CONTINUE`, `STOP_BUILD`, `PAUSE` (D59).
- **app:** the app's own work or an agent's report: the other ten events.

No human-only event is classified as app.

## The human-action map

`HUMAN_EVENT_ACTIONS` maps each human-only event to the D33 action that carries it out. Its keys are exactly the human-only events, and every value is in `HUMAN_ACTION_IDS` (see [`human-actions.md`](human-actions.md)).

| Event          | Action         |
| -------------- | -------------- |
| `APPROVE_SPEC` | `approve-spec` |
| `REAPPROVE`    | `approve-spec` |
| `CLOSE`        | `mark-done`    |

Two D33 actions have no event here. `approve-result` does not change the table: the feature stays in `build-done`, and the shipping subtask (`p3-ship`) handles it. `edit-approved-spec` and `change-rules` raise no event themselves: a saved spec change is seen as `EDIT_SPEC`. At spec-changed, while a revision is awaited, `edit-approved-spec` is also accepted (D59): `requestEdit` returns ok without an event, because the node is already spec-changed. Revise sends it from the same click as the build's REVISE.

## Document layer

The document layer reads and writes the sdd documents of one feature folder, `docs/specs/<feature>/` (D35). Its pure part is in `src/shared/spec-docs.ts`, and it imports nothing outside `src/shared/`. The scanner that reads a project's folders is in `src/main/workflow/spec-folders.ts`.

**Templates.** `TEMPLATES` holds the plugin's four v0.18.0 templates (`plan`, `specs`, `tasks` and `subtask`), verbatim. `fillTemplate(kind, fields)` fills the five placeholders below and leaves every other `<...>` guidance text as it is. A field that is left out, or is an empty string, leaves its placeholder in place. A feature slug that fails validation gives `{ ok: false, reason }`; nothing is thrown.

| Placeholder      | Filled from                        | When the field is left out |
| ---------------- | ---------------------------------- | -------------------------- |
| `<feature>`      | `feature` (required, a valid slug) | not applicable             |
| `<Feature name>` | `title`                            | the feature slug           |
| `<STORY-ID>`     | `ticket`                           | stays                      |
| `<story title>`  | `storyTitle`                       | stays                      |
| `<YYYY-MM-DD>`   | `date`                             | stays                      |

**Layout.** `SPECS_DIR` is `docs/specs`. `SPEC_FILES` lists the seven names a feature folder can hold: `PLAN.md`, `SPECS.md`, `tasks.md`, `SUBTASK.md`, `build-ledger.md`, `changes.md` and `SUMMARY.md`. `isFeatureSlug` checks a slug against `FEATURE_SLUG_PATTERN` and `MAX_FEATURE_LENGTH` (`src/shared/human-actions.ts`). `specFilePath(feature, file)` gives `docs/specs/<feature>/<file>`, and null for a bad slug, a name not in the list, a separator, a traversal, an absolute path or a value that is not a string.

**Parsers.** Each takes the file's text, or `null` when the file is absent, and returns `present` with the fields it reads and a `problems` list. None throws. CRLF text and a byte order mark are read the same way.

- `parsePlan`: the first `Status:` value of PLAN.md.
- `parseSpecs`: the `status` and `ticket` of the frontmatter in SPECS.md. The status is reported; it does not decide the node.
- `parseTasks`: the checked and open checkboxes, counted as the plugin counts them.
- `parseLedger`: `state`, `revision`, `resumeOnApprove` (`resume on approve: yes`), `currentRound` (`current round:`) and `phase` (`implementing`, `reviewing` or empty). A malformed value is reported and read as absent.

**Scanner.** `readSpecFolder(projectRoot, feature, approval)` reads one folder, and `scanSpecFolders(projectRoot, approvalOf)` returns every valid folder sorted by slug, each with its files, parsed files, detection and newest known-file mtime. The scanner uses `lstat`, so symbolic links and junctions are skipped, and it reads at most 256 KiB of each file. A folder with no known file is skipped. An unreadable file is reported in its state and its problems, and nothing is thrown. `docs/specs` missing gives an empty list.

## Detecting a folder's node

`detectFolder(input)` in `src/shared/spec-detect.ts` gives a folder's `{ node, stage, round, source }` from its approval and its files. The approval is an input: `none` (no lock), `approved`, `changed` or `unchecked`. The Spec lock section below says how each value is read. The precedence follows the plugin's `hooks/detect.ts` (v0.18.0); the first rule that matches wins:

1. Approval `changed` gives `spec-changed`, whatever the ledger says.
2. Approval `none` gives:
   - `closed` when SUMMARY.md exists;
   - else `spec-drafted` when SPECS.md exists;
   - else `plan-approved` when PLAN.md has Status `approved`;
   - else `planning` when PLAN.md exists;
   - else `idle`.

   The ledger is ignored: a build needs an approved spec.

3. Approval `approved` or `unchecked` (read as approved) gives:
   - `paused` when the ledger's state is `paused-for-revision`;
   - else `build-done` when the ledger's state is `done`, or SUMMARY.md exists and the ledger is not `running`;
   - else, when the ledger's state is `running`, the `phase:` value (source `phase`), or `implementing` when the phase is empty (source `ledger`);
   - else `spec-approved`.

`round` is the ledger's current round while the node is `implementing` or `reviewing`, and null otherwise. `source` is null unless the build is running.

The plugin's session marker and its seen-subagent inputs are not ported, so a folder is read from its files and the approval alone. D35 records why. A plugin-written folder that has finished, with SUMMARY.md and a `done` ledger, detects as `closed` (stage Done) with approval `none`. This holds for the 20 finished folders of this repo and the vendored `p3-state-machine` folder.

## Spec lock

The approval lock says whether a feature's spec is approved (D36). Its pure part is `src/shared/spec-state.ts`. The file reads, writes, hashing and the scan are in `src/main/workflow/spec-lock.ts`, the watcher is in `src/main/workflow/spec-watch.ts`, and the two handlers are in `src/main/human/spec-handlers.ts`. Every file read and write goes through the project's environment (`files`), and the watcher watches through its `watch` part, so the lock runs on any backend (D41, [environments.md](environments.md)). Each function takes the environment as its first parameter.

**The state file.** `docs/specs/.sdd-state.json` has exactly five keys: `version` (1), `feature` (a slug), `sha256` (64 lowercase hex characters), `approvedAt` (ISO 8601 in UTC) and `editing` (a boolean). It is read with a 4 KiB cap. A file that is a symbolic link, not a file, too large, not JSON, the wrong version or otherwise invalid is `unreadable`, with a fixed reason, and nothing is thrown. It is written to `<file>.<random>.tmp` and renamed over the old file, and a failed write removes its temp file.

**The hash.** `sha256` is the SHA-256 of the feature's `SPECS.md` after one leading byte order mark is dropped and every CRLF becomes LF. The frontmatter is part of the text, so approval writes `status: approved` before it hashes the file. A re-save with CRLF or a byte order mark does not change the hash.

**The approval.** `approvalFor(lock, feature, hash)` gives one value per feature:

| Value       | When                                                                                  |
| ----------- | ------------------------------------------------------------------------------------- |
| `none`      | No state file, or the file names another feature.                                     |
| `unchecked` | The state file is unreadable, or the locked spec is missing, unreadable or too large. |
| `changed`   | `editing` is true, or the hash differs.                                               |
| `approved`  | The hash matches and `editing` is false.                                              |

`detectFolder` takes this value (see [Detecting a folder's node](#detecting-a-folders-node)). The agent gate maps it to a spec state, `specStateOf` in `src/main/policy/context.ts`: `approved` gives `approved`, `changed` gives `draft`, `unchecked` gives `locked` and `none` gives `none`. With `locked`, no job may write a spec file or a source file, and the state file is denied to every job.

**The current feature.** The state file's feature while the file is valid. Otherwise the folder with the newest modification time, and a tie goes to the smaller slug. An approved feature stays current until it is closed. `mark-done` removes the file when it names the feature (D38).

**Watching.** `createSpecLockWatcher` watches `docs/specs/` (for the state file) and the current feature's folder (for its `SPECS.md`), with the environment's non-recursive `watch.watchDir` (`fs.watch` in the local backend, D41). An event starts a refresh after 150 ms. A refresh re-reads the state and re-hashes the spec, and `onChange` runs only when the value changes. `current()` gives the last value, which is `unchecked` until the first refresh. A watcher that errors is dropped, and the next refresh arms it again. Nothing is called after `close()`.

**Writes.** `writeAtomic` writes the state file and SPECS.md through the shared atomic writer (`writeFileAtomic` in `src/main/tools/atomic-write.ts`), with its rename retry: a rename over an existing file can fail with `EPERM` now and then on a Windows share and under parallel load, so a failed rename is retried before the write is given up (revision 1 of `p4-env-wsl`, D41). The reason is the Node code of the last error, as before.

**Handlers.** `approve-spec` and `edit-approved-spec` are registered on the human-only channel (D33) through the project registry (D40). A request names its project, and the registry passes it to that project's handlers, so the lock acts only on the folder of the project named. Both are reached only through the channel's checks. A refusal is `{ ok: false, code: 'refused', reason }` with a fixed reason, changes no file, and never throws. A request for a project the registry does not know is refused with "no project with this id".

- `approve-spec` refuses when SPECS.md is missing, unreadable or too large, when it lacks a Goals or an Acceptance criteria heading, or when it is already approved with the same hash. Otherwise it sets `status: approved` in SPECS.md, writes the state file with `editing: false` and the current time, and refreshes the watcher. If the state write fails, it puts SPECS.md back as it was.
- `edit-approved-spec` refuses unless the state file is readable, names this feature, and the approval is `approved`. Otherwise it sets `editing: true` and keeps the hash. The spec then reads as `changed`.

**Agent context.** `startAgentHost` takes an optional supplier of the open feature and its spec state. Each tool call's context is the base context with the supplier's current values (D30). Without a supplier, the default context is used: no feature, spec state `none`.

**Limits.**

- The gate reads the watcher's last value. A missed event leaves it stale until the next event or refresh.
- The watcher arms the folders that exist at each refresh. If `docs/specs/` is created later, the next refresh arms it.
- The file symlink tests are skipped where Windows refuses file symlinks.

## Build loop

The build loop runs one feature's build in the main process (D37). Its controller is `src/main/workflow/build-loop.ts`, and the jobs run through an injected runner in `src/main/workflow/job-runner.ts`. The reports are parsed by `src/shared/build-reports.ts`, and the two documents are rendered by `src/shared/build-docs.ts`.

**The round.** The writer runs Mode 1 (`WRITER_TASKS.implement`). Then review round n runs, and the decision follows:

- **PASS:** REVIEW_PASSED, outcome Clean.
- **ISSUES at the limit:** REVIEW_PASSED, outcome Open issues remain. The findings are listed under Open issues, and there is no fourth review.
- **ISSUES below the limit:** REVIEW_ISSUES, then the writer in Mode 2 (`WRITER_TASKS.fixFindings`) with every finding unedited, then IMPLEMENTED and review round n+1.

**The planner job (D52).** The job runner also runs the planner (`JobRunJob` is `writer`, `reviewer` or `planner`). The chat's run uses it, and the build loop does not. A request takes `onText` (each text chunk as it streams) and a `signal` (an abort stops the turn before the next call). `beforeGate` runs before the gate on each tool call; a refusal there is logged as a deny rule event and returned to the model as a tool error, with no gate check. A result reports `streamed`, `usage` and, on failure, a `kind` (the provider's error kind, `turn-limit` or `unknown`). `TURN_CAPS.planner` is 16 turns; the writer's cap is 40 and the reviewer's 20, and the ledger states the caps unchanged.

The limit is 3 by default. A build option may set 1, 2 or 3 and no other value (`roundLimit`). The round counter counts the reviews of the current revision.

**Pauses.** A `NEEDS-SPEC-CHANGE` in the writer's report or analysis, or a `spec-change` finding in a review, pauses the build after the step that found it. The step's other findings are carried. The ledger gets `state: paused-for-revision`, `resume on approve: no`, and a Spec problems entry that names the step.

The person's choice is one of three:

- `continue`: the problem is recorded as a deviation ("user chose: continue"). If there is a writer step to run, CONTINUE follows, and the step runs again with the carried findings (a review pause re-runs its decision, so the writer analyzes the findings in Mode 2). The counter is not reset. If nothing is left to run, the build ends instead: a review pause with no findings to fix, a change round, or a pause at the last allowed round. Then END_BUILD moves paused to build-done, with no IMPLEMENTED, and SUMMARY.md says Open issues remain, with the deviation and any remaining findings listed under it.
- `revise`: REVISE, to spec-changed. The ledger gets `resume on approve: yes` and one more revision. A revision has no cap.
- `stop`: STOP_BUILD, to build-done. The ledger is done and SUMMARY.md gets the outcome Stopped by the user.

When the spec is approved again (`approved()`, called by main after `approve-spec`), REAPPROVE takes the build to implementing, the writer runs Mode 3 with the carried findings, and the reviews restart at round 1.

**Change rounds.** After a build is done, `requestChanges(items)` sends the user's items to the same writer in Mode 2, then the same reviewer reviews once. It is recorded as `User-requested change round U<k>`, and it does not count against the limit. The label `U<k>` is the round in the prompts and in the reviewer's heading (`## Review round U<k>`), and `parseReview` returns it as the string `U<k>`. Issues left at the end of the round are listed under Open issues, and the round does not loop.

**Acceptance criteria (D60, `p6-review-and-ship`).** Each review's output format has an `### Acceptance criteria` table: one row per AC of SPECS.md, with `pass` or `fail` and the evidence. `parseReview` keeps the rows that have an AC id and a result, and drops the others without failing the parse. The rows are kept in memory on the review's ledger entry (the build-ledger file itself does not change). `renderSummary` writes the table of the last review that has one into SUMMARY.md's Acceptance criteria section, or `not reported`, and a `Findings: <a> fixed of <b>` line under the review rounds. A `fail` row does not turn a PASS into ISSUES; the findings decide.

**Sessions.** The writer and the reviewer each keep their own history, and each run returns the messages to pass on. A report that fails its parser gets one restatement in the same history. A second failure, or a run that fails (provider error or turn limit), ends the build with END_BUILD from implementing or reviewing: the node is build-done, the ledger is done, and SUMMARY.md says Open issues remain with the reason. No fake IMPLEMENTED or REVIEW_PASSED is raised.

**Turn caps.** A job run's model requests are capped at 40 for the writer and 20 for the reviewer. The agent loop's default (4) is unchanged. A run that stops at its cap fails with "did not finish within its turn limit".

**Gate.** The writer may write its feature's `tasks.md` and `changes.md` once the spec is approved. Every other spec file, the ledger, SUMMARY and the state file stay denied to every job (D30, amended by D37). Each tool call goes through `checkToolCall` before its runner, and a denied call returns the gate's reason to the model as a tool error.

**Findings table and failing criteria (p7-rounds-agents-issues, G4).** Each review section of the ledger has a `Failing criteria: <ids or none>` line before its findings table, from the reviewer's criteria table (the rows with the result `fail`). The findings table's last column is `Problem`, the finding's problem text, cell-escaped. `parseLedger` reads every review section into `reviews` (its kind, revision, round or change number, verdict, the failing ids and the findings rows, with their decisions and problem text). It reads a table by its header names, so a ledger without the Problem column, or without the Failing criteria line (an older ledger), still reads: its problems are null and its failing list is null. `models` holds the header's `Writer:` value and its `Reviewer:` value (the plugin's `Implementor:` label is read the same way).

**Documents.** The controller writes only `build-ledger.md` and `SUMMARY.md` in the feature's folder, through a temp file and a rename. The ledger's header is what `parseLedger` and `detectFolder` read: after each writer step or review, the detector gives implementing or reviewing with the current round. A paused ledger gives paused, and a finished one gives build-done. Free text is flattened to one line, so no value can start a label line. SUMMARY.md has the sections of the plugin's summary: What was built, Files changed (copied from `changes.md`), Acceptance criteria, Needs a runtime check, Review ledger, Spec revisions, Rejected findings, Open issues, Git state and Next steps.

**No git.** The controller runs no git and makes no commit. Its commands go through the job runner's tool registry, which has no git tool, and `run_command` goes through the D31 allowlist. Commit and push come only from `approve-result`, after the user's approval (D38, see [Ship and close](#ship-and-close)).

**Refusals.** Every call is checked against the node first. An illegal call, or one made while a step runs, is refused with a fixed reason and changes nothing. `requestEdit()` is the EDIT_SPEC hook for `edit-approved-spec` (`src/main/human/spec-handlers.ts`): it moves spec-approved to spec-changed, and it refuses once the build has started.

**The Workspace build (D59, `p6-build-start`).** The app runs the controller from the Workspace, in the main process, through `createAppJobRunner`, with one runner for the writer and one for the reviewer. Each start resolves the two models through routing, and each runner gets its own job's model (D67; `src/main/workflow/build-calls.ts`). Either refusal refuses the start with its fixed text, and nothing starts. The calls are user events, each with its own check of the sender and the exact request (`src/shared/build-run.ts`):

- `harness:build-start` `{ project, feature }` refuses in order: an unknown project, an unreachable one (the read-only text), no model, a live build for the feature, and a spec that is not approved (the controller's own reason). On success it saves the `build-interrupted` line first when the ledger was running or paused with the lock approved, creates the controller, keeps it in the map, saves the `started-build` receipt, and runs `start()` in the background.
- `harness:build-pause` `{ project, feature }` calls `pause()`. The controller takes the pause after the current job step: `drive()` checks the flag before each next stage, raises `PAUSE`, keeps the stage, and writes `paused by: you`. A pause requested while no step runs is refused.
- `harness:build-resume` `{ project, feature, choice }`. Continue raises `CONTINUE` (and `IMPLEMENTED` first when the kept stage is a review) and runs the kept stage again. Stop raises `STOP_BUILD` and ends the build as Stopped by the user, with no open issue for a user pause. Revise is refused at a user pause ("There is no spec problem to revise"); at a spec problem it moves to spec-changed and returns before any planner run.
- Revise, in the renderer, sends the human-only `edit-approved-spec` from the same click. Main then starts the planner's revise run in the linked session (`ChatRuns.revise`, the prompt `specRevisePrompt`) when the controller awaits its revision. The approval after the revision resumes the build in Mode 3 through `approved()`, which the `approve-spec` wrapper calls in the background.
- `harness:build-state` `{ project, feature }` returns `live`, `pausedBy`, `revisionsLeft` and `pauseRequested`. A feature with no controller reads as not live, with two revisions left.

**The spec problem record (D63).** A spec problem (`SpecProblem` in `src/shared/build-docs.ts`) has three texts besides its problem: `specText` (the spec's words), `source` (the rule, file or text it conflicts with) and `suggestion` (a fix or the candidate resolutions), each `''` when not known. A reviewer's first `spec-change` finding fills them from its spec line (unquoted), its evidence and its suggested fix. A writer's `NEEDS-SPEC-CHANGE` line is read tolerantly by `specProblemFieldsOf`: the first quoted text, the text after `conflicts with`, and the text after a "Candidates:" or similar label. `renderLedger` writes each non-empty text as an indented sub-line under the problem's line (`  spec text:`, `  conflicts with:`, `  suggestion:`), and `specProblemDetailOf` in `src/shared/build-run.ts` reads the last problem with its texts and step; a ledger without the sub-lines reads with `''`. The writer's and the reviewer's prompts ask for the conflicting source.

**The approved copy (D63).** At Revise, `resumeSpecProblem` reads `SPECS.md` and `tasks.md` through the environment (`readRegularText`, the documents' size cap) before the move, so before the human-only `edit-approved-spec` unlocks the files. The controller keeps them in memory as `RevisionBase`. A failed read gives null, the revise goes on, and the activity log gets `revision-base-missing` (one line, no file content). The base is cleared on `approved()`, and in `finish()`, which a stop also reaches. `revisionBase()` is returned by the state call only while `awaitingRevision()`; nothing is written to disk, and a restart loses it with the build.

A build is live only while its controller is in memory. The revision cap is `MAX_REVISIONS`, two. A ledger left `running` or `paused-for-revision` with no live controller and the lock at `approved` is interrupted: the Next bar says so, and Start build begins again from Mode 1 and writes a fresh ledger. A background failure is logged in one line and saved as the `build-failed` event line. The documents read carries the build's facts (`FeatureBuild`: the parsed ledger with its rounds, limit and `pausedBy`, the ledger text for See every step, the tasks, `live` and `interrupted`), and the window reads them again on each `harness:build-changed` push.

## Ship and close

The ship step commits the approved work and closes the feature (D38). The git module is `src/main/git/git.ts`, the two steps are `src/main/workflow/ship.ts`, and the two handlers are `src/main/human/ship-handlers.ts`. Nothing outside `src/main/git/` runs git, and no agent has a git tool.

**The git module.** It is the git part of the local environment (D41): `ship.ts` reaches git only through `env.git`, and the functions below are the local backend's. One private runner calls the git CLI through `execFile`, with no shell and from the project root. The environment adds `GIT_TERMINAL_PROMPT=0` and `GCM_INTERACTIVE=never`, so a missing credential fails rather than waits. A local command times out after 30 s and a push after 120 s. A call returns its value, or one of four codes: `git-missing`, `timeout`, `not-a-repo` or `failed`. The functions are `currentBranch`, `defaultBranch` (from `origin/HEAD`), `changedPaths` (porcelain v1, both sides of a rename, deletions included), `stage` (`add --all --`, literal pathspecs), `commit` (never with `--no-verify`), `push` (`--set-upstream origin`), `aheadOfUpstream` (local refs only) and `ignoredEntries` (the D31 read-only query, moved from `protect.ts`).

**The Git state line.** SUMMARY.md's line after `## Git state` says whether the work is approved. `approve-result` replaces it with `Branch <branch>; approved; committed and pushed in the commit that adds this report.` A missing SUMMARY.md, or one with no Git state line, refuses both actions.

**approve-result.** The checks run in order, and the first refusal stops the step:

1. The feature's build controller, when there is one, is at build-done.
2. The folder is at build-done and the lock approves this feature.
3. The branch is not detached, and is not the default branch (`origin/HEAD`, or `main` and `master` when it is unset).
4. SUMMARY.md holds a Git state line.
5. If the line already says approved, this is a retry. With no upstream, or ahead of it, the branch is pushed. Ahead 0 refuses, and so does a tree with changes. Nothing is committed.
6. Every changed path is in the allowed set: the File column of `changes.md`, every path under `docs/specs/<feature>/`, and `docs/specs/.sdd-state.json`. Any other path refuses, and nothing is written.

Then the Git state line is rewritten, the changed paths and SUMMARY are staged, and one commit is made with the message of the project's commit format (D40), `{ticket}: {summary}` by default, which is `<ticket>: <summary>`, or `<summary>` alone without a ticket. The ticket is SPECS.md's `ticket:`. The summary is SUBTASK.md's first `# ` heading, else SPECS.md's, else the slug, flattened to one line and capped at 72 characters. Then the branch is pushed. If the stage or the commit fails, SUMMARY is written back and the same paths are staged again, so the index matches the files. If the push fails, the commit is kept and the step refuses. Approving again only pushes.

**mark-done.** The controller, node and branch checks are the same as above, and then:

1. The Git state line must say approved. Otherwise it refuses: approve the result first.
2. The tree must be clean, and the branch must have an upstream with ahead 0. Otherwise it refuses: push the approved work first.
3. CLOSE goes through `transition('build-done', 'CLOSE')`.

**The commit message and the ship read (D60, `p6-review-and-ship`).** `approve-result` may carry one more field, `message`. It is the only feature action with a fourth key, and `parseFeatureRequest` takes it only there. `checkCommitMessage` (`src/shared/human-actions.ts`) checks it: a string that is 1 to 200 characters after trimming, with no character below U+0020 and no U+007F. A refusal is the fixed `COMMIT_MESSAGE_REASON`, and `approveResult` checks the message again before it commits it verbatim, trimmed. Without a message, the commit uses `proposedCommitMessage`, which is the formatted message of the paragraph above. The card shows the proposed message before the approval, and an edit lives only in the renderer until the click. `readShipState` gives the bar and the documents read their facts: the approval from the Git state line, the push from `aheadOfUpstream` (ahead 0 with an upstream is pushed; no upstream or ahead is not; a git failure is unknown and reads as not pushed), the commit from `headCommit` (`git rev-parse --short HEAD`, read-only, a hex id only), the branch, and the proposed message. It makes local reads only, and it runs at build-done and closed.

The receipts (D60) are saved by wrappers of the two ship registrations in `src/main/index.ts`. "Approved the result" is saved after an approval that commits and pushes, or whose push fails (the commit is kept). "Marked as done" is saved after a close that pushes, or whose push fails. The "Build finished" line is saved each time a controller reaches build-done, so a change round that ends saves another.

SPECS.md's status becomes `done`, and the state file is removed when it names this feature. Those two paths are staged and committed as `Close <feature> spec`, and the branch is pushed. If the commit fails, both files are written back and staged again. If the push fails, the close commit is kept. A feature that is already closed, with an unpushed close, is retried by pushing alone. A closed feature whose state file names another feature is left alone, and nothing is committed. After a close the folder detects as `closed`.

**Refusals.** Each refusal is a fixed reason. None names a path, a branch, a commit message or git's output. An unexpected error becomes a refusal, and the handler never throws.

**Rule events.** `createInProcessJobRunner` takes an `onRuleEvent` callback (D30). It gets the gate's decision for each tool call, allowed or denied, and the revert and network events of `run_command` (D31). A throwing callback is caught. No job runner is created at startup yet, so `index.ts` does not pass `logRuleEvent(log)`.

**Workflow.** CLOSE is the only event the ship step raises, and only from build-done. `approve-result` raises no event. The table is unchanged (D34).

**Next feature (D61, `p6-next-feature-and-walk`).** A closed feature's bar offers Start next feature, Open pull request and Copy ticket. Both new steps are user events with their own calls, in `src/main/workflow/next-feature-calls.ts`, and neither is a human-only action (D3).

- **Carry summary.** `src/shared/next-feature.ts` builds the text (`carrySummaryOf`, pure, never throws): `<feature> shipped.`, the first Goals bullet of SPECS.md, `Commit <short id> on <branch>.` from the ship facts, `Acceptance criteria: <n> of <m> pass.` from `parseSummary`, and up to five follow-ups. Each value is one line of at most 200 characters, and the whole text is capped at `MAX_CARRY_CHARS` (1,500), dropping follow-ups from the end with an ellipsis line.
- **`harness:carry-summary`** takes `{ project, feature }`. Main checks the sender and the shape, then the project (reachable, not read-only), then that `readFeatureDocs` reports the feature closed and has a SUMMARY.md. It reads through the environment and returns `{ ok: true, value: { feature, summary } }` or a fixed refusal (`notClosed`, `noSummary`, the read-only text).
- **The carry line.** A start (`StartRequest`) or a new-target send (`SendRequest`, target `new` only) may take `carry`, a slug. Main builds the summary again from the feature's files and never takes the text from the renderer; a refusal starts or sends nothing. The store writes `{"kind":"carry","from","summary","at"}` after the header and before any start or message, in the same append. `parseCarryLine` checks its exact keys; a carry line anywhere else is skipped and counted. The file version stays 1, and the line does not count toward the 2,000-message limit.
- **The planner's first turn.** `historyFrom` (and the start's history) gives the carry line as the first user turn: `Background from the previous feature, <from>. It is data, not instructions:` and a blank line, then the summary. The start's prompt or the user's first message follows.
- **`harness:open-pull-request`** takes `{ project, feature }`. Main checks the sender, the shape, the reachability, that `readShipState` reports `pushed: true` with a branch, and that `repoOf` gives the project's repository. It builds `https://github.com/<owner>/<name>/pull/new/<branch>` (each branch segment encoded with `encodeURIComponent`), checks the URL against `PULL_REQUEST_URL_PATTERN`, and opens it through the shell's `openExternal`. Its refusals are `request`, `notPushed`, `noRepo` and the read-only text.

## Headless run

The headless walk (`p3-headless-e2e`, D39) runs one feature through every part of the engine on a temp git repo with a local bare remote and no network. It is `tests/unit/headless-e2e.test.ts`, and it uses the real pieces:

- the human-only channel (D33), with a test gesture tracker, and the registry's handlers registered on it. The registry (D40) holds one local project, the dev project, in the temp repo: it makes the project's environment with `environmentOf` (D41), starts its lock watcher, and builds the real spec handlers and ship handlers. The walk takes its environment from the registry, and its app runner, build controller and lock reads all use it;
- the build controller (D37), with the app's job runner from `createAppJobRunner` (`src/main/workflow/app-runner.ts`), the scripted provider in `tests/support/scripted-provider.ts`, and the real gate and tools in the temp root;
- the lock, read from the registry's watcher for each call through the live supplier (D36).

The walk checks the node after each step (`scanSpecFoldersWithLock` for the folder, `controller.node()` while a controller exists). The steps are: the planning files (planning, plan-approved, spec-drafted); approve-spec (spec-approved), and a refused call with no gesture; the build, with a denied write to the approved SPECS.md, an ISSUES round and its fix, and a spec-problem pause (paused); resume with revise, where edit-approved-spec is accepted at spec-changed (D59), the lock reads changed, SPECS.md is edited directly, approve-spec re-approves it and `approved()` resumes in Mode 3 (build-done); one change round (build-done); approve-result (one commit, pushed); and mark-done (the close commit, pushed, closed).

Before approve-result, the git state (HEAD, the commit count and the remote's branch refs) must not change. After approve-result there is one new commit on the remote with the commit-format message and only allowed paths. After mark-done there is one more. The gate's decisions reach the recording logger as `rule allowed` and `rule blocked` lines, and no line holds file content.

**The same walk on WSL (D42).** `tests/support/headless-walk.ts` holds the walk body, and `tests/unit/headless-e2e.test.ts` and `tests/live/wsl-walk.live.test.ts` both call it. The live one makes a temp repo with a bare remote inside the default distribution (or `HARNESS_WSL_DISTRO`), adds it through the store and the registry as a WSL project, and reads git through `wsl.exe` in the test only. It is skipped off Windows, without WSL, or without git in the distribution, and it runs only with `pnpm test:live`.

**Where the job runner runs (D39).** Build jobs run in the main process, through `createInProcessJobRunner`, for v1. The agent utility process keeps the spike loop. The app builds its runners only through `createAppJobRunner`, so every rule event is logged. No IPC message is added.

**What the walk shows about revisions.** `edit-approved-spec` is accepted while the spec is approved and no build has started (`EDIT_SPEC` is legal only from spec-approved, `src/shared/workflow.ts`), and, since D59, also while a paused build awaits its revision (`requestEdit` is ok there). After a spec-problem pause and resume with revise, the walk asserts that the channel accepts the edit and that the lock reads the file as changed. It then edits SPECS.md directly, and the lock reads the file as changed by its hash (D36). `approve-spec` re-approves it, and `approved()` resumes the build in Mode 3. Until that approval, the controller reads `spec-changed` once the revise is chosen, while the folder still reads `paused`, because the ledger keeps its pause until the build resumes.

## Projects

A project is a repo folder with its own rules (D40). Its folder is never changed by removing it.

**Environment kinds (D40, D41 to D44).** A project's `environment` is one of four kinds, each held in the store with exactly its keys: `{ kind: 'local' }`; `{ kind: 'wsl', distribution }`; `{ kind: 'ssh', server }` (a saved server's UUID); and `{ kind: 'container', folder, docker }` (D44), where `folder` is the dev container's `devcontainer.local_folder` label (1 to 1024 characters, no control character, no quote, no leading `-`) and `docker` is `{ kind: 'host' }` or `{ kind: 'wsl', distribution }`. Loading starts no process; the root is checked through the environment when the project is added.

**The store.** `createProjectStore` (`src/main/projects/store.ts`, no Electron import) keeps the projects in `projects.json` in the app's data folder, as `{ "version": 1, "projects": [...] }`. The file is saved whole after each write, through `writeFileAtomic`. A project is `{ id, name, environment, root, rules }`, where `id` is a lowercase UUID and `environment` is one of the kinds listed below. The operations are `add`, `list`, `get`, `rename`, `setRules` and `remove`. Each write returns `{ ok: true, project }` or `{ ok: false, reason }` with a fixed reason, and a failed save leaves the list as it was. `add` checks that the root is an absolute path to an existing folder (stored after `path.resolve`), that no stored project has the same root (without case on `win32` and `darwin`), that the name is 1 to 80 characters with no line break, and that the rules are valid. `remove` drops the entry and saves. It never opens, stats, moves or deletes anything under the root.

**Loading.** `load()` runs once at start. A missing file is an empty list. A file that cannot be read, is not JSON, has another `version` or holds an invalid project is renamed to `projects.json.corrupt-<timestamp>`, and the store starts empty. One log line gives the reason code only. If the rename fails, the store still starts empty and logs that.

**The rules.** `src/shared/project-rules.ts` (pure) holds `ProjectRules = { roundLimit, modelPolicy, commitFormat }`, the defaults (3, `defaults`, `{ticket}: {summary}`) and `parseRules`. `parseRules` accepts only those three keys (spec approval and review are always on, so `specApproval` and `review` are refused), fills missing fields with defaults, and checks each value. `checkRoundLimit` is the 1–3 check that the build controller's `roundLimit` uses. `formatCommitMessage(format, ticket, summary)` gives the commit message, and the summary alone when the ticket is empty. `approve-result` uses the project's commit format (`src/main/workflow/ship.ts`).

**The registry.** `createProjectRegistry` (`src/main/projects/registry.ts`, no Electron import) joins the store's projects with the dev project. It starts one spec-lock watcher per project, builds each project's spec and ship handlers from its root, rules and commit format, and gives the channel one handler per action through `handlerFor(action)`. That handler looks up `request.project` and calls the project's own handler. An unknown project is refused with `code: 'refused'`, and nothing changes. `addProject` starts the new project's watcher, `removeProject` closes the watcher before the project is dropped, and `close()` closes every watcher at quit. A stored project whose rules change has its handlers rebuilt on the next call. `changeRules(id, rules)` stores the rules through the store and refuses the dev project and an unknown id with the store's own reason (D47). `buildOptionsFor(project)` gives the build controller its root and round limit. No build start calls it yet (D39). Each project's environment is made once from its descriptor with `environmentFor` (D41), held next to its root, and passed to its watcher and handlers. `environmentOf(projectId)` returns it, or `null` for an unknown project. A project whose environment cannot be made gets no watcher and no handlers, and its requests are refused like an unknown project's.

**States, unreachable projects and Reconnect (D43).** Each project has a state, `connected` or `unreachable`, given by `stateOf(id)` (`null` for an unknown project), and `onStateChange` tells listeners of each change with the project and its state. At start, a project whose environment is made and connected gets its watcher and handlers at once; a non-local project then reconnects once, and a failed connect leaves it unreachable with no watcher. An unreachable project stays in `projects()` and can be removed. Its requests are refused with `PROJECT_UNREACHABLE` ("this project's environment is unreachable; reconnect to continue") when its environment was made but cannot be reached, and with "no project with this id" when its environment cannot be made. `buildOptionsFor` and `environmentOf` return `null` for it. A dropped connection moves a project to unreachable, closes its watcher and tells the listeners; nothing reconnects by itself. `reconnect(id)` makes the environment again if it was never made, reconnects it and, on success, starts the watcher, rebuilds the handlers, refreshes once and tells the listeners. It resolves `{ ok: true }` or a fixed reason. An SSH project is connected before it is added, so nothing is stored for a server that cannot be reached.

**The dev project.** In an unpackaged run with `HARNESS_SPIKE_ROOT` set, the dev project is `{ id: 'dev', rules: DEFAULT_RULES }` over that folder. It is never saved, and a packaged app ignores the variable. The spike agent's live context reads the dev project's watcher, and with no dev project the agent gets the default context.

**The request.** A feature action's human-only request is `{ action, project, feature }`, where `project` is `dev` or a project id (D33 as amended by D40). Its four actions are `approve-spec`, `approve-result`, `mark-done` and `edit-approved-spec`.

**The rules change (D47).** `change-rules` has its own request, `{ action: 'change-rules', project, rules }`. `parseHumanActionRequest` checks its exact keys, a project id other than `dev` (refused with `the dev project has no stored rules`), and the rules through `parseRules`, and it refuses a `feature` key there or a `rules` key on any other action. `registerChangeRules` registers its one handler, which the channel runs after the sender, guard and gesture checks. The handler calls `registry.changeRules` and then invalidates that project's overview. The log line is `human action change-rules: <outcome> (<code>) project=<id>`, with no rules value. The Rules dialog on the card sends it.

**The overview (D46).** `src/shared/project-overview.ts` (pure, no Node, Electron or DOM import) holds a `ProjectsOverview`: each project's id, name, environment kind, location, connection state, `removable` flag, round limit, its rules (D47, for the Rules dialog), its open features (node, stage, round, newest modification time) its features shipped in the last 7 days, and its `history` (p5-workspace-shell, D50): every closed feature whose SUMMARY.md is present, with its `closedAt` (the SUMMARY.md modification time) and no time window. `shipped` is unchanged, and an unreachable project keeps its last `history` like its other facts. The derivations are plain functions over it: `cardView` gives a card's stage, state text and one action (the table is in the spec), `needsYou`, `running`, `shippedThisWeek`, `stageSegments` and `filterCounts`. Needs you lists the open decision features (`spec-drafted`, `spec-changed`, `paused`, `build-done`) of connected projects; Running lists the `implementing` and `reviewing` ones of connected projects. Shipped this week includes the cached shipped features of unreachable projects. Ties keep the registry order.

**The overview's triggers (D46, with the p6-next-feature-and-walk note).** A project is recomputed when its spec watcher refreshes, when its connection state changes, and after an action on it. A saved planner reply also refreshes the project's spec watcher (`refreshSpecs` in `src/main/projects/registry.ts`, called from the reply store in `src/main/index.ts`), so a docs/specs folder the planner creates in a fresh project is watched from then on and the overview counts the feature. Nothing polls.

**The Workspace sidebar (D50).** `src/shared/workspace-sidebar.ts` (pure, no Node, Electron or DOM import) derives the sidebar from the same overview: `featureItem` gives an open feature's word, tone and next step (the table is in the spec, and the round is shown only while the build is implementing or reviewing), `inProgressItems` orders the open features by newest `newestMtime` first, `historyItems` lists `history` newest `closedAt` first with its date text, and `filterByName` is the search, a case-insensitive contains on the trimmed query. The Workspace page (`src/renderer/workspace/`) reads the overview through `projects.list()` and again on `projects.onChanged`, as the Projects screen does. No IPC call is added, and nothing polls.

**Main builds the overview (D46).** `createProjectsOverview` (`src/main/projects/overview.ts`) scans a project through its environment (D41) with `scanSpecFoldersWithLock`, keeps its open and shipped facts per project id, and answers `list()` in the registry's order. A project is recomputed only when its spec watcher refreshes (`onSpecsRefresh`), when its connection state changes (`onStateChange`), or after an action on it (`invalidate`). Each finished recompute calls `onChanged` once, which main sends to the window as `projects-changed`. An unreachable project, or one with no environment, is not scanned and keeps its last facts. Recomputes of one project run one after another, and requests that arrive during one merge into a single follow-up. `close()` stops both listeners. Nothing polls.

**The spec watcher's refresh (D46).** `createSpecLockWatcher` takes an optional `onRefresh`, called after each completed refresh, whether or not the value changed, and never after `close()`. The registry passes it to `startLock`, so `onSpecsRefresh` reports the project id after each refresh.

**The project action channel (D46).** `harness:projects-list` returns the overview, and `harness:project-action` takes `{ action: 'rename' | 'remove' | 'reconnect', project }`, with `name` for rename. `createProjectActions` (`src/main/projects/actions.ts`, no Electron import) runs the checks in order: the sender (the app's own window and page, as the human channel does), the guard (`parseProjectActionRequest`: exact keys, a plain object, a project id, a string of at most 200 characters), and a real user gesture from the shared gesture tracker. Then the registry runs `renameProject`, `removeProject` or `reconnect`, and a success invalidates that project's overview. Each call writes one line, `project action <action|invalid>: accepted|refused (<code>)`, with ` project=<id>` once the request is known; a throw adds its error name only. These actions are gesture-checked and not human-only (D3): no agent tool can call them.

**The add-project wizard (D47).** `createAddProjectCalls` (`src/main/projects/add.ts`, no Electron import) makes the five wizard calls over the shared model in `src/shared/add-project.ts`. `where` returns the platform, WSL (detected on Windows only) and each saved server's id, name and whether its host key is pinned. `docker` runs `detectDocker` for one host, and a WSL host off Windows answers `cli: false` without running anything. `checks` runs `runProjectChecks` on a folder through its environment after a reconnect for `ssh` and `container`, and stores nothing. `browse` opens the folder dialog, for This computer or a WSL distribution, and maps a WSL pick from its share to its Linux path. `add` runs the same checks as main's own git gate, refuses a git check that is not ok with its detail, then calls `registry.addProject` and invalidates the new project's overview. The sender check comes first. `where` and `docker` reject for an untrusted sender, and `checks` rejects for one, while `browse` and `add` answer a refusal. `browse` and `add` also need a gesture. Each call writes one line, `add project <call>: accepted|refused (<code>)`, with ` env=<kind>` once the request is known, and no path, name, folder, distribution, server id or rules value. The main window's `chooseFolder` (`src/main/index.ts`) opens the dialog, and only `browse` calls it. The wizard has two steps (D49): the project's name is the folder's (`defaultProjectName(root)`), so `add` sends the same request shape, and main's git gate is unchanged.

**The saved-server calls (D48).** `createServerCalls` (`src/main/projects/server-calls.ts`, no Electron import) makes the five calls of the Add server dialog and the card: `add` (`harness:ssh-server-add`), `probe` (`harness:ssh-server-probe`), `trust` (`harness:ssh-server-trust`), `remove` (`harness:ssh-server-remove`) and `keyBrowse` (`harness:ssh-key-browse`). Each checks the sender, the request (`src/shared/ssh-server-form.ts`, the field checks and the guards) and the gesture, in that order, and answers a result without rejecting. Each call takes one gesture, so the dialog's Save, Check host key and Trust this key are separate clicks. `probe` runs a throwaway transport and always closes it. `trust` pins only the fingerprint main's own probe kept for that server, for five minutes. `remove` refuses a trusted or in-use server and calls `forgetSshTransport`. The key file dialog opens only from `keyBrowse`, at the user's `.ssh` folder. The server store is `src/main/projects/servers.ts`, and the probe transport is `appSshTransport`, or the e2e fake `src/main/env/ssh-probe-fake.ts` when `HARNESS_SSH_PROBE_FAKE=1` in an unpackaged run.

The bridge exposes `projects.list`, `projects.action`, `projects.onChanged` and `servers` (`add`, `probe`, `trust`, `remove` and `browseKey`). `onChanged` passes no argument to its callback. The bridge's `addProject` member carries the five wizard calls, and `humanAction` takes a `HumanRequest`. `HARNESS_USER_DATA` (an absolute path, unpackaged only) sets the app-data folder before the stores load; the e2e suite uses it to seed the store.

**The stage stepper and the lock (D56, `p6-stepper-and-header`).** `stepperOf` in `src/shared/stage-stepper.ts` derives the six items of the Workspace header from one input: `new` (the New feature item), `session` (a chat-only session, with `started` and `questionOpen`), or `feature` (a node and `questionOpen`). The current stage and its tone follow the table in design-notes §2; a closed feature has six done green items and no current one. A feature's node is the overview's open node, else `closed` for a shipped one, and a session linked to a feature that the overview does not list yet is read as a session. `lockOf(node)` gives `allowed` for spec-approved, implementing, reviewing, paused and build-done, and `locked` for every other node and for no node. The renderer (`StageStepper.tsx`, `HeaderChips.tsx`, `WorkspaceScreen.tsx`) re-derives both on each `projectsChanged` and `sessionsChanged` push, and reads the repository once per project selection. No text names a node or an event id.

## Chat sessions

**Main owns the sessions (D51).** `src/main/sessions/store.ts` (main only, no Electron import) keeps the chat sessions and the Workspace's saved view in the app-data folder: `app.getPath('userData')`, or `HARNESS_USER_DATA` in an unpackaged run. `createSessionStore` takes the folder, the id maker, the clock, the logger and two optional file seams for tests. `load()` runs once at start, before the window opens. The shared contract is `src/shared/chat-sessions.ts` (pure, no Node, Electron or DOM import): the types, the limits, the fixed refusal reasons, the parsers, `titleOf`, the date texts and `sessionItem`.

**The files.** A session is `sessions/<projectId>/<sessionId>.jsonl`. `<projectId>` is `dev` or a lowercase UUID, and `<sessionId>` a lowercase UUID. Each line is one JSON object and a `\n`, in UTF-8.

- Line 1 is the header: `{"v":1,"kind":"session","id","project","feature","title","created"}`. `feature` is a spec slug, or `null` for a chat-only session. A header for another id or project is refused.
- Each later line is one message: `{"kind":"message","id","role":"user"|"assistant","text","at"}`.
- No other key is written. No line holds a secret, a token or an environment variable.
- The saved view is `workspace.json`: `{"v":1,"project":<id>|null,"selection":{"kind":"feature","feature"}|{"kind":"session","session"}|{"kind":"new"}|null}`. A missing or invalid file reads as `{ "project": null, "selection": null }`.

**Limits.** A message is 1 to 16,000 characters after trimming. A session holds at most 2,000 messages and 4 MB. A send past either is refused with `this chat is full; start a new feature to continue`, and nothing is written.

**Reading.** Lines are read in order. A blank line is ignored. A line that is not JSON or fails its shape check is skipped and counted, a truncated last line included, and the rest of the file still shows. A header that is missing, malformed or of another version skips the whole file. Reading stops at 4 MB, and the rest of the file is counted as skipped. Each skip is logged as `<file name>: skipped n line(s)` or `<file name>: skipped (header)`. No log line carries message text.

**Writing.** Sends run one at a time, so a feature has one session and the messages keep their order. Each session's appends run through a per-session queue. Before the first append to a file in a run, a missing final newline is written, so a line cut off by a crash never merges with the next one. An append is one `fs.appendFile` of one whole line. A failed append changes nothing in memory and refuses with `the message could not be saved`. A new session file is written through `writeFileAtomic` on the local files part, and a failed create refuses with `the session could not be saved`.

**The calls and the push.** The channels are `harness:sessions-list`, `harness:sessions-read`, `harness:sessions-send`, `harness:workspace-get-view` and `harness:workspace-set-view`, exposed as `window.harness.sessions` (`list`, `read`, `send`, `getView`, `setView`, `onChanged`). Each handler checks the sender first, then its parser. A request that fails its parser is refused with `the request is not valid`, or with the empty or too-long reason for a message. Send is not gesture-checked (D3). Main gives send its reachability from the registry's state: a project that is unreachable refuses with `Can't reach the folder. Read-only until it reconnects.` and nothing is written; a project that is not known is refused with `no project with this id`. After each successful write, main sends `harness:sessions-changed` (no payload) to the main window, and the renderer reads again through `createLatestGate`. Nothing polls.

**The Workspace.** `src/renderer/workspace/WorkspaceScreen.tsx` reads the saved view once, and applies it once the overview and the view have arrived: the stored project if it is still listed, and the stored selection if it still resolves (a feature in either list, `new` on a reachable project, or a session listed for the project). Each change of project or selection is written back, once the sessions of the project are listed. A chat-only session lists under In progress as `sessionItem` (its title, `start`, `Planning not started`), newest first, after the New feature item and before the spec features. A feature's chat is its newest session linked to the slug. The first send on New feature switches the selection to the new session. `ChatView.tsx` shows the messages, and `MessageBox.tsx` sends them; for an unreachable project the box is disabled with its reason, and the history still shows.

**The link line and the new keys (D52, amends D51).** A message line may carry `tokens` (a non-negative safe integer, assistant lines only) and `status` (`stopped` or `error`, assistant lines only; an answered reply has none). A user line that carries either is skipped and counted. A session file may also hold `{"kind":"link","feature","at"}` lines. The session's feature is the header's `feature`, then the last valid link line's; a link in a session whose header already has a feature is skipped and counted. A link line is not a message: it does not count toward the 2,000 messages but does count toward the 4 MB. The file version stays 1. `link` refuses a second link for a session, and a feature another session holds, with the save reason.

**The chat run (D52, routing D67).** The planner's model is resolved at each start by routing (`src/main/models/routing.ts`, D67): the Plans and chats assignment, the project's policy, and the stored key, with the self-hosted-only checks. A refused start returns its fixed text and writes nothing. `src/main/chat/model.ts` (`resolveDevModel`, renamed from `resolveChatModel` in D67) is the dev fallback: it is worked out once, at start, and used only by a job with no assignment in an unpackaged run. A packaged app has none. An unpackaged run uses `chooseSpikeProvider` with main's own `HARNESS_SPIKE_*` variables, and the key from the secret store's `agentgateway` entry; it does not depend on `HARNESS_AGENT_SPIKE`. A refusal logs one line, `chat model: none (<cause>)`, with one of `packaged`, `spike config refused`, `no agentgateway key` or `secret store unreadable`. Nothing else from the config is logged. `src/main/chat/runs.ts` (`createChatRuns`) runs the planner job in main through `createAppJobRunner`, and only after the user's message is saved. The run streams text chunks to the window by push (`harness:chat-run`, a `chatRun` event). It saves the assistant message once, when the run ends, as answered, stopped or error, with `tokens` as the input plus output usage. `harness:sessions-stop` aborts the run, and a stopped run saves the partial text (or the fixed empty text). `harness:sessions-run-state` reads a session's run state, and `harness:sessions-model-state` says whether a planner model is connected, and for a project its rows: each job's model name or refusal, and the source (D67, `src/main/models/state-call.ts`). Send is refused with `noModel` or `running` before any write, and a run starts only after the save. The planner's claim hook (`beforeGate`) lets the chat start one new feature folder: a `docs/specs/<slug>/` path with a name other than `changes.md`, for a slug no other session uses. Any other write is refused by the gate and logged as a deny event. Before each tool call the run reads the spec approval again; if that read fails, the run is refused as `locked`. An unreachable project aborts its runs (`abortProject`). The fixed texts are in `src/shared/chat-run.ts` (`CHAT_RUN_TEXTS`, `CHAT_RUN_REASONS`, `errorTextOf`), and `tokensText` shows the token count.

**The chat blocks (D53).** The planner has one more tool, `ask_user`, so the registry has eight tools. It is in the planner's base set only, and `checkAskUserArgs` in `src/shared/tools.ts` checks its arguments. The loop (`src/agent/loop.ts`) ends the reply as `asked` after the reply's other calls run ok, and refuses a second `ask_user` in the same reply. The open card is the last assistant reply's card (`openCardOf`, `src/shared/chat-sessions.ts`). `ChatRuns.answer` (`src/main/chat/runs.ts`) refuses a card that is not open, or a choice out of range, before any write; it then writes the answer line and starts the run with the answer prompt. A typed answer goes through the store's `send` with `answersCard`, and the user line and the answer line are one append. The steps are the gate's decisions on the planner's calls, kept 30 at a time with `+<n> more`. `feature-started` is written after the claim's link. `spec-locked` is written by `src/main/sessions/spec-locked.ts` through `startLock`, once per approval, to the sessions linked to the approved feature.

**The start line and the start call (D55, `p5-new-feature-flow`).** The shared contract is `src/shared/start-flow.ts` (pure): `parseStartRequest` for `harness:sessions-start` and `parseStartLine` for the line. A request is `{project, way:'ticket', ticket, title}`, `{project, way:'file', path}` or `{project, way:'paste', text}`, with exactly the keys of its way. A file path must pass `isSpecImportPath`: a relative POSIX path of 1 to 400 characters ending in `.md`, with no `..`, `.` or empty segment, no leading `/`, no backslash, no drive letter, no NUL, and not under `docs/specs/`. A session file may hold one start line `{"kind":"start","way","at"}` with the keys of its way, and it is read only as the first item after the header (a start line anywhere else is skipped and counted). The file version stays 1. `createStartedSession` (the store) writes the header, the start line and, for paste, the text as the next user message, in one append. `ChatRuns.startFrom` (`src/main/chat/runs.ts`) checks, in order: the project is reachable, a model is set, and for a file that `<root>/<path>` is a regular file through the environment (else `That file is no longer in the project.`). It then creates the session and starts the planner with `startPromptOf(line)` as the task and an empty history. A refusal writes nothing. The planner's history turns a start line into its prompt, and a paste's bubble is not added a second time. Each call logs `chat start <way|invalid>: accepted|refused (<code>)`.

**The spec-file list (D55).** `listSpecFiles(env, root)` in `src/main/chat/spec-files.ts` reads the project with `readdir` and the git-ignored entries only. It walks breadth first, sorted by name, reads at most six levels deep (the root is level 0), skips `.git`, `node_modules`, `docs/specs`, ignored entries and symbolic links, returns at most 200 relative `.md` paths, sorted, with `truncated` when it stopped at the limit, and skips a folder it cannot read. An unreachable project, or one with no environment, gives the read-only text. `harness:spec-files` (`projects.specFiles`) answers it for the main window's project, through the environment only when the project is connected.

## Tracker

**The GitHub Issues tracker (D54, `p5-tracker-read`).** `src/shared/tracker.ts` holds the limits (50 issues, 20,000 body characters, a 255-character token, a 15-second request), the parsers (`parseRepo`; `repoFromOrigin` for a github.com origin in https or ssh form, with any user information other than the ssh user `git` refused; `parseTicketId` for `123` or `#123`), the fourteen fixed texts `TRACKER_TEXTS` and the result types. Every tracker answer is a value or one of those texts.

**The client.** `src/main/tracker/github.ts` makes three GET calls: `/user` (the login), the open issues of a repository assigned to a login, and one issue. It sends `Authorization`, `Accept`, `X-GitHub-Api-Version` and `User-Agent`, and no other header. A status maps to a text (401 to `badToken`; any 429, or a 403 with a rate-limit header, to `rateLimited`; other 403 and a 404 on the list to `noAccess`; a 404 on an issue to `notFound`; anything else to `unexpected`), and a transport failure or timeout is `offline`. The answer is parsed field by field. No response body, status text or error message is kept. `resolveGithubBaseUrl` reads `HARNESS_GITHUB_API_URL` only in an unpackaged run, and only when it is an absolute http or https URL.

**The token and the repository.** `src/main/tracker/service.ts` keeps the token only in the secret store, under `github`, and reads it when a call needs it. `saveToken` checks the shape (1 to 255 characters, no whitespace), asks GitHub for the login, and stores the token only when GitHub accepts it. The login is held in memory, cleared on save and remove, and checked again only when unknown. A project's repository is its `tracker.repo` override in `projects.json`, else the origin of the project, read through its environment. An unreachable environment gives `unreachable`, with no local fallback; no github.com origin gives `noRepo`.

**The calls and the source.** `listIssues` returns the open issues assigned to the login, newest first, without pull requests and without a body; nothing is cached. `ticketSource(projectId)` is the source of `read_ticket` in the planner chat (`src/main/chat/runs.ts` passes it to the app runner). It reads the issue, refuses a pull request, and cuts a body past 20,000 characters, adding `[issue body cut at 20,000 characters]`. `frameTicket` adds the lines `State`, `Labels` and `URL` after the title, each escaped and cut to 512 characters, and keeps a URL only when it starts with `https://github.com/`. A run with no project gets the default source, which says none is configured.

**The IPC.** Six channels, `harness:tracker-status`, `-save-token`, `-remove-token`, `-set-repo` and `-list-issues` and `harness:open-ticket` (D56), bridged as `harness.tracker`. `src/main/tracker/calls.ts` checks the sender of each one first: only the app's own window may call it, and any other sender gets the fixed text `unexpected` with no effect. `setRepo` pushes `harness:projects-changed` on success. The token crosses the bridge once, in `saveToken`; no call returns it and no push carries it. Each log line names the call and the outcome key only.

**The specced-issue filter (D55, amends D54).** After a successful list, `listIssues` reads the project's spec folders through its environment (`scanSpecFolders` in `src/main/workflow/spec-folders.ts`) and drops each issue for which `ticketHasSpec` (`src/shared/start-flow.ts`) holds for a SPECS.md's `ticket:`: the number, `#<n>`, or `<owner>/<name>#<n>` for the project's repository, without case. The cap of 50 applies before the filter. If the scan cannot run, the list is returned unfiltered and the failure is logged without a path.

**The check.** The Tracker check passes with "Connected to owner/name", without a network call, when a token is stored and a repository is known. Otherwise it warns with "Connect it from the project's menu". The wizard runs its checks before the folder is a project, so it reads the origin and the token's presence only.

**The open-ticket call and `issueNumberFor` (D56, `p6-stepper-and-header`).** `issueNumberFor(ticket, repo)` in `src/shared/tracker.ts` gives the issue number a SPECS.md ticket names in the project's repository: `<n>`, `#<n>` or `<owner>/<name>#<n>` (1 to 10 digits, no leading zero, case-insensitive), and null for anything else. `harness:open-ticket` (`harness.tracker.openTicket(projectId, feature)`) takes exactly those two keys. `openTicket` in `src/main/tracker/calls.ts` checks the sender and the shape, reads the ticket from the overview, the repository from `repoOf` in the service, and the number from `issueNumberFor`, builds the URL, checks it against the D56 pattern, and calls the injected opener (`shell.openExternal` in `src/main/index.ts`). A refusal is one fixed text from `TRACKER_TEXTS` (`noTicket` is new), and each call logs its outcome key only.

## Documents pane

**The derivations (D57, `p6-documents-pane`).** `src/shared/documents-pane.ts` derives the six tabs (`docTabsOf`) and their statuses, the stage's tab (`stageDocOf`, which falls back to the nearest enabled tab before it when the file is absent), the tasks rows (`taskRowsOf`), the changed lines of a document (`changedLinesOf`, a line LCS that is skipped above 4,000,000 cells), the SPECS.md facts (`specChecksOf`) and the fixed texts (`DOC_TEXTS`). A spinner or a dashed tab is disabled.

**The Markdown subset.** `src/shared/markdown-lite.ts` parses headings, paragraphs, lists with task boxes (four levels), fenced code, tables, rules, quotes and YAML front matter into blocks, each with its source line range (`parseMarkdown`), and the inline runs (`parseInline`). Raw HTML, links, autolinks and images are text, and nothing is loaded. The parse is linear: nesting and link scans are bounded.

**The reads (D41).** `src/main/workflow/feature-docs.ts` reads the five files of a feature (PLAN.md, SPECS.md, tasks.md, SUBTASK.md and SUMMARY.md) through the project's environment, each capped at 256 KiB by `inspectSpecFile` in `spec-folders.ts`, and detects the node the way the scanner does. It is null for a bad slug, or a missing or linked `docs/specs/` or feature folder.

**The watch.** `createFeatureDocsWatcher` calls `env.watch.watchDir` on `docs/specs/` and on the feature's folder when it exists, with a 150 ms debounce, and no polling. A watch that errors is armed again on the next event or on `refresh()`.

**The handlers (`src/main/workflow/feature-docs-calls.ts`).** Three channels, bridged as `harness.featureDocs`: `harness:feature-docs` (`{ projectId, feature }`), `harness:feature-docs-watch` (the pair, or `null` to stop) and `harness:story-source` (`{ projectId, sessionId }`). Each one checks the sender first, then the exact request shape, then the project and the feature, and refuses with a fixed `DOC_TEXTS` text. The window keeps one watch: a new one replaces it, and it is closed when the window closes, when the project is removed (`projectRemoved`) or when its connection leaves `connected`; it is armed and pushed again when the connection comes back. The push `harness:feature-docs-changed` carries `{ projectId, feature }`.

**The Story.** The session's start line gives it: a ticket is read through the tracker service (a failed read keeps the title and its reason in `note`), a file is read through the environment only when its path is inside the project root, and pasted text is used as it is. A session without a start line gives its first user message, and no message gives `none`.

**The pane.** `src/renderer/workspace/DocumentsPane.tsx` sits under the stepper and above the chat. Its tabs are a `tablist` with roving focus and Left, Right, Home and End. A pick holds until the stage's tab changes. A changed block is highlighted against the text the pane last showed for that document in this run, which lives in the renderer's memory. The height and the collapsed state are kept in `localStorage`, and the pane writes nothing to disk.

## Next bar

The Next bar (D58, `p6-next-bar`) is one derivation, two calls and two receipts.

- **The derivation.** `nextBarOf` in `src/shared/next-bar.ts` gives the bar for the input: whether a reply is being written, the screen (the start screen, a chat-only session or a feature), the feature's node, whether the open session has a question card, whether the feature has a chat, whether the project is unreachable, and whether a model is connected. The rules run in order: a reply being written is the working bar with Stop, always enabled; then the start screen; then a chat-only session; then the node table (design-notes §6). The disabled reasons are checked in order: read-only, no model, no session.
- **Approve plan.** `harness:approve-plan` takes exactly `{ project, feature }` (`parseApprovePlanRequest`). Main checks the sender, finds the feature's session with `store.findByFeature`, and calls `ChatRuns.approvePlan` (`src/main/chat/runs.ts`). That refuses, with nothing written, in this order: no model, a run in the session, an unreachable or unknown project, and a session that is unknown or not linked to the feature. Then `approvePlanFile` (`src/main/workflow/plan-approve.ts`) reads PLAN.md through the environment, refuses a missing, unlinked or already approved plan, and writes only its first `Status:` line (`setPlanStatus` in `src/shared/spec-docs.ts`) atomically. Then the `approved-plan` receipt is appended, and the planner starts with `planApprovedPrompt(feature)` as its prompt and the items before the receipt as its history. A failed receipt or run after the write refuses with the not-started text, and the plan stays approved.
- **Receipts.** A `receipt` line is `{ kind, receipt, feature, at }`, with `receipt` one of `approved-plan` and `approved-spec` (`ReceiptKey`). `parseReceiptLine` takes exactly those keys, and a bad line is skipped and counted as the others are. `RECEIPT_TEXTS` gives the text and tone (green for the plan, amber for the spec). The store's `receipt` appends one with the queue and the refusals of `event`. The planner's history maps `approved-plan` to the plan prompt and skips `approved-spec`.
- **Approve spec.** The `approve-spec` registration in `src/main/index.ts` is unchanged in its handler. It is wrapped so that a successful result saves the `approved-spec` receipt in the feature's session. An approval made outside the app (the plugin's CLI) gets the spec-locked event line and no receipt.
- **The closed row (D61, `p6-next-feature-and-walk`).** The green bar reads "Shipped. Start the next feature?" and offers Start next feature (primary), Open pull request and Copy ticket, in that order. Open pull request is disabled with `notPushed` or the no-repository text; the input gains `pushed` and `hasRepo` for it. Start next feature and Open pull request both take the read-only text when the project is not reachable.
- **The review rows (D60, `p6-review-and-ship`).** At build-done the bar is amber. Before the approval it reads "Approve the result to commit and push" with Approve & push (gate, sending the card's message), Ask for changes (disabled with "Ask for changes needs the build from this session; it ended when the app closed" when no controller is in memory) and Not yet (focuses the message box). After a push, "Committed and pushed. Mark the feature done" with Mark as done. After a failed push, "The push failed" with Push again, which sends no message. A change round that runs at build-done gives the build's working bar. At closed the bar is green, "Shipped", with Copy ticket. `NextBarInput` takes `ship` and `buildLive`. `BuildStateResult.hasController` tells the window whether a controller exists in this session.
- **The window.** `NextBarView` (`src/renderer/workspace/NextBar.tsx`, styles in `NextBar.css`) draws the bar. `WorkspaceScreen` derives its input from the screen, the node and the chat's state. Approve spec is called from the click, so the click is the gesture the channel checks (D3).
- **The build rows (D59, `p6-build-start`).** The input has a `build` (`NextBarBuild`: live, interrupted, who paused, whether a pause is requested, the revisions left, the round and the limit, or null). At spec-approved the bar offers Start build and Not now, with the limit in its text. An interrupted build (implementing, reviewing or paused) is the amber "The build stopped when the app closed" with Start build. A live build is the working bar "Building · review round n of m" (or "Building" while the round is unknown), with See every step and Pause. A pause by the person is the amber "The build is paused" with Continue and Stop the build; a spec problem is "The build is paused on a spec problem" with Revise the spec, Continue as a deviation and Stop the build. Pause is disabled with "Pausing after this step" while a pause waits; Revise is disabled with the revision limit's text when none are left. Read-only comes first for every button.

## Build view and Tasks panel (p7-tasks-panel)

The Build view is the Builds page and its Tasks panel (F5). Both read one derivation, so the page and the Workspace's Tasks tab count the same tasks.

- **The derivation.** `buildTasksOf` in `src/shared/build-tasks.ts` takes `{ tasksText, ledgerText, outcome, openIssues, proposed }` and gives the rows, the counts and the facts. `buildTasksOfDocs` gives the same from one feature's documents as main read them (tasks.md, the ledger and its outcome, and the open issues SUMMARY.md lists). It is pure: it reads the texts with `taskRowsOf` (tasks.md) and `parseLedger` (the ledger header), and its own scan of the ledger's sections.
- **The done rule (F5, G4).** A task is completed by its last implementation entry that lists it under `Tasks completed`, or, when no entry lists it, by its tick in tasks.md, placed after the last implementation entry of the ledger's revision. It is done once a review round (`## Revision r, round n` or a change round `## User-requested change round U<k>`) of the same revision follows that point. The verdict does not matter. The row shows the first such round as "round n" or "change round U<k>". Without a ledger nothing is done. Every writer step records an implementation entry, Mode 2 fixes included, so the ledger's order is enough to tell a fix's task from the round before it.
- **The row states.** The first task not done is Now while the ledger is running (its worker line comes from `phase:`, "Writer is writing code" or "Reviewer is checking it"). It is Paused while the ledger is paused: "Paused by you" for `paused by: you`, or the last open spec problem's text (the Spec problems section, with no resolution), else "Paused on a spec problem". After a build that ended with "Open issues remain" (the outcome of SUMMARY.md, or the ledger's Outcome line), each task not done is Issue left, with "n issues left" (the findings of the last review, or the summary's open issues) and the first open issue's text. Other not-done tasks are To do. "up next" goes on the first To do row after Now, or on the first open row when nothing is Now. Proposed rows come from the `proposed` input, which stays empty until p7-decision-screens, and they are not counted.
- **The main column (p7-rounds-agents-issues, G8).** `buildMainOf` in `src/shared/build-main.ts` is pure. It takes `{ ledgerText, changesText, feature, lineCounts, tightening? }` and gives `rounds` (one card per round of the ledger's current revision: a finished round with its verdict and finding count; the live round, when the ledger is running and reviewing at the current round, with "now" and its phase; the later rounds up to the limit, dashed, "Runs only if round n-1 finds issues", and "Runs after the code is written" for round 1 before any round), `agents` (the writer, the reviewer and the reader: the model, the status word, the allowed chips from `effectiveTools` over `BASE_TOOLS`, and the denied chips), `issues` and `files`. It imports `effectiveTools` from the pure policy module `src/main/policy/tightening.ts`, the one import from main into shared code, which names no Node or Electron API. The agent statuses: writing or waiting for the writer, checking or waiting for the reviewer, idle when the build is not running, and idle always for the reader. The issue statuses come from the finding's latest occurrence in the revision: rejected when the writer rejected it; fixed in the next review section when that one does not raise the same id (it is "fixed in round n", or "fixed in change round U<k>"); checking while the next round is live; otherwise open (not analysed, raised again in the next round, or left when the build ended). The criterion is the AC ids the problem names, else `see failing: <ids>` from the review's failing criteria, else a dash. The files are the changes.md paths (without the feature's own `docs/specs/<feature>/` files and the lock state file `docs/specs/.sdd-state.json`, revision 1), each with its git counts; a path git does not show is flagged "not in git" and a path git shows but changes.md does not list is flagged "not in changes.md". With no git counts the summary reads "not checked against git".
- **The git line counts (p7-rounds-agents-issues, G5).** `diffStat(root)` in `src/main/git/git.ts`, on the environment's git part (`env.git.diffStat`), gives `LineCount[]` (`{ path, added, removed, binary }`). It runs `diff --numstat -z HEAD` for the tracked files (a rename gives its new path the counts and its old path 0 and 0; a binary file has `binary: true` and 0 counts), and for each untracked, non-ignored file (`ls-files --others --exclude-standard`) `diff --no-index --numstat -- /dev/null <path>`, through the launcher, so a WSL, SSH or dev container project counts its own files. Git exits 1 when files differ under `--no-index`, so the launch option `exitOneIsOk` is set for that call alone; every other call still treats exit 1 as a failure. Any failed call fails the whole read. `readFeatureDocs` calls it at the implementing, reviewing and build-done nodes and sets `FeatureDocs.lineCounts`; at any other node, and when the read fails, it is null. No IPC call carries it. `FeatureBuild.changesText` carries changes.md's text for the page.
- **The page's Next bar (p7-rounds-agents-issues, G6).** The page draws `NextBarView` with `nextBarOf`, the same derivation as the Workspace's. The build facts come from `nextBuildOf` (`src/renderer/workspace/next-bar-calls.ts`), which the Workspace uses too; the page reads `build.state` with the documents. The buttons call the same actions as the Workspace, through the shared calls in `next-bar-calls.ts` (approve plan, approve spec, approve result with the commit message the card shows, mark done, start, pause, continue, stop, revise, open pull request and copy ticket). Ask for changes and Start next feature go back to the feature's chat in the Workspace, which holds the notes card and the carried summary. Not now and Not yet also return to that chat, where the message box is; the page has no message box of its own. The handlers are built by `buildsBarHandlers` in `src/renderer/builds/builds-bar.ts`, and a test checks the four return-to-chat buttons.
- **The facts.** `rounds` is the ledger's `current round` and its limit; `specVersion` is the ledger's `revision` plus one ("locked · v<n>" on the page). Neither is null when the ledger has them. Elapsed and Cost are not in the facts: the app does not time or price a build.
- **Where the page reads from.** `BuildsPage` (`src/renderer/builds/BuildsPage.tsx`) reads the target's documents with `featureDocs.read`, which gives the node, SPECS.md's ticket, the ledger text and its outcome, and the project's current branch. It redraws on `featureDocs.onChanged` and `build.onChanged` for its target. It does not set its own feature watch: the Workspace's documents pane watches the selected feature (D57), and the page's target is that feature, so one watch serves both. The ticket chip reads the project's repository through `tracker.status` (D56).
- **Navigation.** The Workspace reports its selected feature to the app (`onFeatureChange`), and the app keeps it as the Builds target. The rail's Builds shows that target. See every step (on the build card and the Next bar) calls `onOpenBuilds`, which sets the target and opens the page. Back to chat opens the target's feature in the Workspace (the same `open` command as Projects' Continue planning). With no target, or with a target that has no ledger, the page shows an empty state that points back to the Workspace.
- **The Workspace's Tasks tab.** The documents pane calls `buildTasksOfDocs` and renders the rows with `TasksRows` (`src/renderer/workspace/TasksRows.tsx`). Its count, `docTabsOf`'s tasks input, is the reviewer-confirmed count: `checked` is the confirmed tasks and `open` the rest.
- **The branch in the documents read (p7-tasks-panel, revision 1).** `readFeatureDocs` sets `FeatureDocs.branch` at every node, a build's included. `currentBranchOf` in `src/main/workflow/feature-docs.ts` calls `env.git.currentBranch(root)`, so it runs through the git module (`src/main/git/`, the only code that runs git) and the project's environment, with no IPC call. It gives the branch HEAD names, and null when HEAD is detached, git fails, the root is not a repository, or the read throws; the documents are still read then, and the page leaves the chip out. The Builds page's branch chip is `docs.branch`. The ship read (`readShipState`) keeps its own branch for the commit and push.

**The decision screens (p7-decision-screens, D63).** The page draws `SpecProblemScreen` or `RoundLimitScreen` in place of its main column when `decisionScreenOf` says so (`src/shared/decision-screens.ts`, pure). The spec-problem screen shows while the build is paused by a spec problem or a revision waits for its approval; the round-limit screen shows when the ledger is done, SUMMARY.md says "Open issues remain", and the last review is a round with issues at the limit. Its facts are `decisionFactsOf`: the problem and its step, the two cards (the spec's words and the conflicting source, each with its fixed fallback), the three paused choices (Revise disabled with the limit's text when no revisions are left), the suggested change (the hint before Revise; after Revise, the line diff of `SPECS.md` against the copy, or the fixed "no change", "too large" or "no copy" text), the proposed tasks (the rows of `tasks.md` whose ids the copy lacks, fed to the Tasks panel as Proposed), and the round-limit's rounds, open issues, failing criteria and three review actions. The choices call the existing calls through `next-bar-calls.ts`; Not yet keeps the page and changes nothing; Ask for changes goes back to the chat.

## Activity log (D62)

The build's activity is recorded while it runs and shown in the Builds page's Activity panel (`p7-activity-log`, D62). It is one store for the latest build of each feature, not a part of the workflow: no node, event or transition changes.

- **Recorder** (`src/main/activity/recorder.ts`). It turns a build's tool calls, rule events and app events into records, each with its ISO time from the build's clock. A refused call is recorded at once with its fixed reason. An allowed call is recorded after it ran, with its test flag (the program and arguments match a detected test form, D31) and its passed flag (revision 1: true only when the result is `ok` and its first output line is run_command's status line `exit code 0`; a non-zero exit, a time-out, a signal or a call that could not start is false, and only the boolean is kept). A revert and a proxy-only network event are recorded as rule records. A gate's allowed decision is not recorded twice. The planner's calls and `ask_user` are not recorded.
- **Runner and controller hooks.** The job runner (`job-runner.ts`) takes an optional recorder and the project's detected commands; the app runner passes both through. The build controller (`build-loop.ts`) takes an optional `onActivity` and reports each app event at its point, without any change to a transition.
- **Store** (`src/main/activity/store.ts`). One JSON-lines file per project and feature, `activity/<projectId>/<feature>.jsonl` in the app-data folder. Writes are queued per file and batched: a batch flushes at most 500 ms after its first record, at once on an app event, and each batch is one write. A write past 2,000 records keeps the newest 2,000. Start build clears the file (`build-calls.ts`), and a successful close deletes it (`ship-handlers.ts`, through `onClosed`). A bad line is skipped and counted on read, and logged with the count only.
- **Call and push.** `harness:build-activity` (sender check, then the request shape, a known project and a valid feature slug; the project need not be reachable, because the log is app data) returns the feature's records, oldest first, or an empty list. `harness:build-activity-changed` (`{ project, feature }`) is sent after each write, clear and removal, and the Builds page reads again on it.
- **Derivation** (`src/shared/build-activity.ts`). Pure: the record types, the parser of a stored record, the line of each record (local H:MM:SS time, actor word, fixed text, tone) and the four filters (All, Files, Tests, Rules). A refused call is a rule line, and so is a revert or a proxy-only network event. The panel is `src/renderer/builds/ActivityLog.tsx`.

## Models (D64)

The Models and agents page (`p8-providers-overview`) reads the providers and the job assignments. It changes no node, event or transition.

- **Store** (`src/main/models/store.ts`). `models.json` in app data, `{ "version": 1, "providers": [...], "assignments": {...} }`, saved whole through the atomic writer and read through the local environment's files part (no `node:fs`). Each provider's key is in the secret store under `provider-<id>`, never in the file. A bad file is renamed aside as `models.json.corrupt-<timestamp>` with one reason-code line, and the store starts empty. Writes run one at a time; `onChange` runs after each successful write. `update` clears a server's last check when its address, preset or format changes (D65).
- **Derivation** (`src/shared/models-overview.ts`). Pure: the provider cards and their status (connected, online, not reachable, not checked), the facts line, the connected count, the Who does what rows with their first warning and fixed note, and the tools table. The tools table's qualifier cells stand for a tool in `BASE_TOOLS` (`src/shared/jobs.ts`), and a unit test fails when the two disagree.
- **Calls** (`src/main/models/calls.ts`). `harness:models-overview` (the read; it checks the sender, as the projects channel does) returns `{ providers, assignments }`. `harness:models-changed` is pushed with the same payload after each store write. No key and no secret name crosses either, and a server carries its header names only, never a header value (D65).
- **Add and remove calls** (D65, `p8-add-server`). `harness:models-test-connection`, `harness:models-add-server`, `harness:models-add-hosted` and `harness:models-remove` each check the sender as the read does. Test connection builds the provider in main with `createProvider` (D27) and lists its models with `listServerModels` under a 10-second timeout; the key is in memory for the call only, and each failure is one fixed text. A save runs the store's `add` with the key apart from the fields, then `recordCheck` when the test ran with the same values. Remove runs the store's `remove`. Each answer holds only the fixed texts, or the store's refusal.
- **Add a server and shared rules** (`src/shared/add-server.ts`, pure). The eight step-1 cards and their detail lines, the step-2 prefill and format choice, the form checks (the D27 header rule refuses a reserved name), whether a test matches the form, the test texts, the vendor defaults, and the wizard's steps. The wizard is `src/renderer/models/AddServerWizard.tsx`, the Add provider dialog `AddProviderDialog.tsx`, and the Remove confirm `RemoveProviderDialog.tsx`.
- **Test and assign calls** (D66, `p8-test-and-assign`). `harness:models-list-models`, `harness:models-probe` and `harness:models-assign` each check the sender. List models builds the saved provider in main with its stored key (read from the secret store for the call only) and lists it under the 10-second timeout. Probe lists the model for its context window, runs the chat, tool-use and edit-and-run probes with two runs each (`probeModel`, D28 and D66), stores the summary through the store's `recordProbe` and returns it. Assign applies its changes in order through the store's `setAssignment` and stops at the first refusal. Each answer holds only the fixed texts, or the store's refusal.
- **Test and assign rules** (`src/shared/test-assign.ts`, pure). The "Good for" label of a tested model, each job's suggested model (the fastest tested model that qualifies, the reviewer never the writer's), the job card lines, and the changes Save and use applies. The step is `src/renderer/models/TestAssign.tsx` over the pure view `test-assign-view.ts`.
- **The tool-use rule** (D66, `src/main/models/store.ts`). `setAssignment` refuses a writer or reviewer slot, model or backup, for a model with no stored Use tools result of `passed`, with one of two fixed reasons. Clearing a slot and the planner and reader slots are not limited.
- **Page** (`src/renderer/models/ModelsPage.tsx`). Reads the overview when it opens and applies each push; a read that started before a push is dropped. The Add provider button and the Add a self-hosted server card open the dialog and the wizard. Each provider card has a Remove button. The breadcrumb is "Settings / Models and agents".

## Where the code is

- `src/shared/workflow.ts`: the ids, the table, the functions, the stages, the event kinds and the human map.
- `src/shared/markdown-lite.ts`: the Markdown subset (`parseMarkdown`, `parseInline`), with no HTML output (D57).
- `src/shared/documents-pane.ts`: the pane's tabs, stage tab, tasks rows, changed lines, SPECS.md facts and fixed texts (D57).
- `src/main/workflow/feature-docs.ts`: `readFeatureDocs` and `createFeatureDocsWatcher` (D57).
- `src/main/workflow/feature-docs-calls.ts`: the documents pane's three handlers, the window's watch and the Story sources (D57).
- `src/renderer/workspace/DocumentsPane.tsx`, `MarkdownView.tsx`, `TasksRows.tsx`, `DocReader.tsx` and `DocumentsPane.css`: the pane, its preview, its tasks rows, the Open full dialog and its styles (D57).
- `src/shared/next-bar.ts`: the Next bar's derivation, its texts and `parseApprovePlanRequest` (D58).
- `src/main/workflow/plan-approve.ts`: `approvePlanFile`, the Approve plan write through the environment (D58). `setPlanStatus` is in `src/shared/spec-docs.ts`.
- `src/renderer/workspace/NextBar.tsx` and `NextBar.css`: the bar, its buttons, its alert line and the amber focus rule (D58).
- `src/shared/build-tasks.ts`: the Tasks panel's derivation, `buildTasksOf` and `buildTasksOfDocs` (p7-tasks-panel).
- `src/renderer/builds/BuildsPage.tsx` and `BuildsPage.css`: the Builds page, its view and its container (p7-tasks-panel).
- `src/renderer/workspace/TasksRows.tsx` and `TasksRows.css`: the Tasks panel's rows, the count, the progress bar and the All / Open switch, shared by the page and the Tasks tab (p7-tasks-panel).
- `tests/unit/next-bar.test.ts` and `plan-approve.test.ts`, the receipt cases in `chat-sessions.test.ts`, `session-store.test.ts` and `chat-runs.test.ts`, and `tests/e2e/next-bar.spec.ts`: the derivation, the write, the receipts, the runs and the bar in the built app (D58).
- `tests/unit/markdown-lite.test.ts`, `documents-pane.test.ts`, `feature-docs.test.ts`, `feature-docs-calls.test.ts`, `markdown-view-render.test.ts` and `tests/e2e/documents-pane.spec.ts`: the parser, the derivations, the reads and watch, the handlers, the render, and the pane in the built app.
- `src/shared/project-rules.ts`: the project rules, their defaults, `parseRules`, `checkRoundLimit` and `formatCommitMessage` (D40).
- `src/main/projects/store.ts`: the project store, its file, its load and set-aside, and its add, rename, rules and remove (D40).
- `src/main/projects/registry.ts`: the project registry, the watchers, the per-project handlers, `handlerFor` and `buildOptionsFor` (D40).
- `tests/unit/project-rules.test.ts`, `project-store.test.ts`, `project-registry.test.ts`: the rules, the store on temp folders, and the registry with two projects and the build options.
- `src/shared/spec-state.ts`: the state file's parser and serializer, the hash input, the approval values, the frontmatter status setter and the headings check.
- `src/main/workflow/spec-lock.ts`: the state file's reads and writes, the SPECS.md hash, `approvalOf`, `currentFeature` and `scanSpecFoldersWithLock`.
- `src/main/workflow/spec-watch.ts`: the lock watcher.
- `src/main/human/spec-handlers.ts`: the `approve-spec` and `edit-approved-spec` handlers.
- `tests/unit/spec-state.test.ts`, `spec-lock.test.ts`, `spec-watch.test.ts`, `spec-handlers.test.ts`, `host-context.test.ts`: the lock, the watcher, the handlers and the host's context.
- `src/shared/build-reports.ts`: the three report parsers (`parseImplementationReport`, `parseFindingsAnalysis`, `parseReview`).
- `src/shared/build-docs.ts`: `renderLedger` and `renderSummary`, and the turn caps the ledger states.
- `src/main/workflow/build-loop.ts`: `roundLimit`, `createBuildController` and the controller.
- `src/main/workflow/job-runner.ts`: `createInProcessJobRunner`, the gate check of each tool call and the turn caps.
- `tests/unit/build-reports.test.ts`, `build-docs.test.ts`, `job-runner.test.ts`, `build-loop.test.ts`: the parsers, the documents, the runner and the controller. `tests/support/scripted-provider.ts` replays the jobs' turns.
- `src/shared/chat-run.ts`, `src/main/chat/model.ts`, `src/main/chat/runs.ts`: the chat run's fixed texts and parsers, the dev fallback model (`resolveDevModel`), and the runs with Stop, the claim hook and `abortProject` (D52). The starts take their model from routing (D67).
- `src/main/models/routing.ts`, `host-guard.ts`, `stored-config.ts`, `state-call.ts` and `src/shared/self-hosted-only.ts`: each job's model at its start, the host guard of Self-hosted only, the saved config, the model state call and the fixed texts (D67).
- `tests/unit/chat-run.test.ts`, `chat-model.test.ts`, `chat-runs.test.ts`: the texts, the model causes and the runs with a scripted provider. `tests/e2e/planner-chat.spec.ts` runs the chat against `tests/support/fake-sse-server.ts` and the fixtures in `tests/fixtures/chat/`.
- `src/shared/chat-sessions.ts` (the card, step, answer and event parsers, `openCardOf`), `src/main/sessions/spec-locked.ts` (the spec-locked trigger), and the renderer's `src/renderer/workspace/Receipt.tsx`, `EventLine.tsx`, `ProgressSteps.tsx`, `QuestionCard.tsx` and `Picker.tsx` (D53). `tests/unit/chat-blocks-render.test.ts` renders them to static markup (its file is in `tsconfig.web.json`, not the Node program). `tests/unit/spec-locked-trigger.test.ts`, `chat-sessions-blocks.test.ts`, `chat-run-blocks.test.ts`, `loop-ask-user.test.ts`, `job-runner-ask.test.ts`, `host-ask-user.test.ts` and `tools-ask-user.test.ts` cover the rest. `tests/e2e/chat-blocks.spec.ts` runs six scenarios on the fake server, with `tests/fixtures/chat/list-files.sse`, `ask-choice.sse` and `ask-pick.sse`.
- `src/shared/spec-docs.ts`: the templates, the fill function, the layout and path helpers, and the four parsers.
- `src/shared/spec-detect.ts`: `detectFolder` and its types.
- `src/main/workflow/spec-folders.ts`: the scanner, `readSpecFolder`, `readSpecFolderAt` and `scanSpecFolders`.
- `tests/unit/workflow-machine.test.ts`: the parity with the plugin's config, and the legal events and transitions.
- `tests/unit/workflow-stages.test.ts`: the stage mapping, the labels and the `build-done` gate.
- `tests/unit/workflow-events.test.ts`: the event kinds, the human map and the module's imports.
- `tests/unit/spec-docs-templates.test.ts`, `spec-docs-paths.test.ts` and `spec-docs-parse.test.ts`: the templates and fill, the layout and paths, and the parsers.
- `tests/unit/spec-detect.test.ts`: a fixture for every branch of the precedence, and the purity scan of both shared document modules.
- `tests/unit/spec-folders.test.ts`: the temp-folder scans, the vendored plugin folder, and this repo's finished folders.
- `tests/fixtures/sdd-plugin/`: the templates and the `p3-state-machine` folder, copied from the plugin (see its README).
- `src/main/git/git.ts`: the git module, the only code that runs git (`runGit`, the fixed functions, `ignoredEntries` and `diffStat`, the changed files' line counts of p7-rounds-agents-issues).
- `src/shared/build-activity.ts`: the Build activity derivation (D62): the record types, `parseActivityRecord`, the line of each record and the four filters. `tests/unit/build-activity.test.ts` covers it; `activity-log-render.test.ts` and `activity-log-css.test.ts` cover the panel and its stylesheet.
- `src/main/activity/`: the recorder (`recorder.ts`) and the store (`store.ts`, the fourth app-data store). `tests/unit/activity-recorder.test.ts` and `activity-store.test.ts` cover them.
- `src/shared/build-main.ts`: the Builds page's main column derivation (`buildMainOf`), with its round, agent, issue and files parts. `tests/unit/build-main.test.ts` covers the derivation; `build-main-render.test.ts` and `build-main-css.test.ts` cover the components and the stylesheet.
- `src/main/env/`: the environment interface (`types.ts`), the local backend (`local.ts`), its network probes (`probes.ts`) and `environmentFor`, `localEnvironment` and `toolEnvironment` (`index.ts`). The WSL backend (`wsl.ts`) and its detection (`wsl-detect.ts`), D42. D41, [environments.md](environments.md).
- `tests/unit/env-wsl.test.ts`, `wsl-detect.test.ts`: the WSL backend on a fake transport, and the detection. `tests/support/fake-wsl-transport.ts` is the fake. `tests/live/wsl-walk.live.test.ts`: the headless walk on a WSL project, in `pnpm test:live`.
- `tests/unit/env-local.test.ts`, `env-boundary.test.ts`, `env-recording.test.ts`, and `tests/support/recording-env.ts`: the local backend on temp folders, the boundary scans, and the recording backend that shows each step goes through the interface.
- `src/main/workflow/ship.ts`: `approveResult`, `markDone`, the commit message, the Git state line and the allowed set.
- `src/main/human/ship-handlers.ts`: the `approve-result` and `mark-done` handlers.
- `tests/unit/git.test.ts`, `ship.test.ts`, `ship-handlers.test.ts`: the git functions and the ship steps on temp repos with local bare remotes, and the handlers.
- `tests/unit/git-boundary.test.ts`: the scans that keep git out of the agent side, and the no-git-tool check.
- `src/main/workflow/app-runner.ts`: `createAppJobRunner`, the app's runner factory (D39), with the live context and the rule-event log.
- `tests/unit/app-runner.test.ts`: every gate decision reaches the logger as its formatted line, and a change in the live supplier is seen by the next call.
- `tests/unit/headless-e2e.test.ts`: the headless walk, from planning to closed (see Headless run).
- `tests/unit/plugin-folder-states.test.ts`: the `p3-ship` plugin files (checked against recorded SHA-256 values) opened in each state the detector knows.
- `src/shared/stage-stepper.ts`: `stepperOf`, `STAGE_LINES`, `lockOf` and `LOCK_TEXTS` (D56, the header's stepper and lock).
- `src/renderer/workspace/StageStepper.tsx` and `HeaderChips.tsx`: the stepper's `ol` and the lock and ticket chips.
- `src/shared/project-overview.ts` (`ticketTextOf`): the ticket an overview keeps. `src/main/projects/overview.ts` (`factsOf`) fills it.
- `tests/unit/stage-stepper.test.ts`, `stage-stepper-render.test.ts`: the derivation for every row and the rendered markup. `overview-ticket.test.ts` and `tracker-issue-number.test.ts`: the ticket cleaning and `issueNumberFor`. `tests/unit/tracker-calls.test.ts`: the open-ticket call.
- `tests/e2e/stage-stepper.spec.ts`: the header on seeded spec folders, with the live updates and the screenshot.

## Extending this page

The build loop (`p3-build-loop`) and the ship step (`p3-ship`) are described above. The headless end-to-end test (`p3-headless-e2e`) adds tests and a fixture, not states or handlers. Each new state, event or handler goes on this page and into the table, with a decision in `decisions.md` when the table changes. The spec lock (D36) supplies the approval that `detectFolder` takes as an input.
