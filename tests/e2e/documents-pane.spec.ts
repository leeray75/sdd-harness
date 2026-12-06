import { createHash } from 'node:crypto';
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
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

// The documents pane in the built app (p6-documents-pane, D57, AC1 to AC7 and AC9). The store is seeded through
// HARNESS_USER_DATA (a temp folder). One project, Docs, has two features: feat-docs (PLAN.md approved, SPECS.md drafted,
// tasks.md, SUBTASK.md) and a chat-only session, Old chat, with one message. The screenshot of (g) goes to test-results/.

const root = join(__dirname, '..', '..');
const DOCS_ID = '4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const FEATURE = 'feat-docs';
const CHAT_ID = '0f8c2a6e-1b3d-4c5e-8f70-123456789abc';
const CHAT_TITLE = 'Old chat';
const CHAT_MESSAGE = 'Hello from the chat';
/** The window's content size of the design capture. */
const SHOT_SIZE = { width: 1440, height: 900 };
const SHOTS = join(root, 'test-results', 'documents-pane');
/** The time a change on disk may take to reach the pane (AC3). */
const LIVE_MS = 2000;
const SUBTASK_TEXT = '# Child ticket\n\nCopy **this** text exactly.\n';

interface Fixture {
  userData: string;
  project: string;
  cleanup(): void;
}

function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-docs-')));
  const userData = join(base, 'user-data');
  const project = join(base, 'docs-project');
  for (const folder of [userData, project]) mkdirSync(folder, { recursive: true });
  return {
    userData,
    project,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

/** Writes the store with the one project and the default rules. */
function seedStore(fixture: Fixture): void {
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [
      {
        id: DOCS_ID,
        name: 'Docs',
        environment: { kind: 'local' },
        root: fixture.project,
        rules,
      },
    ],
  };
  writeFileSync(join(fixture.userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
}

/** A SPECS.md with one goal and one acceptance criterion, in draft. */
function specsText(): string {
  return '---\nstatus: draft\nticket:\n---\n\n# Feature docs\n\n## Goals\n\n- **G1:** one\n\n## Acceptance criteria\n\n- **AC1:** two\n';
}

/** The feature's folder, created with its documents: PLAN.md approved, SPECS.md drafted, tasks.md and SUBTASK.md. */
function seedFeature(fixture: Fixture): string {
  const folder = join(fixture.project, 'docs', 'specs', FEATURE);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'PLAN.md'), '# Plan\n\nStatus: approved\n');
  const specs = specsText();
  writeFileSync(join(folder, 'SPECS.md'), specs);
  writeFileSync(
    join(folder, 'tasks.md'),
    '# Tasks\n\n- [ ] **T1: First task.** Do it.\n- [ ] **T2: Second task.** Do it.\n',
  );
  writeFileSync(join(folder, 'SUBTASK.md'), SUBTASK_TEXT);
  return specs;
}

/** A chat-only session, written as the store writes it: one JSON-lines file with its header and one user message. */
function seedChat(fixture: Fixture): void {
  const folder = join(fixture.userData, 'sessions', DOCS_ID);
  mkdirSync(folder, { recursive: true });
  const lines = [
    JSON.stringify({
      v: 1,
      kind: 'session',
      id: CHAT_ID,
      project: DOCS_ID,
      feature: null,
      title: CHAT_TITLE,
      created: Date.now() - 60_000,
    }),
    JSON.stringify({
      kind: 'message',
      id: '00000000-0000-4000-8000-000000000001',
      role: 'user',
      text: CHAT_MESSAGE,
      at: Date.now() - 30_000,
    }),
  ];
  writeFileSync(join(folder, `${CHAT_ID}.jsonl`), `${lines.join('\n')}\n`, 'utf8');
}

/** Writes the approval lock for the feature: the hash of its SPECS.md, not in editing (D36). */
function approveSpecs(fixture: Fixture, text: string): void {
  const state = {
    version: 1,
    feature: FEATURE,
    sha256: createHash('sha256').update(text, 'utf8').digest('hex'),
    approvedAt: new Date().toISOString(),
    editing: false,
  };
  writeFileSync(
    join(fixture.project, 'docs', 'specs', '.sdd-state.json'),
    `${JSON.stringify(state, null, 2)}\n`,
  );
}

/** Launches the built app with the store folder. */
async function launchApp(userData: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values for these must not change the run.
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key === 'HARNESS_SPIKE_ROOT' || key === 'HARNESS_USER_DATA') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  return electron.launch({ args: [root], cwd: root, env });
}

async function openPage(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return page;
}

/** Opens the Workspace from the rail. */
async function openWorkspace(page: Page): Promise<void> {
  const rail = page.getByRole('navigation', { name: 'Main' });
  await rail.getByRole('button', { name: 'Workspace', exact: true }).click();
}

/** The Workspace sidebar, by its landmark name. */
function sidebar(page: Page) {
  return page.getByRole('complementary', { name: 'Features' });
}

/** The documents pane: its section, by its name. */
function pane(page: Page) {
  return page.getByRole('region', { name: 'Feature documents' });
}

/** The pane's tabs, in order. */
function tabs(page: Page) {
  return pane(page).getByRole('tablist', { name: 'Documents' }).getByRole('tab');
}

/** The selected tab. */
function selectedTab(page: Page) {
  return pane(page).getByRole('tab', { selected: true });
}

/** The preview body of a tab, by its name. */
function preview(page: Page, name: string) {
  return pane(page).locator(`[aria-label="${name} preview"]`);
}

/** Opens the feature from the sidebar. */
async function openFeature(page: Page): Promise<void> {
  await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
}

/** The renderer's localStorage, typed for this Node-side file. */
interface RendererStorage {
  localStorage: {
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
    clear(): void;
  };
}

/** Reloads the window, and opens the Workspace on the feature again. */
async function reopen(page: Page): Promise<void> {
  await page.reload();
  await openWorkspace(page);
  await openFeature(page);
}

/**
 * Opens the pane before a test reads the preview: a stored open state, at the default height, then an explicit Expand
 * after the load. A stored open state alone is not an explicit action, and at the default window the automatic cap
 * collapses the pane (Design §6 "The chat keeps room"), so the click is what opens it. No test relies on the default;
 * (h) checks the default on its own.
 */
async function openPanel(page: Page): Promise<void> {
  await page.evaluate(() => {
    const storage = (globalThis as unknown as RendererStorage).localStorage;
    storage.setItem('harness.docsPane.collapsed', '0');
    storage.removeItem('harness.docsPane.height');
  });
  await reopen(page);
  if ((await pane(page).getByRole('tabpanel').count()) === 0) {
    await pane(page).getByRole('button', { name: 'Expand', exact: true }).click();
  }
  await expect(pane(page).getByRole('tabpanel')).toBeVisible();
}

test('(a) the New item shows six dashed tabs; a chat-only session shows the Story from its message; a feature shows Spec selected, needing approval', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeature(fixture);
  seedChat(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);

    await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
    await expect(tabs(page)).toHaveCount(6);
    for (let index = 0; index < 6; index += 1) {
      await expect(tabs(page).nth(index)).toBeDisabled();
    }

    await sidebar(page).locator('.ws-item', { hasText: CHAT_TITLE }).click();
    await expect(tabs(page).nth(0)).toContainText('from your message');
    await expect(tabs(page).nth(0)).toBeEnabled();
    for (let index = 1; index < 6; index += 1) {
      await expect(tabs(page).nth(index)).toBeDisabled();
    }

    await openFeature(page);
    await expect(selectedTab(page)).toContainText('Spec');
    await expect(selectedTab(page)).toContainText('needs your approval');
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(b) a SPECS.md line written on disk shows in the pane within 2 s', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeature(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openPanel(page);
    await expect(preview(page, 'Spec')).toContainText('Feature docs');
    appendFileSync(
      join(fixture.project, 'docs', 'specs', FEATURE, 'SPECS.md'),
      '- **AC2:** a fresh acceptance line\n',
    );
    await expect(preview(page, 'Spec')).toContainText('a fresh acceptance line', {
      timeout: LIVE_MS,
    });
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(c) the block of the new line carries the "new" label after the change', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeature(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openPanel(page);
    await expect(preview(page, 'Spec')).toContainText('Feature docs');
    appendFileSync(
      join(fixture.project, 'docs', 'specs', FEATURE, 'SPECS.md'),
      '- **AC2:** a fresh acceptance line\n',
    );
    const changed = pane(page).locator('.md-block--changed', {
      hasText: 'a fresh acceptance line',
    });
    await expect(changed).toHaveCount(1, { timeout: LIVE_MS });
    await expect(changed.getByLabel('new or changed')).toHaveText('new');
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(d) a picked tab stays until the stage changes: after the spec is approved the pane shows Tasks', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  const specs = seedFeature(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await openFeature(page);
    await expect(selectedTab(page)).toContainText('Spec');
    await pane(page).getByRole('tab', { name: /^Plan/ }).click();
    await expect(selectedTab(page)).toContainText('Plan');
    approveSpecs(fixture, specs);
    await expect(selectedTab(page)).toContainText('Tasks', { timeout: LIVE_MS });
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(e) collapse hides the panel and keeps the tabs; expand restores it; the separator moves by 16 px and the height survives a reload', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeature(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openPanel(page);

    await pane(page).getByRole('button', { name: 'Collapse', exact: true }).click();
    await expect(pane(page).getByRole('tabpanel')).toHaveCount(0);
    await expect(tabs(page)).toHaveCount(6);

    await pane(page).getByRole('button', { name: 'Expand', exact: true }).click();
    await expect(pane(page).getByRole('tabpanel')).toBeVisible();

    const separator = pane(page).getByRole('separator', { name: 'Resize documents' });
    const before = Number(await separator.getAttribute('aria-valuenow'));
    await separator.focus();
    await page.keyboard.press('ArrowUp');
    await expect(separator).toHaveAttribute('aria-valuenow', String(before - 16));
    const saved = Number(await separator.getAttribute('aria-valuenow'));

    await page.reload();
    await openWorkspace(page);
    await openFeature(page);
    // After a reload the automatic cap decides, so the pane is opened again by an explicit Expand.
    if ((await pane(page).getByRole('tabpanel').count()) === 0) {
      await pane(page).getByRole('button', { name: 'Expand', exact: true }).click();
    }
    await expect(pane(page).getByRole('separator', { name: 'Resize documents' })).toHaveAttribute(
      'aria-valuenow',
      String(saved),
    );
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(f) the Ticket tab copies SUBTASK.md exactly to the clipboard', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeature(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openPanel(page);
    await pane(page)
      .getByRole('tab', { name: /^Ticket/ })
      .click();
    await expect(preview(page, 'Ticket')).toContainText('Child ticket');
    // The text the window hands to the clipboard is recorded here too, so the exact copy is checked even where the
    // system clipboard cannot be read back.
    await page.evaluate(() => {
      type Clipboard = { writeText(text: string): Promise<void> };
      const scope = globalThis as unknown as {
        __handedToClipboard: string[];
        navigator: { clipboard: Clipboard };
      };
      const handed: string[] = [];
      scope.__handedToClipboard = handed;
      const clipboard = scope.navigator.clipboard;
      const original = clipboard.writeText.bind(clipboard);
      clipboard.writeText = (text: string) => {
        handed.push(text);
        return original(text);
      };
    });
    await pane(page).getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(pane(page).getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
    const handed = await page.evaluate(
      () => (globalThis as unknown as { __handedToClipboard: string[] }).__handedToClipboard,
    );
    expect(handed).toEqual([SUBTASK_TEXT]);
    // The copy is async, so the main-process read is polled, as the chat Copy test does. Windows stores a copied text
    // with CRLF line endings (Chromium's web clipboard converts the newlines), so the read is compared with LF.
    await expect
      .poll(async () =>
        (await app.evaluate(({ clipboard }) => clipboard.readText())).replace(/\r\n/g, '\n'),
      )
      .toBe(SUBTASK_TEXT);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(h) with nothing saved, the pane starts collapsed under 800 px, and at 820 px the automatic cap collapses it too; at 1100 px it starts expanded', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeature(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await openFeature(page);
    const setContentHeight = async (height: number): Promise<void> => {
      await app.evaluate(
        ({ BrowserWindow }, size) => {
          BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
        },
        { width: 1280, height },
      );
    };
    const clearSaved = async (): Promise<void> => {
      await page.evaluate(() => (globalThis as unknown as RendererStorage).localStorage.clear());
    };
    const innerHeight = (): Promise<number> =>
      page.evaluate(() => (globalThis as unknown as { innerHeight: number }).innerHeight);

    // Under 800 px: nothing saved, so the pane starts collapsed, with its tabs and no panel.
    await clearSaved();
    await setContentHeight(700);
    await reopen(page);
    expect(await innerHeight()).toBeLessThan(800);
    await expect(tabs(page)).toHaveCount(6);
    await expect(pane(page).getByRole('tabpanel')).toHaveCount(0);
    await expect(pane(page).getByRole('button', { name: 'Expand', exact: true })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    // At 820 px: nothing saved, but the automatic cap (the chat keeps 160 px) leaves less than the 120 px minimum body, so
    // the pane still starts collapsed (Design §6 "The chat keeps room").
    await clearSaved();
    await setContentHeight(820);
    await reopen(page);
    if ((await innerHeight()) < 800) {
      test.skip(true, 'this display cannot give the window a content height of 800 px');
    }
    await expect(pane(page).getByRole('tabpanel')).toHaveCount(0);
    await expect(pane(page).getByRole('button', { name: 'Expand', exact: true })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    // At 1100 px: nothing saved, the automatic cap is above 210 px, so the pane starts expanded at the default 210 px.
    await clearSaved();
    await setContentHeight(1100);
    await reopen(page);
    if ((await innerHeight()) < 1000) {
      test.skip(true, 'this display cannot give the window a content height of 1100 px');
    }
    await expect(pane(page).getByRole('tabpanel')).toBeVisible();
    await expect(pane(page).getByRole('separator', { name: 'Resize documents' })).toHaveAttribute(
      'aria-valuenow',
      '210',
    );
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(g) a 1440 by 900 screenshot of the Spec stage is saved under test-results/documents-pane', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeature(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await openFeature(page);
    await expect(selectedTab(page)).toContainText('Spec');
    await app.evaluate(({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
    }, SHOT_SIZE);
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, 'spec-stage-1440x900.png') });
  } finally {
    await app.close();
    fixture.cleanup();
  }
});
