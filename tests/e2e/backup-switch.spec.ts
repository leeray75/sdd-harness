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
import { startFakeSseServer, type FakeSseServer } from '../support/fake-sse-server';

// The switch to the backup model in the built app (p8-backup-switch-over, AC8, D68). Two fake model servers run on
// 127.0.0.1, one for the planner's main model and one for its backup, and both are closed in `finally`. The app runs
// without the dev spike variables, so the planner has only the models assigned here. No other host is reached.
//
//   1. The main server fails: the reply arrives from the backup, the chat shows the switch line, the Models button is red
//      and opens Models and agents. Then the main server works again: the next reply comes from it, and the red is gone.
//   2. The main server breaks off half way: the reply shows no text from the broken part.

const root = join(__dirname, '..', '..');
const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b8d';
const MAIN_ID = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e5f';
const BACKUP_ID = '8d2e3f40-5b6c-4d7e-9f80-0a1b2c3d4e60';

interface Fixture {
  userData: string;
  cleanup(): void;
}

/** A temp app-data folder with one local project (Use my defaults) and the planner's main model and backup saved. */
function makeFixture(mainUrl: string, backupUrl: string): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-switch-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  for (const folder of [userData, alpha]) mkdirSync(folder, { recursive: true });
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  writeFileSync(
    join(userData, 'projects.json'),
    `${JSON.stringify(
      {
        version: 1,
        projects: [
          { id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules },
        ],
      },
      null,
      2,
    )}\n`,
  );
  const server = (id: string, name: string, address: string) => ({
    id,
    kind: 'server',
    name,
    preset: 'vllm',
    format: 'openai',
    address,
    headers: {},
    private: false,
    hasKey: false,
    lastCheck: null,
  });
  writeFileSync(
    join(userData, 'models.json'),
    `${JSON.stringify(
      {
        version: 1,
        providers: [
          server(MAIN_ID, 'Main box', mainUrl),
          server(BACKUP_ID, 'Backup box', backupUrl),
        ],
        assignments: {
          planner: {
            model: { provider: MAIN_ID, model: 'main-m' },
            backup: { provider: BACKUP_ID, model: 'bak-m' },
          },
        },
      },
      null,
      2,
    )}\n`,
  );
  return { userData, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/** Starts the built app on the fixture, with no dev spike variables: only the saved assignments give a model. */
async function launchApp(userData: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key.startsWith('HARNESS_SPIKE_') || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_AGENT_SPIKE') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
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

const message = (page: Page) => page.getByRole('textbox', { name: 'Message' });
const modelsButton = (page: Page) => page.getByRole('button', { name: /^Models: / });

async function send(page: Page, text: string): Promise<void> {
  await message(page).fill(text);
  await message(page).press('Enter');
  await expect(page.locator('.chat-msg--user', { hasText: text })).toBeVisible();
}

test.describe('the planner switches to its backup model', () => {
  let main: FakeSseServer | null = null;
  let backup: FakeSseServer | null = null;
  let fixture: Fixture | null = null;

  test.beforeEach(async () => {
    main = await startFakeSseServer({ file: 'hello.sse' });
    backup = await startFakeSseServer({ file: 'hello.sse' });
  });

  test.afterEach(async () => {
    if (main !== null) await main.close();
    if (backup !== null) await backup.close();
    main = null;
    backup = null;
    fixture?.cleanup();
    fixture = null;
  });

  test('a failing main model hands the reply to the backup, the Models button turns red, and it clears when the main works again', async () => {
    test.setTimeout(90_000);
    if (main === null || backup === null) throw new Error('the fake servers did not start');
    // The main server answers 503 to every request, so the reply is retried once and then switched.
    main.enqueue({ status: 503 }, { status: 503 });
    fixture = makeFixture(main.url, backup.url);
    const app = await launchApp(fixture.userData);
    try {
      const page = await openWorkspace(app);
      await page
        .getByRole('complementary', { name: 'Features' })
        .getByRole('button', { name: 'New feature', exact: true })
        .click();
      await expect(message(page)).toBeEnabled();
      await expect(modelsButton(page)).toHaveText('Models: main-m');

      await send(page, 'Say hello.');
      // The reply arrives from the backup after the main model's retry.
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Hello there.' }),
      ).toBeVisible({ timeout: 30_000 });
      expect(main.requests.filter((request) => request.method === 'POST')).toHaveLength(2);
      expect(backup.requests.filter((request) => request.method === 'POST')).toHaveLength(1);

      // The chat shows the switch line above the reply, and it is saved with the reply.
      await expect(
        page.locator('.event-line__text', {
          hasText: 'Switched to the backup model bak-m: main-m had a server error',
        }),
      ).toBeVisible();

      // The Models button is red with its word, and opens Models and agents.
      const button = modelsButton(page);
      await expect(button).toHaveText('Models: main-m · offline');
      await expect(button).toHaveClass(/models-button--offline/);
      await expect(button).toHaveAccessibleName(/Offline: Plans and chats/);
      await button.click();
      await expect(
        page.getByRole('heading', { name: 'Models and agents', level: 1, exact: true }),
      ).toBeVisible();
      // The provider's card shows the red "not reachable" chip while it is offline.
      await expect(page.locator('.models__cards')).toContainText('not reachable');

      // The main model works again: the next reply comes from it, and the red state is gone.
      main.enqueue({ file: 'main-again.sse' });
      const backupPosts = backup.requests.filter((request) => request.method === 'POST').length;
      await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('button', { name: 'Workspace', exact: true })
        .click();
      await send(page, 'And again.');
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Main is back.' }),
      ).toBeVisible({ timeout: 30_000 });
      expect(backup.requests.filter((request) => request.method === 'POST')).toHaveLength(
        backupPosts,
      );
      await expect(modelsButton(page)).toHaveText('Models: main-m');
      await expect(modelsButton(page)).toHaveClass(/models-button--ok/);
      // The first reply keeps its switch line; the second has none.
      await expect(
        page.locator('.event-line__text', { hasText: 'Switched to the backup' }),
      ).toHaveCount(1);
    } finally {
      await app.close();
    }
  });

  test('a main model that breaks off half way leaves no text from the broken part in the reply', async () => {
    test.setTimeout(90_000);
    if (main === null || backup === null) throw new Error('the fake servers did not start');
    // The first request streams one chunk of text, waits, and drops the connection; the retry gets a whole reply.
    main.enqueue(
      { file: 'partial.sse', breakAfterEvents: 1, breakDelayMs: 2500 },
      { file: 'hello.sse' },
    );
    fixture = makeFixture(main.url, backup.url);
    const app = await launchApp(fixture.userData);
    try {
      const page = await openWorkspace(app);
      await page
        .getByRole('complementary', { name: 'Features' })
        .getByRole('button', { name: 'New feature', exact: true })
        .click();
      await expect(message(page)).toBeEnabled();
      await send(page, 'Say hello.');
      // The broken part shows in the live reply while it streams.
      await expect(page.locator('.chat-msg--live .chat-msg__card')).toContainText('BROKEN-PART', {
        timeout: 20_000,
      });
      // After the retry the reply holds only the whole reply, in the live card and in the saved one.
      await expect(
        page.locator('.chat-msg--assistant:not(.chat-msg--live) .chat-msg__card', {
          hasText: 'Hello there.',
        }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText('BROKEN-PART')).toHaveCount(0);
      await expect(page.getByText('never finished.')).toHaveCount(0);
      // The retry worked on the main model: no switch, nothing sent to the backup, no red state.
      expect(main.requests.filter((request) => request.method === 'POST')).toHaveLength(2);
      expect(backup.requests).toEqual([]);
      await expect(page.locator('.event-line__text', { hasText: 'Switched to' })).toHaveCount(0);
      await expect(modelsButton(page)).toHaveText('Models: main-m');
    } finally {
      await app.close();
    }
  });
});
