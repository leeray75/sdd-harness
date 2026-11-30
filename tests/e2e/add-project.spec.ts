import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';

// The Add project wizard in the built app (p4-add-project-wizard, D47; two steps since D49). The store starts empty
// (HARNESS_USER_DATA, a temp folder), and no dev root is set, so the empty state shows Add project. Two temp folders:
// one a git repository, made here with git init, and one plain. Every click is real Playwright input, so the gesture
// check passes as it does for a person. The test asserts nothing about the WSL, SSH and container cards: their state
// depends on the runner.

const root = join(__dirname, '..', '..');

interface Fixture {
  userData: string;
  gitRepo: string;
  plain: string;
  cleanup(): void;
}

function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-add-project-')));
  const userData = join(base, 'user-data');
  const gitRepo = join(base, 'git-repo');
  const plain = join(base, 'plain');
  for (const folder of [userData, gitRepo, plain]) mkdirSync(folder, { recursive: true });
  execFileSync('git', ['init', '--quiet', gitRepo]);
  // The git check reads the current branch (rev-parse HEAD), which needs one commit: a bare git init does not answer
  // it, so the fixture makes one empty commit. The identity and the signing are set here, so the runner's config is not used.
  execFileSync('git', [
    '-C',
    gitRepo,
    '-c',
    'user.name=SDD Harness e2e',
    '-c',
    'user.email=e2e@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--quiet',
    '--allow-empty',
    '-m',
    'init',
  ]);
  return {
    userData,
    gitRepo,
    plain,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

/** Launches the built app with the store folder only: no dev project, so the store starts empty. */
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

/** The card whose heading is the project's name. */
function cardNamed(page: Page, name: string) {
  return page.locator('article', {
    has: page.getByRole('heading', { name, exact: true }),
  });
}

/** Opens the wizard from the empty state, and checks it opens on the Where step with two steps. */
async function openWizard(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: 'No projects yet', exact: true })).toBeVisible();
  // Add project in the empty state (not the header's button) opens the wizard on the Where step.
  await page
    .locator('.projects__empty')
    .getByRole('button', { name: 'Add project', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Add a project', exact: true })).toBeVisible();
  const steps = page.getByRole('list', { name: 'Steps' });
  await expect(steps.getByRole('listitem')).toHaveCount(2);
  await expect(steps.getByRole('listitem').first()).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('input[type="radio"][value="local"]')).toBeEnabled();
}

test('the wizard adds a git project under This computer, and its Rules change the round limit', async () => {
  const fixture = makeFixture();
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWizard(page);

    // This computer, then Continue to the folder page.
    await page.locator('input[type="radio"][value="local"]').check();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    // A plain folder fails the git check, and Add project waits with its reason.
    const folderInput = page.locator('#add-folder-input');
    await folderInput.fill(fixture.plain);
    await expect(page.locator('.add-check--fail')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Add project', exact: true })).toBeDisabled();

    // The git repository passes. There is no name field: the Next bar names the project after its folder.
    await folderInput.fill(fixture.gitRepo);
    await expect(page.getByRole('button', { name: 'Add project', exact: true })).toBeEnabled({
      timeout: 15_000,
    });
    await expect(page.getByLabel('Project name')).toHaveCount(0);
    const name = basename(fixture.gitRepo);
    await expect(
      page.getByRole('region', { name: 'Next action' }).getByText(`Add ${name}`, { exact: true }),
    ).toBeVisible();

    // The rules sit on the same page: two locked switches, round limit 3. Add project adds it.
    await expect(
      page.getByRole('heading', { name: 'Rules for this project', exact: true }),
    ).toBeVisible();
    const switches = page.getByRole('switch');
    await expect(switches).toHaveCount(2);
    for (const item of await switches.all()) {
      await expect(item).toBeChecked();
      await expect(item).toBeDisabled();
    }
    await expect(page.getByLabel('Automatic review rounds')).toHaveValue('3');
    await page.getByRole('button', { name: 'Add project', exact: true }).click();

    // Back on Projects, with the new card under This computer.
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
    await expect(cardNamed(page, name)).toBeVisible();
    await expect(page.getByRole('button', { name: 'This computer 1' })).toBeVisible();

    // Rules… on the card: the round limit becomes 2, and the store file holds it.
    await page.getByRole('button', { name: `More actions for ${name}` }).click();
    await page.getByRole('button', { name: 'Rules…', exact: true }).click();
    const rules = page.getByRole('dialog', { name: `Rules for ${name}` });
    await expect(rules).toBeVisible();
    await rules.getByLabel('Automatic review rounds').selectOption('2');
    await rules.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(rules).toBeHidden();

    const stored = JSON.parse(readFileSync(join(fixture.userData, 'projects.json'), 'utf8')) as {
      projects: { rules: { roundLimit: number } }[];
    };
    expect(stored.projects).toHaveLength(1);
    expect(stored.projects[0]?.rules.roundLimit).toBe(2);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('Back from the folder page returns to Where with the place kept, and focus moves to the heading', async () => {
  const fixture = makeFixture();
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWizard(page);
    await page.locator('input[type="radio"][value="local"]').check();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.locator('#add-folder-input').fill(fixture.gitRepo);

    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Add a project', exact: true })).toBeFocused();
    await expect(page.locator('input[type="radio"][value="local"]')).toBeChecked();
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'Steps' }).getByRole('listitem').first(),
    ).toHaveAttribute('aria-current', 'step');
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('at 1440 by 900 the Where cards are not capped, and the checks and rules sit side by side', async () => {
  const fixture = makeFixture();
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await setWindowSize(app, 1440, 900);
    await openWizard(page);

    const cards = await page.locator('.add-cards').boundingBox();
    expect(cards?.width ?? 0).toBeGreaterThan(1100);

    await page.locator('input[type="radio"][value="local"]').check();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.locator('#add-folder-input').fill(fixture.gitRepo);
    await expect(page.getByRole('button', { name: 'Add project', exact: true })).toBeEnabled({
      timeout: 15_000,
    });

    const checks = await page.locator('.add-checks').boundingBox();
    const rules = await page.locator('.add-rules').boundingBox();
    expect(checks).not.toBeNull();
    expect(rules).not.toBeNull();
    expect(rules?.x ?? 0).toBeGreaterThan((checks?.x ?? 0) + (checks?.width ?? 0));
  } finally {
    await app.close();
    fixture.cleanup();
  }
});
