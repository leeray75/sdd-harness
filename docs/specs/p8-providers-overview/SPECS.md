---
status: approved
ticket:
---

# p8-providers-overview: the models store and the Models page overview

## Problem

F6 asks for a Models and agents page where the user connects hosted and self-hosted models, chooses who does what with a backup per job, and sees what each agent may do. Today that page is a placeholder (`src/renderer/App.tsx`, `PlaceholderPage`), and the app keeps no providers, servers or job assignments anywhere: the planner chat and the build jobs all use the dev spike model (`resolveChatModel`, D52).

This is Phase 8, row 1. It adds the store the rest of the phase builds on, and the page's overview from `Providers.dc.html`. Adding, testing and assigning models from the UI (rows 2 and 3) and jobs using the store (row 4) come later.

## Goals

- **G1 The models store (D64).** `src/main/models/store.ts` keeps one JSON file in app data, `models.json`:
  - **Format:** `{ "version": 1, "providers": [...], "assignments": {...} }`, saved whole through `writeFileAtomic` after each write, read and written through the local environment's files part, as the saved SSH servers are (`src/main/projects/servers.ts`, D48). No new `node:fs`, `node:fs/promises` or `node:child_process` import under `src/main/`.
  - **A provider:** `id` (UUID, set by the store), `kind` (`hosted` or `server`), `name` (trimmed, 1 to 100 characters), `format` (`openai` or `anthropic`), `hasKey` (boolean), and `lastCheck`.
    - **Hosted:** `vendor` (`anthropic` or `openai`); `format` follows the vendor.
    - **Server:** `preset` (an id of `SERVER_PRESETS`, D27), `address` (checked by the D27 address rule: `http` or `https`, no user name or password; empty only where the preset has a default, which is then stored), `format` (one the preset offers), `headers` (a record checked by the D27 headers rule) and `private` (boolean: "self-hosted only" projects may use it, row 4).
  - **The last check:** `lastCheck` is `{ at: <ISO time>, ok: boolean, models: [{ id: string, contextWindow: number | null }] }` or null. `models` is empty when `ok` is false.
  - **Assignments:** one entry for each job (`planner`, `writer`, `reviewer`, `reader`): `{ model, backup }`, each a `{ provider: <provider id>, model: <model id> }` reference or null. A missing job reads as both null.
  - **Keys:** never in the file. A provider's key lives in the secret store (D25) under `provider-<id>`. `add` and `update` take the key as a separate argument and save it before the file; `hasKey` records whether one is stored. An empty key on `update` keeps the stored one; `update` with `clearKey` drops it.
  - **The API:** `load()`, `list()`, `get(id)`, `assignments()`, `add(input, key?)`, `update(id, changes, key?)`, `remove(id)`, `recordCheck(id, check)` and `setAssignment(job, slot, ref)`. `remove` drops the provider's key and sets to null every assignment slot that names it. `setAssignment` refuses a reference to a provider the store does not hold.
  - **Rules:** writes run one at a time; a failed save leaves the store and the secret store as they were; a refusal is one fixed reason text that never echoes the input; the store never logs a name, an address, a header, a model id or a key.
  - **A bad file:** one that cannot be read, is not JSON, has another version or holds an invalid provider or assignment is renamed aside as `models.json.corrupt-<timestamp>` with one log line that gives a reason code only, and the store starts empty. A missing file is an empty store with no log line.
  - **A change callback:** the store calls `onChange()` after each successful write.
- **G2 The overview derivation.** `src/shared/models-overview.ts` is pure (no Node, Electron or DOM import) and holds the types the store, main and the renderer share. From the providers and the assignments it derives:
  - **Provider cards,** in the store's order: the name; the status chip; the address for a server; and the facts line.
    - **Status:** `connected` for a hosted provider whose last check is ok, `online` for a server whose last check is ok, `not reachable` (red) for a failed check, and `not checked` (muted) with no check.
    - **Facts line:** hosted, "`N` models · API key" (or "`N` models · no key" when `hasKey` is false); server, "`<preset label>` · `N` models · self-hosted", where "self-hosted" reads "this computer" when the address's host is `localhost`, `127.0.0.1` or `[::1]`. With no check, the model count is left out ("API key", "`<preset label>` · self-hosted"). "1 model" is singular.
    - **The heading's count:** "`N` connected", the providers whose last check is ok.
  - **Who does what,** one row per job in this order: Plans and chats (`planner`), Writes code (`writer`), Reviews code (`reviewer`), Reads big files (`reader`). Each row has the model, the backup and one note.
    - **A model's label** is its model id, followed by " · `<provider name>`" when the provider is a server. A null slot reads "Not set". A reference to a provider the store does not hold reads its model id followed by " · removed provider".
    - **The note** is the first warning that applies, shown amber, in this order: "Choose a model" (no model); "Its provider was removed" (the model's or the backup's provider is not in the store); "Must differ from the writer" (reviewer only, when its model equals the writer's model); "Backup is the same model" (the backup equals the model); "Choose a backup" (a model with no backup); "`N`k context: big files may not fit" (reader only, when the model's context window from its provider's last check is known and under 64,000 tokens, `N` = the window divided by 1,000, rounded down).
    - **Otherwise the job's fixed note:** planner "Needs long context and tools"; writer "Needs tools to edit and run tests"; reviewer "Must differ from the writer"; reader "Reads files and tickets for the other jobs".
  - **What each agent can do:** seven rows and four job columns (Plans, Writes code, Reviews, Reads big files), each cell a ✓, a — or a qualifier text:
    - Read project files: from `read_file` in `BASE_TOOLS`;
    - Write the plan and spec: planner "until you approve", others —;
    - Edit source files: writer "after spec approval", others —;
    - Run commands: writer "tests and build only", reviewer "tests only", others —;
    - Read Jira, docs and web pages: from `read_ticket` in `BASE_TOOLS`;
    - Commit and push: reader column "the app does it after you approve", others — (as the design draws it);
    - Approve, close, change rules: planner column "only you", others — (as the design draws it).
    The qualifier texts are one fixed table in the module. A cell with a qualifier stands for a tool in that job's `BASE_TOOLS` (`write_file` or `edit_file`, `run_command`), and a unit test fails when `BASE_TOOLS` and the table disagree.
- **G3 The calls.** `harness:models-overview` (read) returns `{ providers, assignments }` with the providers' `lastCheck`, `hasKey` and server fields; `harness:models-changed` is pushed to the window after each store write with the same payload. Both follow the projects pattern (D46): the read call checks the sender as the human-only channel does. No key, and no secret store name, crosses to the renderer.
- **G4 The Models page.** `src/renderer/models/ModelsPage.tsx` (with its CSS) replaces the placeholder:
  - the title "Models and agents" and the subtitle "Connect hosted or self-hosted models, choose who does what, and see what each agent is allowed to do.";
  - the "Add provider" button and the "Add a self-hosted server" card, drawn as in the design and disabled, each described by the plain reason "Adding providers comes in a later version." (D46 pattern);
  - a tab row with "Models and providers" alone, as the current tab;
  - **Providers** with its count, the cards and the Add a self-hosted server card;
  - **Who does what** with "projects can override this", as a `table`;
  - **What each agent can do** with "built into the app; a project can remove tools, never add them", as a `table`.
  - Design tokens only (no ad-hoc hex), real `button` and `table` elements, WCAG 2.2 AA; status is never color alone (the chip has its words).
  - The page reads the overview when it opens and updates on each `models-changed` push.
  - The title bar reads "Settings / Models and agents" on this page.
- **G5 The design check.** At 1440 by 900 the page matches `Providers.dc.html` (exact values) and `Providers.png`. The kept differences are listed in design-notes §7: the single tab, the disabled add controls with their reason, model ids instead of display names, the reader's note wording, no "key expires" chip, and the "not checked" state.
- **G6 Docs.**
  - `CHANGELOG.md`: an entry under `## [Unreleased]`.
  - `docs/decisions.md`: D64, the models store (format, location, keys by name, corrupt file, change callback), with the alternatives not taken.
  - `docs/design-notes.md` §7 "Models and agents (page 3)": what is built, and the kept differences.
  - `docs/workflow-engine.md`: a "Models" part naming the store, the derivation, the two calls and the page.
  - `CLAUDE.md`: the read list names the new part; the env-boundary rule's list of app-data stores names the models store if the rule's wording needs it.
  - `README.md`, `docs/PRD.md`, `docs/workflow.md`: updated where this work makes them stale.
  - `docs/phases/phase-08-models-agents-ui.md` and `docs/phases/phase-08-progress.md`: follow-ups the build finds.

## Non-goals

- The Add a server wizard, the Add provider dialog, Test connection and enabling the add controls (`p8-add-server`).
- The probes, good-for labels and choosing models for jobs from the UI (`p8-test-and-assign`).
- Jobs using the assignments, the No providers banner reading the store, the per-project override and "self-hosted only" enforcement (`p8-routing-and-self-hosted-only`).
- A live status check, the offline state and the backup switch-over (`p8-backup-switch-over`).
- The design's other five tabs, the "key expires in N days" chip, models' display names, and usage and cost (phase 9).

## Acceptance criteria

- **AC1 The store.** Unit tests show: a round trip of hosted and server providers and all four assignments; a missing file is empty with no log; a bad file (unreadable, not JSON, another version, an invalid provider, an invalid assignment) is renamed aside with one reason-code log line and the store starts empty; `add` and `update` refuse invalid input with a fixed reason that does not contain the input; `remove` drops the key and clears every slot naming the provider; `setAssignment` refuses an unknown provider; a failed save leaves the store and the secret store unchanged; `onChange` runs after each successful write only.
- **AC2 Keys stay out (PRD F6).** A unit test writes a provider with a key and shows: the key is in the secret store under `provider-<id>`; the saved `models.json` text contains neither the key nor the secret name; the `harness:models-overview` payload and the push payload contain neither; no log line written by the store contains the key. The env-boundary test passes with no new `node:fs` or `node:child_process` import.
- **AC3 The derivation.** Unit tests of `models-overview.ts` cover every status chip, both facts lines with and without a check, "this computer" for each local host, the singular "1 model", the connected count, each Who does what warning in its order and each fixed note, the removed-provider label, the 64k boundary (63,999 warns, 64,000 does not, unknown does not), and the tools table's cells, including a test that fails when `BASE_TOOLS` and the qualifier table disagree.
- **AC4 The page.** An e2e (`tests/e2e/models.spec.ts`) seeds `models.json` and a stored key through `HARNESS_USER_DATA` and shows: the page from the rail with the title bar "Settings / Models and agents"; the cards with their chips and facts; the Who does what rows with their notes; the tools table; the add controls present and disabled with their reason; and no key text anywhere in the page. This row has no UI path that writes the store, so the push is covered by unit tests instead: the calls module pushes the new payload after each store write, and the page applies a pushed payload (a test of the page's update function, or of the bridge listener the page uses).
- **AC5 The design.** The page captured at 1440 by 900 is compared with `Providers.png` and the values of `Providers.dc.html`; the kept differences are listed in design-notes §7 as G5 names them.
- **AC6 Docs.** The G6 docs are updated in the build on the feature branch: the CHANGELOG entry, D64, design-notes §7, `docs/workflow-engine.md`, `CLAUDE.md`, and `README.md`, `docs/PRD.md`, `docs/workflow.md`, the phase doc and the progress file where stale.
- **AC7 Checks.** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass. The e2e runs on CI on Windows, macOS and Linux; a local e2e run happens only after asking the user (`NEEDS-E2E`).

## Open questions

- (none)
