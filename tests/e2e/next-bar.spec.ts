import { randomUUID } from 'node:crypto';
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
  type Page,
} from '@playwright/test';
import { startFakeSseServer, type FakeSseServer } from '../support/fake-sse-server';

// The Next bar in the built app (p6-next-bar, D58, Design §7 e2e (a) to (g)). The model is the local fake server, and the
// features and chats are seeded in a temp project folder and an app-data folder: no network model is used. The 1440 by
// 900 screenshot of (d) goes to test-results/next-bar/ for the design comparison.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
const PLAN_FEATURE = 'next-plan';
const SPEC_FEATURE = 'next-spec';
const DONE_FEATURE = 'next-done';
const PLAN_SESSION = 'd0000000-0000-4000-8000-000000000001';
const SPEC_SESSION = 'd0000000-0000-4000-8000-000000000002';
const CHAT_SESSION = 'd0000000-0000-4000-8000-000000000003';
const CHAT_TITLE = 'Plan a login page';
const SPEC_LOCKED = 'Spec locked · code changes are now allowed';
const SHOTS = join(root, 'test-results', 'next-bar');

/** The page's globals as the e2e project describes them (it has no DOM lib); used only inside page.evaluate. */
interface PageGlobals {
  innerHeight: number;
  document: {
    querySelector(selector: string): {
      getBoundingClientRect(): { bottom: number; height: number };
    } | null;
  };
  localStorage: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
}

const PLAN_DRAFT = '# Plan\n\nStatus: draft\n\n## Steps\n1. Build the bar.\n';
const PLAN_APPROVED = '# Plan\n\nStatus: approved\n\n## Steps\n1. Build the bar.\n';

interface Fixture {
  userData: string;
  alpha: string;
  cleanup(): void;
}

/** A temp app-data folder and a local project folder, with the one project seeded in the store (D46). */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-next-bar-')));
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

/** Writes a feature's files into docs/specs/<feature>/, by file name. */
function seedFeature(fixture: Fixture, feature: string, files: Record<string, string>): void {
  const folder = join(fixture.alpha, 'docs', 'specs', feature);
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text, 'utf8');
}

/**
 * The SPECS.md of a drafted spec: its frontmatter has the status and the ticket lines, and the two headings that
 * approve-spec checks (Goals and Acceptance criteria, src/main/human/spec-handlers.ts).
 */
function specsText(feature: string): string {
  return `---\nstatus: draft\nticket:\n---\n\n# ${feature}\n\n## Goals\n\n- Show the Next bar.\n\n## Acceptance criteria\n\n- The bar shows.\n`;
}

/**
 * A session file as the store writes it (D51, D52): the header, then the lines. A session linked to a feature has a link
 * line after its header, and a chat-only session has none.
 */
function seedSession(
  userData: string,
  id: string,
  title: string,
  feature: string | null,
  messages: { role: 'user' | 'assistant'; text: string }[],
): void {
  const folder = join(userData, 'sessions', ALPHA_ID);
  mkdirSync(folder, { recursive: true });
  const created = Date.now() - 120_000;
  const lines: unknown[] = [
    { v: 1, kind: 'session', id, project: ALPHA_ID, feature: null, title, created },
  ];
  if (feature !== null) lines.push({ kind: 'link', feature, at: created + 1 });
  messages.forEach((message, index) => {
    lines.push({
      kind: 'message',
      id: randomUUID(),
      role: message.role,
      text: message.text,
      at: created + 10 + index,
    });
  });
  writeFileSync(
    join(folder, `${id}.jsonl`),
    `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`,
    'utf8',
  );
}

/** Seeds the three features and their chats: a plan to approve, a spec to approve, and a shipped feature. */
function seedAll(fixture: Fixture): void {
  seedFeature(fixture, PLAN_FEATURE, { 'PLAN.md': PLAN_DRAFT });
  seedFeature(fixture, SPEC_FEATURE, {
    'PLAN.md': '# Plan\n\nStatus: approved\n',
    'SPECS.md': specsText(SPEC_FEATURE),
  });
  seedFeature(fixture, DONE_FEATURE, {
    'PLAN.md': '# Plan\n\nStatus: approved\n',
    'SPECS.md': specsText(DONE_FEATURE),
    'SUMMARY.md': '# Summary\n\nShipped.\n',
  });
  seedSession(fixture.userData, PLAN_SESSION, 'Plan the bar', PLAN_FEATURE, [
    { role: 'user', text: 'Plan the bar.' },
    { role: 'assistant', text: 'Here is the plan.' },
  ]);
  seedSession(fixture.userData, SPEC_SESSION, 'Spec the bar', SPEC_FEATURE, [
    { role: 'user', text: 'Spec the bar.' },
  ]);
  seedSession(fixture.userData, CHAT_SESSION, CHAT_TITLE, null, [
    { role: 'user', text: 'A login page, please.' },
  ]);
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

/** The Next bar: the labelled region above the message box. */
function nextBar(page: Page) {
  return page.getByRole('region', { name: 'Next', exact: true });
}

function message(page: Page) {
  return page.getByRole('textbox', { name: 'Message' });
}

/** Opens a sidebar item (an In progress or a History button) by the name it starts with. */
async function openItem(page: Page, name: string): Promise<void> {
  await sidebar(page)
    .getByRole('button', { name: new RegExp(`^${name}\\b`) })
    .click();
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

/** A screenshot of the window at 1440 by 900, for the design comparison. */
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

test.describe('the Next bar with the fake model server', () => {
  let server: FakeSseServer;
  let fixture: Fixture;

  test.beforeEach(async () => {
    fixture = makeFixture();
    seedAll(fixture);
    server = await startFakeSseServer({ file: 'hello.sse' });
  });

  test.afterEach(async () => {
    await server.close();
    fixture.cleanup();
  });

  test('(a) the start screen and a chat-only session show their blue bars with no button', async () => {
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await expect(nextBar(page)).toHaveClass(/next-bar--blue/);
      await expect(nextBar(page)).toContainText('Pick how to start the feature');
      await expect(nextBar(page).getByRole('button')).toHaveCount(0);

      await openItem(page, CHAT_TITLE);
      await expect(nextBar(page)).toHaveClass(/next-bar--blue/);
      await expect(nextBar(page)).toContainText('Tell Claude what to build');
      await expect(nextBar(page).getByRole('button')).toHaveCount(0);
      await expect(message(page)).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('(b) Approve plan sets the plan to approved, shows the green receipt, and starts a reply', async () => {
    server.enqueue({ file: 'hello.sse' });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await openItem(page, PLAN_FEATURE);
      await expect(nextBar(page)).toContainText('Approve the plan so Claude can write the spec');
      await expect(
        nextBar(page).getByRole('button', { name: 'Approve plan', exact: true }),
      ).toBeEnabled();
      await expect(
        nextBar(page).getByRole('button', { name: 'Ask for changes', exact: true }),
      ).toBeEnabled();

      await nextBar(page).getByRole('button', { name: 'Approve plan', exact: true }).click();
      await expect
        .poll(() =>
          readFileSync(join(fixture.alpha, 'docs', 'specs', PLAN_FEATURE, 'PLAN.md'), 'utf8'),
        )
        .toBe(PLAN_APPROVED);
      await expect(page.locator('.receipt--green', { hasText: 'Approved the plan' })).toBeVisible();
      await expect
        .poll(() => lastBody(server))
        .toContain(
          inJson('I approved the plan. Following it, write docs/specs/next-plan/SPECS.md'),
        );
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Hello there.' }),
      ).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('(c) while a reply is written the bar is working with Stop, and Stop ends it with no Stop in the message box', async () => {
    server.enqueue({ file: 'slow.sse', chunkDelayMs: 300 });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await message(page).fill('Tell me a long story.');
      await message(page).press('Enter');

      await expect(nextBar(page)).toHaveClass(/next-bar--working/);
      await expect(nextBar(page)).toContainText('Claude is working');
      await shot(app, page, 'scenario-c-working');
      const stop = nextBar(page).getByRole('button', { name: 'Stop', exact: true });
      await expect(stop).toBeEnabled();
      await expect(page.locator('.message-box').getByRole('button', { name: 'Stop' })).toHaveCount(
        0,
      );
      await expect(message(page)).toBeDisabled();

      await stop.click();
      await expect(page.locator('.chat-msg__meta--stopped', { hasText: 'Stopped' })).toBeVisible({
        timeout: 2000,
      });
      await expect(nextBar(page)).toContainText('Tell Claude what to build');
      await expect(message(page)).toBeEnabled();
      await expect(page.locator('.message-box').getByRole('button', { name: 'Stop' })).toHaveCount(
        0,
      );
    } finally {
      await app.close();
    }
  });

  test('(d) an amber spec bar has focus; Approve spec writes the lock, shows the amber receipt and the lock line, then the blue bar', async () => {
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await openItem(page, SPEC_FEATURE);
      await expect(nextBar(page)).toHaveClass(/next-bar--amber/);
      await expect(nextBar(page)).toContainText('Approve the spec so Claude can start coding');
      await expect(nextBar(page)).toBeFocused();
      await shot(app, page, 'scenario-d-amber-spec');

      await nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }).click();
      await expect(page.locator('.receipt--amber', { hasText: 'Approved the spec' })).toBeVisible();
      await expect(page.locator('.chat__event', { hasText: SPEC_LOCKED })).toBeVisible();
      expect(existsSync(join(fixture.alpha, 'docs', 'specs', '.sdd-state.json'))).toBe(true);
      await expect(nextBar(page)).toHaveClass(/next-bar--blue/);
      await expect(nextBar(page)).toContainText('Start the build');
      // The build's two buttons at spec-approved (p6-build-start, D59): Start build and Not now.
      await expect(nextBar(page).getByRole('button')).toHaveCount(2);
      await expect(
        nextBar(page).getByRole('button', { name: 'Start build', exact: true }),
      ).toBeVisible();
      await expect(
        nextBar(page).getByRole('button', { name: 'Not now', exact: true }),
      ).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('(e) Ask for changes focuses the message box with the Say what to change placeholder', async () => {
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await openItem(page, PLAN_FEATURE);
      await nextBar(page).getByRole('button', { name: 'Ask for changes', exact: true }).click();
      await expect(message(page)).toBeFocused();
      await expect(message(page)).toHaveAttribute('placeholder', 'Say what to change');
    } finally {
      await app.close();
    }
  });

  test('(f) the receipts are still there after a restart', async () => {
    server.enqueue({ file: 'hello.sse' });
    let app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      let page = await openWorkspace(app);
      await openItem(page, PLAN_FEATURE);
      await nextBar(page).getByRole('button', { name: 'Approve plan', exact: true }).click();
      await expect(page.locator('.receipt--green', { hasText: 'Approved the plan' })).toBeVisible();
      await expect(
        page.locator('.chat-msg--assistant .chat-msg__card', { hasText: 'Hello there.' }),
      ).toBeVisible();

      await app.close();
      app = await launchApp(fixture.userData, fakeModelEnv(server.url));
      page = await openWorkspace(app);
      await openItem(page, PLAN_FEATURE);
      await expect(page.locator('.receipt--green', { hasText: 'Approved the plan' })).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('(g) a shipped feature shows the green bar with Start next feature, Open pull request and Copy ticket', async () => {
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await openItem(page, DONE_FEATURE);
      await expect(nextBar(page)).toHaveClass(/next-bar--green/);
      await expect(nextBar(page)).toContainText('Shipped. Start the next feature?');
      // The closed bar offers three buttons in order (p6-next-feature-and-walk, D61, AC4).
      await expect(nextBar(page).getByRole('button')).toHaveText([
        'Start next feature',
        'Open pull request',
        'Copy ticket',
      ]);
      await expect(
        nextBar(page).getByRole('button', { name: 'Copy ticket', exact: true }),
      ).toBeVisible();
    } finally {
      await app.close();
    }
  });

  // (h) The chat keeps room (Design §6, AC12): the automatic cap on a stored open state after a reload, the user's cap
  // after an Expand and a drag, and the stored height at a taller window.
  test('(h) at 1280 by 800 with a stored open state the pane starts collapsed and the chat keeps room; Expand opens it; a drag stops at the cap; a taller window shows the stored height', async () => {
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      let page = await openWorkspace(app);
      await openItem(page, PLAN_FEATURE);
      await page.evaluate(() => {
        const storage = (globalThis as unknown as PageGlobals).localStorage;
        storage.setItem('harness.docsPane.collapsed', '0');
        storage.setItem('harness.docsPane.height', '300');
      });
      await page.reload();
      page = await openWorkspace(app);
      await openItem(page, PLAN_FEATURE);

      const docs = page.getByRole('region', { name: 'Feature documents' });
      const separator = docs.getByRole('separator', { name: 'Resize documents' });
      const layout = () =>
        page.evaluate(() => {
          const g = globalThis as unknown as PageGlobals;
          const rect = (selector: string) =>
            g.document.querySelector(selector)?.getBoundingClientRect() ?? null;
          const box = rect('.message-box');
          return {
            innerHeight: g.innerHeight,
            chat: rect('.chat')?.height ?? 0,
            boxBottom: box === null ? Number.POSITIVE_INFINITY : box.bottom,
            body: rect('.docs-preview__body')?.height ?? 0,
          };
        });

      // Ask for 1280 by 800 and read the content height the window really got: a runner's display may give less.
      const reachedHeight = await app.evaluate(({ BrowserWindow }) => {
        const main = BrowserWindow.getAllWindows()[0];
        main?.setContentSize(1280, 800);
        return main?.getContentSize()[1] ?? 0;
      });
      const at800 = reachedHeight >= 800;
      // The 800 px checks below need a window that really is 800 px tall. Where it is not, they are not run, and the
      // reason is recorded on the test; nothing is lowered (160 px and 120 px stay as they are).
      const short = `the window reached ${reachedHeight} px of content height, not 800 px, so the 800 px checks are not run`;
      if (!at800) test.info().annotations.push({ type: 'not checked', description: short });
      await expect
        .poll(async () => (await layout()).innerHeight, { timeout: 5000 })
        .toBeLessThanOrEqual(reachedHeight);

      if (at800) {
        // Stored open, at 1280 by 800: the app's own choice collapses the pane, so the chat keeps 160 px.
        await expect(docs.getByRole('tabpanel')).toHaveCount(0);
        const collapsed = await layout();
        expect(collapsed.chat).toBeGreaterThanOrEqual(160);
        expect(collapsed.boxBottom).toBeLessThanOrEqual(collapsed.innerHeight);
      }

      // Expand is the user's choice: the pane opens with a body of at least 120 px at any height (the user's cap is never
      // below 120 px). The box stays in the window only at 800 px, where the free height is known to be enough.
      await docs.getByRole('button', { name: 'Expand', exact: true }).click();
      await expect(docs.getByRole('tabpanel')).toBeVisible();
      const opened = await layout();
      expect(opened.body).toBeGreaterThanOrEqual(120);
      if (at800) expect(opened.boxBottom).toBeLessThanOrEqual(opened.innerHeight);
      else
        test.info().annotations.push({
          type: 'not checked',
          description: `box inside the window: ${short}`,
        });
      // Expand does not lower the stored height.
      expect(
        await page.evaluate(() =>
          (globalThis as unknown as PageGlobals).localStorage.getItem('harness.docsPane.height'),
        ),
      ).toBe('300');

      // A taller window shows the stored height (the cap is above it).
      // The window's own content size is read right after the resize, so a display that cannot give 1100 px skips here.
      const reached = await app.evaluate(({ BrowserWindow }) => {
        const main = BrowserWindow.getAllWindows()[0];
        main?.setContentSize(1280, 1100);
        return main?.getContentSize()[1] ?? 0;
      });
      if (reached < 1100) {
        test.skip(true, 'this display cannot give the window a content height of 1100 px');
      }
      // The body follows the resize once React has measured it, so the value is polled, not read once.
      await expect
        .poll(async () => Math.abs((await layout()).body - 300), { timeout: 5000 })
        .toBeLessThanOrEqual(1);

      // Back at 800 px, a drag on the separator stops at the cap in force.
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800);
      });
      await expect.poll(async () => (await layout()).innerHeight).toBeLessThanOrEqual(800);
      await expect(separator).toBeVisible();
      const handle = await separator.boundingBox();
      if (handle === null) throw new Error('the separator has no box');
      const x = handle.x + handle.width / 2;
      const y = handle.y + handle.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 400, { steps: 8 });
      await page.mouse.up();
      const max = Number(await separator.getAttribute('aria-valuemax'));
      await expect(separator).toHaveAttribute('aria-valuenow', String(max));
      expect(max).toBeLessThan(300);
      const dragged = await layout();
      if (at800) expect(dragged.boxBottom).toBeLessThanOrEqual(dragged.innerHeight);
      else
        test.info().annotations.push({
          type: 'not checked',
          description: `box inside the window after the drag: ${short}`,
        });
    } finally {
      await app.close();
    }
  });
});
