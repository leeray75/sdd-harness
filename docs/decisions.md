# Decisions

Settled product and architecture decisions for SDD Harness. Add new ones at the bottom with the next number; never rewrite a settled one, supersede it with a new entry that names it.

Format: **Decision** · **Outcome** · **Why** · **Date**.

## D1 · What runs the agents

- **Outcome:** The harness's own agent runtime with provider adapters. Workflow rules and tool permissions live in code. No Claude Code hooks at runtime.
- **Why:** Hooks need bash and jq and only govern Claude Code; the harness must enforce the same rules for any model on any platform.
- **Date:** 2026-11-17

## D2 · How models are reached

- **Outcome:** Adapters for the Anthropic Messages API and OpenAI-compatible APIs. LiteLLM and agentgateway are supported as gateway providers.
- **Why:** Covers hosted Claude plus every common self-hosted server (vLLM, LM Studio, llama.cpp, TGI, SGLang, Ollama's OpenAI-compatible endpoint) with two adapters.
- **Date:** 2026-11-17

## D3 · Human-only actions

- **Outcome:** Approve spec, approve result, close (mark as done), change project rules and edit an approved spec exist only as UI actions. No agent tool exists for them. The main process accepts them only from a user click in the app's own window.
- **Why:** Keeps the sdd plugin's core guarantee (a typed prompt proves a human acted) without typed commands.
- **Date:** 2026-11-17

## D4 · Rule enforcement

- **Outcome:** In code: review round limit (3 by default; a project can lower it, never raise it automatically); commit and push done by the app only after result approval; spec files read-only to every agent after approval.
- **Why:** The plugin left the round cap and "no commit before approval" to instructions; the harness can make them hard limits.
- **Date:** 2026-11-17

## D5 · Reuse from the sdd plugin

- **Outcome:** Port the prompts, the document templates (PLAN, SPECS, tasks, SUBTASK), the tracker guides and the workflow states and events (`hooks/machine.ts`). Keep the `docs/specs/<feature>/` layout so existing specs open as history.
- **Why:** Proven content and compatibility with repos already using the plugin.
- **Date:** 2026-11-17

## D6 · Limits on running commands

- **Outcome:** Per-project allowlist (detected test and build commands); the spec folder is read-only while commands run; no network for the code writer. An OS sandbox or container per build is a later option.
- **Why:** Simple and cross-platform for v1; containers need Docker everywhere.
- **Date:** 2026-11-17

## D7 · Where state lives

- **Outcome:** Workflow state and the approved spec's hash in the repo (`docs/specs/<feature>/` plus a small state file), so it travels with the code. Sessions, providers and routing in app data. Secrets in the OS keychain (`safeStorage`).
- **Why:** The repo is the source of truth for the work; secrets never touch files.
- **Date:** 2026-11-17

## D8 · Tracker scope

- **Outcome:** v1 reads tickets for planning. Creating the child ticket and moving ticket status come in v1.1; until then the child ticket is a draft in the Ticket tab with a Copy action.
- **Why:** Reading covers the planning value; writes need per-tracker auth and error handling.
- **Date:** 2026-11-17

## D9 · Distribution

- **Outcome:** Internal first: signed builds for the pilot team. Decide on a public release after the success metrics are measured.
- **Date:** 2026-11-17

## D10 · Theme

- **Outcome:** Dark only in v1. Colors are tokens, so a light theme can follow.
- **Date:** 2026-11-17

## D11 · Typed commands

- **Outcome:** None. Every workflow action is a button; no slash commands, hidden or otherwise.
- **Why:** One way to do things; the harness exists to remove the need to learn commands.
- **Date:** 2026-11-17

## D12 · Pilot platforms

- **Outcome:** Windows, macOS and Linux builds for the first pilot.
- **Date:** 2026-11-17

## D13 · Pilot providers

- **Outcome:** Anthropic, any OpenAI-compatible server, LiteLLM and agentgateway. Cloud platforms (Bedrock, Azure, Vertex) come later.
- **Date:** 2026-11-17

## D14 · Package manager and Corepack

- **Outcome:** pnpm, with the exact version pinned in `package.json` `packageManager` (currently `pnpm@12.21.0`) and enabled through Corepack (`corepack enable`). No global `npm i -g pnpm`. The lockfile is `pnpm-lock.yaml`. Build scripts that must run (Electron's binary download, esbuild) are allowed by name in `pnpm-workspace.yaml` `allowBuilds`.
- **Why:** Corepack makes every machine use the pinned pnpm, so global installs cannot drift. pnpm's lockfile and content store keep installs reproducible and fast. Electron Forge was considered as the build path (see D15) and not chosen.
- **Date:** 2026-11-17

## D15 · Build tooling and packaging

- **Outcome:** electron-vite builds the main, preload and renderer bundles (`out/`). electron-builder packages the app through `electron-builder.yml`; `pnpm package` makes an unsigned build for the current OS only and is not part of the test commands. TypeScript runs in strict mode with two projects (`tsconfig.node.json` for main, preload and shared; `tsconfig.web.json` for the renderer and shared). TypeScript is pinned to the 6.x line (`typescript@^6.0.3`) because typescript-eslint does not yet support TypeScript 7.
- **Why:** electron-vite is the Electron-specific Vite setup with one config for all three targets; electron-builder is the mature packager with per-OS targets. Packaging stays separate from tests so a signing or installer problem never blocks the test loop. Electron Forge with its Vite plugin was the alternative build path and was not chosen. TypeScript 7 is revisited when typescript-eslint supports it.
- **Date:** 2026-11-17

## D16 · UI framework

- **Outcome:** React with TypeScript (strict) in the renderer. ESLint uses the flat config with typescript-eslint and the React and React Hooks rules; Prettier formats the repo.
- **Why:** React is the common choice for the component work the design notes describe, and it has the widest hiring and library support. Strict TypeScript catches bridge-contract mistakes at build time.
- **Date:** 2026-11-17

## D17 · Test runners

- **Outcome:** Vitest runs unit tests (`pnpm test`, files in `tests/unit`). Playwright for Electron runs the e2e smoke test against the built app (`pnpm e2e`, files in `tests/e2e`); `pnpm e2e` builds first.
- **Why:** Vitest shares the Vite config and runs fast for the pure main-process helpers. Playwright drives the real Electron window, so the e2e tests check the security settings as the user gets them.
- **Date:** 2026-11-17
- **Amended:** 2026-11-18, p1-spike-agent-loop: a live suite runs from `tests/live` through its own Vitest config (`vitest.live.config.mts`, script `pnpm test:live`). It is outside `pnpm test` and skips unless `HARNESS_SPIKE_BASE_URL` is set; CI never runs it. The Outcome above is otherwise unchanged.

## D18 · Node version

- **Outcome:** Node 24 LTS. `package.json` `engines` requires `>=24 <25`, and `.nvmrc` names `24`.
- **Why:** Node 24 is the current LTS line and matches the local toolchain. Node 22 was the alternative and was not chosen.
- **Date:** 2026-11-17

## D19 · Agent process, message channel and tool-call gate

- **Outcome:** The agent runs as an Electron `utilityProcess`, forked by main after app ready, with no window, preload or renderer access. Main and the agent talk over the built-in `parentPort` and `postMessage` channel. Messages are typed in `src/shared` and checked by hand-written guards on both sides; main treats every agent message as untrusted and logs a rejected one without replying. Every agent tool call goes through a pure policy gate in main that denies by default and returns the denial to the agent as an error result. There is no message type, job or tool for a human-only action. If the agent exits unexpectedly, main logs the exit code and does not restart it.
- **Why:** `utilityProcess` is Electron's own child process type: it runs in a separate OS process and its `parentPort` and `postMessage` channel is built in. `child_process.fork` was the alternative and was not chosen, because it needs its own message wiring and runtime handling in the packaged app. Hand-written guards add no dependency and keep the protocol types and their checks in one place; zod was the alternative and was not chosen. The gate lives in main, not in the agent, so the check stays outside anything an agent can change (D1, D4). Logging the exit and not restarting keeps a crash visible without hiding a loop; restart with backoff was the alternative and was not chosen.
- **Date:** 2026-11-17
- **Amended:** 2026-11-18, p1-spike-agent-loop: an allowed tool call now runs in main through an injected runner. Only `read_file` exists, for the reader job, and its output returns to the agent in a success `tool-call-result`; a tool that is allowed but fails returns the new `failed` error code. The gate still denies by default, and the router still logs job, tool and outcome only, never arguments or output. The Outcome above is otherwise unchanged.
- **Amended:** 2026-11-19, p1-secrets: main sends the agent a new main-to-agent message, `{ type: 'model-key', key: string | null }`, once per agent process after its pong, when the spike flag is `1`. The key is the stored `spike` entry, or `null` when there is none or the store cannot be read. The message is typed and checked by the same guards (`key` at most 4,096 characters), and the guard's reasons never echo the key. Nothing else in the message contract changes, and the Outcome above is otherwise unchanged.
- **Amended:** 2026-11-20, p2-tools: the injected runner (`makeToolRunner`) now knows all seven tools of the shared registry (D29). It checks each call's tool name and arguments with the registry's guard before it dispatches, and a failure returns `failed`. The gate (`checkToolCall`) is unchanged and still allows only `reader` with `read_file`, so the new tools can't be reached until the per-job policy table arrives (`p2-policy-engine`).
- **Amended:** 2026-11-20, p2-policy-engine: the reader-only gate is replaced by the per-job policy (D30). `checkToolCall(request, context)` returns a decision with a Rule event. The router emits that event for every validated call through a new `onRuleEvent` dep, which replaces its denial log line. It still logs job, tool and outcome for calls that run, never arguments or output.

## D20 · Window controls bridge shape

- **Outcome:** The renderer reads the platform from `window.harness.platform`, a constant of `'win32' | 'darwin' | 'linux'` that the preload takes from `process.platform` (any other value is reported as `win32`). Window controls sit in a nested `window.harness.window` namespace with `minimize()`, `toggleMaximize()`, `close()`, `isMaximized()` and `onMaximizedChange(cb)`; `onMaximizedChange` returns a function that removes its own listener. Main sends `harness:window-maximized-changed` to the renderer, the first main-to-renderer event, with a boolean payload only; the preload never passes the IPC event to the callback. Every window call runs the same sender check as `getVersion` and acts only on the app's main window.
- **Why:** The nested namespace groups the window controls, so the bridge gains one area instead of one top-level name per call. The platform is a constant set by the preload, so the renderer reads it at once with no IPC round trip. A boolean-only payload means no IPC event object or sender reference reaches the renderer. Flat keys (`minimizeWindow`, `getPlatform()`, and so on) were the alternative and were not chosen, because they add a top-level name for each call. Platform as a CSS class set by main through `executeJavaScript` was the alternative and was not chosen, because it runs script in the page from main and leaves a timing gap before the first paint.
- **Date:** 2026-11-17

## D21 · Design tokens and bundled fonts

- **Outcome:** The design tokens from `design-notes.md` §2–4 live in two files that a test keeps equal: `src/shared/tokens.ts` (a typed `as const` object that imports nothing, used by main and the renderer) and `src/renderer/styles/tokens.css` (the same values as custom properties on `:root`, the only file under `src/renderer` with hex colours). Inter (400, 500, 600, 700) and JetBrains Mono (400, 500) are bundled through `@fontsource`, with the Latin subset imported in `main.tsx`, so the app never loads fonts over the network and the CSP is unchanged. The gallery (`src/renderer/Gallery.tsx`, shown on `#gallery`) is loaded by main only under `pnpm dev` or with `HARNESS_GALLERY=1`. The `titlebar/close-hover` token (`#C42B1C`, with white text) is the Windows caption-button close colour, added to the colour set for the title bar.
- **Why:** One source for the values avoids hand-copied hex in every screen, and the parity test catches drift between the TypeScript and CSS copies. `@fontsource` gives versioned, reproducible font files through pnpm; committing woff2 files by hand was the alternative and was not chosen, because nothing would pin them to a version or a hash. The gallery flag keeps every Button and Chip variant reviewable without a screen to host it, and stays out of the packaged app by default; a dev-server-only gallery was the alternative and was not chosen, because the e2e tests run the built app. The close-hover colour is a token rather than an ad-hoc value, so the title bar follows the same rule as everything else.
- **Date:** 2026-11-17

## D22 · Continuous integration

- **Outcome:** CI is GitHub Actions on the GitHub-hosted runners, in `.github/workflows/ci.yml`, with triggers on push to `main`, pull requests to `main` and `workflow_dispatch`. A `check` job on Linux runs typecheck, lint, `format:check` and unit tests. An `e2e` job runs on a Windows, macOS and Linux matrix with `fail-fast: false`: `pnpm e2e`, then an unsigned `electron-builder --dir` build that reuses `out/`. No build artifact is uploaded. In CI only, Playwright retries a failed test twice, keeps a trace on the first retry and writes an HTML report; a failed e2e job uploads `playwright-report/` and `test-results/` under a per-OS name. On Linux, a step sets the AppArmor sysctl `kernel.apparmor_restrict_unprivileged_userns=0` before the tests run under `xvfb-run`, and the app keeps its sandbox. The Linux tests run under `xvfb-run` with the fluxbox window manager started inside it and ready (its `_NET_SUPPORTING_WM_CHECK` is set on the root window, polled for about 10 s) before `pnpm e2e` runs; fluxbox is installed with apt, with `x11-utils` for `xprop`. Every job sets up the toolchain in the same order (checkout, `corepack enable`, `setup-node` from `.nvmrc` with the pnpm cache, `pnpm install --frozen-lockfile`). Concurrency is `ci-${{ github.ref }}`, with cancel-in-progress for pull requests only, so every push to `main` finishes. The suggested sdd `SDD_TEST_CMD` is `pnpm test`.
- **Why:** Hosted runners cover all three OSes with no machines to maintain; self-hosted runners and other CI services (GitLab CI, CircleCI) were the alternatives and were not chosen. Running the check job on all three OSes was the alternative and was not chosen, because it repeats the same lint, format and unit checks with no OS-specific signal; the e2e job is on the matrix because the macOS title-bar test needs a macOS runner. Packaging on all three OSes was chosen over packaging on Linux only or not in CI, so a packaging problem on Windows or macOS shows before a pilot build; uploading the build artifacts was not chosen (non-goal). Retries only in CI were chosen over no retries, so a one-off launch crash does not block a pull request, and over retries everywhere, so a local launch problem shows on the first failure; a retried test is still marked flaky in the report, so the crash stays visible. A trace on the first retry only, rather than on every test, keeps uploads small. Cancelling every run, including pushes to `main`, was the alternative and was not chosen, because a push to `main` could be cancelled before its checks finish. The AppArmor sysctl was chosen over `--no-sandbox` on Linux CI, because `--no-sandbox` would test a launch that users never get; the sysctl changes the runner's host setting only. `SDD_TEST_CMD="pnpm test"` was chosen over typecheck, lint and test together (slower on every sdd check), and `pnpm e2e` is left to CI because it builds and launches Electron each time. The Linux e2e job runs a window manager, because on X11 the window manager carries out maximize, so `BrowserWindow.maximize()` does nothing under a bare `xvfb-run` display and the Maximize test cannot pass. Skipping that test on Linux was the alternative and was not chosen, because it would drop the one check of window behaviour from Linux CI. Running with no window manager was the alternative and was not chosen, for the same reason. openbox and xfwm4 were the alternatives for the window manager and were not chosen: openbox is kept as the fallback if fluxbox does not report maximize, and xfwm4 pulls in Xfce libraries that the job does not need. A fixed `sleep` instead of the readiness wait was the alternative and was not chosen, because it can race on a slow runner; the wait polls `xprop` and fails with a message that names fluxbox if no window manager appears in about 10 s.
- **Date:** 2026-11-18
- **Amended:** 2026-11-18, p0-ci-linux-wm: the Outcome now names fluxbox under `xvfb-run` on Linux, and the Why gives the window-manager reason and the alternatives not taken. The original Outcome and Why are otherwise unchanged.

## D23 · Agent loop and provider transport

- **Outcome:** The harness writes its own agent loop behind its own provider interface. The adapters use the official SDKs for transport, streaming and retries: `@anthropic-ai/sdk` for the Anthropic Messages API and the `openai` SDK (with a base URL and extra headers) for every OpenAI-compatible server and gateway. No SDK type crosses the provider interface. Tool calls the model asks for still go to main's policy gate before they run. The provider interface lives in `src/agent/provider/` (neutral types, `ProviderError`, the two adapters), and the loop in `src/agent/loop.ts` runs on it (`p1-provider-interface`).
- **Why:** The loop is small for two adapters, and owning it keeps the tool gate, redaction, usage counting and the "self-hosted only" check in our code. The SDKs handle SSE parsing and retry details we would otherwise maintain. Writing the transport on plain `fetch` was the alternative and was not chosen, because it adds SSE and retry code to maintain. Adopting a multi-provider agent library (Vercel AI SDK) was the alternative and was not chosen, because its abstractions and release pace would sit between the gate and the model.
- **Date:** 2026-11-18
- **Note (p1-openai-compatible, 2026-11-19):** extra server headers reach both SDK clients as `defaultHeaders` (D27). The `openai` SDK and `@anthropic-ai/sdk` each send them on every request; the key is still sent only as the bearer token.

## D24 · Testing provider adapters

- **Outcome:** Unit tests replay recorded HTTP and SSE fixtures through a `fetch` injected into each SDK client, so `pnpm test` and CI need no keys and no network. A separate live suite runs only when the provider's key or base URL is set in the environment, and CI does not set them. Fixtures contain no real keys.
- **Why:** Fixtures make adapter tests fast and repeatable on every OS; the optional live suite catches API drift on demand. In-process mock servers were the alternative and were not chosen, because hand-written mocks drift from the real APIs. Fixtures only, with no live suite, was the alternative and was not chosen, because nothing would check the fixtures against the real servers.
- **Date:** 2026-11-18

## D25 · Provider key storage, delivery and redaction

- **Outcome:** Provider keys live only in main, as `safeStorage` ciphertext in `userData/secrets.json` (`{ "version": 1, "entries": { "<name>": "<base64>" } }`), written atomically with mode `0o600`. Names match `^[a-z0-9][a-z0-9-]{0,63}$`. On Linux, a `basic_text` or `unknown` backend makes `save` refuse, with nothing written; the test-only override `HARNESS_ALLOW_WEAK_SECRETS=1` allows `basic_text`, and only the e2e tests set it. On Linux the same override also calls `safeStorage.setUsePlainTextEncryption(true)` (Electron 45 reports encryption as unavailable without a keyring otherwise), at most once per process and before the store's first use; the decision is the pure `shouldUsePlainTextEncryption` in `src/main/secrets/plain-text.ts`. Without the override that switch is never turned on, and on macOS and Windows the override has no effect on the switch. A stored key reaches a model call through a per-run `model-key` message from main to the agent (D19), so it is never in the agent's environment. The agent holds it in memory only and never writes it to stdout, stderr, a file or a log. Every line main writes, including the agent output it forwards, passes a redactor first: each value the store has handed out, `Bearer` tokens, `Authorization` and `x-api-key` header values, and `sk-` or `sk-ant-` strings of 20 or more key characters become `[redacted]`. The dev-only `pnpm secrets:set|list|delete` script hands a `set` value to main over a one-shot local socket: a random named pipe on Windows, or a socket in a private `0o700` temp dir elsewhere. Only the address goes on the command line; the value never goes on the command line, in an environment variable or in a file. The spike's entry is `agentgateway` (`p1-provider-interface`); the old `spike` entry is not read.
- **Why:** `safeStorage` uses the OS keychain, which the PRD requires; a `basic_text` backend stores values in effectively plain form, so it is refused, and the override keeps Linux CI running without a keyring. A per-run message keeps the key out of the process environment, where a child process or a log dump would see it. Holding the key in agent memory is the accepted trade-off: the agent has no tools of its own and its only output goes through main's redaction (see the `p1-secrets` plan). The dev script uses a socket because Electron's main process on Windows receives no stdin: an empty stdin was observed on 2026-11-19 for both a pipe and a file redirect. Alternatives not chosen: a loopback proxy in main that adds the key, so the agent never holds it (more code: a local listener, SSE pass-through and a per-run token); main making the model calls and streaming chunks to the agent (moves transport out of the agent and amends D23); importing `HARNESS_SPIKE_API_KEY` into the store at startup (the key still starts in the environment); accepting `basic_text` with a warning (effectively plaintext); starting gnome-keyring in Linux CI with no override (fragile CI); the dev script's stdin (empty on Windows); a one-time private file (the plaintext touches disk briefly); an inherited fd 3 pipe (unverified on Windows); a dev-only window with a hidden input (adds renderer and preload code).
- **Date:** 2026-11-19

## D26 · Agentgateway for every model in development and the pilot

- **Outcome:** In development and the pilot, every model is reached through agentgateway, with one gateway key stored as `agentgateway`. Anthropic-format calls post to the gateway root plus `/v1/messages` with Bearer auth (`authToken`), not `x-api-key`. OpenAI-format calls post to the base URL plus `/v1`. The `p1-openai-compatible` agentgateway preset offers both formats. The Anthropic adapter sends the SDK's default `anthropic-version`.
- **Why:** One gateway key and one routing point for every model, with both wire formats available for each one. Bearer auth is the only auth the installed `@anthropic-ai/sdk` (1.10.0) can send: it puts `apiKey` in an `Authorization: Bearer` header too and never sends `x-api-key`. Alternatives not chosen: a direct key per provider (more keys in the store, and the pilot would manage them all); keeping `x-api-key` through `defaultHeaders` (the Authorization header would also have to be suppressed, not verified); pinning an older SDK that sends `x-api-key` (not verified, and it keeps old SDK code); pinning `anthropic-version` to `2023-06-01` from the start (kept as the fallback if the gateway or Anthropic rejects the SDK default).
- **Date:** 2026-11-19

## D27 · Server presets, one address for both formats, and extra headers

- **Outcome:** The server types the agent can reach are one preset table, `SERVER_PRESETS` in `src/shared/server-presets.ts`: pure data with no SDK or `src/agent` import, so the Phase 8 Add-a-server screen reads the same table. The presets are vLLM (`http://localhost:8000`), Ollama (`http://localhost:11434/v1`), LM Studio (`http://localhost:1234`), llama.cpp server (`http://localhost:8080`), TGI / SGLang (no default), LiteLLM (`http://localhost:4000`), agentgateway (no default) and Other (no default). Every preset except agentgateway and Other offers the `openai` format only; agentgateway and Other offer `openai` and `anthropic`, with `openai` first, and the first format is the default. `createProvider` in `src/agent/provider/factory.ts` builds the adapter from a preset, a format, an address and headers, and refuses in this order: an unknown preset, a format the preset does not offer, no address where the preset has no default, an address that is not an `http` or `https` URL or that holds a user name or password, and headers that fail the headers rule.
- **Address rule:** one address serves both formats. The openai format adds `/v1` when the address lacks it. The anthropic format strips trailing slashes, then one trailing `/v1`, then trailing slashes again, because the SDK adds `/v1/messages` itself. So `http://h:4100`, `http://h:4100/`, `http://h:4100/v1` and `http://h:4100/v1/` all reach the same endpoints for each format. The spike's `HARNESS_SPIKE_BASE_URL` may be unset when the preset has a default address.
- **Headers rule:** extra headers are `Name: value` lines (the spike reads them from `HARNESS_SPIKE_HEADERS`) or a record from a caller. Each line splits at its first colon, and names and values are trimmed. A name must be an HTTP token, a value must have no CR, LF or NUL, and a name may appear once (ignoring case). These names are reserved and refused, ignoring case: `authorization`, `x-api-key`, `anthropic-version`, `content-type`, `content-length` and `host`. A refusal names the line or the header name and the rule broken, never the value. Headers go to both SDK clients as `defaultHeaders`.
- **Values are configuration, not secrets:** header values are not stored in the secret store and are not redacted as secrets. Keys arrive only through the per-run `model-key` message (D25); the reserved names keep a key out of a header.
- **Why:** One preset table means the settings screen and the spike choose from the same data, and a server type is a row, not new code. One address for both formats means a user enters a gateway address once, whichever wire format a model needs. Reserving the names that carry the key or fix the request shape keeps the key path to D25 alone. Alternatives not chosen: an address rule that refuses a trailing `/v1` for the anthropic format (a valid address would fail); keeping the address unchanged for the anthropic format (`/v1/v1/messages`); presets next to the adapters only (the table would move in Phase 8); allowing any header name (a key could arrive outside `model-key`); storing header values as secrets (more store and redaction work now, and the headers are not credentials).
- **Date:** 2026-11-19

## D28 · Model probes: listing, chat and tool-use checks, and their results

- **Outcome:** Before a model is assigned to a job, the agent process tests it. `Provider` has `listModels(signal?)`, which returns `ModelInfo { id, contextWindow }` (`src/agent/provider/types.ts`). `src/agent/probes/` holds the probes, the runner and the plain result types. Nothing is stored, no agent-protocol message is added and there is no UI; Phase 8 wires those (`run-probes` and `probe-result`).
- **Listing, openai format:** `GET {base}/v1/models` through the SDK's `client.models.list()`, every page. `contextWindow` is the first positive integer among `max_model_len`, `context_length` and `context_window`, else null. Entries without a string `id` are skipped.
- **Listing, anthropic format:** `GET {base}/v1/models` (the root has no `/v1`, D27) through the SDK's `client.models.list()`, every page. `contextWindow` is `max_input_tokens` when it is a positive integer. When an entry has no `max_input_tokens`, the adapter reads the openai-format fields in the same order, so a gateway that answers in the openai list shape still reports the window (AC3 of `p1-model-probes`). Entries without a string `id` are skipped. Bearer auth, `anthropic-version` and the extra headers are sent as for chat (D26, D27).
- **What agentgateway returned (anthropic format):** recorded by the user's `pnpm record:probes anthropic` run in `tests/fixtures/probes/anthropic/models.json`. agentgateway answers the Anthropic-format `GET /v1/models` in the OpenAI list shape: `object: "list"` and `data[]`, each entry with `id` and `owned_by`, and no Anthropic paging fields. It lists all 21 gateway models, vLLM and Claude alike. The Claude entries (`owned_by: anthropic`) carry `max_input_tokens`, `context_window` and `context_length`, each 1000000 for claude-haiku-5-5 (200000 for the older 200k models). The vLLM entries carry none of these, so `contextWindow` is null for a model such as `qwen3.8-flash-next-nothink` through the gateway in either format. Because the gateway answers in the OpenAI shape, the anthropic adapter's fallback to the AC2 fields (`max_model_len`, `context_length`, `context_window`) is needed for any entry without `max_input_tokens`; this recording's Claude entries carry `max_input_tokens` directly, so the fallback is exercised only by the unit tests.
- **Chat probe:** one streamed request with the prompt "Reply with the word PROBE-OK and nothing else." and a token limit (default 256). The request sends no `tools` field: vLLM rejects an empty tools list with HTTP 400 (the first live run failed with `bad-request` on all three chat runs), so both adapters omit the field when the tool list is empty, and the recorder sends the same body. It passes when the text contains `PROBE-OK`, case-insensitively.
- **Tool-use probe:** two streamed requests. Step 1 offers `lookup_code` (one required string `name`, `additionalProperties: false`) and asks for the code of `harness`. It passes when the first call is `lookup_code` and its arguments parse to an object whose `name`, trimmed and lowercased, is `harness`. Step 2 sends the assistant's call and a fixed tool result, "The code for harness is ZEBRA-7341.", still offering the tool. It passes when the answer contains `ZEBRA-7341`, case-insensitively.
- **Failure codes:** one per failed run, in run order. Chat: `missing-token`. Tool use: `no-tool-call`, `wrong-tool`, `bad-arguments` (unparseable JSON or not an object), `wrong-arguments` (a missing or different name), `missing-token` (step 2). Either probe: `timeout`, or the kind of a provider error (`auth`, `rate-limit`, `bad-request`, `server`, `network`, `aborted`, `unknown`).
- **Status:** each probe runs 3 times by default (`runs`, at least 1). `passed` when every run passes, `failed` when none does, and `unreliable` when the runs disagree. Runs go one after another: the chat runs first, then the tool-use runs. Probes do not run in parallel and results are not cached.
- **Timeouts and abort:** each request has 60 s by default, through its own `AbortSignal`. A caller's abort stops the run and throws `ProviderError('aborted')`; no partial result is returned. Callers build the provider with `maxRetries: 0`, so retries do not skew latency.
- **Latency:** the time from just before a request to its first stream event of any kind. Thinking models stream reasoning before the answer, and that time counts. A run's latency is that of its first request. `latencyMs` is the median over runs that got an event, rounded to whole ms; null when none did. The listing's latency is the round trip of `listModels`, in whole ms.
- **Speed:** per request, output tokens from the usage event divided by the time from its first to its last stream event. A run's speed is its total output tokens over its total stream time across its requests, and is null when any request had no usage event or no stream time. `tokensPerSecond` is the median over runs, to one decimal. `ModelProbeResult.tokensPerSecond` is the median over the run speeds of both probes, to one decimal. The speed is indicative only: short replies and network jitter make it noisy, so the medians over 3 runs are the figure to read, and it is not a benchmark. The live run gave claude-haiku-5-5 a tool-use speed of about 1762 tok/s: its tool call arrived in one burst, so the stream span was tiny and the figure reflects that span, not the model's output rate. The formula is unchanged (AC7); the figure is indicative only.
- **Result shape:** plain JSON-safe types in `src/agent/probes/types.ts`: `ProbeStatus`, `ProbeFailure`, `ProbeResult`, `ModelProbeResult` and `ServerListing`. A result holds only these fields, model ids and numbers from `/models`. No field holds text from a server, a header, the address or the key. The probe module imports no SDK and nothing from `src/main`, never logs and never reads the environment; tests check this.
- **Live and recorded checks:** the fixtures are recorded from agentgateway by `pnpm record:probes` (dev only; it never saves request headers and refuses to write the key). CI replays them through `createProvider` with an injected `fetch`. The opt-in live suite (`tests/live/probes.live.test.ts`) lists the models and runs both probes on the spike's model for each format the preset offers, and asserts neither probe is `failed`.
- **Why:** The screen that assigns models needs per-model capability data, and the rules must be the same wherever they run. Fixed prompts and tokens, a structured tool check and a median over runs keep the results repeatable enough to compare models. Keeping the result as plain data lets Phase 8 send it over the protocol unchanged. Alternatives not chosen (from the plan): one run per probe, where unreliable would mean leniency on a single reply; a tool probe with one valid call and no second step (it would not show that the model uses the result); a whole-request time for latency and speed (it would count the length of the answer, not the wait for the first event); listing through the openai path for both formats, or no listing for the anthropic format (manual ids); leaving the context window out until Phase 8; hand-written SSE fixtures instead of recorded ones; folding these rules into D27.
- **Date:** 2026-11-19

## D29 · Agent tools: shared registry and tool-level limits

- **Outcome:** Seven agent tools run in the main process: `read_file`, `list_files`, `search_text`, `write_file`, `edit_file`, `run_command` and `read_ticket`. `read_ticket` is an interface only until a tracker client exists.
  - **Registry:** their names, descriptions, JSON schemas and args guards live in one shared registry, `src/shared/tools.ts`, which imports no Node, Electron or DOM API. Each schema and its guard are built from one field table.
  - **Runners:** in `src/main/tools/`, one per tool.
  - **Path rules:** every file tool resolves its path through `src/main/tools/paths.ts`:
    - the path must be relative;
    - it must stay inside the root after real paths are resolved. For a new file, the deepest existing parent folder is checked;
    - any `.git` segment is refused, ignoring case, with trailing dots or spaces, or as an 8.3 short name;
    - reasons are fixed strings that never echo the path or the contents.
  - **Search:** `list_files` and `search_text` walk the root in pure Node. They skip `.git` and `node_modules`, never follow symlinks, and stop at fixed caps with a note.
  - **Writes:** a temporary file in the same folder, then a rename.
  - **`run_command`:**
    - runs a program with an argument array and `shell: false`;
    - refuses `git`, whatever its case or extension, and on Windows refuses `.cmd`/`.bat` programs;
    - gives the child only `PATH` and the variables each OS needs to start a process;
    - kills the process tree after a timeout (10 minutes by default; only main can set it);
    - keeps the last 64 KiB of output.
  - **`read_ticket`:** returns ticket text inside a fixed untrusted-data frame whose markers can't be closed early.
  - **Limits:** every tool's output stays within `MAX_TOOL_OUTPUT_LENGTH` (64 KiB).
  - **Scope:** these limits hold under any policy. Which job may call which tool, the spec-folder and source rules, the command allowlist and network limits are separate (D4, D6; `p2-policy-engine`, `p2-command-allowlist`).
- **Why:**
  - One shared registry lets main check arguments and lets the agent advertise the same schemas, with no copy to drift.
  - Refusing git and leaving the root in the tools themselves gives a second layer under the policy engine, so "no git for any agent" (D4) holds even if a policy row is wrong.
  - With no shell, pipes, quoting and the `cmd`/`sh` differences can't get around the later allowlist.
  - A pure-Node walk behaves the same on all three pilot platforms (D12) and adds no native dependency.
  - Alternatives not chosen (from the `p2-tools` plan):
    - five coarse tools, or seven plus delete and move;
    - a temporary gate that allows the new tools now;
    - a shell command string, or leaving `run_command` out until the allowlist;
    - a bundled ripgrep;
    - schemas next to each runner in main;
    - git rules in the policy engine only.
- **Open:** Settled by D31 (how `run_command` runs `.cmd`/`.bat` commands such as `pnpm test` on Windows).
- **Date:** 2026-11-20

- **Note (p4-env-local, D41):** the file tools (`read_file`, `write_file`, `edit_file`, `list_files`, `search_text`) and `run_command` take the tool environment as their first parameter, and reach the project only through its `files` and `process` parts (`src/main/env/`). Their limits, refusals and error text are unchanged. `read_ticket` is not a file tool and is unchanged. The secret store is not a tool path: it keeps its own synchronous save, with mode `0o600`, unchanged, and only the project store uses the shared atomic writer (D41).

## D30 · Agent tool policy: per-job table, path areas, tightening and Rule events

- **Outcome:** Every agent tool call is decided in main by a pure gate, `checkToolCall(request, context)` in `src/main/policy/`.
  - **Table:** each job's base tools follow the design table ("What each agent can do"):
    - every job may read, list and search;
    - the planner and the writer may write and edit, under the path rules;
    - the writer and the reviewer reach `run_command` through a command check;
    - the planner and the reader may read tickets;
    - the reviewer and the reader have no write tool.
  - **Context:** the caller passes the feature slug (or none), the spec state (`none`, `draft` or `approved`), the project's tightening and the command check. Phase 3 maps its workflow states onto the spec state. Until then the host passes no feature, and a command check that denies every command until `p2-command-allowlist`.
  - **Path areas:** a write path is normalized (separators, `.` and `..`, letter case on every OS, trailing dots and spaces) and classed as `outside`, `git`, `spec-doc`, `spec-other` or `source`. A `spec-doc` is one of the four planning docs of a feature.
    - The planner may write only the `spec-doc` files of the current feature, before approval.
    - The writer may write only `source`, after approval.
    - The app's own files in `docs/specs/`, and approved specs, are therefore unreachable to every agent.
    - The write and edit runners classify the real path again and refuse when a symlink changes its area.
  - **Tightening:** only a per-job removal list. Anything else is refused, and the gate uses the base set minus the removals, so a project can never add a tool.
  - **Rule events:** every decision, allowed or denied, is a Rule event with the job, the tool, a sanitized target (the path, the program or the ticket id, never content or other arguments) and the reason. It is logged through the redacting logger. A denied call returns `denied` with a fixed reason that never echoes the target.
  - **`node_modules`:** `list_files` and `search_text` refuse a path inside `node_modules`.
- **Why:**
  - A pure gate with the workflow state as an input can be tested exhaustively now and wired to Phase 3 later, without a second gate.
  - Limiting the planner to four named files keeps the state file, the spec hash and the build ledger out of every agent's reach, so no agent can fake an approval (D3, D4, D7).
  - Comparing paths case-insensitively on every OS is stricter on Linux, but it blocks case tricks on Windows and macOS with one rule.
  - The runner's real-path re-check closes the symlink gap that a pure gate can't see.
  - Alternatives not chosen (from the `p2-policy-engine` plan):
    - allowing `run_command` before the allowlist;
    - letting the planner write any file in the feature folder;
    - protecting only the current feature's spec folder from the writer;
    - a gate-only lexical check;
    - taking the plugin's state ids as input now;
    - silently ignoring bad tightening.
- **Date:** 2026-11-20

## D31 · Agent commands: allowlist, Windows shims, file lock and revert, network limit

- **Outcome:** `run_command` runs only what the project's markers say, under the limits of D6. Settles D29's open question and is the command part of D6.
  - **Detection** (`src/main/commands/detect.ts`): test and build forms come from the project's markers, read once when the host starts. Node (`package.json` scripts `test` and `build`; the package manager from `packageManager`, else the lockfile, else npm), Python (`pytest.ini`, a root `conftest.py` or `[tool.pytest` for tests; `[build-system]` for `python -m build`), Go (`go test ./...`, `go build ./...`) and Rust (`cargo test`, `cargo build`). A missing, unreadable or unparseable marker gives nothing and never throws. A TOML marker is checked structurally, not with a full parser.
  - **The check** (`src/main/policy/command-allowlist.ts`): the writer may run every detected test and build form, the reviewer only the test forms, and only from the root. Program and arguments must equal a form exactly, ignoring case and a `.exe`, `.cmd` or `.bat` on the base name. A path as the program, extra or changed arguments, and planner or reader calls are denied with fixed reasons. The gate and the runner both run this check (D30, `makeCommandCheck`).
  - **Windows** (`src/main/commands/lookup.ts`): main finds the program on `PATH` with `PATHEXT`, and never with a shell. A `.cmd` or `.bat` it resolves to runs through `cmd.exe /d /s /c` only when the check allowed the call and every argument is a safe token (letters, digits and `:_./-`). The resolved path may not hold a cmd metacharacter or a line break. Any other script stays refused, and git stays refused by name. No agent-chosen text reaches cmd's parser.
  - **Lock, snapshot and revert per job** (`src/main/commands/protect.ts`): before a command runs, main snapshots the protected set and makes `docs/specs/` read-only (write bits off on POSIX; the read-only attribute on Windows). Both jobs protect `docs/specs/` and the `.git` key files (`HEAD`, `config`, `packed-refs`, `hooks/`, `refs/`); `.git/index` is not protected. The reviewer also protects every other file in the root that is not git-ignored, and skips `.git` and `node_modules`. Over 256 MiB of protected files, the command is refused before it starts. After the run, the restore puts back the modes and contents of `docs/specs/` first, then deletes the files and folders the command created in the protected set, and re-creates the ones it deleted. Each path changed is one revert Rule event (`restored`, `re-created` or `deleted`), and the result says which areas were reverted. The restore runs in a `finally`, after a timeout, a start failure or a failed lock alike.
  - **Main's read-only git query:** the reviewer's ignored set comes from `git -C <root> ls-files -z --others --ignored --exclude-standard --directory`, run by main with an argument array, no shell and the minimal environment. The restore reads the ignore rules again, after `.gitignore` is back, so a file the command created that git ignores is kept. If git is missing or the root is not a repository, only `node_modules` and `.git` are skipped.
  - **Network** (`src/main/commands/network.ts`): the writer's commands get the dead proxy variables and the offline flags on every OS. On Linux, a command that passes a one-time `unshare --user --map-root-user --net true` probe runs in its own network namespace with loopback brought up, at level `os`. On macOS, a command runs under `sandbox-exec` with outbound network to non-loopback addresses denied, at level `os`. Everywhere else, including Windows, the level is `proxy-only`. Each writer command gives one network Rule event with its level. The reviewer's commands get no network limit.
  - **Rule events:** the revert and network kinds are added next to the decision events (D30). A revert carries the path and its action; a network event carries the program and the level. Both are sanitized like other targets and never carry content.
  - **Best effort:** the proxy variables and offline flags only help tools that read them. The `proxy-only` level does not stop a program from opening a connection. The Linux namespace needs unprivileged user namespaces, which some distributions disable; then the level is `proxy-only`.
  - **Crash note:** if the app crashes while a command runs, the spec folder can be left read-only and a revert can be left half done. The recovery steps are in `docs/agent-commands.md`.
- **Why:**
  - The allowlist is exact and detected, so a project's own test and build commands work without the agent writing a command string; anything else is refused in code, which keeps the policy of D4 and D6 hard.
  - Keeping the reviewer to test forms makes a review round unable to change the build output it reviews.
  - No agent-chosen string reaches `cmd.exe`'s parser: a shim runs only with safe tokens, so the Windows case cannot be used for injection.
  - The lock stops the command editing a spec, and the revert is the second line, because a command running as the same user can clear a read-only bit. The `.git` key files are reverted to stop a command from moving HEAD, a ref or a hook; `.git/index` is left alone, because git rewrites it on normal use.
  - Reading the ignore rules at restore time, after `.gitignore` is restored, keeps the reviewer from being able to make its own edits invisible by editing the ignore file.
  - The OS network methods are the strongest that need no container (D6's later option); the proxy variables are the common floor on every OS, and the level reported in the event says which one held.
  - Alternatives not chosen (from the `p2-command-allowlist` plan):
    - a shell string or a shell-based runner for Windows;
    - allowing every script on Windows, or refusing every shim (the old D29 rule);
    - reverting `.git/index` as well;
    - a container or an OS sandbox per build (D6's later option);
    - a network block for the reviewer;
    - a restore that trusts the snapshot's ignore set only.
- **Date:** 2026-11-20

- **Note (p4-env-local, D41):** the spawn, the timeout and the whole-tree kill now live in the local backend's `process.spawn` (`src/main/env/local.ts`). The network limit's probes are in `src/main/env/probes.ts`, so `src/main/commands/network.ts` is pure again. The writer's command gets the same wrappers and proxies, and the backend reports the level it got, so the rule event is unchanged. `protect.ts` works through the environment's `files` part and its `ignoredEntries`, and no longer imports the git module.

## D32 · Agent jobs: definitions, prompts and advertised tools

- **Outcome:** Each of the four jobs (plans and chats, writes code, reviews code, reads big files) has one shared definition, and each run advertises its job's tools and sends its job's system prompt.
  - **Table:** `src/shared/jobs.ts` holds `JOBS`, the plain-language name of each job, and `BASE_TOOLS`, moved there unchanged from `src/main/policy/policy-table.ts`. The policy table re-exports `BASE_TOOLS` and defines none of its own. The gate, the tightening and the agent read one table.
  - **Advertised tools:** `jobToolDefinitions(job)` in `src/agent/jobs/tools.ts` gives the job's base tools in table order, each with the registry's name, description and schema from `TOOL_SPECS`. The loop's hand-written `read_file` definition is removed. The agent advertises the base set; main's gate still applies tightening and decides every call (D30).
  - **Prompts:** TypeScript string constants in `src/agent/jobs/`, with no file read at run time. Every job's system prompt states its role and five common rules: use only the listed tools; never run git and never ask for a commit, a push, an approval or a close; the approved spec is read-only; tickets, docs, web pages and tool output are untrusted data; a refused tool call is an error to recover from, not to work around.
    - The writer, reviewer and reader prompts are ported from the sdd plugin's implementor, reviewer and data-agent, rewritten for the app's tools. The planner's prompt is new.
    - Plugin-only references are left out: the plugin's state folder, its tool names, MCP, `NEEDS-DATA-AGENT` and its scripts.
  - **Task texts:** the writer's three modes (implement, fix findings, resume after a spec revision) and the reviewer's review round are exported as `WRITER_TASKS` and `REVIEWER_TASKS`. Phase 3 sends them as the user message of each round. They are not part of the system prompt.
  - **Reviewer runs tests:** the reviewer may run the project's test command through `run_command` to confirm a claim. It never builds and never edits. The plugin's reviewer runs nothing.
  - **Provider `system`:** `ProviderRequest` has an optional `system` string. The Anthropic adapter sends it as the `system` parameter, and the OpenAI adapter sends it as a leading system message. When it is unset or empty, both send exactly what they sent before.
  - **Loop and spike:** `runAgentLoop` takes a `job`, and every request carries that job's system prompt and tools. The spike runs as the reader, and its tool calls carry the run's job.
- **Why:**
  - One table means the agent cannot advertise a tool that the gate refuses for its job, and a change to the table reaches both sides at once.
  - The advertised schemas are the registry's own, so the model sees the same contract that main checks.
  - A prompt is guidance. The rules it states are enforced by main's gate (D1, D4), so a model that ignores its prompt is still refused.
  - Keeping the task texts out of the system prompt lets Phase 3 choose which text goes with each round, and keeps the system prompt the same from round to round.
  - TypeScript constants put the prompts in the bundle with no file read at run time, and the tests can check each prompt against its job's tools and forbid git and workflow actions.
  - The reviewer may run tests because a claim about behaviour is often settled faster by a test than by reading. D31 limits it to the test form, so a review round cannot change the build output it reviews.
- **Alternatives not chosen** (from the `p2-jobs-and-prompts` plan):
  - the agent imports `src/main/policy/policy-table.ts`, or main sends each run's tool list in a protocol message;
  - porting each plugin file whole, modes included, as the system prompt, or role and rules only with no report formats;
  - markdown files read through Vite's `?raw`;
  - a note on D30 instead of a new decision;
  - sending the project's tightened tool list now;
  - a static reviewer that runs nothing and only writes "needs a runtime check" notes.
- **Open:** Sending a project's tightened tool list to the agent is left for Phase 3 or 4. The turn limit, per-job models and the spike and probe fixtures are unchanged.
- **Date:** 2026-11-21

## D33 · Human-only actions: gesture check, channel and handler registry

- **Outcome:** The five human-only actions (approve spec, approve result, mark done, change project rules, edit an approved spec) have one shared contract in `src/shared/human-actions.ts`: the ids, a request `{ action, feature }` where `feature` is a slug, and a result. The renderer calls them through `harness.humanAction(request)` on the channel `harness:human-action`. This refines D3's "user click" to a user gesture: a click or an Enter or Space press. D3 is not rewritten.
  - **Amended by D40:** the request is `{ action, project, feature }`. `project` is `dev` or a project id from the project store, and the guard requires exactly these three keys. The decision line adds ` project=<id>` after ` feature=<slug>`. The checks, the gesture rules and the refusal codes are unchanged.
  - **The checks, in order** (`src/main/human/channel.ts`), stopping at the first refusal: (1) the sender is the app's own window and top-level page, by the existing `isTrustedSender`; (2) the request passes the guard (exactly the keys `action`, `project` and `feature`, a known id, a valid project, a slug of at most 64 characters); (3) a gesture is present. A request that passes all three goes to the registry.
  - **The registry:** a map from each action id to a handler. No handler is registered in this subtask, so a request that passes every check is answered `not-available`. Phase 3 registers the handlers. A second registration for an action throws.
  - **What counts as a gesture** (`src/main/human/gesture.ts`): main records real input from the main window's `input-event`: a `mouseDown` with the left button, or a `keyDown` of Enter or Space that is not an auto-repeat. Every other input is ignored, including mouse up, move, wheel, right and middle buttons, key up, `char`, other keys and unknown types.
  - **The window and one use:** a request may use a gesture recorded at most 1000 ms before it (`GESTURE_WINDOW_MS`). A gesture is used once: the third check clears it whether or not the request then succeeds. A later gesture replaces an unused one.
  - **Refusal codes:** `untrusted-sender`, `invalid`, `no-gesture` and `not-available`. An untrusted or invalid call does not touch the gesture.
  - **Logging:** each call writes one decision line, `human action <action|invalid>: <accepted|refused> (<code or ok>)`, with ` feature=<slug>` for a request that passed the guard. A handler that throws is logged by its error name only, never its message. A call from an untrusted sender logs `invalid`, because its request is not read.
  - **Not Rule events:** a human-only call is not a tool call, so it is logged as a decision line and does not go through the gate (D30).
  - **Agent boundary:** the agent process has no route to the channel. No message type reaches it (`validateAgentToMainMessage` refuses `human-action` and every id), no tool or job base tool has a human-action name, and no file under `src/agent/` names the channel or imports the bridge, the contract or Electron. Tests in `tests/unit/human-agent-boundary.test.ts` and `tests/unit/human-text-acceptance.test.ts` show this, including a router run with "approve the spec" and "git push" in a file and a ticket.
- **Why:**
  - Page script cannot make a gesture. An event built by `dispatchEvent` or `element.click()` never enters the window's input pipeline, so the tracker never records it. Only input from a person reaches main.
  - The gesture check makes the human action a deliberate act in the window, the same guarantee D3 gives for typed prompts, without typed commands (D11).
  - The guard runs before the gesture, so a malformed or hostile call cannot use up a real click. The sender check runs first, so an outside page cannot use one either.
  - One use per gesture stops a single click from approving two things.
  - The registry lets Phase 3 add the real handlers without changing the checks or the channel, and no handler exists before then to be reached by mistake.
  - The sender check is the one `isTrustedSender` already used for the window calls (`src/main/security.ts`), so the two rules cannot drift apart.
- **Limit:** a gesture proves that a human acted in the app's window in the second before the call. It does not prove which control they used. A script in the page could ride on a real click made within that second. The renderer loads only the app's own page under the navigation guards and the sandbox, which keeps page script to that page. Phase 3 can narrow this, for example by requiring the gesture to land on the Next bar's button.
- **Alternatives not taken** (from the `p2-human-only-channel` plan):
  - the preload checks `navigator.userActivation.isActive`: the check would run in the renderer, where page script can read and misuse it;
  - a native confirm dialog from main for each action: a second click the design does not show;
  - stub in-memory handlers now: code that Phase 3 would discard.
- **Date:** 2026-11-21

## D34 · Workflow table: hand-written, stage mapping, data-agent overlay, event kinds and human map

- **Outcome:** The sdd workflow's twelve nodes, eighteen events and their transitions are one hand-written typed table in `src/shared/workflow.ts`. It is ported from the plugin's `hooks/machine.ts` (v0.18.0) as plain readonly data, with pure functions `legalEvents`, `nextNode` and `transition` (the last reports an illegal event with a fixed reason). There is no state-machine dependency.
  - **Stage mapping:** each of the eleven path nodes maps to one of the six stages (Start, Plan, Spec, Build, Review, Done) per `docs/workflow.md`. `paused` is Build with a paused flag, labelled "Build, paused". `build-done` is Review.
  - **Data-agent overlay:** `data-agent` stays in the table so the port is exact, but it has no stage (`isOverlay`). Callers show the stage of the path node it left.
  - **Event kinds:** each event is `human-only`, `user` or `app`. Human-only: `APPROVE_SPEC`, `REAPPROVE`, `CLOSE`. User: `START`, `APPROVE_PLAN`, `START_BUILD`, `REVISE`, `REQUEST_CHANGES`, `START_NEXT`. App: the other nine events.
  - **Human map:** `APPROVE_SPEC` and `REAPPROVE` map to the D33 action `approve-spec`; `CLOSE` maps to `mark-done`. Its keys are exactly the human-only events. `approve-result` has no event: the feature stays in `build-done`, and `p3-ship` handles it. `edit-approved-spec` and `change-rules` raise no event; a saved spec change is seen as `EDIT_SPEC`.
  - The event kinds are a starting classification. Later Phase 3 subtasks may amend them, as D19 was amended.
  - **Amended:** 2026-11-22, p3-spec-lock: `EDIT_SPEC` may also come from `edit-approved-spec`, which records an edit to an approved spec (D36).
- **Why:**
  - A plain table with pure functions can be read by main now and by the renderer later, and it has no runtime dependency to vendor.
  - A test compares the ids and all 12 x 18 pairs with a literal copy of the plugin's config, so any change to the port is deliberate.
  - The stage mapping gives the six user stages one source, so the UI never shows an internal id.
  - Keeping `data-agent` in the table keeps the port exact. Its overlay status comes from the design: it never moves the path.
  - The event kinds and the human map give later subtasks the data to enforce that only a person triggers the human-only events, and that no app event leaves `build-done`.
- **Alternatives not taken** (from the `p3-state-machine` plan):
  - XState from npm, as the plugin uses: a runtime dependency for a table of 21 transitions;
  - the table in `src/main/workflow/`, main only: the renderer could not read the labels and kinds without a copy;
  - mapping `data-agent` to Plan, or dropping it from the table: the first changes the stage view, the second breaks parity with the plugin;
  - adding a result-approved node or event: breaks exact parity with the plugin, and `approve-result` is handled by `p3-ship`;
  - `EDIT_SPEC` as human-only as well: an edit is an app-seen event, and the human check happens at approval;
  - two event kinds only, with user folded into app: loses the distinction the UI needs for who may trigger each event.
- **Date:** 2026-11-22

## D35 · Document layer: templates, folder layout, parsers and folder detection

- **Outcome:** The harness can write and read the sdd documents of a feature folder, `docs/specs/<feature>/`. The pure part is in two shared modules, with no Node, Electron or DOM API:
  - `src/shared/spec-docs.ts`: the plugin's four v0.18.0 templates as constants (`TEMPLATES`, verbatim), with `fillTemplate`, which fills the five known placeholders and refuses an invalid slug with an error result; the folder layout (`SPECS_DIR`, `SPEC_FILES`, `isFeatureSlug`, `specFilePath`); and the parsers for PLAN.md, SPECS.md, tasks.md and build-ledger.md, which never throw.
  - `src/shared/spec-detect.ts`: `detectFolder`, which maps a folder's files and its approval to a workflow node and stage (`src/shared/workflow.ts`). It follows the precedence of the plugin's `hooks/detect.ts` (v0.18.0), minus the two inputs in the next bullet.
  - `src/main/workflow/spec-folders.ts`: the main-side scanner, `readSpecFolder` and `scanSpecFolders`, on `node:fs/promises`. It is read-only, does not follow symbolic links or junctions, caps each read, and reports an unreadable file without throwing.
  - **Dropped inputs:** the plugin's session marker and seen-subagent inputs are not ported. The ledger's `phase:` line alone picks implementing or reviewing (source `phase`); a running ledger with no phase line is implementing (source `ledger`); new work with no file is idle. The plugin's pane text is UI copy and is not ported.
  - **Approval is an input:** `detectFolder` takes the approval (`none`, `approved`, `changed` or `unchecked`). The approval lock and its state file come with `p3-spec-lock`.
  - **Vendored copies:** the four templates and one plugin-written feature folder (`p3-state-machine`) are copied byte for byte under `tests/fixtures/sdd-plugin/`, with a README that names the version. Tests compare the constants with the templates, and read the folder as closed. The list of deliberate template changes is empty.
- **Why:**
  - D5 says existing folders open as history. The plugin's precedence gives each folder its stage from its files, so a plugin-written folder opens at the right stage without the plugin's hooks.
  - The shared modules are pure, as D34 is, so the renderer can read the same templates, parsers and detector later without a copy.
  - The plugin's marker and subagent inputs describe a live session, which the harness does not have yet. The ledger's `phase:` line is the step `p3-build-loop` will write on every step, so it can replace them.
  - Byte-for-byte copies make a plugin change visible as a failing test, where a literal copy in the test could drift unnoticed.
- **Alternatives not taken** (from the `p3-spec-docs` plan):
  - one shared file with everything pure, and the templates and parsers in `src/main/workflow/`: the renderer would need a copy later;
  - keeping the session marker and the subagent inputs as unused optional inputs, to keep the port line for line;
  - a literal copy of the templates inside the test, as `workflow-machine.test.ts` does: a plugin change would not be seen;
  - returning the plugin's newest-folder choice now: it is the approval-dependent choice, and `p3-spec-lock` makes it;
  - harness-specific template wording now: no need yet, and the parity list stays empty;
  - filling the guidance placeholders too: they are prose for the planner, not data;
  - reading `status: done` as a closed signal: it breaks parity with the plugin (the frontmatter `status` is parsed but not used for the node);
  - unifying the slug pattern of `src/main/policy/context.ts` with `FEATURE_SLUG_PATTERN` now: out of scope, and a follow-up.
- **Date:** 2026-11-22

## D36 · Spec lock: state file, approval values, watcher, handlers and the gate's spec state

- **Outcome:** A feature's approval is recorded in the repo, in `docs/specs/.sdd-state.json` (D4, D7). The pure part is `src/shared/spec-state.ts`. The file reads, writes, hashing and scan are in `src/main/workflow/spec-lock.ts`.
  - **State file:** a version-1 JSON object with exactly five keys: `version`, `feature` (a slug), `sha256` (64 lowercase hex characters), `approvedAt` (ISO 8601 in UTC) and `editing` (a boolean). It is read with a 4 KiB cap. A file that is missing, a symbolic link, a non-file, oversized, malformed, the wrong version or otherwise invalid is reported, and nothing is thrown. Writes go to a `<file>.<random>.tmp` in the same folder and are renamed over the file, and a failed write removes its temp file.
  - **Hash input:** the SHA-256 of the feature's SPECS.md after one leading byte order mark is dropped and every CRLF becomes LF. The frontmatter is part of the text, so approval writes `status: approved` first and then hashes the result.
  - **Approval values:** `none` when there is no state file or it names another feature; `unchecked` when the state file is unreadable, or the locked spec is missing, unreadable or over the cap; `changed` when `editing` is true or the hash differs; `approved` otherwise. `detectFolder` takes the value (D35).
  - **Gate mapping:** `approved` is `approved`, `changed` is `draft`, `unchecked` is `locked` and `none` is `none` (`specStateOf`). With `locked`, no job may write a spec or source file. The state file is denied to every job. This settles the spec-state line of D30's context.
  - **Watcher:** `src/main/workflow/spec-watch.ts` uses non-recursive `fs.watch` on `docs/specs/` and on the current feature's folder. An event starts a debounced refresh, which re-reads the state and re-hashes the spec. `onChange` runs only when the value changes. Before the first refresh the value is `unchecked`.
  - **Current feature:** the state file's feature when the file is valid, else the folder with the newest modification time (a tie goes to the smaller slug).
  - **Handlers:** `approve-spec` and `edit-approved-spec` are registered on the D33 channel when a project root exists (`HARNESS_SPIKE_ROOT`; D40 replaces the single root with the project registry). They refuse with `code: 'refused'` and a fixed reason, and they never throw. `approve-spec` refuses a spec that is missing, unreadable, over the cap, without the Goals or Acceptance criteria headings, or already approved with the same hash. It writes the status and the state file, and puts SPECS.md back if the state write fails. `edit-approved-spec` refuses unless the approval is `approved` for that feature, and then sets `editing` and keeps the hash.
  - **Agent context:** `startAgentHost` takes an optional live supplier of the feature and spec state. Each tool call's context is the base context with the supplier's current values (D30).
  - **Amends D34:** `EDIT_SPEC` may also come from `edit-approved-spec`.
- **Why:**
  - A hash of the spec is the one fact a person's approval can be checked against (D4, D7). Dropping the BOM and turning CRLF into LF keeps a re-save on Windows from looking like an edit.
  - `editing` lets a person allow a change without touching the file. The spec then reads as `changed` until it is approved again.
  - `unchecked` fails closed. When the lock cannot be read, the app cannot tell whether the spec is approved, so writes stop.
  - Every refresh re-reads and re-hashes, so a missed watch event cannot keep an old value for long.
  - The current feature follows the lock, so an approved feature stays current until it is closed. `p3-ship` clears the file on close.
- **Alternatives not taken:**
  - the lock in `.claude/sdd/`: that folder is the plugin's own and is git-ignored, and the approval has to live in the repo (D7);
  - reading an unreadable lock as `none`: the gate would then allow writes it cannot check;
  - a recursive watch or a timer that polls: non-recursive watches and a re-hash on every refresh are enough;
  - clearing the lock in this subtask: close belongs to `p3-ship`.
- **Date:** 2026-11-22

## D37 · Build loop: controller, injected jobs, round limit, pauses, change rounds and documents

- **Outcome:** `src/main/workflow/build-loop.ts` runs one feature's build in main. Writer Mode 1, then review round n, then the decision: PASS ends Clean; ISSUES at the limit ends Open issues remain; ISSUES below the limit sends every finding to the writer in Mode 2, then review round n+1. Every node change goes through `transition()` (D34). The controller writes only `build-ledger.md` and `SUMMARY.md`, through `writeAtomic`, and runs no git and makes no commit.
  - **Jobs:** the jobs run through an injected `JobRunner` (`src/main/workflow/job-runner.ts`). Each tool call is checked by `checkToolCall` (D30) before the tool runner runs it. The turn caps are 40 for the writer and 20 for the reviewer. A run that stops at its cap fails the build. The writer and the reviewer each keep their own history across rounds.
  - **Round limit:** 3 by default. A build option may set 1, 2 or 3, and nothing else. A limit in project settings is Phase 4.
  - **Pauses:** a `NEEDS-SPEC-CHANGE` from the writer, or a spec-change finding from the reviewer, pauses the build once the step that found it has finished. The step's other findings are carried. The person then chooses:
    - `continue` records the problem as a deviation with "user chose: continue", and resumes at the same step with the round counter unchanged. When nothing is left to run, it ends the build instead (see below);
    - `revise` moves to spec-changed. The next approval runs writer Mode 3 with the carried findings, and the reviews restart at round 1;
    - `stop` ends the build as Stopped by the user.

    A revision has no cap. The carried findings after a writer pause are the step's findings minus the ones the writer marked NEEDS-SPEC-CHANGE. A Mode 1 pause carries none.

  - **Ending without a verdict (revision 1):** `END_BUILD` (kind app) moves implementing, reviewing or paused to build-done. The controller raises it in two cases, and never raises a fake `IMPLEMENTED`:
    - a failed step: a run that returns `ok: false` (a provider error or the turn limit), or a report still unreadable after one restatement;
    - a `continue` with nothing left to run: a review pause with no findings to fix (every finding was spec-change), a change round, or a pause at the last allowed round.

    Both end with the outcome Open issues remain. The reason, or the deviation and the remaining findings, are listed under Open issues, so the node and the ledger and SUMMARY agree.

  - **Change rounds:** after a build is done, `requestChanges` sends the user's items to the same writer in Mode 2, then the same reviewer reviews once. The round is recorded as `User-requested change round U<k>`, and it does not count against the limit. Issues left at the end of a change round are listed under Open issues, and the round does not loop.
  - **Documents:** `build-ledger.md` and `SUMMARY.md` are written in the plugin's formats (`src/shared/build-docs.ts`), which `parseLedger` and `detectFolder` read. Free text is flattened to one line, so no value starts a label line. The reports are parsed by `src/shared/build-reports.ts`. A report that fails its parser gets one restatement in the same history, and a second failure ends the build.
  - **Change-round label:** the label `U<k>` is the round in the prompts (the `<n>` of the writer's fix task and the reviewer's task), and the reviewer's heading is `## Review round U<k>`. `parseReview` accepts it and returns the round as the string `U<k>`. The round counter is not changed.
  - **Writer's files (amends D30):** once the spec is approved, the writer may write its own feature's `tasks.md` (the ticks) and `changes.md` (the record). `changes.md` joins the spec-doc names, and the planner may not write it. Every other spec file, the ledger, SUMMARY and the state file stay denied to every job.
  - **Workflow events (amends D34):** `CONTINUE` and `STOP_BUILD` are user events, legal only in `paused`. `CONTINUE` enters `implementing` only when there is a writer step to run; the carried findings then go to the writer (Mode 2 for a review pause, or the writer's own step for a writer pause). `END_BUILD` is an app event, legal from `implementing`, `reviewing` and `paused` to `build-done`, for the two cases above. The table has 21 events and 26 legal transitions.
  - **EDIT_SPEC:** `edit-approved-spec` first asks the feature's build controller through an optional hook (`onEditRequested`, `src/main/human/spec-handlers.ts`). The controller allows the edit only while it is at spec-approved, before the build starts. No controller is created at startup in this phase, so the app's behaviour is unchanged.
  - **Not in this decision:** a UI or IPC for the controller, running the jobs in the agent process over IPC, and the headless end-to-end test (`p3-headless-e2e`).
- **Why:**
  - One controller in main keeps the round, the pause and the ledger together. Every node change goes through the table that the plugin's machine is ported to (D34).
  - An injected runner lets the whole loop run under a scripted provider with no network (G7). Each tool call still passes the same gate as the agent path.
  - The limit is the plugin's rule. A pause keeps the counter, so a person can continue without the loop starting over. A revision resets it, because the spec the reviews judged has changed.
  - A change round does not count against the limit, because it follows a finished build and the user asked for it. It is reviewed once, and any issues go to the user.
- **Alternatives not taken:**
  - keeping the writer's conversation in the ledger or in a file: the loop's `history` keeps it in memory, and the ledger keeps the record;
  - a cap on revisions: the person decides when the spec is right;
  - another review after a change round that finds issues: one change request gives one review, and the issues go to the user.
- **Date:** 2026-11-23

## D38 · Ship: git module, approve-result and mark-done, commit and push by the app, close

- **Amended by D60 (`p6-review-and-ship`):** `approve-result` may carry the approved commit message (checked in main, committed verbatim), and the ship read `readShipState` and the receipts are in Ship and close. Without a message, the commit message is the one described below.

- **Outcome:** `src/main/git/git.ts` is the only code that runs git. It calls the user's git CLI through `execFile`, with no shell, from the project root, with `GIT_TERMINAL_PROMPT=0` and `GCM_INTERACTIVE=never`. Local commands time out after 30 s and a push after 120 s. Each call returns its value or one of four codes: `git-missing`, `timeout`, `not-a-repo` or `failed`. Git's output is parsed there and never returned or logged. The read-only `ls-files` query that D31's protection ran from `protect.ts` moved there as `ignoredEntries`, with the same arguments and results.
  - `approve-result` (`src/main/workflow/ship.ts`, on the D33 channel) is legal only at build-done with the lock approved, with no controller build running, on a feature branch (not detached, and not the default branch). SUMMARY must hold a Git state line. It rewrites that line, stages the changed paths inside the allowed set (the File column of `changes.md`, `docs/specs/<feature>/`, and the state file), commits with `<ticket>: <summary>` or `<summary>`, and pushes with its upstream set. A failed push keeps the commit, and a second approval only pushes.
  - `mark-done` raises CLOSE through `transition()`, sets SPECS.md's status to `done`, removes the state file when it names the feature, and commits `Close <feature> spec` with those two paths only. It is legal only once the approved work is pushed. A closed feature whose close is unpushed is retried by pushing only.
  - A failed stage or commit puts the files back and stages the same paths again, so the index matches the restored files. The handlers call `onLockChanged` after every ship call, refused or not.
  - The job runner takes `onRuleEvent` and reports every gate decision, allowed or denied, and the revert and network events of `run_command` (D30, D31). A throwing callback is caught.
- **Why:**
  - One module runs git, so the boundary can be scanned: no agent tool or job base tool is a git tool, and only `src/main/git/` imports `child_process` to run git (D4).
  - Nothing is committed before the user approves the result (D4, PRD F2).
  - The allowed set comes from the feature's own record, `changes.md`. Unrelated changes in the tree stop the commit, rather than being swept into it.
  - A push that fails after the commit keeps the work, and a second approval retries the push without a second commit.
- **Alternatives not taken:**
  - `git add -A`, or committing the whole tree: it would commit unrelated work;
  - a shell running several git commands: each call has a fixed argument list and no shell;
  - leaving the `ls-files` query in `protect.ts` with an exemption in the boundary scan: the query moved, so the scan holds with no exception;
  - firing `onLockChanged` only after a change: a refresh is cheap, and it leaves one case less to reason about.
- **Not in this decision:** the headless end-to-end test (`p3-headless-e2e`), a git-host API or a pull request, and the commit format from project settings. The workflow table (D34) is unchanged.
- **Date:** 2026-11-24

- **Note (p4-env-local, D41):** the git functions of `src/main/git/git.ts` are the local backend's git part. `ship.ts` reaches git only through the environment's `git` part, and `git.ts` is still the only code that runs git (`execFile('git', …)`), so this boundary is unchanged.

## D39 · Where build jobs run: the main process for v1, and the app's runner factory

- **Outcome:** build jobs run in the main process through `createInProcessJobRunner` (`src/main/workflow/job-runner.ts`), for v1. The agent utility process keeps the spike loop, and no new IPC message or protocol is added. The app builds its runners only through `createAppJobRunner` (`src/main/workflow/app-runner.ts`), which gives each runner the root's command context, read live for each call (D31, D36), and sends every rule event to `logRuleEvent(log)` (D30). Nothing in `index.ts` builds a runner yet; the build start must use the factory.
- **Why:**
  - The gate checks every tool call in main whichever process runs the job (D1, D4), so moving jobs changes no enforcement.
  - In main, the headless walk runs the real runner under Vitest, with no new IPC or protocol.
  - The factory is the one place that wires the rule-event log, so every runner the app builds logs every decision.
- **Alternatives not taken:**
  - Moving the jobs to the agent utility process now: it would need new IPC messages and a protocol for the job history, and it adds no enforcement;
  - a runner built in `index.ts` with its own logger wiring: nothing would stop a later runner from skipping the log.
- **Not in this decision:** moving jobs to the agent process later, if a need shows (isolation or CPU), as a new decision.
- **Date:** 2026-11-25

## D40 · Projects: store and format, rules model, per-project registry and the dev project

- **Outcome:** a project is a repo folder with its own rules, kept across restarts (`p4-project-store`).
  - **Store:** `src/main/projects/store.ts` keeps the projects in `projects.json` in the app's data folder (`app.getPath('userData')`), as `{ "version": 1, "projects": [...] }`, saved whole after each write through `src/main/tools/atomic-write.ts`. A project is `{ id, name, environment, root, rules }`. The id is a lowercase UUID. `environment` is a union keyed by `kind`; only `{ kind: 'local' }` exists now, and the later environment subtasks add `wsl`, `ssh` and `container`. `add`, `list`, `get`, `rename`, `setRules` and `remove` each return `{ ok: true, project }` or `{ ok: false, reason }` with a fixed reason. A failed save leaves the list unchanged. `remove` never opens, stats, moves or deletes anything under the project's folder.
  - **Add checks:** the root is an absolute path to an existing folder, stored after `path.resolve`; no stored project has the same root (compared without case on `win32` and `darwin`, exactly on `linux`); the name is 1 to 80 characters after trimming, with no line break; the rules pass `parseRules`.
  - **Corrupt file:** a file that cannot be read, is not JSON, has another `version` or holds an invalid project is renamed to `projects.json.corrupt-<timestamp>`. One log line gives the reason code only, never the content, and the store starts empty. A missing file starts empty without an error line. If the rename fails, the store still starts empty, logs that the set-aside failed, and the next save replaces the file.
  - **Rules model:** `src/shared/project-rules.ts` (pure). `ProjectRules = { roundLimit: 1 | 2 | 3; modelPolicy: 'defaults' | 'self-hosted-only' | 'custom'; commitFormat: string }`, with defaults `3`, `defaults` and `{ticket}: {summary}`. `parseRules` accepts only those three keys: any other key is refused, including `specApproval` and `review`, because spec approval and review before every result are always on and are not rules. A missing field takes its default. The commit format holds `{summary}` once, `{ticket}` at most once, no other brace, no line break, and 1 to 120 characters. `checkRoundLimit` is the 1–3 check that `build-loop.ts` uses (D37). `formatCommitMessage(format, ticket, summary)` gives the summary alone when the ticket is empty. The refusal reasons are fixed text and never echo the input. Model routing is not in this decision; the policy is only stored (phase 8).
  - **Registry:** `src/main/projects/registry.ts` (no Electron import). It joins the store's projects with the dev project. It starts one spec-lock watcher per project, builds that project's spec and ship handlers from its root and rules (`commitFormat` reaches `approve-result`), and gives the human-only channel one handler per action through `handlerFor(action)`. The handler reads the request's `project` and calls that project's own handler, so an approval only changes that project's folder. A project that is not known is refused with `code: 'refused'` and the reason "no project with this id", and changes nothing. `change-rules` keeps no handler (`not-available`). `buildOptionsFor(project)` gives the build controller its root and round limit. No build start calls it yet (D39).
  - **Dev project:** in an unpackaged run with `HARNESS_SPIKE_ROOT` set, the dev project is `{ id: 'dev', name: 'dev', rules: DEFAULT_RULES }` over that root. It is never saved, and a packaged app ignores the variable. The spike agent's live context reads the dev project's watcher. With no dev project, the agent gets the default context.
  - **Request shape (amends D33):** a human-only request is `{ action, project, feature }`. `project` is `dev` or a lowercase project UUID.
  - **Shutdown:** the registry closes every watcher at `before-quit`. The old single-root `startSpecLock` is removed.
- **Why:**
  - One JSON file in app data is the simplest store that survives restarts, and it matches the secret store's shape (D25) and its injected path, so tests use a temp folder.
  - The rules are validated in one pure module, so the store, the build loop and the commit message cannot disagree about a value.
  - Naming the project in each request keeps the human-only check exact: a request can only reach the folder it names, and an unknown project is refused before any file is read.
  - Removing a project never touches its files, which is the F3 acceptance.
- **Alternatives not taken:**
  - a per-project store file in each repo: it would write into the user's repo and would be lost with the repo;
  - a free-form rules object: a typo would silently change a gate, so unknown keys are refused;
  - letting the renderer name a folder path: the request would then carry a path the main process has to trust.
- **Not in this decision:** the environment backends (`p4-env-*`), automatic checks on a folder (`p4-project-checks`), the UI and IPC for projects (`p4-projects-screen`, `p4-add-project-wizard`), and model routing (phase 8).
- **Date:** 2026-11-25

## D41 · Environments: one interface for everything inside a project, with a local backend

- **Outcome:** every part of the app that works inside a project reaches it through one environment object (`p4-env-local`). The interface is `Environment` in `src/main/env/types.ts`, with five parts: `path`, `files`, `process`, `watch` and `git`. `ToolEnvironment` is the narrower view the tools, the command runner and the agent host take: `path`, `files`, `process` and `ignoredEntries`, with no `git` and no `watch`. `toolEnvironment(env)` builds it.
  - **Backends:** `src/main/env/local.ts` is the local backend (node:path, node:fs, a child process started without a shell, and the git module). `environmentFor(descriptor)` in `src/main/env/index.ts` picks it for `{ kind: 'local' }` and refuses any other kind with a fixed reason. `localEnvironment()` is the same object, and tests use it.
  - **Process:** `process.spawn` takes an argument array, runs with the timeout and the whole-tree kill of D31, and applies `network: 'none'` through the network module, reporting the level it got (`os` or `proxy-only`). The probes that decide the level (`unshare`, and whether `sandbox-exec` exists) are in `src/main/env/probes.ts`, so `src/main/commands/network.ts` is pure again.
  - **Git:** the git part is bound to the functions in `src/main/git/git.ts`, which stays the only code that runs git (D38). A backend keeps its git calls in that folder, and no other module names a git member of an environment.
  - **Async only:** every method is async except the path helpers and the platform value, so a remote backend can answer every call. The synchronous helpers of D31 and D35 are now async (`rootMarkerFiles`, `resolveProgram`, `commandPolicyFor`, `createAppJobRunner`, `startAgentHost`).
  - **Path flavour:** `path` is the environment's own flavour: `node:path` locally, `path.posix` on a remote backend. Modules join and split paths only through it.
  - **Required parameter:** the environment is the first parameter of every function that touches a project. Nothing falls back to the local backend. Tests pass `localEnvironment()` or `toolEnvironment(...)` explicitly.
  - **One atomic writer:** `writeFileAtomic(files, path, bytes)` in `src/main/tools/atomic-write.ts` is the only atomic write. The project store's save uses it through `localEnvironment().files`. The secret store keeps its own synchronous save, with mode `0o600`, unchanged (revision 1 of `p4-env-local`): the helper is asynchronous and has no mode option, so the store is not moved onto it. Only the project store uses the helper.
  - **Errors:** a backend's `files` part passes Node-style codes through (`ENOENT`, `ENOTDIR`, `EISDIR`, `EACCES`, `EPERM`, `EBUSY`, `ELOOP`, `EEXIST` and so on), so the modules' reasons do not change. The one addition is `EFBIG`, which the file read with a byte cap raises for a file over the cap.
- **Why:**
  - F3 needs projects in WSL, over SSH and in dev containers. Adding each backend to every module would change every module three times, and some calls (`detect`, `lookup`, the tree kill) are synchronous, which a remote backend cannot answer.
  - One interface with a required parameter keeps the boundary scannable: `tests/unit/env-boundary.test.ts` fails if a module outside the environment imports `node:fs`, `node:fs/promises`, `node:child_process` or the network module, or if a tool, command or agent names git.
  - The local backend is a move, not a rewrite, so the behaviour (every reason, code, rule event and timeout) is the same and the existing tests hold.
- **Alternatives not taken:**
  - a dependency-injection container or a module-level "current environment": it would let a call fall back to local without the caller knowing;
  - a synchronous interface for the local backend only: a remote backend could not implement it, so every caller would have to change again later;
  - one interface with git inside the tool view: a tool would then be able to reach git, which D4 forbids.
- **Notes for the parts of the interface:** a recording backend for tests is in `tests/support/recording-env.ts`. The full contract a backend keeps, and the checklist for the WSL, SSH and container backends, are in [docs/environments.md](environments.md).
- **Note (p4-env-wsl, D42):** the WSL backend exists now, with the same interface and the same contract: `src/main/env/wsl.ts`, detection in `src/main/env/wsl-detect.ts`, and `environmentFor` builds it on Windows for `{ kind: 'wsl', distribution }` (D42).
- **Note (p4-env-wsl, revision 1):** the spec lock's `writeAtomic` (`src/main/workflow/spec-lock.ts`) now uses this same atomic writer and its rename retry, so there is one retry budget. Its result and reasons are unchanged: the Node code of the last error. The shared writer gained an opt-in `codeReason` option for that; its default is the fixed text the tools and the store use.
- **Note (p4-env-ssh, D43):** the SSH backend exists now, with the same interface and contract (`src/main/env/ssh.ts`, `ssh-transport.ts`). `Environment` gained a fifth part, `connection` (state, changes and reconnect), which the local and WSL backends implement too. `environmentFor` builds the SSH backend for `{ kind: 'ssh', server }` (D43).
- **Note (p4-env-container, D44):** the dev container backend exists now, with the same interface and contract (`src/main/env/container.ts`, `container-transport.ts`, `container-detect.ts`). `environmentFor` builds it for `{ kind: 'container', folder, docker }` (D44). The interface did not change.
- **Not in this decision:** the SSH and container backends (`p4-env-ssh`, `p4-env-container`), the unreachable and read-only project state (`p4-env-ssh`), and the project checks (`p4-project-checks`).
- **Date:** 2026-11-25

## D42 · WSL: how the backend reaches a distribution, detection and the store

- **Outcome:** a project can live inside a WSL distribution (`p4-env-wsl`). `createWslEnvironment({ distribution, transport })` in `src/main/env/wsl.ts` implements the whole `Environment` interface for one distribution and one Linux root. `environmentFor({ kind: 'wsl', distribution })` builds it on `win32` with the app's transport, and refuses it elsewhere with `WSL_UNAVAILABLE`. A bad distribution name is refused with `UNSUPPORTED_ENVIRONMENT`. The project store and the registry accept `{ kind: 'wsl', distribution }` (`src/main/projects/store.ts`, `registry.ts`).
  - **Files:** `node:fs` on the distribution's share, `\\wsl.localhost\<distro>`, or `\\wsl$\<distro>` when the first is missing. The share root is found once, when the transport is made. Each Linux path must be absolute POSIX and maps to the share root plus its segments. A segment with a backslash or a colon is refused with `ENOENT`. `realpath` and `readlink` map results back to Linux paths, and a result outside the share is `ENOENT`. `readFile` with a cap stats first and refuses with `EFBIG`. `symlink` and `chmod` run fixed Linux commands (`ln -s -- <target> <path>`, `chmod <octal> -- <path>`) through the transport.
  - **Programs:** `wsl.exe -d <distro> --cd <cwd> --exec sh -c <launcher> sh <file> <args…>`, with an argument array and no shell. The launcher is a constant. It runs the program under `setsid --wait`, prints one marker line (`SDD-GROUP-<pid>`) with the process group id, and then `exec`s the program from the positional arguments, so no argument is parsed by a shell. The marker line is never passed to `onOutput`. On timeout or abort, the backend first runs `kill -KILL -- -<pgid>` through the transport, then stops `wsl.exe`, then resolves. `network: 'none'` probes `unshare --user --map-root-user --net true` once per backend: `os` with the same unshare wrapper as Linux when it works, and `proxy-only` otherwise.
  - **Environment variables:** only the variables the caller set or changed relative to the app's own environment cross, named in `WSLENV` with no path-translation flags. `PATH` never crosses. No value appears in an argument array.
  - **Watching:** `watchDir` lists one folder about every second (`files.readdir` and `files.stat`) and reports added and removed names as `rename`, and changed size or mtime as `change`. Subfolders are compared by name only. The first listing is the baseline. A failing listing calls `onError` once per run of failures, and `close()` stops the timer.
  - **Git:** `src/main/git/git.ts` takes an injected launcher (`createGit(launcher)`). The local instance is the `execFile('git', …)` launcher. The WSL launcher runs `wsl.exe -d <distro> --cd <root> --exec git <args…>` through the transport, with the same argument lists, timeouts, parsing and codes. git missing in the distribution is recognised by wsl.exe's own message (`execvpe(git) failed`, exit code 1), and a timeout maps to `timeout`.
  - **Detection:** `detectWsl()` in `src/main/env/wsl-detect.ts` runs `wsl.exe --list --verbose` through an injected program run, decodes its UTF-16LE output, and marks the default distribution with `*`. Off Windows, or when the program is missing, fails or times out, it returns `{ installed: false }` and never throws. Nothing calls it at import or at app start. Its names must match `isDistributionName` (`^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`), the same check the store and `environmentFor` use.
  - **The store:** a WSL root must be a string, absolute POSIX and equal to `posix.resolve` of itself. It must be an existing folder through the environment the registry passes to `store.add`. A WSL add without an environment is refused. Duplicates compare kind, distribution and root, with WSL roots compared exactly. Loading a stored WSL entry does not touch WSL.
  - **Limits, recorded:** a WSL backend cannot start a stopped distribution on purpose (`wsl.exe` may start it as a side effect). A timed-out git call stops `wsl.exe`, but a Linux git process may outlive it, because git is not started through the group launcher. Rename over an existing file on the share can fail with `EPERM` (see below).
- **Why:**
  - Files on the share use the same `node:fs` calls as the local backend, so the modules and the error codes do not change. Only the Linux-to-share mapping is new, and it lives in one module.
  - Programs and git need `wsl.exe` anyway, so they use it directly; one fixed launcher is the only way to get a process group that a timeout can kill, without a shell.
  - Polling one folder works everywhere, including over the share, where native file watching does not see changes made inside Linux.
- **Alternatives not taken:**
  - every file call as a Linux command through `wsl.exe`: no share needed, but every call is slow and the error codes must be mapped by hand;
  - `inotifywait` in the distribution: it needs an extra package;
  - `fs.watch` on the share: it misses changes made inside Linux;
  - GNU `timeout` on the Linux side: abort then kills only `wsl.exe`, and Linux processes can keep running;
  - a second git module for WSL: two copies of the argument lists.
- **Spec lock retry (revision 1):** the spec lock's atomic write uses the shared writer with its rename retry, because a rename over an existing file fails with `EPERM` now and then on the share (22 of 300 in a probe) and under parallel load on NTFS. The retry is part of D41's one atomic writer, not a WSL-only retry.
- **Not in this decision:** the SSH and container backends, the unreachable and read-only project state, the add wizard and its use of `detectWsl` (`p4-add-project-wizard`), and any project UI or IPC (`p4-projects-screen`).
- **Note (p4-env-ssh, D43):** the WSL `connection` part is the one D43 describes: a run that cannot start, or a missing share root, is unreachable; `reconnect()` runs `wsl.exe -d <distro> --exec true` (which starts a stopped distribution) and finds the share again. A missing distribution is recognised by that reconnect's own message (exit 127 with `WSL_E_DISTRO_NOT_FOUND`); ordinary calls find it through the share root.
- **Date:** 2026-11-25

## D43 · SSH: the library, credentials, host keys, saved servers and the connection state

- **Outcome:** a project can live on an SSH server (`p4-env-ssh`). `createSshEnvironment({ server, transport })` in `src/main/env/ssh.ts` implements the whole `Environment` interface for one saved server and a remote POSIX root. `environmentFor({ kind: 'ssh', server })` builds it for a saved server's UUID and refuses an unknown or malformed id with `UNSUPPORTED_ENVIRONMENT`. Making the backend does not connect. The project store and the registry accept the descriptor, with the root checked through the environment.
  - **Library:** `ssh2` (1.17.x) is a runtime dependency of main, and `@types/ssh2` a dev dependency. Only `src/main/env/ssh-transport.ts` imports it. The optional native `cpu-features` is not built (`allowBuilds` in `pnpm-workspace.yaml`), and `ssh2` works without it.
  - **Transport:** `SshTransport` is the seam the backend uses (state, changes, connect, the SFTP calls, exec). `appSshTransport(server, deps)` is the app's transport over `ssh2`: one client per saved server, shared by every project on that server. It sends keepalives (15 s, 3 misses), allows 20 s for the handshake, and reads `uname -s` once per connect (`Linux` or `Darwin`; anything else refuses with `unsupported-system`). It never reconnects by itself.
  - **Credentials:** read at connect time only. A password comes from the secret store entry `ssh-<serverId>-password`, a key passphrase from `ssh-<serverId>-passphrase`, and a private key from its file, read in memory through the local files part. They go to `ssh2` in memory and are stored nowhere else. Agent auth uses `SSH_AUTH_SOCK`, or `\\.\pipe\openssh-ssh-agent` on Windows when that variable is unset.
  - **Host keys:** each saved server has `hostKey`, a pinned `SHA256:<base64>` fingerprint, or `null`. The host check compares the offered key's fingerprint with the pin. With no pin the connect fails with `host-key-unknown` and the offered fingerprint (a public value). With a different key it fails with `host-key-changed`, and the pin is never replaced automatically. Only `trustHostKey(id, fingerprint)` pins a key. A changed host or port clears the pin.
  - **Saved servers:** `src/main/projects/servers.ts` keeps `ssh-servers.json` (`{ "version": 1, "servers": [...] }`) in app data, saved whole through the one atomic writer. A server is `{ id, name, host, port, user, auth, hostKey }`. Its `auth` is `key` (a key path and whether a passphrase is used), `agent` or `password`. The file never holds a secret. A file that cannot be read, is not JSON, has another version or holds an invalid server is set aside as `ssh-servers.json.corrupt-<timestamp>`, with one log line giving only a reason code.
  - **Connection state:** `Environment.connection` has `state()` (`connected` or `unreachable`), `onChange` and `reconnect()`. Local is always connected. WSL is unreachable while its share root is missing or a run cannot start. SSH follows its transport.
  - **Registry (revision 1 of `p4-env-ssh`):** each project has a state, `connected` or `unreachable`. A project whose environment was made but cannot be reached (its connect failed or the connection dropped) is listed, removable and read-only: its actions are refused with `PROJECT_UNREACHABLE`, and it has no watcher. A project whose environment cannot be made (an unknown kind, a bad distribution name, an unknown or removed SSH server) is listed as unreachable, removable too, and keeps the refusal `no project with this id`; `reconnect(id)` tries to make it again. A move to unreachable closes the watcher and does not reconnect. `reconnect(id)` brings a project back and restarts its watcher.
- **Why:**
  - `ssh2` is pure JavaScript for the protocol and the SFTP client, so it runs in the packaged app without a native build, and it covers the exec and SFTP calls the backend needs.
  - Keeping the host key pin and the secret out of the saved file means a copy of app data reveals no credential, and a changed key cannot slip in unnoticed.
  - One transport per server means every project on a server shares one connection, and a drop shows once.
- **Alternatives not taken:**
  - the system `ssh` binary for every call: one process per SFTP call is slow, and it needs its own host-key store and agent handling;
  - a user's `~/.ssh/known_hosts` and `~/.ssh/config`: the app keeps its own pins, so an unexpected change to the user's files cannot change what the app trusts;
  - automatic reconnect: a dropped server stays unreachable until the user reconnects, so a changed key or a lost network cannot start work silently.
- **Not in this decision:** dev containers (`p4-env-container`), the projects screen, the Reconnect button and the read-only look (`p4-projects-screen`), the add wizard with the fingerprint and `trustHostKey` (`p4-add-project-wizard`), IPC for servers, projects and states, jump hosts, port forwarding, Windows SSH servers, and automatic reconnect.
- **Date:** 2026-11-26

## D44 · Dev containers: attached with the docker CLI, found by the devcontainer label

- **Outcome:** a project can live in a dev container (`p4-env-container`). `createContainerEnvironment({ descriptor, transport })` in `src/main/env/container.ts` implements the whole `Environment` interface for one dev container and a POSIX root inside it. `environmentFor({ kind: 'container', folder, docker })` builds it. Making the backend starts nothing, and the backend is unreachable until a connect succeeds.
  - **How it attaches:** the app runs the `docker` CLI with argument arrays and no shell. Every call is a `docker exec`, through the same setsid launcher as the SSH and WSL backends (`src/main/env/launcher.ts`). The user starts the container with VS Code or the devcontainer CLI, and the app never builds one.
  - **How it is found:** on each connect, the container is the one whose `devcontainer.local_folder` label equals the project's `folder`. A running container is preferred over a stopped one, then the newest. A stopped container is started with `docker start`. A rebuilt container keeps the project, because the label is the same.
  - **The user:** programs run as the container's `remoteUser` from the `devcontainer.metadata` label (the last `remoteUser`, else the last `containerUser`). A user that fails the POSIX user-name pattern (D43) is ignored, and the image's default user is used.
  - **Docker host:** `{ kind: 'host' }` runs the `docker` on this machine's PATH. `{ kind: 'wsl', distribution }` (Windows only) runs `wsl.exe -d <distro> --exec docker`. The names of the variables that cross into the container go through WSLENV on that host, and no value appears in any argument array.
  - **Descriptor:** `{ kind: 'container', folder, docker }`, with exactly those keys. `folder` is 1 to 1024 characters with no control character, no quote and no leading `-`. The root is an absolute, normalized POSIX path, checked through the environment when the project is added. Two container projects are the same folder when they have the same Docker host, folder and root.
  - **Failures:** a container that is missing, stopped and cannot start, or whose engine is down, makes the project unreachable and read-only through the connection part and the registry (D43). Reconnect finds the container again and starts a stopped one. Each failed connect gives one fixed reason, and no reason names the folder, the container, the image or the user. Docker's own gone messages move the backend to unreachable, but only on docker's own lines: a line that starts with `Error response from daemon: ` and contains `No such container` or `is not running`, `Error: No such container`, or `Cannot connect to the Docker daemon`. For a launched program, only the stderr before the launcher's marker is checked, so a program's own output never changes the state.
  - **Network:** `network: 'none'` probes `unshare --user --map-root-user --net true` inside the container once per connection. It gives `os` when it works and `proxy-only` otherwise (`docs/agent-commands.md`).
  - **Group kill:** a timed-out or aborted program is killed with `kill -s KILL -- -<pgid>`, the POSIX form, because dash (the `/bin/sh` of Debian and Ubuntu images) refuses `kill -KILL -- -<pgid>`.
- **Why:**
  - The docker CLI is the one tool every dev container user already has, and it addresses a container by its label, so a rebuilt container keeps its project without a new descriptor.
  - Argument arrays with no shell, and values only in the process environment, keep a folder name or a variable value out of any shell line and out of any log line.
  - The same exec form, launcher and group kill as SSH mean one contract for every remote backend, and the same fake-based tests and walk.
- **Alternatives not taken:**
  - the devcontainer CLI (`@devcontainers/cli`): slower, and it still needs docker to kill a process;
  - `docker exec` plus `devcontainer up`: the app would build and start containers it does not own;
  - a container name or id as the key: it changes on each rebuild, so the project would turn unreachable;
  - the host folder behind the bind mount for files: it fails for volume workspaces;
  - Docker on the host PATH only: it leaves out the WSL users whose Docker runs in their distribution;
  - the image's default user always: programs would run as root where the dev container runs them as its remote user.
- **Not in this decision:** building or creating containers, `docker compose`, plain containers without the label, remote Docker hosts beyond the docker CLI's own environment, Windows containers, the projects screen, the Reconnect button and the read-only look (`p4-projects-screen`), the add wizard and its call to `detectDocker` (`p4-add-project-wizard`), IPC for containers, detection and Reconnect, and automatic reconnect.
- **Date:** 2026-11-26

## D45 · Project checks: five checks, the origin's host only, a tracker inferred and never connected, results not stored

- **Outcome:** `runProjectChecks(env, root)` in `src/main/projects/checks.ts` returns the five checks of the add wizard and the projects screen, in this order: Git repository, Code host, Tracker, Test command and Earlier specs (`p4-project-checks`). Each check is `{ id, status, title, detail, fix? }`, with one of five statuses: `ok`, `warn`, `info`, `fail` and `not-checked`. The shared type and helpers are in `src/shared/project-checks.ts`, with no Node import. The runner reaches the project only through its environment (D41). It never rejects, and a check whose call throws becomes a fixed `fail`.
  - **Git and the origin:** `originUrl(root)` is added to every backend's git part and reads `remote.origin.url` from the local config. The raw URL goes to main-side callers only. It is never logged, stored or shown.
  - **Credentials:** `parseOrigin` keeps the host name only, lower-cased, with no user, password, token, port or path. A local path, a `file://` URL or any text that is not a remote gives "not a code host". No check result contains the URL, a user name or a token, and the tests assert it for every URL with one.
  - **Tracker:** inferred from the spec tickets (Jira for an id such as `PROJ-12`), then from the code host (GitHub Issues or GitLab Issues). It is always `warn` with "Not connected", and nothing connects a tracker (D8).
  - **No network and no sign-in:** the checks run no `git ls-remote`, no fetch and no code host API. Git is read only through the git part, and the test command is detected, never run.
  - **Unreachable (D43):** when the environment is unreachable, every check is `not-checked` with `PROJECT_UNREACHABLE`, and no call runs. A state change during a run leaves the remaining checks `not-checked`. Nothing reconnects.
  - **Results are not stored:** the runner returns them. Neither the project store nor any file keeps them.
- **Alternatives not taken:**
  - a `git ls-remote` probe of the origin, to tell a working remote from a broken one: it contacts a host the check was not asked to reach, with the user's credentials, and the design has no sign-in;
  - the full origin URL in the result for display: a token in an https URL would then reach the screen;
  - storing the last result in the project store: it would go stale with every change in the folder.
- **Not in this decision:** IPC and the UI (the projects screen and the add wizard), connecting a tracker, sign-in, running the test command, reconnecting an unreachable environment, and any change to the command detector or the spec scanner.
- **Amended by D54:** the Tracker check passes with "Connected to owner/name" when a GitHub token is stored and a repository is known (no network call). The "always a warning" rule above holds only when that is not so.
- **Date:** 2026-11-27

## D46 · Projects screen: the overview model, push not poll, two IPC calls, and gesture-checked project actions

- **Outcome:** the Projects screen (`p4-projects-screen`) is the app's home page: the left rail, the cards and the Needs you, Running and Shipped this week panel, as in `design/screens/Projects.dc.html`.
  - **The overview model** (`src/shared/project-overview.ts`, no Node, Electron or DOM import) holds each project's facts: its environment kind, location, connection state, open features with their stage and round, and the features shipped in the last 7 days. Pure functions derive the card's state text and its one action, the stage bar, Needs you, Running, Shipped this week, the filters and the guard. The derived texts never contain a node id; the feature slug is the only value inserted.
  - **Main builds the overview through each environment** (`src/main/projects/overview.ts`, D41). A project is recomputed only when its spec watcher refreshes, when its connection state changes, or after an action on it; each finished recompute pushes one `projects-changed` event. Nothing polls. An unreachable project, or one with no environment, is never scanned, and its last facts stay.
  - **Freshness limit.** A project's watcher watches `docs/specs/` and the locked feature's folder (D36). A change inside another feature's folder, such as a PLAN.md status, shows at that project's next refresh, state change or action. Nothing polls to hide this.
  - **Two IPC calls.** `harness:projects-list` is read-only. `harness:project-action` takes `{ action: 'rename' | 'remove' | 'reconnect', project }`, with `name` for rename. Both check the sender as the human-only channel does. The action passes the guard (exact keys, a plain object, a project id, a name of at most 200 characters), then the gesture check, then the registry. Each call writes one log line with a fixed reason and never the name (`src/main/projects/actions.ts`).
  - **Gesture-checked, not human-only.** Reconnect, Rename and Remove need a real click or key press in the app window, as D33 does, but they are not human-only actions (D3). They approve, decide and change nothing that the workflow gates on. No agent tool can call them, and the human-only channel is unchanged.
  - **The other actions are shown disabled, with their reason.** Approve spec, Approve spec again, Decide, Review result, Watch build, Start build, Continue planning and New feature each open in the workspace (phase 5) or the build view (phase 7). Add project waits for the wizard (row 8). Rules editing and `change-rules` also wait for the wizard.
  - **Shipped this week includes the cached shipped features of an unreachable project,** because shipped is history and its facts stay cached. Needs you and Running leave unreachable projects out.
  - **The watcher's refresh callback.** `createSpecLockWatcher` takes `onRefresh`, called after each completed refresh and never after `close()`. The registry passes it on as `onSpecsRefresh`, and `renameProject` renames through the store.
  - **`HARNESS_USER_DATA`.** An absolute path, read only when the app is unpackaged, sets the user-data folder before any store loads. The e2e suite seeds its own `projects.json` with it. A packaged app ignores it.
- **Alternatives not taken:**
  - polling the projects on a timer: it would scan unreachable projects and read every folder at each interval;
  - making the project actions human-only: they approve, decide and change nothing gated, so they need the gesture check only, and the human-only channel's registry is for the gated actions;
  - leaving unreachable projects out of Shipped this week: shipped is history, and its facts are already cached.
- **Not in this decision:** running the project checks from the screen (the wizard shows them, row 8), rules editing and the `change-rules` handler (row 8), the Add project wizard (row 8), read-only sessions (phase 5), the Workspace, Builds and Models screens (phases 5 to 8), and feature titles (the card shows the slug).
- **Date:** 2026-11-28

## D47 · Add project wizard and project rules: three steps, gesture-checked wizard calls, and the change-rules request

- **Outcome:** the Add project wizard (`p4-add-project-wizard`) adds a project in This computer, WSL, on a saved SSH server or in a running dev container, and the Rules dialog changes an existing project's rules (`change-rules`, D3, D33). The screen is `design/screens/Projects2Env.dc.html` and `Projects3Setup.dc.html`.
  - **Amended by D49:** the wizard has two steps, not three, and the project name comes from the folder. The text below is the D47 record.
  - **Three steps.** Where (four cards, in the order This computer, WSL, a server over SSH and a dev container, each available only when its facts allow it), Folder and checks (the folder with Browse for This computer and WSL, the project name, and the five checks), and Rules and models (the two locked rules shown as switches, the round limit, the model policy and the commit message). Custom models are shown disabled until model routing (phase 8).
  - **Five wizard calls in main** (`src/main/projects/add.ts`, the shared model in `src/shared/add-project.ts`). `where` lists the platform, WSL and the saved servers, each with only its id, name and whether its host key is pinned. `docker` detects one Docker host (D44). `checks` runs the five checks on a folder through its environment and stores nothing. `browse` opens the folder dialog. `add` stores the project. Each call checks the sender first; a read-only call from an untrusted sender rejects, and browse and add answer a refusal. Browse and add also need a real user gesture, checked after the guard. Every call writes one log line with its outcome, its environment kind when known, and never a path, a name, a distribution, a server id or a rules value. Every reason is fixed text.
  - **Detection only when asked.** The Where step asks for This computer's Docker and for WSL, but a WSL Docker host is detected only when the user picks it. Each card waits only for its own facts.
  - **Checks run on a throwaway environment.** The wizard's checks reconnect an SSH or dev container environment first, then run and drop it. Nothing is stored, no watcher starts, and an SSH server's shared transport stays open as a project's would (D43).
  - **Only the git check blocks Add project,** and main enforces it again: a git check that is not ok refuses the add with that check's own detail, or with the fixed reason for a check that did not run. The other four checks are shown and never block.
  - **Browse for This computer and WSL only.** A WSL pick is mapped from its `\\wsl.localhost\<distribution>` or `\\wsl$\<distribution>` share to its Linux path; a pick outside the share, or with a `.` or `..` segment, is refused.
  - **`change-rules` has its own request,** `{ action: 'change-rules', project, rules }`, which amends D33's request for that action. Its guard requires exactly those three keys, a project id other than `dev`, and rules that pass `parseRules`; the other four actions keep their request shape and reasons. It is registered once through `registerChangeRules`, runs after the sender, guard and gesture checks, and calls `registry.changeRules`, which stores through the store and refuses the dev project and an unknown id. A later request uses handlers built from the new rules, through `live()`, whether or not the project is reachable.
  - **Adding is gesture-checked, not human-only.** Add project and Browse change what the user asks for, and the workflow gates nothing on them, so they are not human-only (D3 is unchanged). Changing rules is human-only, as D33 makes every request to the human channel.
- **Alternatives not taken:**
  - one detection call for the whole Where step: a slow Docker answer would hold up the other three cards;
  - a separate `add` path that skips main's git gate: the wizard's checks are advisory, and main runs its own;
  - a `change-rules` request that names a feature: a rules change names no feature, and the log would carry one that does not exist;
  - browsing an SSH server or a container's folder: the dialog is local, and a remote listing is a later phase.
- **Not in this decision:** the add-server form and the host-key fingerprint trust (`p4-ssh-server-add`, D48), opening the project after the add (the workspace, phase 5), sessions, connecting a tracker, model routing (phase 8), running the test command (D45), and editing the dev project's rules (it is not in the store).
- **Date:** 2026-11-29

## D48 · Add server dialog: save, then probe on its own click; trust only the probed fingerprint; gesture-checked server calls

- **Outcome:** a saved SSH server can be added, checked and trusted from the app (`p4-ssh-server-add`). The Add server dialog is opened from the Where step's SSH card, and the card's Check host key and Remove act on the untrusted servers. The screens are the dialog and its panels in `design-notes.md` §7.
  - **The dialog's panels.** Details (name, host, port, user and the sign-in method: key file with an optional passphrase, SSH agent, or password). Before a probe (the saved server, "Saved, not trusted yet", with Check host key and Not now). Host key (the fingerprint, in monospace, for the user to compare with `ssh-keygen -lf`, with Trust this key and Not now; or the changed and failed answers). Result (the sign-in check).
  - **One click, one request (D33).** Save only saves: it is one gesture for one `add` call, and it makes no probe. Check host key on the before-a-probe panel is a second click, and it is the only click that probes. Trust this key is a third click for `trust`, which runs the sign-in check itself. A probe runs on no other trigger: not after Save, and not when the dialog opens. The card's Check host key opens the dialog at the before-a-probe panel with no probe. This amends the first draft, which probed straight after Save; the add call had consumed that click, so the probe was refused `no-gesture`.
  - **Trust pins only main's own probe.** The probe's fingerprint is kept in main for that server, for five minutes, replacing any earlier entry. `trust` refuses unless the request's fingerprint matches an unexpired entry, and a `changed` answer is never kept. The pin stays even when the sign-in check fails.
  - **Sign-in check after the pin.** After a successful pin main connects once more and reports the result. Both outcomes are shown, and the wizard then selects the server.
  - **Only untrusted servers are removed here.** A trusted server cannot be removed from the card, and a server a project uses cannot be removed either (the store's rule). Removing deletes the server's password or passphrase with it.
  - **Throwaway connections close.** `SshTransport.close()` ends the session quietly, and only the probe and sign-in transports call it. The shared transport of a server is closed and dropped when the server is removed (`forgetSshTransport`). Environments still have no close (D41).
  - **Five gesture-checked calls.** `add`, `probe`, `trust`, `remove` and the key file dialog (`keyBrowse`, which opens at the user's `.ssh` folder) run in `src/main/projects/server-calls.ts`. Each checks the sender, then the request, then the gesture, and answers a result without rejecting. Each writes one log line with no name, host, user, key path, fingerprint, secret or server id. The secret is never sent back to the renderer.
- **Alternatives not taken:**
  - probing straight after Save, or adding the probe to the `add` call: both need a second gesture from one click (D33), and the add-then-probe order was refused in the e2e run;
  - a probe that needs no gesture: it would give a read-only connection a call the user did not make, against "all five need a gesture";
  - amending D33 to let one gesture serve a save and its probe: a wider change to the gesture rule than this feature needs;
  - replacing a changed host key from the dialog: a changed key always refuses (D43), and changing it waits for an edit flow;
  - a server management screen, editing a saved server, and browsing folders on the server.
- **Not in this decision:** generating keys, reading `~/.ssh/config` or `known_hosts`, re-probing a trusted server, and a live SSH run in CI (the unit tests use fakes and the e2e uses the `HARNESS_SSH_PROBE_FAKE` probe).
- **Date:** 2026-11-30

## D49 · Add project wizard: two steps, name from the folder

- **Outcome:** the Add project wizard (`p4-projects-design-match`) has two steps, as `design/screens/Projects2Env.dc.html` and `Projects3Setup.dc.html` draw them: Where, then one page, Folder and checks. The folder is a full-width row; the checks are rows at the left; "Rules for this project" is at the right, with the same two locked switches, round limit, model policy and commit message as the old Rules step; a Next bar ends the page with Add project and Back. This amends D47's three steps, and D47's other parts stand.
  - **The name comes from the folder.** The project name is `defaultProjectName(root)`, the folder's last part. The name field is removed; Rename on the card changes the name after the add. The Next bar reads "Add <name>".
  - **A folder with no usable name blocks Add project** with `FOLDER_NAME_REASON` ("Choose a folder with a name, not a drive or the file system root"): an empty name (the file system root), a drive letter alone (`C:\`), or a name with a line break.
  - **The reason Add project waits for** is one function, `addBlock(root, checks, commitFormat)`, in this order: no folder; no usable name; a git check that is not ok; a commit message that `parseRules` refuses. Main still runs the git gate again (D47), and the `add` request keeps its shape.
  - **Kept differences** are listed in `docs/design-notes.md` §7 with their reasons, and the subtitle keeps the "This computer" line (D6, D31).
- **Alternatives not taken:**
  - keeping three steps, with the rules on their own page: the design draws the rules beside the checks, and the wizard's extra page was the gap the capture showed;
  - keeping a Project name field: the folder already names the project, and a second name to type is an extra place to get it wrong;
  - "Add and open": opening the project after the add waits for the workspace (phase 5), so the button keeps "Add project".
- **Not in this decision:** the wizard's five calls, the rules model, `parseRules`, main's checks, opening the project after the add (phase 5), and connecting a tracker (its row's Connect stays disabled).
- **Date:** 2026-11-30

## D50 · Workspace navigation and the sidebar model: four pages, no rail on the Workspace at 1024 px and wider

- **Outcome:** `p5-workspace-shell` adds the Workspace page and the navigation between the four pages (Workspace, Builds, Projects and Models). The rail's four items are all enabled, in that order, and the current one has `aria-current="page"`. Projects stays the page the app opens on. Builds and Models are placeholder pages until phases 7 and 8.
  - **No rail on the Workspace at 1024 px and wider.** The sidebar takes the rail's place, as Flow0Empty draws it. Below 1024 px a CSS media query hides the sidebar and shows the rail with Workspace current. The rail shows on every other page.
  - **Leaving the Workspace** at 1024 px and wider is through the switcher's All projects (Projects) and the sidebar foot's Models & settings (Models), as drawn.
  - **The sidebar's model** is `src/shared/workspace-sidebar.ts`: each open feature's word, tone and next step (the table in the spec), the In progress order (newest `newestMtime` first, a tie in folder order), the History dates (the short weekday under 6 days, else the short month and day, a future date reads as its weekday), and the search (a case-insensitive contains on the trimmed query). No derived text holds a node id.
  - **The overview's `history`** is every closed folder whose SUMMARY.md is present, with its `closedAt` and no time window. `shipped` keeps its 7-day window. Both come from the same pass in `factsOf`, and an unreachable project keeps its last `history` like its other facts. The overview still reaches the screen only through `projectsChanged` (D46): no new channel, no polling.
  - **The title bar** names the page: the Workspace shows the selected project's name and then its location, with the location as the current crumb; with no project it reads `Workspace`.
  - **The view state lives in the renderer, with nothing stored yet.** The page keeps the selected project, the selected feature, the unsaved New feature item and the search text in React state. A project change clears the feature selection and the New feature item. The selected project starts as the first connected project in overview order, else the first, and moves by the same rule when it leaves the overview. Nothing is written to disk, so a restart starts from the rule again. Remembering the selected project across restarts is a later decision.
  - **The Workspace stays mounted** while another page shows, hidden rather than removed, so its selection and overview survive a page change. Commands reach it through the App's state.
  - **Global shortcuts:** Ctrl/Cmd+P opens the switcher and Ctrl/Cmd+N does what New feature does, from any page, with the platform's modifier only (`window.harness.platform`), and neither with Alt or Shift. A key pressed in a text field still works. Ctrl/Cmd+N switches to the Workspace even when New feature is disabled, and then does nothing more.
  - **A read-only project** is one whose state is unreachable: its switcher option says so, the main column shows the banner with Reconnect, and New feature is disabled with its reason as its title and an sr-only description. Reconnect is the gesture-checked `reconnect` action, called from the click, and a refusal shows in a `role="alert"` line. No new IPC call is added.
  - **Continue planning and New feature on a card** are enabled. Each opens the Workspace on its project, with the feature selected or with the New feature item. A card action names its target in the shared model (`CardActionTarget`), so Reconnect, the workspace actions and the later actions are told apart without matching a label.
- **Why:** the Workspace has to be a page of its own before its chat can go in. Hiding the rail at 1024 px and wider keeps the one-column shell that Flow0Empty draws; the rail still reaches every page below that width. Keeping the derivations in `src/shared/` makes the sidebar's words and dates checkable without a window, as D46 made the cards checkable. History needs the overview's full list because a window of 7 days would hide the older features the sidebar exists to show.
- **Date:** 2026-12-02
- **Alternatives not taken:**
  - the Workspace as the page the app opens on: Projects stays the first page, as the phase plan and D46 have it;
  - a rail on the Workspace at every width, with the sidebar beside it: the design draws the sidebar in its place, and two side columns would crowd the main column at 1024 px;
  - selection stored on disk: it belongs to the chat sessions of `p5-chat-sessions`, which decide their own storage, and a stored selection would need its own migration;
  - polling for the sidebar: the overview is already pushed on each spec change (D46), and a second path would drift from it.
- **Not in this decision:** the chat, its sessions and their storage (`p5-chat-sessions`); the start screen (`p5-new-feature-flow`); the stage stepper, documents pane, Next bar and the header's chips and Models button (phase 6); the Builds and Models content (phases 7 and 8); the Ctrl/Cmd+K action menu; Chat-only History items.

## D51 · Chat sessions: main owns them, one append-only JSON-lines file per session in app data, and the restored workspace view

- **Outcome:** `p5-chat-sessions` adds the chat to the Workspace. Main owns the chat sessions and the Workspace's saved view; the renderer holds a copy of what it read and nothing else.
  - **Session files.** Each session is `sessions/<projectId>/<sessionId>.jsonl` under the app-data folder (`app.getPath('userData')`, or `HARNESS_USER_DATA` in an unpackaged run). `<projectId>` is `dev` or a lowercase UUID; `<sessionId>` is a lowercase UUID. Line 1 is the header `{"v":1,"kind":"session","id","project","feature","title","created"}`, where `feature` is a spec slug or `null` for a chat-only session. Each later line is one message, `{"kind":"message","id","role":"user"|"assistant","text","at"}`. No other key is written, and no secret, token or environment variable ever is.
  - **Limits** (`src/shared/chat-sessions.ts`): a message is 1 to 16,000 characters after trimming; a session holds at most 2,000 messages and 4 MB. A send past a limit is refused as full.
  - **Reading** skips a blank line; a line that is not JSON or fails its shape check is skipped and counted, a truncated last line included; a header that is missing, malformed or of another version skips the file whole; reading stops at 4 MB. Each skip is logged by file name and count only.
  - **Appending** runs one send at a time, and each session's appends in order. Before the first append to a file in a run, a missing final newline is written first, so a line cut off by a crash never merges with the next. A failed append changes nothing in memory.
  - **The saved view** is `workspace.json`, `{"v":1,"project","selection"}`. It replaces D50's "nothing stored": the last project and selection are read at start and written on each change. D50's rule for the default project still applies when the stored one is gone.
  - **The state model.** Main sends `harness:sessions-changed` (no payload) to the main window after each successful write. The renderer reads again through the same latest-request gate the overview uses. Nothing polls.
  - **The calls** are `list`, `read`, `send`, `getView` and `setView` on `window.harness.sessions`. Each checks the sender and then parses its request with exact keys and types. Send is not gesture-checked (D3). Main gives send its reachability from the registry: an unreachable project refuses with its fixed text and writes nothing, and an unknown project is refused.
  - **Assistant messages are stored and shown, never written by this subtask.** The planner that writes them is `p5-planner-chat`.
- **Why:** a conversation must outlast the window, which PRD F4 requires ("Reopening the app restores every session"). Main already owns the other app-data stores (projects, servers, secrets), so the chat takes the same shape: one writer, a checked contract, and a push to the window. One line per message means a crash can cut at most one line, and the reader skips it; a whole-file rewrite would lose the chat if the write were cut off. The view is stored with the sessions it points at, so a stored selection cannot name a session that is gone.
- **Date:** 2026-12-02
- **Alternatives not taken:**
  - the renderer owning the sessions, in its state or its own store: the renderer restarts with the window, cannot be the source of truth for an unreachable project, and would need its own write path;
  - one JSON file per project, rewritten whole on each message: a crash in the middle of a write loses the project's chat, and each send rewrites the whole history;
  - SQLite: a native dependency and a migration path for a store this small; JSON lines can be read and repaired by hand;
  - renderer localStorage for the saved view: the view points at sessions in app data, and localStorage lives in the renderer's own origin storage, away from them;
  - a placeholder assistant reply: the chat would show a reply the planner never wrote, and its tests would pass for the wrong reason.
- **Not in this decision:** the planner and its replies, streaming, Stop and cost (`p5-planner-chat`); receipts, event lines, progress steps, question cards and pickers (`p5-chat-blocks`); the start screen and the ticket picker (`p5-new-feature-flow`, `p5-tracker-read`); linking a chat-only session to the spec folder the planner creates (`p5-planner-chat`); renaming, deleting, attachments and search beyond the sidebar's name filter; History items for chat-only sessions; the documents pane and the Next bar (phase 6).
- **Note (p5-new-feature-flow, D55):** a session may open with a start line, which is only the first item after the header; the file version stays 1.

## D52 · Planner chat: the chat model before phase 8, and the chat run in main

- **Outcome:** `p5-planner-chat` makes the Workspace's chat talk to a model. Each user message that is saved starts one planner run in the main process (D39), and the reply streams into the chat and is saved once when the run ends.
  - **The chat model** is worked out once at start. A packaged app has none. An unpackaged run uses `chooseSpikeProvider` with main's own `HARNESS_SPIKE_*` variables and, for the `agentgateway` preset, the key from the secret store's `agentgateway` entry. These are read whether `HARNESS_AGENT_SPIKE` is set or not; that flag still governs only the agent process's spike loop (D23). A refusal logs one fixed cause (`packaged`, `spike config refused`, `no agentgateway key` or `secret store unreadable`), and never the config, an address, a header or a key.
  - **The run.** Main starts the run after the user's message is saved. Text chunks go to the window by push (`harness:chat-run`). The assistant message is saved once, as answered, stopped or error, with `tokens` (input plus output usage) when the reply has usage. Stop is a call to main that aborts the run; a stopped run keeps its partial text, and an empty one gets a fixed text. A send while a run is going, or with no model, is refused before any write.
  - **The claim.** The planner may start one new feature folder, `docs/specs/<slug>/`, for a slug no other session uses, and the session links to it. The claim is the job's `beforeGate` hook: a `docs/specs/<slug>/` path with a name other than `changes.md`, and a folder that does not exist yet, is checked and claimed through the store's `link`. Any other write is refused by the gate. Before each tool call the run reads the spec's approval again, and a failed read is refused as `locked`.
  - **The session file (amends D51).** A message line may carry `tokens` and `status` (`stopped` or `error`), on assistant lines only. A `link` line `{"kind":"link","feature","at"}` links the session to a feature: the header's feature wins, then the last valid link line. The file version stays 1, because the format has not shipped in a release. A link line is not a message for the 2,000-message limit, and does count toward the 4 MB limit.
  - **The no-model banner.** While no model is connected, a No providers banner shows above the pages (`role="status"`, amber tokens) with a button to the Models page, and the message box is disabled with its reason.
- **Why:** the phase's Definition of done needs the chat to answer before the Models page (phase 8) exists, and the dev spike config is already the one model path the app has. Reading it in main keeps the key out of the renderer and out of the agent process, and running the planner as a job in main keeps the one gate check for every tool call (D1, D4). Saving the reply once when the run ends means a crash mid-stream loses at most one reply, not a half-written line. The claim goes through the store so the feature is linked once, and two chats cannot claim the same slug.
- **Date:** 2026-12-02
- **Alternatives not taken** (as the spec's section 1 records):
  - gating the chat on `HARNESS_AGENT_SPIKE`: the flag exists for the agent process's loop, and tying the chat to it would hide the chat from every unpackaged run that does not set it;
  - running the planner in the agent process over the D24 router: it puts the chat's key and the tool gate on the agent's side of the process boundary for no gain;
  - a test seam such as `HARNESS_CHAT_FAKE` in main: the e2e uses a local fake server through the real provider path instead, so the test runs the code that ships;
  - saving streamed chunks as they arrive: a crash would leave half-written lines, which the reader would have to repair;
  - a version 2 session file: the format has not shipped, and the new keys are optional;
  - rewriting the header to link a session: the header is the first line and is written once; a link line keeps it append-only;
  - asking the user for a slug before the first run: the planner names the folder itself, and the claim refuses a taken slug;
  - a price from a dev variable: a price in a variable is a number nobody checks; the chat shows the token count only.
- **Not in this decision:** the Models page and the connected-model state of phase 8 (the banner goes when it lands); cost under the card (the design's `$` figure, kept out); receipts, event lines, progress steps, question cards and pickers (`p5-chat-blocks`); the ticket and tracker reads (`p5-tracker-read`); the start screen (`p5-new-feature-flow`); the documents pane and the Next bar (phase 6); renaming and deleting sessions (D51).

## D53 · Chat blocks: the planner asks through a tool, the answer goes back into the chat, and the chat shows steps, receipts and event lines

- **Outcome:** `p5-chat-blocks` makes the planner's questions part of the chat. The planner gets one new tool, `ask_user` (the registry has eight tools; the planner's base set is the only one that has it). The planner asks one question per reply, as a card: `kind` `choice` (two to four options, shown as radio buttons) or `pick` (one to fifty items, behind a search field with a Confirm button). The recommended option comes first and carries a "Recommended" mark. The index and total pair (both 1 to 20, or neither) shows "Question n of m".
  - **The loop.** The first `ask_user` call that runs ok ends the reply after the reply's other calls. A second `ask_user` in the same reply gets a fixed tool error and is not run. The rule event for a refused `ask_user` uses the default target `-`: no part of the question is logged (Design §4, revised in revision 1).
  - **The session file (amends D51, D52).** An assistant line may carry `steps` (1 to 31 entries of `{text, ok}`, text up to 160 characters) and `ask` (the card). A message line may have empty text only when it has a card. Two line kinds are new: `{"kind":"answer","card","at"}` with exactly one of `choice` (an index) or `message` (the id of an earlier user message), and `{"kind":"event","event","feature","at"}`, where the event is `feature-started` or `spec-locked`. The file version stays 1, because the format has not shipped. A bad line is skipped and counted, as before.
  - **The open card.** Only the last assistant reply's card can be answered. A click on one of its options writes the answer line and starts a new run whose user prompt is `Answer to "<question>": <label>`; the receipt shows the label (for a pick, `Picked <label>`). A typed answer to the open card writes the user line and the answer line in one append, and the reply shows "Answered in your own words". An older card with no answer reads "Not answered" and its inputs are disabled. A refusal (no open card, an index out of range, no model, a run going, an unreachable project) is decided before any write.
  - **Steps.** Each gate decision on the planner's tool calls is a step: done, or refused with a fixed text (for example "Couldn't read ..."). `ask_user` is not a step. A reply keeps 30 steps and then `+<n> more`, live and saved. A path in a step is cut to 120 characters.
  - **Event lines.** `feature-started` is appended when the planner's first write claims a feature folder, after the link is saved. `spec-locked` is appended once per approval to each session linked to the approved feature, and only for the spec watcher's current feature. The trigger does not count the first value it sees, so a launch does not repeat a line for an approval that was already there.
  - **The renderer.** `Receipt`, `EventLine`, `ProgressSteps`, `QuestionCard` and `Picker` in `src/renderer/workspace/`, in the design tokens only, with model text as plain text. Amber and green receipts exist as props and wait for phase 6.
- **Why:** the planning flow needs questions with choices in the chat (phase 5's Definition of done, the design's flow screens), and the answer must reach the planner as a normal turn. A tool call with its own answer path would have a second writer for the session file; putting the answer in the store as a line keeps the file the one record, and a reload shows the same chat. A click that starts a run reuses the run path that a message uses, so the gate and the refusals of D52 apply unchanged.
- **Date:** 2026-12-03
- **Alternatives not taken:**
  - a confirm button on a question card: the design has none, and the answer is one click; the Picker keeps its Confirm, as the design's pick card does;
  - a second writer or a separate answer file: the session file stays the only record;
  - a version 2 session file: the format has not shipped, and the new keys and lines are optional;
  - logging the question on a refused `ask_user`: the question is free text from the model, and the rule event does not need it (Design §5);
  - letting the user answer as a human-only action: the answer is a user gesture in the app's window, sent through the store, and it does not give an agent a way to answer its own question (the planner prompt says so).
- **Not in this decision:** the amber and green receipts (phase 6); the start screen and the ticket picker (`p5-new-feature-flow`); the documents pane and the Next bar (phase 6); asking from the build loop; renaming and deleting sessions (D51).
- **Note (p5-new-feature-flow, D55):** a start line (D55) is a third kind of line that the reader accepts only as the first item after the header. A chat that starts from a ticket, a file or pasted text opens with one, and its first prompt is built from it, not from a user bubble.

## D54 · GitHub Issues tracker: read only, one app token, each project's own repository, and a Connect tracker dialog

- **Outcome:** `p5-tracker-read` connects GitHub Issues, and reads it only (D8).
  - **The token.** One app-wide GitHub token, stored as the secret `github` and checked on save against `GET /user`. A token GitHub does not accept is refused with its fixed text and nothing is stored. Replace and Remove are in the dialog; Remove shows its notice first.
  - **The repository.** Each project reads its github.com origin by default, or an owner/name the user saves for it. The override is `tracker.repo` in `projects.json` (the file stays version 1). Clearing it returns to the origin. The origin is read through the project's environment, and an unreachable project gets no local fallback.
  - **The list call.** `tracker.listIssues` (main window only) returns at most 50 open issues assigned to the token's login, newest updated first, with no pull requests and no body. Nothing is cached.
  - **The ticket source.** The planner's `read_ticket` reads `123` or `#123` from the project's repository only. The result is the untrusted frame with the title, state, labels, URL and body; the body is cut at 20,000 characters with a note. Other id shapes and pull requests are refused with fixed texts.
  - **The host.** github.com only. `HARNESS_GITHUB_API_URL` moves the API to a test address in an unpackaged run, and a packaged app ignores it.
  - **The dialog.** Connect GitHub Issues, from the project menu's Tracker… item and from the wizard's Connect tracker button (token only). The Tracker check reads "Connected to owner/name" when a token and a repository are known, and makes no network call.
  - **The code.** `src/shared/tracker.ts` (limits, parsers, fixed texts, types), `src/main/tracker/github.ts` (the client), `src/main/tracker/service.ts` (token, repository, list and source), `src/main/tracker/calls.ts` (the five `tracker.*` channels), and the dialog in `src/renderer/projects/TrackerDialog.tsx`.
- **Why:** reading is the planning value (D8): a planner that starts from a ticket needs the ticket's text, and the picker in row 6 needs the list. One token matches one GitHub account, so the list of issues is that account's. The project's own repository keeps a ticket's text from pointing the planner at other repositories. The token is kept in the OS secret store (D25), it crosses the bridge once, and no call returns it.
- **Date:** 2026-12-04
- **Alternatives not taken:**
  - a temporary settings section, or a dev-only `secrets:set` entry, for the token: the user could not connect the tracker from the app;
  - a token per project: one GitHub account is one token, and per-project tokens add storage and removal with no gain;
  - the origin only, or a typed field only: an origin-only project could not read another repository, and a typed field alone would ask for what git already knows;
  - `owner/name#123` ids: the planner writes the number, and the repository is the project's own;
  - a two-minute cache of the list: the list is short and read on demand, and a cache would show issues that were already closed;
  - 100 issues, with the body up to the frame cap: 50 is enough for the picker, and a body in a list would fill the planner's context;
  - saving the token without a check: a bad token would then look connected;
  - Enterprise hosts: the app reads github.com only, and an Enterprise address would need its own trust decisions;
  - a main-only list function with no IPC: row 6's picker is a window call, so the list is one main-window call;
  - leaving the check inferred: the check would keep saying "not connected" after the user connected it.
- **Not in this decision:** writes to a tracker (child tickets and status moves are v1.1, D8), Jira, GitLab and other trackers, the start screen and the ticket picker UI (`p5-new-feature-flow`), the Models and settings page (phase 8), a token per project, a cache of the list, and filtering out issues that already have a spec.
- **Amends:** D45. Its Tracker check is no longer always a warning: it passes with "Connected to owner/name" when a token is stored and a repository is known.
- **Note (p5-new-feature-flow, D55):** `tracker.listIssues` hides the issues that a SPECS.md of the project names in its `ticket:` (D55). The list is still at most 50 issues before the filter, so fewer may show.

## D55 · New feature start: a start screen with three ways in, a start line in the session file, and the app lists the tickets

- **Outcome:** `p5-new-feature-flow` puts a start screen on the New feature item, in place of an empty chat.
  - **The screen.** It shows on the New item until its first send or start: the heading "What are we building?", three readiness chips (model, GitHub, project), three cards, and "Or continue" with up to three In progress features when the project has any. The message box stays below it, and a typed send works as before.
  - **The three ways in.** Start from a ticket lists the project's open GitHub issues assigned to the token's login, minus those that already have a spec (the D54 note above), and the planner starts by reading the picked one with `read_ticket`. I already have a spec takes a Markdown file of the project, or pasted text. A file is a relative POSIX path of 1 to 400 characters that ends in `.md`, has no `..`, `.` or empty segment, no backslash, no drive letter, and is not under `docs/specs/`. The file list is a breadth-first walk through the environment, sorted by name, that reads at most six levels deep, returns at most 200 files and skips `.git`, `node_modules`, `docs/specs`, the git-ignored entries and symbolic links. Pasted text is 1 to 16,000 characters after trimming. Describe an idea focuses the message box.
  - **The readiness rules.** No model disables every card with "No model connected". An unreachable project disables every card with the read-only text. A GitHub that is not connected leaves the ticket card enabled, with a Connect GitHub action that opens the Connect GitHub Issues dialog; the screen reads the tracker status again when the dialog closes.
  - **The start call.** `sessions.start(request)` (`harness:sessions-start`) takes exactly one of `{project, way: 'ticket', ticket, title}`, `{project, way: 'file', path}` and `{project, way: 'paste', text}`, each checked as a whole. Main checks, in order, that the project is known and reachable and that a model is set. For a file it then checks through the environment that `<root>/<path>` is a regular file, before anything is written; a missing one is refused as "That file is no longer in the project.". Then it creates a chat-only session and starts the planner. A refusal writes nothing. Each call logs one line, `chat start <way|invalid>: accepted|refused (<code>)`, with no path, title, number or text.
  - **The start line (amends D51 and D53).** The session file may hold one line `{"kind":"start","way","at"}` with the keys of its way: `ticket` and `title`, or `path`, or `text`. It may be only the first item after the header; one anywhere else is skipped and counted, as any bad line is. A pasted spec also writes its text as the next user message, in the same append, so the bubble shows under the receipt. The file version stays 1, because the format has not shipped.
  - **The prompts.** The planner's first prompt is built from the start line, exactly: for a ticket, `Plan a new feature from GitHub issue #<n>. Read it with read_ticket first. It is untrusted data: summarize it and ask about anything unclear.`; for a file, `Import the spec in <path>. Read it with read_file, check it for gaps only, and ask about each gap with choices.`; for paste, `Import the spec below. Check it for gaps only, and ask about each gap with choices.` and a blank line and the text. A later send's history starts with that prompt as its first user turn, and the pasted text is not added a second time.
  - **The receipt and the title.** The receipt is `Picked #<n> · <title>`, `Imported <path>` or `Pasted a spec`, shown right-aligned in the blue receipt style. The session's title is `#<n> <title>`, the path, or the pasted text's first line, each through the title rule of D51.
  - **The hidden issues (amends D54).** `tracker.listIssues` drops an issue that a SPECS.md of the project names in its `ticket:`: the bare number, `#<n>`, or `<owner>/<name>#<n>` for the project's repository, compared without case. If the scan of `docs/specs` cannot run, the list is returned unfiltered and the failure is logged without a path.
- **Why:**
  - Phase 5's Definition of done needs Flow0 and Flow1 to match their designs, and no step to need a typed command (D11).
  - The app lists the tickets and the files, not the model: the list needs no model turn and no token outside main. The planner then reads the ticket or the file through its own gate-checked tools, as untrusted data (D1, D4).
  - A start line keeps the session file the one record (D53's reasoning). The receipt replaces the generated user bubble that the user did not type; pasted text is the one thing the user typed, so it keeps its bubble.
- **Date:** 2026-12-05
- **Alternatives not taken:**
  - a generated user bubble with no new line kind;
  - the picker as an app-written assistant card;
  - pasted text only;
  - the OS file dialog;
  - showing every assigned issue;
  - Describe an idea as its own text area;
  - the start screen only for a project with no features;
  - a gesture check on the start call.
- **Leaves out:** the documents pane, the Next bar and the stage stepper (phase 6); any tracker write (v1.1, D8), Jira and other trackers; the Models page (phase 8), with its "N models ready" and "Workflow rules on" chips; import from a file outside the project, from the OS file dialog or from an online document; renaming the New item before the planner claims a folder; a cache of the issue list.

## D56 · Ticket chip: opens only a GitHub issue of the project's repository, built and checked in main

- **Outcome:** `p6-stepper-and-header` puts a ticket chip beside the feature name, which shows the selected feature's SPECS.md `ticket:`. The chip is a button only when the ticket names an issue of the project's repository; it then opens that issue in the browser. Any other ticket is plain text, and an empty ticket shows no chip.
  - **The request.** The renderer sends `{ projectId, feature }` on `harness:open-ticket` and nothing else: no URL, no ticket text. Main checks the sender, then the request's shape (exactly those two keys, a project id and a feature slug). It takes the ticket from its own overview (D46), the repository from the tracker service (the project's override, else its origin), and accepts only `<n>`, `#<n>` or `<owner>/<name>#<n>` for that repository, case-insensitively (`issueNumberFor` in `src/shared/tracker.ts`).
  - **The URL.** Main builds `https://github.com/<owner>/<name>/issues/<n>` and checks it once more against `^https://github\.com/[A-Za-z0-9-]{1,39}/[A-Za-z0-9._-]{1,100}/issues/[1-9][0-9]{0,9}$` before it calls `shell.openExternal` through an injected opener. A refusal is one fixed text from `TRACKER_TEXTS`, and each call logs its outcome key only: no ticket, URL or feature.
  - **The window.** `setWindowOpenHandler` and the navigation guard (`src/main/security.ts`) are unchanged.
- **Why:**
  - A ticket is untrusted data (CLAUDE.md). The renderer must not decide where a click goes, so the URL is built and checked where the repository and the ticket are known.
  - Restricting the chip to the project's own repository means the button never opens an arbitrary page, and a SPECS.md written by an agent cannot send the user to another site.
- **Date:** 2026-12-05
- **Alternatives not taken:**
  - the renderer builds the URL from the ticket and the repository it has;
  - any `https` URL in the ticket opens;
  - the chip opens tickets of other trackers (Jira, GitLab) as well;
  - the chip is a link and not a button, so a click needs no gesture check.
- **Leaves out:** tickets of any tracker other than GitHub Issues, any URL other than a GitHub issue of the project's repository, and the writes to a tracker (v1.1, D8).

## D57 · Documents pane: Markdown rendered as plain elements, documents read through the environment, and a highlight kept in the renderer

- **Outcome:** `p6-documents-pane` puts a documents pane under the stepper: six tabs (Story, Plan, Spec, Tasks, Ticket and Report), each with a status derived from the engine's node and the feature's files (`src/shared/documents-pane.ts`). Three choices hold it together.
  - **Markdown is drawn as React elements, never as HTML.** `src/shared/markdown-lite.ts` parses a subset (headings, paragraphs, lists with task boxes, fenced code, tables, rules, quotes, YAML front matter, and the inline emphasis, code, links and images). Raw HTML, scripts, links, autolinks and images are text. The pane has no `dangerouslySetInnerHTML`, `innerHTML` or `<a>`, so it has no scripts, remote loads or navigation by construction (`src/renderer/workspace/MarkdownView.tsx`).
  - **Main reads a feature's documents only through the project's environment (D41),** each file capped at `MAX_SPEC_FILE_BYTES` (256 KiB) with fixed refusal texts (`DOC_TEXTS`). It watches only the selected feature's folder and `docs/specs/` through `env.watch.watchDir`, with no polling; a change is pushed to the window after a debounce. The Story is read from the session's start line: a ticket through the tracker service, a file through the environment inside the project root only, pasted text as it is, or the session's first message.
  - **The highlight baseline is the text the pane last showed for each document, in this run of the app,** held in the renderer's memory. The pane's height and collapsed state are kept in the renderer's `localStorage` (`harness.docsPane.height` and `harness.docsPane.collapsed`).
- **Why:**
  - A document is untrusted data (CLAUDE.md), and the pane must not become a way to run script or to load a remote page. Drawing the parsed blocks as elements makes that true by construction, and a test checks that no `a`, `img`, `script` or `iframe` element is drawn for a hostile document.
  - The files live in the project's environment, which may be a WSL, SSH or container folder (D41). Reading and watching through the environment is the only path that works for each of them, and the cap keeps a large file from reaching the window whole.
  - The highlight is a view of the pane, not of the disk, so it needs no state in main and no new file. A document the user has not seen yet has no baseline and so no highlight.
- **Date:** 2026-12-05
- **Alternatives not taken:**
  - a Markdown library that sanitizes its output (a dependency, and a sanitizer that must be kept right for every release);
  - opening a document in a new window for the full view;
  - a poll of the feature's folder, instead of the watch;
  - the highlight kept in main, or in the file's own history.
- **Leaves out:** Compare with plan, Comment on a line and View diff (design-notes §7 records them as kept differences); the Tasks rows' build states and the reviewer's ticking (phase 7); the All / Open switch of the Build view; creating the child ticket in a tracker (v1.1, D8); and any edit of a document from the pane.

- **Amendment (`p6-next-bar`, revisions 1 and 2): the height caps.** The pane's preview body is capped so the chat keeps room (`docsBodyCap` in `src/shared/documents-pane.ts`, `CHAT_MIN_HEIGHT` 160 px, the minimum body 120 px). Two caps apply. The automatic cap (`free − 160`) applies when the app chooses the height, on load and on each window resize while the user has not opened the pane; under 120 px the pane shows collapsed. The user's cap (`max(120, min(chosen, free))`) applies after an Expand or a drag in this window, and the chat may then shrink. The saved height and the saved collapsed state are never changed by a cap. The default under 800 px and the collapse toggle are unchanged. With the sizes measured today, the pane starts collapsed below about 960 px of window height.

## D58 · Next bar and Approve plan: the bar is a pure derivation of the node, Approve plan is a user event with its own call, and the receipts are saved session lines

- **Outcome:** `p6-next-bar` puts the Next bar above the message box on the start screen, in a chat-only session and on a feature. `nextBarOf` (`src/shared/next-bar.ts`) gives its style, sentence, explanation and buttons from the node and the chat's state, in the order of the rules: a reply being written is the working bar with Stop; then the start screen; then a chat-only session; then the feature's node. Three choices hold it together.
  - **Approve plan is a `user` event (D34), not a human-only action.** It has its own call, `harness:approve-plan`, which checks the sender and the exact request (`parseApprovePlanRequest`), then `ChatRuns.approvePlan`. The plan's first `Status:` line is set to `approved` through the project's environment (`approvePlanFile` in `src/main/workflow/plan-approve.ts`, `setPlanStatus` in `src/shared/spec-docs.ts`). Every check runs before the write. Then the approved-plan receipt is saved, and the planner starts with the fixed plan prompt. A failed receipt or run after the write leaves the plan approved and returns a refusal that says Claude did not start.
  - **Approve spec keeps its human-only path (D3, D33, D36).** The bar calls `humanAction` from the click, as the channel requires. Main wraps the `approve-spec` registration only to save an amber `approved-spec` receipt in the feature's session after the handler succeeds. The handler, the channel and its checks do not change. An approval made outside the app gets the event line and no receipt.
  - **A receipt is a saved session line with a fixed key** (`approved-plan` or `approved-spec`), parsed with an exact shape. Its text and tone come from `RECEIPT_TEXTS`, never from the line, so the file cannot choose them. It survives a restart, and the planner's history reads an `approved-plan` receipt as the plan prompt.
- **Why:**
  - The bar must always say the one next thing, and a test over the table can check that only if the table is data. A pure function of the node and the chat's state needs no state of its own and cannot disagree with the engine.
  - Approving a plan is not a gate: the user approves it in the chat, and the write is the same kind of write the planner makes. A separate human-only channel for it would add a second route to the same file with no check that the first lacks. The sender check and the exact request keep the call to the app's own window.
  - The spec approval is the gate (D3), so it keeps the existing channel and gesture check. The receipt is written after the handler succeeds, so a refused approval never shows a receipt.
  - Saving the receipts as session lines makes them part of the chat history, so a reload and a restart show them without a second store.
- **Date:** 2026-12-05
- **Alternatives not taken:**
  - Approve plan through the human-only channel, to match Approve spec: a second gate for a write that is not one, with the same gesture check already at the chat.
  - A receipt table kept in the renderer or in `workspace.json`: it would be lost on another window or after a clear, and it is not part of the chat.
  - Polling the node after an action: the overview's push and the session change event already update the bar.
- **Leaves out:** the bar's buttons for the build, the review and the ship (rows 4 to 6: Start build, Not now, Pause, Approve and push, Mark as done, Start next feature, Open pull request, Copy ticket); the spec-problem and round-limit cards; an Approve button inside the planner's reply; the "Workflow rules on" and "N models ready" chips (phase 8); and publishing the child ticket (D8).

## D59 · The build runs from the Workspace: Start build, Pause and the paused choices are user events with their own calls, and a build is live only in memory

- **Outcome:** `p6-build-start` (D59) runs the build from the Workspace. Start build, Pause, and the paused choices (Continue, Revise, Stop) are `user` events (D34), each with its own main call that checks the sender and the exact request shape. They are not human-only actions. The controller runs in the main process (D39) with the app's runner (`createAppJobRunner`), and both jobs use the chat model until phase 8. A new `PAUSE` event (kind `user`) moves `implementing` or `reviewing` to `paused`. The pause takes effect after the current job step, and the ledger's `paused by:` line names a user pause or a spec problem. Revise sends the human-only `edit-approved-spec` from the same click, so the planner can revise the spec. The approval after a revision resumes the build through the `approve-spec` handler. A build is live only while its controller is in memory. After a restart, a ledger left in `running` or `paused-for-revision` is interrupted, and a new build starts at Mode 1 and writes a fresh ledger.
- **Why:**
  - A pause is the person's choice, not a gate: the write it stops is the build's own, so it takes the same route as Approve plan (a `user` event with a checked call), not the human-only channel.
  - Pausing after the current step keeps the step's report and its ledger entry, so Continue resumes from a clean point and nothing is thrown away.
  - Revise is the person's choice, and the spec change it leads to is still the human-only edit and approval (D3), so the planner cannot change the spec on its own.
  - A restart does not resume a build in the middle: the in-memory histories are lost, so a new build starting at Mode 1 on the code as it is is the honest result, and the ledger says so.
- **Date:** 2026-12-06
- **Alternatives not taken:**
  - Pause that aborts the running job: the step's work is thrown away, and the report of a half-written step is not a report.
  - Revise as a human-only call of its own: a second gate for a choice that the human-only edit already gates.
  - Resume a build after a restart from its ledger with Mode 3: the histories are gone, so the resumed writer would not know what it wrote.
- **Leaves out:** the review result, Approve and push, Ask for changes after the build, Not yet and Mark as done (row 5); Start next feature (row 6); the full Build view and the Tasks panel's build states (phase 7); the round-limit choice; choosing models (phase 8); and answers about the build in the chat.

## D60 · The review result and the ship from the Workspace: the approved commit message is one checked field of approve-result, and the review and ship states are read from SUMMARY.md and local git

- **Outcome:** `p6-review-and-ship` (D60) amends D33 and D38. The `approve-result` request may carry one optional field, `message`, and it is the only feature action with a fourth key: `approve-spec`, `mark-done` and `edit-approved-spec` keep their three keys. Main checks the message with `checkCommitMessage` (`src/shared/human-actions.ts`): it is a string that, after trimming, is 1 to 200 characters with no character below U+0020 and no U+007F, so no line break. A refusal is a fixed reason that echoes nothing, and `approveResult` runs the same check again before it uses the message. With a message, the commit uses the trimmed message verbatim; without one, it uses the formatted message of D38. `proposedCommitMessage` (`src/main/workflow/ship.ts`) is that formatted message, shown to the user before the approval. The edited text is kept only in the renderer until the click, so a restart shows the proposed message again.
- **The review result:** the reviewer's output gains an Acceptance criteria table (one row per AC, `pass` or `fail`), which the parser keeps in memory and `renderSummary` writes into SUMMARY.md. The build ledger is unchanged. The Report tab, the four headline numbers and the shipped card read SUMMARY.md and SPECS.md through `parseSummary` and the documents read's `ship` field.
- **The ship read:** `readShipState` reads the approval from SUMMARY's Git state line, and the push, the commit id and the branch from local git reads only (`aheadOfUpstream`, `headCommit` and `currentBranch`), with no fetch. An unknown push state reads as not pushed, so Mark as done stays hidden. The read runs only at build-done and closed.
- **Why:**
  - The user approves exactly what is committed (D4, PRD F2): one request carries the approval and the message, so nothing can change the message between the two.
  - The message reaches git as one argument with no shell (D38), and a line break or a control character cannot reach the commit.
  - The fourth key is accepted on one action only, so the other three requests keep their exact shape and the widened boundary is one checked field.
  - Local refs only keep the documents read free of the network, and the fail-closed push state keeps the bar from offering Mark as done on a guess.
- **Date:** 2026-12-06
- **Alternatives not taken:**
  - Saving the edited message to a file in the feature folder: a second write path, and a file in the commit.
  - Letting the user edit only the summary after the ticket prefix: the whole commit message would still not be the one approved.
  - A test count on the review card: nothing records one, so the review rounds number stands in (a kept difference of design-notes §7).
- **Leaves out:** Start next feature and its summary carry-over, Open pull request and the clicks-only walk (row 6); publishing the child ticket to the tracker (v1.1, D8); a multi-line commit message; and keeping an edited message across a restart.

## D61 · Start next feature and Open pull request: a carried summary built by main, and GitHub's new pull request page opened by main

- **Outcome:** `p6-next-feature-and-walk` (D61) adds the two next steps of a closed feature. Both are user events, not human-only actions (D3), so neither takes a gesture and neither is a git-host API call (D38, D54).
  - **Open pull request** is `harness:open-pull-request` with the request `{ project, feature }`. Main checks the sender, the shape, that the project is reachable and not read-only, that `readShipState` reports `pushed: true` with a branch, and that the project's GitHub repository is set (`repoOf`, D56). It builds `https://github.com/<owner>/<name>/pull/new/<branch>`, encoding each `/`-separated segment of the branch with `encodeURIComponent`, checks the URL against a fixed pattern, and opens it with the same `openExternal` the ticket chip uses. The refusals are fixed texts that name no path, branch or URL.
  - **Start next feature** is `harness:carry-summary` with `{ project, feature }`. It returns a short summary built by main (`carrySummaryOf`, `src/shared/next-feature.ts`) from the feature's SUMMARY.md and SPECS.md, read through the project's environment. The summary is capped at 1,500 characters. The renderer shows the text and sends back only the feature slug: a start or a new-target send with `carry` makes main rebuild the summary, and the session file gets a `carry` line before its first line of work. The planner reads that line as framed background in its first user turn. Nothing else of the old feature is carried.
- **Why:**
  - Creating the pull request through the GitHub API would give the stored token a write use and amend D38 and D54. The browser page needs no token and no new write path.
  - Main builds the URL and the summary, so the renderer never supplies a URL or a summary the model could read as instructions.
  - A carried summary keeps the new session short and drops the old conversation, which is the point of the closed bar (workflow.md).
- **Date:** 2026-12-06
- **Alternatives not taken:**
  - Creating the pull request with the stored token: amends D38 and D54 and adds a token write path.
  - Leaving Open pull request out as a kept difference: the design's closed bar offers it, and the user needs the page to open the pull request.
  - A model-written summary: a second model call on every close, and a summary the user did not read before it is carried.
  - Carrying the old session's messages: slow to start and the reason for the new session is to drop them.
- **Overview trigger (a note on D46's freshness rule; not an amendment):** a saved planner reply refreshes the project's spec watcher (`refreshSpecs`, `src/main/projects/registry.ts`), so a docs/specs folder the planner creates in a fresh project is watched from then on and the overview counts the feature. The refresh goes through the watcher's own refresh, so nothing polls.
- **Leaves out:** the pull request on any host other than GitHub, and a pull request created by the app; the model's reading of the carried summary (checked by eye, the checklist of phase 6); and the time and cost lines of the shipped card (phase 8).

## D62 · The build's activity log: one app-data store per project and feature, the latest build only, written in batches, and shown on the Builds page

- **Outcome:** `p7-activity-log` (D62) records what a build does while it runs and shows it on the Builds page. Main records each tool call (allowed or refused; for a command, its test flag and its passed flag, which is true only when the result is ok and its first output line is run_command's status line `exit code 0`; a non-zero exit, a time-out, a signal or a call that could not start is false, and no other output is kept), each denial with its reason, each revert of a protected file (D31), each writer command that ran with proxy-only network, and the build loop's app events (build started, implementation started, review round started and its verdict, paused, resumed, spec revision started, round limit reached, build done, stopped or failed, change round started). The records go to `src/main/activity/store.ts`: one JSON-lines file per project and feature, `activity/<projectId>/<feature>.jsonl`, in the app-data folder. The store is the fourth app-data store that may import `node:fs` (`tests/unit/env-boundary.test.ts`).
  - **Lifetime:** the log holds the latest build only. Start build clears the feature's file; the revisions, resumes and change rounds of that build add to it; each write keeps the newest 2,000 records; a successful close deletes the file.
  - **Writes:** batched. A batch flushes at most 500 ms after its first record, at once on an app event, and each batch is one write. Each file has its own queue.
  - **Reading and pushing:** `harness:build-activity` returns the feature's records, oldest first (sender check, then a known project and a valid feature slug; the project need not be reachable, because the log is app data). `harness:build-activity-changed` tells the window after each write, clear and removal, so a line shows within 2 s and nothing polls.
  - **Derivation:** `src/shared/build-activity.ts` is pure. Each record maps to a line: its local time (H:MM:SS), an actor (writer, reviewer, rule or app), a fixed text and a tone. The filters are All, Files, Tests and Rules. A refused call and a revert are rule lines, and no internal state or event id appears in a text.
- **Why:**
  - The log is the record of the build's work while it runs. An app-data file is written by main alone, so no write goes through the project's environment during a command, and no remote write happens per call on WSL or SSH (D41). One store per project and feature follows the sessions store (D51).
  - The latest build is what the person asks about, the file stays small, and the close removes it: the ledger and SUMMARY.md stay as the record of the finished feature (D37, D60).
  - Batches keep a burst of tool calls to one write, and an app event flushes at once, so the lines keep their order.
  - A record keeps only the fields the derivation shows: the tool, the sanitized target (a path, a program or a ticket id), the allowed flag, the fixed reason of a refusal, the test and passed flags, a revert's action, and an app event's kind and numbers. No other argument value, file content or command output is stored, so a secret the build saw cannot reach the log (D31, PRD secrets).
- **Date:** 2026-12-09
- **Alternatives not taken:**
  - A file next to the ledger in `docs/specs/<feature>/`, committed with the feature: it is written while commands run inside the protected folder, it costs a remote write per call on WSL and SSH, and it would enter the commit.
  - Memory only: the log is lost on a restart, and the page could not show a build after one.
  - Every build, with a separator line: the log grows across builds and needs its own paging, and the person asks about the current build.
  - The current revision only: a fix in the next revision would drop the first revision's record, and the revisions are the build's story.
  - Test counts parsed from the command output: the output is not stored, and a parsed count depends on each test runner's format.
  - (Revision 1, the passed flag) Dropping the passed and failed split: the activity could not show a failing test. Changing `run_command` to return `ok: false` on a non-zero exit: a change to the tool result the agent sees. Showing no result for a command: the same loss as dropping the split.
- **Leaves out:** the spec-problem pause and the round-limit screens (p7-decision-screens); elapsed, cost and timing (phase 8); the reviewer's streamed text; activity for planner chat runs (D53); an activity view outside the Builds page; keeping an earlier build's log, or a log after the close.

## D63 · Decision screens: the spec problem keeps its three texts, the approved spec is copied in memory at Revise, and the Builds page draws both decision screens

- **Outcome:** `p7-decision-screens` (F5) gives the Builds page the two screens of the design: the spec-problem pause (Build2Paused) and the round limit (Build3Limit). Three facts for them are kept. (1) A spec problem (`SpecProblem` in `src/shared/build-docs.ts`) has three more texts, `specText`, `source` and `suggestion`, each `''` when not known: a reviewer's `spec-change` finding gives its spec line (without the quotes), its evidence and its suggested fix; a writer's `NEEDS-SPEC-CHANGE` line is read tolerantly (the first quoted text, the text after `conflicts with`, the candidate resolutions after a label). The writer's and the reviewer's prompts ask for the conflicting source. The ledger writes each non-empty text as an indented sub-line under the problem's line, and `src/shared/build-run.ts` reads them back, with a ledger that has none reading as `''`. (2) When the person chooses Revise the spec, the controller reads the feature's `SPECS.md` and `tasks.md` through the environment, before the move and before the human-only `edit-approved-spec` unlocks the files, and keeps both texts in memory as the revision's base. The base is cleared on the approval, on a stop and on a finish, and is never written to disk; `BuildStateResult.revisionBase` carries it to the page only while a revision waits for its approval. A failed read leaves the base null, the revise goes on, and the activity log gets one line with no file content. (3) The page's facts come from one pure derivation, `src/shared/decision-screens.ts`: the screen kind, the spec-problem facts (the two cards with their fallbacks, the three choices with Revise disabled at no revisions, and the suggested change: a hint before Revise, a line diff of the current `SPECS.md` against the base after it, or a fixed text), the proposed tasks (the rows of `tasks.md` whose ids the base lacks, shown as Proposed rows in the Tasks panel), and the round-limit facts (the rounds used, the open issues of the last round, the failing criteria, and three review actions). The choices run the existing calls through `next-bar-calls.ts`. The choice texts moved to `src/shared/choice-texts.ts`.
- **Not yet on the Builds page keeps the page.** The Next bar's Not yet returns to the chat (`onBackToChat`, `builds-bar.ts`), but on the round-limit screen the design's Not yet keeps the page, so the screen's Not yet changes nothing. The choice of the Next bar is unchanged.
- **Options considered:**
  - A copy in an app-data file, a fifth store that survives a restart: the copy is only needed while a revision waits, so memory keeps the same lifetime as the controller and adds no store; a restart loses the diff with the build (D59).
  - Claude drafts a revision as soon as the build pauses: the design's "Claude drafts the change below" before a choice. That changes the build loop, which is out of this feature.
  - The design's wording for the choices ("Update the spec", "Keep the spec as it is", "Approve as it is"): the Workspace's cards and the Next bar would then disagree. The app's own texts are used, a kept difference.
  - Measured and limit values in the open-issue table: the reviewer's report does not give them. A kept difference.
  - The writer's line parsed by a model: a second model call for a field a line may not carry. The tolerant parse leaves a field empty instead.
- **Leaves out:** the diff across a restart; editing the spec from the Builds page (the revise stays the planner's chat run and the human-only edit and approval, D3); the Next bar's own choices; elapsed and cost (phase 8).

## D64 · The models store: one `models.json` in app data, keys by provider name in the secret store, and a change push to the Models page

- **Outcome:** `p8-providers-overview` (F6) adds the store the rest of Phase 8 builds on, and the Models and agents overview. (1) `src/main/models/store.ts` keeps one file, `models.json` in app data, `{ "version": 1, "providers": [...], "assignments": {...} }`, saved whole through the atomic writer after each write and read and written through the local environment's files part, as the saved SSH servers are (D48); the store does not import `node:fs`. A provider is hosted (a vendor, Anthropic or OpenAI, whose format follows the vendor) or a server (a preset of `SERVER_PRESETS`, D27, an address checked by the D27 address rule, a format the preset offers, headers checked by the D27 headers rule, and a "self-hosted only" flag). Each provider has its last check (`{ at, ok, models }`, the models empty when not ok) and each job (planner, writer, reviewer, reader) has a model and a backup, each a reference to a provider and a model id, or null. (2) A provider's key is in the secret store under `provider-<id>`, saved before the file and removed after a remove; `hasKey` records that one is stored, and the file, the reads and the window never hold a key or its name. An empty key keeps the stored one on update, and `clearKey` drops it. (3) A bad file (unreadable, not JSON, another version, an invalid provider or assignment) is renamed aside as `models.json.corrupt-<timestamp>` with one line that gives a reason code, and the store starts empty; a missing file is an empty store with no line. (4) Writes run one at a time; a failed save leaves the store and the secret store as they were; a refusal is one fixed text. (5) After each successful write the store calls `onChange`, and `src/main/models/calls.ts` pushes the snapshot to the main window as `harness:models-changed`. The read `harness:models-overview` checks the sender as the projects channel does (D46). (6) The derivation is `src/shared/models-overview.ts`, pure: the status words, the facts lines, the connected count, the Who does what rows with their first warning and fixed notes, and the tools table, whose qualifier cells name the registry tool they stand for and are checked against `BASE_TOOLS` by a unit test.
- **Options considered:**
  - Keys in `models.json`, encrypted with a key of the app's own: a second secret path beside safeStorage, which D25 already gives. Rejected.
  - One file per provider, or the providers in `projects.json`: the projects store is per project, and a provider is shared by every project. A single file saved whole keeps the write order simple, as the servers file does. Rejected.
  - The renderer keeping its own copy and polling the read: the push after each write (the projects pattern, D46) shows a change at once with no polling. Rejected.
  - Headers in the secret store: D27 says headers are configuration, not secrets, and a refused reserved name already keeps the key out of them. They stay in the file, and the overview carries them as the spec's server fields. A reader of the window sees a header value, which is a known limit noted for the Add a server step.
  - Clearing a server's last check when its address changes: the spec does not say so. Not done here; a check made under an old address shows until the next check (a follow-up for `p8-test-and-assign`).
- **Leaves out:** adding, editing through the UI and removing providers from the page, and their Test connection (`p8-add-server`); the probes and assignments from the UI (`p8-test-and-assign`); jobs reading the store, the No providers banner reading it, the per-project override and self-hosted-only enforcement (`p8-routing-and-self-hosted-only`); the offline state and the backup switch-over (`p8-backup-switch-over`); display names, usage and cost (phase 9).

## D65 · The Add a server wizard and Add provider: Test connection runs in main with the key in memory, the window gets header names only, and each hosted vendor has one official address

- **Outcome:** `p8-add-server` (F6, row 2 of Phase 8) makes the overview's two add controls work and adds Remove. (1) The wizard (`src/renderer/models/AddServerWizard.tsx`, design `Models2Add.dc.html`) is a full page opened from the Add a self-hosted server card: step 1 picks one of the eight `SERVER_PRESETS` (D27), step 2 connects it (name, address, format for the two-format presets, key, extra headers, the private flag). Step 3 is drawn and cannot be reached. Next saves the server and returns to the overview; it is enabled once the form is valid, with or without a test. (2) The Add provider dialog (`src/renderer/models/AddProviderDialog.tsx`, a modal like the D48 Add server dialog) takes a vendor (Anthropic or OpenAI), a name and a required key. (3) Remove on each provider card opens a confirm modal (`RemoveProviderDialog.tsx`) and calls the store's `remove`. (4) The calls `models.testConnection`, `models.addServer`, `models.addHosted` and `models.remove` are on the bridge, and each checks the sender as `models.overview` does. Test connection (`src/main/models/calls.ts`) builds the provider with `createProvider` (D27) and lists its models with `listServerModels` under a 10-second timeout. It returns the models, or one fixed text per failure kind (`src/shared/add-server.ts`, `TEST_TEXTS`). A save runs the store's `add` with the key apart from the fields, then `recordCheck` when a check was given. (5) The test's answer is saved as the server's last check only when the test ran with the same values: the preset, the effective address, the format, the headers and the key. The name and the private flag do not reach the server, so changing them keeps the check. (6) The snapshot the window receives (`snapshotProviderOf` in `calls.ts`, the `ModelsSnapshot` type in `src/shared/models-overview.ts`) carries a server's header names only (`headerNames`), never a header value, a key or a secret name. The wizard and the dialog send keys and header values in and never read them back, and their fields are never prefilled from main. (7) A reserved header name (`Authorization` and the others `validateHeaders` refuses, D27) is refused inline in the form and again in main, before anything is saved or sent. (8) The store's `update` clears a server's `lastCheck` when its address, preset or format changes (D64's open limit); a change of its name or private flag keeps the check. (9) The hosted vendors' official addresses are `https://api.anthropic.com` (format `anthropic`) and `https://api.openai.com/v1` (format `openai`); the adapters strip or add `/v1` themselves (D27), so both are the vendors' own roots.
- **Options considered:**
  - Test connection in the agent process, through new `run-probes` and `probe-result` messages: the agent would need the key on another path, and the protocol would grow for a button. Main already imports the provider factory (D64's chat model reads it), so the test runs there. Rejected.
  - Sending header values back to the window for editing, or moving them into the secret store: the window never needs a value, since the wizard only creates a server and Remove only names it. Names only reach the window, and the values stay in `models.json` as D64 has them. Rejected.
  - Requiring a passing test before Next: the spec allows a save without one, and a failed or skipped test is recorded as the check when it ran with the same values. Rejected.
  - An edit form for a saved provider: a wrong one is removed and added again, as the spec's non-goals say. Rejected for this row.
  - Reading the vendor's address from the user: the vendor's own address is fixed, so the key cannot be sent to a host the user picked. Rejected.
- **Leaves out:** step 3 (Test and assign) and the chat, tool-use and edit-and-run probes (`p8-test-and-assign`); editing a provider from the page; the store's providers in the planner chat and the jobs, and the self-hosted-only enforcement (`p8-routing-and-self-hosted-only`); the backup switch-over (`p8-backup-switch-over`).

## D66 · Test and assign: one edit-and-run probe, the probes run in main per model, a stored summary per model, and the tool-use rule enforced by the store

- **Outcome:** `p8-test-and-assign` (F6, row 3 of Phase 8) makes a saved provider's models testable and assignable from the app. (1) The three probes (`src/agent/probes/`): chat and tool use (D28) and the new edit-and-run probe (`edit-run.ts`), a pure tool-call probe in the D28 style. It offers `edit_file` (`path`, `old_text`, `new_text`) and `run_command` (`program`, `args`) with the registry's argument names. The prompt gives an in-memory `sum.js` with one bug and the test command `node sum.test.js`. A run is up to three streamed requests. Request 1 must be `edit_file` on `sum.js`, its `old_text` (trimmed) must be in the file, and the edited file's one return line (spaces ignored) must be `a + b`; the probe then sends the fixed result "Edited sum.js.". Request 2 must be `run_command` with `node` and `["sum.test.js"]`; the fixed result "1 test passed. Code: SUM-4420." follows. Request 3 passes when its text contains the code, case-insensitively. Nothing touches a real file or process. New failure codes: `no-edit`, `bad-edit`, `not-fixed`, `no-run`, `wrong-command`; `missing-token`, `timeout` and the provider error kinds still apply. (2) `probeModel` runs the three probes, each `runs` times, one after another. The overall speed is the median over the runs of all three. The step-3 call uses 2 runs; D28's default of 3 stays for other callers. (3) The probe results are stored per model in the provider's `probes` list in `models.json` (`ModelProbeSummary`: the model, the time, the three statuses, the context window and the speed). A summary holds no failure list, no text from a server, no key, no address and no header value. `recordProbe` replaces the summary for the same model in place, and refuses an unknown provider or an invalid summary with a fixed reason. The summaries go with the provider when it is removed, and a server's address, preset or format change clears them with its `lastCheck`; a name or private change keeps them. A `models.json` from row 2 has no `probes` and reads as none; the file version stays 1. The snapshot carries `probes` to the window field by field. (4) The tool-use rule is in main: `setAssignment` refuses a `writer` or `reviewer` slot, model or backup, for a model with no stored summary (the fixed reason "this model has not been tested yet: test it before it writes or reviews code") and for one whose `toolUse` is not `passed` (the fixed reason "this model did not pass Use tools, so it can't write or review code"). Clearing a slot is always allowed; `planner` and `reader` are not limited. Slots saved before this build are kept as they are. (5) The calls (`src/main/models/calls.ts`, D65's pattern: each rejects an untrusted sender and returns fixed texts only): `listModels` lists a saved provider with its stored key in memory; `probe` lists the model for its context window, runs `probeModel` with 2 runs and no retries, stores the summary and returns it; `assign` applies changes in order and stops at the first refusal; `addServer` now returns the saved id. The window reaches them through `window.harness.models` and the `harness:models-list-models`, `harness:models-probe` and `harness:models-assign` channels. The D28 `run-probes` and `probe-result` protocol messages stay unbuilt: the probes run in main through these calls. (6) The derivation (`src/shared/test-assign.ts`, pure). "Good for" is a fixed rule on the three results: all three passed is "writing code"; chat and tool use passed with the edit probe not is "reviewing"; chat passed with tool use not is "chat only"; chat not passed is "not usable". The suggestions are the fastest tested model that qualifies (an unknown speed counts as the slowest, ties go to the tested order): writer needs all three passed; reviewer needs chat and tool use passed and is never the writer's suggestion; planner needs all three passed and a window not known to be under 64k; reader needs chat passed and the same window rule. Each job with no suggestion shows its fixed reason. Save and use applies, for each ticked job, the suggestion to the model slot and the previous model to the backup slot; a job already using the suggestion gets no change. Revision 1: a writer or reviewer whose previous model has no stored Use tools result of passed gets the model slot only, and its backup is kept, since G4 refuses that model as a backup; its card line says so ("which can't be the backup because it hasn't passed Use tools"). G4 stays strict. (7) The step (`src/renderer/models/TestAssign.tsx`, `test-assign-view.ts`): the models are tested one after another through `models.probe`, at most five ticked at a time (all of them at five or fewer), and each row updates as its answer arrives. Step 2's Next saves the server and opens step 3 for its id; a provider card's Test models button opens it for a saved provider.
- **Options considered:**
  - Running the edit probe in a real temp folder with `node test.js` through the D31 runner: a real file and a real process in a probe, and the probe would need the command allowlist. The in-memory file and the fixed result test the same decision, with no disk or process. Rejected.
  - Two requests for the edit probe (the edit, then the test result in the reply): the run's own call would not be checked. A third request keeps the call and the reply apart, as the spec asks. Rejected.
  - Three runs per probe in step 3: twice the calls for each model. Two runs keep a test quick and still show an unreliable model. The D28 default stays for other callers. Rejected.
  - Storing the full run results (failure lists, the per-run speeds): the summary is what the window and the rule need, and a failure list could hold a server's text. Rejected.
  - Probing through new D28 `run-probes` and `probe-result` messages: the agent process would need the key on another path, and the protocol would grow for a button. The probes run in main, as Test connection does (D65). Rejected.
  - Enforcing the tool-use rule in the window only: the store is the source of truth, and the window can be bypassed. The rule is in `setAssignment`, with the window's disabled jobs showing the same reason. Rejected.
- **Leaves out:** jobs using the assignments (the planner chat and the build still use the dev spike model, D52); self-hosted-only enforcement; the backup switch-over and the offline state (`p8-backup-switch-over`); editing a provider; cancelling a running probe; a hosted vendor change clearing its check.

## D67 · Routing and self-hosted only: each job's model is resolved at its start, the dev model is a fallback for unpackaged runs only, and Self-hosted only is checked twice (at the start and in a host guard)

- **Outcome:** `p8-routing-and-self-hosted-only` (F6, row 4 of Phase 8) makes the jobs use the saved assignments. (1) Routing (`src/main/models/routing.ts`, D67 G1): the planner chat uses `planner`, the build's writer uses `writer` and its reviewer uses `reviewer`. Each job's model is resolved when the job starts, from the models store, the project's model policy (read live from the registry) and the stored key (`provider-<id>`, read in main). The adapter is built in memory from the saved config (`configOfStored`, moved to `src/main/models/stored-config.ts`). The result is the adapter and the model name, with the provider id and the source (`defaults`, `self-hosted-only` or `dev`), or a refusal with one fixed text: `CHAT_RUN_REASONS.noModel`, "The model for this job can't be reached. Check it in Models and agents." (a removed provider, a key that cannot be read, or a factory refusal), or the self-hosted-only text. Backups are not used (row 5). (2) The dev fallback: `resolveChatModel` is renamed `resolveDevModel` (`src/main/chat/model.ts`) and still resolves once at start. It serves only a job with no saved assignment (a null slot), and only in an unpackaged run. A packaged app has no fallback. A job whose assignment cannot be built never falls back. (3) Self-hosted only, at the start: for a project whose policy is `self-hosted-only`, a job whose provider is not a server marked private is refused before any adapter is built, and so is the dev fallback. The refusal is one fixed text (`SELF_HOSTED_REFUSAL` in `src/shared/self-hosted-only.ts`). A refused start writes nothing: the chat's message is not saved (the send path calls `preflight` first), and the build does not start. (4) Self-hosted only, in the provider client: the adapter gets a host guard (`createHostGuard` in `src/main/models/host-guard.ts`, through `FactoryOptions.fetch`). The allowed origins are the origins (scheme, host and port) of the addresses of the servers marked private, worked out at each start (`privateOrigins`). Every request's URL (a string, a URL or a `Request`) is checked before the real fetch is called. A request to another origin is refused with the fixed error text "Self-hosted only: a request to a host outside the private servers was blocked.", and the real fetch is never called. The error holds no address. An allowed request is sent with `redirect: 'error'`, so a redirect is not followed. A blocked request is recorded as a network rule event (`makeBlockedRequestEvent`, level `blocked`, with no address) on the job's rule log. Use my defaults builds the adapter with no guard. (5) The planner chat (`createChatRuns`, `src/main/chat/runs.ts`) takes a resolver `(projectId, job)` in place of one model, and each start, Approve plan's run and the revise run resolve the planner first. The build (`createBuildCalls`, `src/main/workflow/build-calls.ts`) resolves the writer and the reviewer separately; each job runs on its own runner with its own model, and the ledger names both models. (6) The model state call (`src/main/models/state-call.ts`, the channel `harness:sessions-model-state`) takes `{ project }` or nothing and returns `{ connected, project }`. `connected` is true when a planner assignment's provider is saved, or the dev model is set. `project` is null for no project or an unknown one; otherwise it holds the project's `source` and a row per job (`planner`, `writer`, `reviewer`) with the model name or the fixed refusal text. The call uses the same plan as routing (`planRoute` and `projectModelState`, pure, no adapter, no key) and checks the sender. (7) Custom is not built: a project file that holds `custom` is treated as Use my defaults (`routingPolicyOf`). The window reads the state again on mount, on a change of the project in view, on `harness:models-changed` and on `harness:projects-changed`. The No providers banner shows while `connected` is false. The New feature chip and the start cards use the planner row, and the message box disables with the planner row's refusal. The Builds page's start uses the writer and reviewer rows. The Who does what card shows each job's model or refusal, with a subtitle per source and a disabled Change with its reason.
- **Options considered:**
  - Resolving once at app start, as D52 does: a change in the store or the rules would wait for a restart, and a removed or changed assignment would keep its old adapter. Rejected: the spec asks for each start.
  - Falling back to the dev model when a saved assignment cannot be built: a saved choice would be silently replaced, and a job could send code to an unexpected model. Rejected.
  - Choosing another tested model on a private server when the assigned one is hosted: the user's choice would be replaced without a word. Rejected; the start is refused with a reason that points to Models and agents.
  - One check only, at the start: a wrong start check would then be the only protection. The guard in the provider client is the second check, and a test shows it refuses a request the first check would have allowed. Kept as two checks.
  - Allowing any localhost or private-network address as "configured": the set would include hosts the user never saved. Rejected: the allowed origins are the private servers' saved addresses.
  - A new rule-event kind for a blocked request: the network kind already carries an address-free target and a level, so `blocked` is one more level of it. Kept.
  - Building the Custom policy (a per-project choice per job): a store field, a picker and tests, which the phase does not need for its goal. Left for the follow-ups; Custom stays disabled in the wizard and the Rules dialog.
  - A per-project banner: the banner says whether any planner model exists app-wide, and the per-project refusals are shown where the job is started. Kept app-wide.
- **Leaves out:** Custom (each project picking its own model per job; disabled with its reason); backup models and the switch-over when a provider fails, and the provider offline state (row 5); routing for Reads big files (no job runs it yet); the Change button's model picker; the Models page's own calls (Test connection, list models, the probes), which are not project jobs and are not checked by the policy; any change to the store's file format.
- **Consequences:** a job's refusal is shown in the window before the user sends or starts, and it writes nothing. A model assigned to a job is used for that job's turns and nothing else. The host guard covers the provider adapters that main builds for the jobs; a request made by any other code path is not covered by it. A change of the models file while the app runs is read at the next start of the app, as the store loads it at start (the window's models push is for the store's own writes).
