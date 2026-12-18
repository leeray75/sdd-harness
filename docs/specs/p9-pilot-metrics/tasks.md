# Tasks: p9-pilot-metrics

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Pure metrics and report.** Add `src/shared/pilot-metrics.ts`: record types and parser, the five computations, the target words, the 13-month cut, and the Markdown report text (AC2–AC10). **Check:** `pnpm test tests/unit/pilot-metrics.test.ts`, including the no-names test of AC10.
- [x] **T2 — Pilot record.** Add `src/main/pilot/store.ts` over the local environment and `writeFileAtomic`, with injected folder, clock and logger (AC1). **Check:** its unit tests pass and `tests/unit/env-boundary.test.ts` passes unchanged.
- [x] **T3 — Calls.** Add `src/main/pilot/calls.ts`: the read and its push, the baseline save, mark and undo, the first-ship answer, and the export with the save dialog; wire them in `src/main/index.ts` and the preload (AC5, AC7, AC10). **Check:** unit tests for each call, including Cancel.
- [x] **T4 — Event hooks.** Record the first start, spec ready, spec approved (with the branch head), result approved with the two gate checks, marked done, and each refused tool call (AC2, AC3). **Check:** unit tests for each hook and for both gate checks failing.
- [x] **T5 — Pilot metrics section.** Add the section at the end of the Usage and budgets tab with the baseline field and Export pilot report (AC9, AC5). **Check:** unit tests of its view rules; it renders in `pnpm dev`.
- [x] **T6 — Mark as wrongly blocked.** Add the mark and Undo to refused lines of the Activity panel (AC7). **Check:** unit tests; the mark survives a reload of the page.
- [x] **T7 — First-ship question.** Add the one-time question to the shipped card (AC4). **Check:** unit tests: shown for the first feature only, never again after an answer or Skip.
- [x] **T8 — Action menu entry.** Add "Export pilot report" to `src/shared/action-menu.ts` (AC11). **Check:** the action-menu unit tests.
- [x] **T9 — e2e and accessibility.** Extend the e2e suite and the axe scan for the section, the mark, the question and the export to a temp folder, holding at a 680 px window (AC12, AC13). **Check:** the new e2e tests pass locally (after asking), repeated, and at 680 px.
- [x] **T10 — Docs.** D73, `docs/pilot-metrics.md`, the PRD open question, CHANGELOG, CLAUDE.md, README, design notes and the progress file (AC14). **Check:** `pnpm format:check` passes and each named doc mentions the change.
- [x] **T11 — Full checks.** Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` (AC13). **Check:** all four pass.
