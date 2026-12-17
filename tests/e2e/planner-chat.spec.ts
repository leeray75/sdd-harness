import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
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

// The planner chat in the built app (p5-planner-chat, D52, Design §9). The model is the local fake server: the app runs
// as an unpackaged run with the vllm preset at the fake's address, so no network model is used. Without the spike
// variables the packaged-style default preset has no key, so the chat has no model (scenario 3).

const root = join(__dirname, '..', '..');

const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
const NO_MODEL_REASON = 'No model is connected. Add one in Models and agents.';
const SERVER_ERROR = 'The model server had an error. Try again.';

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

/** A temp app-data folder and a local project folder, with the one project seeded in the store (D46). */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-planner-')));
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

/** Every session file in the store, by name. */
function sessionFiles(fixture: Fixture): string[] {
  const dir = join(fixture.userData, 'sessions');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((project) =>
    readdirSync(join(dir, project)).filter((name) => name.endsWith('.jsonl')),
  );
}

/** The spike variables of the fake server: the vllm preset at its address, with the fake model name. */
function fakeModelEnv(url: string): Record<string, string> {
  return {
    HARNESS_SPIKE_PRESET: 'vllm',
    HARNESS_SPIKE_BASE_URL: url,
    HARNESS_SPIKE_MODEL: 'fake',
  };
}

async function launchApp(
  userData: string,
  spike: Record<string, string> | null,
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
  Object.assign(env, spike ?? {});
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

function message(page: Page) {
  return page.getByRole('textbox', { name: 'Message' });
}

/** Starts a New feature chat and sends one message with Enter. */
async function sendInNewChat(page: Page, text: string): Promise<void> {
  await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
  await message(page).fill(text);
  await message(page).press('Enter');
}

test.describe('planner chat with the fake model server', () => {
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

  test('a reply streams into a card with the writing pill, is saved with its tokens, and is restored after a restart', async () => {
    server.enqueue({ file: 'hello.sse', chunkDelayMs: 250 });
    let app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      let page = await openWorkspace(app);
      await sendInNewChat(page, 'Say hello.');
      await expect(page.locator('.chat-msg--user', { hasText: 'Say hello.' })).toBeVisible();
      // The pill has no aria-label any more (p9-accessibility, G9): its text is the name.
      await expect(page.locator('.chat-msg__pill', { hasText: 'writing' })).toBeVisible();
      await expect(page.locator('.chat-msg--live .chat-msg__card')).toHaveText('Hello there.');
      await expect(page.locator('.chat-msg__pill', { hasText: 'writing' })).toHaveCount(0);
      const saved = page.locator('.chat-msg--assistant .chat-msg__card', {
        hasText: 'Hello there.',
      });
      await expect(saved).toBeVisible();
      await expect(page.locator('.chat-msg__meta', { hasText: '154 tokens' })).toBeVisible();

      await app.close();
      app = await launchApp(fixture.userData, fakeModelEnv(server.url));
      page = await openWorkspace(app);
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Hello there.' }),
      ).toBeVisible();
      await expect(page.locator('.chat-msg__meta', { hasText: '154 tokens' })).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('Stop ends a slow reply within 2 seconds, keeps the text so far as Stopped, and enables the box', async () => {
    server.enqueue({ file: 'slow.sse', chunkDelayMs: 300 });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sendInNewChat(page, 'Tell me a long story.');
      await expect(page.locator('.chat-msg--live .chat-msg__card')).toContainText('Word1');
      await expect(message(page)).toBeDisabled();

      // Stop is on the Next bar above the box (p6-next-bar, D58), and the box has none.
      const nextBar = page.getByRole('region', { name: 'Next', exact: true });
      const stop = nextBar.getByRole('button', { name: 'Stop', exact: true });
      await expect(page.locator('.message-box').getByRole('button', { name: 'Stop' })).toHaveCount(
        0,
      );
      await stop.click();
      const stopped = page.locator('.chat-msg__meta--stopped', { hasText: 'Stopped' });
      await expect(stopped).toBeVisible({ timeout: 2000 });
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Word1' }),
      ).toBeVisible();
      await expect(message(page)).toBeEnabled();
      await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('with no model the banner shows on each page, the box is disabled with its reason, and no session is written', async () => {
    const app = await launchApp(fixture.userData, null);
    try {
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      // The bar has no live region of its own (p9-accessibility, G5): the announcer reads its sentence, the bar shows it.
      const banner = page.locator('.no-providers').filter({ hasText: 'No model is connected.' });
      await expect(banner).toBeVisible();

      const rail = page.getByRole('navigation', { name: 'Main' });
      await rail.getByRole('button', { name: 'Workspace', exact: true }).click();
      await expect(banner).toBeVisible();
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await expect(message(page)).toBeDisabled();
      await expect(message(page)).toHaveAttribute('title', NO_MODEL_REASON);
      await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
      expect(sessionFiles(fixture)).toEqual([]);

      await banner.getByRole('button', { name: 'Open Models and agents' }).click();
      await expect(
        page.getByRole('heading', { name: 'Models and agents', exact: true }),
      ).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('a server error ends the reply with the fixed server text, in the error style', async () => {
    // The model has no backup, so the reply fails after its one retry (D68): both attempts get the server error.
    server.enqueue({ status: 500 }, { status: 500 });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sendInNewChat(page, 'Say hello.');
      const errored = page.locator('.chat-msg__card--error', { hasText: SERVER_ERROR });
      // The retry waits 2 seconds, so the error needs more than the default 5 seconds on a slow runner.
      await expect(errored).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('.chat-msg__meta', { hasText: 'tokens' })).toHaveCount(0);
      await expect(message(page)).toBeEnabled();
    } finally {
      await app.close();
    }
  });

  test('a planner write in a new feature chat creates the feature, and the sidebar lists it with the chat kept', async () => {
    server.enqueue({ file: 'write-plan.sse' }, { file: 'planned.sse' });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sendInNewChat(page, 'Plan a demo feature.');
      await expect
        .poll(() => existsSync(join(fixture.alpha, 'docs', 'specs', 'demo-feature', 'PLAN.md')), {
          timeout: 15000,
        })
        .toBe(true);
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', {
          hasText: 'The plan for the demo feature is written.',
        }),
      ).toBeVisible();
      await expect(sidebar(page).locator('.ws-item', { hasText: 'demo-feature' })).toBeVisible({
        timeout: 15000,
      });
      await expect(
        page.getByRole('heading', { name: 'Plan a demo feature.', level: 1, exact: true }),
      ).toBeVisible();
    } finally {
      await app.close();
    }
  });
});
