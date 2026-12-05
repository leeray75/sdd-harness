import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { startFakeGithubServer, type FakeGithubServer } from '../support/fake-github-server';
import { startFakeSseServer, type FakeSseServer } from '../support/fake-sse-server';
import { TRACKER_TEXTS } from '../../src/shared/tracker';

// The New feature start flow in the built app (p5-new-feature-flow, D55, Design §9). The GitHub API is the local fake
// server, reached through HARNESS_GITHUB_API_URL, and the planner's model is the local fake SSE server: no test reaches
// the real GitHub API or a real model. The secret store runs on Playwright's mock keychain with the weak-backend
// override, as the tracker e2e does. The screenshots of the 1440×900 window go to test-results/new-feature-flow/.

const root = join(__dirname, '..', '..');
const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
const SWITCHES = ['--use-mock-keychain', '--password-store=basic'];
const SHOTS = join(root, 'test-results', 'new-feature-flow');
const ISSUES = '/repos/acme/widgets/issues';
const ISSUE_7 = '/repos/acme/widgets/issues/7';
const DIALOG_NAME = 'Connect GitHub Issues';
const HELLO = 'Hello there.';

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

interface FixtureOptions {
  /** Seeds docs/specs/x/SPECS.md with `ticket: #9`, so issue 9 is hidden from the picker. */
  spec?: boolean;
  /** Seeds docs/idea.md in the project. */
  file?: boolean;
}

/** A temp app-data folder and a local project folder, with the one project Alpha seeded in the store (D46). */
function makeFixture(options: FixtureOptions = {}): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-start-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  for (const folder of [userData, alpha]) mkdirSync(folder, { recursive: true });
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [{ id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules }],
  };
  writeFileSync(join(userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
  if (options.spec === true) {
    mkdirSync(join(alpha, 'docs', 'specs', 'x'), { recursive: true });
    writeFileSync(
      join(alpha, 'docs', 'specs', 'x', 'SPECS.md'),
      '---\nstatus: draft\nticket: #9\n---\n\n# x\n',
      'utf8',
    );
  }
  if (options.file === true) {
    mkdirSync(join(alpha, 'docs'), { recursive: true });
    writeFileSync(join(alpha, 'docs', 'idea.md'), '# Idea\n\nA timer.\n', 'utf8');
  }
  return { userData, alpha, cleanup: () => rmSync(base, { recursive: true, force: true }) };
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

function message(page: Page) {
  return page.getByRole('textbox', { name: 'Message' });
}

/** Opens the New feature item, which shows the start screen. */
async function openNewFeature(page: Page): Promise<void> {
  await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'What are we building?' })).toBeVisible();
}

/** The main window's tracker calls, typed by hand: the e2e suite has no DOM library. */
interface StartLike {
  harness: {
    tracker: {
      saveToken(token: string): Promise<unknown>;
      setRepo(project: string, repo: string | null): Promise<unknown>;
    };
  };
}

/** Saves a token and sets Alpha's repository to acme/widgets, through the window's bridge. */
async function connectGithub(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const tracker = (globalThis as unknown as StartLike).harness.tracker;
    await tracker.saveToken('good-token');
  });
  await page.evaluate(async (id) => {
    const tracker = (globalThis as unknown as StartLike).harness.tracker;
    await tracker.setRepo(id, 'acme/widgets');
  }, ALPHA_ID);
}

/** The body of the fake model server's last request, as JSON text. */
function lastBody(server: FakeSseServer): string {
  const last = server.requests[server.requests.length - 1];
  return JSON.stringify(last?.body ?? null);
}

/** Text as it appears inside a JSON string (quotes and backslashes escaped), without the outer quotes. */
function inJson(text: string): string {
  return JSON.stringify(text).slice(1, -1);
}

/** A screenshot of the window at 1440×900, for the design comparison (not a pass or fail on its own). */
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/** One open issue of the fake list, as GitHub sends it. */
function issue(number: number, title: string, updated: string) {
  return { number, title, labels: [], updated_at: updated };
}

test.describe('the New feature start flow with the fake servers', () => {
  let github: FakeGithubServer;
  let server: FakeSseServer;
  let fixture: Fixture;

  test.beforeEach(async () => {
    github = await startFakeGithubServer();
    server = await startFakeSseServer({ file: 'hello.sse' });
  });

  test.afterEach(async () => {
    await server.close();
    await github.close();
    fixture.cleanup();
  });

  test('1: a ticket lists the open issues without a spec, searches, starts the planner on the pick, and shows the reply', async () => {
    fixture = makeFixture({ spec: true });
    server.enqueue({ file: 'read-ticket.sse' }, { file: 'hello.sse' });
    github.route('/user', { json: { login: 'octo-cat' } });
    github.route(ISSUES, {
      json: [
        issue(7, 'Login page', '2026-12-03T00:00:00Z'),
        issue(8, 'Search box', '2026-12-02T00:00:00Z'),
        issue(9, 'Export CSV', '2026-12-01T00:00:00Z'),
      ],
    });
    github.route(ISSUE_7, {
      json: {
        title: 'Login page',
        body: 'Steps to reproduce the failure.',
        state: 'open',
        labels: [],
        html_url: 'https://github.com/acme/widgets/issues/7',
      },
    });
    const app = await launchApp(fixture.userData, github.url, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await connectGithub(page);
      await openNewFeature(page);
      await expect(page.locator('.start__chips')).toContainText('GitHub connected · acme/widgets');
      await expect(page.locator('.start__chips')).toContainText('Model ready');
      await shot(app, page, 'cards');

      await page.getByRole('button', { name: /Start from a ticket/ }).click();
      const list = page.getByRole('radiogroup', { name: 'Your open issues' });
      await expect(list).toContainText('#7 Login page');
      await expect(list).toContainText('#8 Search box');
      await expect(list).not.toContainText('Export CSV');

      const search = page.getByRole('searchbox', { name: 'Search your issues' });
      await search.fill('search');
      await expect(list.getByRole('radio')).toHaveCount(1);
      await search.fill('');
      await expect(list.getByRole('radio')).toHaveCount(2);

      await list.getByLabel(/#7 Login page/).check();
      await page.getByRole('button', { name: 'Use this ticket', exact: true }).click();
      await expect(page.locator('.receipt', { hasText: 'Picked #7 · Login page' })).toBeVisible();
      await expect(page.locator('.chat-msg--assistant', { hasText: HELLO })).toBeVisible();
      await expect
        .poll(() => lastBody(server))
        .toContain(inJson('Plan a new feature from GitHub issue #7'));
      expect(github.requests.some((request) => request.path === ISSUE_7)).toBe(true);
      await shot(app, page, 'after-pick');
    } finally {
      await app.close();
    }
  });

  test('2: without a token the ticket card reads Connect GitHub and opens the dialog', async () => {
    fixture = makeFixture();
    const app = await launchApp(fixture.userData, github.url, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await openNewFeature(page);
      const card = page.getByRole('button', { name: /Start from a ticket/ });
      await expect(card).toContainText('Connect GitHub');
      await expect(page.locator('.start__chips')).toContainText('GitHub not connected');
      await card.click();
      await expect(page.getByRole('dialog', { name: DIALOG_NAME, exact: true })).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('3: I already have a spec, pasted text, starts a chat with the receipt, the bubble and a reply', async () => {
    fixture = makeFixture();
    const app = await launchApp(fixture.userData, github.url, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await openNewFeature(page);
      await page.getByRole('button', { name: /I already have a spec/ }).click();
      await page.getByRole('radio', { name: 'Paste text' }).check();
      await page.getByRole('textbox', { name: 'The spec text' }).fill('The spec\nline two');
      await page.getByRole('button', { name: 'Start planning', exact: true }).click();
      await expect(page.locator('.receipt', { hasText: 'Pasted a spec' })).toBeVisible();
      await expect(page.locator('.chat-msg--user', { hasText: 'line two' })).toBeVisible();
      await expect(page.locator('.chat-msg--assistant', { hasText: HELLO })).toBeVisible();
      await expect
        .poll(() => lastBody(server))
        .toContain(
          inJson(
            'Import the spec below. Check it for gaps only, and ask about each gap with choices.',
          ),
        );
    } finally {
      await app.close();
    }
  });

  test('4: I already have a spec, a project file, starts with the file receipt and the file prompt', async () => {
    fixture = makeFixture({ file: true });
    const app = await launchApp(fixture.userData, github.url, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await openNewFeature(page);
      await page.getByRole('button', { name: /I already have a spec/ }).click();
      await page.getByRole('radio', { name: 'docs/idea.md' }).check();
      await page.getByRole('button', { name: 'Start planning', exact: true }).click();
      await expect(page.locator('.receipt', { hasText: 'Imported docs/idea.md' })).toBeVisible();
      await expect(page.locator('.chat-msg--assistant', { hasText: HELLO })).toBeVisible();
      await expect
        .poll(() => lastBody(server))
        .toContain(inJson('Import the spec in docs/idea.md. Read it with read_file'));
    } finally {
      await app.close();
    }
  });

  test('5: Describe an idea focuses the message box, and a typed send starts the chat as before', async () => {
    fixture = makeFixture();
    const app = await launchApp(fixture.userData, github.url, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await openNewFeature(page);
      await page.getByRole('button', { name: /Describe an idea/ }).click();
      await expect(message(page)).toBeFocused();
      await message(page).fill('Build a timer');
      await message(page).press('Enter');
      await expect(page.locator('.chat-msg--user', { hasText: 'Build a timer' })).toBeVisible();
      await expect(page.locator('.chat-msg--assistant', { hasText: HELLO })).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('6: with no model, all three cards are disabled with No model connected', async () => {
    fixture = makeFixture();
    const app = await launchApp(fixture.userData, github.url);
    try {
      const page = await openWorkspace(app);
      await openNewFeature(page);
      for (const name of [/Start from a ticket/, /I already have a spec/, /Describe an idea/]) {
        await expect(page.getByRole('button', { name })).toBeDisabled();
      }
      const reasons = page.locator('.start-card__reason');
      await expect(reasons).toHaveCount(3);
      await expect(reasons.first()).toHaveText('No model connected');
      await expect(page.locator('.start__chips')).toContainText('No model connected');
    } finally {
      await app.close();
    }
  });

  test('8: after a bad token is fixed in the dialog, closing it replaces the alert with the list', async () => {
    fixture = makeFixture();
    github.route('/user', { json: { login: 'octo-cat' } });
    github.route(ISSUES, { status: 401 });
    const app = await launchApp(fixture.userData, github.url, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await connectGithub(page);
      await openNewFeature(page);
      await page.getByRole('button', { name: /Start from a ticket/ }).click();
      await expect(page.getByRole('alert')).toContainText(TRACKER_TEXTS.badToken);
      github.route(ISSUES, {
        json: [issue(7, 'Login page', '2026-12-03T00:00:00Z')],
      });
      await page.getByRole('button', { name: 'Connect GitHub', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: DIALOG_NAME, exact: true });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Connect GitHub', exact: true })).toHaveCount(
        0,
      );
      await expect(page.getByRole('radiogroup', { name: 'Your open issues' })).toContainText(
        '#7 Login page',
      );
    } finally {
      await app.close();
    }
  });

  test('7: a 401 from GitHub shows the bad-token text and Connect GitHub; Escape goes back to the card', async () => {
    fixture = makeFixture();
    github.route('/user', { json: { login: 'octo-cat' } });
    github.route(ISSUES, { status: 401 });
    const app = await launchApp(fixture.userData, github.url, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await connectGithub(page);
      await openNewFeature(page);
      await page.getByRole('button', { name: /Start from a ticket/ }).click();
      await expect(page.getByRole('alert')).toContainText(TRACKER_TEXTS.badToken);
      await expect(page.getByRole('button', { name: 'Connect GitHub', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Back', exact: true }).focus();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: /Start from a ticket/ })).toBeFocused();
    } finally {
      await app.close();
    }
  });
});
