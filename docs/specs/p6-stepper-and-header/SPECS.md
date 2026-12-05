---
status: approved
ticket:
---

# p6-stepper-and-header

## Problem

The Workspace header shows only the selected feature's name. The user cannot see which of the six stages (Start, Plan, Spec, Build, Review, Done) the feature is in, whether it waits on them, or whether code changes are allowed yet. Every flow design (Flow0Empty to Flow6Closed and Main) puts a stage stepper under the name, plus a lock chip and a ticket chip beside it. F4 and phase 6's Definition of done need Main and Flow3 to Flow6 to match their designs.

## Goals

- **G1:** A six-stage stepper under the feature name shows each stage as done, current or future. The current stage is blue while Claude or the agents work, and amber while it waits on the user. It is derived from the engine's node.
- **G2:** A lock chip says "Code changes allowed" while the feature's spec is approved, and "Code locked until a spec is approved" otherwise.
- **G3:** A ticket chip shows SPECS.md's `ticket:`. When the ticket is an issue of the project's GitHub repository, the chip opens that issue in the browser, through a main call that builds and checks the URL itself (D56).
- **G4:** The stepper and both chips follow changes on disk through the existing overview push, within 2 seconds, with no polling.

## Non-goals

- The documents pane and the Next bar, and any action buttons (`p6-documents-pane`, `p6-next-bar`).
- The Build view's copy of the stepper (phase 7). The project card's mini bar (built in phase 4) is unchanged.
- The design header's Models button and More button, and the "Workflow rules on" and "N models ready" chips (phase 8).
- Opening tickets of any tracker other than GitHub Issues, or any URL other than a GitHub issue of the project's repository.
- A stepper for a feature that no session or folder names (nothing new is scanned).

## Design

### 1. D56: the ticket chip opens only a GitHub issue of the project's repository

Add D56 to `docs/decisions.md`. The ticket chip shows the selected feature's SPECS.md `ticket:` value. The renderer never sends a URL or ticket text to main. It sends `{ project, feature }` on `harness:open-ticket`, and main does the rest:

1. checks the sender;
2. parses the request;
3. takes the ticket from its own overview;
4. takes the repository from the tracker service's repo state;
5. accepts only `<n>`, `#<n>` or `<owner>/<name>#<n>` for that repository (case-insensitive, as `ticketHasSpec` reads it);
6. builds `https://github.com/<owner>/<name>/issues/<n>`;
7. checks the URL once more against `^https://github\.com/[A-Za-z0-9-]{1,39}/[A-Za-z0-9._-]{1,100}/issues/[1-9][0-9]{0,9}$`;
8. calls `shell.openExternal` through an injected opener.

`setWindowOpenHandler` and the navigation guard stay as they are (`src/main/security.ts`).

### 2. Shared stepper: `src/shared/stage-stepper.ts` (new; pure, imports only from `src/shared/`)

- `StepperInput`:
  - `{ kind: 'new' }` is the New feature item;
  - `{ kind: 'session', started: boolean, questionOpen: boolean }` is a chat-only session with no spec folder;
  - `{ kind: 'feature', node: PathId, questionOpen: boolean }`.
- `StepperItem`: `{ stage: StageId, label: string, number: 1..6, state: 'done' | 'current' | 'future', tone: 'green' | 'blue' | 'amber' | 'grey', status: string }`.
- `stepperOf(input): StepperItem[]`, always six items in `STAGE_IDS` order, with labels from `STAGE_LABELS`.
- `STAGE_LINES`, the fixed line of each stage: Start "pick a source", Plan "questions & plan", Spec "you approve", Build "code & review", Review "you approve", Done "ship & close".
- Stages before the current one are `done` and green, and keep their fixed line. Stages after it are `future` and grey, with their fixed line. The current stage's status is `waiting on you` (amber) or `in progress` (blue).
- The current stage and its tone, per input:

  | Input                                       | Current | Tone                                 |
  | ------------------------------------------- | ------- | ------------------------------------ |
  | `new`                                       | Start   | amber                                |
  | `session`, `started` false                  | Start   | amber                                |
  | `session`, `started` true                   | Plan    | amber if `questionOpen`, else blue   |
  | `planning`                                  | Plan    | amber if `questionOpen`, else blue   |
  | `plan-approved`                             | Plan    | blue                                 |
  | `spec-drafted`, `spec-changed`              | Spec    | amber                                |
  | `spec-approved`                             | Build   | amber                                |
  | `implementing`, `reviewing`                 | Build   | blue                                 |
  | `paused`                                    | Build   | amber                                |
  | `build-done`                                | Review  | amber                                |
  | `idle`                                      | Start   | amber                                |
  | `closed`                                    | none    | all six are `done` and green         |

- `LOCK_TEXTS`: `allowed` "Code changes allowed", `locked` "Code locked until a spec is approved".
- `lockOf(node: PathId | null)`: `allowed` for `spec-approved`, `implementing`, `reviewing`, `paused` and `build-done`, else `locked`. `null` (new or a chat-only session) is `locked`.
- No text equals or contains a node id or an event id.

### 3. The ticket in the overview: `src/shared/project-overview.ts`, `src/main/projects/overview.ts`

- `OpenFeature` and `ShippedFeature` gain `ticket: string`. It is the parsed SPECS.md `ticket` trimmed, with control characters removed and cut to 64 characters, or `''` when SPECS.md or the value is absent.
- `factsOf` fills it from the scanned folder's parsed SPECS.md. Existing fixtures and tests add the key.

### 4. The issue number: `src/shared/tracker.ts`

`issueNumberFor(ticket: string, repo: string | null): number | null` returns the issue number for `<n>`, `#<n>` or `<owner>/<name>#<n>` when the owner and name equal `repo`, ignoring case. `<n>` is 1 to 10 digits with no leading zero. Anything else is null, and so is a null repo. `ticketHasSpec` keeps its behaviour, and may use the helper.

### 5. The open-ticket call: `src/main/tracker/calls.ts`, `src/main/index.ts`, `src/preload/index.ts`

- A new channel, `IPC_CHANNELS.trackerOpenTicket = 'harness:open-ticket'`, is bridged as `harness.tracker.openTicket(projectId, feature)` and returns `TrackerResult<null>`.
- The handler `openTicket(sender, raw)` runs these steps in order:
  1. It checks the sender. An untrusted sender gets `unexpected`, with no effect.
  2. It parses the request: exactly the keys `projectId` (the project-id rule of `calls.ts`) and `feature` (`isFeatureSlug`). Anything else gets `unexpected`.
  3. It reads `ticketOf(projectId, feature)` from the overview. An unknown project, an unknown feature or an empty ticket gets the new text `TRACKER_TEXTS.noTicket`, "This feature has no GitHub issue to open."
  4. It reads the repository from the service. With none, the service's `noRepo` text is returned.
  5. It applies `issueNumberFor`. A null result gets `noTicket`.
  6. It builds the URL, checks it against the D56 pattern, and awaits `openExternal(url)`. A throw gets `unexpected`.
- Each call logs `tracker openTicket: <outcome key>`, with no ticket, URL or slug.
- The opener is injected. `index.ts` passes `(url) => shell.openExternal(url)`. The service exposes the repository lookup it already has (`repoStateOf`), as a `repoOf(projectId)` that returns `owner/name` or null.

### 6. The renderer: `src/renderer/workspace/StageStepper.tsx`, `HeaderChips.tsx` (new), `WorkspaceScreen.tsx`, `Workspace.css`

- **The header** (`workspace__header`) becomes a column with a 12 px gap and padding `14px 24px`, with a border-bottom in `border/subtle`. It has two parts:
  - the title row: the h1 (17 px, 600), the ticket chip, the lock chip, then the space the phase 8 buttons will take;
  - the stepper.
- **The input:**
  - the New item gives `new`;
  - a feature selection, or a session linked to a feature, gives `feature` with the feature's node from the overview (`open`, else `history` as `closed`);
  - a chat-only session gives `session`, with `started` true when it has a start line or a message;
  - `questionOpen` is `openCardOf(items) !== null` for the shown chat.
- **StageStepper:**
  - an `<ol aria-label="Progress">` with one `<li>` per item, and `aria-current="step"` on the current one (none when closed);
  - the dot is 22 px round:
    - a done dot has a green soft fill with a check;
    - a current dot is filled with the amber or the accent token, with its number in dark text;
    - a future dot has a 2 px grey outline with its number;
  - beside the dot are the label (12.5 px; current 600 in `text/strong`, others 500) and the status line (10.5 px; amber or blue text for the current stage, `text/faint` otherwise);
  - a 28 by 2 px joining line follows each item except the last, green-dim after a done item and `border/control` otherwise;
  - status is shown as text as well as colour.
- **HeaderChips:**
  - **The lock chip** is a pill (12 px, padding 4/10, radius 999, `bg/chip`, `text/body`) with a lock icon, in both states. The allowed state uses an open-lock icon. Match Flow3Approved's chip values for it.
  - **The ticket chip** shows only when the ticket is non-empty. It is a 12 px chip with padding 3/8, radius 6 and a `border/control` border.
    - When `issueNumberFor(ticket, repo)` is not null, it is a `<button>` with the external-link icon and `aria-label="Open <ticket> on GitHub"`, and it calls `openTicket`. The repository comes from `harness.tracker.status(projectId)`, read once per project selection.
    - Otherwise it is a `<span>` with the same look and no icon.
    - A refusal shows its text in a small inline `role="status"` line under the title row, which clears on the next selection.
- **Styles:** tokens only, with no hex. The focus ring follows design-notes §9. Nothing in the stepper animates, so reduced motion needs no change.
- **Live updates:** the stepper and chips re-derive from the overview push (`projectsChanged`) and the session push (`sessionsChanged`). There is no new watcher and no polling.

### 7. Tests

- **Unit:**
  - `tests/unit/stage-stepper.test.ts`: `stepperOf` for every path node, `new`, both session cases and the question flag; `lockOf` for every node and null; no text contains any id from `NODE_IDS` or `EVENT_IDS`.
  - `issueNumberFor` cases: the three forms, another repository, a leading zero, too many digits, a null repo, whitespace, and text after the number.
  - The overview's `ticket`: present, absent, long, and with control characters.
  - The open-ticket handler: a bad sender, a bad shape, extra keys, an unknown project or feature, an empty ticket, no repository, a ticket in another repository, the opener receiving the exact URL, and an opener that throws.
- **E2E** in `tests/e2e/stage-stepper.spec.ts`, on seeded spec folders in the e2e project:
  - **(a)** A feature with PLAN.md only shows Plan current, blue, `in progress`; Start is done; the lock chip reads locked.
  - **(b)** Writing SPECS.md (status draft) on disk moves the current item to Spec, amber, `waiting on you`, within 2 s.
  - **(c)** Writing a valid `.sdd-state.json` for it moves the current item to Build, amber, and switches the lock chip to "Code changes allowed" within 2 s.
  - **(d)** A closed feature from History shows six done items and no `aria-current`.
  - **(e)** New feature shows Start current, amber.
  - **(f)** A SPECS.md with `ticket: 7`, in a project whose repository is set, shows the chip as a button named "Open 7 on GitHub". It is not clicked, so no browser opens.
  - **(g)** A 1440 by 900 screenshot of (b) for the comparison with Main.png is saved under `test-results/stage-stepper/`.

### 8. Docs (in the build, on the feature branch)

- `CHANGELOG.md`: an entry under `## [Unreleased]`.
- `docs/decisions.md`: D56 as in §1.
- `docs/design-notes.md`:
  - "Built so far" under §6 Stage stepper and §7 Workspace;
  - a "Kept differences from the header design (p6-stepper-and-header)" list under §7: no Models or More button until phase 8, and any value that differs.
- `docs/workflow-engine.md`: the stepper derivation under "Projects", and the open-ticket call and `issueNumberFor` under "Tracker". Add the new files to "Where the code is".
- `docs/PRD.md`: F4's "Built so far".
- `CLAUDE.md`: name D56 and its files in the "Read before planning" item 5.
- `docs/phases/phase-06-progress.md`: the follow-ups.
- `README.md`, `docs/workflow.md` and the phase doc: only where stale.

## Acceptance criteria

- **AC1:** `stepperOf` returns six items for every input in Design §2. The current stage, the tones, the states and the status texts follow the table exactly, and closed has six done items and no current one. No item text contains a node or event id. Unit tests cover every row.
- **AC2:** `lockOf` gives "Code changes allowed" for spec-approved, implementing, reviewing, paused and build-done. It gives "Code locked until a spec is approved" for every other node and for null. Unit tests cover all eleven path nodes and null.
- **AC3:** The Workspace header shows the title row (title, ticket chip when set, lock chip) and the stepper under it, for the New item, a chat-only session and a feature. It is an `<ol aria-label="Progress">`, with `aria-current="step"` on the current item only. At 1440 by 900 it matches the header and stepper of Main.dc.html, Flow3Approved, Flow4Building, Flow5Done and Flow6Closed in tokens, sizes and texts, except for the kept differences recorded in design-notes §7.
- **AC4:** The Plan stage is amber with `waiting on you` while the shown chat has an open question card, and blue with `in progress` otherwise. A chat-only session that has started shows Plan as current.
- **AC5:** A change on disk (a new SPECS.md, or the state file written or removed) updates the stepper and the lock chip within 2 seconds, through the existing pushes, with no new polling. This is covered by e2e (b) and (c).
- **AC6:** The overview's open and shipped features carry `ticket`: trimmed, with control characters removed, at most 64 characters, `''` when absent. Unit tests cover it.
- **AC7:** `issueNumberFor` accepts exactly `<n>`, `#<n>` and `<owner>/<name>#<n>` for the given repository (case-insensitive), and returns null for anything else. Unit tests cover it.
- **AC8:** `harness:open-ticket` opens a URL only through main, as follows:
  - A trusted, well-formed request for a feature whose ticket is an issue of the project's repository calls the injected opener exactly once, with `https://github.com/<owner>/<name>/issues/<n>`.
  - Every other request gets a fixed text from `TRACKER_TEXTS` and never calls the opener: a bad sender, a bad shape, extra keys, an unknown project or feature, an empty ticket, no repository, another repository, or a URL that fails the D56 pattern.
  - No log line contains the ticket, the URL or the slug.
  - Unit tests cover each case.
- **AC9:** The ticket chip is a button named `Open <ticket> on GitHub` only when the ticket is an issue of the project's repository. Otherwise it is plain text, and it is absent when the ticket is empty. This is covered by e2e (f) and a render test.
- **AC10:** Tokens only (no hex in the new CSS). Every status is shown as text as well as colour. The ticket button has the focus ring of design-notes §9.
- **AC11:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm e2e` pass. Existing e2e checks still pass with the taller header.
- **AC12:** Docs, done in the build on the feature branch: every item in Design §8 is written. That includes the CHANGELOG entry under `## [Unreleased]`, D56 in `docs/decisions.md`, the stale docs updated, and the progress file's follow-ups.

## Open questions

- none
