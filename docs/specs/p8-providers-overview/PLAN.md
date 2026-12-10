# Plan: The Models page overview and the providers store (p8-providers-overview)

Ticket: (none, vibe planning)
Status: approved
Date: 2026-12-10

## Objective

This is Phase 8, row 1 (F6). The Models and agents page is a placeholder today, and the app keeps no providers, servers or job assignments anywhere: every job uses the dev spike model (D52).

This work adds the store that the rest of the phase builds on, and the page's overview from `Providers.dc.html`:

- **The models store:** hosted providers and self-hosted servers, each one's last saved check, and "Who does what" (a model and a backup per job), in app data, with keys only in the secret store.
- **The overview:** the provider cards, the Who does what table with its notes and warnings, and the read-only "What each agent can do" table.

Nothing in this row adds, tests or assigns a model from the UI (rows 2 and 3), and no job uses the store yet (row 4).

## Scope

- **In:**
  - **The models store** (`src/main/models/store.ts`, new decision D64). One JSON file in app data, `models.json`: `{ "version": 1, "providers": [...], "assignments": {...} }`, written whole through the one atomic writer (`writeFileAtomic`), reading and writing through the local environment's files part as the saved SSH servers do (D48), so it imports no `node:fs`.
    - **A provider** has an `id` (UUID), a `kind` (`hosted` or `server`), a `name`, a wire `format` (`openai` or `anthropic`) and `hasKey`. A hosted one has a `vendor` (`anthropic` or `openai`). A server has a `preset` (an id of `SERVER_PRESETS`, D27), an `address`, extra `headers` (a record checked by the D27 headers rule) and `private` (may be used by "self-hosted only" projects).
    - **The last check** (`lastCheck`): `{ at, ok, models: [{ id, contextWindow }] }` or null. Written by row 2's Test connection; this row only reads it and exposes the write.
    - **Assignments:** for each job (`planner`, `writer`, `reviewer`, `reader`), `{ model, backup }`, each a `{ provider, model }` reference or null.
    - **Keys:** never in the file. A provider's key lives in the secret store (D25) as `provider-<id>`. `add` and `update` take the key apart from the fields, and `remove` drops the key and clears every assignment that names the provider.
    - **Corrupt file:** a file that cannot be read, is not JSON, has another version or holds an invalid entry is renamed aside (`models.json.corrupt-<timestamp>`) with one log line giving a reason code, and the store starts empty, as the server and project stores do.
    - **Writes:** one at a time; a failed save leaves the store and the secrets as they were; refusals are fixed text that never echo the input.
  - **The overview derivation** (`src/shared/models-overview.ts`, pure, no Node, Electron or DOM import):
    - **Provider cards:** name; status chip from the last check: `connected` (hosted, ok), `online` (server, ok), `not reachable` (a failed check, red), `not checked` (none, muted); the address for a server; and the facts line: a hosted provider "`N` models · API key", a server "`<preset label>` · `N` models · self-hosted", or "· this computer" when the address's host is `localhost`, `127.0.0.1` or `[::1]`. The heading's count "`N` connected" counts providers whose last check is ok. A provider with no check shows no model count.
    - **Who does what:** one row per job, in the design's order (Plans and chats, Writes code, Reviews code, Reads big files), with the model, the backup ("If it fails") and one note. A model reads as its id, with " · `<server name>`" for a server's model. An empty cell reads "Not set". The note is the first warning that applies (amber), otherwise the job's fixed note:
      - warnings: "Choose a model" (no model); "Its provider was removed" (the reference names a provider the store does not hold; a model id missing from the last check's list is not flagged in this row); "Must differ from the writer" (the reviewer's model equals the writer's); "Backup is the same model"; "Choose a backup" (a model with no backup); "`N`k context: big files may not fit" (the reader's model's saved context window is under 64,000 tokens);
      - fixed notes: planner "Needs long context and tools", writer "Needs tools to edit and run tests", reviewer "Must differ from the writer", reader "Reads files and tickets for the other jobs".
    - **What each agent can do:** the design's seven rows, derived from `BASE_TOOLS` (`src/shared/jobs.ts`) for each job's ✓ or —, with the qualifier texts as one fixed table in the same module: "until you approve" (planner, write the plan and spec), "after spec approval" (writer, edit source files), "tests and build only" (writer) and "tests only" (reviewer) for run commands, "the app does it after you approve" for commit and push, and "only you" for approve, close and change rules. A unit test fails if `BASE_TOOLS` and the table disagree.
  - **IPC:** a read call `harness:models-overview` and a push `harness:models-changed` after each store write, with the sender check of D46. The payload is the derivation's input with every key left out: `hasKey` is the only key fact that crosses.
  - **The Models page** (`src/renderer/models/ModelsPage.tsx` and its CSS), in place of the placeholder: the title "Models and agents", the subtitle, the "Add provider" button, a tab row with "Models and providers" alone, the Providers section with the cards and the "Add a self-hosted server" card, Who does what, and What each agent can do. Real `button` and `table` elements, design tokens only. The title bar reads "Settings / Models and agents".
    - **The add controls** are drawn as in the design and disabled, each with the plain reason "Adding providers comes in a later version." shown as its description (the D46 pattern). Row 2 enables them.
    - **Empty states:** no providers shows the cards row with the Add a self-hosted server card alone and "0 connected"; Who does what shows "Not set" and the warnings.
  - **Checks:** unit tests for the store and the derivation; an e2e (`tests/e2e/models.spec.ts`) that seeds `models.json` through `HARNESS_USER_DATA` and checks the page, the push after a change, and that no key text reaches the page; a 1440 by 900 capture compared with `Providers.png`, with the kept differences in design-notes §7.
  - **Docs:** a CHANGELOG entry under `## [Unreleased]`; D64 in `docs/decisions.md`; design-notes §7 "Models and agents (page 3)" (built so far, kept differences); `docs/workflow-engine.md` (a "Models" part naming the store, the derivation, the calls and the page); `CLAUDE.md` (the read list, and the app-data stores in the env-boundary rule if it changes); `README.md`, `docs/PRD.md` and `docs/workflow.md` where stale; the phase doc and the progress file's follow-ups.
- **Out:**
  - the Add a server wizard and the Add provider dialog, Test connection, and enabling the add controls (p8-add-server);
  - the probes, good-for labels and choosing models for jobs (p8-test-and-assign);
  - jobs using the assignments, the No providers banner reading the store, per-project override and self-hosted-only enforcement (p8-routing-and-self-hosted-only);
  - a live status check, the offline state and the backup switch-over (p8-backup-switch-over);
  - the design's other five tabs, the "key expires in N days" chip (the app has no expiry data), the models' display names (the design's "Claude Sonnet 5.5"; the app shows the model id), and usage and cost (phase 9).

## Decisions

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| Subtask split for the phase | Five rows, this one first with the store (phase start) | The phase doc's four rows |
| Card status and model count before any check exists | From the last saved check in the store; "not checked" when there is none; no network call when the page opens | A live listing each time the page opens |
| Add provider and the Add a self-hosted server card | Drawn and disabled with a plain reason (D46 pattern); row 2 enables them | Left out until row 2 |
| The design's six tabs | A tab row with "Models and providers" alone; kept difference | All six with five disabled; no tab row |
| The reader's small-context note | "`N`k context: big files may not fit" under 64k, since the reader does not split files; kept difference from the design's wording | No context warning |
| Slug, repository and branch | `p8-providers-overview` in this repository, from `main`, on `feature/p8-providers-overview` (conventional) | none |
| Where the store lives and its format | App data, `models.json`, version 1, keys in the secret store as `provider-<id>` (D7, D25, the D48 pattern); recorded as D64 | A file per provider; the key in the file under `safeStorage` (keys belong in the one secret store) |

## Approach

1. **The derivation first** (`src/shared/models-overview.ts`): the types the store and the renderer share (provider, check, assignment references), the card facts, the Who does what rows and the tools table, with unit tests in `tests/unit/`.
2. **The store** (`src/main/models/store.ts`): load, list, assignments, `add`, `update`, `remove`, `recordCheck`, `setAssignment`, following `src/main/projects/servers.ts` (atomic writer, local environment files, corrupt file set aside, one write at a time, secrets in `SecretStore`). Unit tests with a temp folder and a fake secret store.
3. **The calls** in `src/main/index.ts` and `src/shared/bridge.ts`: the read call, the push after each write, the sender check, and the preload bridge, in the `projects-list` / `projects-changed` pattern. A unit test that the payload holds no key.
4. **The page** (`src/renderer/models/`) and its wiring in `App.tsx` (the breadcrumb, the page in place of `PlaceholderPage`).
5. **The e2e and the capture**, then the docs.

Constraints: the env boundary (`tests/unit/env-boundary.test.ts`): the store reads through the local environment, so no new `node:fs` import under `src/main/`. Keys pass the D25 redactor; the store never logs a name, an address, a header or a key.

## Verified assumptions

| Assumption | Evidence |
| --- | --- |
| No store of providers or assignments exists; jobs use the dev spike model | `src/main/chat/model.ts` (`resolveChatModel`), `src/main/workflow/build-calls.ts:289` (`models: { writer: model.model, reviewer: model.model }`) |
| The Models page is a placeholder | `src/renderer/App.tsx:166` (`<PlaceholderPage title="Models and agents" />`), breadcrumb `models: ['Models']` at `App.tsx:26` |
| The saved SSH servers are the store pattern: one JSON file in app data, atomic writer, local environment files, secrets by name, corrupt file set aside | `src/main/projects/servers.ts` header and `SERVERS_FILE_NAME` |
| The preset table with labels is shared data | `src/shared/server-presets.ts` (`SERVER_PRESETS`, `getServerPreset`, labels vLLM, Ollama, LM Studio, llama.cpp server, TGI / SGLang, LiteLLM, agentgateway, Other) |
| The tools table's ✓ and — follow `BASE_TOOLS`, and the qualifiers match the policy | `src/shared/jobs.ts` `BASE_TOOLS`; `src/main/policy/command-allowlist.ts:11` (`REVIEWER_TESTS_ONLY`), the writer may run test and build forms (`command-allowlist.ts:48`) |
| The read call and push pattern exists | `src/shared/bridge.ts:170` (`projectsList`), `:219` (`projectsChanged`); D46 |
| The probes give the context window a check can save | `ModelInfo { id, contextWindow }` in `src/agent/provider/types.ts` (D28) |
| The e2e can seed app data | `HARNESS_USER_DATA` (D46, CLAUDE.md) |

## Risks

- **The derivation's notes are guesses until rows 3 and 4.** The fixed notes and warnings may need new texts once probes and routing land; they live in one table so a later row changes them in one place.
- **An unused write API.** `add`, `update`, `recordCheck` and `setAssignment` have no UI caller until rows 2 and 3; the unit tests cover them so rows 2 and 3 start from a tested store.
- **Model ids are long.** Ids such as `qwen3.8-flash-next-nothink` may wrap in the table; the e2e capture at 1440 by 900 shows it early.

## Open questions

- (none)
