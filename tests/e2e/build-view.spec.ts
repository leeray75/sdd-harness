import { execFileSync } from 'node:child_process';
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

// The Builds page in the built app (p7-tasks-panel, AC1 to AC4, AC7). The writer and the reviewer are the local fake server,
// scripted by the queue (as in build-start.spec.ts). The feature, its chat and the app-data folder are seeded in temp
// folders. The 1440 by 900 capture of the page during a build goes to test-results/build-view/.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7d';
const FEATURE = 'build-demo';
const SESSION = 'e2000000-0000-4000-8000-000000000001';
const SESSION_TITLE = 'Build the demo';
const SHOTS = join(root, 'test-results', 'build-view');
const PLAN = '# Plan\n\nStatus: approved\n\n## Steps\n1. Build the demo.\n';
const TASKS =
  '# Tasks\n\n- [ ] **T1: Show the bar.** Do it.\n- [ ] **T2: Show the build.** Do it.\n';
const SPECS = `---\nstatus: draft\nticket:\n---\n\n# ${FEATURE}\n\n## Goals\n\n- Show the build.\n\n## Acceptance criteria\n\n- The build runs.\n`;
const LEDGER_RUNNING =
  'state: running\nrevision: 1\nresume on approve: no\ncurrent round: 1 of 3, in revision 1\nphase: implementing\npaused by: none\nWriter: fake    Reviewer: fake\n';
const LEDGER_REVIEWING = [
  'state: running',
  'revision: 1',
  'resume on approve: no',
  'current round: 1 of 3, in revision 1',
  'phase: reviewing',
  'paused by: none',
  'Writer: fake    Reviewer: fake',
  '',
  '## Implementation, revision 1 (Mode 1)',
  '',
  '- Tasks completed: T1',
  '- Tasks not completed: none',
  '- Deviations or concerns: none',
  '',
  '## Revision 1, round 1 (PASS)',
  '',
  'No findings.',
  '',
  '',
].join('\n');
const TICKED_T1 =
  '# Tasks\n\n- [x] **T1: Show the bar.** Do it.\n- [ ] **T2: Show the build.** Do it.\n';
// The main column (p7-rounds-agents-issues): a ledger with a finished round that found one issue, and the live round after it.
const LEDGER_ISSUES = [
  'state: running',
  'revision: 1',
  'resume on approve: no',
  'current round: 2 of 3, in revision 1',
  'phase: reviewing',
  'paused by: none',
  'Writer: fake    Reviewer: fake',
  '',
  '## Implementation, revision 1 (Mode 1)',
  '',
  '- Tasks completed: T1',
  '- Tasks not completed: none',
  '- Deviations or concerns: none',
  '',
  '## Revision 1, round 1 (ISSUES)',
  '',
  'Failing criteria: AC1',
  '',
  '| Finding | Severity | Location | Implementor decision | Reasoning | Action | Problem |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  '| R1-1 | major | src/demo.ts:3 | ACCEPT | fixed | changed the line | off by one at AC1 |',
  '',
  '## Spec problems',
  '',
  'none',
  '',
  '## Carried findings',
  '',
  'none',
  '',
].join('\n');
// changes.md lists the one file the build made; the file is untracked in the project, so git shows it with its lines.
const CHANGES_MD = `# Changes: ${FEATURE}\n\n| File | Action | What and why | Task |\n| --- | --- | --- | --- |\n| src/demo.ts | created | the demo file | T1 |\n`;
const DEMO_SOURCE = 'export const a = 1;\nexport const b = 2;\nexport const c = 3;\n';

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

/** A temp app-data folder and a local project folder, with the one project seeded in the store (D46). */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-build-view-')));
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

/** The feature's file on disk, as text. */
function featureFile(fixture: Fixture, name: string): string {
  return readFileSync(join(fixture.alpha, 'docs', 'specs', FEATURE, name), 'utf8');
}

/**
 * Makes the project folder a git repository on the branch feature/p7-demo, with one empty commit: the branch read needs a
 * commit (rev-parse HEAD), and the identity and signing are set here, so the runner's config is not used (as add-project).
 */
function initRepo(folder: string): void {
  execFileSync('git', ['init', '--quiet', folder]);
  execFileSync('git', ['-C', folder, 'symbolic-ref', 'HEAD', 'refs/heads/feature/p7-demo']);
  execFileSync('git', [
    '-C',
    folder,
    '-c',
    'user.name=SDD Harness e2e',
    '-c',
    'user.email=e2e@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--quiet',
    '--allow-empty',
    '-m',
    'init',
  ]);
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

/** Sets the window's content size, so the rail shows on the Workspace below 1024 px (Shell.css). */
async function resize(app: ElectronApplication, width: number, height: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
    },
    { width, height },
  );
}

/** The rail's Builds button: the Builds page opens. */
async function openBuildsFromRail(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Builds', exact: true })
    .click();
}

/**
 * From the Workspace, opens the Builds page through the rail: the window is never narrower than 1024 px, so the rail shows
 * on the Workspace only with the sidebar gone. The sidebar's Models & settings opens a page that has the rail.
 */
async function openBuildsFromWorkspace(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Models & settings', exact: true }).click();
  await openBuildsFromRail(page);
}

function sidebar(page: Page) {
  return page.getByRole('complementary', { name: 'Features' });
}

/** The Next bar: the labelled region above the message box. */
function nextBar(page: Page) {
  return page.getByRole('region', { name: 'Next', exact: true });
}

/** The Builds page's heading for the feature's build. */
function buildsPage(page: Page) {
  return page.getByRole('heading', { name: `${FEATURE} · build`, exact: true });
}

/**
 * The Builds page's own markup. The Workspace's documents pane draws the same rows and counts, and it stays in the DOM
 * while the page shows, so the page's checks are scoped to this root.
 */
function buildsOf(page: Page) {
  return page.locator('.builds-page');
}

/** Opens the feature from the sidebar. */
async function openFeature(page: Page): Promise<void> {
  await sidebar(page)
    .getByRole('button', { name: new RegExp(`^${FEATURE}\\b`) })
    .click();
}

/** A screenshot of the window at 1440 by 900, for the design comparison (AC7). */
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await resize(app, 1440, 900);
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

/** Starts the build from the Next bar, and waits for the working bar. */
async function startBuild(page: Page): Promise<void> {
  await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();
  await expect(nextBar(page)).toHaveClass(/next-bar--working/, LONG);
}

/** Opens the Builds page from the working bar's See every step. */
async function seeEverySteps(page: Page): Promise<void> {
  await nextBar(page).getByRole('button', { name: 'See every step', exact: true }).click();
  await expect(buildsPage(page)).toBeVisible(LONG);
}

const FIVE_SECONDS = { timeout: 5_000 };
const LONG = { timeout: 30_000 };
const TWO_SECONDS = { timeout: 2_000 };

test.describe('the Builds page with the fake model server', () => {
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

  test('(a) with no feature selected the page points back to the Workspace, and the link goes there', async () => {
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await openBuildsFromRail(page);
      await expect(page.getByRole('heading', { name: 'No build to show' })).toBeVisible(LONG);
      await page.getByRole('button', { name: 'Back to the Workspace', exact: true }).click();
      await expect(sidebar(page)).toBeVisible(LONG);
    } finally {
      await app.close();
    }
  });

  test('(b) a feature with no build shows the empty state, and Back to chat returns to its chat', async () => {
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await openBuildsFromWorkspace(page);
      await expect(page.getByRole('heading', { name: 'No build yet' })).toBeVisible(LONG);
      await buildsOf(page).getByRole('button', { name: 'Back to chat', exact: true }).click();
      await expect(nextBar(page)).toContainText('Start the build', LONG);
    } finally {
      await app.close();
    }
  });

  test('(c) See every step opens the page with the Tasks panel; Build ledger opens the reader; Back to chat returns', async () => {
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await startBuild(page);
      await seeEverySteps(page);
      await expect(
        buildsOf(page).getByRole('heading', { name: 'Tasks', exact: true }),
      ).toBeVisible();
      await expect(buildsOf(page).getByRole('progressbar', { name: 'Tasks done' })).toBeVisible();
      await expect(buildsOf(page).getByRole('group', { name: 'Show' })).toBeVisible();
      await buildsOf(page).getByRole('button', { name: 'Build ledger', exact: true }).click();
      const reader = page.getByRole('dialog', { name: 'Build ledger' });
      await expect(reader).toBeVisible();
      await expect(reader).toContainText(`docs/specs/${FEATURE}/build-ledger.md`);
      await reader.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(reader).toBeHidden();
      await buildsOf(page).getByRole('button', { name: 'Back to chat', exact: true }).click();
      await expect(nextBar(page)).toBeVisible(LONG);
      await expect(page.getByRole('heading', { name: FEATURE, exact: true })).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('(d) a ticked task is not done until a round confirms it; the count and the Now row follow the round', async () => {
    // The project is a git repository on a branch, so the branch chip has its value (revision 1: the chip shows at every node).
    initRepo(fixture.alpha);
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await startBuild(page);
      await seeEverySteps(page);
      // The writer ticks T1 in tasks.md first; its report streams for 2.5 s, and no round has run yet.
      await expect
        .poll(() => featureFile(fixture, 'tasks.md').includes('- [x] **T1'), LONG)
        .toBe(true);
      await expect(buildsOf(page).locator('.task-row--now', { hasText: 'T1' })).toBeVisible(
        TWO_SECONDS,
      );
      await expect(buildsOf(page).getByText('0 of 2 done')).toBeVisible();
      // The branch chip shows during the build (revision 1, the branch read at every node).
      await expect(
        buildsOf(page).locator('.header-chip', { hasText: 'feature/p7-demo' }),
      ).toBeVisible(TWO_SECONDS);
      await shot(app, page, 'builds-page-building');
      // The reviewer's round confirms T1: it is done, with the round, and the count moves.
      await expect(buildsOf(page).locator('.task-row--done', { hasText: 'T1' })).toBeVisible(LONG);
      await expect(buildsOf(page).locator('.task-row--done', { hasText: 'round 1' })).toBeVisible();
      await expect(buildsOf(page).getByText('1 of 2 done')).toBeVisible();
      await expect(buildsOf(page).locator('.task-row', { hasText: 'up next' })).toContainText('T2');
    } finally {
      await app.close();
    }
  });

  test('(e) a pause shows the Now row as Paused by you, and Continue ends the build', async () => {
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
      await nextBar(page).getByRole('button', { name: 'Pause', exact: true }).click();
      await expect(nextBar(page)).toContainText('The build is paused', LONG);
      await openBuildsFromWorkspace(page);
      await expect(buildsPage(page)).toBeVisible(LONG);
      await expect(buildsOf(page).locator('.task-row--paused', { hasText: 'T1' })).toBeVisible(
        LONG,
      );
      await expect(buildsOf(page).locator('.task-row--paused')).toContainText('Paused by you');
      await buildsOf(page).getByRole('button', { name: 'Back to chat', exact: true }).click();
      await nextBar(page).getByRole('button', { name: 'Continue', exact: true }).click();
      await expect(page.locator('.build-card__outcome', { hasText: 'Clean' })).toBeVisible(LONG);
    } finally {
      await app.close();
    }
  });

  test('(f) an edit to tasks.md and the ledger moves the Now row and the worker within 2 seconds', async () => {
    seedFeature(fixture, { 'build-ledger.md': LEDGER_RUNNING });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page, 'The build stopped when the app closed');
      await openBuildsFromWorkspace(page);
      await expect(buildsPage(page)).toBeVisible(LONG);
      await expect(buildsOf(page).locator('.task-row--now', { hasText: 'T1' })).toContainText(
        'Writer is writing code',
        LONG,
      );
      // The files change on disk, as a writer's tick and a reviewer's round would change them.
      const started = Date.now();
      seedFeature(fixture, { 'tasks.md': TICKED_T1, 'build-ledger.md': LEDGER_REVIEWING });
      await expect(buildsOf(page).locator('.task-row--done', { hasText: 'T1' })).toBeVisible(
        TWO_SECONDS,
      );
      await expect(buildsOf(page).locator('.task-row--now', { hasText: 'T2' })).toContainText(
        'Reviewer is checking it',
        TWO_SECONDS,
      );
      expect(Date.now() - started).toBeLessThan(2_000);
      await expect(buildsOf(page).getByText('1 of 2 done')).toBeVisible(FIVE_SECONDS);
    } finally {
      await app.close();
    }
  });

  test('(g) the main column shows the round cards, the agents, the issue and the files changed that match git, and the page Next bar', async () => {
    // A ledger with one finished round that found an issue (accepted, so the next round is checking it), and the file it names.
    initRepo(fixture.alpha);
    mkdirSync(join(fixture.alpha, 'src'), { recursive: true });
    writeFileSync(join(fixture.alpha, 'src', 'demo.ts'), DEMO_SOURCE, 'utf8');
    seedFeature(fixture, { 'build-ledger.md': LEDGER_ISSUES, 'changes.md': CHANGES_MD });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page, 'The build stopped when the app closed');
      await openBuildsFromWorkspace(page);
      await expect(buildsPage(page)).toBeVisible(LONG);
      const main = buildsOf(page);
      await expect(main.getByRole('heading', { name: 'Review rounds', exact: true })).toBeVisible();
      await expect(main.getByText('up to 3; the app stops at 3')).toBeVisible();
      await expect(main.getByText('Found issues · 1 finding')).toBeVisible();
      await expect(main.getByText('Round 2 · now')).toBeVisible();
      await expect(main.getByText('Runs only if round 2 finds issues.')).toBeVisible();
      // The agent cards: the models from the ledger, the writer waiting and the reviewer checking, with text chips.
      await expect(main.getByRole('article', { name: 'Reviews code' })).toContainText('checking');
      await expect(main.getByRole('article', { name: 'Writes code' })).toContainText('waiting');
      await expect(main.getByRole('article', { name: 'Reads big files' })).toContainText(
        'not used',
      );
      await expect(main.getByRole('list', { name: 'Tools of Writes code' })).toContainText(
        'edit files',
      );
      // The issues table: a real table with the finding's text, its criterion, its place and its status.
      const issues = main.getByRole('table');
      await expect(issues.getByRole('columnheader', { name: 'Issue' })).toBeVisible();
      await expect(issues.getByRole('cell', { name: 'off by one at AC1' })).toBeVisible();
      await expect(issues.getByRole('cell', { name: 'AC1', exact: true })).toBeVisible();
      await expect(issues.getByRole('cell', { name: 'src/demo.ts:3' })).toBeVisible();
      await expect(issues.getByText('checking', { exact: true })).toBeVisible();
      // The files changed: the changes.md row with its lines, and git agrees.
      await expect(main.getByText('1 file · +3 −0 · matches git')).toBeVisible();
      await expect(main.locator('.build-main__file', { hasText: 'src/demo.ts' })).toContainText(
        '+3',
      );
      // The page's own Next bar sits below the main column.
      await expect(main.getByRole('region', { name: 'Next', exact: true })).toContainText(
        'The build stopped when the app closed',
      );
      await shot(app, page, 'builds-page-main');
    } finally {
      await app.close();
    }
  });

  test('(h) a real build on the fake server: the round card passes, the agents show their models, and the files match git', async () => {
    initRepo(fixture.alpha);
    mkdirSync(join(fixture.alpha, 'src'), { recursive: true });
    writeFileSync(join(fixture.alpha, 'src', 'demo.ts'), DEMO_SOURCE, 'utf8');
    seedFeature(fixture, { 'changes.md': CHANGES_MD });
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
      await seeEverySteps(page);
      const main = buildsOf(page);
      // Round 1 passes with no findings; the two later rounds are dashed until round 1 finds issues.
      await expect(main.getByText('Passed · 0 findings')).toBeVisible(LONG);
      await expect(main.getByText('Runs only if round 1 finds issues.')).toBeVisible();
      await expect(main.getByText('No issues found in this revision yet.')).toBeVisible();
      // The models come from the ledger header: neither agent card says the model is not recorded.
      await expect(main.getByRole('article', { name: 'Writes code' })).not.toContainText(
        'not recorded',
      );
      await expect(main.getByRole('article', { name: 'Reviews code' })).not.toContainText(
        'not recorded',
      );
      await expect(main.getByText('1 file · +3 −0 · matches git')).toBeVisible(LONG);
      await shot(app, page, 'builds-page-build');
    } finally {
      await app.close();
    }
  });

  test('(i) the Activity log shows a new line within 2 s, and the Rules filter shows the refused write (AC4, AC5)', async () => {
    // The writer first tries to edit the locked SPECS.md (refused), then ticks T1, then reports; the reviewer passes.
    server.enqueue(
      { file: 'build-refused.sse' },
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      await startBuild(page);
      await seeEverySteps(page);
      const activity = buildsOf(page).locator('.activity-log');
      await expect(activity.getByRole('heading', { name: 'Activity', exact: true })).toBeVisible(
        LONG,
      );
      // The refused write is a rule line in the All view: the actor word "rule" and the blocked text.
      await expect(activity.locator('.activity-log__line--rule')).toContainText(
        'blocked: writer tried to edit',
        LONG,
      );
      // The tick is a file line: it shows within 2 s of the tool call (the page reads again on the push).
      await expect
        .poll(() => featureFile(fixture, 'tasks.md').includes('- [x] **T1'), LONG)
        .toBe(true);
      await expect(activity.getByText('edited docs/specs/build-demo/tasks.md')).toBeVisible(
        TWO_SECONDS,
      );
      // The Rules filter keeps the refused write and drops the file line.
      const filter = activity.getByRole('group', { name: 'Filter', exact: true });
      await filter.getByRole('button', { name: 'Rules', exact: true }).click();
      await expect(filter.getByRole('button', { name: 'Rules', exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(activity.locator('.activity-log__line--rule').first()).toContainText(
        'blocked: writer tried to edit docs/specs/build-demo/SPECS.md',
      );
      await expect(activity.getByText('edited docs/specs/build-demo/tasks.md')).toHaveCount(0);
      await shot(app, page, 'builds-page-activity');
    } finally {
      await app.close();
    }
  });

  test('(j) a spec-problem pause shows the banner, the two cards and the three choices; Stop the build ends the build (AC1)', async () => {
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse' },
      { file: 'build-spec-change.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      // Clicks Start build directly: the fake build can reach the pause before the bar shows its working state, so the
      // shared helper's wait for the working class races it (U1-1). The pause sentence is the wait that matters here.
      await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();
      await expect(nextBar(page)).toContainText('The build is paused on a spec problem', LONG);
      await openBuildsFromWorkspace(page);
      await expect(buildsPage(page)).toBeVisible(LONG);
      const screen = buildsOf(page).locator('.decision-screen--spec');
      await expect(
        screen.getByRole('heading', {
          name: 'Build paused: the problem is in the spec, not the code',
          exact: true,
        }),
      ).toBeVisible(LONG);
      await expect(screen.getByRole('heading', { name: 'Spec', exact: true })).toBeVisible();
      await expect(
        screen.getByRole('heading', { name: 'Conflicts with', exact: true }),
      ).toBeVisible();
      await expect(screen).toContainText('the limit is 3 or 4');
      await expect(screen).toContainText('SPECS.md line 5');
      await expect(
        screen.getByRole('group', { name: 'How do you want to handle it?' }),
      ).toBeVisible();
      await expect(screen.getByRole('radio')).toHaveCount(3);
      await expect(screen.getByRole('radio', { name: /Revise the spec/ })).toBeChecked();
      await shot(app, page, 'builds-page-spec-problem');
      await screen.getByRole('radio', { name: /Stop the build/ }).check();
      await screen.getByRole('button', { name: 'Confirm', exact: true }).click();
      await expect(screen).toHaveCount(0, LONG);
      await expect(nextBar(page)).toContainText('Approve the result to commit and push', LONG);
    } finally {
      await app.close();
    }
  });

  test('(k) a build at the round limit shows the open issue table and the three choices; Not yet keeps the page (AC6)', async () => {
    // The writer ticks and reports; the reviewer finds issues in rounds 1 to 3, and the writer fixes after rounds 1 and 2.
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse' },
      { file: 'build-issues-1.sse' },
      { file: 'build-fix-1.sse' },
      { file: 'build-issues-2.sse' },
      { file: 'build-fix-2.sse' },
      { file: 'build-issues-3.sse' },
    );
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await approveSpec(page);
      // Clicks Start build directly, as test (j) does: the fake build can finish before the working class is seen (U1).
      await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();
      // SUMMARY.md is written when the build ends; until then the file is absent, so the poll reads it as empty.
      await expect
        .poll(() => {
          try {
            return featureFile(fixture, 'SUMMARY.md').includes('Open issues remain');
          } catch {
            return false;
          }
        }, LONG)
        .toBe(true);
      await openBuildsFromWorkspace(page);
      await expect(buildsPage(page)).toBeVisible(LONG);
      const screen = buildsOf(page).locator('.decision-screen--limit');
      await expect(screen).toContainText('3 of 3 rounds used · 2 issues left', LONG);
      await expect(screen).toContainText(
        "The app stops automatic fixing after 3 rounds so a build can't loop forever.",
      );
      const table = screen.getByRole('table', { name: 'The open issues', exact: true });
      await expect(table.getByRole('columnheader', { name: 'Issue', exact: true })).toBeVisible();
      await expect(
        table.getByRole('columnheader', { name: 'Severity', exact: true }),
      ).toBeVisible();
      await expect(
        table.getByRole('columnheader', { name: 'Location', exact: true }),
      ).toBeVisible();
      await expect(table).toContainText('R3-1');
      await expect(table).toContainText('src/demo.ts:5');
      await expect(screen).toContainText('Failing criteria');
      await expect(screen.getByRole('group', { name: 'Your options' })).toBeVisible();
      await expect(screen.getByRole('radio')).toHaveCount(3);
      await expect(screen.getByRole('radio', { name: /Ask for changes/ })).toBeChecked();
      await shot(app, page, 'builds-page-round-limit');
      await screen.getByRole('radio', { name: /Not yet/ }).check();
      await screen.getByRole('button', { name: 'Confirm', exact: true }).click();
      // Not yet changes nothing and keeps the page: the screen and the page are still there.
      await expect(buildsPage(page)).toBeVisible();
      await expect(screen).toBeVisible();
    } finally {
      await app.close();
    }
  });
});
