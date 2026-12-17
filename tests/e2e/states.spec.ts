import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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

// The states that are not drawn (p9-states, T11, AC2, AC7, AC8, AC11, AC13). Each test seeds its own app data through
// HARNESS_USER_DATA. The pointer checks compare computed colours with the tokens: bg/chip is rgb(26, 30, 36), bg/raised is
// rgb(22, 26, 32), the accent is rgb(110, 168, 254), and accent/selected is rgb(34, 50, 77). A filled or selected control's
// pressed colour is a color-mix of its token, so those checks only require that it differs from the rest colour.
// Captures go to test-results/states/ for the orchestrator to look at. The author does not run this file.

const root = join(__dirname, '..', '..');
const CAPTURES = join(root, 'test-results', 'states');
const NEW_FEATURE_KEY = process.platform === 'darwin' ? 'Meta+N' : 'Control+N';

const BG_CHIP = 'rgb(26, 30, 36)';
const BG_RAISED = 'rgb(22, 26, 32)';
const ACCENT = 'rgb(110, 168, 254)';
const ACCENT_SELECTED = 'rgb(34, 50, 77)';

/** The read-only sentence of an unreachable project (the Workspace's and Builds' fixed text). */
const READ_ONLY = "Can't reach the folder. Read-only until it reconnects.";

/** The subset of the DOM the checks read inside evaluate (the same approach as design-tokens.spec.ts). */
type DomLike = {
  innerWidth: number;
  getComputedStyle(el: unknown): { backgroundColor: string; paddingLeft: string; opacity: string };
  document: { querySelector(selector: string): unknown };
};

const ALPHA_ID = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const BETA_ID = '4a2d3b5f-6c7e-4f80-9b0c-1d2e3f4a5b6c';
const GONE_ID = '7c5a6d8e-9f0b-4c13-8d3e-4f5a6b7c8d9e';
const SERVER_ID = '8d6b7e9f-0a1c-4d24-9e4f-5a6b7c8d9e0f';
const GONE_SESSION = 'a1b2c3d4-0002-4000-8000-000000000042';

type Kind = 'empty' | 'projects' | 'gone';

interface Store {
  userData: string;
  cleanup(): void;
}

/**
 * A temp app-data folder in the store's own format. `projects`: Alpha (a SPECS.md for feat-a, so the Workspace has a feature) and
 * Beta, both on this computer. `gone`: Alpha, and Gone, an SSH project on a saved server that cannot be reached (127.0.0.1:1, no
 * pinned host key), with a chat linked to feat-gone. `empty`: no projects.
 */
function makeStore(kind: Kind): Store {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-states-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  const beta = join(base, 'beta');
  for (const folder of [userData, alpha, beta]) mkdirSync(folder, { recursive: true });
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const local = (id: string, name: string, root: string) => ({
    id,
    name,
    environment: { kind: 'local' },
    root,
    rules,
  });
  const list =
    kind === 'projects'
      ? [local(ALPHA_ID, 'Alpha', alpha), local(BETA_ID, 'Beta', beta)]
      : kind === 'gone'
        ? [
            local(ALPHA_ID, 'Alpha', alpha),
            {
              id: GONE_ID,
              name: 'Gone',
              environment: { kind: 'ssh', server: SERVER_ID },
              root: '/srv/gone',
              rules,
            },
          ]
        : [];
  writeFileSync(
    join(userData, 'projects.json'),
    `${JSON.stringify({ version: 1, projects: list }, null, 2)}\n`,
  );
  if (kind === 'projects') {
    const folder = join(alpha, 'docs', 'specs', 'feat-a');
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, 'SPECS.md'),
      '---\nstatus: draft\nticket:\n---\n\n# Feature A\n\n## Goals\n\n- **G1:** one\n\n## Acceptance criteria\n\n- **AC1:** two\n',
    );
  }
  if (kind === 'gone') {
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
    writeFileSync(join(userData, 'ssh-servers.json'), `${JSON.stringify(servers, null, 2)}\n`);
    // A chat linked to feat-gone (its header names the feature): its feature is the Builds target when the chat is picked.
    const folder = join(userData, 'sessions', GONE_ID);
    mkdirSync(folder, { recursive: true });
    const header = {
      v: 1,
      kind: 'session',
      id: GONE_SESSION,
      project: GONE_ID,
      feature: 'feat-gone',
      title: 'Old chat',
      created: Date.now() - 120_000,
    };
    writeFileSync(join(folder, `${GONE_SESSION}.jsonl`), `${JSON.stringify(header)}\n`, 'utf8');
  }
  return { userData, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/**
 * Launches the built app. With `model`, the fake model variables are set, so the No providers bar does not show. Without it, no
 * HARNESS_SPIKE_* variable is set, and the bar shows on every page, as in planner-chat.spec.ts (its button is "Open Models and agents").
 */
async function launchApp(userData: string, model: boolean): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key.startsWith('HARNESS_SPIKE_') || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_AGENT_SPIKE' || key === 'HARNESS_GALLERY') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  if (model) {
    env['HARNESS_SPIKE_PRESET'] = 'vllm';
    env['HARNESS_SPIKE_BASE_URL'] = 'http://127.0.0.1:9';
    env['HARNESS_SPIKE_MODEL'] = 'fake';
  }
  return electron.launch({ args: [root], cwd: root, env });
}

/** Sets the window's content size to 1440 by 900 and waits for it, then waits for the app to show Projects. */
async function openPage(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as DomLike).innerWidth))
    .toBe(1440);
  // The shortcut works only once the app is mounted: Projects is its first screen.
  await expect(
    page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
  ).toBeVisible();
  return page;
}

/**
 * Waits until every skeleton on the page has finished its 200 ms wait (its bars are at full opacity), so a capture never shows
 * a skeleton that is still waiting. A page with no skeleton passes at once.
 */
async function skeletonsSettled(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page
        .locator('.skeleton__bars')
        .evaluateAll((els) =>
          els.every(
            (el) => (globalThis as unknown as DomLike).getComputedStyle(el).opacity === '1',
          ),
        ),
    )
    .toBe(true);
}

/** The rail's button for a page. */
function railButton(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true });
}

/** The computed background of a located element. */
async function backgroundOn(locator: Locator): Promise<string> {
  return locator.evaluate(
    (el) => (globalThis as unknown as DomLike).getComputedStyle(el).backgroundColor,
  );
}

/** A box as numbers, failing when the element is not drawn. */
async function boxOf(
  page: Page,
  selector: string,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `${selector} is drawn`).not.toBeNull();
  return box as { x: number; y: number; width: number; height: number };
}

/**
 * The colours of a control at rest, while hovered, and while the mouse is down. The mouse is released away from the control, so
 * no click is sent.
 */
async function colourStates(
  page: Page,
  locator: Locator,
): Promise<{ rest: string; hover: string; pressed: string }> {
  const rest = await backgroundOn(locator);
  await locator.hover();
  const hover = await backgroundOn(locator);
  await page.mouse.down();
  const pressed = await backgroundOn(locator);
  await page.mouse.move(2, 2);
  await page.mouse.up();
  return { rest, hover, pressed };
}

/** The bar's left edge and the element's left edge are the same. */
async function expectSameLeft(page: Page, selector: string): Promise<void> {
  const bar = await boxOf(page, '.no-providers');
  const other = await boxOf(page, selector);
  expect(Math.round(other.x - bar.x)).toBe(0);
}

/**
 * The bar sits `inset` from the main column on each side, 12 px below the title bar and 12 px above the next element. The main
 * column's padding top is 22 px, so the bar's top is 12 px from the main column's top edge less the 10 px it is pulled up.
 * The right inset is measured from the column's scroll bar, when it has one: a page taller than the window, such as Models and
 * agents, takes a scroll bar, and the bar and the content below it both end before it. The page's skeletons must be gone first,
 * because the scroll bar comes with the loaded content.
 */
async function expectBarAt(page: Page, inset: number, next: string): Promise<void> {
  await expect(page.locator('.app-main .skeleton')).toHaveCount(0);
  const main = await boxOf(page, '.app-main');
  const innerWidth = await page
    .locator('.app-main')
    .first()
    .evaluate((el) => (el as unknown as { clientWidth: number }).clientWidth);
  const bar = await boxOf(page, '.no-providers');
  const below = await boxOf(page, next);
  expect(Math.round(bar.x - main.x)).toBe(inset);
  expect(Math.round(main.x + innerWidth - (bar.x + bar.width))).toBe(inset);
  expect(Math.round(bar.y - main.y)).toBe(12);
  expect(Math.round(below.y - (bar.y + bar.height))).toBe(12);
}

test('with no projects, Projects and the Workspace draw the same card, and Add project opens the wizard from both', async () => {
  const store = makeStore('empty');
  const app = await launchApp(store.userData, true);
  try {
    const page = await openPage(app);
    const card = page.locator('.projects__empty');
    await expect(card.getByRole('heading', { name: 'No projects yet', exact: true })).toBeVisible();
    await expect(
      card.getByText('Add a repo folder on this computer, in WSL, on a server or in a container.'),
    ).toBeVisible();
    await card.getByRole('button', { name: 'Add project', exact: true }).click();
    await expect(page.locator('.projects__empty')).toHaveCount(0);

    await page.keyboard.press(NEW_FEATURE_KEY);
    await expect(
      page
        .locator('.workspace__empty')
        .getByRole('heading', { name: 'No projects yet', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.ws-no-projects__text')).toHaveText('No projects yet');
    await page
      .locator('.workspace__empty')
      .getByRole('button', { name: 'Add project', exact: true })
      .click();
    await expect(page.locator('.workspace__empty')).toBeHidden();
  } finally {
    await app.close();
    store.cleanup();
  }
});

test('a transparent filter, a selected filter and a filled button change on hover and press, and a selected one keeps its fill', async () => {
  const store = makeStore('empty');
  const app = await launchApp(store.userData, true);
  try {
    const page = await openPage(app);
    const wsl = page.locator('.projects__filter', { hasText: 'WSL' });
    const all = page.locator('.projects__filter', { hasText: 'All' });
    const add = page.locator('.projects__header .projects__add');

    // A transparent control: bg/chip on hover, bg/raised while the mouse is down.
    const transparent = await colourStates(page, wsl);
    expect(transparent.hover).toBe(BG_CHIP);
    expect(transparent.pressed).toBe(BG_RAISED);

    // A selected control (All is pressed at start): lighter on hover, its own fill, not the plain hover.
    const selected = await colourStates(page, all);
    expect(selected.rest).toBe(ACCENT_SELECTED);
    expect(selected.hover).not.toBe(BG_CHIP);
    expect(selected.hover).not.toBe(ACCENT_SELECTED);
    expect(selected.pressed).not.toBe(selected.hover);

    // A filled control: 6% lighter on hover, and darker again on press.
    const filled = await colourStates(page, add);
    expect(filled.rest).toBe(ACCENT);
    expect(filled.hover).not.toBe(ACCENT);
    expect(filled.pressed).not.toBe(filled.hover);
  } finally {
    await app.close();
    store.cleanup();
  }
});

test('the Workspace column starts at the window edge and ends at the window edges, with no gap, at 1440 by 900', async () => {
  const store = makeStore('projects');
  const app = await launchApp(store.userData, true);
  try {
    const page = await openPage(app);
    await page.keyboard.press(NEW_FEATURE_KEY);
    const width = await page.evaluate(() => (globalThis as unknown as DomLike).innerWidth);
    expect(width).toBeGreaterThanOrEqual(1024);

    const main = await boxOf(page, '.app-main--flush');
    const column = await boxOf(page, '.workspace');
    expect(Math.round(column.x - main.x)).toBe(0);
    expect(Math.round(column.width - main.width)).toBe(0);
    expect(Math.round(column.x)).toBe(0);
    expect(Math.round(column.x + column.width)).toBe(width);

    const padding = await page.evaluate(() => {
      const d = globalThis as unknown as DomLike;
      return d.getComputedStyle(d.document.querySelector('.app-main--flush')).paddingLeft;
    });
    expect(padding).toBe('0px');
  } finally {
    await app.close();
    store.cleanup();
  }
});

test('with no model the No providers bar lines up with the page content, with 12 px above and below, on Projects, Models and agents and Builds', async () => {
  const store = makeStore('empty');
  const app = await launchApp(store.userData, false);
  try {
    const page = await openPage(app);
    const bar = page.locator('.no-providers');
    await expect(
      bar.getByRole('button', { name: 'Open Models and agents', exact: true }),
    ).toBeVisible();

    // Projects: the bar is on the 28 px padding, the same as the title and the card below it.
    await expectBarAt(page, 28, '.projects');
    await expectSameLeft(page, '.projects__title');

    // Models and agents: the same inset, and the page's title and the bar share a left edge.
    await railButton(page, 'Models').click();
    await expect(page.locator('.models__title')).toBeVisible();
    await expectBarAt(page, 28, '.models');
    await expectSameLeft(page, '.models__title');

    // Builds: the main area's 28 px like the other pages (the page cancels its own padding, p9-accessibility G10), so the bar
    // sits on the same edge as the empty state's heading.
    await railButton(page, 'Builds').click();
    await expect(page.locator('.builds-page__empty-heading')).toBeVisible();
    await expectBarAt(page, 28, '.builds-page');
    await expectSameLeft(page, '.builds-page__empty-heading');
  } finally {
    await app.close();
    store.cleanup();
  }
});

test('an unreachable project on Builds shows the red banner; Reconnect is refused and its reason shows in the banner', async () => {
  mkdirSync(CAPTURES, { recursive: true });
  const store = makeStore('gone');
  const app = await launchApp(store.userData, true);
  try {
    const page = await openPage(app);
    await page.keyboard.press(NEW_FEATURE_KEY);

    // Pick Gone in the switcher, then its chat: the chat's feature becomes the Builds target.
    await page.locator('button[aria-haspopup="listbox"]').click();
    await page.getByRole('option', { name: /^Gone/ }).click();
    // The linked chat's row shows its feature's name (linkedSessionItem), not the chat's title.
    await page.locator('.ws-item', { hasText: 'feat-gone' }).click();

    // Builds, through Models & settings and the rail (the rail shows on the other pages at this width).
    await page.getByRole('button', { name: 'Models & settings', exact: true }).click();
    await railButton(page, 'Builds').click();

    const banner = page.locator('.builds-page .unreachable-banner');
    await expect(banner).toBeVisible();
    await expect(banner.getByText(READ_ONLY)).toBeVisible();
    await expect(banner.getByRole('button', { name: 'Reconnect', exact: true })).toBeEnabled();
    // The read failed, so the app has not learned that there is no build: no "No build yet" (L2).
    await expect(page.getByRole('heading', { name: 'No build yet', exact: true })).toHaveCount(0);

    // A refused Reconnect: the reason is shown inside the banner, and the banner stays.
    await banner.getByRole('button', { name: 'Reconnect', exact: true }).click();
    await expect(banner.locator('.unreachable-banner__alert')).toBeVisible();
    await expect(banner.locator('.unreachable-banner__alert')).not.toBeEmpty();
    await expect(banner).toBeVisible();
    await page.screenshot({ path: join(CAPTURES, 'builds-unreachable.png') });
  } finally {
    await app.close();
    store.cleanup();
  }
});

test('captures at 1440 by 900 of the states, saved for the orchestrator to look at', async () => {
  mkdirSync(CAPTURES, { recursive: true });
  const store = makeStore('projects');
  const app = await launchApp(store.userData, true);
  try {
    const page = await openPage(app);
    // Real content first (Alpha's card), then the skeletons have finished their 200 ms wait.
    await expect(page.getByRole('heading', { name: 'Alpha', exact: true })).toBeVisible();
    await skeletonsSettled(page);
    await page.screenshot({ path: join(CAPTURES, 'projects-with-projects.png') });

    await railButton(page, 'Models').click();
    await expect(page.locator('.models__title')).toBeVisible();
    await expect(page.locator('.models-table').first()).toBeVisible();
    await skeletonsSettled(page);
    await page.screenshot({ path: join(CAPTURES, 'models-providers.png') });
    await page.locator('.models__tab--other').click();
    // The usage tab is read when it opens: its Prices heading is the content to wait for.
    await expect(page.getByRole('heading', { name: /Prices/ }).first()).toBeVisible();
    await skeletonsSettled(page);
    await page.screenshot({ path: join(CAPTURES, 'models-usage.png') });

    await railButton(page, 'Builds').click();
    await expect(page.locator('.builds-page__empty-heading')).toBeVisible();
    await skeletonsSettled(page);
    await page.screenshot({ path: join(CAPTURES, 'builds-empty.png') });

    await page.keyboard.press(NEW_FEATURE_KEY);
    const features = page.getByRole('complementary', { name: 'Features' });
    await features
      .getByRole('button', { name: /feat-a/ })
      .first()
      .click();
    // The feature's documents are read on selection: the Spec tab is there once they are.
    await expect(page.getByRole('tab', { name: /^Spec/ }).first()).toBeEnabled();
    await skeletonsSettled(page);
    await page.screenshot({ path: join(CAPTURES, 'workspace-with-feature.png') });
  } finally {
    await app.close();
    store.cleanup();
  }

  const empty = makeStore('empty');
  const second = await launchApp(empty.userData, true);
  try {
    const page = await openPage(second);
    await expect(page.locator('.projects__empty')).toBeVisible();
    await skeletonsSettled(page);
    await page.screenshot({ path: join(CAPTURES, 'projects-none.png') });
    await page.keyboard.press(NEW_FEATURE_KEY);
    await expect(page.locator('.workspace__empty')).toBeVisible();
    await skeletonsSettled(page);
    await page.screenshot({ path: join(CAPTURES, 'workspace-none.png') });
  } finally {
    await second.close();
    empty.cleanup();
  }
});

test('the gallery shows the States section, with its busy buttons, skeletons, the card, the banner and the failed line', async () => {
  mkdirSync(CAPTURES, { recursive: true });
  const store = makeStore('empty');
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'ELECTRON_RENDERER_URL' && key !== 'HARNESS_GALLERY') {
      env[key] = value;
    }
  }
  env['HARNESS_GALLERY'] = '1';
  env['HARNESS_USER_DATA'] = store.userData;
  const app = await electron.launch({ args: [root], cwd: root, env });
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByRole('heading', { name: 'Design tokens gallery' })).toBeVisible();
    const section = page.locator('section[aria-labelledby="gallery-states"]');
    await section.scrollIntoViewIfNeeded();
    await expect(
      section.getByRole('heading', { name: 'States not drawn (section 9)' }),
    ).toBeVisible();
    // Two Reconnect buttons are drawn (the busy one and the banner's): each is scoped to its own row.
    const busyRow = section.locator('.gallery__row', { hasText: 'Busy' });
    await expect(busyRow.getByRole('button', { name: 'Reconnect', exact: true })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    const bannerRow = section.locator('.gallery__row', { hasText: 'Unreachable' });
    await expect(bannerRow.getByRole('button', { name: 'Reconnect', exact: true })).toBeVisible();
    await expect(section.getByRole('heading', { name: 'No projects yet' })).toBeVisible();
    await expect(section.getByText('The projects could not be loaded.')).toBeVisible();
    await skeletonsSettled(page);
    await section.screenshot({ path: join(CAPTURES, 'gallery-states.png') });
  } finally {
    await app.close();
    store.cleanup();
  }
});
