# The models store and the Models page overview

**Parent:** none: no parent chosen
**Spec:** docs/specs/p8-providers-overview/SPECS.md
**Repo and base branch:** sdd-harness, main, feature branch feature/p8-providers-overview

## Context

The Models and agents page is a placeholder, and the app keeps no providers, servers or job assignments: the planner chat and the build jobs all use the dev spike model (D52). This work adds the models store in app data (D64: providers, each one's last saved check, a model and a backup per job, keys only in the secret store) and the page's overview from `Providers.dc.html`: the provider cards, Who does what with its notes and warnings, and the read-only tools table. It is Phase 8, row 1.

## Required work

- T1 The shared types and the overview derivation.
- T2 The models store (D64).
- T3 The calls.
- T4 The Models page.
- T5 The e2e and the design check.
- T6 Docs.
- T7 Full checks.

## Acceptance criteria

- **AC1 The store.** Unit tests show: a round trip of hosted and server providers and all four assignments; a missing file is empty with no log; a bad file (unreadable, not JSON, another version, an invalid provider, an invalid assignment) is renamed aside with one reason-code log line and the store starts empty; `add` and `update` refuse invalid input with a fixed reason that does not contain the input; `remove` drops the key and clears every slot naming the provider; `setAssignment` refuses an unknown provider; a failed save leaves the store and the secret store unchanged; `onChange` runs after each successful write only.
- **AC2 Keys stay out (PRD F6).** A unit test writes a provider with a key and shows: the key is in the secret store under `provider-<id>`; the saved `models.json` text contains neither the key nor the secret name; the `harness:models-overview` payload and the push payload contain neither; no log line written by the store contains the key. The env-boundary test passes with no new `node:fs` or `node:child_process` import.
- **AC3 The derivation.** Unit tests of `models-overview.ts` cover every status chip, both facts lines with and without a check, "this computer" for each local host, the singular "1 model", the connected count, each Who does what warning in its order and each fixed note, the removed-provider label, the 64k boundary (63,999 warns, 64,000 does not, unknown does not), and the tools table's cells, including a test that fails when `BASE_TOOLS` and the qualifier table disagree.
- **AC4 The page.** An e2e (`tests/e2e/models.spec.ts`) seeds `models.json` and a stored key through `HARNESS_USER_DATA` and shows: the page from the rail with the title bar "Settings / Models and agents"; the cards with their chips and facts; the Who does what rows with their notes; the tools table; the add controls present and disabled with their reason; and no key text anywhere in the page. This row has no UI path that writes the store, so the push is covered by unit tests instead: the calls module pushes the new payload after each store write, and the page applies a pushed payload (a test of the page's update function, or of the bridge listener the page uses).
- **AC5 The design.** The page captured at 1440 by 900 is compared with `Providers.png` and the values of `Providers.dc.html`; the kept differences are listed in design-notes §7 as G5 names them.
- **AC6 Docs.** The G6 docs are updated in the build on the feature branch: the CHANGELOG entry, D64, design-notes §7, `docs/workflow-engine.md`, `CLAUDE.md`, and `README.md`, `docs/PRD.md`, `docs/workflow.md`, the phase doc and the progress file where stale.
- **AC7 Checks.** `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass. The e2e runs on CI on Windows, macOS and Linux; a local e2e run happens only after asking the user (`NEEDS-E2E`).

## Out of scope

- The Add a server wizard, the Add provider dialog, Test connection and enabling the add controls (`p8-add-server`).
- The probes, good-for labels and choosing models for jobs from the UI (`p8-test-and-assign`).
- Jobs using the assignments, the No providers banner reading the store, the per-project override and "self-hosted only" enforcement (`p8-routing-and-self-hosted-only`).
- A live status check, the offline state and the backup switch-over (`p8-backup-switch-over`).
- The design's other five tabs, the "key expires in N days" chip, models' display names, and usage and cost (phase 9).

## Links

- Plan: docs/specs/p8-providers-overview/PLAN.md
- Spec and tasks: docs/specs/p8-providers-overview/SPECS.md, docs/specs/p8-providers-overview/tasks.md
