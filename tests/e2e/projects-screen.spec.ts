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

// The Projects screen in the built app (p4-projects-screen, D46). The store is seeded through HARNESS_USER_DATA (an
// unpackaged-only override, a temp folder here), with two local projects with temp roots. HARNESS_SPIKE_ROOT is the
// dev project. Every click is real Playwright input, so the gesture check passes as it does for a person.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const BETA_ID = '4a2d3b5f-6c7e-4f80-9b0c-1d2e3f4a5b6c';

/** Temp folders for one test. Every path is resolved, so a Windows short name never differs from the store's. */
interface Fixture {
  userData: string;
  alpha: string;
  beta: string;
  dev: string;
  cleanup(): void;
}

function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-projects-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  const beta = join(base, 'beta');
  const dev = join(base, 'dev');
  for (const folder of [userData, alpha, beta, dev]) mkdirSync(folder, { recursive: true });
  return {
    userData,
    alpha,
    beta,
    dev,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

/** Writes the store file in the store's own format: version 1 and the projects, with the default rules. */
function seedStore(fixture: Fixture): void {
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [
      { id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: fixture.alpha, rules },
      { id: BETA_ID, name: 'Beta', environment: { kind: 'local' }, root: fixture.beta, rules },
    ],
  };
  writeFileSync(join(fixture.userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
}

/** Alpha has one feature with a SPECS.md and no approval lock, so it is a decision: Approve spec. */
function seedAlphaSpec(fixture: Fixture): void {
  const folder = join(fixture.alpha, 'docs', 'specs', 'feat-a');
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, 'SPECS.md'),
    '---\nstatus: draft\nticket:\n---\n\n# Feature A\n\n## Goals\n\n- **G1:** one\n\n## Acceptance criteria\n\n- **AC1:** two\n',
  );
}

/** Launches the built app with the store folder, and the dev project's root when given. */
async function launchApp(userData: string, spikeRoot?: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values for these must not change the run.
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key === 'HARNESS_SPIKE_ROOT' || key === 'HARNESS_USER_DATA') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  if (spikeRoot !== undefined) env['HARNESS_SPIKE_ROOT'] = spikeRoot;
  // A model is set (D52), so the No providers banner does not push this layout down. The banner is covered by
  // planner-chat.spec.ts. Nothing is sent to this address.
  env['HARNESS_SPIKE_PRESET'] = 'vllm';
  env['HARNESS_SPIKE_BASE_URL'] = 'http://127.0.0.1:9';
  env['HARNESS_SPIKE_MODEL'] = 'fake';
  return electron.launch({ args: [root], cwd: root, env });
}

async function openPage(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return page;
}

/** The card whose heading is the project's name. */
function cardNamed(page: Page, name: string) {
  return page.locator('article', {
    has: page.getByRole('heading', { name, exact: true }),
  });
}

test('the Projects screen is the home page, with the rail, the filters, the card and Needs you', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedAlphaSpec(fixture);
  const app = await launchApp(fixture.userData, fixture.dev);
  try {
    const page = await openPage(app);

    // Projects is the first screen.
    await expect(
      page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
    ).toBeVisible();

    // The rail: Projects is the current page; all four pages are enabled (D50).
    const rail = page.getByRole('navigation', { name: 'Main' });
    await expect(rail.getByRole('button', { name: 'Projects' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    for (const name of ['Workspace', 'Builds', 'Models']) {
      await expect(rail.getByRole('button', { name })).toBeEnabled();
    }

    // The filters: the dev project and the two stored ones are all on this computer.
    await expect(page.getByRole('button', { name: 'All 3' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: 'This computer 3' })).toBeVisible();

    // Alpha's card: its state text, its disabled decision action with the reason, and its stage bar.
    const alpha = cardNamed(page, 'Alpha');
    await expect(alpha.getByText('feat-a · spec needs you')).toBeVisible();
    const approve = alpha.getByRole('button', { name: 'Approve spec', exact: true });
    await expect(approve).toBeDisabled();
    await expect(approve).toHaveAccessibleDescription('Opens in the workspace in a later phase');
    await expect(alpha.getByRole('img', { name: 'Stage: Spec, 3 of 6' })).toBeVisible();

    // Needs you · 1, with Alpha's decision in it.
    await expect(page.getByRole('heading', { name: 'Needs you · 1', exact: true })).toBeVisible();
    await expect(page.getByText('Alpha · feat-a')).toBeVisible();
    await expect(page.getByText('Approve the spec', { exact: true })).toBeVisible();

    // The dev card: Rename and Remove are disabled with the dev reason.
    const dev = cardNamed(page, 'dev');
    await dev.getByRole('button', { name: 'More actions for dev' }).click();
    await expect(dev.getByRole('button', { name: 'Rename', exact: true })).toBeDisabled();
    await expect(dev.getByRole('button', { name: 'Remove', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('Rename through the dialog updates the card, and Remove asks first, then drops the card and keeps the folder', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedAlphaSpec(fixture);
  const app = await launchApp(fixture.userData, fixture.dev);
  try {
    const page = await openPage(app);
    await expect(cardNamed(page, 'Alpha')).toBeVisible();

    // Rename.
    await page.getByRole('button', { name: 'More actions for Alpha' }).click();
    await page.getByRole('button', { name: 'Rename', exact: true }).click();
    const rename = page.getByRole('dialog', { name: 'Rename project' });
    await expect(rename).toBeVisible();
    const field = rename.getByLabel('Project name');
    await field.fill('Alpha Renamed');
    await rename.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(rename).toBeHidden();
    await expect(cardNamed(page, 'Alpha Renamed')).toBeVisible();
    await expect(cardNamed(page, 'Alpha')).toHaveCount(0);

    // Remove asks first. Cancel keeps the card.
    await page.getByRole('button', { name: 'More actions for Alpha Renamed' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    const remove = page.getByRole('dialog', { name: /Remove Alpha Renamed from the app/ });
    await expect(remove).toBeVisible();
    await remove.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(cardNamed(page, 'Alpha Renamed')).toBeVisible();

    // Then Remove drops the card, and the folder stays on disk.
    await page.getByRole('button', { name: 'More actions for Alpha Renamed' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page
      .getByRole('dialog', { name: /Remove Alpha Renamed from the app/ })
      .getByRole('button', { name: 'Remove', exact: true })
      .click();
    await expect(cardNamed(page, 'Alpha Renamed')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'This computer 2' })).toBeVisible();
    expect(existsSync(fixture.alpha)).toBe(true);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

/** Sets the window's content size, so the layout is checked at 1440 by 900 (the design's capture size). */
async function setWindowSize(
  app: ElectronApplication,
  width: number,
  height: number,
): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
    },
    { width, height },
  );
}

test('at 1440 by 900 the title bar reads Projects, the side panel is full height and flush right, and the decisions are amber', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedAlphaSpec(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await setWindowSize(app, 1440, 900);
    await expect(
      page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
    ).toBeVisible();

    // The title bar's breadcrumb is the Projects home.
    await expect(page.getByRole('navigation', { name: 'Location' })).toHaveText('Projects');

    // The side panel fills the main area's height and reaches the window's right edge (within 1 px).
    const side = await page
      .getByRole('complementary', { name: 'Needs you, running and shipped' })
      .boundingBox();
    const main = await page.locator('.app-main').boundingBox();
    const viewportWidth = await page.evaluate(
      () => (globalThis as unknown as { innerWidth: number }).innerWidth,
    );
    expect(side).not.toBeNull();
    expect(main).not.toBeNull();
    expect(Math.abs((side?.x ?? 0) + (side?.width ?? 0) - viewportWidth)).toBeLessThanOrEqual(1);
    expect(Math.abs((side?.y ?? 0) - (main?.y ?? 0))).toBeLessThanOrEqual(1);
    expect(
      Math.abs((side?.y ?? 0) + (side?.height ?? 0) - ((main?.y ?? 0) + (main?.height ?? 0))),
    ).toBeLessThanOrEqual(1);

    // Add project has its "+" icon, drawn as decoration only.
    const add = page
      .locator('.projects__header')
      .getByRole('button', { name: 'Add project', exact: true });
    await expect(add.locator('svg')).toHaveAttribute('aria-hidden', 'true');

    // The decision buttons (the card's and Needs you's) are filled with the warning token, not grey.
    const amber = 'rgb(240, 162, 71)';
    const alpha = cardNamed(page, 'Alpha');
    await expect(alpha.getByRole('button', { name: 'Approve spec', exact: true })).toHaveCSS(
      'background-color',
      amber,
    );
    const decisions = page.locator('.side-item--decision button');
    await expect(decisions).toHaveCount(1);
    await expect(decisions.first()).toHaveCSS('background-color', amber);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('a second launch with no stored projects and no dev root shows the empty state', async () => {
  const fixture = makeFixture();
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await expect(page.getByRole('heading', { name: 'No projects yet', exact: true })).toBeVisible();
    await expect(
      page
        .locator('.projects__empty')
        .getByText('Add a repo folder on this computer, in WSL, on a server or in a container.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'All 0' })).toBeVisible();
    // Add project is enabled in the header and in the empty-state card (p4-add-project-wizard).
    await expect(
      page.locator('.projects__header').getByRole('button', { name: 'Add project', exact: true }),
    ).toBeEnabled();
    await expect(
      page.locator('.projects__empty').getByRole('button', { name: 'Add project', exact: true }),
    ).toBeEnabled();
  } finally {
    await app.close();
    fixture.cleanup();
  }
});
