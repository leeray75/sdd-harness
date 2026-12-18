import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
  existsSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page,
} from '@playwright/test';

// The pilot metrics in the built app (p9-pilot-metrics, AC9 to AC12, T9). The record is seeded in a temp app-data folder, so
// the section reads a known record: a refused call marked as wrongly blocked. The save dialog is replaced in the main process
// (the window's own dialog cannot be driven here), so the export writes to a temp folder. The window is 1280 by 680, the
// macOS CI size, so nothing in these checks assumes a 900 px high window. Nothing here reaches the network.

const root = join(__dirname, '..', '..');
const ALPHA_ID = '6d4f5a7b-8e9f-4b02-9c3d-3e4f5a6b7c8d';
const FEATURE = 'feat-a';
const HOUR = 3_600_000;
const SHORT = { timeout: 20_000 };

interface Fixture {
  userData: string;
  alpha: string;
  base: string;
  cleanup(): void;
}

/** A temp app-data folder with the project and the pilot record (as the store writes it). */
function makeFixture(events: unknown[], baselineHours: number | null = null): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-pilot-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  for (const folder of [userData, alpha]) mkdirSync(folder, { recursive: true });
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  writeFileSync(
    join(userData, 'projects.json'),
    `${JSON.stringify({ version: 1, projects: [{ id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules }] }, null, 2)}\n`,
  );
  if (events.length > 0 || baselineHours !== null) {
    writeFileSync(
      join(userData, 'pilot-metrics.json'),
      `${JSON.stringify({ version: 1, baselineHours, events }, null, 2)}\n`,
    );
  }
  return {
    userData,
    alpha,
    base,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

/** A feature in the project's spec folder (a draft spec), so the Workspace and the Builds page have one to show. */
function addFeature(alpha: string): void {
  const folder = join(alpha, 'docs', 'specs', FEATURE);
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, 'SPECS.md'),
    '---\nstatus: draft\nticket:\n---\n\n# Feature A\n\n## Goals\n\n- **G1:** one\n\n## Acceptance criteria\n\n- **AC1:** two\n',
  );
  // A build's ledger and task list, so the Builds page has a build to show (its Activity panel is drawn with a build).
  writeFileSync(join(folder, 'build-ledger.md'), '# Build ledger\n\nphase: writing\n');
  writeFileSync(join(folder, 'tasks.md'), '# Tasks\n\n- [ ] **T1 — First task.** Do it.\n');
}

/** The build's activity log of the feature, as the activity store writes it: one JSON record per line. */
function seedActivity(userData: string, records: unknown[]): void {
  const folder = join(userData, 'activity', ALPHA_ID);
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, `${FEATURE}.jsonl`),
    `${records.map((record) => JSON.stringify(record)).join('\n')}\n`,
  );
}

/** The app with the fixture's folder and no spike variables. */
async function launchApp(userData: string): Promise<ElectronApplication> {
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

/** Sets the window size and waits for Projects, the first screen (as accessibility.spec.ts does). */
async function openPage(app: ElectronApplication, width = 1280, height = 680): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
    },
    { width, height },
  );
  await expect(page.getByRole('heading', { name: 'Projects', level: 1, exact: true })).toBeVisible(
    SHORT,
  );
  return page;
}

/** Opens Models and agents, then its Usage and budgets tab, where the pilot section is at the end. */
async function openUsage(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Models', exact: true })
    .click();
  await page
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('button', { name: 'Usage and budgets', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Pilot metrics', level: 2 })).toBeVisible(SHORT);
}

/**
 * The Builds page with the feature selected: the Workspace first (it selects the feature from the sidebar), then Builds from
 * it, through Models & settings, as accessibility.spec.ts does (the Workspace hides the rail's Builds button).
 */
async function openBuilds(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Workspace', exact: true })
    .click();
  await page
    .getByRole('complementary', { name: 'Features' })
    .getByText(FEATURE, { exact: true })
    .click();
  await page.getByRole('button', { name: 'Models & settings', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Builds', exact: true })
    .click();
  await expect(page.locator('.builds-page')).toBeVisible(SHORT);
}

/** The pilot section, found by its heading, scrolled into view. */
function section(page: Page): Locator {
  return page.locator('section[aria-labelledby="usage-pilot"]');
}

/** The save dialog of the main process is replaced: it records its options and returns the given path, or a cancel. */
async function stubSaveDialog(app: ElectronApplication, target: string | null): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    const seen: { defaultPath?: string } = {};
    (globalThis as unknown as { __pilotDialog: unknown }).__pilotDialog = seen;
    // The save call takes the window and the options, or the options alone; the options are the last argument.
    const replaced = dialog as unknown as {
      showSaveDialog: (...args: unknown[]) => Promise<unknown>;
    };
    replaced.showSaveDialog = async (...args: unknown[]) => {
      const options = args[args.length - 1] as { defaultPath?: string };
      seen.defaultPath = options.defaultPath;
      return chosen === null
        ? { canceled: true, filePath: '' }
        : { canceled: false, filePath: chosen };
    };
  }, target);
}

async function dialogDefaultPath(app: ElectronApplication): Promise<string | undefined> {
  return app.evaluate(
    () =>
      (globalThis as unknown as { __pilotDialog?: { defaultPath?: string } }).__pilotDialog
        ?.defaultPath,
  );
}

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

/** The Markdown files the test folder holds: the reports written so far. */
function reportCount(folder: string): number {
  return readdirSync(folder).filter((name) => name.endsWith('.md')).length;
}

const now = Date.now();
const refusedAt = now - 2 * HOUR;

/** A record with one refused call that is marked as wrongly blocked, and the first start three hours ago. */
const MARKED_EVENTS = [
  { kind: 'start', at: now - 3 * HOUR },
  { kind: 'refused', at: refusedAt, job: 'writer', tool: 'run_command' },
  { kind: 'mark', at: now - HOUR, refusedAt, marked: true },
];

test.describe('the pilot metrics section (AC9, AC5, AC10)', () => {
  test('shows the five metrics with their words, the period and the export button, and saves and clears the baseline', async () => {
    const fixture = makeFixture(MARKED_EVENTS);
    const app = await launchApp(fixture.userData);
    try {
      const page = await openPage(app);
      await openUsage(page);
      await section(page).scrollIntoViewIfNeeded();

      const table = section(page).getByRole('table', { name: 'Pilot metrics', exact: true });
      await expect(table.getByRole('row')).toHaveCount(6);
      // The refused call is marked, so 1 of 1 is 100%: not yet under 1%.
      await expect(table.getByRole('row', { name: /Refused tool calls marked/ })).toContainText(
        '100.0% (1 of 1)',
      );
      await expect(table.getByRole('row', { name: /Refused tool calls marked/ })).toContainText(
        'Not yet',
      );
      // Nothing is approved yet: the others have no data.
      await expect(table.getByRole('row', { name: /Time from spec ready/ })).toContainText(
        'No data',
      );
      // No writes-code tokens at all: no data (Not used is for tokens that exist, none on a private server).
      await expect(table.getByRole('row', { name: /Writes-code tokens/ })).toContainText('No data');
      await expect(
        section(page).getByText(/^From \d{4}-\d{2}-\d{2} to \d{4}-\d{2}-\d{2}$/),
      ).toBeVisible();

      const baseline = section(page).getByLabel('Baseline median (hours)');
      await baseline.fill('8');
      await section(page).getByRole('button', { name: 'Save baseline', exact: true }).click();
      await expect(section(page).getByRole('status')).toHaveText('Baseline saved', SHORT);
      await section(page).getByRole('button', { name: 'Clear baseline', exact: true }).click();
      await expect(section(page).getByRole('status')).toHaveText('Baseline cleared', SHORT);
      await expect(baseline).toHaveValue('');

      await expect(
        section(page).getByRole('button', { name: 'Export pilot report', exact: true }),
      ).toBeVisible();
    } finally {
      await app.close();
      fixture.cleanup();
    }
  });

  test('exports one Markdown report to the chosen file, a cancel writes nothing, and the menu runs the same export', async () => {
    const fixture = makeFixture(MARKED_EVENTS, 6);
    const app = await launchApp(fixture.userData);
    try {
      const page = await openPage(app);
      await openUsage(page);
      await section(page).scrollIntoViewIfNeeded();

      const target = join(fixture.base, 'pilot-report.md');
      await stubSaveDialog(app, target);
      await section(page).getByRole('button', { name: 'Export pilot report', exact: true }).click();
      await expect(section(page).getByRole('status')).toHaveText('Pilot report saved', SHORT);
      expect(existsSync(target)).toBe(true);
      const text = readFileSync(target, 'utf8');
      expect(text).toContain('# SDD Harness pilot report');
      expect(text).toContain('| 4. Refused tool calls marked as wrongly blocked |');
      expect(text).not.toContain('Alpha');
      expect(text).not.toContain(ALPHA_ID);
      expect(await dialogDefaultPath(app)).toMatch(
        /sdd-harness-pilot-report-\d{4}-\d{2}-\d{2}\.md$/,
      );

      // Cancel: the dialog returns no file, so no report is written and nothing is announced.
      const reportsBefore = reportCount(fixture.base);
      await stubSaveDialog(app, null);
      await section(page).getByRole('button', { name: 'Export pilot report', exact: true }).click();
      await expect(
        section(page).getByRole('button', { name: 'Export pilot report', exact: true }),
      ).toBeEnabled(SHORT);
      expect(reportCount(fixture.base)).toBe(reportsBefore);
      // A cancel says nothing: the status line of the export is not drawn.
      await expect(section(page).getByText('Pilot report saved', { exact: true })).toHaveCount(0);

      // The Ctrl+K action menu runs the same export (AC11).
      const menuTarget = join(fixture.base, 'from-menu.md');
      await stubSaveDialog(app, menuTarget);
      await page.keyboard.press(`${MOD}+K`);
      const menu = page.getByRole('dialog', { name: 'Actions', exact: true });
      await expect(menu).toBeVisible(SHORT);
      await menu.getByRole('combobox').fill('Export pilot');
      await page.keyboard.press('Enter');
      await expect.poll(() => existsSync(menuTarget), SHORT).toBe(true);
      expect(reportCount(fixture.base)).toBe(reportsBefore + 1);
    } finally {
      await app.close();
      fixture.cleanup();
    }
  });
});

test.describe('the wrongly-blocked mark in the Activity panel (AC7)', () => {
  test('a refused line is marked, the mark survives a restart of the app, and Undo takes it back', async () => {
    const fixture = makeFixture([
      { kind: 'start', at: now - 3 * HOUR },
      { kind: 'refused', at: refusedAt, job: 'writer', tool: 'run_command' },
    ]);
    addFeature(fixture.alpha);
    seedActivity(fixture.userData, [
      {
        kind: 'tool',
        at: new Date(refusedAt).toISOString(),
        job: 'writer',
        tool: 'run_command',
        target: 'rm',
        allowed: false,
        reason: 'denied by policy',
      },
    ]);
    const first = await launchApp(fixture.userData);
    try {
      let page = await openPage(first, 1280, 680);
      await openBuilds(page);
      const activity = page.locator('.activity-log');
      await expect(activity).toBeVisible(SHORT);
      await activity.getByRole('button', { name: /Mark as wrongly blocked/ }).click();
      await expect(activity.getByText('Marked as wrongly blocked', { exact: true })).toBeVisible(
        SHORT,
      );
      await expect(activity.getByRole('button', { name: /Undo/ })).toBeVisible();
      await first.close();

      // A restart: the mark is kept in the pilot record, not in the activity log.
      const second = await launchApp(fixture.userData);
      try {
        page = await openPage(second, 1280, 680);
        await openBuilds(page);
        await expect(
          page.locator('.activity-log').getByText('Marked as wrongly blocked', { exact: true }),
        ).toBeVisible(SHORT);
        await page.locator('.activity-log').getByRole('button', { name: /Undo/ }).click();
        await expect(
          page.locator('.activity-log').getByRole('button', { name: /Mark as wrongly blocked/ }),
        ).toBeVisible(SHORT);
      } finally {
        await second.close();
      }
    } finally {
      await first.close().catch(() => undefined);
      fixture.cleanup();
    }
  });
});
