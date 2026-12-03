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

// The chat sessions in the built app (p5-chat-sessions, D51). The store is seeded through HARNESS_USER_DATA (an
// unpackaged-only override, a temp folder here): alpha, a reachable local project with a spec feature feat-a; and gone,
// an SSH project on a saved server that cannot be reached (127.0.0.1:1, no pinned host key), so it is unreachable.
// Sessions are seeded as the store writes them: one JSON-lines file per session under sessions/<projectId>/.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
const GONE_ID = '7c5a6d8e-9f0b-4c13-8d3e-4f5a6b7c8d9e';
const SERVER_ID = '8d6b7e9f-0a1c-4d24-9e4f-5a6b7c8d9e0f';

const FEAT_SESSION = '9e7c8f0a-1b2d-4e3f-8a4b-5c6d7e8f9a0b';
const CORRUPT_SESSION = 'ae8d9f1b-2c3e-4f40-9b5c-6d7e8f9a0b1c';
const GONE_SESSION = 'be9e0a2c-3d4f-4a51-8c6d-7e8f9a0b1c2d';

const GONE_ROOT = '/srv/gone';
const READ_ONLY_TEXT = "Can't reach the folder. Read-only until it reconnects.";
const NEW_REASON = "The project's folder can't be reached. Reconnect to start a feature.";

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-chat-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  for (const folder of [userData, alpha]) mkdirSync(folder, { recursive: true });
  return {
    userData,
    alpha,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

/** The store file (version 1, the default rules) and the saved server of gone, on a port nothing listens on. */
function seedStore(fixture: Fixture): void {
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [
      { id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: fixture.alpha, rules },
      {
        id: GONE_ID,
        name: 'Gone',
        environment: { kind: 'ssh', server: SERVER_ID },
        root: GONE_ROOT,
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

/** Alpha's feat-a: a SPECS.md and no approval lock, so it is in progress and needs the user. */
function seedFeatureA(fixture: Fixture): void {
  const open = join(fixture.alpha, 'docs', 'specs', 'feat-a');
  mkdirSync(open, { recursive: true });
  writeFileSync(
    join(open, 'SPECS.md'),
    '---\nstatus: draft\nticket:\n---\n\n# Feature A\n\n## Goals\n\n- **G1:** one\n\n## Acceptance criteria\n\n- **AC1:** two\n',
  );
}

/** A session file in the store's format: the header, then one line per message (D51). */
function seedSession(
  fixture: Fixture,
  project: string,
  id: string,
  header: { feature: string | null; title: string },
  messages: { role: 'user' | 'assistant'; text: string; at: number }[],
  extraLines: string[] = [],
): void {
  const folder = join(fixture.userData, 'sessions', project);
  mkdirSync(folder, { recursive: true });
  const lines = [
    JSON.stringify({
      v: 1,
      kind: 'session',
      id,
      project,
      feature: header.feature,
      title: header.title,
      created: Date.now() - 60_000,
    }),
  ];
  messages.forEach((message, at) => {
    lines.push(
      JSON.stringify({
        kind: 'message',
        id: `00000000-0000-4000-8000-${String(at + 1).padStart(12, '0')}`,
        role: message.role,
        text: message.text,
        at: message.at,
      }),
    );
  });
  lines.push(...extraLines);
  writeFileSync(join(folder, `${id}.jsonl`), `${lines.join('\n')}\n`, 'utf8');
}

// A local fake model server (D52): a send now runs the planner, so every launch has a chat model. It never leaves 127.0.0.1.
let fakeModel: FakeSseServer | null = null;

test.beforeAll(async () => {
  fakeModel = await startFakeSseServer({ file: 'hello.sse' });
});

test.afterAll(async () => {
  await fakeModel?.close();
  fakeModel = null;
});

async function launchApp(userData: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values for these must not change the run.
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key === 'HARNESS_SPIKE_ROOT' || key === 'HARNESS_USER_DATA') continue;
    if (key.startsWith('HARNESS_SPIKE_')) continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  if (fakeModel !== null) {
    env['HARNESS_SPIKE_PRESET'] = 'vllm';
    env['HARNESS_SPIKE_BASE_URL'] = fakeModel.url;
    env['HARNESS_SPIKE_MODEL'] = 'fake';
  }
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

test('a New feature chat is sent, listed under In progress, and restored after a restart, scrolled to the latest', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  let app = await launchApp(fixture.userData);
  try {
    let page = await openWorkspace(app);

    // 1. New feature, then a message and Enter: the user bubble shows it, and the chat-only session is listed.
    await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
    await message(page).fill('Build a timer app');
    await message(page).press('Enter');
    await expect(page.locator('.chat-msg--user', { hasText: 'Build a timer app' })).toContainText(
      'You ·',
    );
    const item = sidebar(page).locator('.ws-item', { hasText: 'Build a timer app' });
    await expect(item).toHaveAttribute('aria-current', 'true');
    await expect(item.getByText('start', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Build a timer app', level: 1, exact: true }),
    ).toBeVisible();

    // Enough messages to scroll: each one is a real send.
    for (let n = 2; n <= 30; n++) {
      await message(page).fill(`message ${n}`);
      await message(page).press('Enter');
      await expect(page.locator('.chat-msg--user', { hasText: `message ${n}` })).toBeVisible();
    }

    // 2. Close and launch again on the same app data. The same project and session come back, with the chat at its
    // latest message.
    await app.close();
    app = await launchApp(fixture.userData);
    page = await openWorkspace(app);
    await expect(
      page.getByRole('heading', { name: 'Build a timer app', level: 1, exact: true }),
    ).toBeVisible();
    await expect(page.locator('button[aria-haspopup="listbox"]')).toContainText('Alpha');
    await expect(page.locator('.chat-msg--user', { hasText: 'message 30' })).toBeVisible();
    const scroller = page.locator('.chat__scroll');
    await expect
      .poll(() =>
        scroller.evaluate((el) => Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop) < 2),
      )
      .toBe(true);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('a chat of a feature shows its assistant card with Copy, and a damaged chat shows its other lines and the note', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeatureA(fixture);
  const now = Date.now();
  // 3. The feature's chat: a user message and an assistant message, linked to feat-a.
  seedSession(fixture, ALPHA_ID, FEAT_SESSION, { feature: 'feat-a', title: 'feat-a' }, [
    { role: 'user', text: 'Summarise the goals', at: now - 3000 },
    { role: 'assistant', text: 'Goal one is the first item of the spec.', at: now - 2000 },
  ]);
  // 5. A chat-only session with one corrupt line between two messages.
  seedSession(
    fixture,
    ALPHA_ID,
    CORRUPT_SESSION,
    { feature: null, title: 'Damaged chat' },
    [
      { role: 'user', text: 'first ok line', at: now - 5000 },
      { role: 'assistant', text: 'second ok line', at: now - 4000 },
    ],
    [],
  );
  // The corrupt line goes between the two messages, as a damaged file would have it.
  const damaged = join(fixture.userData, 'sessions', ALPHA_ID, `${CORRUPT_SESSION}.jsonl`);
  const [header, first, second] = readFileSync(damaged, 'utf8').trimEnd().split('\n');
  writeFileSync(damaged, `${[header, first, '{"kind":"message","id":', second].join('\n')}\n`);

  const app = await launchApp(fixture.userData);
  try {
    const page = await openWorkspace(app);

    // The feature's chat: the assistant card, its Copy and the clipboard.
    await sidebar(page).locator('.ws-item', { hasText: 'feat-a' }).click();
    const card = page.locator('.chat-msg--assistant', {
      hasText: 'Goal one is the first item of the spec.',
    });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Claude ·');
    await card.getByRole('button', { name: 'Copy message' }).click();
    await expect(card.getByRole('button', { name: 'Copy message' })).toHaveText('Copied');
    await expect
      .poll(() => app.evaluate(({ clipboard }) => clipboard.readText()))
      .toBe('Goal one is the first item of the spec.');

    // The damaged chat: its other messages show, and the note says lines were skipped.
    await sidebar(page).locator('.ws-item', { hasText: 'Damaged chat' }).click();
    await expect(page.locator('.chat-msg--user', { hasText: 'first ok line' })).toBeVisible();
    await expect(page.locator('.chat-msg--assistant', { hasText: 'second ok line' })).toBeVisible();
    await expect(
      page.getByText('Some lines of this chat could not be read and were skipped.'),
    ).toBeVisible();
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('a chat of an unreachable project shows its history, and its message box is disabled with the reason', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedSession(fixture, GONE_ID, GONE_SESSION, { feature: null, title: 'Old chat' }, [
    { role: 'user', text: 'a question from before', at: Date.now() - 9000 },
    { role: 'assistant', text: 'an answer from before', at: Date.now() - 8000 },
  ]);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openWorkspace(app);

    // 4. Pick the unreachable project, then its chat.
    await page.locator('button[aria-haspopup="listbox"]').click();
    await page.getByRole('option', { name: /^Gone/ }).click();
    await expect(page.getByText(READ_ONLY_TEXT).first()).toBeVisible();
    await sidebar(page).locator('.ws-item', { hasText: 'Old chat' }).click();
    await expect(
      page.locator('.chat-msg--user', { hasText: 'a question from before' }),
    ).toBeVisible();
    await expect(
      page.locator('.chat-msg--assistant', { hasText: 'an answer from before' }),
    ).toBeVisible();

    const box = message(page);
    await expect(box).toBeDisabled();
    await expect(box).toHaveAttribute('title', READ_ONLY_TEXT);
    await expect(box).toHaveAccessibleDescription(READ_ONLY_TEXT);
    const send = page.getByRole('button', { name: 'Send', exact: true });
    await expect(send).toBeDisabled();
    await expect(send).toHaveAccessibleDescription(READ_ONLY_TEXT);
    await expect(
      sidebar(page).getByRole('button', { name: 'New feature', exact: true }),
    ).toHaveAccessibleDescription(NEW_REASON);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});
