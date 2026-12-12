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

// Self-hosted only in the built app (p8-routing-and-self-hosted-only, AC8, D67). A project set to Self-hosted only has the
// planner assigned to a saved server that is not marked private: the New feature screen shows the fixed refusal and the
// box is disabled with it, and no request is sent and no session is written. After the server is marked private (its
// models.json entry is rewritten, and the app is started again, as the store reads the file at start), the planner
// replies from the fake server on 127.0.0.1. The app runs without the dev spike variables, so the planner has no model
// except the one assigned here.

const root = join(__dirname, '..', '..');
const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7d';
const LAB_ID = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
const SELF_HOSTED_REFUSAL =
  "This project is set to self-hosted only, and the model for this job isn't on a private server. Mark the server private or choose another model in Models and agents.";

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

/** A temp app-data folder and a local project folder, with the project set to Self-hosted only (D47). */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-selfhosted-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  for (const folder of [userData, alpha]) mkdirSync(folder, { recursive: true });
  const rules = {
    roundLimit: 3,
    modelPolicy: 'self-hosted-only',
    commitFormat: '{ticket}: {summary}',
  };
  const file = {
    version: 1,
    projects: [{ id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules }],
  };
  writeFileSync(join(userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
  return { userData, alpha, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/**
 * Writes the models store: one saved server at the fake's address, marked private or not, with the planner assigned to
 * it. No key is stored (the fake server needs none).
 */
function seedModels(userData: string, serverUrl: string, isPrivate: boolean): void {
  const file = {
    version: 1,
    providers: [
      {
        id: LAB_ID,
        kind: 'server',
        name: 'Lab server',
        preset: 'vllm',
        format: 'openai',
        address: serverUrl,
        headers: {},
        private: isPrivate,
        hasKey: false,
        lastCheck: null,
      },
    ],
    assignments: {
      planner: { model: { provider: LAB_ID, model: 'fake' }, backup: null },
    },
  };
  writeFileSync(join(userData, 'models.json'), `${JSON.stringify(file, null, 2)}\n`);
}

/** Every session file in the store, by name. */
function sessionFiles(fixture: Fixture): string[] {
  const dir = join(fixture.userData, 'sessions');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((project) =>
    readdirSync(join(dir, project)).filter((name) => name.endsWith('.jsonl')),
  );
}

/** Starts the built app on the fixture, with no dev spike variables: only the saved assignment can give a model. */
async function launchApp(userData: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values must not change the run: the spike variables, the data folder and the test hooks.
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

function sidebar(page: Page) {
  return page.getByRole('complementary', { name: 'Features' });
}

function message(page: Page) {
  return page.getByRole('textbox', { name: 'Message' });
}

test.describe('self-hosted only with a server that is not private, then private', () => {
  let server: FakeSseServer | null = null;
  let fixture: Fixture;

  test.beforeEach(async () => {
    fixture = makeFixture();
    server = await startFakeSseServer({ file: 'hello.sse' });
  });

  test.afterEach(async () => {
    if (server !== null) await server.close();
    server = null;
    fixture.cleanup();
  });

  test('the planner on a server that is not private is refused with the fixed text, and nothing is sent or written', async () => {
    if (server === null) throw new Error('the fake server did not start');
    seedModels(fixture.userData, server.url, false);
    const app = await launchApp(fixture.userData);
    try {
      const page = await openWorkspace(app);
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await expect(message(page)).toBeDisabled();
      await expect(message(page)).toHaveAttribute('title', SELF_HOSTED_REFUSAL);
      await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
      await expect(page.getByText(SELF_HOSTED_REFUSAL).first()).toBeVisible();
      expect(server.requests).toEqual([]);
      expect(sessionFiles(fixture)).toEqual([]);
    } finally {
      await app.close();
    }
  });

  test('after the server is marked private, the planner replies from the fake server on 127.0.0.1', async () => {
    if (server === null) throw new Error('the fake server did not start');
    server.enqueue({ file: 'hello.sse' });
    seedModels(fixture.userData, server.url, true);
    const app = await launchApp(fixture.userData);
    try {
      const page = await openWorkspace(app);
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await expect(message(page)).toBeEnabled();
      await message(page).fill('Say hello.');
      await message(page).press('Enter');
      await expect(page.locator('.chat-msg--user', { hasText: 'Say hello.' })).toBeVisible();
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Hello there.' }),
      ).toBeVisible();
      expect(server.requests.length).toBeGreaterThan(0);
      for (const request of server.requests) {
        expect(request.path.startsWith('/')).toBe(true);
      }
    } finally {
      await app.close();
    }
  });
});
