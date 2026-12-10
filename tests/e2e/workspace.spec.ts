import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';

// The Workspace page in the built app (p5-workspace-shell, D50). The store is seeded through HARNESS_USER_DATA (an
// unpackaged-only override, a temp folder here): alpha, with an open feat-a and a closed old-b; beta, with a planning
// plan-c; and gone, an SSH project on a saved server that cannot be reached (127.0.0.1:1, no pinned host key), so it
// is unreachable. A project on this computer is always reachable (D43), even with a missing root, so gone cannot be
// a local project. Every click is real Playwright input.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
const BETA_ID = '6b4f5c7d-8e9a-4b02-9c2d-3e4f5a6b7c8d';
const GONE_ID = '7c5a6d8e-9f0b-4c13-8d3e-4f5a6b7c8d9e';
const SERVER_ID = '8d6b7e9f-0a1c-4d24-9e4f-5a6b7c8d9e0f';

const DAY = 24 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Temp folders for one test. Every path is resolved, so a Windows short name never differs from the store's. */
interface Fixture {
  userData: string;
  alpha: string;
  beta: string;
  cleanup(): void;
}

function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-workspace-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  const beta = join(base, 'beta');
  for (const folder of [userData, alpha, beta]) mkdirSync(folder, { recursive: true });
  return {
    userData,
    alpha,
    beta,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

/** The root of gone on its server. The server is never reached, so the folder need not exist. */
const GONE_ROOT = '/srv/gone';

/**
 * Writes the store file in the store's own format: version 1 and the projects, with the default rules; and the saved
 * server of gone, on a port nothing listens on, with no pinned host key. Its connect fails at once: unreachable.
 */
function seedStore(fixture: Fixture): void {
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [
      { id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: fixture.alpha, rules },
      { id: BETA_ID, name: 'Beta', environment: { kind: 'local' }, root: fixture.beta, rules },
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

/** Alpha: feat-a has a SPECS.md and no approval lock (spec-drafted, needs you); old-b is shipped 10 days ago. */
function seedAlpha(fixture: Fixture): void {
  const open = join(fixture.alpha, 'docs', 'specs', 'feat-a');
  mkdirSync(open, { recursive: true });
  writeFileSync(
    join(open, 'SPECS.md'),
    '---\nstatus: draft\nticket:\n---\n\n# Feature A\n\n## Goals\n\n- **G1:** one\n\n## Acceptance criteria\n\n- **AC1:** two\n',
  );
  const closed = join(fixture.alpha, 'docs', 'specs', 'old-b');
  mkdirSync(closed, { recursive: true });
  const summary = join(closed, 'SUMMARY.md');
  writeFileSync(summary, '# Old B\n\nShipped.\n');
  const tenDaysAgo = (Date.now() - 10 * DAY) / 1000;
  utimesSync(summary, tenDaysAgo, tenDaysAgo);
}

/** Beta: plan-c has a PLAN.md that is not approved (planning). */
function seedBeta(fixture: Fixture): void {
  const folder = join(fixture.beta, 'docs', 'specs', 'plan-c');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'PLAN.md'), '# Plan C\n\nStatus: draft\n');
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

/** The Workspace sidebar, by its landmark name. */
function sidebar(page: Page) {
  return page.getByRole('complementary', { name: 'Features' });
}

/** The switcher's trigger: the one button with a listbox popup. */
function switcherTrigger(page: Page) {
  return page.locator('button[aria-haspopup="listbox"]');
}

/** The card whose heading is the project's name. */
function cardNamed(page: Page, name: string) {
  return page.locator('article', {
    has: page.getByRole('heading', { name, exact: true }),
  });
}

/** The Ctrl key on Windows and Linux, Cmd on macOS, for the shortcuts. */
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

test('the Workspace: navigation, the sidebar lists, the switcher, the shortcuts, the read-only project and Continue planning', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedAlpha(fixture);
  seedBeta(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);

    // 1. Open the Workspace from the rail. All four rail items are enabled (D50).
    const rail = page.getByRole('navigation', { name: 'Main' });
    for (const name of ['Workspace', 'Builds', 'Projects', 'Models']) {
      await expect(rail.getByRole('button', { name, exact: true })).toBeEnabled();
    }
    await rail.getByRole('button', { name: 'Workspace', exact: true }).click();
    // At 1024 px and wider the sidebar shows and the rail does not.
    await expect(sidebar(page)).toBeVisible();
    await expect(rail).toBeHidden();

    // 2. The title bar names the project and its location; the location is the current crumb.
    const location = page.getByRole('navigation', { name: 'Location' });
    await expect(location).toContainText('Alpha');
    await expect(location.locator('[aria-current="page"]')).toHaveText(fixture.alpha);

    // The sidebar: the switcher on Alpha, New feature, search, In progress and History.
    await expect(switcherTrigger(page)).toContainText('Alpha');
    await expect(
      sidebar(page).getByRole('button', { name: 'New feature', exact: true }),
    ).toBeEnabled();
    await expect(
      sidebar(page).getByRole('searchbox', { name: 'Search features and chats' }),
    ).toBeVisible();
    const featA = sidebar(page).locator('.ws-item', { hasText: 'feat-a' });
    await expect(featA.getByText('needs you', { exact: true })).toBeVisible();
    await expect(featA.getByText('Approve the spec', { exact: true })).toBeVisible();
    await expect(sidebar(page).getByRole('heading', { name: 'In progress' })).toBeVisible();
    const tenDaysAgo = new Date(Date.now() - 10 * DAY);
    await expect(
      sidebar(page)
        .locator('.ws-history__item', { hasText: 'old-b' })
        .getByText(`shipped · ${MONTHS[tenDaysAgo.getMonth()]} ${tenDaysAgo.getDate()}`, {
          exact: true,
        }),
    ).toBeVisible();
    await expect(sidebar(page).getByRole('heading', { name: 'History' })).toBeVisible();

    // The main column: the header reads the empty prompt, and the chat region is there.
    await expect(
      page.getByRole('heading', { name: 'Pick a feature or start a new one', level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Chat' })).toBeVisible();

    // 3. Switch to Beta with the switcher, by the keyboard: Enter opens it, Down moves, Enter picks.
    await switcherTrigger(page).focus();
    await page.keyboard.press('Enter');
    const listbox = page.getByRole('listbox', { name: 'Projects' });
    await expect(listbox).toBeFocused();
    await expect(page.getByRole('option', { name: /^Alpha/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(listbox).toBeHidden();
    await expect(switcherTrigger(page)).toBeFocused();
    await expect(switcherTrigger(page)).toContainText('Beta');
    await expect(location.locator('[aria-current="page"]')).toHaveText(fixture.beta);
    const planC = sidebar(page).locator('.ws-item', { hasText: 'plan-c' });
    await expect(planC.getByText('planning', { exact: true })).toBeVisible();
    await expect(planC.getByText('Planning with you', { exact: true })).toBeVisible();

    // 4. Select the feature: the h1 takes its name, and the item is the active one.
    await planC.click();
    await expect(
      page.getByRole('heading', { name: 'plan-c', level: 1, exact: true }),
    ).toBeVisible();
    await expect(planC).toHaveAttribute('aria-current', 'true');

    // 5. Search filters both lists by name, ignoring case; a query with no match says so.
    const search = sidebar(page).getByRole('searchbox', { name: 'Search features and chats' });
    await search.fill('PLAN');
    await expect(planC).toBeVisible();
    await search.fill('zzz');
    await expect(sidebar(page).getByText('No features match').first()).toBeVisible();
    await expect(planC).toBeHidden();
    await search.fill('');

    // 6. Ctrl/Cmd+N adds and selects the New feature item, and the h1 reads New feature.
    await page.keyboard.press(`${MOD}+n`);
    const newItem = sidebar(page).locator('.ws-item', { hasText: 'Pick where it comes from' });
    await expect(newItem).toHaveAttribute('aria-current', 'true');
    await expect(newItem.getByText('start', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'New feature', level: 1, exact: true }),
    ).toBeVisible();

    // 7. Ctrl/Cmd+P opens the switcher; Esc closes it and gives focus back to the trigger.
    await page.keyboard.press(`${MOD}+p`);
    await expect(listbox).toBeVisible();
    await expect(listbox).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(listbox).toBeHidden();
    await expect(switcherTrigger(page)).toBeFocused();

    // A click outside also closes it, and gives focus back to the trigger.
    await switcherTrigger(page).click();
    await expect(listbox).toBeVisible();
    await page.getByRole('region', { name: 'Chat' }).click();
    await expect(listbox).toBeHidden();
    await expect(switcherTrigger(page)).toBeFocused();

    // 8. Pick the unreachable project: the switcher says so, the banner shows, New feature is disabled.
    await switcherTrigger(page).click();
    await expect(page.getByRole('option', { name: /^Gone/ })).toContainText(
      "Can't reach the folder",
    );
    await page.getByRole('option', { name: /^Gone/ }).click();
    await expect(switcherTrigger(page)).toContainText('Gone');
    await expect(
      page.getByText("Can't reach the folder. Read-only until it reconnects."),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Chat' })).toBeVisible();
    const reason = "The project's folder can't be reached. Reconnect to start a feature.";
    const newFeature = sidebar(page).getByRole('button', { name: 'New feature', exact: true });
    await expect(newFeature).toBeDisabled();
    await expect(newFeature).toHaveAttribute('title', reason);
    await expect(newFeature).toHaveAccessibleDescription(reason);
    // The banner has its Reconnect button.
    await expect(
      page.locator('.workspace__banner').getByRole('button', { name: 'Reconnect' }),
    ).toBeVisible();

    // 9. Go to Projects through All projects, then Continue planning on Beta opens the Workspace on plan-c.
    await switcherTrigger(page).click();
    await page.getByRole('button', { name: 'All projects', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
    ).toBeVisible();
    await expect(rail.getByRole('button', { name: 'Projects', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const beta = cardNamed(page, 'Beta');
    await beta.getByRole('button', { name: 'Continue planning', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'plan-c', level: 1, exact: true }),
    ).toBeVisible();
    await expect(switcherTrigger(page)).toContainText('Beta');

    // 10. Models & settings opens Models, and the rail opens Builds.
    await sidebar(page).getByRole('button', { name: 'Models & settings' }).click();
    await expect(
      page.getByRole('heading', { name: 'Models and agents', level: 1, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Who does what', level: 2, exact: true }),
    ).toBeVisible();
    await rail.getByRole('button', { name: 'Builds', exact: true }).click();
    // The Builds page (p7-tasks-panel) shows its empty state: this feature has no build.
    await expect(page.getByRole('heading', { name: /^No build (to show|yet)$/ })).toBeVisible();
    await expect(rail.getByRole('button', { name: 'Builds', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  } finally {
    await app.close();
    fixture.cleanup();
  }
});
