# SDD Harness — Design notes

17 Nov 2026 · Companion to [`PRD.md`](PRD.md) and [`workflow.md`](workflow.md)

The 16 screens in [`design/`](design/README.md) are the source of truth for layout, copy and exact values: `design/screens/*.dc.html` hold the markup with inline styles, `design/png/*.png` show how each renders. These notes explain the system behind them and cover what static screens don't show: states, behaviour and rules. The app enforces the workflow itself; nothing in the UI depends on Claude Code hooks or typed commands.

| Page                  | Screens (files)                                                                                                                                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · Workspace         | New feature (`Flow0Empty`), Pick a ticket (`Flow1Start`), Plan and approve the spec (`Main`), Start the build (`Flow3Approved`), Building (`Flow4Building`), Review the result (`Flow5Done`), Shipped (`Flow6Closed`) |
| 2 · Build run         | Running (`Build`), Paused for a spec problem (`Build2Paused`), Round limit reached (`Build3Limit`)                                                                                                                    |
| 3 · Models and agents | Overview with tool permissions (`Providers`), Add a server (`Models2Add`), Test and assign (`Models3Test`)                                                                                                            |
| 4 · Projects          | Projects and Needs you (`Projects`), Add project: where (`Projects2Env`), checks and rules (`Projects3Setup`)                                                                                                         |

## 1. Principles

1. **Click, don't type commands.** Every workflow step is a button. The message box is for talking to Claude, never for driving the workflow.
2. **One next action, always visible.** The Next bar above the message box holds the single recommended action, with at most two alternatives.
3. **Documents are always on screen.** Story, Plan, Spec, Tasks, Ticket and Report sit in a pane at the top of the Workspace and update live.
4. **Human-only actions look different.** Approve the spec, approve the result, change an approved spec and decide after the round limit use amber, and nothing else does. Blue means the app or an agent is acting.
5. **Show enforcement.** The app enforces the rules; when it blocks an agent, the activity log says so in a Rule line. Agents' allowed tools are shown wherever the agent appears.
6. **Plain words.** Six stages (Start, Plan, Spec, Build, Review, Done) and job names (writes code, reviews code) instead of internal state ids and role names. Monospace only for paths, branches, model ids and commit messages.

## 2. Color tokens

Dark theme only in v1. Every text and background pair below meets WCAG AA (4.5:1) at the sizes used.

### Surfaces

| Token         | Hex       | Use                                                |
| ------------- | --------- | -------------------------------------------------- |
| `bg/titlebar` | `#0B0D10` | Window title bar, log box                          |
| `bg/app`      | `#0E1014` | Main content, input fields                         |
| `bg/rail`     | `#111317` | Sidebars, icon rail, right rails, table headers    |
| `bg/surface`  | `#14171C` | Cards, file rows, composer                         |
| `bg/raised`   | `#161A20` | Project switcher, search field, file chips in chat |
| `bg/chip`     | `#1A1E24` | Neutral chips, selected settings-nav item          |

### Title bar

| Token                  | Hex       | Use                                                                                  |
| ---------------------- | --------- | ------------------------------------------------------------------------------------ |
| `titlebar/close-hover` | `#C42B1C` | Close button hover, the Windows caption-button convention; text is white (`#FFFFFF`) |

### Borders

| Token            | Hex       | Use                                                                                                                                                                             |
| ---------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `border/subtle`  | `#23272E` | Panel dividers, card outlines, table rows                                                                                                                                       |
| `border/control` | `#2A2F37` | Buttons, inputs, selects                                                                                                                                                        |
| `border/strong`  | `#2F3540` | Composer outline, dashed "future" cards                                                                                                                                         |
| `border/field`   | `#667080` | Text fields, text areas, selects, and the sidebar search and the message box (3:1 on each surface, WCAG 1.4.11); `text/muted` on hover. Buttons and cards keep `border/control` |

### Text

| Token            | Hex       | Use                                        |
| ---------------- | --------- | ------------------------------------------ |
| `text/primary`   | `#E8EAED` | Body and headings                          |
| `text/secondary` | `#C9CED6` | Message body, list items, secondary values |
| `text/muted`     | `#A0A8B3` | Meta, labels, timestamps                   |
| `text/faint`     | `#8B939E` | Uppercase section labels, disabled text    |

### Accent (blue: the app and the agent)

| Token                | Hex                                      | Use                                                     |
| -------------------- | ---------------------------------------- | ------------------------------------------------------- |
| `accent`             | `#6EA8FE`                                | Primary buttons, current-item outline, progress         |
| `accent/on`          | `#0B1220`                                | Text and icons on `accent`                              |
| `accent/selected`    | `#22324D`                                | Selected tab, segment or rail icon, with `#CFE0FF` text |
| `accent/soft`        | `#1A2333`                                | User chat bubble, environment chip, with `#9CC2FF` text |
| `accent/active-card` | `#121822` or `#131B28`, border `#2B3E5E` | Active session, running agent, live round, current task |
| `link`               | `#8AB8FF`, hover `#B3D0FF`               | Links                                                   |

### Status

| Meaning                                | Strong    | Text on dark | Chip bg   | Panel bg / border                                            |
| -------------------------------------- | --------- | ------------ | --------- | ------------------------------------------------------------ |
| Human gate, needs you, changed (amber) | `#F0A247` | `#F5B862`    | `#3A2A12` | `#17130D` / `#5A4120`; inner `#1E1912`; muted text `#C9B48E` |
| Done, approved, online (green)         | `#4CC38A` | `#6FD6A0`    | `#16291F` | `#11201A` / `#2E5A44`; completed step dot `#3E7E5E`          |
| Blocked, error, unreachable (red)      | `#F2767A` | `#F59A9D`    | `#3A1A1C` | `#1A1012` / `#5A2A2C`                                        |

Red and green never carry meaning alone: every status also has a word ("blocked", "approved", "fixed in round 2") or an icon.

### Stages and color

| Stage (internal states)                        | Waiting on                         | Color                              |
| ---------------------------------------------- | ---------------------------------- | ---------------------------------- |
| Start (idle)                                   | You: pick a source                 | Blue current dot                   |
| Plan (planning, plan-approved)                 | Claude, then you for each question | Blue; amber while a question waits |
| Spec (spec-drafted, spec-changed)              | You: approve                       | Amber                              |
| Build (spec-approved, implementing, reviewing) | You to start, then the agents      | Amber until started, then blue     |
| Build paused (paused) or round limit           | You: decide                        | Amber                              |
| Review (build-done)                            | You: approve the result            | Amber                              |
| Done (closed)                                  | Nobody                             | Green                              |

Done stages show a green check; future stages a grey outline with their number.

## 3. Typography

Fonts: **Inter** (400, 500, 600, 700) for UI and **JetBrains Mono** (400, 500) for code. Bundle both with the app; don't load them from Google Fonts at runtime. (The PNG renders in `design/png/` fell back to system fonts; the `.dc.html` files name the intended ones.)

| Role                                 | Size / weight                | Notes                                         |
| ------------------------------------ | ---------------------------- | --------------------------------------------- |
| Page title                           | 20 / 600                     | Settings, Projects, Build headers             |
| Feature name in the Workspace header | 17 / 600                     |                                               |
| Section title                        | 15 / 600                     |                                               |
| Body, chat messages                  | 14 / 400                     | Line-height 1.55                              |
| Controls, list items, table cells    | 13 / 400–600                 |                                               |
| Meta, captions                       | 12 / 400                     |                                               |
| Section label                        | 11 / 600                     | Uppercase, letter-spacing .06em, `text/faint` |
| Badges and chips                     | 11 / 400–500                 |                                               |
| Activity log                         | 12 / 400, timestamps mono 11 | Line-height 1.6                               |

Monospace is reserved for file paths, branch names, model ids, URLs, hashes, task ids and commit messages.

## 4. Spacing, sizing, radii

- **Spacing scale (px):** 2, 4, 6, 8, 10, 12, 14, 16, 18, 22, 24, 28, 32. Layout uses flex or grid with `gap`, never margins between siblings.
- **Heights:** title bar 40, primary button 40, small button 32–34, chip button 26–28, input and select 38–40, two-line list item at least 44, icon-rail targets 48×48.
- **Radii:** 5–6 chips and code tags, 8 buttons, inputs and list items, 10 cards and document tabs, 12 panels, composer and Next bar, 999 pills.
- **Targets:** at least 44px wherever an action is the main thing on a row.

## 5. Layout

**Window.** Frameless Electron window with a custom 40px title bar (`-webkit-app-region: drag`; buttons inside it set `no-drag`). Windows and Linux: caption buttons on the right, 46×40 each. macOS: `titleBarStyle: 'hiddenInset'`, about 78px left padding for the traffic lights. Title bar: app mark, repo and path, branch once a build has started.

**Workspace shell:** sidebar (248–272) | main column, top to bottom: feature header with the stage stepper, documents pane, chat (content capped at 800 and centered), then the Next bar and message box pinned at the bottom.

**Other pages:** icon rail with labels (64) | content | optional right panel (380–440) for tasks and activity, or the Needs you queue. Multi-step tasks (add a server, add a project) are full-page wizards with a step row under the title and the Next bar at the bottom.

**Resizing.** Window minimum 1024×680. The documents pane can be collapsed to its tab row or dragged taller; the app remembers the height per user. Below 1024 the Workspace sidebar collapses to the icon rail. Wide tables scroll inside their own box.

## 6. Components

### Buttons

| Variant     | Style                                         | Use                                                                                              |
| ----------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Primary     | `accent` fill, `accent/on` text, 600          | One per view: New feature, Add project, Start build, Test connection                             |
| Gate        | `#F0A247` fill, `#1A1206` text, 600           | Human-only: Approve spec, Approve & push, Update the spec, Ask for changes after the round limit |
| Secondary   | Transparent, `border/control`, `text/primary` | Everything else                                                                                  |
| Ghost       | Transparent, no border, `text/muted`          | Low-weight alternatives: Not now, Not yet, Pause, Cancel                                         |
| Danger text | Transparent, `border/control`, `#F2767A` text | Remove provider                                                                                  |

### Chips and badges

- **Status pill** (999 radius, 11–12px) in the status chip colors.
- **Info chip** (999 radius): environment, ticket, branch.
- **Tool chips** on agent cards: allowed tools in green ("edit source"), withheld tools in neutral with "no" ("no git").

### Lists

- **Feature item** (Workspace sidebar): two lines, feature name with a status word right-aligned ("needs you", "building", "shipped"), then the next step. Active item: `accent/soft` background, `#2B3E5E` border.
- **History item:** one line, name left, "shipped · date" or "chat · date" right.
- **Provider card:** name, endpoint URL in mono for self-hosted, status chip, model count.

### Cards

- **Project card:** name and environment chip, path in mono, a six-segment stage bar, the state in words and its one action button (amber for decisions). Border and background follow the status color when something needs attention.
- **Agent card:** job name and state chip, model and provider, tool chips.
- **Round card:** two step rows with status dots; the live round has a blue outline; future rounds are dashed.

### Chat blocks

- **User message:** right-aligned bubble, `accent/soft`, radius 12/12/4/12, with "You · time" above.
- **Click receipt:** right-aligned pill with a check ("Approved the spec", "Picked PROJ-482"). Amber for human-only actions, green for approvals of plans and marking done, blue otherwise. Receipts replace showing commands.
- **Assistant message:** left, 30px avatar tile, "Claude · time" above, body in a `bg/surface` card with radius 4/12/12/12. A "writing…" pill while it streams. Copy button and cost under the card.
- **Progress steps** at the top of a reply: check or spinner rows ("Wrote the spec", "Drafted the child ticket").
- **Question card:** blue-outlined fieldset, one question, radio choices with a one-line consequence each, the recommended one marked, "Question n of m".
- **Pickers** inside replies, such as the ticket picker: search field plus radio rows, with one confirm button.
- **Event line:** centered text between two rules, with an icon ("Spec locked · code changes are now allowed").
- **Build card:** rounds as three small cards (done, live with a blue outline, dashed future), a progress bar and a link to the build view.

**Built so far (p5-chat-blocks, D53).** The chat blocks are built in `src/renderer/workspace/`: the progress steps above a reply (a check for a done step, a muted cross for a refused one, and a spinner on the current step while the reply is written); the question card, a blue-outlined fieldset with its question, "Question n of m", and one radio per option with its detail line and the Recommended mark; the Picker, a search field over the labels, radio rows and a Confirm button; the receipt, a right-aligned blue pill with a check; and the event line between two rules. Every model-given string is plain text.

**The amber and green receipts are used (p6-next-bar, D58).** Approve spec saves the amber "Approved the spec" receipt, and Approve plan saves the green "Approved the plan" receipt. Both are saved session lines with a fixed key, so they survive a restart, and their text and tone come from `RECEIPT_TEXTS` in `src/shared/chat-sessions.ts`. `ChatView` draws them with `Receipt`, right-aligned with the time, as the blue receipts are.

**Built so far (p6-build-start, D59).** The build's cards are drawn in the chat from the feature's build state and documents: the "Who does what" card at spec-approved (not saved), the build card under the latest "Started the build" receipt (saved as a receipt, the card drawn live), and the paused choices at a pause (not saved). The build events "The build stopped when the app closed" and "The build could not finish. Its report is in the Report tab." are saved event lines, drawn with the event line.

### Stage stepper

A row of six numbered dots with labels and a one-line status under each ("waiting on you", "in progress"), joined by short lines that turn green as stages finish. The current dot is blue, or amber when the stage waits on the user. It sits under the feature name; the Build view repeats it, and project cards show a six-segment mini bar.

**Built so far (p6-stepper-and-header, D56).** The stepper is built in the Workspace header (`src/renderer/workspace/StageStepper.tsx`, derived by `src/shared/stage-stepper.ts`): an `ol` named Progress with one item per stage, `aria-current="step"` on the current item (none when the feature is closed), the dots, labels and status lines of the table in §2, and the joining lines, which turn green after a done item. The Build view and the project card's mini bar are unchanged.

### Documents pane

A "Documents" label with Collapse, a row of tabs, then a preview. Each tab shows the name and a status line with an icon: check (done), amber dot (needs you), spinner (being written or worked on), lock (approved and locked), grey dot (draft), dashed outline (not created yet, with what it will be). The preview has a header (title, path, Open full, context actions like Compare with plan or View diff), a scrolling body around 210px tall, and a side column of facts (status, version, progress). The pane switches to the document that matters at each stage: Story while reading, Spec at approval, Tasks during the build, Report at the end. New or changed lines are highlighted.

In v1 the Ticket tab holds the child ticket as a draft ("draft · copy to Jira") with a Copy action; creating it in the tracker comes in v1.1 (PRD D8).

**Built so far (p6-documents-pane, D57).** The pane sits under the stepper and above the chat, with the six tabs, their statuses and texts from `docTabsOf` (`src/shared/documents-pane.ts`), and the stage's tab from `stageDocOf`. The Ticket tab says "draft · copy to GitHub", because the tracker is GitHub (D54). The preview is drawn from `parseMarkdown` (`src/shared/markdown-lite.ts`) as plain elements, so raw HTML, links and images show as text. A change on disk shows within 2 seconds, and the changed lines are highlighted with a "new" label until the document changes again. Open full is a dialog over the main column. The height is remembered. The default is collapsed under 800 px of window height, else 210 px (§11), and the height cap below can collapse it too.

**The height cap (p6-next-bar, revisions 1 and 2; D57 amended).** The chat keeps room beside the pane and the Next bar. The app's own choice (the default, a stored height, or a resize, until the user opens the pane) caps the body at the free height less 160 px; when that is under 120 px the pane shows collapsed, without changing the saved state. An Expand or a drag is the user's choice: the body is at least 120 px, the chat may shrink, and the message box stays inside the window. A drag stops at the free height. At 1280 by 800 and 1440 by 900 the pane starts collapsed, and a stored open state alone does not count as the user's choice after a reload.

**Built so far (p6-review-and-ship, D60): the Report tab.** The Report tab shows a one-line summary ("Built in n review rounds. a of m acceptance criteria pass. f files changed.") and one row per acceptance criterion, with the id in mono, the title from SPECS.md and a pass or fail chip in words. Its facts column gives the status (Waiting for your approval, Approved · push failed, Committed and pushed, or Shipped), the branch, and the commit once it is made (`src/shared/documents-pane.ts`, `DocumentsPane.tsx`).

### Next bar

A rounded bar directly above the message box (or at the bottom of Build and wizard pages): icon tile, a small "Next" label, the action as a sentence, an optional one-line explanation, and up to three buttons (primary first). Four styles: amber (human-only decision), blue (normal next step), blue with a spinner (agents working; offers Pause or See every step), green (finished). It never disappears; when there is nothing to do it offers the next feature.

**Built so far (p6-next-bar, D58).** The bar is built in `src/renderer/workspace/NextBar.tsx` (styles in `NextBar.css`, tokens only), derived by `nextBarOf` in `src/shared/next-bar.ts`. It is a labelled region with `aria-live="polite"`, and sits in the message box's 800 px column. The four styles use the design's tokens: amber (the gate button and the lock tile), blue, working (the spinner tile with Stop) and green (the check tile). The texts are the table of `NEXT_BAR_TEXTS`. A disabled button shows its reason as its title and in a visually hidden description, and a refusal shows in an alert line under the bar. Approve plan, Approve spec, Ask for changes and Stop are wired; the build, review and ship buttons wait for rows 4 to 6 (§7).

**Built so far (p6-review-and-ship, D60).** The review and ship rows are built: at build-done the amber bar offers Approve & push, Ask for changes and Not yet, and then Mark as done or Push again; at closed the green bar offers Start next feature, Open pull request and Copy ticket, in that order (p6-next-feature-and-walk, D61: the closed row reads "Shipped. Start the next feature?" with "Starts fresh with a short summary of this one."). The buttons follow `ship` (the documents read's ship facts) and `buildLive` (a controller is in this session). The Next bar's `NextBar.tsx` carries the new handlers.

### Choice cards and wizards

Decisions with consequences (spec problem, round limit) use large radio cards with a title and a two-line explanation, the recommended one outlined in blue, mirrored by the Next bar buttons. Wizards show steps as pills (done green, current blue, future dashed).

**Built so far (p6-build-start, D59).** The paused choices are built in `src/renderer/workspace/BuildChoiceCards.tsx` (styles in `BuildChoiceCards.css`, tokens only): one radio card per choice with its title and a two-line explanation, Revise the spec recommended and outlined in blue at a spec problem (Continue as a deviation and Stop the build beside it), or Continue recommended and Stop the build at a user pause. The spec problem's text comes first, as plain text. One Confirm button does what the matching bar button does, and the bar's buttons stay in step with the cards. Revise is disabled with the limit's text when no revisions are left.

### Tasks panel

A to-do list of the feature's tasks (from `tasks.md`), at the top of the Build view's side panel; the Tasks tab in the Workspace documents pane uses the same rows. Header: "Tasks", "n of m done", an All / Open switch, and a green progress bar.

| Row state  | Treatment                                                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Done       | Green filled circle with a check; title struck through in `text/faint`; the round it finished in                                                           |
| Now        | Card with `accent/active-card` fill and blue border, spinner in the circle, bold title, "Now" chip, and a line saying who is on it and what they are doing |
| Paused     | Same card in the amber panel colors, pause icon, "Paused" chip and the reason                                                                              |
| Issue left | Amber card, "1 issue left" chip, the measured value against the limit                                                                                      |
| Proposed   | Dashed blue border and circle, "proposed" chip; added only if the user approves the spec change                                                            |
| To do      | Empty grey ring; the next one says "up next"                                                                                                               |

Each row shows its id (T1, T2) in mono. A task ticks off when the reviewer confirms it, not when the writer finishes.

**Built so far (p7-tasks-panel, F5).** The panel is `TasksRows` (`src/renderer/workspace/TasksRows.tsx`, styles in `TasksRows.css`, tokens only), drawn from `buildTasksOf` in `src/shared/build-tasks.ts`. It shows the six states of the table: Done with the round that confirmed it, Now with its worker line ("Writer is writing code" or "Reviewer is checking it", from the ledger's phase), Paused with "Paused by you" or the open spec problem's text, Issue left with "n issues left" and the first open issue, Proposed (empty until p7-decision-screens feeds it) and To do with "up next" on the first to-do row after Now. Each row has a text label or chip, so the state is never colour alone. The header has "n of m done", a `progressbar`, and the All / Open group (`aria-pressed`, Open hides Done rows; the choice is not saved). The footnote is "From tasks.md · ticks off as the reviewer confirms each task.". The same component is the Workspace Tasks tab's, and its count is the reviewer-confirmed one. The Now spinner stops under `prefers-reduced-motion`.

### Build main column (p7-rounds-agents-issues)

The main column of the Builds page, under the header and beside the Tasks panel. It is drawn by `src/renderer/builds/BuildMain.tsx` (styles in `BuildMain.css`, tokens only) from the pure derivation `src/shared/build-main.ts`. Every status is a text label; colour only repeats it.

- **Review rounds.** Heading "Review rounds", the note "up to <limit>; the app stops at <limit>", then one card per round of the current revision. A finished round shows its verdict and its finding count ("Found issues · 2 findings", "Passed · 0 findings"). The live round has a blue card with "now" in its title, the phase in words ("reviewing code") and the worker line ("Reviewer is checking it"). Each later round is a dashed card: "Runs only if round <n-1> finds issues.". Round 1 before the code exists reads "Runs after the code is written.".
- **Who is working.** Three cards: "Writes code", "Reviews code", "Reads big files". Each has its model from the ledger header ("not recorded" when the ledger gives none; "not used" for the reader), a status chip with its word (writing, waiting, checking, idle), green chips for the job's allowed tools (from `effectiveTools` over `BASE_TOOLS`, so a project's removal takes a chip away) and grey chips for what the job may not do: "no spec edits", "no git", "no network" for each job, and "no edits" for the reviewer and the reader. A live agent has a spinner ring that stops under `prefers-reduced-motion`.
- **Issues found.** A real table with the header cells Issue, Criterion, Where and Status, one row per finding of the current revision, once, with its latest state. Status words: "rejected", "fixed in round <n>", "checking", "open". The criterion is the AC ids the problem names, else "see failing: AC…" for the review's failing criteria, else a dash. A ledger without the Problem column shows "not recorded".
- **Files changed.** The summary "<n> files · +a −d · matches git" (or "differs from git", or "not checked against git" when git was not read). One row per changes.md path with its added and removed lines; a binary file reads "binary"; a path git does not show reads "not in git" and a path git shows that changes.md does not list reads "not in changes.md".
- **Next bar.** Below the main column, the same bar and buttons as the Workspace's for the same feature (`nextBarOf` and `NextBarView`).

### Activity log (p7-activity-log)

The Activity panel of the Builds page's side panel, under the facts. It is drawn by `src/renderer/builds/ActivityLog.tsx` (styles in `ActivityLog.css`, tokens only) from the pure derivation `src/shared/build-activity.ts` (D62). Every status is a word; colour only repeats it.

- **Heading and filters.** "Activity", then a group labelled "Filter" with four real buttons, All, Files, Tests and Rules, each with `aria-pressed`. All is pressed at first.
- **Lines.** Newest at the bottom. Each line has its local time in the mono font (H:MM:SS), an actor word (writer, reviewer, rule or app), then its text. The texts are fixed templates: "read <path>", "listed <path>", "searched <path>", "created <path>" or "wrote <path>", "edited <path>", "ran <program> · passed" or "· failed" (and "ran <program>" while a command has no result), "read ticket <id>", "blocked: <job> tried to <verb> <target> (<reason>)", "reverted: <path> was <action> after a command", "network: <program> ran with proxy-only network", and plain sentences for the build's steps ("round 2 review started", "round 2 found 1 issue", "paused by you", "build done · clean").
- **Tones.** Normal text uses the secondary text colour, passed commands the green text colour, failed commands and rule lines the red text colour, and app lines the accent text colour. A command reads passed only when its first output line is the status line `exit code 0` that run_command writes; a non-zero exit, a time-out or a signal reads failed, and the panel never shows the output itself. A rule line always carries the actor word "rule" and its "blocked:" or "reverted:" text, so colour never tells it alone.
- **Scrolling.** The list keeps the view at the end while lines arrive. A scroll up stops that, and a return to the end starts it again.
- **Empty states.** "No activity yet." when the feature has no records; "Nothing in this filter yet." when the filter in view matches none.

### Decision screens (p7-decision-screens, D63)

The Builds page draws two screens in place of its main column, from `src/renderer/builds/`, styles in `DecisionScreens.css` (tokens only, focus rings on every control).

- **Spec problem** (`SpecProblemScreen.tsx`, Build2Paused): an amber banner with a padlock, a title ("Build paused: the problem is in the spec, not the code") and a line that says who found the problem, what it is, and that the code so far is kept, uncommitted. Two cards, labelled "Spec" and "Conflicts with", side by side at 1440 wide and stacked below 960 px. Then "How do you want to handle it?" over the three choice cards (the choice-card styles of `BuildChoiceCards.css`). While a revised spec waits, the choices give way to one line, "The changed spec is waiting for your approval in the chat", and a Back to chat button. The suggested spec change is a side block above Activity: the hint, or a line diff in which removed lines start with "−" and added lines with "+", in `--red-text` and `--green-text`; a gap line reads "…".
- **Round limit** (`RoundLimitScreen.tsx`, Build3Limit): the round cards, then an amber banner "n of n rounds used · k issues left" with the line "The app stops automatic fixing after n rounds so a build can't loop forever.", then "The open issue" (or "The open issues") as a table with the columns Issue, Severity and Location, the failing criteria under it, and "Your options" as the three review actions.
- **The choices** are one radio group each (a fieldset with its legend), every card a real input with its label. The recommended card is outlined in `--accent` and selected first. A disabled card shows its reason under its text, and is linked to its input. One Confirm button runs the selected choice; a refusal shows its reason under the button. With the project unreachable, every input is disabled.

### Shared states (p9-states, D71)

- **Busy button:** `Button` with `busy` keeps its label, shows a spinner before it, sets `aria-busy` and `aria-disabled`, and takes no click or submit. The spinner stops turning under `prefers-reduced-motion`. Source: `src/renderer/components/Button.tsx`, `Button.css`.
- **Skeleton:** `src/renderer/components/Skeleton.tsx`. Still bars in `bg/chip` in three shapes (line, row, card), hidden from screen readers, with one visually hidden line for them, read through the announcer after the 200 ms wait (D72). The bars appear 200 ms after they are drawn and do not move.
- **No projects card:** `src/renderer/components/NoProjectsCard.tsx`. The heading, the environments line and Add project, centred in the free space of its column. Shared by Projects and the Workspace's main column.
- **Unreachable banner:** `src/renderer/components/UnreachableBanner.tsx`. The red panel, the read-only text, Reconnect, and the reason if Reconnect is refused. Shared by the Workspace and Builds.
- **Failed load:** `src/renderer/components/LoadFailed.tsx`. The red panel with its sentence and Try again, for a first read that failed (Projects, the Workspace and the chat).
- **Pointer states:** `src/renderer/styles/controls.css` holds the hover and pressed rules of the controls that had none. A selected control keeps its fill on hover and press. A test lists the controls (`tests/unit/control-states.test.ts`).

### Forms

Labels above fields (12px, `text/muted`). Inputs 38–40px, `bg/app` fill, `border/field` (D72; the field's edge is 3:1 against its surface, and it goes to `text/muted` on hover). URLs, keys and model ids in mono.

### Action menu

Ctrl+K, or ⌘K on macOS, opens the action menu from any page, also from a text field (D72). It is a native modal dialog named "Actions", with a search field and a list under it. The field is a combobox over the list; the active option is named by `aria-activedescendant`, and the first one is active when it opens and after each change of the search. Up and Down move and stop at the ends, Home and End go to the first and the last, Enter runs the active entry, and a click runs the one clicked. Esc, a click outside and Ctrl/Cmd+K close it, and the focus goes back where it was. With no match it says "No actions match". It has no button of its own. Its entries are the five pages, New feature (Ctrl+N, ⌘N), Switch project (Ctrl+P, ⌘P), Add project and one "Open <feature>" for each open feature of the project in view. It holds no human-only action (D3), and typing only filters the list.
Secrets in password fields, stored in the OS keychain (Electron `safeStorage`), never in project files. Toggles are `input type="checkbox" role="switch"`; rules the app requires are shown on and disabled.

### Icons

24px-grid stroke icons drawn at 12–18px, stroke 2 (2.4–3 for checks and plus). One icon set in the build (for example Lucide). No emoji. Icon-only buttons always carry `aria-label`.

## 7. Screen behaviour

### Workspace (page 1)

1. **New feature.** Three option cards (start from a ticket, I already have a spec, describe an idea), a line of readiness checks, and "Or continue" links. The documents pane shows every tab as a dashed placeholder. Typing in the message box counts as "describe an idea".
2. **Pick a ticket.** Claude shows the user's open tickets with no spec in a picker. After the pick, the Story tab fills and Claude lists the open points it will ask about. Next bar: working, with Stop.
3. **Plan, then approve the spec.** One question at a time with choices; free-text answers also work. The plan summary appears in the reply and the Plan tab; approving it is a button in the reply. The spec opens in the Spec tab with new lines highlighted. Next bar: amber Approve spec and Ask for changes.
4. **Start the build.** A receipt, the "Spec locked" event, the child ticket (a draft in the Ticket tab in v1; created in the tracker from v1.1), and a "Who does what" card with Change buttons. Next bar: Start build.
5. **Building.** A live build card in the reply; tasks tick off in the Tasks tab. The user can keep chatting; answers come from the changes and review notes. Next bar: progress with See every step and Pause.
6. **Review the result.** Four headline numbers, the Report tab with a pass row per criterion, and the commit message, editable. Next bar: amber Approve & push, Ask for changes, Not yet.
7. **Shipped.** Receipts for approve and mark as done, a shipped summary with the follow-ups, Copy ticket (v1 keeps the child ticket as a draft for the user to paste into the tracker), and Start next feature, which carries a short summary forward and drops the rest of the context.

**Built so far (p5-workspace-shell, D50).** The sidebar of Flow0Empty is built with its own values: the switcher, New feature, search, In progress (each feature's word, tone and next step) and History (`shipped · <date>`), with Models & settings at the foot. The main column has the feature's name in its header, the read-only banner of an unreachable project, and an empty chat region for `p5-chat-sessions`. Below 1024 px the rail replaces the sidebar. The rail's four pages are enabled, and Builds and Models are placeholders until phases 7 and 8.

**Built so far (p5-chat-sessions, D51).** The chat of `Main.dc.html` is built in the main column's chat region: the date separators, the user bubbles with `You · <time>`, the assistant cards with their avatar, `Claude · <time>` and Copy, the empty and skipped lines, and the message box with its disabled "+" and Send. The list is the centred 800 px column. An unreachable project's history shows, and its message box is disabled with the reason.

**Built so far (p5-planner-chat, D52).** A reply streams into a live card with the `writing` pill beside the `Claude · <time>` header, outside the announced list, and the text fills in as it arrives. When the reply is saved, the card shows its token count as `<n> tokens` (`1 token`, or `1.2k tokens` from 1,000), with Copy. A reply that was stopped shows `Stopped` in place of the count and keeps its partial text; a failed reply shows a red error card with a fixed sentence and no count. While a reply is written, the message box is disabled, and Stop is on the Next bar above it (moved there in p6-next-bar, D58). Without a connected model, the message box is disabled with its reason, and the No providers banner shows above the pages.

**Built so far (p5-new-feature-flow, D55).** Steps 1 and 2 are built. Step 1 is the start screen of Flow0Empty: the heading "What are we building?", the readiness chips, the three cards (Start from a ticket marked Recommended, I already have a spec, and Describe an idea), and Or continue, with the message box below. Step 2 is the ticket picker of Flow1Start, on the start screen and not in a reply: a search field, radio rows with the issue number, title and age, Use this ticket, and the loading, empty and error states. The file and paste path of "I already have a spec" and the focus of the message box for Describe an idea are built as well.

**Built so far (p6-stepper-and-header, D56).** The header of `Main.dc.html` and Flow3Approved to Flow6Closed is built: the title row with the name, the ticket chip when the SPECS.md has a ticket, and the lock chip ("Code changes allowed" or "Code locked until a spec is approved"); under it the stage stepper of §6. The ticket chip opens its GitHub issue only when the ticket names an issue of the project's repository (D56); otherwise it is plain text. A refusal of the chip is one line under the title row, `role="status"`, which clears on the next selection.

### Kept differences from the planner chat design (p5-planner-chat, AC5 and AC6)

- **The cost figure is built since p9-usage-tracking (D69).** The line under an answered reply reads "14.2k tokens · $0.06", with the unpriced part named when only some of it has a price, and the tokens alone for a server marked private, a model with no known price and an older message. See "Built and kept differences (p9-usage-tracking)" below.
- **Stop is on the Next bar,** not in the message box. p6-next-bar (D58) moved it there, and Send is disabled while a reply is written.
- **The No providers banner is above the pages,** in the app shell, not on each screen's own header, so one banner covers every page while no model is connected. It follows the store live (p8-routing-and-self-hosted-only, D67): the window reads the model state again on each models change and on each projects change, so the banner appears when the last planner model is removed and goes when one is saved, with no restart. It shows only while no planner model exists app-wide; a project's refusal is shown where its job starts, not in the banner.
- **The banner and the error card use the amber and red tokens of §2,** with no new hex value.

### Build run (page 2)

- **Running.** A to-do style Tasks panel tops the side panel: a progress bar, done tasks checked and struck through, the current task in a highlighted card with a Now chip and who is working on it, then the tasks still to do. Paused or problem tasks turn amber; tasks a spec change would add appear dashed as "proposed". Below that: review rounds, agent cards with model and tool chips, issues table, files changed (checked against git), and an activity log filtered by All, Files, Tests and Rules. Rule lines are red and name what was blocked and why.
- **Paused for a spec problem.** Amber banner, the spec text and the conflicting rule side by side, three choice cards, and a suggested spec diff in the side panel. Updating the spec reopens approval; the build resumes from the paused round.
- **Round limit reached.** All rounds shown, the open issue with measured value and limit, and three choices: Ask for changes (one extra round, counted separately), Approve as it is (issue goes in the report and a follow-up is drafted), Not yet.

**Built so far (p6-build-start, D59): steps 4 and 5.** Step 4 (the spec is approved, and Start build) is built: the Next bar's Start build and Not now, and the "Who does what" card in the chat, with its Change disabled until phase 8. Step 5 (the build runs) is built: the "Started the build" receipt with the build card (the rounds, the tasks' progress and See every step), the working bar with See every step and Pause, the Tasks tab counting up as tasks.md is ticked, and the paused choices. The Build view's header, side panel and Tasks panel are built in p7-tasks-panel (below); its rounds, agents, issues, files and activity are the later phase 7 rows.

**Built so far (p6-review-and-ship, D60): steps 6 and 7.** The review result is built: the card under "Build finished" with the four numbers (criteria pass, files changed, review rounds, issues fixed), the sentence that names the Report tab, and the commit message with Edit, which keeps an edit for the Approve click. Ask for changes opens a notes field (one change per line) and runs a change round. The amber bar offers Approve & push, Ask for changes and Not yet; after the push it offers Mark as done, and after a failed push Push again. The receipts "Approved the result" (amber, with the ship reply: the commit, the push and the ticket draft) and "Marked as done" (green, with the shipped card: the follow-ups from SUMMARY, or "No follow-ups", and Copy ticket) are saved in the chat, and the bar at closed is green with Copy ticket.

**Built so far (p7-tasks-panel): the Builds page.** The page is `src/renderer/builds/BuildsPage.tsx` (styles in `BuildsPage.css`), in place of the Builds placeholder. Its header has Back to chat, the title "<Feature> · build", the ticket chip (it opens the issue only when the ticket is an issue of the project's repository, as in the Workspace), the branch chip (the project's current branch, read at every node, and left out when git gives none), the stage stepper (`StageStepper`) and a Build ledger button that opens the ledger in the reader. The main column holds a placeholder for the rounds, agents, issues and files of the later rows. The side panel is full height and holds the Tasks panel (`TasksRows`, with its heading) and the facts: Rounds "n of limit" and Spec "locked · v<revision + 1>". With no feature selected it shows "No build to show", and with a feature that has no ledger "No build yet"; both point back to the Workspace. The page reads the feature's documents through the Workspace's watch and the build's push, so it redraws within 2 seconds of a change.

### Kept differences from the Build design (p7-tasks-panel)

Checked against `design/png/Build.png` at 1440 by 900 during a build (the capture is `test-results/build-view/builds-page-building.png` from `tests/e2e/build-view.spec.ts`). The layout, header, stepper, Tasks panel and facts follow the design. These differ, each with its reason:

- **Elapsed and Cost are built since p9-usage-tracking (D69).** The facts show them above Rounds; see "Built and kept differences (p9-usage-tracking)" below.
- **No measured value on an Issue left row, and "round n" instead of "fixed in round n".** The ledger does not record the measured value, and a finding is not tied to a task, so the row shows the round that confirmed the task.
- **Back to chat is a secondary button, not a text link.** It is a real `button` with a visible focus ring (AC6).
- **A Build ledger button in the header.** It is in the spec (G1) and the design has none. It opens the same reader as See every step did before.
- **The title bar reads "Builds / <feature>", without the project's name.** The page's target holds the project's id, not its name.
- **The main column was a placeholder here, until p7-rounds-agents-issues drew the round, agent, issue and files cards (see its list below).**
- **No Proposed rows yet.** The state is built and tested, and its input stays empty until p7-decision-screens.

### Kept differences from the Build design (p7-rounds-agents-issues)

The main column, its agent cards, round cards, issues table, files list and the page's Next bar follow `design/screens/Build.dc.html` and `design/png/Build.png`. The capture for the comparison is `test-results/build-view/builds-page-main.png` (the CI e2e, `tests/e2e/build-view.spec.ts`, test (g), at 1440 by 900). These differ, each with its reason:

- **No per-round timing (no "4 min 12 s" on a round card).** The usage records time per writer and reviewer step, not per review round (a non-goal of p9-usage-tracking); the round card shows its verdict and finding count instead.
- **A round's worker line says what the ledger holds.** "Found issues · 2 findings" and "Passed · 0 findings" replace "Review found 2 issues" and "Wrote code · 7 files" (the ledger has no per-round file count), and the live round reads "Reviewer is checking it" without a criteria range, since the ledger holds no progress through the criteria.
- **The reader shows "not used", not a model.** The build gives the reader no model, so its card has none to show.
- **The reviewer and the reader also show "no spec edits" and "no network".** The spec gives every job those three grey chips; the design lists only what differs for each job.
- **The reader's allowed chips are the base set: read files, list files, search files, read ticket.** The design's "read Jira" is not a tool in the registry (D30); the chip labels are the tool names in plain words ("edit files", "run commands"), not the design's "edit source" and "run tests".
- **A finding's criterion is read from its problem text.** The design shows the criterion as given; the ledger gives it as the AC ids the problem names, or the review's failing criteria, or a dash.
- **Issue statuses "rejected" and "open" have their own words.** The design draws only "fixed in round 2" and "checking"; the other two follow the spec's status rules.
- **Ask for changes and Start next feature go back to the Workspace from the Builds page.** Both need the Workspace's notes card and carried summary, so the page returns to the feature's chat, where the same button runs. "Not now" and "Not yet" also return to the chat, where the message box is; the page has none.
- **Elapsed and Cost are built since p9-usage-tracking (D69).** See "Built and kept differences (p9-usage-tracking)" below.

Checked against the captures of the local e2e run (`test-results/build-view/builds-page-main.png`, test (g), and `builds-page-build.png`, test (h), both at 1440 by 900; the CI run captures the same). Beyond the list above, the captures show these differences, each with its reason:

- **The models read "fake".** The fake model server's name, from the ledger's header. The design's "Qwen3 Coder 30B" and "Claude Sonnet 5.5" are its sample values; the card shows what the ledger holds.
- **A live agent's chip has a spinner ring.** The design puts its spinner on the Tasks panel's Now row. The ring marks a writing or checking agent, and it stops under `prefers-reduced-motion`.
- **The files summary reads "+3 −0".** The spec's form is "n files · +a −d", so a zero removal is written as "−0"; the row shows only its non-zero counts, as the design's rows do.
- **One file is one full-width row.** The design's nine files sit in two columns; the list is an auto-fit grid, so a single file takes the row and nine files take two columns.
- **An empty issues table keeps its header and says "No issues found in this revision yet."** The design draws no empty state; the row is a full-width cell.
- **The Next bar shows the state the build is in.** Test (g) is an interrupted build (Start build only), and test (h) is a build waiting on the result (Approve & push, Ask for changes, Not yet). The design shows its own sample state (Back to chat and Pause).
- **The reader's card and the Tasks rows follow the earlier list.** The reader shows "not used", and the Tasks panel itself holds no Elapsed or Cost; they are in the facts under it.

### Kept differences from the Build designs (p7-decision-screens, G5)

The three Build screens were captured at 1440 by 900 by the e2e (`test-results/build-view/builds-page-build.png`, `builds-page-spec-problem.png` and `builds-page-round-limit.png`, the tests (h), (j) and (k) of `tests/e2e/build-view.spec.ts`) and compared with `design/png/Build.png`, `Build2Paused.png` and `Build3Limit.png`. The layout matches in each: the banner, the two cards, the choices and the suggested change above Activity on the pause; the banner, the round cards, the table, the failing criteria and the options on the limit. The differences kept are:

- **The choice wording is the app's own.** "Revise the spec", "Continue as a deviation" and "Stop the build" on the pause, and "Ask for changes", "Approve & push" and "Not yet" on the limit, where the design says "Update the spec", "Keep the spec as it is", "Stop build", "Approve as it is" and "Not yet". The Workspace's cards and the Next bar use the app's words, so the two places agree (D63).
- **The open-issue table has no Measured and no Limit column.** The reviewer's report gives an issue, its severity and its location; the table shows those, and the failing criteria under it (D63).
- **Elapsed and Cost in the facts are built since p9-usage-tracking (D69).** On the limit screen they show the build's working time and its cost, as Build3Limit does (see "Built and kept differences (p9-usage-tracking)" below).
- **The diff is shown only after Revise.** Before a choice the suggested change is the hint (the reviewer's suggested fix), not a drafted diff. Claude drafts a revision only after the person chooses Revise the spec, which keeps the build loop's transitions unchanged (D63).
- **The proposed row shows only while a revision waits.** The design lists the drafted task (T8, "proposed") under the pause; the app has no drafted task until Revise, so the Tasks panel shows the rows of the current `tasks.md` at the pause.
- **The pause's banner line is the record's text**, "The reviewer found: <problem> (spec line: …). The code so far is kept, uncommitted.", not the design's longer sentence, which needs the reviewer's own prose.
- **The cards show the record's texts in the mono face,** the spec's words and the source, not the design's sans text.
- **Choices are a plain line each, with a Confirm button** under the group, and the choice cards are 560 px wide; the design's cards are full width with two-line explanations, and its buttons sit in the Next bar. The Next bar keeps its own sentence and buttons, so on the pause it reads "The build is paused on a spec problem", not the design's "Decide how to handle the spec problem".
- **The round-limit banner has no icon, and the choices have no explanation line.** The banner's amber and its text carry the status; the design's alert icon and its explanations are not drawn.
- **The round cards are the existing ones.** Their wording ("Found issues · 1 finding") and their plain last card are the p7-rounds-agents-issues cards; the design's wording ("2 issues") and its amber last round are not drawn.
- **The limit screen is taller than the design at 900 px,** so the page scrolls to reach the Next bar; the design fits the same content in 900 px.
- **The captures show a fixture's state.** The default Build capture is a clean build that has ended (the design shows a build in progress); the names, the ticket, the branch and the counts are the fixture's, not the design's.

### Kept differences from the Build design (p7-activity-log)

The Activity panel follows the aside of `design/screens/Build.dc.html` and the design capture `design/png/Build.png`. The comparison capture is `test-results/build-view/builds-page-activity.png` (the e2e `tests/e2e/build-view.spec.ts`, test (i), at 1440 by 900). The comparison is done: the orchestrator ran that spec locally under the user's pre-approval (9 passed) and compared the capture with `design/png/Build.png`. The layout matches: Activity under the facts in the side panel, the "Activity" heading, the four filter buttons with the pressed one highlighted, the log box, and the refused write as a red line with the actor word "rule" and its "blocked: writer tried to edit …" text. The list below is the differences the plan and the spec keep, and those the comparison found.

- **No reviewer stream line.** The design's "checking AC5 …" line is the reviewer's streamed text, which the log does not record (a non-goal of the spec). The log shows the reviewer's tool calls and the round's verdict only.
- **No test counts.** The design's "ran npm test · 41 passed" reads "ran <program> · passed" here: counts are not parsed from command output, only passed or failed (D62).
- **"wrote" for every write.** The design's "created tests/auth/logout.test.ts" needs the write's result to say the file was created. The write tool's result does not say so, so each write reads "wrote <path>" until it does.
- **Tokens, not the design's hex values.** The panel's colours are the tokens of §2 (the log box is `--bg-app`, the rule and failed text `--red-text`), so the shade differs slightly from the design's values, with the same roles.
- **Elapsed and Cost are in the facts above the panel,** since p9-usage-tracking (D69), not in the Activity panel itself, as the design has them.
- **The rule line shows the full target and the full reason.** The design's refused line reads "blocked: writer tried to edit SPECS.md (spec is locked)"; the panel reads "blocked: writer tried to edit docs/specs/build-demo/SPECS.md (not allowed: the spec is approved; spec files are read-only)". The target is the sanitized rule target (a path, cut at 200 characters, D31), and the reason is the policy's fixed text; shortening either would write words the policy does not give. In the 380 to 440 px panel the line wraps over about four lines. Kept.
- **One line in the capture.** The capture is taken at the fake build's first refused call, so the log shows that one rule line; the design shows a mixed sequence of file, test and rule lines. This is the state of the fake run, not a layout difference.

### Kept differences from the review and shipped designs (p6-review-and-ship, AC9)

- **No "tests pass" number.** The four numbers are criteria pass, files changed, review rounds and issues fixed. Nothing records a test count (a writer's word is not a run), so the review rounds stand in for it.
- **The time and cost lines are built since p9-usage-tracking (D69)** on the review result card and the shipped card; see "Built and kept differences (p9-usage-tracking)" below for where each sits.
- **No View diff.** The changed lines are not offered from the review card; the Report tab and the changed files are the review's record.
- **Files changed is in SUMMARY's body,** as the list of its changes table, not a list with line counts.
- **No "Claude · time" header on the review card.** The card is drawn in the chat column without the assistant's avatar and time line, as the cards of the build are; Flow5Done draws it under a Claude message.
- **The commit row is inline, not boxed.** The message in mono and its Edit button sit in one row under the tiles, not in a bordered box.
- **No check tile on the shipped card.** The shipped card has its title in green and the follow-ups, with no check icon tile as Flow6Closed draws.

### Built and kept differences (p9-usage-tracking, G7, AC12)

**Built so far (p9-usage-tracking, D69).** Time and cost show in the five places the designs draw them: the line under an answered chat reply, the build card, the review result card, the shipped card and the Builds page facts. Every cost is the vendor's list price (D69). The texts are fixed in `src/shared/usage.ts` (G6): "$0.31", "<$0.01" under one cent, "$0.31 + 12.4k tokens" when only some tokens have a price, "12.4k tokens" when none has, and a working time such as "6 min 40 s". A model with no known price and a server marked private never read "$0.00": they show tokens only. A build from before this work has no records, so its cards show no line and the facts read "—". While a step runs, the build card's and the facts' time count up once a second; the figure is plain text, in no `aria-live` region.

The five places were compared with `Main.png`, `Flow4Building.png`, `Flow5Done.png`, `Flow6Closed.png`, `Build.png` and `Build3Limit.png` at 1440 by 900. The captures are `test-results/usage/` (`main.png`, `flow4-building.png`, `flow5-done.png`, `flow6-closed.png`, `build.png`, `build3-limit.png`, and the card clips `card-build-head.png`, `card-review.png` and `card-shipped.png`) from `tests/e2e/usage.spec.ts`. The shipped card's subtitle, the Builds facts and the chat note match the designs' text, size and token colours. These differ, each with its reason:

- **The captures show the fake server's small numbers.** A fake reply of a few hundred tokens reads "1 s · <$0.01" or "6 s · <$0.01", not "6 min 40 s · $0.31". The fake server is priced as `gpt-4o`, so its figures are real list prices of very small requests. The text formats are checked in the unit tests with the designs' own values.
- **The build card's line sits beside the title "Build".** The design's card title is "Review round 2 of 3", and the line sits after it, with See every step on the same row. The app keeps its card (a "Build" title, the round cards, the tasks bar and See every step in the foot), so the line follows the title.
- **The review result card draws "Build total 11 min 52 s · $0.46" as its own muted line** at the foot of the card. Flow5Done draws it in the footer row of the Claude message beside the Copy reply icon; the app's card is not a message and has no Copy, so the line sits inside the card.
- **No "Session total · $0.58" line under the shipped card.** It repeats the figure of the shipped card's subtitle (the feature's total), so it is left out.
- **The shipped card's time is "from start to push" unless the session started from a ticket.** The walk starts from an idea, so its capture reads "1 minute from start to push · <$0.01", where the design's ticket-started session reads "32 minutes from ticket to push · $0.58". The time is the clock time from the session's first item to its last "Approved the result" receipt, not working time.
- **The design's Elapsed is working time.** "Elapsed" on the facts adds up the writer's and the reviewer's steps only (pauses, waits for the user and time with the app closed are in none), so it can read less than the clock time since Start build.
- **No time per review round and no estimate.** The round card keeps its verdict and finding count, and the Who does what card has no "About 10 min · $0.30–0.60" line. Both are non-goals of p9-usage-tracking.
- **The Build3Limit facts keep Spec where the design draws Tests.** The row "Tests 43 of 44 pass" needs a test count the app does not record (see the review result card's list above); Elapsed and Cost above Rounds match.

### Models and agents (page 3)

- **Overview.** Provider cards (status, URL for self-hosted, model count), an "Add a self-hosted server" card, the "Who does what" table with backups and warnings, and the read-only "What each agent can do" table. Projects can remove tools, never add.
- **Add a server.** Preset cards fill the address format: vLLM, Ollama (OpenAI-compatible, `:11434/v1`), LM Studio, llama.cpp, TGI/SGLang, LiteLLM, agentgateway, and Other (any OpenAI- or Anthropic-format URL). Then name, address, optional key and headers, and a "private server" checkbox for self-hosted-only projects.
- **Test and assign.** Three tests per model (chat, use tools, edit a file and run tests), context and speed, a "good for" label, then job checkboxes. Jobs a model can't do are disabled with the reason.

### Built and kept differences (p8-providers-overview, G5)

The overview is built: the title and subtitle, the Add provider button and the Add a self-hosted server card (drawn disabled by p8-providers-overview, enabled by p8-add-server), the one tab, the provider cards with their chips, the Who does what table with its notes, and the tools table. It reads the store through `src/shared/models-overview.ts` (D64). At 1440 by 900 it lines up with `Providers.png`: the same columns, the same card grid, the same chip colours and the same table rules. The differences the build keeps:

- **Two tabs: "Models and providers", and "Usage and budgets" (p9-usage-page-and-budgets, D70).** The usage tab is built, and it is described in its own part below. The design's other four tabs (Agents and tools, Workflow rules, Project defaults, Appearance) come in later phases or with the project overrides.
- **Add controls enabled.** Add provider and Add a self-hosted server were drawn disabled by `p8-providers-overview`; `p8-add-server` enables them (see the next part). The disabled reason of D46 is gone from this page.
- **Model ids instead of display names.** "Claude Sonnet 5.5" in the design is "claude-sonnet-5-5", the id the provider lists. Display names come in phase 9.
- **The facts line starts with the server type.** The design's Ollama card reads "6 models · this computer"; the spec's facts line puts the preset label first ("Ollama · 6 models · this computer"), so a server card names its type. A kept difference.
- **The "If it fails" column is the backup.** The design's column name is kept; its values are the job's backup model, as the store holds them.
- **The reader's note wording.** The design's "32k context: big files are split" is "32k context: big files may not fit", the warning the spec fixes; the note is shown amber as in the design.
- **The other jobs' notes are the fixed ones.** The design's "Passed the edit-and-run test" for the writer is "Needs tools to edit and run tests", the spec's fixed note. The design's "Must differ from the writer" for the reviewer is a kept difference (D76, `p9-same-model-review`): the app no longer requires a different model. A reviewer on the writer's model shows "Same model as Writes code. A different model gives a more independent review." as a plain note in the normal colour, not amber, and nothing is blocked. The reviewer's usual note is "Needs tools to read code and run tests".
- **No "key expires in 3 days" chip.** A key expiry is not in the store (phase 9); the LiteLLM card of the design is not drawn.
- **A "not checked" state.** A provider with no check shows a muted "not checked" chip, and "not reachable" in red when its check failed. The design draws only connected and online.
- **The no-model banner.** In a run with no chat model the app's No providers banner shows above the page, as on every page; the design's capture has no banner.
- **The disabled Add provider button.** Its disabled colour is the button's own; the design's blue is for the enabled button.

### The Usage and budgets tab (p9-usage-page-and-budgets, D70)

The design does not draw this tab: `Providers.png` and `Providers.dc.html` name "Usage and budgets" among the tabs and nothing more. The tab is built from the Models and providers page it sits beside, so it takes that page's look: the same title and subtitle, the same tab row (the open tab is the chip, the other tab is a plain button, both real buttons, the open one `aria-current="page"`), the same section headings, the same 37 px table rows and table rules, the same buttons and the same dialog style (`ModelsDialogs.css`). Every colour is a token; a level is told by its word as well as its colour ("On track" in the green text, "Near the limit" in amber, "Over budget" in red).

From top to bottom, at 1440 by 900 with the Models and providers page's column:

- **The period.** A labelled select with "This month" first, each earlier month with records newest first, and "All kept months". Beside it, the period's total ("$0.31 · 12.4k tokens"). A line under it says that a cost is the vendor's list price or your own, that only this app's work counts, and that a cost can differ from the vendor's bill.
- **Monthly budgets.** Always this month, whatever period is picked: the provider's name, what was spent (with "12.4k tokens not counted" when some tokens have no price), the budget or "No budget", the percentage with its word, and Set budget, or Change and Remove. A private server shows its tokens and no control.
- **By feature, By job, By model.** Each with Name, Tokens and Cost. The rows are sorted by cost, then tokens, highest first, then name. By feature shows its project's name under the feature and the first 20 rows, then Show all. A chat with no feature shares "Chats with no feature"; a removed project's features read "Removed project".
- **Prices.** Model, input, output, cache read, cache write, the source ("List price, read on 2026-12-13", "Your price" or "No price"), and Edit, with Use list price or Remove price where they apply. A model with a higher list price for long prompts says so under its source. Add a price takes any model name.

The states are the Models page's: "Loading the usage…" until the first figures; "The usage could not be read." with Try again, the figures already shown kept; "No usage recorded yet." in place of the three tables, with the budgets and prices still shown; and "Add a provider on the Models and providers tab to set a budget." when there is no provider. The four dialogs (Edit price, Add a price, Set a monthly budget, Change the monthly budget) are modal, with labelled fields, the reason of a wrong value beside its field, Cancel, Escape and Enter. The warning bar sits above every page, in the No providers bar's place, amber at 80% and red once over: "Claude has used 84% of this month's budget ($42.10 of $50.00)." or "Claude is over this month's budget ($51.20 of $50.00).", or "2 providers have used 80% or more of this month's budget." It has Open Usage and Dismiss; its live region says the level in words only, so a change of the amount alone is not announced again.

**Compared with `Providers.png` at 1440 by 900 (captures in `test-results/usage-budgets/`).** The walk `tests/e2e/usage-budgets.spec.ts` takes the captures: `usage-tab-1440x900.png` and `usage-tab-prices-1440x900.png` (the Prices section, scrolled to), and one each of the Set a monthly budget, Edit the price and Add a price dialogs and of the warning bar. Against the design:

- **Matches:** the left margin (92 px at this width), the title and subtitle, the tab row (the open chip and the plain second tab), the section headings and their hints, the table frame, header row and rules, and the Prices list's column rhythm.
- **Fixed in this comparison:** row-header names were centred and bold by default, so they sat in the middle of their cells, unlike the Models page's job names. They now take the Models page's cell padding (10 px), are left-aligned and top-aligned, and sit on the same line as their figures.
- **Kept differences:** the budget level is written as text in the mono font with its colour (for example "80% · Near the limit" in amber), not as a pill chip as the design draws connected and online; the level is told by its words, so no colour carries it alone. The period picker and its total line, and the note under them, are not drawn in the design. The table rows are taller than the 37 px rule where a cell has a second line (a provider's unpriced tokens, a feature's project).

### Built and kept differences (p8-add-server, G9)

The Add a self-hosted server wizard is built: steps 1 and 2 (`src/renderer/models/AddServerWizard.tsx`), with the design's title, subtitle, step pills, the eight server cards with their detail lines, the Connect fields, the private checkbox and the Next action region. The Add provider dialog and the Remove confirm are built too (`AddProviderDialog.tsx`, `RemoveProviderDialog.tsx`). The wizard was checked at 1440 by 900 against `Models2Add.png`. The differences the build keeps:

- **Step 2 is its own step.** The design draws the server type cards above Connect on one screen. The spec makes step 1 and step 2 separate steps (Next goes to step 2), so step 2 shows the Connect fields and the Next action region only; the chosen type is named by the prefilled name and address.
- **Extra headers are rows, with add and remove.** The design draws one text field ("X-Team: platform"). The spec asks for name and value rows, so the build shows a row per header with "Add header" and "Remove header" buttons, full width. A header value is a password field, since a value can be a token.
- **The Test the connection sentence.** The design says it "tries a few small tasks with each one". Those tasks are step 3 (`p8-test-and-assign`), so the build says "Checks the address and lists the models."
- **Next beside Test connection.** The design's region has Test connection and Cancel. The spec adds Next to the region (G1), as a secondary button after Test connection.
- **The selected card's fill.** The design's `#16233A` has no token; the selected card and the current step pill use `--accent-soft`, and the border and text use the accent tokens, as the design's colours do.
- **The title-bar breadcrumb.** The design's breadcrumb ends "Add server". The title bar is the app's shell and shows "Settings / Models and agents" while the page is the Models page. Superseded by p8-test-and-assign (user change): the wizard's steps 1 to 3 add "Add server" as the last crumb, as the design does.
- **The Ollama detail line.** It reads "OpenAI-compatible · :11434/v1", the design's full line. The spec's list in G1 shows the address part alone; the design's line is used.
- **The no-model banner.** The app's No providers banner shows above the wizard while no model is connected, as on every page; the design's capture has none.
- **Step 3 was drawn and not reachable.** Set by p8-add-server; `p8-test-and-assign` makes it reachable (see its part below).
- **No Back button.** The design has none on step 2; a user who wants another type cancels and starts again.
- **Undrawn dialogs and Remove.** The Add provider dialog, the Remove button on each provider card and its confirm modal are not in any design. They follow the D48 dialog pattern and the spec's texts (G3, G4).
- **Test connection results.** A list of the listed model ids, or the one fixed text for the failure. The design shows no result, since its step 3 comes later.

### Built and kept differences (p8-test-and-assign, G7)

Step 3, Test and assign, is built (`src/renderer/models/TestAssign.tsx` with its pure view in `test-assign-view.ts`). It keeps the design's title row, the step pills (shown when reached from the wizard, hidden from a provider card), the results table with its seven columns, the "Use these models for" cards and the Next action region, at 1440 by 900 with the design's order and wording.

- **A model picker.** The design lists no models to test. The step shows the provider's listed models with checkboxes, with a Test button. At most five can be ticked: a provider with five or fewer has them all ticked, and a sixth box is disabled with the hint "Test up to 5 models at a time".
- **The "Good for" rule.** The label is a fixed rule on the model's three results: writing code (all passed), reviewing (chat and use tools passed, the edit probe not), chat only (chat passed, use tools not), not usable (chat not passed). The design's labels are the same words; the design does not say which rule they follow.
- **Waiting and testing rows.** A row whose call runs shows "testing…" in its three test cells, and a queued one shows "waiting". The design shows neither.
- **Failed rows.** A failed call shows its fixed text across the result cells of its row. The design draws no failure.
- **Stored tests are listed.** The table holds the models tested before as well as the ones ticked now, so a card's Test models opens the step with its earlier results.
- **Context and speed.** Context reads in whole thousands ("128k") and speed in whole tokens per second ("41 tok/s"), with a dash when the server did not say. The design's values read the same way.
- **The subtitle while the list loads.** "Checking the connection…" shows until the listing answers; the design's subtitle has the latency, so it appears once the listing is in.
- **The job cards' lines.** Each line is the suggested model's name and what it does to the job ("replaces …, which becomes the backup", "replaces …, which can't be the backup because it hasn't passed Use tools" for a writer or reviewer whose model did not pass Use tools, "no model is set for this job yet", "already used for this job"), or the job's fixed reason. The design's sample lines are not the rule's texts.
- **The same-model checkbox and the note (p9-same-model-review, D76).** The Reviews code card has a second checkbox, "Use the same model as Writes code", beside its line. It is a real checkbox with its label, off by default, and shown only when the writer's model passed Chat and Use tools and differs from the card's first suggestion; it stays shown once ticked, and it does not tick Reviews code. Ticked, the card's model and Save and use use the writer's model. The design has no such control, so this is a kept difference. The note "Same model as Writes code. A different model gives a more independent review." is plain text in the muted colour under the card's line, and it is part of the checkbox's accessible description; the design has no note on the card.
- **The cards' titles.** Writes code, Reviews code, Plans and chats and Reads big files, in that order, as the spec names them. The design's order is the same.
- **The Good for chip tones.** Writing code and reviewing are green, chat only is plain, and not usable is the red tone, so a model that fails the chat test reads as a failure. The design draws only the first three; the words always show. (User change, p8-test-and-assign.)
- **The title-bar crumb.** Steps 1 to 3 of the wizard end the breadcrumb with "Add server", as the design does, and step 3 from a provider card ends it with "Test models" (a kept difference: the design has no card entry). The crumb is cleared when the page closes.
- **The page width.** The step fills the content width of the page, as the design does, with no narrower cap. (User change.)
- **The step from a card.** A provider card's Test models opens the step with no pills and the provider's name as the title, since the wizard's title and steps do not apply.

### Built and kept differences (p8-backup-switch-over, G6, G7, G8)

**The Models button (G7).** The Workspace header's title row ends with the button, drawn from `Main.dc.html`: a 32 px button with a dot and the text "Models: `<planner's model>`", plus " + N more" for the other different models of the writer and the reviewer. It has no list and no picker, so it has no arrow and no popup; a click opens Models and agents. It shows whenever a project is selected and follows the model state live. With no model it reads "Models: not set" with a muted dot. When any of the three jobs' main models is offline, the dot and the button turn red (the red panel tokens) and the text ends with " · offline"; the accessible name says which jobs are offline. The design's arrow is not drawn: the picker it opens comes with Change models from the Workspace.

**Provider offline (G6).** The red state is built: the Builds page's agent card turns red (the red panel tokens, an "offline" chip beside its status chip) while the build is not done and its job's main model is offline, and it shows the model in use from the ledger ("`<backup>` (backup for `<main>`)" after a switch). The provider card's chip reads "not reachable" in red while the provider is offline, whatever its last check says, and the connected count leaves it out. The red always shows with its word. The switch to the backup is told by one line in the activity log and one in the chat ("Switched to the backup model `<backup>`: `<main>` `<cause>`"), as the Provider offline row says.

**The three Models screens against their designs (G8).** Providers, Add a server (steps 1 to 3) and Test and assign were captured at 1440 by 900 (the models e2e writes `test-results/models/*-1440x900.png`) and compared with `Providers.png`, `Models2Add.png` and `Models3Test.png`. Two drifts were fixed, both small style changes: the three pages' lines now use the design's own line height (1.2, not the app's 1.55), so a table row is 37 px as drawn, not 41, and the title, subtitle, pills and cards sit within a few pixels of the design's positions; and the tools table names its tools in the regular weight, as the design does (only Who does what bolds its jobs). The results:

- **Providers (`Providers.png`).** Matches. Title and subtitle at the same height, the tab row, the card grid with the same chips, both tables with 37 px rows and the same column positions. The differences it keeps are the ones listed under p8-providers-overview (the tab row, which has a second tab since p9-usage-page-and-budgets, model ids for display names, the facts line's server type, the "not checked" state, the reader's note wording, no key-expiry chip), and the Test models and Remove buttons on each card, which no design draws (p8-test-and-assign, p8-add-server). The cards are taller for those buttons.
- **Add a server (`Models2Add.png`).** Matches, with the differences listed under p8-add-server: step 1 and step 2 are separate steps, extra headers are rows with Add header, the Test the connection sentence, and Next beside Test connection. The step pills, the eight server cards (65 px against 66), the Connect fields, the private checkbox and the Next action region sit within a few pixels of the design.
- **Test and assign (`Models3Test.png`).** Matches, with the differences listed under p8-test-and-assign: the model picker with its Test button ("Models to test"), "testing…" and "waiting" rows, the job cards' lines (longer than the design's samples, so some cards wrap to two lines), and the subtitle while the list loads. The results table has the design's seven columns and 37 px rows, and the Next region is the green "is ready" panel with Save and use and Back.

### Projects (page 4)

- **Projects.** Cards with environment, path, a six-segment stage bar, the state in words and its one action (amber for decisions). A right panel collects Needs you items from all projects, then Running and Shipped this week.
- **Add project: where.** Four environment cards; detected details (WSL distributions, saved servers, Docker running or not). Unavailable options stay visible but disabled with the fix.
- **Add project: checks and rules.** Checks run on their own (git, code host, tracker, test command, earlier specs). Rules: spec approval and review are locked on; round limit, model policy and commit message format are editable.

### Add project (page 4, the wizard, D47)

- **Two steps, as drawn (D49; this replaces the earlier one-step-per-page note).** Where, then Folder and checks, shown as two step pills: a done step is green with a check, the current one blue, a future one dashed. The pills are not buttons; Back moves to Where. The second page draws the folder row across the page, the checks at the left and "Rules for this project" at the right, then the Next bar. The page fills the main area's width, with no width cap.
- **The name comes from the folder (D49).** There is no Project name field: the name is the folder's last part (`defaultProjectName`), and Rename on the card changes it after the add. A folder with no usable name (a drive, the file system root, a name with a line break) blocks Add project with "Choose a folder with a name, not a drive or the file system root".
- **The This computer line.** It reads `<OS> · runs commands on this computer` (Windows, macOS or Linux), not the words "PowerShell or Git Bash": the command runner starts programs with no shell (D6, D31).
- **The Where cards.** Four radio cards in the order This computer, WSL, a server over SSH and a dev container. Each shows its fact in words; an unavailable card is disabled and shows its fix. Docker is looked for on its own, so the other cards never wait for it.
- **Custom models.** Shown in the model select and disabled, with the reason "Comes with model routing (later phase)".
- **The last button** reads Add project, not "Add and open": the workspace it would open is phase 5.
- **Rules dialog.** The card's menu holds Rules… above Rename. The dialog has the round limit, the model policy and the commit message, and saves through the human-only rules change. For the dev project the item is disabled with "The dev project's rules are fixed".

### Add server dialog (under Add project, D48)

- **Opened from the SSH card.** The card has an **Add server…** button outside its radio, so it works while the card is disabled. Each saved server that is not trusted is listed under the card with **Check host key** and **Remove**. Remove asks first in a modal: "Remove <name>? Its password or passphrase is deleted too."
- **Panels of one `<dialog>`** (`showModal()`, focus back to the button that opened it, Escape and Not now close it and leave the server saved and untrusted):
  1. Details: name, host, port (22), user, and the sign-in method (Key file, SSH agent, Password). A key file has a monospace path, **Browse…**, and "The key has a passphrase" with a password field. Save shows the form's reason live, linked with `aria-describedby`, and stays disabled while there is one. Save only saves.
  2. Before a probe: "Saved, not trusted yet. Check its host key to use it." with **Check host key** (primary) and **Not now**. Nothing is checked until that click. The card's Check host key opens this panel.
  3. Host key: the server name, the fingerprint in monospace and selectable, "Check this matches the server's key (run ssh-keygen -lf on the server's host key) before you trust it.", with **Trust this key** (primary) and **Not now**. A changed key shows "This server's host key has changed, so it cannot be trusted here" with Close. A failed check shows its reason with **Try again**.
  4. Result: "Signed in to <name>", or "The key is trusted, but sign-in failed: <reason>", with **Done**.
- **After the dialog closes,** the Where step reads the facts again. A server pinned in the dialog is selected with the SSH card.

### Kept differences from the Projects designs (p4-projects-design-match, AC7)

The capture at 1440 by 900 was compared with `docs/design/png/Projects.png`, `Projects2Env.png` and `Projects3Setup.png`. Each difference that is kept, and why:

- **The This computer line** reads `<OS> · runs commands on this computer`, not the design's "runs commands in PowerShell or Git Bash": the command runner starts programs with no shell (D6, D31).
- **"Add project" rather than "Add and open"** on the second page: opening the project waits for the workspace (phase 5).
- **The card's "…" menu** (Rules…, Rename, Remove) is not in the design: Rules and Rename are the project's settings (D46, D47).
- **No Project name field** (D49): the name is the folder's, and Rename changes it.
- **Connect tracker** opens the Connect GitHub Issues dialog (D54). It is not drawn in any design. From the wizard it is token only; from the project menu's Tracker… item it also sets the repository. The token is a password field, the repository a text field with the origin as its placeholder, and each failure is one fixed text in an alert.
- **Check again** is on the Checks heading: it runs the five checks again on demand, which the design does not draw.
- **The SSH card's Add server, Check host key and Remove controls**, and the untrusted-server rows: the server dialogs (D48) are not drawn in any design.
- **The empty state** has no design. It keeps its own layout inside the new frame, with its own Add project.
- **The Next bar's line** reads "You can change these later from the project's menu" rather than the design's Jira line: the tracker is GitHub Issues (D54), and the line stays as it is.
- **Two step pills, not three** (D49): the Rules step is the right column of the second page.
- **The selected card's fill** is `--accent-soft` (`#1a2333`), the nearest token to the design's `#16233A`. The design's exact value is not a token, and a new token is not allowed in this subtask.
- **The side panel's padding** is 18 px (`--space-18`): the design's 20 px is not on the spacing scale.
- **Small sizes:** the card's action is the small button (32 px, the design's 34 px is not a token), the stage bar gap is 4 px (the design's 3 px is not on the scale), and the muted lines are 12 px (`--size-meta`; the design's 12.5 px is not a token).

### Kept differences from the Workspace design (p5-workspace-shell, AC3)

The sidebar was compared with `docs/design/screens/Flow0Empty.dc.html` and `docs/design/png/Flow0Empty.png` at 1440 by 900. The differences that are kept, and why:

- **The switcher's initial tile** uses `accent/selected` (`#22324D`) with `accent/soft-text`, not the design's `#1F3150`. The design's value is not a token, and a new token is not allowed in this subtask.
- **The header had the feature's name only at p5.** Its chips and stage stepper came in p6-stepper-and-header (D56); the documents pane came in p6-documents-pane (D57); the Next bar came in p6-next-bar (D58), and the Models button came in p8-backup-switch-over (D68).
- **The main column's chat region is filled by `p5-chat-sessions`** (see below). The documents pane above it came in p6-documents-pane (D57).
- **No Chat-only History items.** It is later work (D50). The Ctrl/Cmd+K action menu was later work too, and is built in p9-accessibility (D72, section 6).
- **The Workspace is not the page the app opens on.** Projects stays first, as the phase plan has it (D50).

### Kept differences from the chat design (p5-chat-sessions, AC5)

The chat was compared with `docs/design/screens/Main.dc.html` and `docs/design/png/Main.png` at 1440 by 900, in a screenshot of the built app. The differences that are kept, and why:

- **No "writing…" pill, cost or Stop, and no streaming.** Nothing in this subtask writes an assistant message; the planner comes in `p5-planner-chat`.
- **No receipts, event lines, progress steps, question cards or pickers.** Their blocks come in `p5-chat-blocks`, so an assistant card holds plain text only.
- **No Next bar,** and the header has the feature's or session's name only, with no chips. The Next bar came in p6-next-bar (D58), and the documents pane came in p6-documents-pane (D57).
- **The "+" is disabled,** with the title and the description "Attachments come later". Attachments are later work.
- **The message box's placeholder is "Message Claude",** and the composer is a plain textarea that grows to about eight lines.
- **Copy's labels** are `Copied` for 2 s, and `Couldn't copy` on a failure. The button is the ghost button of the design system, not the design's text button.
- **The assistant avatar uses `accent/selected`,** and the card's text uses `text/primary`. The design's `#1F3150` and `#D5D9DF` are not tokens, and a new token is not allowed in this subtask (as with the sidebar's tile above).
- **Times read as `9:10 AM`** in the local time zone, and the day reads `Today`, `Yesterday` or `Mon, Nov 30`.

### Kept differences from the chat blocks design (p5-chat-blocks, D53)

**Built so far (p5-chat-blocks, D53).** The question cards, the pickers, the progress steps, the receipts and the event lines are in the Workspace chat (`ChatView`, with the components listed under §6). A question card's options answer it on click, and an open card's inputs are disabled while a reply is written. A read-only session disables every block's inputs with the read-only reason. The message box's placeholder reads "Answer the question, or type your own" while a card is open.

- **No confirm button on a question card.** A click on an option answers it at once, and the receipt replaces a confirm step, as §6 says. The Picker keeps its Confirm button, which is disabled until a row is chosen.
- **Amber and green receipts are not used.** The tone is a prop, with a test, and nothing in this phase uses it; they wait for phase 6.
- **The spinner is on the current step only,** and only while the reply is written; saved steps show checks and crosses.
- **Compared by eye at 1440 by 900** with `Flow1Start.png`, from a screenshot of the built app (scenario 1 of `tests/e2e/chat-blocks.spec.ts`): the blue receipt pill and the step rows follow the design. The card, its "Question n of m" line and the placeholder are this phase's own. No design image shows a question card with radio options, so the card was not compared pixel by pixel, and the checked radio of an answered card was not checked by eye.

### Kept differences from the start screen design (p5-new-feature-flow)

- **No Next bar.** It came in p6-next-bar (D58). The documents pane came in p6-documents-pane (D57), above the chat. The start screen sits in the chat region, and the message box is below it.
- **Chips for the model, GitHub and the project,** in place of the design's "Workflow rules on" and "N models ready". The texts are "Model ready" or "No model connected", "GitHub connected · owner/name" or "GitHub not connected", and "Project reachable" or the read-only text. The two design chips wait for the Models page (phase 8).
- **GitHub in place of Jira,** as D54 decided. The copy names GitHub issues, and the picker shows the issue number and title, with no priority.
- **The picker is on the start screen, not in a reply.** The pick is a start line, and its receipt `Picked #n · title` (blue, right-aligned, with its time) replaces the generated user bubble (D55).
- **Or continue shows link buttons** with the feature's name and its status word, not the design's cards.
- **Time texts.** An issue's age reads `2d ago`, `5h ago` or `12m ago`, and a chat message keeps its `9:37 AM` time.
- **Compared by eye at 1440 by 900** with `Flow0Empty.png` and `Flow1Start.png`, from the built app (scenario 1 of `tests/e2e/new-feature-flow.spec.ts`, saved as `test-results/new-feature-flow/cards.png` and `after-pick.png`): the card and chip rows, the Or continue line and the blue receipt follow the design. The card copy and the chip texts are this phase's own.

### Kept differences from the header design (p6-stepper-and-header, AC3)

The header was compared with `docs/design/screens/Main.dc.html` and `docs/design/png/Main.png` at 1440 by 900 (the saved capture of its waiting state is `test-results/stage-stepper/spec-waiting-1440x900.png`, from the e2e run). The differences that are kept, and why:

- **No More button, and no "Workflow rules on" or "N models ready" chip.** They come later. The title row ends with the Models button (p8-backup-switch-over, D68, see "The Models button" below).
- **The header sits inside the main column's padding,** so its border and content are inset from the rail's edge. The design's header runs the full width of its column. The column's own padding is unchanged, so the chat and the banners keep their positions.
- **Two values use the nearest token,** because no token has the design's value. The future dot's outline is `border/strong` (`#2F3540`) for `#3A404A`, and the allowed lock chip's background is `green/chip` (`#16291F`) for `#14261D`. Every other value is a token of §2.
- **The current label is `text/primary` (`#E8EAED`),** not the design's `#FFFFFF`, because §2 has no `text/strong`.
- **The ticket chip is plain text** when its ticket is not an issue of the project's repository. The design draws no such state. The chip is absent when the ticket is empty.
- **A refused ticket chip** shows its text in a line under the title row, which the design does not draw.
- **The No providers banner** sits above the header, as the planner chat's kept differences say.

### Kept differences from the documents pane design (p6-documents-pane, AC9)

The pane was compared with the documents section of `docs/design/screens/Main.dc.html` and with Flow3Approved, Flow4Building, Flow5Done and Flow6Closed, at 1440 by 900. The saved capture of the Spec stage is `test-results/documents-pane/spec-stage-1440x900.png`, from the e2e run. The differences that are kept, and why:

- **Compare with plan, Comment on a line and View diff are left out.** The design draws them in the preview header and under the facts. They are later work, as the p6 plan has it.
- **The Tasks panel's All / Open switch is left out,** and so are the rows' build states (Now, Paused, Issue left, Proposed) and the round a task finished in. They come with the Build view in phase 7 (`p6-build-start`).
- **"draft · copy to GitHub", not "copy to Jira".** The tracker is GitHub (D54), so the Ticket tab's draft and the Story's source say GitHub; a GitHub Story reads "GitHub · #n", and the design's "read from Jira" is not used.
- **A tab whose document is being written is disabled,** as a dashed tab is. The design draws the spinner tab as a normal tab. The disabled tab shows its status and cannot be picked, so the preview never opens a document that is not there.
- **The selected tab's fill is `accent/active-card` (`#121822`),** with the blue border of the design. The design draws `#16233A`, which is not a token, so the nearest token of the set the spec names is used.
- **Copy sits in the preview header,** beside Open full. The "Copied" status is shown for 2 seconds in a `status` region, and the button keeps the word "Copy" (a screen reader hears the change once).
- **Every status icon is decorative.** The status text carries the meaning, so a status is never only a colour (WCAG 2.2 AA, AC9).
- **The facts column's "Checks" line** counts the acceptance criteria of SPECS.md (`**ACn:**` items), and shows a cross for a missing goal or an empty criteria list.
- **A document read through an unreachable project** keeps the last text read, with the unreachable text above it, and nothing can be edited.

**Built so far (p6-build-start, D59).** The bar's build rows are built: at spec-approved Start build and Not now; while a build runs the working bar "Building · review round n of m" with See every step and Pause; at a pause, the amber "The build is paused" with Continue and Stop the build, or "The build is paused on a spec problem" with the three choices; an interrupted build with Start build. The bar and the chat's cards read the same build state. See the kept differences of the build design below.

### Kept differences from the Next bar design (p6-next-bar, D58)

The bar was compared with Main (the amber gate on a spec) and Flow1Start (the working bar), at 1440 by 900. The saved captures are `test-results/next-bar/scenario-d-amber-spec.png` and `scenario-c-working.png`, from the e2e run. The differences that are kept, and why:

- **The bar's texts that the design does not draw are this row's own.** Those are the sentences and explanations of the planning, plan-approved, spec-changed, paused, build-done and closed nodes, the start screen and the chat-only session, and the working bar's "Claude is working". They are the table in `src/shared/next-bar.ts`, written from the spec's Design §2; the design shows only the amber and working bars.
- **The buttons for rows 4 to 6 were not drawn yet (row 6 later drew Start next feature and Open pull request, D61).** Start build, Not now, Pause, See every step, Approve & push, Mark as done, Start next feature, Open pull request and Copy ticket, and Ask for changes after the build, come with those rows. Until then, their nodes show their style, sentence and explanation with no button.
- **The blue style's tile shows a dot,** because no design capture draws a blue tile icon; the working tile is a spinner, as drawn in Flow1Start, and the amber tile is the gate's lock, as drawn in Main. The green tile is a check.
- **Each button is disabled with its reason,** shown as its title and in a visually hidden description. The design does not draw a disabled Next bar.

### Kept differences from the build design (p6-build-start, D59)

The build's cards and bar were compared with Flow3Approved (the "Who does what" card at approval) and Flow4Building (the build card and the working bar), at 1440 by 900. The captures are `test-results/build-start/who-does-what.png` and `build-card.png`, from the e2e run. The differences that are kept, and why:

- **The "Who does what" card's subtitle names the source of the job's model** (p8-routing-and-self-hosted-only, D67): "from your defaults" for Use my defaults, "self-hosted only" for a project set to Self-hosted only, and "from the app's dev model" for the dev fallback. The subtitle is not the design's longer line.
- **Change is disabled, with its reason shown in the card** ("Change models in Models and agents"). The design's Change opens the model picker, which is not built (D67 leaves it out); the reason points to the Models and agents page, where the assignments are made.
- **Each job's row shows its own model, or its refusal in place of the model name.** A job the project's policy refuses shows the fixed refusal text in its row. Reads big files shows "Not used yet", because no job runs it yet.
- **The card has no estimate line,** and each row shows the model name only, not the model's detail line (its server and its price). The estimate ("About 10 min · $0.30–0.60") is a non-goal of p9-usage-tracking, and a model's price is not shown on its row.
- **The build card's time and cost line is built since p9-usage-tracking (D69)** ("6 min 40 s · $0.31" in Flow4Building); see "Built and kept differences (p9-usage-tracking)" below.
- **The round cards show "Writing code" or "Reviewing"** for the live round, as the ledger's phase says, and "Round n only if needed" for the later rounds while the build runs. No round card shows a per-step detail, such as "Fixed both issues", because the ledger does not record one.
- **The choice cards show a plain one-line text per choice** (two lines in the design), and the confirm button is one button for the choice that is selected, not a button per card.

### Kept differences from the full flow (p6-next-feature-and-walk, AC9)

The walk (`tests/e2e/full-walk.spec.ts`) captures the five moments of the design at 1440 by 900 (`test-results/full-walk/`) and each is compared with its design PNG and HTML. Copy and token gaps were fixed in place: the bar's button reads "Approve & push", as the design does. Nothing else was found to differ in copy or in tokens by eye. These structural differences are kept:

- **Main (`main.png`, Main.dc.html).** The design's header chips (the branch chip, the ticket chip PROJ-482) and the ⋯ menu are not drawn: the ticket is empty in the walk. The Models button is drawn since p8-backup-switch-over (D68). The Spec tab's facts column (Status, Checks, Version, Compare with plan, Comment on a line) is later work. The walk captures the Plan tab, which the planner's plan opens in.
- **Flow3 Approved (`flow3-approved.png`).** The same header omissions. The blue bar's tile shows a dot where the design draws an arrow: an icon, not a token, and not drawn yet.
- **Flow4 Building (`flow4-building.png`).** The capture is taken when the build has just started (round 1 now, 0 of 2 done); the design shows round 2 with 5 of 7 done. The data differs and the layout matches: the stepper, the round tiles, the Building bar with See every step and Pause. The header omissions as above.
- **Flow5 Done (`flow5-done.png`).** The review card's line reads "Build finished" where the design reads "Build finished · all checks passed": the line text is a fixed event text (D60), and the outcome suffix needs a fact the spec does not define. The commit row has no ticket prefix in the walk (no ticket). The documents pane starts collapsed at 1440 by 900 (D57, phase 6 check 2); the design shows it open. The header omissions as above.
- **Flow6 Closed (`flow6-closed.png`).** The closed bar's three buttons carry no icons (the design draws an external-link icon on Open pull request and a copy icon on Copy ticket). The shipped card's time and cost line ("32 minutes from ticket to push · $0.58") is built since p9-usage-tracking (D69); the design's "Session total" line is not (see "Built and kept differences (p9-usage-tracking)" below). The card's title and follow-ups come from the walk's feature, not the design's.

### The pilot metrics (p9-pilot-metrics, D73)

The design does not draw these; they are built from the Usage and budgets tab's classes and tokens, as that tab is. Built and kept:

- **The section** ends the Usage and budgets tab under the price table, as an ordinary `models__section` with the heading "Pilot metrics" and the line "From <first day> to <today>". Its table has the five metrics (Metric, Value, Target, Result); each result is a word in the level colours (On target in green, Not yet in amber, No data plain), and the word is always written out. Under the table are the baseline field ("Baseline median (hours)" with Save baseline and Clear baseline), a status line, and Export pilot report. The status line is read through the announcer, and a cancelled export says nothing.
- **The Activity panel** adds a ghost button "Mark as wrongly blocked" under each refused line; once marked, the line shows "Marked as wrongly blocked" and an Undo button. Each button has the call's time in its accessible name.
- **The shipped card** asks "Did you need help or the docs to ship this?" with Yes, No and Skip, once, for the first feature marked done on this computer. The question is a group under the card's text, and it is not drawn until the app says it is open.
- **Kept differences:** the section is not in the Usage and budgets design, so its heading and the word colours follow the tab; "Not used" and "No data" are plain text, not a colour; the report is a file, not a screen.

## 8. Rules the app enforces (and the UI must show)

1. **Human-only actions** (approve spec, approve result, change an approved spec, decide after the round limit, mark as done, change project rules) exist only as buttons the app accepts from a click in its own window. No agent tool can trigger them.
2. **Tools per job.** Each agent gets only its job's tools (see the table on the Models and agents page). The app checks every call before it runs; a blocked call becomes a Rule line in the activity log.
3. **Spec lock.** After approval the spec is read-only to every agent; the lock is shown on the Spec tab and in the header ("Code changes allowed").
4. **Order.** Approve the result, then commit and push (done by the app, never an agent), then mark as done. Buttons appear only in that order.
5. **Round limit.** After the project's limit (3 by default) the app stops and asks the user.
6. **Every waiting state has a Next bar** naming the action in words, recommended option first.

## 9. States not drawn

| State                    | Treatment                                                                                                       |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Hover                    | Buttons lighten about 6%, or gain `bg/chip` behind transparent ones; list rows get `bg/raised`                  |
| Focus                    | 2px `accent` outline, 2px offset, on every focusable element                                                    |
| Pressed                  | Fill darkens about 6%                                                                                           |
| Loading                  | Skeleton bars in `bg/chip`; spinners only inside buttons and status lines; "writing…" pill while replies stream |
| No projects              | Centered card with Add project and a line on environments                                                       |
| No providers             | Banner on every screen linking to Models and agents until one model connects                                    |
| Provider offline         | Agent card and model button turn red; the app switches to the backup model and says so in the activity log      |
| Agent blocked by a rule  | Red Rule line in the activity log; nothing shown in the chat unless the agent can't continue                    |
| Environment unreachable  | Project card turns red with Reconnect; sessions open read-only                                                  |
| Documents pane collapsed | Tab row only, statuses still visible; an amber tab still pulses once when it needs the user                     |

**Built so far (p8-backup-switch-over, D68).** The Provider offline row is built: the job moves to its backup after one retry and says so in the activity log (and in a saved chat line), and the agent card, the Models button in the header and the provider card turn red with their word. See "Built and kept differences (p8-backup-switch-over)" above.

**Built so far (p5-planner-chat, D52).** The No providers row is built as a banner (`src/renderer/shell/NoProvidersBanner.tsx`): a line in the amber tokens, read once through the announcer when it appears (D72), with the sentence "No model is connected. The chat can't reply until one is." and an "Open models and agents" button that goes to the Models page. It shows above the pages while no model is connected, and it is read once at start. A packaged app shows it, because it has no model until phase 8.

**Built so far (p9-states, D71).** The states of this table are built: pointer states on every live control (`src/renderer/styles/controls.css`), one skeleton (`src/renderer/components/Skeleton.tsx`) for the first load of Projects, the Workspace, Builds, both tabs of Models and agents, step 3, the start screen and the chat, a failed read with Try again on Projects, the Workspace and the chat, the shared No projects card and the unreachable banner (on Builds too, with Reconnect), the busy button, the pulse once with its ring, dark scroll bars (`color-scheme: dark` in `base.css`), and the bars and the Workspace's gap in `Shell.css`. The budget level word is "Near the limit" from 80%. The states are read in the design notes' own terms: the design does not draw them, so their look is this section's. The Focus row, tab order and the Ctrl/Cmd+K menu are row 4 (`p9-accessibility`).

**Kept different (p9-states, D71).** Section 9 says what each state is, not how it looks, so the look is this row's own, and these parts are not as the design draws them. (1) The No providers and budget bars sit 12 px below the title bar on the padded pages and 12 px above the next element, and the Workspace keeps 16 px from its edges; these are the spacing rules of this row, not the design's. (2) The skeleton's still bars and the 200 ms wait, the busy button's spinner beside its label, and the red banner on Builds are this row's own looks; the design draws none of them. The Builds page's side panel was on this list until p9-accessibility (D72) drew it at full height, as the design does.

**Built so far (p9-accessibility, D72), the Focus row.** The ring is 2 px `accent`, 2 px out, on every focusable element (`base.css`). Two places had their outline removed and now show a ring of their own: the switcher's active option, while its list has the focus (the ring sits inside the option's edge), and the sidebar's search box, while its field has the focus (the box carries the ring). After a page change the focus stays on its control if that control still shows; otherwise it goes to the main area, which shows its ring inside its edge.
**Built so far (p9-accessibility, D72), the Ctrl/Cmd+K row.** The action menu of section 6 is built in `src/renderer/shell/ActionMenu.tsx`, from the pure entries in `src/shared/action-menu.ts`. No shortcut acts while a dialog or the reader is open.

## 10. Accessibility

- Real `button`, `a`, `input`, `select`, `label` and `table` elements, as drawn.
- All text pairs in section 2 pass 4.5:1; status is never color alone.
- Keyboard: full tab order; Ctrl/Cmd+K action menu, Ctrl/Cmd+P project switch, Ctrl/Cmd+N new feature, Esc closes popovers.
- Status lines and the bars are read through one polite announcer (D72); the Activity log is a `log` region, and the streaming chat's list is a polite live region that reads only what arrives while it is shown. The Next bar takes focus when it changes to a human-only action.
- `prefers-reduced-motion` turns off every spinner's rotation and the tab pulse.

**Kept different (p9-accessibility, D72).** Three looks are this row's own, and the design does not draw them. (1) The border of every text field is `border/field` (`#667080`), lighter than the design's `border/control`, on purpose: WCAG 1.4.11 asks 3:1 for the edge of a field, and `border/control` is 1.3 to 1.4:1. Buttons, cards and panels keep the design's border. (2) The action menu (Ctrl/Cmd+K) is not in the design; its dialog, its active option and its search field are this row's own look, from the tokens. (3) The two rings the Focus row asks for were missing on the switcher's active option and on the sidebar's search box (their outline had been removed); they are added here, the option's ring inside its edge and the search box's 2 px outside its edge. The Builds page was compared with `design/png/Build.png` at 1440 by 900 (the side panel is full height and flush right, as drawn), so the Builds side panel is not a kept difference.

**Built so far (p9-accessibility, D72), section 10.** The scan of `tests/e2e/accessibility.spec.ts` (axe-core, WCAG 2.0 to 2.2 A and AA, target size included) finds no violation on the pages and dialogs it names, and the three names and references of its findings are fixed. The announcer is `src/renderer/shell/announcer.ts`, drawn once by `AnnouncerRegion.tsx`. A message is read when it is added to that region, so a bar or a status line that arrives with its text is read; a dialog has its own region from its opening. The reader of a page's history is not read: the Activity log and the chat's list draw a new region when the history arrives. Reading a live streamed reply aloud is left out: it is read once, when finished. Nobody has listened to the app with a screen reader yet; `docs/accessibility-checks.md` says how a person checks it with Narrator, NVDA or VoiceOver.

## 11. Open questions

Settled: dark only in v1; no typed commands, buttons only (PRD D10, D11).

- [x] Documents pane default height on small screens: collapsed under 800 px of window height, else 210 px (p6-documents-pane, D57).
- [x] Height of the documents pane beside the chat (p6-next-bar, revisions 1 and 2; D57 amended): the app's own choice keeps the chat at 160 px or collapses the pane; the user's Expand or drag opens it with a body of at least 120 px, and the chat may then shrink (§6 "Documents pane").
- [x] Focus when the Next bar turns amber (p6-next-bar, D58): the bar takes focus once per change to amber, so a spec waiting on the user is not missed. It does not take focus while the message box holds text, and a first render into amber counts as a change.
- [ ] Notifications outside the app (OS notifications, email) when a project needs the user?
