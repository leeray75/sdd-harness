# Plan: The Add a server wizard and Add provider (p8-add-server)

Ticket: (none, vibe planning)
Status: approved
Date: 2026-12-10

## Objective

This is Phase 8, row 2 (F6). Row 1 built the models store (D64) and the overview. Today the overview's Add provider button and Add a self-hosted server card are disabled, so nothing can be added from the app.

This work makes both of them work:

- **The Add a server wizard** (`Models2Add.dc.html`): its first two steps.
- **Test connection:** lists the server's models.
- **The Add provider dialog:** for an Anthropic or OpenAI key.
- **Remove** on each provider card.

Keys go only to the secret store and never come back to the window. The overview's snapshot stops carrying header values.

## Scope

- **In:**
  - **The wizard** (a full-page wizard per design-notes, opened from the Add a self-hosted server card):
    - **The title row and steps.** "Add a self-hosted server", its subtitle, and the step pills: 1 Server type, 2 Connect, 3 Test and assign. Step 3 is drawn as a future step (dashed), not reachable in this build.
    - **Step 1, Server type.** The eight preset cards from `SERVER_PRESETS` (D27), with the design's detail lines ("OpenAI-compatible · :8000", "Gateway to many providers", ...), as a radio group. Next goes to step 2.
    - **Step 2, Connect.**
      - **Name:** prefilled from the preset label.
      - **Server address:** prefilled from the preset default, with the hint "Filled in from the <preset> default. Change the host if needed."; empty and required when the preset has no default.
      - **Format:** only for presets that offer two (agentgateway, Other).
      - **API key (optional):** a password field, with the hint "Stored in your computer's keychain, never in project files."
      - **Extra headers (optional):** name and value rows, add and remove.
      - **The private checkbox.**
      - **The "Test the connection" section**, with its Test connection button (primary).
      - **Next and Cancel.**
    - **Next saves and returns.** Next saves the server and returns to the overview. When a test ran with these exact field values, its result is saved as the server's last check. Next is enabled once the form is valid, whether or not a test ran or passed.
    - **Cancel** returns to the overview without saving.
  - **Test connection** (a new main call, D65):
    - **Where it runs.** It builds the provider in main from the form values and the key (in memory only) through `createProvider` (`src/agent/provider/factory.ts`), lists the models with `listServerModels` (`src/agent/probes/run.ts`, with a timeout), and returns `{ ok, models: [{ id, contextWindow }] }` or a plain fixed error text per failure kind (not reachable, timed out, the key was refused, not a model server, ...).
    - **Never echoed.** The address, the key and the header values never appear in a result or a log line.
  - **The Add provider dialog** (not drawn; a modal like the D48 Add server dialog):
    - **The fields:** a vendor radio (Anthropic, OpenAI), a name (prefilled with the vendor name) and a key (required, password field).
    - **Test connection** lists models from the vendor's official address (`https://api.anthropic.com`, `https://api.openai.com/v1`) with the vendor's format.
    - **Save and Cancel.**
  - **Remove on each provider card.** A confirm modal: "Remove <name>? Its key is deleted too, and any job that uses it is set to Not set." Then the store's `remove`.
  - **The calls** (each checks the sender is the app window, as the overview does):
    - `models.testConnection(form, key?)`;
    - `models.addServer(form, key?, check?)`;
    - `models.addHosted(form, key, check?)`;
    - `models.remove(id)`.

    Save goes through the store's `add` and then `recordCheck`. The overview refreshes through the existing `harness:models-changed` push. Each new bridge member is added to `tests/e2e/smoke.spec.ts`'s expected keys, and the smoke e2e is run in the build.
  - **Header values stay in main.** The snapshot sent to the window carries a server's header names only (a new snapshot type), never their values, and never a key. The wizard sends values in and never reads them back.
  - **Reserved header names** (`validateHeaders`, D27) are refused with the fixed reason, both inline in the form and again in main.
  - **The store's update clears `lastCheck`** when a server's address, preset or format changes (row 1 follow-up). There is no UI for update in this build; it is a store fix with its unit test.
  - **D65 in `docs/decisions.md`:**
    - the wizard and dialog calls and where Test connection runs (main);
    - the snapshot's header names only;
    - the hosted vendors' official addresses.
  - **Docs:**
    - `CHANGELOG.md` under `## [Unreleased]`;
    - `CLAUDE.md` (the Models part of item 5);
    - `docs/workflow-engine.md` (Models section);
    - `docs/design-notes.md` (Models and agents "built so far", and the undrawn dialog and Remove);
    - `docs/phases/phase-08-progress.md` follow-ups (row 1's header and last-check items settled).
- **Out:**
  - **Wizard step 3 (Test and assign)** and the chat, tool-use and edit-and-run probes: row 3, `p8-test-and-assign`.
  - **Editing a provider from the UI.** A wrong one is removed and added again.
  - **Using the store's providers for jobs** (row 4) and the backup switch-over (row 5).
  - **The agent-process `run-probes` protocol messages.**

## Decisions

| Question                        | Decision                                                                                                         | Alternatives considered                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Feature slug, repo, base branch | `p8-add-server`, this repo, `main`, branch `feature/p8-add-server`                                               | none (phase row 2)                                                                |
| Where Test connection runs      | Main process: `createProvider` plus `listServerModels`, the key in memory only                                   | The agent process, via new `run-probes`/`probe-result` messages                   |
| What step 2's Next does         | Saves the server (with the tested listing as its last check) and returns to the overview; step 3 shown as future | Save and open a step 3 placeholder                                                |
| Header values in the snapshot   | Header names only reach the window; values stay in main                                                          | Names and values as today; move header values into the secret store               |
| Edit and remove                 | Remove only, with a confirm modal                                                                                | Edit and remove (wizard reopened to edit); add only                               |
| Add provider                    | A dialog with vendor, name, required key, and Test connection against the vendor's official address             | A dialog with no test (the card reads "not checked")                              |
| Must the test pass to save      | No: Next/Save is enabled once the form is valid; a failed or skipped test saves with that check or none          | The test must list at least one model before Next is enabled                      |

## Approach

1. **The shared form rules** (`src/shared/add-server.ts`, new, pure). The wizard's state and steps, and the preset cards' detail lines. The form's checks (name, address with the preset default, format, header rows including reserved names via the same rule as `validateHeaders`) with fixed reason texts. The Test connection failure texts by failure kind, and the vendor defaults for Add provider. Unit-tested.
2. **The main calls** (`src/main/models/calls.ts`, extended):
   - `testConnection`, `addServer`, `addHosted` and `remove`, with the sender check, `createProvider` and `listServerModels` injected so tests pass a fake fetch;
   - the store's `add` then `recordCheck`;
   - the snapshot mapped to header names only (`src/shared/models-overview.ts`'s snapshot type changes; the overview derivation reads names only).

   The IPC handlers go in `src/main/index.ts`, the preload members in `src/preload/index.ts`, and the type in `src/shared/bridge.ts`.
3. **The store fix** (`src/main/models/store.ts`): `update` clears `lastCheck` when the address, preset or format changes. Unit test.
4. **The renderer:**
   - `src/renderer/models/AddServerWizard.tsx` (steps 1 and 2, design values from `Models2Add.dc.html`, `Models2Add.png`);
   - `AddProviderDialog.tsx`;
   - the Remove control and modal on the provider cards in `ModelsPage.tsx`;
   - the Add provider button and Add a self-hosted server card enabled;
   - the page switching between the overview and the wizard.

   Real buttons, labels and inputs, dark tokens only, and the key and header-value fields never prefilled from main.
5. **The e2e** (`tests/e2e/models.spec.ts`, extended):
   - **The wizard:** against a local fake `/v1/models` server, pick vLLM, change the address to the fake, Test connection shows the listed models, Next saves, and the overview shows the card online with the model count.
   - **Remove:** removes it.
   - **A reserved header** (`Authorization`) shows the refusal.
   - **Add provider** is covered by unit tests with a fake fetch, because its address is the real vendor's.

   The smoke e2e's expected bridge keys are updated, and the smoke and models e2e specs run locally.
6. **Docs and D65**, as listed under Scope.

## Verified assumptions

| Assumption                                                                                      | Evidence                                                                                                                       |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The store already has add (key separate), update, remove and recordCheck                         | `src/main/models/store.ts:113-125`                                                                                              |
| The store refuses reserved headers via `validateHeaders`                                         | `src/main/models/store.ts:245`; `src/agent/provider/headers.ts:17,34`                                                           |
| Main can build a provider and list models without the agent process                             | `createProvider` in `src/agent/provider/factory.ts:52`; `listServerModels` in `src/agent/probes/run.ts:143`; main already imports `src/agent/provider` (`src/main/chat/model.ts:6`) |
| The factory takes an injectable fetch for tests                                                  | `FactoryOptions.fetch`, `src/agent/provider/factory.ts:30-35`                                                                  |
| The presets and default addresses the step-1 cards and step-2 prefill need exist                 | `SERVER_PRESETS`, `src/shared/server-presets.ts:24-73`                                                                          |
| The snapshot carries full providers (headers with values) to the window today                    | `snapshotOf` returns `store.list()`, `src/main/models/calls.ts:30-32`; `headers: Record<string, string>` in `src/shared/models-overview.ts:52` |
| The overview's Add controls are disabled placeholders                                            | `AddServerCard` and `AddProviderButton`, `src/renderer/models/ModelsPage.tsx:47-90`                                            |
| The smoke e2e checks the exact bridge key list                                                   | `tests/e2e/smoke.spec.ts` (fix in PR #61)                                                                                       |
| The e2e can seed keys and app data                                                               | `seedSecret` and `HARNESS_USER_DATA`, `tests/e2e/models.spec.ts:15,155`                                                         |
| Next free decision number is D65                                                                 | `docs/decisions.md:984` (D64 is last)                                                                                           |

## Risks

- **A key could leak through an error path.** A provider error message could echo a header value or the address. Mitigation: failure kinds map to fixed texts only, with a unit test that feeds a secret-bearing error and checks the text.
- **The window could still receive header values** through another route (the overview e2e or another call). Mitigation: a unit test on the snapshot type and a check that no field carries a value.
- **The wizard's layout differs from `Models2Add.png`.** Mitigation: build from the `.dc.html` values, and record kept differences in design-notes.
- **The local e2e could leave a fake server port open.** Mitigation: the fake server is closed in the test's teardown.

## Open questions

(none)
