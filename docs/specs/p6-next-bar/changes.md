# Changes: p6-next-bar

| File | Action | What and why | Task |
| --- | --- | --- | --- |
| src/shared/next-bar.ts | created | The Next bar's types, NEXT_BAR_TEXTS, nextBarOf (the node table, running rule and disabled reasons) and parseApprovePlanRequest. | T1 |
| tests/unit/next-bar.test.ts | created | Unit tests for every node row, the start screen and chat-only session, the running rule, the disabled-reason order and the request parser. | T1 |
| docs/specs/p6-next-bar/tasks.md | edited | Ticked each task after its check passed: T1 to T7 (T5 and T7 at the final run, round 2). | T1, T2, T3, T4, T4b, T5, T6, T7 |
| src/shared/chat-sessions.ts | edited | Added the receipt line type, ReceiptKey, RECEIPT_TEXTS, parseReceiptLine, isReceiptKey and planApprovedPrompt (the planner's fixed prompt; a function of the slug, since the spec's prompt names the feature). | T2 |
| src/main/sessions/store.ts | edited | Added the receipt append (receipt(), same queue and refusals as event()) and the load branch for receipt lines. | T2 |
| src/main/chat/runs.ts | edited | historyFrom maps an approved-plan receipt to the plan prompt and skips approved-spec. | T2 |
| src/renderer/workspace/ChatView.tsx | edited | Draws a receipt line with Receipt, the table's text and tone, right-aligned with its time. The receipt branch was first needed for typecheck in T2. | T2, T4 |
| src/renderer/workspace/NextBar.tsx | created | The Next bar: a labelled section with aria-live, the icon tile, the sentence, explanation and real Button elements, a disabled reason as title and a visually hidden description, the alert line, and the amber focus rule. | T4 |
| src/renderer/workspace/NextBar.css | created | The bar's styles in the four styles, tokens only, radius 12 (--radius-panel), reduced-motion spinner. | T4 |
| src/renderer/workspace/WorkspaceScreen.tsx | edited | Derives the bar's input and calls nextBarOf; wires Stop, Approve plan (harness.approvePlan), Approve spec (humanAction from the click), and Ask for changes (focus and placeholder override); places the bar above the message box on the start screen and in chat. | T4 |
| src/renderer/workspace/MessageBox.tsx | edited | Removed Stop and its onStop prop; Send is disabled while a reply is written; added placeholderOverride, the focus handle through the ref prop, and onDraftChange for the amber focus rule. | T4 |
| src/shared/next-bar.ts | edited | Added NEXT_BAR_TEXTS.failed, the alert text for a call that fails without a reason. | T4 |
| tests/e2e/next-bar.spec.ts | created | e2e scenarios (a) to (g) of Design §7 on seeded features and chats, the fake model server, and the 1440 by 900 screenshots of (c) and (d) in test-results/next-bar/. | T5 |
| tests/e2e/smoke.spec.ts | edited | The expected key list of the bridge includes approvePlan (the new member). | T5, round 1 |
| tests/e2e/planner-chat.spec.ts | edited | The Stop test now clicks Stop in the Next region and checks the message box has no Stop; its other assertions are unchanged. | T5 |
| src/renderer/workspace/NextBar.css | edited | Matched the design comparison: the bar is the message box's 800px column, the amber label is amber, the blue and working labels use the accent. | T5 |
| src/renderer/workspace/NextBar.tsx | edited | Matched the design comparison: the amber tile shows the gate's lock icon. | T5 |
| CHANGELOG.md | edited | An entry under Unreleased for the Next bar, Approve plan, the receipts and the Stop move, and the chat's room (the height cap). | T6, T6 round 2 |
| docs/decisions.md | edited | Added D58: the Next bar as a derivation, Approve plan as a user event with its own call, and the receipts as saved session lines; and the D57 amendment for the two height caps. | T6, T6 round 2 |
| CLAUDE.md | edited | The decisions range is now D1–D58, and the Next bar files are in the "Read before planning" list. | T6 |
| docs/design-notes.md | edited | §6 Next bar and Chat blocks gained their Built so far and receipt notes; §6 Documents pane gained the height cap and its default sentence is corrected; §7 gained the kept differences of the bar; §11 records the amber focus rule and the height cap; three p5 bullets now say the Next bar came in p6-next-bar; the p5-planner-chat Stop lines (§6 and §7) now say Stop is on the Next bar. | T6, T6 round 2; R1-1, round 1 |
| docs/workflow-engine.md | edited | A "Next bar" section (derivation, Approve plan, receipts, Approve spec wrap and the window), and the new files in "Where the code is". | T6 |
| docs/PRD.md | edited | F4's Built so far now says the Next bar is built, in place of "comes in phase 6". | T6 |
| README.md | edited | The decisions range is now D1–D58; the status paragraph says phases 0 to 5 are done and phase 6 is in progress, with its three rows so far (phase 5 is done). | T6, T6 round 2 |
| src/shared/documents-pane.ts | edited | Added CHAT_MIN_HEIGHT (160), PANE_MIN_BODY (120), docsBodyCap (the automatic cap, which collapses under 120, and the user's cap) and capInForce (the drag limit in force). | T4b, round 2 |
| tests/unit/documents-pane.test.ts | edited | Unit tests for docsBodyCap and capInForce: the automatic cap, the collapse threshold, the user's cap, and the drag limit. | T4b, round 2 |
| src/renderer/workspace/DocumentsPane.tsx | edited | Measures the free height after each render and on resize (measurePane); applies the automatic cap until the user opens the pane, then the user's cap; Expand and a drag set the user-opened state; aria-valuemax is the cap in force; saved height and collapsed state are never changed by a cap. A drag now starts from the body shown under the pointer. | T4b, round 2; R1-2, round 1 |
| tests/e2e/documents-pane.spec.ts | edited | openPanel opens the pane by an explicit Expand after the load; the reload step of (e) does the same; (h) now expects collapsed at 820 px and expanded at 1100 px (the threshold moved with the cap); the title of (h) follows. No assertion of the other scenarios changed. | T5, round 2 |
| tests/e2e/next-bar.spec.ts | edited | Scenario (h): at 1280 by 800 with a stored open state the pane is collapsed and the chat keeps 160 px; Expand gives a body of at least 120 px; the stored height shows at 1100 px; a drag stops at the cap. In round 1 the 1100 px check read the body once right after the resize and failed on a race; it now takes the skip from the window's content size and polls the body. | T5, round 2; R1-2 check, round 1; U1 (scenario h runs its 800 px checks only when the window reaches 800 px of content height, and records the skipped checks as annotations; 160 and 120 px unchanged) |
| src/renderer/workspace/Chat.css | edited | Removed the dead .message-box__send--stop rule and its comment: Stop is on the Next bar since p6-next-bar, so no element has that class. | R1-1, round 1 |
| docs/phases/phase-06-progress.md | edited | D58 under Decisions added, and row 3's follow-ups. | T6 |
| tests/unit/chat-sessions.test.ts | edited | Parser cases for the receipt line, the text table and the planner prompt. | T2 |
| tests/unit/session-store.test.ts | edited | Receipt append, restart restore and refusals. | T2 |
| tests/unit/chat-runs.test.ts | edited | The history maps an approved-plan receipt to the plan prompt (T2), and the Approve plan refusals, success and failure cases (T3). | T2, T3 |
| src/shared/spec-docs.ts | edited | Added setPlanStatus next to parsePlan: replaces only the first Status value, keeps the line ending and any BOM. | T3 |
| src/main/workflow/plan-approve.ts | created | approvePlanFile: reads PLAN.md through the environment, refuses an unreadable, a Status-less or an already approved plan, and writes atomically. No node:fs import. | T3 |
| src/main/chat/runs.ts | edited | ChatRuns.approvePlan: refusals in order, the plan write, the approved-plan receipt, and the run with the plan prompt; a logged() helper logs outcome codes only. | T3 |
| src/shared/bridge.ts | edited | Added the harness:approve-plan channel, the ApprovePlanResult type and the approvePlan member. | T3 |
| src/preload/index.ts | edited | Exposes approvePlan, sending only project and feature. | T3 |
| src/main/index.ts | edited | Added the harness:approve-plan handler (sender, exact request, linked session, runs.approvePlan), and wrapped approve-spec to save the amber receipt after a successful approval. | T3 |
| tests/unit/plan-approve.test.ts | created | setPlanStatus and approvePlanFile cases: good write, missing file, already approved, no Status line, size cap, failed write. | T3 |
| tests/unit/bridge.test.ts | edited | The exposed keys include approvePlan; the channel name and the two-key request. | T3 |
