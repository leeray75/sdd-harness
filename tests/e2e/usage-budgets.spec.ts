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

// The Usage and budgets tab in the built app (p9-usage-page-and-budgets, AC11). The model is the local fake server on 127.0.0.1,
// closed in `finally`. The planner is assigned to a server that is not private, so its replies are priced and count toward its
// budget. A seeded record puts that server at $0.7999 of a $1.00 budget this month, just under 80%. The fake reply (hello.sse)
// costs $0.00064 (120 prompt and 34 completion tokens at gpt-4o's list price), so one chat reply takes the server to 80.05%.
// The walk: the figures; a budget with no warning under 80%; a chat past 80%, the bar and the row's word; the bar's link to the
// tab; a price edit that survives a restart; and the removal of the budget, which takes the bar away. Nothing is run here by
// the build; the orchestrator runs it with the user's permission.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '6d4f5a7b-8e9f-4b02-9c3d-3e4f5a6b7c8d';
const SERVER_ID = '8a1b2c3d-4e5f-4061-8a7b-9c0d1e2f3a4b';
const PRIVATE_ID = '9b2c3d4e-5f60-4172-9b8c-0d1e2f3a4b5c';
const SEEDED_SPEND = 799_900_000; // $0.7999 in billionths, the server's cost this month before the walk.

interface Fixture {
  userData: string;
  cleanup(): void;
}

/** A temp app-data folder with the project, the two servers, the planner's assignment and the seeded usage record. */
function makeFixture(serverUrl: string): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-usage-budgets-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  for (const folder of [userData, alpha, join(userData, 'usage')])
    mkdirSync(folder, { recursive: true });
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  writeFileSync(
    join(userData, 'projects.json'),
    `${JSON.stringify({ version: 1, projects: [{ id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules }] }, null, 2)}\n`,
  );
  // The same shape the store writes and reads back (as self-hosted-only.spec.ts seeds it): a format and a hasKey are required.
  const models = {
    version: 1,
    providers: [
      {
        id: SERVER_ID,
        kind: 'server',
        name: 'Local box',
        preset: 'vllm',
        format: 'openai',
        address: serverUrl,
        headers: {},
        private: false,
        hasKey: false,
        lastCheck: null,
      },
      {
        id: PRIVATE_ID,
        kind: 'server',
        name: 'Lab box',
        preset: 'vllm',
        format: 'openai',
        address: 'http://127.0.0.1:9',
        headers: {},
        private: true,
        hasKey: false,
        lastCheck: null,
      },
    ],
    assignments: {
      planner: { model: { provider: SERVER_ID, model: 'gpt-4o' }, backup: null },
    },
  };
  writeFileSync(join(userData, 'models.json'), `${JSON.stringify(models, null, 2)}\n`);
  // One record of this month, counts and ids only: a planner request on the server, with its cost fixed when it was made.
  const at = Date.now();
  const month = new Date(at).toISOString().slice(0, 7);
  const record = {
    kind: 'request',
    at,
    project: ALPHA_ID,
    feature: null,
    session: null,
    build: null,
    job: 'planner',
    providerId: SERVER_ID,
    providerKind: 'server',
    model: 'gpt-4o',
    inputTokens: 100,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cost: SEEDED_SPEND,
  };
  writeFileSync(join(userData, 'usage', `${month}.jsonl`), `${JSON.stringify(record)}\n`);
  return { userData, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/**
 * The app with the saved servers only: no spike variables, so the planner's chat goes to the seeded server by its assignment,
 * as self-hosted-only.spec.ts runs it (a dev model would be priced under no provider and count toward no budget).
 */
async function launchApp(userData: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values must not change the run: the spike variables, the data folder and the test hooks.
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (
      key.startsWith('HARNESS_SPIKE_') ||
      key === 'HARNESS_USER_DATA' ||
      key === 'HARNESS_AGENT_SPIKE'
    )
      continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  return electron.launch({ args: [root], cwd: root, env });
}

/** A screenshot of the window at 1440 by 900 (T11): the tab's look is compared with Providers.png by hand. */
const SHOTS = join(root, 'test-results', 'usage-budgets');
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}-1440x900.png`) });
}

async function openWorkspace(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Workspace', exact: true })
    .click();
  await expect(page.getByRole('complementary', { name: 'Features' })).toBeVisible();
  return page;
}

/**
 * Opens Models and agents, then its Usage and budgets tab. The Workspace hides the rail at this window width, so the page is
 * reached through Models & settings, as usage.spec.ts reaches Builds from the Workspace.
 */
async function openUsage(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Models & settings', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Models', exact: true })
    .click();
  await page.getByRole('button', { name: 'Usage and budgets', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Monthly budgets', level: 2 })).toBeVisible();
}

function budgetsTable(page: Page) {
  return page.getByRole('table', { name: 'Monthly budgets', exact: true });
}

function pricesTable(page: Page) {
  return page.getByRole('table', { name: 'Prices', exact: true });
}

test.describe('the Usage and budgets tab with the fake model server', () => {
  test('shows the figures, warns at 80% and only from it, keeps a price edit through a restart, and removes the budget', async () => {
    const server: FakeSseServer = await startFakeSseServer({ file: 'hello.sse' });
    const fixture = makeFixture(server.url);
    let app: ElectronApplication | null = null;
    try {
      app = await launchApp(fixture.userData);
      let page = await openWorkspace(app);
      await openUsage(page);

      // 1. The figures of the seeded record: the period's total, the server's row with no budget, and the private server's
      //    row with its tokens and no budget control (G3).
      await expect(page.getByText('$0.80 · 100 tokens')).toBeVisible();
      await expect(budgetsTable(page).getByRole('row', { name: /Local box/ })).toContainText(
        'No budget',
      );
      await expect(budgetsTable(page).getByRole('row', { name: /Lab box/ })).not.toContainText(
        'Set budget',
      );
      await expect(page.locator('.usage-bar')).toHaveCount(0);

      // 2. A budget of $1.00. The dialog takes focus in its first field; Escape closes it, changes nothing, and gives the focus
      //    back to the Set budget button (T8). Enter in the field saves. At 79.99% there is no warning and no bar: "On track".
      await page.getByRole('button', { name: 'Set budget for Local box' }).click();
      await expect(
        page.getByRole('dialog', { name: 'Set a monthly budget for Local box' }),
      ).toBeVisible();
      await expect(page.getByLabel('Monthly budget, in US dollars')).toBeFocused();
      await shot(app, page, 'dialog-set-budget');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Set budget for Local box' })).toBeFocused();
      await expect(budgetsTable(page).getByRole('row', { name: /Local box/ })).toContainText(
        'No budget',
      );
      await page.getByRole('button', { name: 'Set budget for Local box' }).click();
      await page.getByLabel('Monthly budget, in US dollars').fill('1.00');
      await page.getByLabel('Monthly budget, in US dollars').press('Enter');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Change for Local box' })).toBeFocused();
      await expect(budgetsTable(page).getByRole('row', { name: /Local box/ })).toContainText(
        '79% · On track',
      );
      await expect(page.locator('.usage-bar')).toHaveCount(0);

      // 3. A chat reply takes the server to 80.05%: the bar appears with the sentence, and the row says "Near the limit".
      await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('button', { name: 'Workspace', exact: true })
        .click();
      await page
        .getByRole('complementary', { name: 'Features' })
        .getByRole('button', { name: 'New feature', exact: true })
        .click();
      await page.getByRole('textbox', { name: 'Message' }).fill('Check the usage.');
      await page.getByRole('textbox', { name: 'Message' }).press('Enter');
      const bar = page.locator('.usage-bar');
      await expect(bar).toContainText(
        "Local box has used 80% of this month's budget ($0.80 of $1.00).",
        {
          timeout: 60_000,
        },
      );

      // The bar above the Workspace, with the page's own column and no padding (O2-2).
      await shot(app, page, 'workspace-warning-bar');

      // 4. The bar's link opens the tab; the row reads "Near the limit".
      await bar.getByRole('button', { name: 'Open Usage and budgets' }).click();
      await expect(
        page.getByRole('button', { name: 'Usage and budgets', exact: true }),
      ).toHaveAttribute('aria-current', 'page');
      await expect(budgetsTable(page).getByRole('row', { name: /Local box/ })).toContainText(
        '80% · Near the limit',
      );

      // The window does not scroll: only the page's own column does (O2-1). The sr-only captions must not extend the document.
      // A string expression runs in the page, as the DOM is not in this project's Node type library.
      const documentSize = () =>
        page.evaluate(
          '({ scrollHeight: document.documentElement.scrollHeight, clientHeight: document.documentElement.clientHeight })',
        ) as Promise<{ scrollHeight: number; clientHeight: number }>;
      const before = await documentSize();
      expect(before.scrollHeight).toBeLessThanOrEqual(before.clientHeight);

      await shot(app, page, 'usage-tab');
      // The tab is taller than the window: the Prices section below the fold is captured by scrolling to it.
      await pricesTable(page).scrollIntoViewIfNeeded();
      const scrolled = await documentSize();
      expect(scrolled.scrollHeight).toBeLessThanOrEqual(scrolled.clientHeight);
      await shot(app, page, 'usage-tab-prices');

      // 5. A price edit: gpt-4o at $1.00 input and $2.00 output, saved with Enter. It shows as "Your price", and the focus
      //    goes back to its Edit button.
      await page.getByRole('button', { name: 'Edit the price of gpt-4o' }).click();
      await expect(page.getByRole('dialog', { name: 'Edit the price of gpt-4o' })).toBeVisible();
      await expect(page.getByLabel('Input price, per million tokens')).toBeFocused();
      await shot(app, page, 'dialog-edit-price');
      await page.getByLabel('Input price, per million tokens').fill('1');
      await page.getByLabel('Output price, per million tokens').fill('2');
      await page.getByLabel('Output price, per million tokens').press('Enter');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Edit the price of gpt-4o' })).toBeFocused();
      await expect(pricesTable(page).getByRole('row', { name: /^gpt-4o/ })).toContainText(
        'Your price',
      );

      // 5b. Add a price: the dialog takes focus in its model name, Escape closes it and returns the focus to Add a price.
      await page.getByRole('button', { name: 'Add a price', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Add a price' })).toBeVisible();
      await expect(page.getByLabel('Model name')).toBeFocused();
      await shot(app, page, 'dialog-add-price');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Add a price', exact: true })).toBeFocused();

      // 6. A restart finds the price and the budget again.
      await app.close();
      app = await launchApp(fixture.userData);
      page = await openWorkspace(app);
      await openUsage(page);
      await expect(pricesTable(page).getByRole('row', { name: /^gpt-4o/ })).toContainText(
        'Your price',
      );
      await expect(pricesTable(page).getByRole('row', { name: /^gpt-4o/ })).toContainText('$1.00');
      await expect(budgetsTable(page).getByRole('row', { name: /Local box/ })).toContainText(
        'Near the limit',
      );

      // 7. Removing the budget acts at once and takes the bar away.
      await page.getByRole('button', { name: 'Remove the budget of Local box' }).click();
      await expect(budgetsTable(page).getByRole('row', { name: /Local box/ })).toContainText(
        'No budget',
      );
      await expect(page.locator('.usage-bar')).toHaveCount(0);
    } finally {
      await app?.close();
      await server.close();
      fixture.cleanup();
    }
  });
});
