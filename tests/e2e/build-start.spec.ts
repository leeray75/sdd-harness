import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { startFakeSseServer, type FakeSseServer } from '../support/fake-sse-server';

// The Workspace build in the built app (p6-build-start, D59, Design §8 e2e (a) to (h)). The writer and the reviewer are the
// local fake server, scripted by the queue: the writer's tick of its tasks.md, its report, and the reviewer's verdict. The
// features and chats are seeded in a temp project folder and an app-data folder. The 1440 by 900 captures of (h) go to
// test-results/build-start/ for the comparison with Flow3Approved and Flow4Building.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
const FEATURE = 'build-demo';
const SESSION = 'e1000000-0000-4000-8000-000000000001';
const SESSION_TITLE = 'Build the demo';
const SHOTS = join(root, 'test-results', 'build-start');
const PLAN = '# Plan\n\nStatus: approved\n\n## Steps\n1. Build the demo.\n';
const TASKS =
  '# Tasks\n\n- [ ] **T1: Show the bar.** Do it.\n- [ ] **T2: Show the build.** Do it.\n';
const SPECS = `---\nstatus: draft\nticket:\n---\n\n# ${FEATURE}\n\n## Goals\n\n- Show the build.\n\n## Acceptance criteria\n\n- The build runs.\n`;

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

/** A temp app-data folder and a local project folder, with the one project seeded in the store (D46). */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-build-start-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  for (const folder of [userData, alpha]) mkdirSync(folder, { recursive: true });
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [{ id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules }],
  };
  writeFileSync(join(userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
  return { userData, alpha, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/** Writes the feature's files into docs/specs/<feature>/, by file name. */
function seedFeature(fixture: Fixture, files: Record<string, string>): void {
  const folder = join(fixture.alpha, 'docs', 'specs', FEATURE);
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text, 'utf8');
}

/** The feature's chat, linked to it: a header, the link line and one message (D51, D52). */
function seedSession(userData: string): void {
  const folder = join(userData, 'sessions', ALPHA_ID);
  mkdirSync(folder, { recursive: true });
  const created = Date.now() - 120_000;
  const lines: unknown[] = [
    {
      v: 1,
      kind: 'session',
      id: SESSION,
      project: ALPHA_ID,
      feature: null,
      title: SESSION_TITLE,
      created,
    },
    { kind: 'link', feature: FEATURE, at: created + 1 },
    { kind: 'message', id: randomUUID(), role: 'user', text: 'Build the demo.', at: created + 10 },
  ];
  writeFileSync(
    join(folder, `${SESSION}.jsonl`),
    `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`,
    'utf8',
  );
}

/** The fake server answers the writer and the reviewer, and the planner after the queue (the fallback). */
function fakeModelEnv(url: string): Record<string, string> {
  return { HARNESS_SPIKE_PRESET: 'vllm', HARNESS_SPIKE_BASE_URL: url, HARNESS_SPIKE_MODEL: 'fake' };
}

async function launchApp(
  userData: string,
  spike: Record<string, string>,
): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values must not change the run: the spike variables, the data folder and the test hooks.
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key.startsWith('HARNESS_SPIKE_') || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_AGENT_SPIKE') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  Object.assign(env, spike);
  return electron.launch({ args: [root], cwd: root, env });
}

async function openWorkspace(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  const rail = page.getByRole('navigation', { name: 'Main' });
  await rail.getByRole('button', { name: 'Workspace', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Features' })).toBeVisible();
  return page;
}

function sidebar(page: Page) {
  return page.getByRole('complementary', { name: 'Features' });
}

/** The Next bar: the labelled region above the message box. */
function nextBar(page: Page) {
  return page.getByRole('region', { name: 'Next', exact: true });
}

function message(page: Page) {
  return page.getByRole('textbox', { name: 'Message' });
}

/** Opens the feature from the sidebar. */
async function openFeature(page: Page): Promise<void> {
  await sidebar(page)
    .getByRole('button', { name: new RegExp(`^${FEATURE}\\b`) })
    .click();
}

/** A screenshot of the window at 1440 by 900, for the design comparison (h). */
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/**
 * Approves the drafted spec through the Next bar (the human-only channel, D3), then waits for the bar's sentence: Start the
 * build, or the interrupted line when a ledger was left running.
 */
async function approveSpec(page: Page, sentence = 'Start the build'): Promise<void> {
  await openFeature(page);
  await nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }).click();
  await expect(nextBar(page)).toContainText(sentence, { timeout: 15_000 });
}

/** Starts the build from the Next bar. */
async function startBuild(page: Page): Promise<void> {
  await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();
}

const FIVE_SECONDS = { timeout: 5_000 };
const LONG = { timeout: 30_000 };

test.describe('the Workspace build with the fake model server', () => {
  let server: FakeSseServer;
  let fixture: Fixture;

  test.beforeEach(async () => {
    fixture = makeFixture();
    seedFeature(fixture, { 'PLAN.md': PLAN, 'SPECS.md': SPECS, 'tasks.md': TASKS });
    seedSession(fixture.userData);
    server = await startFakeSseServer({ file: 'hello.sse' });
  });

  test.afterEach(async () => {
    await server.close();
    fixture.cleanup();
  });

  test('(a) at spec-approved: Who does what with Change disabled, Start build and Not now; Not now focuses the box', async () => {
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await openFeature(page);
      await expect(page.getByRole('heading', { name: 'Who does what' })).toBeVisible();
      await expect(page.getByText("from the app's dev model")).toBeVisible();
      const change = page.getByRole('button', { name: 'Change', exact: true });
      await expect(change).toHaveCount(3);
      for (let index = 0; index < 3; index += 1) await expect(change.nth(index)).toBeDisabled();
      await expect(page.getByText('Choosing models comes with Models and settings')).toBeVisible();
      await expect(
        nextBar(page).getByRole('button', { name: 'Start build', exact: true }),
      ).toBeEnabled();
      await nextBar(page).getByRole('button', { name: 'Not now', exact: true }).click();
      await expect(message(page)).toBeFocused();
      await shot(app, page, 'who-does-what');
    } finally {
      await app.close();
    }
  });

  test('(b) Start build: the receipt, the build card, the working bar, the Tasks count, and the build ends', async () => {
    // The writer's report streams slowly, so the working bar is on screen while the test reads it.
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 900 },
      { file: 'build-pass.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await startBuild(page);
      await expect(page.locator('.receipt--blue', { hasText: 'Started the build' })).toBeVisible(
        LONG,
      );
      await expect(page.getByRole('group', { name: 'Build' })).toBeVisible();
      await expect(nextBar(page)).toHaveClass(/next-bar--working/, LONG);
      await expect(
        nextBar(page).getByRole('button', { name: 'See every step', exact: true }),
      ).toBeVisible();
      await expect(nextBar(page).getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
      const tasks = page.getByRole('tab', { name: /^Tasks/ });
      await expect(tasks).toContainText('1 of 2 done', LONG);
      await expect(page.getByRole('progressbar', { name: 'Tasks' })).toHaveAttribute(
        'aria-valuenow',
        '1',
      );
      await expect(nextBar(page)).not.toHaveClass(/next-bar--working/, LONG);
      await expect(page.locator('.build-card__outcome', { hasText: 'Clean' })).toBeVisible(LONG);
      expect(
        readFileSync(join(fixture.alpha, 'docs', 'specs', FEATURE, 'tasks.md'), 'utf8'),
      ).toContain('- [x] **T1');
      await shot(app, page, 'build-card');
    } finally {
      await app.close();
    }
  });

  test('(c) See every step opens the Builds page, whose Build ledger opens the reader, and the reader closes', async () => {
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2000 },
      { file: 'build-pass.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await startBuild(page);
      await expect(nextBar(page)).toHaveClass(/next-bar--working/, LONG);
      await nextBar(page).getByRole('button', { name: 'See every step', exact: true }).click();
      // See every step opens the Builds page (p7-tasks-panel); its Build ledger button opens the reader.
      await expect(
        page.getByRole('heading', { name: `${FEATURE} · build`, exact: true }),
      ).toBeVisible(LONG);
      await page
        .locator('.builds-page')
        .getByRole('button', { name: 'Build ledger', exact: true })
        .click();
      const reader = page.getByRole('dialog', { name: 'Build ledger' });
      await expect(reader).toBeVisible();
      await expect(reader).toContainText('Build ledger: build-demo');
      await expect(reader).toContainText(`docs/specs/${FEATURE}/build-ledger.md`);
      await reader.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(reader).toBeHidden();
    } finally {
      await app.close();
    }
  });

  test('(d) Pause during the writer step: Pausing after this step, then paused, then Continue ends the build', async () => {
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 1500 },
      { file: 'build-pass.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await startBuild(page);
      await expect(nextBar(page)).toHaveClass(/next-bar--working/, LONG);
      await nextBar(page).getByRole('button', { name: 'Pause', exact: true }).click();
      await expect(nextBar(page)).toContainText('Pausing after this step', LONG);
      await expect(nextBar(page)).toContainText('The build is paused', LONG);
      await expect(
        nextBar(page).getByRole('button', { name: 'Continue', exact: true }),
      ).toBeVisible();
      await nextBar(page).getByRole('button', { name: 'Continue', exact: true }).click();
      await expect(page.locator('.build-card__outcome', { hasText: 'Clean' })).toBeVisible(LONG);
      await expect(nextBar(page)).not.toHaveClass(/next-bar--working/);
    } finally {
      await app.close();
    }
  });

  test('(e) a reviewer spec change pauses the build: the problem and the choice cards; Stop the build ends it', async () => {
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse' },
      { file: 'build-spec-change.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await startBuild(page);
      await expect(nextBar(page)).toContainText('The build is paused on a spec problem', LONG);
      await expect(page.getByText('contradictory')).toBeVisible();
      await expect(page.getByRole('radio', { name: /Revise the spec/ })).toBeChecked();
      await expect(page.getByRole('radio', { name: /Continue as a deviation/ })).toBeVisible();
      await nextBar(page).getByRole('button', { name: 'Stop the build', exact: true }).click();
      await expect(nextBar(page)).toContainText('Approve the result to commit and push', LONG);
      await expect(
        page.locator('.build-card__outcome', { hasText: 'Stopped by the user' }),
      ).toBeVisible(LONG);
    } finally {
      await app.close();
    }
  });

  test('(f) Revise the spec: the lock reads changed, and a planner run starts in the session', async () => {
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse' },
      { file: 'build-spec-change.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await startBuild(page);
      await expect(nextBar(page)).toContainText('The build is paused on a spec problem', LONG);
      await nextBar(page).getByRole('button', { name: 'Revise the spec', exact: true }).click();
      await expect(nextBar(page)).toContainText('Approve the changed spec', LONG);
      await expect
        .poll(
          () =>
            server.requests.some((request) =>
              JSON.stringify(request.body).includes('paused on a spec problem'),
            ),
          LONG,
        )
        .toBe(true);
      await expect(
        nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }),
      ).toBeVisible(FIVE_SECONDS);
    } finally {
      await app.close();
    }
  });

  test('(g) an interrupted build shows the stopped line and Start build, and Start build saves the line', async () => {
    // A ledger left running, with no controller in this run: the app closed during the build.
    seedFeature(fixture, {
      'build-ledger.md':
        'state: running\nrevision: 1\nresume on approve: no\ncurrent round: 0 of 3, in revision 1\nphase: implementing\npaused by: none\nWriter: fake    Reviewer: fake\n',
    });
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse' },
      { file: 'build-pass.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page, 'The build stopped when the app closed');
      await expect(nextBar(page)).toContainText('The build stopped when the app closed', LONG);
      await expect(
        nextBar(page).getByRole('button', { name: 'Start build', exact: true }),
      ).toBeVisible();
      await startBuild(page);
      await expect(
        page.locator('.chat__event', { hasText: 'The build stopped when the app closed' }),
      ).toBeVisible(LONG);
      await expect(page.locator('.receipt--blue', { hasText: 'Started the build' })).toBeVisible(
        LONG,
      );
    } finally {
      await app.close();
    }
  });
});
