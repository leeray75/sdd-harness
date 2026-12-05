import { createHash } from 'node:crypto';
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

// The Workspace header's stage stepper and chips in the built app (p6-stepper-and-header, AC3, AC5, AC9). The store is
// seeded through HARNESS_USER_DATA (an unpackaged-only override, a temp folder here): one project, Stepper, whose
// repository is set to acme/widgets. Its feature feat-plan starts with PLAN.md only; old-b is shipped. The ticket chip is
// checked as a button by name and never clicked, so no browser opens. The screenshot of (g) goes to test-results/.

const root = join(__dirname, '..', '..');
const STEPPER_ID = '9e7c8f0a-1b2d-4e35-8f5a-6b7c8d9e0f1a';
const FEATURE = 'feat-plan';
const SHIPPED = 'old-b';
/** The window's content size of the design capture (Main.png). */
const SHOT_SIZE = { width: 1440, height: 900 };
const SHOTS = join(root, 'test-results', 'stage-stepper');
/** The time a change on disk may take to reach the header (AC5). */
const LIVE_MS = 2000;

/** Temp folders for one test. The path is resolved, so a Windows short name never differs from the store's. */
interface Fixture {
  userData: string;
  project: string;
  cleanup(): void;
}

function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-stepper-')));
  const userData = join(base, 'user-data');
  const project = join(base, 'stepper');
  for (const folder of [userData, project]) mkdirSync(folder, { recursive: true });
  return {
    userData,
    project,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

/** Writes the store with the one project, its repository set, and the default rules. */
function seedStore(fixture: Fixture): void {
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [
      {
        id: STEPPER_ID,
        name: 'Stepper',
        environment: { kind: 'local' },
        root: fixture.project,
        rules,
        tracker: { repo: 'acme/widgets' },
      },
    ],
  };
  writeFileSync(join(fixture.userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
}

/** feat-plan has a PLAN.md only (planning); old-b has a SUMMARY.md from ten days ago (closed, in History). */
function seedFeatures(fixture: Fixture): void {
  const plan = join(fixture.project, 'docs', 'specs', FEATURE);
  mkdirSync(plan, { recursive: true });
  writeFileSync(join(plan, 'PLAN.md'), '# Plan\n\nStatus: draft\n');
  const closed = join(fixture.project, 'docs', 'specs', SHIPPED);
  mkdirSync(closed, { recursive: true });
  const summary = join(closed, 'SUMMARY.md');
  writeFileSync(summary, '# Old B\n\nShipped.\n');
  const tenDaysAgo = (Date.now() - 10 * 24 * 60 * 60 * 1000) / 1000;
  utimesSync(summary, tenDaysAgo, tenDaysAgo);
}

/** A SPECS.md with the given ticket and status draft. */
function specsText(ticket: string): string {
  return `---\nstatus: draft\nticket: ${ticket}\n---\n\n# Feature plan\n\n## Goals\n\n- **G1:** one\n\n## Acceptance criteria\n\n- **AC1:** two\n`;
}

/** Writes feat-plan's SPECS.md on disk, as the user or an agent would while the app is open. */
function writeSpecs(fixture: Fixture, ticket: string): string {
  const text = specsText(ticket);
  writeFileSync(join(fixture.project, 'docs', 'specs', FEATURE, 'SPECS.md'), text);
  return text;
}

/** Writes the approval lock for feat-plan: the hash of its SPECS.md, not in editing (D36). */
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

/** The Workspace header (the title row and the stepper). */
function header(page: Page) {
  return page.locator('header.workspace__header');
}

/** The stage stepper in the header: its ordered list named Progress. */
function stepper(page: Page) {
  return header(page).locator('ol[aria-label="Progress"]');
}

/** The current item of the stepper, which carries aria-current="step". */
function currentItem(page: Page) {
  return stepper(page).locator('li[aria-current="step"]');
}

/** The lock chip, the pill that says whether code changes are allowed. */
function lockChip(page: Page) {
  return header(page).locator('.header-chip--lock');
}

test('(a) a feature with PLAN.md only: Plan is current and blue, Start is done, and the lock reads locked', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeatures(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
    await expect(currentItem(page)).toContainText('Plan');
    await expect(currentItem(page)).toContainText('in progress');
    await expect(currentItem(page).locator('.stage-stepper__dot--blue')).toHaveCount(1);
    await expect(stepper(page).locator('li').nth(0)).toHaveClass(/stage-stepper__item--done/);
    await expect(lockChip(page)).toHaveText('Code locked until a spec is approved');
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(b) a SPECS.md written on disk moves the current item to Spec, amber and waiting on you, within 2 s', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeatures(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
    await expect(currentItem(page)).toContainText('Plan');
    writeSpecs(fixture, '');
    await expect(currentItem(page)).toContainText('Spec', { timeout: LIVE_MS });
    await expect(currentItem(page)).toContainText('waiting on you');
    await expect(currentItem(page).locator('.stage-stepper__dot--amber')).toHaveCount(1);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(c) a valid approval lock moves the current item to Build, amber, and the lock reads Code changes allowed, within 2 s', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeatures(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
    const text = writeSpecs(fixture, '');
    await expect(currentItem(page)).toContainText('Spec', { timeout: LIVE_MS });
    approveSpecs(fixture, text);
    await expect(currentItem(page)).toContainText('Build', { timeout: LIVE_MS });
    await expect(currentItem(page)).toContainText('waiting on you');
    await expect(currentItem(page).locator('.stage-stepper__dot--amber')).toHaveCount(1);
    await expect(lockChip(page)).toHaveText('Code changes allowed', { timeout: LIVE_MS });
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(d) a closed feature from History shows six done items and no current one', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeatures(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await sidebar(page).locator('.ws-history__item', { hasText: SHIPPED }).click();
    await expect(page.getByRole('heading', { name: SHIPPED, level: 1, exact: true })).toBeVisible();
    const items = stepper(page).locator('li');
    await expect(items).toHaveCount(6);
    for (let index = 0; index < 6; index += 1) {
      await expect(items.nth(index)).toHaveClass(/stage-stepper__item--done/);
    }
    await expect(stepper(page).locator('li[aria-current]')).toHaveCount(0);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(e) New feature shows Start as the current item, amber and waiting on you', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeatures(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
    await expect(currentItem(page)).toContainText('Start');
    await expect(currentItem(page)).toContainText('waiting on you');
    await expect(currentItem(page).locator('.stage-stepper__dot--amber')).toHaveCount(1);
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(f) a SPECS.md with ticket 7, in a project whose repository is set, shows the ticket chip as a button', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeatures(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
    writeSpecs(fixture, '7');
    // The button is checked by its name only. It is never clicked, so no browser opens.
    await expect(
      header(page).getByRole('button', { name: 'Open 7 on GitHub', exact: true }),
    ).toBeVisible({ timeout: LIVE_MS });
  } finally {
    await app.close();
    fixture.cleanup();
  }
});

test('(g) a 1440 by 900 screenshot of the header after a SPECS.md is written is saved under test-results/stage-stepper', async () => {
  const fixture = makeFixture();
  seedStore(fixture);
  seedFeatures(fixture);
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await openWorkspace(page);
    await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
    writeSpecs(fixture, '');
    await expect(currentItem(page)).toContainText('Spec', { timeout: LIVE_MS });
    await app.evaluate(({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
    }, SHOT_SIZE);
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, 'spec-waiting-1440x900.png') });
  } finally {
    await app.close();
    fixture.cleanup();
  }
});
