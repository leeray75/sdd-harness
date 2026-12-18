import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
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

// The whole feature by clicks only (p6-next-feature-and-walk, AC7, Design §7): New feature, the one typed idea, the question
// cards answered by clicks, Approve plan, Approve spec, Start build, Approve and push, Mark as done, Open pull request (the
// opened URL is recorded, not opened in a browser), and Start next feature with the carried card and the carry line in the
// new session. The model is the local fake server, scripted by the queue. The project is a temp git repository on the
// feature branch, with a local bare origin. The captures of the five moments go to test-results/full-walk/ at 1440 by 900.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '6b4f5c7d-8e90-4b12-9c2d-3e4f5a6b7c8d';
const FEATURE = 'build-demo';
const BRANCH = `feature/${FEATURE}`;
const REPO = 'acme/walk-demo';
const SHOTS = join(root, 'test-results', 'full-walk');
const IDEA = 'Show the review of a finished build.';
const LONG = { timeout: 30_000 };
const CARRIED = `Carried from ${FEATURE}`;

/** The queue of the walk, in the order the app asks for it: two question cards, the plan, the spec and its tasks, the
 *  planner's closing reply, and the clean build (the writer's steps and the reviewer's pass). */
const WALK_QUEUE = [
  { file: 'ask-choice.sse' },
  { file: 'walk-ask.sse' },
  { file: 'walk-plan.sse' },
  { file: 'planned.sse' },
  { file: 'walk-spec.sse' },
  { file: 'walk-tasks.sse' },
  { file: 'planned.sse' },
  { file: 'build-tick.sse' },
  { file: 'review-code.sse' },
  { file: 'review-changes.sse' },
  { file: 'build-report.sse' },
  { file: 'review-pass.sse' },
];

interface Fixture {
  base: string;
  userData: string;
  alpha: string;
  origin: string;
  cleanup(): void;
}

/** Runs git in a test folder and returns its stdout. Test setup and checks only; the app runs its own git. */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}

/** A temp app-data folder, and a project folder on the feature branch with a bare origin and a GitHub repository set. */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-full-walk-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  const origin = join(base, 'origin.git');
  const hooks = join(base, 'no-hooks');
  for (const folder of [userData, alpha, hooks]) mkdirSync(folder, { recursive: true });
  git(base, ['init', '-q', '--bare', '-b', 'main', origin]);
  git(alpha, ['init', '-q', '-b', 'main']);
  git(alpha, ['config', 'user.name', 'Test User']);
  git(alpha, ['config', 'user.email', 'test@example.com']);
  git(alpha, ['config', 'commit.gpgsign', 'false']);
  git(alpha, ['config', 'core.autocrlf', 'false']);
  git(alpha, ['config', 'core.hooksPath', hooks]);
  writeFileSync(join(alpha, 'README.md'), 'readme\n');
  git(alpha, ['add', 'README.md']);
  git(alpha, ['commit', '-q', '-m', 'init']);
  git(alpha, ['remote', 'add', 'origin', origin]);
  git(alpha, ['push', '-q', '--set-upstream', 'origin', 'main']);
  git(alpha, ['checkout', '-q', '-b', BRANCH]);
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [
      {
        id: ALPHA_ID,
        name: 'Alpha',
        environment: { kind: 'local' },
        root: alpha,
        rules,
        tracker: { repo: REPO },
      },
    ],
  };
  writeFileSync(join(userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
  return {
    base,
    userData,
    alpha,
    origin,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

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

/** The review result card, drawn under the latest "Build finished" line. */
function reviewCard(page: Page) {
  return page.getByRole('region', { name: 'Review result' });
}

/**
 * The walk's keyboard input. The message box gets the one typed idea through this helper, and the walk counts the calls:
 * a second typed text would be a failure of the clicks-only rule (AC7).
 */
const typing = { calls: 0 };

async function typeIntoMessageBox(page: Page, text: string): Promise<void> {
  typing.calls += 1;
  await message(page).fill(text);
  await message(page).press('Enter');
}

/** A screenshot of the window at 1440 by 900, for the design comparison (AC9). */
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/**
 * Replaces shell.openExternal in the main process, so the URL is recorded and no browser opens (the pull request call,
 * D61). The list is read back with openedUrls.
 */
async function recordOpenedUrls(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const opened: string[] = [];
    (globalThis as unknown as { __opened: string[] }).__opened = opened;
    shell.openExternal = async (url: string) => {
      opened.push(url);
    };
  });
}

async function openedUrls(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => (globalThis as unknown as { __opened?: string[] }).__opened ?? []);
}

/** The pilot record's events, read from the app-data file (p9-pilot-metrics, AC4). */
function pilotEvents(userData: string): Array<Record<string, unknown>> {
  const file = join(userData, 'pilot-metrics.json');
  const record = JSON.parse(readFileSync(file, 'utf8')) as {
    events: Array<Record<string, unknown>>;
  };
  return record.events;
}

/** The session file of the new chat that holds the carry line, read after the start (AC5, AC7). */
function sessionWithCarry(userData: string): string[] | null {
  const folder = join(userData, 'sessions', ALPHA_ID);
  for (const name of readdirSync(folder)) {
    const lines = readFileSync(join(folder, name), 'utf8').trim().split('\n');
    if (lines.length > 1 && lines[1]?.includes('"kind":"carry"')) return lines;
  }
  return null;
}

test.describe('the whole feature by clicks, from New feature to Start next feature', () => {
  let server: FakeSseServer;
  let fixture: Fixture;

  test.beforeEach(async () => {
    fixture = makeFixture();
    server = await startFakeSseServer({ file: 'hello.sse' });
  });

  test.afterEach(async () => {
    await server.close();
    fixture.cleanup();
  });

  test('New feature to Start next feature with clicks only, and the captures of the five moments', async () => {
    server.enqueue(...WALK_QUEUE);
    typing.calls = 0;
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await recordOpenedUrls(app);

      // 1 and 2: New feature, then Describe an idea (the one typed text).
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await page.getByRole('button', { name: /Describe an idea/ }).click();
      await typeIntoMessageBox(page, IDEA);

      // 3: the question cards are answered by clicks.
      const first = page.locator('fieldset.question-card', { hasText: 'Which path?' });
      await expect(first).toBeVisible(LONG);
      await first.locator('.question-card__option', { hasText: 'Detailed' }).click();
      const second = page.locator('fieldset.question-card', { hasText: 'Which item?' });
      await expect(second).toBeVisible(LONG);
      await second.locator('.question-card__option', { hasText: 'Alpha' }).click();

      // 4: Approve plan; the planner then writes the spec and its tasks.
      await expect(page.getByText(`Wrote docs/specs/${FEATURE}/PLAN.md`)).toBeVisible(LONG);
      await nextBar(page).getByRole('button', { name: 'Approve plan', exact: true }).click(LONG);
      await expect(
        nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }),
      ).toBeVisible(LONG);
      // The capture of the spec awaiting approval (Main, Design §7).
      await shot(app, page, 'main');

      // 5: Approve spec, then 6: Start build.
      await nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }).click();
      await expect(
        nextBar(page).getByRole('button', { name: 'Start build', exact: true }),
      ).toBeVisible(LONG);
      await shot(app, page, 'flow3-approved');
      await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();
      await expect(page.locator('.receipt--blue', { hasText: 'Started the build' })).toBeVisible(
        LONG,
      );
      await shot(app, page, 'flow4-building');

      // 7: wait for the review card, the build's done state.
      await expect(reviewCard(page)).toBeVisible(LONG);
      await expect(
        nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }),
      ).toBeVisible(LONG);
      await shot(app, page, 'flow5-done');

      // 8: Approve and push, then 9: Mark as done.
      await nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }).click();
      await nextBar(page).getByRole('button', { name: 'Mark as done', exact: true }).click(LONG);
      const shipped = page.getByRole('region', { name: `${FEATURE} shipped` });
      await expect(shipped).toBeVisible(LONG);
      await expect(nextBar(page)).toHaveClass(/next-bar--green/, LONG);
      await shot(app, page, 'flow6-closed');

      // The first feature marked done on this computer asks the one-time question on its shipped card (p9-pilot-metrics,
      // AC4). Yes closes it, and the pilot record holds the done event and the answer once.
      const firstShip = shipped.getByRole('group', {
        name: 'Did you need help or the docs to ship this?',
        exact: true,
      });
      await expect(firstShip).toBeVisible(LONG);
      await firstShip.getByRole('button', { name: 'Yes', exact: true }).click();
      await expect(firstShip).toBeHidden(LONG);
      await expect
        .poll(
          () => pilotEvents(fixture.userData).filter((e) => e['kind'] === 'first-ship').length,
          LONG,
        )
        .toBe(1);
      const pilot = pilotEvents(fixture.userData);
      expect(pilot.filter((e) => e['kind'] === 'done')).toHaveLength(1);
      expect(pilot.find((e) => e['kind'] === 'first-ship')).toMatchObject({ answer: 'yes' });

      // 10: Open pull request; the recorded URL ends with the pushed branch's page.
      await nextBar(page).getByRole('button', { name: 'Open pull request', exact: true }).click();
      await expect(
        page.getByRole('status').filter({ hasText: 'Opened in your browser' }),
      ).toBeVisible(LONG);
      const opened = await openedUrls(app);
      expect(opened).toHaveLength(1);
      expect(opened[0]).toMatch(new RegExp(`/pull/new/feature/${FEATURE}$`));
      expect(opened[0]).toBe(`https://github.com/${REPO}/pull/new/${BRANCH}`);

      // 11: Start next feature shows the carried card on the New feature screen.
      await nextBar(page).getByRole('button', { name: 'Start next feature', exact: true }).click();
      const carried = page.getByRole('region', { name: CARRIED });
      await expect(carried).toBeVisible(LONG);
      await expect(carried).toContainText(`${FEATURE} shipped.`);
      // The start is by the file card: "I already have a spec", the README, then Start planning.
      await page.getByRole('button', { name: /I already have a spec/ }).click();
      await page.getByRole('radio', { name: 'README.md', exact: true }).check();
      await page.getByRole('button', { name: 'Start planning', exact: true }).click();
      // The new session holds the carry line right after its header (AC2).
      await expect.poll(() => sessionWithCarry(fixture.userData), LONG).not.toBeNull();
      const lines = sessionWithCarry(fixture.userData) ?? [];
      expect(JSON.parse(lines[1] ?? '{}')).toMatchObject({ kind: 'carry', from: FEATURE });
      await expect(page.getByRole('region', { name: CARRIED })).toBeVisible(LONG);

      // The keyboard rule: the message box received one typed text, the idea.
      expect(typing.calls).toBe(1);
    } finally {
      await app.close();
    }
  });
});
