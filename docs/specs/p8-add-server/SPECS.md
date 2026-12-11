---
status: approved
ticket:
---

# p8-add-server: the Add a server wizard, Add provider and Remove

## Problem

Row 1 (p8-providers-overview, D64) built the models store and the Models page overview, but its Add provider button and Add a self-hosted server card are disabled placeholders. The user cannot add, test or remove a hosted provider or a self-hosted server from the app.

There is a second problem. The overview's snapshot sends every server's header values to the window, and a header can carry a token. Also, the store keeps a server's last check when its address changes.

This is Phase 8, row 2. Testing and assigning models (row 3), jobs using the store (row 4) and the backup switch-over (row 5) come later.

## Goals

- **G1: The Add a server wizard** (`Models2Add.dc.html`, `Models2Add.png`), a full-page wizard opened from the Add a self-hosted server card.
  - **Title row and steps.** The title "Add a self-hosted server" and its subtitle "Open-weight models on your own hardware or network.". The step pills are 1 Server type, 2 Connect, 3 Test and assign. Step 3 is drawn as a future step and cannot be reached in this build.
  - **Step 1, Server type.** One radio card per `SERVER_PRESETS` entry (D27), in its order, with its label and the design's detail line:
    - vLLM: "OpenAI-compatible · :8000"
    - Ollama: ":11434/v1"
    - LM Studio: ":1234"
    - llama.cpp server: ":8080"
    - TGI / SGLang: "OpenAI-compatible"
    - LiteLLM: "Gateway to many providers"
    - agentgateway: "Gateway for models and tools"
    - Other: "Any OpenAI- or Anthropic-format URL"

    Next goes to step 2.
  - **Step 2, Connect.**
    - **Name:** prefilled with the preset label.
    - **Server address:** prefilled with the preset's default, with the hint "Filled in from the <preset label> default. Change the host if needed."; empty and required when the preset has no default.
    - **Format:** a choice shown only for presets that offer two formats.
    - **API key (optional):** a password field, with the hint "Stored in your computer's keychain, never in project files."
    - **Extra headers (optional):** name and value rows, with add and remove.
    - **The private checkbox:** "Treat this server as private: projects set to "self-hosted only" may use it".
    - **The "Test the connection" section:** its text and a primary Test connection button.
    - **Next and Cancel.**
  - **Next** saves the server and returns to the overview. It is enabled once the form is valid, whether or not a test ran or passed. When the last test ran with the current field values, its result is saved as the server's last check; otherwise none is.
  - **Cancel** returns to the overview and saves nothing.
- **G2: Test connection runs in main (D65).**
  - **How it runs.** It builds the provider from the form and the key with `createProvider` (`src/agent/provider/factory.ts`, D27). It lists the models with `listServerModels` (`src/agent/probes/run.ts`) under a timeout.
  - **What it returns.** Either `{ ok: true, models: [{ id, contextWindow }] }` or `{ ok: false, reason }`, where the reason is one fixed plain text per failure kind (for example "The server could not be reached.", "The server did not answer in time.", "The server refused the key.", "The address did not answer as a model server.").
  - **The key** is held in memory for the call only.
  - **What stays out.** No result, refusal or log line holds the key, a header value or the address.
- **G3: The Add provider dialog** (not drawn in any design). A modal opened by the overview's Add provider button, like the D48 Add server dialog.
  - **The fields:** a vendor radio (Anthropic, OpenAI), a name (prefilled with the vendor name) and a required key (password field).
  - **Test connection** lists models from the vendor's official address, `https://api.anthropic.com` in the `anthropic` format or `https://api.openai.com/v1` in the `openai` format, as G2 describes.
  - **Save** stores the hosted provider, with the tested result as its last check under the same rule as G1. **Cancel** saves nothing.
- **G4: Remove.** Each provider card has a Remove button. It opens a confirm modal: "Remove <name>? Its key is deleted too, and any job that uses it is set to Not set." Confirming calls the store's `remove`, which drops the provider, its `provider-<id>` key and every assignment slot that names it.
- **G5: The calls.** `models.testConnection`, `models.addServer`, `models.addHosted` and `models.remove` are on the bridge (`src/shared/bridge.ts`, the preload and the `harness:` channels in `src/main/index.ts`).
  - **Sender check.** Each rejects a sender that is not the app window, with the fixed reason, as `models.overview` does.
  - **Save.** A save runs the store's `add` with the key apart from the fields, then `recordCheck` when a check is given.
  - **Refusals.** A refusal is the store's or the form's fixed reason.
  - **Refresh.** The overview refreshes through the existing `harness:models-changed` push.
  - **Smoke test.** The new bridge members are added to the expected keys in `tests/e2e/smoke.spec.ts`.
- **G6: Header values and keys stay in main.**
  - **The snapshot** that reaches the window (the overview call and the push) carries each server's header names only, never their values. It carries no key and no secret name.
  - **Values flow one way.** The wizard and the dialog send keys and header values in and never read them back. The fields are never prefilled from main.
  - **The overview derivation** reads the new snapshot type.
- **G7: Reserved headers are refused.** A header name that `validateHeaders` (D27) refuses, such as `Authorization`, is refused inline in the form with a fixed reason, and again in main before anything is saved or sent.
- **G8: The store clears a stale check.** The store's `update` sets `lastCheck` to null when a server's address, preset or format changes (row 1 follow-up). There is no UI for update in this build.
- **G9: Docs and D65.**
  - **D65** in `docs/decisions.md` covers: the wizard and dialog calls; Test connection in main with the key in memory only; the snapshot's header names only; and the hosted vendors' official addresses.
  - **The CHANGELOG** gets an entry under `## [Unreleased]`.
  - **Docs updated in the same change:**
    - `CLAUDE.md` (the Models part of item 5);
    - `docs/workflow-engine.md` (the Models section);
    - `docs/design-notes.md` (Models and agents "built so far", and the kept differences, the undrawn dialog and Remove);
    - `docs/phases/phase-08-progress.md` (follow-ups: row 1's header-value and last-check items settled).

    Also `README.md`, `docs/PRD.md`, `docs/workflow.md` and the phase doc where they are stale.

## Non-goals

- Wizard step 3 (Test and assign) and the chat, tool-use and edit-and-run probes: row 3, `p8-test-and-assign`.
- Editing a provider from the UI; a wrong one is removed and added again.
- Using the store's providers for the planner chat or build jobs (row 4), self-hosted-only enforcement (row 4) and the backup switch-over (row 5).
- The agent-process `run-probes` and `probe-result` protocol messages.
- Reaching the real Anthropic or OpenAI API in any test.

## Acceptance criteria

- **AC1:** The shared form rules (`src/shared/add-server.ts`, pure) are unit-tested. They give:
  - the eight step-1 cards with the G1 detail lines, in `SERVER_PRESETS` order;
  - the step-2 prefill (name, address and hint) per preset;
  - the format choice only for two-format presets;
  - the form checks with fixed reasons (name, address required without a default, address rule, a reserved header such as `Authorization`, an empty header name);
  - whether a test result matches the current field values;
  - the fixed Test connection texts per failure kind;
  - the vendor defaults for Add provider.
- **AC2:** The main calls are unit-tested with an injected fake fetch.
  - Each rejects a sender that is not the app window.
  - `testConnection` returns the listed models, or the fixed text for a refused key, an unreachable address and a timeout.
  - A failure whose error text holds the key, a header value or the address yields a result and log lines that hold none of them.
  - `addServer` and `addHosted` save the key only to the secret store as `provider-<id>` and record the given check.
  - `remove` drops the provider and its key.
  - No call result carries a key.
- **AC3:** The snapshot from `models.overview` and from the `harness:models-changed` push carries header names and no header value, key or secret name. This is shown by a unit test with a stored server whose header value and key are distinctive strings.
- **AC4:** The store's `update` clears `lastCheck` when a server's address, preset or format changes, and keeps it when only the name or private flag changes (unit test).
- **AC5:** The e2e `tests/e2e/models.spec.ts` covers:
  - **The wizard flow.** It runs against a local fake model server serving `/v1/models` that is started and closed by the test. From the overview, the user opens the wizard, picks vLLM, sets the address to the fake server, runs Test connection and sees the listed model ids, then clicks Next. The overview shows the new card online with its model count, and the key typed in the form is not in `models.json`.
  - **A reserved header.** An `Authorization` header shows the refusal and is not saved.
  - **Remove.** Remove with the modal's confirm takes the card away.
  - **Add provider.** The dialog opens with the vendor radio, name and key fields. Its Test connection and save are covered by AC2's unit tests, not against the real vendors.
- **AC6:** `tests/e2e/smoke.spec.ts` lists the new bridge members, and the smoke and models e2e specs are run locally in the build (pre-approved for Phase 8) and pass. CI passes on every job.
- **AC7:** The wizard's step 1 and step 2 at 1440 by 900 match `Models2Add.png` and the values of `Models2Add.dc.html`, or each kept difference is recorded in design-notes. They use:
  - dark theme tokens only;
  - real `button`, `input` and `label` elements;
  - the key and header-value fields never prefilled from main.
- **AC8:** The G9 docs are updated: D65, the CHANGELOG under `## [Unreleased]`, `CLAUDE.md`, `docs/workflow-engine.md`, `docs/design-notes.md` and the progress file's follow-ups. Each other named doc is updated or confirmed not stale in `changes.md`. `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test` pass.

## Open questions

(none)
