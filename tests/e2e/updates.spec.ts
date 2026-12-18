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

// The app updates in the built app (p9-auto-update, AC8). The app runs with a fake updater: the test-data folder holds
// `update-fake.json`, which the app reads only in an unpackaged run (src/main/update/fake.ts). So no test reaches GitHub. The
// check is started from the action menu (Check for updates). The release page is never opened for real: the main process's
// shell.openExternal is replaced in the test, and the test reads the address it was given.

const root = join(__dirname, '..', '..');
const MENU_KEY = process.platform === 'darwin' ? 'Meta+K' : 'Control+K';
const RELEASE_PAGE = 'https://github.com/leeray75/sdd-harness/releases/tag/v0.3.0';

interface Scenario {
  scenario: 'none' | 'available' | 'ready' | 'error';
  mode: 'in-place' | 'notify';
  version: string;
  notes: string;
}

interface Fixture {
  userData: string;
  cleanup(): void;
}

/**
 * A temp app-data folder with the fake updater's fixture, and no projects. The automatic check is off unless asked for, so
 * the first check at 10 seconds does not change the bar while a test reads it: each check here is started by the test.
 */
function makeFixture(scenario: Scenario, autoCheck = false): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-updates-')));
  const userData = join(base, 'user-data');
  mkdirSync(userData, { recursive: true });
  writeFileSync(join(userData, 'update-fake.json'), `${JSON.stringify(scenario, null, 2)}\n`);
  writeFileSync(
    join(userData, 'update-settings.json'),
    `${JSON.stringify({ version: 1, autoCheck }, null, 2)}\n`,
  );
  return { userData, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/** Starts the built app on the fixture's folder, with no dev project and no spike variables. */
async function launchWith(userData: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key.startsWith('HARNESS_SPIKE_') || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_AGENT_SPIKE' || key === 'HARNESS_GALLERY') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  return electron.launch({ args: [root], cwd: root, env });
}

/** The first window, at the Projects page. */
async function firstPage(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await expect(
    page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
  ).toBeVisible();
  return page;
}

/** Runs Check for updates from the action menu (AC7). */
async function checkFromMenu(page: Page): Promise<void> {
  await page.keyboard.press(MENU_KEY);
  const menu = page.getByRole('dialog', { name: 'Actions' });
  await expect(menu).toBeVisible();
  await menu.getByRole('option', { name: 'Check for updates', exact: true }).click();
}

test.describe("the update bar and What's new (AC8)", () => {
  test("the ready bar offers Restart to update, opens What's new as text, and Dismiss hides it", async () => {
    const fixture = makeFixture({
      scenario: 'ready',
      mode: 'in-place',
      version: '0.2.0',
      notes: '<h2>Fixes</h2><p>One &amp; two</p><script>window.hacked = true</script>',
    });
    const app = await launchWith(fixture.userData);
    try {
      const page = await firstPage(app);
      await checkFromMenu(page);

      const bar = page.locator('.update-bar');
      await expect(bar).toContainText('Version 0.2.0 is ready. Restart to update.');
      await expect(
        bar.getByRole('button', { name: 'Restart to update', exact: true }),
      ).toBeVisible();
      await expect(bar.getByRole('button', { name: 'Open release page', exact: true })).toHaveCount(
        0,
      );

      // Restart is accepted in the ready state; the fake installs nothing, so the app stays open and the bar stays.
      await bar.getByRole('button', { name: 'Restart to update', exact: true }).click();
      await expect(page.locator('.update-bar__alert')).toHaveCount(0);

      await bar.getByRole('button', { name: "What's new", exact: true }).click();
      const dialog = page.getByRole('dialog', { name: "What's new in 0.2.0" });
      await expect(dialog).toBeVisible();
      const notes = dialog.getByRole('region', { name: 'Release notes', exact: true });
      await expect(notes).toContainText('One & two');
      // The notes are text only: no HTML from them is rendered, not even a heading or a script.
      await expect(notes.locator('h2')).toHaveCount(0);
      await expect(notes.locator('script')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      await bar.getByRole('button', { name: 'Dismiss', exact: true }).click();
      await expect(page.locator('.update-bar')).toHaveCount(0);
    } finally {
      await app.close();
      fixture.cleanup();
    }
  });

  test('the available bar opens the release page of the version on offer', async () => {
    const fixture = makeFixture({
      scenario: 'available',
      mode: 'notify',
      version: '0.3.0',
      notes: '<p>New things</p>',
    });
    const app = await launchWith(fixture.userData);
    try {
      const page = await firstPage(app);
      // The main process's shell is replaced for the test, so the address is recorded and nothing opens.
      await app.evaluate(({ shell }) => {
        const opened: string[] = [];
        (globalThis as unknown as { __opened: string[] }).__opened = opened;
        (shell as unknown as { openExternal: (url: string) => Promise<void> }).openExternal = (
          url: string,
        ) => {
          opened.push(url);
          return Promise.resolve();
        };
      });
      await checkFromMenu(page);

      const bar = page.locator('.update-bar');
      await expect(bar).toContainText('Version 0.3.0 is available.');
      await expect(bar.getByRole('button', { name: 'Restart to update', exact: true })).toHaveCount(
        0,
      );
      await bar.getByRole('button', { name: 'Open release page', exact: true }).click();

      await expect
        .poll(() => app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened))
        .toEqual([RELEASE_PAGE]);
    } finally {
      await app.close();
      fixture.cleanup();
    }
  });
});

test.describe('the Updates section and the menu entry (AC7)', () => {
  test('the automatic-check checkbox is real and saved, and Check now reports the result', async () => {
    const fixture = makeFixture({
      scenario: 'none',
      mode: 'notify',
      version: '0.1.0',
      notes: '',
    });
    const app = await launchWith(fixture.userData);
    try {
      const page = await firstPage(app);
      await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('button', { name: 'Models', exact: true })
        .click();
      await page
        .getByRole('navigation', { name: 'Settings sections' })
        .getByRole('button', { name: 'Usage and budgets', exact: true })
        .click();

      const section = page.getByRole('region', { name: 'Updates', exact: true });
      await expect(section.getByText('Not checked yet')).toBeVisible();
      // The fixture turns the automatic check off, so the box starts unchecked; it is then saved both ways.
      const checkbox = section.getByRole('checkbox', {
        name: 'Check for updates automatically',
        exact: true,
      });
      await expect(checkbox).not.toBeChecked();
      await checkbox.check();
      await expect(checkbox).toBeChecked();
      await checkbox.uncheck();
      await expect(checkbox).not.toBeChecked();

      await section.getByRole('button', { name: 'Check now', exact: true }).click();
      // Scoped to the section: the announcer repeats the same text outside it.
      await expect(section.getByText(/up to date \(0\.1\.0\)/)).toBeVisible();
    } finally {
      await app.close();
      fixture.cleanup();
    }
  });

  test('the menu entry is listed and its result is a status line', async () => {
    const fixture = makeFixture({
      scenario: 'error',
      mode: 'notify',
      version: '0.1.0',
      notes: '',
    });
    const app = await launchWith(fixture.userData);
    try {
      const page = await firstPage(app);
      await page.keyboard.press(MENU_KEY);
      const menu = page.getByRole('dialog', { name: 'Actions' });
      await expect(
        menu.getByRole('option', { name: 'Check for updates', exact: true }),
      ).toBeVisible();
      await menu.getByRole('option', { name: 'Check for updates', exact: true }).click();
      // The status line in the main area: the announcer repeats the same text, so the locator is scoped to the line.
      await expect(page.locator('.update-status')).toHaveText("Couldn't check for updates.");
    } finally {
      await app.close();
      fixture.cleanup();
    }
  });
});
