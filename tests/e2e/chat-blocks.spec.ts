import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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

// The chat blocks in the built app (p5-chat-blocks, D53, Design §9). The model is the local fake server, and every reply
// is a fixture under tests/fixtures/chat/: no network model is used. The screenshots of the 1440×900 window go to
// test-results/chat-blocks/ for the design comparison.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
const GONE_ID = '7c5a6d8e-9f0b-4c13-8d3e-4f5a6b7c8d9e';
const SERVER_ID = '8d6b7e9f-0a1c-4d24-9e4f-5a6b7c8d9e0f';
const RESTART_SESSION = 'a1b2c3d4-0001-4000-8000-000000000001';
const GONE_SESSION = 'a1b2c3d4-0002-4000-8000-000000000002';
const READ_ONLY_TEXT = "Can't reach the folder. Read-only until it reconnects.";
const PLACEHOLDER = 'Answer the question, or type your own';
const SHOTS = join(root, 'test-results', 'chat-blocks');

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

/** A temp app-data folder and a local project folder, with the one project seeded in the store (D46). */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-blocks-')));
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

/** Adds Gone, an SSH project on a saved server nothing listens on, so it is unreachable (D43). */
function seedGone(fixture: Fixture): void {
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [
      { id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: fixture.alpha, rules },
      {
        id: GONE_ID,
        name: 'Gone',
        environment: { kind: 'ssh', server: SERVER_ID },
        root: '/srv/gone',
        rules,
      },
    ],
  };
  writeFileSync(join(fixture.userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
  const servers = {
    version: 1,
    servers: [
      {
        id: SERVER_ID,
        name: 'Gone box',
        host: '127.0.0.1',
        port: 1,
        user: 'nobody',
        auth: { method: 'agent' },
        hostKey: null,
      },
    ],
  };
  writeFileSync(
    join(fixture.userData, 'ssh-servers.json'),
    `${JSON.stringify(servers, null, 2)}\n`,
  );
}

/** A session file as the store writes it: the header, then one line per message, answer or event (D51, D53). */
function seedSession(
  userData: string,
  project: string,
  id: string,
  title: string,
  lines: unknown[],
): void {
  const folder = join(userData, 'sessions', project);
  mkdirSync(folder, { recursive: true });
  const header = {
    v: 1,
    kind: 'session',
    id,
    project,
    feature: null,
    title,
    created: Date.now() - 120_000,
  };
  const text = [header, ...lines].map((line) => JSON.stringify(line)).join('\n');
  writeFileSync(join(folder, `${id}.jsonl`), `${text}\n`, 'utf8');
}

/** A fixed UUID for a seeded message, by number. */
function uid(n: number): string {
  return `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/** A fixed UUID for a seeded card, by number. */
function cardId(n: number): string {
  return `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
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

function message(page: Page) {
  return page.getByRole('textbox', { name: 'Message' });
}

/** Starts a New feature chat and sends one message with Enter. */
async function sendInNewChat(page: Page, text: string): Promise<void> {
  await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
  await message(page).fill(text);
  await message(page).press('Enter');
}

/** The body of the fake server's last request, as JSON text. */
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

test.describe('chat blocks with the fake model server', () => {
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

  test('1: a message shows progress steps and a choice card, and a click answers it with the answer prompt', async () => {
    server.enqueue({ file: 'list-files.sse' }, { file: 'ask-choice.sse' }, { file: 'hello.sse' });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sendInNewChat(page, 'Which way should we go?');

      const card = page.locator('fieldset.question-card', { hasText: 'Which path?' });
      await expect(card).toBeVisible();
      await expect(page.locator('.progress-steps')).toContainText('Listed');
      await expect(card.locator('.question-card__count')).toHaveText('Question 1 of 2');
      await expect(card.locator('.question-card__option').first()).toContainText('Detailed');
      await expect(card.locator('.question-card__mark')).toHaveText('Recommended');

      await card.locator('.question-card__option', { hasText: 'Detailed' }).click();
      await expect(page.locator('.receipt--blue', { hasText: 'Detailed' })).toBeVisible();
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Hello there.' }),
      ).toBeVisible();
      await expect
        .poll(() => lastBody(server))
        .toContain(inJson('Answer to "Which path?": Detailed'));
      await shot(app, page, 'scenario-1-steps-card-receipt');
    } finally {
      await app.close();
    }
  });

  test('2: a typed answer to the open card shows as answered in own words, and the next request carries the text', async () => {
    server.enqueue({ file: 'list-files.sse' }, { file: 'ask-choice.sse' }, { file: 'hello.sse' });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sendInNewChat(page, 'Which way should we go?');

      const card = page.locator('fieldset.question-card', { hasText: 'Which path?' });
      await expect(card).toBeVisible();
      await expect(message(page)).toHaveAttribute('placeholder', PLACEHOLDER);
      await message(page).fill('Only the short one');
      await message(page).press('Enter');

      await expect(
        page.locator('.chat-msg--user', { hasText: 'Only the short one' }),
      ).toBeVisible();
      await expect(card.locator('.question-card__status')).toHaveText('Answered in your own words');
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Hello there.' }),
      ).toBeVisible();
      await expect.poll(() => lastBody(server)).toContain('Only the short one');
    } finally {
      await app.close();
    }
  });

  test('3: a pick card filters by search, Confirm stays off until a row is chosen, and Picked shows as the receipt', async () => {
    server.enqueue({ file: 'list-files.sse' }, { file: 'ask-pick.sse' }, { file: 'hello.sse' });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sendInNewChat(page, 'Pick one of the items.');

      const picker = page.locator('fieldset.picker', { hasText: 'Which item?' });
      await expect(picker).toBeVisible();
      await expect(picker.locator('.picker__row')).toHaveCount(3);
      await picker.getByRole('searchbox', { name: 'Search the list' }).fill('bet');
      await expect(picker.locator('.picker__row')).toHaveCount(1);
      await expect(picker.locator('.picker__row')).toContainText('Beta');

      const confirm = picker.getByRole('button', { name: 'Confirm', exact: true });
      await expect(confirm).toBeDisabled();
      await picker.locator('.picker__row').click();
      await expect(confirm).toBeEnabled();
      await confirm.click();

      await expect(page.locator('.receipt--blue', { hasText: 'Picked Beta' })).toBeVisible();
      await expect.poll(() => lastBody(server)).toContain('Beta');
    } finally {
      await app.close();
    }
  });

  test('4: after a restart the steps, the answered card and its receipt show, and an older unanswered card reads Not answered', async () => {
    const t = Date.now() - 60_000;
    const oldCard = {
      id: cardId(1),
      kind: 'choice',
      question: 'Which way to go?',
      options: [{ label: 'Plain', detail: 'The short one' }, { label: 'Detailed' }],
      recommended: 1,
      index: 1,
      total: 2,
    };
    const newCard = {
      id: cardId(2),
      kind: 'choice',
      question: 'Which path?',
      options: [
        { label: 'Plain', detail: 'The short one' },
        { label: 'Detailed', detail: 'More work' },
      ],
      recommended: 1,
      index: 2,
      total: 2,
    };
    seedSession(fixture.userData, ALPHA_ID, RESTART_SESSION, 'Restart check', [
      { kind: 'message', id: uid(1), role: 'user', text: 'Plan the thing.', at: t },
      {
        kind: 'message',
        id: uid(2),
        role: 'assistant',
        text: 'Which way?',
        at: t + 1,
        steps: [{ text: 'Listed the project', ok: true }],
        ask: oldCard,
      },
      { kind: 'message', id: uid(3), role: 'user', text: 'Plan it again.', at: t + 2 },
      {
        kind: 'message',
        id: uid(4),
        role: 'assistant',
        text: 'Which path?',
        at: t + 3,
        steps: [
          { text: 'Listed the project', ok: true },
          { text: "Couldn't read the file.", ok: false },
        ],
        ask: newCard,
      },
      { kind: 'answer', card: newCard.id, at: t + 4, choice: 1 },
    ]);
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sidebar(page).locator('.ws-item', { hasText: 'Restart check' }).click();

      await expect(page.locator('.progress-steps').first()).toContainText('Listed the project');
      await expect(page.locator('.progress-steps').last()).toContainText("Couldn't read the file.");
      await expect(page.locator('.progress-steps__row--refused').first()).toBeVisible();

      const answered = page.locator('fieldset.question-card', { hasText: 'Which path?' });
      await expect(answered.locator('input[type="radio"]').first()).toBeDisabled();
      await expect(page.locator('.receipt--blue', { hasText: 'Detailed' })).toBeVisible();

      const older = page.locator('fieldset.question-card', { hasText: 'Which way to go?' });
      await expect(older.locator('.question-card__status')).toHaveText('Not answered');
      await expect(older.locator('input[type="radio"]').first()).toBeDisabled();
    } finally {
      await app.close();
    }
  });

  test('5: the feature-started event line shows after the first plan write', async () => {
    server.enqueue({ file: 'write-plan.sse' }, { file: 'hello.sse' });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sendInNewChat(page, 'Plan a demo feature.');
      await expect
        .poll(() => existsSync(join(fixture.alpha, 'docs', 'specs', 'demo-feature', 'PLAN.md')), {
          timeout: 15000,
        })
        .toBe(true);

      const event = page.locator('.chat__event', { hasText: 'Started the feature demo-feature' });
      await expect(event).toBeVisible({ timeout: 15000 });
      await shot(app, page, 'scenario-5-event-line');
    } finally {
      await app.close();
    }
  });

  test('6: an unreachable project shows its blocks with every input disabled and the read-only reason', async () => {
    seedGone(fixture);
    const t = Date.now() - 60_000;
    const card = {
      id: cardId(3),
      kind: 'choice',
      question: 'Which path?',
      options: [
        { label: 'Plain', detail: 'The short one' },
        { label: 'Detailed', detail: 'More work' },
      ],
      recommended: 1,
      index: 1,
      total: 1,
    };
    seedSession(fixture.userData, GONE_ID, GONE_SESSION, 'Old chat', [
      { kind: 'message', id: uid(5), role: 'user', text: 'a question from before', at: t },
      {
        kind: 'message',
        id: uid(6),
        role: 'assistant',
        text: 'Two ways.',
        at: t + 1,
        steps: [{ text: 'Listed the project', ok: true }],
        ask: card,
      },
    ]);
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await page.locator('button[aria-haspopup="listbox"]').click();
      await page.getByRole('option', { name: /^Gone/ }).click();
      await expect(page.getByText(READ_ONLY_TEXT).first()).toBeVisible();

      await sidebar(page).locator('.ws-item', { hasText: 'Old chat' }).click();
      await expect(page.locator('.progress-steps')).toContainText('Listed the project');
      const blockCard = page.locator('fieldset.question-card', { hasText: 'Which path?' });
      await expect(blockCard).toBeVisible();
      await expect(blockCard.locator('input[type="radio"]').first()).toBeDisabled();
      await expect(blockCard.locator('input[type="radio"]').last()).toBeDisabled();

      const box = message(page);
      await expect(box).toBeDisabled();
      await expect(box).toHaveAttribute('title', READ_ONLY_TEXT);
    } finally {
      await app.close();
    }
  });
});
