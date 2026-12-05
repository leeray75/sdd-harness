# Add the stage stepper and the feature header's lock and ticket chips to the Workspace

**Parent:** none: no parent chosen
**Spec:** docs/specs/p6-stepper-and-header/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p6-stepper-and-header

## Context

The Workspace header shows only the selected feature's name. The user cannot see which of the six stages the feature is in, whether it waits on them, or whether code changes are allowed yet.

This work adds:

- a six-stage stepper under the name, derived from the engine's node, which is amber when the stage waits on the user;
- a lock chip ("Code changes allowed" or "Code locked until a spec is approved");
- a ticket chip, which opens a GitHub issue of the project's repository through a main call that builds and checks the URL itself (D56).

All of it follows changes on disk within 2 seconds.

## Required work

- T1 The shared stepper.
- T2 The ticket in the overview, and `issueNumberFor`.
- T3 The open-ticket call (D56).
- T4 The header and the stepper in the renderer.
- T5 The e2e tests and the design comparison.
- T6 The docs.
- T7 The full check.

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

## Out of scope

- The documents pane and the Next bar, and any action buttons (`p6-documents-pane`, `p6-next-bar`).
- The Build view's copy of the stepper (phase 7). The project card's mini bar (built in phase 4) is unchanged.
- The design header's Models button and More button, and the "Workflow rules on" and "N models ready" chips (phase 8).
- Opening tickets of any tracker other than GitHub Issues, or any URL other than a GitHub issue of the project's repository.
- A stepper for a feature that no session or folder names (nothing new is scanned).

## Links

- Plan: docs/specs/p6-stepper-and-header/PLAN.md
- Spec and tasks: docs/specs/p6-stepper-and-header/SPECS.md, docs/specs/p6-stepper-and-header/tasks.md
