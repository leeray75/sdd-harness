import {
  existsSync,
  mkdirSync,
  mkdtempSync,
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
  type Locator,
  type Page,
} from '@playwright/test';
import { startFakeGithubServer, type FakeGithubServer } from '../support/fake-github-server';
import { startFakeSseServer, type FakeSseServer } from '../support/fake-sse-server';
import { TRACKER_TEXTS } from '../../src/shared/tracker';

// The GitHub Issues tracker in the built app (p5-tracker-read, D54). Five scenarios of Design §9. The GitHub API is
// the local fake server, reached through HARNESS_GITHUB_API_URL, and the planner's model is the local fake SSE
// server: no test reaches the real GitHub API or a real model. The secret store runs on Playwright's mock keychain
// with the weak-backend override, as the spike e2e does, so a token can be saved on every runner.

const root = join(__dirname, '..', '..');
const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
const SWITCHES = ['--use-mock-keychain', '--password-store=basic'];
const SHOTS = join(root, 'test-results', 'tracker');
const ISSUES = '/repos/acme/widgets/issues';
const ISSUE_7 = '/repos/acme/widgets/issues/7';
const DIALOG_NAME = 'Connect GitHub Issues';

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

/** A temp app-data folder and a plain local folder. With `withAlpha`, the one project Alpha is seeded (D46). */
function makeFixture(withAlpha = true): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-tracker-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  for (const folder of [userData, alpha]) mkdirSync(folder, { recursive: true });
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const projects = withAlpha
    ? [{ id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules }]
    : [];
  writeFileSync(
    join(userData, 'projects.json'),
    `${JSON.stringify({ version: 1, projects }, null, 2)}\n`,
  );
  return { userData, alpha, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/** The entry names of the secret store file, or none when the file does not exist. Values are never read. */
function storedSecretNames(userData: string): string[] {
  const file = join(userData, 'secrets.json');
  if (!existsSync(file)) return [];
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as { entries: Record<string, string> };
  return Object.keys(parsed.entries);
}

/** The fake model server's variables: the vllm preset at the fake address, with the fake model name. */
function fakeModelEnv(url: string): Record<string, string> {
  return { HARNESS_SPIKE_PRESET: 'vllm', HARNESS_SPIKE_BASE_URL: url, HARNESS_SPIKE_MODEL: 'fake' };
}

async function launchApp(
  userData: string,
  githubUrl: string,
  extra: Record<string, string> = {},
): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values must not change the run: the spike variables, the data folder, the GitHub address
    // and the weak-backend override.
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key.startsWith('HARNESS_SPIKE_') || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_GITHUB_API_URL' || key === 'HARNESS_ALLOW_WEAK_SECRETS') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  env['HARNESS_GITHUB_API_URL'] = githubUrl;
  env['HARNESS_ALLOW_WEAK_SECRETS'] = '1';
  Object.assign(env, extra);
  return electron.launch({ args: [...SWITCHES, root], cwd: root, env });
}

async function openPage(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return page;
}

/** The main window's tracker calls, from the page (typed by hand: the e2e suite has no DOM library). */
interface TrackerLike {
  harness: {
    tracker: {
      saveToken(token: string): Promise<unknown>;
      setRepo(project: string, repo: string | null): Promise<unknown>;
      listIssues(project: string): Promise<unknown>;
    };
  };
}

/** Opens Tracker… from Alpha's card menu on the Projects screen. */
async function openTrackerFromMenu(page: Page) {
  await page.getByRole('button', { name: 'More actions for Alpha', exact: true }).click();
  await page.getByRole('button', { name: 'Tracker…', exact: true }).click();
  return page.getByRole('dialog', { name: DIALOG_NAME, exact: true });
}

/** Types a token into the dialog's token field and presses Save token. */
async function saveTokenIn(dialog: Locator, token: string): Promise<void> {
  await dialog.getByLabel('GitHub token', { exact: true }).fill(token);
  await dialog.getByRole('button', { name: 'Save token', exact: true }).click();
}

/** A screenshot of the window at 1440×900, for the design comparison. */
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/** The Workspace, opened from the rail. */
async function openWorkspace(page: Page): Promise<void> {
  const rail = page.getByRole('navigation', { name: 'Main' });
  await rail.getByRole('button', { name: 'Workspace', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Features' })).toBeVisible();
}

/** The wizard from the empty state, on the Where step (as add-project.spec does). */
async function openWizard(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: 'No projects yet', exact: true })).toBeVisible();
  await page
    .locator('.projects__empty')
    .getByRole('button', { name: 'Add project', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Add a project', exact: true })).toBeVisible();
}

/** Text as it appears inside a JSON string (quotes and backslashes escaped), without the outer quotes. */
function inJson(text: string): string {
  return JSON.stringify(text).slice(1, -1);
}

test.describe('the GitHub Issues tracker with the fake GitHub and model servers', () => {
  let github: FakeGithubServer;
  let fixture: Fixture;

  test.beforeEach(async () => {
    github = await startFakeGithubServer();
    fixture = makeFixture();
  });

  test.afterEach(async () => {
    await github.close();
    fixture.cleanup();
  });

  test('Tracker… refuses a bad token and stores nothing, keeps a good one, and sets the repository', async () => {
    github.route('/user', { status: 401 });
    const app = await launchApp(fixture.userData, github.url);
    try {
      const page = await openPage(app);
      const dialog = await openTrackerFromMenu(page);
      await expect(dialog).toBeVisible();

      await saveTokenIn(dialog, 'bad-token');
      await expect(dialog.getByRole('alert')).toHaveText(TRACKER_TEXTS.badToken);
      expect(storedSecretNames(fixture.userData)).not.toContain('github');

      github.route('/user', { json: { login: 'octo-cat' } });
      await saveTokenIn(dialog, 'good-token');
      await expect(dialog.getByText('Connected as octo-cat', { exact: true })).toBeVisible();
      expect(storedSecretNames(fixture.userData)).toContain('github');

      await dialog.getByLabel('Repository (owner/name)', { exact: true }).fill('acme/widgets');
      await dialog.getByRole('button', { name: 'Save repository', exact: true }).click();
      await expect(dialog.getByText('Set for this project', { exact: true })).toBeVisible();
      const saved = JSON.parse(readFileSync(join(fixture.userData, 'projects.json'), 'utf8')) as {
        version: number;
        projects: { tracker?: { repo: string } }[];
      };
      expect(saved.version).toBe(1);
      expect(saved.projects[0]?.tracker).toEqual({ repo: 'acme/widgets' });

      await shot(app, page, 'tracker-dialog');
      // The focus ring: the repository field, focused, for the design comparison.
      await dialog.getByLabel('Repository (owner/name)', { exact: true }).focus();
      await shot(app, page, 'tracker-dialog-focus');
    } finally {
      await app.close();
    }
  });

  test('listIssues from the main window returns the open issues assigned to the login, with no pull requests', async () => {
    github.route('/user', { json: { login: 'octo-cat' } });
    github.route(ISSUES, {
      json: [
        {
          number: 12,
          title: 'Newest',
          labels: [{ name: 'bug' }],
          updated_at: '2026-12-02T00:00:00Z',
        },
        {
          number: 9,
          title: 'A pull',
          labels: [],
          updated_at: '2026-12-01T00:00:00Z',
          pull_request: {},
        },
        { number: 4, title: 'Older', labels: [], updated_at: '2026-11-30T00:00:00Z' },
      ],
    });
    const app = await launchApp(fixture.userData, github.url);
    try {
      const page = await openPage(app);
      await page.evaluate(async (token) => {
        const tracker = (globalThis as unknown as TrackerLike).harness.tracker;
        await tracker.saveToken(token);
      }, 'good-token');
      await page.evaluate(async (id) => {
        const tracker = (globalThis as unknown as TrackerLike).harness.tracker;
        await tracker.setRepo(id, 'acme/widgets');
      }, ALPHA_ID);
      const listed = await page.evaluate(async (id) => {
        const tracker = (globalThis as unknown as TrackerLike).harness.tracker;
        return tracker.listIssues(id);
      }, ALPHA_ID);
      expect(listed).toEqual({
        ok: true,
        value: [
          { number: 12, title: 'Newest', labels: ['bug'], updatedAt: '2026-12-02T00:00:00Z' },
          { number: 4, title: 'Older', labels: [], updatedAt: '2026-11-30T00:00:00Z' },
        ],
      });
      const last = github.requests[github.requests.length - 1];
      expect(last?.query).toContain('assignee=octo-cat');
      expect(last?.hasAuthorization).toBe(true);
    } finally {
      await app.close();
    }
  });

  test('the planner reads #7 from the project repository, and the model gets the framed issue', async () => {
    const model: FakeSseServer = await startFakeSseServer({ file: 'hello.sse' });
    model.enqueue({ file: 'read-ticket.sse' }, { file: 'hello.sse' });
    github.route('/user', { json: { login: 'octo-cat' } });
    github.route(ISSUE_7, {
      json: {
        title: 'Fix the login',
        body: 'Steps to reproduce the failure.',
        state: 'open',
        labels: [{ name: 'bug' }],
        html_url: 'https://github.com/acme/widgets/issues/7',
      },
    });
    const app = await launchApp(fixture.userData, github.url, fakeModelEnv(model.url));
    try {
      const page = await openPage(app);
      await page.evaluate(async () => {
        const tracker = (globalThis as unknown as TrackerLike).harness.tracker;
        await tracker.saveToken('good-token');
      });
      await page.evaluate(async (id) => {
        const tracker = (globalThis as unknown as TrackerLike).harness.tracker;
        await tracker.setRepo(id, 'acme/widgets');
      }, ALPHA_ID);

      await openWorkspace(page);
      await page
        .getByRole('complementary', { name: 'Features' })
        .getByRole('button', { name: 'New feature', exact: true })
        .click();
      await page
        .getByRole('textbox', { name: 'Message' })
        .fill('Plan the login fix from ticket #7');
      await page.getByRole('textbox', { name: 'Message' }).press('Enter');

      await expect.poll(() => model.requests.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
      const sent = JSON.stringify(model.requests[1]?.body ?? null);
      expect(sent).toContain(inJson('Title: Fix the login'));
      expect(sent).toContain(inJson('State: open'));
      expect(sent).toContain(inJson('Labels: bug'));
      expect(sent).toContain(inJson('URL: https://github.com/acme/widgets/issues/7'));
      expect(sent).toContain(inJson('Steps to reproduce the failure.'));
      expect(sent).toContain(inJson('BEGIN UNTRUSTED TICKET DATA'));
    } finally {
      await app.close();
      await model.close();
    }
  });

  test('Remove shows its notice first, then the token is gone and the list answers no token', async () => {
    github.route('/user', { json: { login: 'octo-cat' } });
    const app = await launchApp(fixture.userData, github.url);
    try {
      const page = await openPage(app);
      const dialog = await openTrackerFromMenu(page);
      await saveTokenIn(dialog, 'good-token');
      await expect(dialog.getByText('Connected as octo-cat', { exact: true })).toBeVisible();

      await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
      await expect(dialog.getByText(TRACKER_TEXTS.removeNotice, { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Remove token', exact: true }).click();
      await expect(dialog.getByLabel('GitHub token', { exact: true })).toBeVisible();
      expect(storedSecretNames(fixture.userData)).not.toContain('github');

      const listed = await page.evaluate(async (id) => {
        const tracker = (globalThis as unknown as TrackerLike).harness.tracker;
        return tracker.listIssues(id);
      }, ALPHA_ID);
      expect(listed).toEqual({ ok: false, reason: TRACKER_TEXTS.noToken });
    } finally {
      await app.close();
    }
  });

  test('the wizard Connect tracker opens the dialog in token-only mode, and Escape closes it', async () => {
    fixture.cleanup();
    fixture = makeFixture(false);
    github.route('/user', { json: { login: 'octo-cat' } });
    const app = await launchApp(fixture.userData, github.url);
    try {
      const page = await openPage(app);
      await openWizard(page);
      await page.locator('input[type="radio"][value="local"]').check();
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await page.locator('#add-folder-input').fill(fixture.alpha);

      await page
        .getByRole('button', { name: 'Connect tracker', exact: true })
        .click({ timeout: 15_000 });
      const dialog = page.getByRole('dialog', { name: DIALOG_NAME, exact: true });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByLabel('GitHub token', { exact: true })).toBeVisible();
      await expect(dialog.getByLabel('Repository (owner/name)', { exact: true })).toHaveCount(0);

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    } finally {
      await app.close();
    }
  });
});
