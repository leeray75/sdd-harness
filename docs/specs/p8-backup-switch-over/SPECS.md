---
status: approved
ticket:
---

# p8-backup-switch-over: a failing model hands its job to the backup, and the app says so

## Problem

"Who does what" keeps a backup model for each job (D64), but nothing uses it: routing (D67) reads only the main model. When a provider fails, the planner's reply ends with an error, and a build ends as failed, even with a working backup saved.

The app also does not show that a provider is offline. The design asks for a red agent card, a red Models button and a line in the activity log (`docs/design-notes.md`, section 9). The Models button itself is not built.

This is row 5, the last row of Phase 8 (F6). It also closes the phase's "three screens match their designs" item.

## Goals

- **G1: Routing resolves the backup too.** A saved route from `src/main/models/routing.ts` also carries the job's backup: its adapter, its model name and its provider id, or null.
  - **The backup follows the main model's rules:** a saved provider, a readable key, a config the factory accepts and, under Self-hosted only, a server marked private, built with the host guard.
  - **The backup is null** when it is not set, when it names the same provider and model as the main one, or when any of those rules fails. The job still starts.
  - **The main model's refusals stay as D67 has them.** A main model that routing refuses at the start is not replaced by the backup. The dev fallback has no backup.
- **G2: The switch.** A new module, `src/main/models/failover.ts`, wraps the main adapter and the backup in one `Provider`. It uses the wrapped model's own name for each request.
  - **What each failure kind does on the main model** (`ProviderErrorKind`):

    | Kind                                | Does                                                                                       |
    | ----------------------------------- | ------------------------------------------------------------------------------------------ |
    | `network`, `server`, `rate-limit`   | Waits 2 seconds, retries once, then switches if it fails with any of these kinds or `auth` |
    | `auth`                              | Switches at once, with no retry                                                            |
    | `bad-request`, `unknown`, `aborted` | Ends the request with that error, as today                                                 |

  - **A request the host guard blocked** is not retried and does not switch. It ends with its error, as today.
  - **It stays switched** for the life of the wrapper: the rest of one build for the writer or the reviewer (each on its own), change rounds included, or the rest of one chat reply. The next start tries the main model first.
  - **With no backup,** the retry still happens, then the request ends with the error, as today.
  - **On the backup,** a `network`, `server` or `rate-limit` failure gets the same one retry. Any failure left after that ends the request with the backup's error. There is no third model.
  - **Stop** during the 2-second wait ends the run at once as `aborted`. The wait is injected, so tests do not sleep.

- **G3: A reply that breaks off is started again.** A new stream event, `restart`, is sent before a retry or a switch when part of the reply has already arrived.
  - **The loop** (`src/agent/loop.ts`) drops that reply's text, tool calls and usage, and keeps the earlier replies of the run. Tool calls run only after a whole reply, so none runs twice.
  - **The runner, the chat run and the window** drop the same text: a chat run event `restart` carries the text to keep, and the window shows that text.
  - **The saved reply** never holds the dropped part.
- **G4: The offline record.** A new module, `src/main/models/health.ts`, keeps which providers are offline, in memory only.
  - **A provider becomes offline** when a job's request to it still fails with `network` or `server` after the retry. `rate-limit` and `auth` do not make it offline.
  - **It is cleared** by a request to it that works (a job's, or Test models' listing or tests on the saved provider), by an edit or removal of the provider, and by an app restart.
  - **A change is pushed** to the window through the existing models change push.
  - **It does not stop a start.** A job whose main model is offline still tries it first.
- **G5: Saying so.** The fixed texts, with `<main>` and `<backup>` as the two model names:
  - **The build's activity log** gets an app event, `model-switched`, with the job, both names and the cause. Its line starts with the job word the log already uses: "writer switched to the backup model `<backup>`: `<main>` `<cause>`".
  - **The causes:** "can't be reached" (`network`), "had a server error" (`server`), "is too busy" (`rate-limit`), "refused the key" (`auth`). The cause is the last failure on the main model.
  - **The chat** saves the switch with the reply, as an optional field of the assistant message, and shows it as an event line above that reply: "Switched to the backup model `<backup>`: `<main>` `<cause>`". It shows live during the reply, and after a reload. An older session file still reads.
  - **The ledger and the build report** name the model in use as "`<backup>` (backup for `<main>`)" from the switch on, and the parser reads it back whole.
  - **What a text may hold:** fixed words and the two model names, checked as plain text and bounded in length. Never an address, a header, a key or a server's own text.
- **G6: The offline state in the window.** The model state call gives each job's row an `offline` flag, for its main model's provider. Red uses the red tokens, and the red state always shows its word too.
  - **The agent card** on the Builds page ("Who is working") turns red, with an "offline" chip, while the build is not done and that job's main model is offline. It shows the model in use from the ledger.
  - **The Models button** (G7) turns red.
  - **The provider card** in Models and agents shows the red "not reachable" chip while the provider is offline, whatever its last check says. The connected count leaves it out. The stored last check is not changed.
- **G7: The Models button.** The Workspace header's title row ends with the design's button, drawn from `Main.dc.html`.
  - **Its text:** "Models: `<planner's model>`", plus " + N more" for the other different models of the writer and the reviewer. With no planner model it is the first job's model that has one, and with none at all it is "Models: not set".
  - **Offline:** when any of the three jobs' main models is offline, the dot and the button turn red and the text ends with " · offline". The accessible name says which jobs are offline.
  - **A click** opens Models and agents. It has no list and no picker, so it has no arrow.
  - **It shows** whenever a project is selected, and follows the model state live.
- **G8: The three screens against their designs.** Providers, Add a server and Test and assign are compared at 1440 by 900 with `Providers.png`, `Models2Add.png` and `Models3Test.png`. A drift that is not already a kept difference is fixed when it is a small style or text change, and otherwise listed as a kept difference in `docs/design-notes.md`.
- **G9: Docs and D68.** D68 in `docs/decisions.md` records G1 to G7: the failure table, how long a switch lasts, the `restart` event, the in-memory offline record, and the texts. Also:
  - `CHANGELOG.md` under `## [Unreleased]`;
  - `CLAUDE.md`'s Models part;
  - `docs/PRD.md` F6, "built so far";
  - `docs/workflow-engine.md`, the Models, Chat sessions and Build view parts;
  - `docs/design-notes.md`: the Provider offline row, the Models button lines that say it comes later, and G8's result;
  - `docs/phases/phase-08-models-agents-ui.md` and the follow-ups in `docs/phases/phase-08-progress.md`.

## Non-goals

- Changing a model from the Workspace, and the Custom model policy.
- Checking servers in the background.
- A backup for Reads big files, or for the dev model.
- A new time limit for a server that accepts a request and never answers.
- Refusing a reviewer whose backup is the writer's model. It stays allowed, as today.
- Any change to the format of `models.json`.

## Acceptance criteria

- **AC1:** Routing unit tests cover G1: a usable backup is returned for each of the three jobs; it is null when unset, the same as the main model, removed, with an unreadable key, or refused by the factory; under Self-hosted only a backup that is not on a private server is null and its adapter is never built; a refused main model is still refused; the dev fallback has no backup.
- **AC2:** Failover unit tests cover every row of G2's table, with the injected wait: one retry, then the switch; the model name each request uses; staying switched; no backup; a failing backup; a blocked request; and Stop during the wait.
- **AC3:** Loop, runner and chat-run unit tests cover G3: after a reply breaks off half way, the result, the live text and the saved reply hold only the new reply and the earlier ones, and no tool call runs twice.
- **AC4:** The offline record is unit-tested for each way it is set and cleared in G4, for the kinds that do not set it, and for the push on a change only.
- **AC5:** The activity log, the chat line and the ledger are unit-tested for G5: the texts for all four causes, reading them back, refusing a bad record, and reading a session file and a ledger from before this work.
- **AC6:** The no-leak test is extended. In a Self-hosted only project, with the main private server failing and a hosted backup saved, no request leaves the private servers. With a second private server as the backup, the job finishes on it.
- **AC7:** Render and derivation unit tests cover G6 and G7: the agent card, the Models button (one model, several, none, offline) and the provider card, each red state with its word. The colours are dark theme tokens only, and the button meets WCAG 2.2 AA (a real `button`, a name, a visible focus).
- **AC8:** An e2e with two fake servers on 127.0.0.1, closed in `finally`:
  - the main one fails and the backup answers: the planner's reply arrives, the chat shows the switch line, and the Models button is red and opens Models and agents;
  - the main one breaks off half way: the reply shows no text from the broken part;
  - the main one works again: the next reply comes from it, and the red state is gone.

  The smoke e2e, the models e2e and the workspace e2e also pass. The local runs are reported.

- **AC9:** A build-level test drives a whole build with a writer whose main model fails part way. The build finishes on the backup, the activity log has the line, and the ledger names the backup in use. The reviewer stays on its own main model.
- **AC10:** G8's comparison is done, and `docs/design-notes.md` has its result for each of the three screens.
- **AC11:** D68 is in `docs/decisions.md`, `CHANGELOG.md` has its entry under `## [Unreleased]`, and every doc in G9 is updated in the same change.
- **AC12:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass.

## Open questions

- None. Settled in the plan (2026-12-12): retry once, then switch; stay on the backup until the job ends; a simple Models button with no picker; a saved line in the chat.
