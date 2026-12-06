---
status: approved
ticket:
---

# p6-next-bar: the Next bar, driven by the engine's node

## Problem

The Workspace has no Next bar. The user can't see the one next action for the feature, and nothing in the app approves a plan or a spec. The engine reads `plan-approved` only from PLAN.md's `Status: approved`, which nothing in the app writes. The human-only `approve-spec` handler exists in main (D36) but no button calls it. Stop sits in the message box as a stopgap from phase 5. The amber and green receipts that the design promises for approvals are unused.

## Goals

- **G1:** A Next bar above the message box, always present, whose style, sentence, explanation and buttons come from a pure derivation of the feature's node and the chat's state, in the design's four styles.
- **G2:** Stop moves from the message box to the Next bar.
- **G3:** Approve plan sets the plan's status through the project's environment and asks the planner for the spec, with a green receipt (D58).
- **G4:** Approve spec runs through the human-only channel (D3, D33, D36), with an amber receipt. Ask for changes sends the user back to the message box.
- **G5:** The receipts are saved in the session, so they survive a restart.

## Non-goals

- **Row 4 (`p6-build-start`):** Start build, Not now, the "Who does what" card, the live build card, Pause, See every step and the paused choices.
- **Row 5 (`p6-review-and-ship`):** Approve and push, Ask for changes after the build, Not yet and Mark as done.
- **Row 6:** Start next feature, Open pull request and Copy ticket. From `spec-approved` on, the bar shows its style, sentence and explanation with no buttons.
- **The spec-problem and round-limit choice cards.**
- **An Approve button inside the planner's reply.** Approval happens only on the Next bar.
- **The "Workflow rules on" and "N models ready" chips:** phase 8.
- **Publishing the child ticket:** it stays a draft (D8).

## Design

### 1. D58: approving a plan in the app

Approve plan is a `user` event (D34), not a human-only action, so it does not need the human-only channel. It goes through its own main call with the trusted-sender check.

- **The write:** main rewrites only the first `Status:` line of `docs/specs/<feature>/PLAN.md` to `Status: approved`, through the project's environment, with an atomic write. Every other byte of the file is kept.
- **The receipt and the run:** main then appends a receipt line (`approved-plan`) to the feature's session and starts a planner run in that session. The run's prompt is the fixed text `PLAN_APPROVED_PROMPT`.
- **Order:** every check runs before the write, and the write comes before the receipt and the run. A failed receipt or run after a good write leaves the plan approved. Main then returns a fixed refusal saying the plan was approved but Claude did not start, and the user can then write in the chat.
- **Receipts:** a receipt is a saved session line naming a key from a fixed table. Its text and tone come from the table, never from the line.

Record D58 in `docs/decisions.md`.

### 2. The derivation: `src/shared/next-bar.ts` (new; pure, imports only from `src/shared/`)

```ts
export type NextBarStyle = 'amber' | 'blue' | 'working' | 'green';
export type NextBarAction = 'stop' | 'approve-plan' | 'approve-spec' | 'ask-for-changes';
export type NextBarVariant = 'gate' | 'primary' | 'secondary' | 'ghost';
export interface NextBarButton { action: NextBarAction; label: string; variant: NextBarVariant; disabledReason: string | null }
export interface NextBar { style: NextBarStyle; sentence: string; explanation: string; buttons: NextBarButton[] }
export interface NextBarInput {
  screen: 'start' | 'chat' | 'feature';  // the New feature screen, a chat-only session, or a feature
  node: PathId | null;                   // the feature's node; null unless screen is 'feature'
  running: boolean;                      // a reply is being written in the open session
  questionOpen: boolean;                 // the open session has an open question card
  hasSession: boolean;                   // the feature has a chat session
  readOnly: boolean;                     // the project is unreachable
  noModel: boolean;                      // no model is connected
}
export function nextBarOf(input: NextBarInput): NextBar;
```

The rules, applied in order:

1. **A reply is being written:** the bar is `working`: "Claude is working", "Replies appear in the chat as they're written. Stop ends this reply." The button is Stop (`secondary`), always enabled.
2. **The start screen:** `blue`, "Pick how to start the feature", "Choose a ticket, a spec you already have, or describe it." No buttons.
3. **A chat-only session:** `blue`, "Tell Claude what to build", "Claude asks its questions here, then writes a plan." No buttons.
4. **A feature, by node:**

| Node | Style | Sentence | Explanation | Buttons |
| --- | --- | --- | --- | --- |
| `idle` | blue | Tell Claude what to build | Claude asks its questions here, then writes a plan. | none |
| `planning`, question open | blue | Answer Claude's question | Pick an option in the chat, or type your own answer. | none |
| `planning` | blue | Approve the plan so Claude can write the spec | Read it in the Plan tab. Claude then writes the spec, the tasks and the ticket draft. | Approve plan (`primary`), Ask for changes (`secondary`) |
| `plan-approved` | blue | Claude writes the spec next | It appears in the Spec tab, with new lines highlighted. | none |
| `spec-drafted` | amber | Approve the spec so Claude can start coding | Only you can approve. It locks this version; any later edit asks you again. | Approve spec (`gate`), Ask for changes (`secondary`) |
| `spec-approved` | blue | Start the build | Up to 3 review rounds. You approve the result before anything is committed. | none (row 4) |
| `spec-changed` | amber | Approve the changed spec | It changed after approval, so the build waits for you. | Approve spec (`gate`) |
| `implementing`, `reviewing` | working | Building | Keep chatting; you'll be notified when it needs you. | none (row 4) |
| `paused` | amber | The build is paused on a spec problem | The choices come in the chat. | none (row 4) |
| `build-done` | amber | Review the result | Nothing is committed until you approve it. | none (row 5) |
| `closed` | green | Shipped. Start the next feature? | Starts fresh with a short summary of this one. | none (row 6) |

Disabled reasons, checked in order:

- **Read-only project:** every button except Stop gets `READ_ONLY_TEXT` from `workspace-sidebar.ts`.
- **No model:** Approve plan and Ask for changes get the existing no-model reason.
- **No session:** Approve plan gets "This feature has no chat to continue in". Approve spec needs neither a model nor a session.

Export the texts as one constant table (`NEXT_BAR_TEXTS`), so the tests and e2e read them from there.

### 3. Receipts: `src/shared/chat-sessions.ts`, `src/main/sessions/store.ts`, `ChatView`

- **The line:** `{ kind: 'receipt', receipt: ReceiptKey, feature: string, at: number }`, with `ReceiptKey = 'approved-plan' | 'approved-spec'`, and `ChatItem` gains `({ kind: 'receipt' } & ReceiptLine)`.
- **The parser:** `parseReceiptLine` takes this exact shape: no extra keys, a known key, a valid feature slug, and a valid time. A bad line is handled like the other bad lines today.
- **The text table:** `RECEIPT_TEXTS: Record<ReceiptKey, { text: string; tone: 'green' | 'amber' }>`, where `approved-plan` is "Approved the plan" in green and `approved-spec` is "Approved the spec" in amber.
- **The store:** gets `receipt(project, session, { receipt, feature })`, with the same queueing and refusals as `event` (`noSession`, `save`).
- **The chat:** `ChatView` draws a receipt line with `Receipt`, using the table's text and tone and the line's time, right-aligned like the blue receipts.
- **The planner's history (`historyFrom` in `src/main/chat/runs.ts`):** an `approved-plan` line becomes a user message with `PLAN_APPROVED_PROMPT`, and an `approved-spec` line is skipped, as event lines are.

### 4. Main: Approve plan: `src/main/workflow/plan-approve.ts` (new), `src/main/chat/runs.ts`, `src/shared/bridge.ts`, `src/main/index.ts`, `src/preload/index.ts`

- **`setPlanStatus(text, 'approved')`:** a pure function in `src/shared/spec-docs.ts`, next to `parsePlan`. It replaces the value of the first `Status:` line that `parsePlan` reads, keeps the line ending, and returns null when there is no such line.
- **`approvePlanFile(env, root, feature)`** in `plan-approve.ts` works as follows:
  - **Read:** it reads PLAN.md with `featureFilePath`, `readRegularText` and `MAX_SPEC_FILE_BYTES`, the helpers the spec lock uses.
  - **Refuse:** with fixed texts when the file can't be read, has no Status line, or is already `approved`.
  - **Write:** through `writeAtomic`.
  - **Boundary:** it imports no `node:fs` or `node:child_process` (D41).
- **`ChatRuns.approvePlan(project, session, feature)`** refuses, with nothing written, in this order:
  1. no model;
  2. the session has a run;
  3. the project is unreachable or unknown;
  4. the session is unknown or not linked to `feature`.

  It then calls `approvePlanFile`, appends the `approved-plan` receipt, and starts the run with `PLAN_APPROVED_PROMPT` as its prompt and the items before the receipt as history. It logs one line with the outcome, and no path, title or text.
- **`PLAN_APPROVED_PROMPT`:** "I approved the plan. Following it, write docs/specs/<feature>/SPECS.md, tasks.md and SUBTASK.md (the child-ticket draft), using the sdd templates." `<feature>` is the checked slug.
- **The call:** `harness:approve-plan` takes the request `{ project: string, feature: string }`, exact shape, parsed by `parseApprovePlanRequest` in `src/shared/next-bar.ts`.
  - **Checks:** the handler checks `isTrustedSender`, finds the feature's session with `store.findByFeature`, and calls `runs.approvePlan`.
  - **Answer:** it returns `{ ok: true }` or `{ ok: false, reason }` with a fixed reason. A bad request gets the fixed request text.
  - **Bridge:** `window.harness.approvePlan(request)`.

### 5. Main: the amber receipt after Approve spec: `src/main/index.ts`

The `approve-spec` registration is wrapped. When the handler returns `{ ok: true }`, main appends an `approved-spec` receipt to the session `store.findByFeature(project, feature)` returns, if there is one. A failed append is logged and does not change the result. The handler itself, the channel and its checks don't change. The "Spec locked" event line keeps coming from the spec-lock watcher (D53). An approval made outside the app (the plugin's CLI) gets the event line and no receipt.

### 6. The renderer: `src/renderer/workspace/NextBar.tsx`, `NextBar.css` (new); `WorkspaceScreen.tsx`, `MessageBox.tsx`, `ChatView.tsx`

- **The bar:**
  - **Element:** a `section` named "Next" with `aria-live="polite"`, placed directly above the message box on the start screen, a chat-only session and a feature.
  - **Contents:** an icon tile (a spinner for `working`, a check for `green`), the small "Next" label, the sentence, the explanation, and the buttons as real `button` elements, primary first.
  - **Styles:** amber uses the gate tokens (`#F0A247` fill on the gate button only, through the existing tokens); a disabled button shows its reason as its `title` and in a visually hidden description.
  - **Shape:** radius 12, tokens only, no hex in `NextBar.css`.
- **Focus:** when the bar's style changes to `amber`, it focuses the bar (`tabIndex={-1}`), unless the message box holds text or has focus with text. It does this once per change, not on every render.
- **Stop:** calls the existing `stopReply`. `MessageBox` loses its Stop button and the `onStop` prop. While a reply is written, its input and Send stay disabled, as today.
- **Approve plan:** calls `window.harness.approvePlan({ project, feature })`. While the call runs, the button is disabled. A refusal shows in an alert line under the bar.
- **Approve spec:** calls `window.harness.humanAction({ action: 'approve-spec', project, feature })` from the click handler, so the click is the user gesture. A refusal shows the channel's reason in the same alert line.
- **Ask for changes:** focuses the message box and sets its placeholder to "Say what to change". The placeholder goes back to the default after the next send or a change of selection. `MessageBox` gets a `placeholderOverride` prop and a ref for focus.
- **After an action:** the overview refresh and the session reload that exist today update the node, the bar and the chat. No new polling.
- **The chat keeps room (revision 1, rewritten in revision 2; amends D57's height rule):** two caps on the documents pane's preview body, measured from the laid-out regions.
  - **The free height:** `free = mainColumnHeight − (header + stepper + gaps + pane chrome) − nextBarHeight − messageBoxHeight`.
  - **The automatic cap** keeps the chat at least `CHAT_MIN_HEIGHT` (160 px): `autoCap = free − CHAT_MIN_HEIGHT`.
    - **When it applies:** to the pane's height when the app chooses it: on load, from the D57 default or the stored height and the stored collapsed state, and on each window `resize` event while the pane is not user-opened (no polling).
    - **When it fits:** if `autoCap` is at least the minimum body (120 px), the body is `min(chosen height, autoCap)`.
    - **When it doesn't:** if `autoCap` is under 120 px, the pane shows collapsed, without changing the saved collapsed state or the saved height. With the sizes measured today, this means the pane starts collapsed below about 960 px of window height, including at 1280 by 800 and 1440 by 900.
  - **The user's cap** applies once the user opens the pane by an explicit action in this window: a click on Expand, or a drag on the separator.
    - **The user's choice wins:** the chat may shrink to 0, and the pane stays open until the user collapses it or the window reloads.
    - **The body:** `max(120, min(chosen height, free))`, so the message box's bottom stays inside the window whenever `free` is at least 120. A drag stops at `free`, and the separator's `aria-valuemax` is the cap in force.
    - **On resize:** a window resize re-measures and applies the user's cap.
  - **What is stored:** Expand and Collapse save the collapsed state as today. The saved height is the one the user chose and is never lowered by a cap, so a taller window shows it again. A stored open state alone is not an explicit action: after a reload, the automatic cap decides.
  - **Unchanged:** the collapse toggle and its keyboard access.
  - **Where it lives:** a pure helper `docsBodyCap(input)` in `src/shared/documents-pane.ts`, unit-tested. It takes the free height, the chosen height and whether the pane is user-opened, and returns the body height or `collapsed`. The renderer measures the regions and applies it in `DocumentsPane.tsx`.
  - **The bar:** keeps the design's two-line layout.

### 7. Tests

- **Unit:**
  - **`tests/unit/next-bar.test.ts`:** every row of the table; the running rule over every node; the start screen and the chat-only session; the disabled reasons and their order; and `parseApprovePlanRequest`.
  - **`tests/unit/plan-approve.test.ts`:** `setPlanStatus` keeps CRLF and the rest of the text, and gives null with no Status line; `approvePlanFile` against a fake environment covers a good write, a missing file, a file that is already approved, and a failed write.
  - **Receipt lines:** parser cases in the chat-sessions tests, and the store's `receipt` append.
  - **`runs.approvePlan`:** each refusal leaves the file and the session unchanged; on success the receipt is appended and the run's prompt is `PLAN_APPROVED_PROMPT`; `historyFrom` maps the receipts.
  - **`bridge.test.ts`:** updated for the new channel.
- **e2e:** `tests/e2e/next-bar.spec.ts`, using the seeded project and fake model fixtures the chat e2e tests use:
  - (a) the start screen and a chat-only session show their blue bars with no button;
  - (b) a feature with a draft PLAN.md shows Approve plan and Ask for changes. A click on Approve plan:
    - sets PLAN.md's Status to approved on disk;
    - shows the green "Approved the plan" receipt;
    - starts a reply;
  - (c) while a reply is written, the bar is in the working style with Stop. Stop ends the reply, and the message box has no Stop button;
  - (d) a feature with SPECS.md shows the amber bar, which has focus. Approve spec:
    - writes the lock;
    - shows the amber "Approved the spec" receipt and the "Spec locked" line;
    - then shows the blue "Start the build" bar with no buttons;
  - (e) Ask for changes focuses the message box with the "Say what to change" placeholder;
  - (f) the receipts are still there after a reload;
  - (g) a closed feature shows the green bar.
  - (h) (revision 1, restated in revision 2) at a 1280 by 800 window with a stored open state, after a reload:
    - the pane shows collapsed, the chat region is at least 160 px tall, and the message box's bottom is inside the window;
    - a click on Expand opens the pane with a body of at least 120 px, and the message box's bottom is still inside the window;
    - a drag on the separator stops at the user's cap;
    - at a window tall enough for the automatic cap (for example 1280 by 1100), the stored height shows. This part skips with a reason only if the window can't reach that height.

  The existing documents-pane e2e tests open the pane by clicking Expand after the load (an explicit action), not only by a stored open state. What they check is unchanged.

  Fix the existing e2e tests that click Stop in the message box, without weakening them. Save a 1440 by 900 screenshot of (d) to `test-results/next-bar/`, and compare it with Main, and the bar in (c) with Flow1Start.

### 8. Docs (in the build, on the feature branch)

- **`CHANGELOG.md`:** entries under `## [Unreleased]`.
- **`docs/decisions.md`:** D58, and an amendment line under D57 for the height cap (revision 1).
- **`docs/design-notes.md`:**
  - §6 "Next bar" gets a "Built so far (p6-next-bar, D58)" note;
  - §6 "Chat blocks" says the amber and green receipts are used;
  - §6 "Documents pane" records the height cap that keeps the chat at least 160 px (revision 1);
  - §7 records the bar's texts that are this row's own and the buttons that wait for rows 4 to 6;
  - §11 records the focus rule and the height cap.
- **`docs/workflow-engine.md`:** a "Next bar" part covering `next-bar.ts`, `plan-approve.ts`, the receipt line, `harness:approve-plan` and `approvePlan`.
- **`docs/PRD.md` F4:** where stale.
- **`CLAUDE.md`:** D1–D58, and the Next bar files in "Read before planning".
- **`docs/workflow.md` and `README.md`:** only where stale.
- **`docs/phases/phase-06-progress.md`:** D58 under "Decisions added", and this row's follow-ups.

## Acceptance criteria

- **AC1:** `nextBarOf` gives the style, sentence, explanation and buttons in Design §2 for every node, the start screen and a chat-only session. A reply being written always gives the working bar with Stop. The disabled reasons follow the order in §2. These are unit-tested.
- **AC2:** The Next bar shows directly above the message box on the start screen, in a chat-only session and on a feature. It is never absent, and uses tokens only (no hex in `NextBar.css`). Covered by e2e (a), (d) and (g).
- **AC3:** Stop is on the Next bar while a reply is written and ends the reply. The message box has no Stop button. The existing chat e2e tests still pass. Covered by e2e (c).
- **AC4:** Approve plan:
  - sets only the `Status:` line of the feature's PLAN.md to `approved` through the project's environment;
  - saves a green "Approved the plan" receipt in the session;
  - starts a planner run whose prompt is `PLAN_APPROVED_PROMPT`.

  Each refusal in §4 leaves the file and the session unchanged. Covered by unit tests and e2e (b).
- **AC5:** Approve spec calls `approve-spec` through the human-only channel from the click. On success:
  - the lock is written;
  - an amber "Approved the spec" receipt and the "Spec locked" line show;
  - the bar becomes "Start the build".

  A refusal shows its reason. The channel and handler are unchanged. Covered by e2e (d).
- **AC6:** Ask for changes focuses the message box and sets its placeholder to "Say what to change". Covered by e2e (e).
- **AC7:** Receipts are saved session lines with a fixed key, parsed with an exact shape. Their text and tone come from `RECEIPT_TEXTS`. They survive a reload. Covered by unit tests and e2e (f).
- **AC8:** The bar is a labelled region with real buttons. A disabled button exposes its reason. The bar takes focus when it changes to amber, but not while the message box holds text. Covered by e2e (d) and the unit tests.
- **AC9:** `plan-approve.ts` and the new main code import no `node:fs`, `node:fs/promises` or `node:child_process` (`env-boundary.test.ts` passes). `harness:approve-plan` checks the sender and the exact request shape.
- **AC12 (revision 1, restated in revision 2):** With the Next bar in place, the pane's height is capped by `docsBodyCap`.
  - **When the app chooses the height** (on load and on resize), the chat keeps at least 160 px, or the pane shows collapsed.
  - **When the user opens the pane** (Expand or a drag), it stays open with a body of at least 120 px, and the message box's bottom stays inside the window.
  - **A drag** stops at the cap in force.
  - **The saved height and collapsed state** are never changed by a cap.

  Covered by unit tests for `docsBodyCap` and e2e (h).
- **AC10:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass.
- **AC11 (docs):** Every item in Design §8 is written on the feature branch:
  - the CHANGELOG entry under `## [Unreleased]`;
  - D58;
  - design-notes §6, §7 and §11;
  - workflow-engine.md;
  - CLAUDE.md;
  - PRD F4, workflow.md and README.md where stale;
  - the progress file's follow-ups.

## Open questions

- **2026-12-05, revision 1: the chat had no room.** At the default 1280 by 800 window, the open documents pane (405 px) and the new Next bar (87 px) left the chat 0 px tall, and the message box ran past the window. Decision: cap the pane's body so the chat keeps at least 160 px (Design §6 "The chat keeps room", AC12, amending D57's height rule). Not chosen: collapsing under 900 px instead of 800 px; fixing only the tests at 1440 by 900.
- **2026-12-05, revision 2: the cap could not keep the pane open at 800 px.** Measured at 1280 by 800, the main column has 602 px, and the fixed parts with a 120 px body and a 160 px chat need 756 px. Decision: the 160 px chat floor applies only when the app chooses the height (load, resize), so the pane starts collapsed below about 960 px of window height. An explicit Expand or drag is the user's choice: the pane opens with a body of at least 120 px, the chat may shrink, and the message box stays inside the window (Design §6, AC12, (h)). Not chosen: a strict cap with the documents-pane tests at 1280 by 1000, which CI's short runner windows may not reach; a scrolling main column, which would break the bar and message box being pinned at the bottom.
- **2026-12-05, revision 1: the bar's height.** Decision: keep the design's two-line bar. Not chosen: a compact one-row bar.
