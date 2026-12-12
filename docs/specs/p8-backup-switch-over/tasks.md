# Tasks: p8-backup-switch-over

Work in order. After each task, run its check, then tick the box.

- [x] **T1 — Routing resolves the backup.** Add the backup to a saved route in `src/main/models/routing.ts`, with the main model's rules and the host guard (G1). **Check:** `routing.test.ts` covers AC1.
- [x] **T2 — The restart event.** Add `restart` to `StreamEvent` and handle it in the loop, the job runner, the chat run (with its push event) and the window's live text (G3). Check that the probes and other readers of a stream still compile and behave. **Check:** the loop, runner and chat-run unit tests cover AC3.
- [x] **T3 — The switch and the offline record.** Add `src/main/models/failover.ts` with the failure table, the retry and the injected wait (G2), and `src/main/models/health.ts` (G4). **Check:** their unit tests cover AC2 and AC4.
- [x] **T4 — The chat and the build use it.** Wrap each route at its start in `runs.ts` and `build-calls.ts`. Clear the offline record from the saved provider's listing, tests, edit and removal. Wire both in `src/main/index.ts` (G2, G4). **Check:** the chat-run and build-call unit tests show a switch lasting one reply, and one build.
- [x] **T5 — Saying so.** Add the `model-switched` activity event and its line, the saved and live chat line, and the ledger's and the report's "backup for" text with its parser (G5). **Check:** the unit tests cover AC5 and AC9.
- [x] **T6 — The no-leak test.** Extend `tests/unit/self-hosted-only.test.ts` with a failing private server, a hosted backup and a private backup (AC6). **Check:** it passes, and it fails when the backup's policy check is removed (tried once by hand and noted in the report).
- [x] **T7 — The window.** Add the `offline` flag to the model state, the red agent card, the Models button in the Workspace header and the provider card's red chip (G6, G7). **Check:** the render and derivation unit tests cover AC7.
- [x] **T8 — The e2e.** Add the two-server walk of AC8. Run it with the smoke, models and workspace specs, and report the runs. **Check:** all of them pass locally.
- [x] **T9 — The design check.** Compare the three Models screens with their PNGs at 1440 by 900, fix small drifts, and write the result in `docs/design-notes.md` (G8). **Check:** the notes have a result for each screen (AC10).
- [x] **T10 — Docs.** Add D68 and the `CHANGELOG.md` entry, and update the docs named in G9. **Check:** each named doc mentions this work (AC11).
- [x] **T11 — Final checks.** Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test`. **Check:** all four pass (AC12).
