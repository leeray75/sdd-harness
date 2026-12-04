# Tasks: p5-tracker-read

Work in order. After each task, run its check, then tick the box.

- [x] **T1: Shared contract.**
  - Add `src/shared/tracker.ts`: the limits, `parseRepo`, `repoFromOrigin`, `parseTicketId`, `TRACKER_TEXTS` and the types (Design §2).
  - Add the unit tests.
  - (AC4, AC6, AC7)

  **Check:** `pnpm test -- tracker` passes; `pnpm typecheck` passes.

- [x] **T2: GitHub client and fake server.**
  - Add `src/main/tracker/github.ts` with the three calls, the headers, the status mapping, the defensive parse and `resolveGithubBaseUrl` (Design §3).
  - Add `tests/support/fake-github-server.ts` and the client's unit tests, including no echo.
  - Any 429 maps to `rateLimited` (revised in revision 1, and already built that way, so the task stays ticked).
  - (AC5, AC7, AC10)

  **Check:** `pnpm test -- github` passes.

- [x] **T3: Store field and service.**
  - Add the optional `tracker.repo` on `Project` and `setTrackerRepo` in `src/main/projects/store.ts`.
  - Add `src/main/tracker/service.ts`: the token save, check and remove, the status, the repo resolution, `listIssues` and `ticketSource` (Design §4, §6).
  - Add the unit tests, with the leak test.
  - (AC2, AC3, AC4, AC5, AC6)

  **Check:** `pnpm test -- tracker project-store env-boundary` passes.

- [x] **T4: read_ticket, the frame and the chat wiring.**
  - Add the frame's state, labels and URL lines in `src/main/tools/read-ticket.ts`.
  - Add `ticketSource` through `AppJobRunnerOptions`, the job runner and `makeToolRunner`.
  - The chat run passes the project's source (Design §5).
  - Extend the read-ticket and chat-runs tests.
  - (AC6)

  **Check:** `pnpm test -- read-ticket chat-runs job-runner host` passes.

- [x] **T5: Check, IPC and main wiring.**
  - Add the connected input to `trackerCheck`.
  - Add the five `tracker.*` channels in the bridge and preload, with the main-window check, input validation and the `projectsChanged` push on `setRepo`.
  - Build the service in `src/main/index.ts` (Design §6, §7).
  - Add the unit tests for the check and the handlers' refusals.
  - (AC3, AC5, AC8)

  **Check:** `pnpm typecheck && pnpm lint && pnpm test` pass.

- [x] **T6: Renderer.**
  - Add `TrackerDialog.tsx` in its project and token-only modes.
  - Add the Tracker… item in `ProjectMenu.tsx`, disabled when unreachable.
  - Enable Connect tracker in `add/FolderStep.tsx` (Design §8).
  - (AC2, AC9)

  **Check:** `pnpm build` passes, and a built-app screenshot of the dialog at 1440×900 shows tokens only and the focus ring.

- [x] **T7: e2e.**
  - Add `tests/e2e/tracker.spec.ts` with scenarios 1–5 of Design §9, on the fake GitHub and SSE servers only.
  - Scenario 1 ends when the repository is saved (revised in revision 1, and already built that way, so the task stays ticked).
  - (AC2, AC5, AC6, AC8, AC9, AC10)

  **Check:** `pnpm e2e` passes.

- [x] **T8: Docs.**
  - D54, `CHANGELOG.md`, `CLAUDE.md`, `README.md`, PRD F4 and the D8 note, `docs/workflow-engine.md` Tracker section, design-notes, `docs/agent-jobs.md` if needed.
  - The phase doc if stale, and the progress file's D54 line and follow-ups (Design §10).
  - (AC1, AC12)

  **Check:** `pnpm format:check` passes, and `git diff --stat` lists each doc of Design §10.

- [x] **T9: Full check.**
  - Run `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm e2e`.
  - (AC11)

  **Check:** every command exits 0.
