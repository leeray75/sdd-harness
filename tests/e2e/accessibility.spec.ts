import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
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
import { startFakeGithubServer } from '../support/fake-github-server';
import { startFakeSseServer } from '../support/fake-sse-server';

// The accessibility pass in the built app (p9-accessibility, T10, AC1 to AC7, AC9 to AC11). The axe-core scan runs on each page
// and dialog named by AC9. The rest checks focus, the action menu, the shortcuts behind a dialog, the announcer (the No providers
// bar, the budget bar, the skeletons), the logs' regions, reduced motion and the Builds side panel. axe-core is evaluated in the
// page (its source is read from node_modules), so the app's content security policy does not change. Captures go to
// test-results/accessibility/. Each test seeds its own app data in a temp folder through HARNESS_USER_DATA. The fake model server
// (tests/support/fake-sse-server.ts) answers the writer, the reviewer and the planner, with the build scripts of build-view.spec.ts.

const root = join(__dirname, '..', '..');
const CAPTURES = join(root, 'test-results', 'accessibility');
const AXE_SOURCE = readFileSync(join(root, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const NEW_FEATURE_KEY = `${MOD}+N`;
const SWITCHER_KEY = `${MOD}+P`;
const MENU_KEY = `${MOD}+K`;
const ACCENT_RING = 'rgb(110, 168, 254)';
const LONG = { timeout: 30_000 };
const VERY_LONG = { timeout: 60_000 };

const ALPHA_ID = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const BETA_ID = '4a2d3b5f-6c7e-4f80-9b0c-1d2e3f4a5b6c';
const FEATURE = 'build-demo';
const SESSION = 'e2000000-0000-4000-8000-000000000001';
const SESSION_TITLE = 'Build the demo';
const SERVER_ID = '8a1b2c3d-4e5f-4061-8a7b-9c0d1e2f3a4b';
const PRIVATE_ID = '9b2c3d4e-5f60-4172-9b8c-0d1e2f3a4b5c';
const SEEDED_SPEND = 799_900_000; // $0.7999 in billionths: the server's cost this month before the budget is set.
const BAR_SPOKEN = "Local box has used 80% or more of this month's budget.";
const NO_MODEL_SENTENCE = "No model is connected. The chat can't reply until one is.";

const PLAN = '# Plan\n\nStatus: approved\n\n## Steps\n1. Build the demo.\n';
const TASKS =
  '# Tasks\n\n- [ ] **T1: Show the bar.** Do it.\n- [ ] **T2: Show the build.** Do it.\n';
const SPECS = `---\nstatus: draft\nticket:\n---\n\n# ${FEATURE}\n\n## Goals\n\n- Show the build.\n\n## Acceptance criteria\n\n- The build runs.\n`;

/** The subset of the DOM the checks read inside evaluate (the same approach as states.spec.ts). */
type DomLike = {
  innerWidth: number;
  innerHeight: number;
  getComputedStyle(el: unknown): {
    outlineStyle: string;
    outlineWidth: string;
    outlineOffset: string;
    outlineColor: string;
  };
  document: {
    activeElement: { tagName: string; id: string; className: string } | null;
    querySelector(selector: string): unknown;
    getAnimations(): Array<{
      playState: string;
      effect: { getComputedTiming(): { iterations: number } } | null;
    }>;
  };
};

/** The axe-core surface the scan uses. */
type AxeLike = {
  run(
    context: unknown,
    options: unknown,
  ): Promise<{
    violations: Array<{ id: string; help: string; nodes: Array<{ target: unknown[] }> }>;
    incomplete: Array<{ id: string; nodes: Array<{ target: unknown[] }> }>;
  }>;
};

// ---- Fixtures ----

interface Store {
  userData: string;
  alpha: string;
  cleanup(): void;
}

function baseFolder(prefix: string): { base: string; userData: string; alpha: string } {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), prefix)));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  mkdirSync(userData, { recursive: true });
  mkdirSync(alpha, { recursive: true });
  return { base, userData, alpha };
}

function writeProjects(userData: string, alpha: string, beta: string | null): void {
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const projects = [
    { id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules },
  ];
  if (beta !== null) {
    projects.push({ id: BETA_ID, name: 'Beta', environment: { kind: 'local' }, root: beta, rules });
  }
  writeFileSync(
    join(userData, 'projects.json'),
    `${JSON.stringify({ version: 1, projects }, null, 2)}\n`,
  );
}

/**
 * A temp app-data folder. `projects`: Alpha (with feat-a's SPECS.md) and Beta. `empty`: no projects. `build`: Alpha with the
 * feature build-demo (its spec, plan and tasks) and its chat, linked to it, with one message.
 */
function makeStore(kind: 'empty' | 'projects' | 'build'): Store {
  const { base, userData, alpha } = baseFolder('sdd-e2e-a11y-');
  const beta = join(base, 'beta');
  mkdirSync(beta, { recursive: true });
  if (kind === 'empty') {
    writeFileSync(
      join(userData, 'projects.json'),
      `${JSON.stringify({ version: 1, projects: [] })}\n`,
    );
  } else {
    writeProjects(userData, alpha, kind === 'projects' ? beta : null);
  }
  if (kind === 'projects') {
    const folder = join(alpha, 'docs', 'specs', 'feat-a');
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, 'SPECS.md'),
      '---\nstatus: draft\nticket:\n---\n\n# Feature A\n\n## Goals\n\n- **G1:** one\n\n## Acceptance criteria\n\n- **AC1:** two\n',
    );
  }
  if (kind === 'build') {
    const folder = join(alpha, 'docs', 'specs', FEATURE);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'PLAN.md'), PLAN, 'utf8');
    writeFileSync(join(folder, 'SPECS.md'), SPECS, 'utf8');
    writeFileSync(join(folder, 'tasks.md'), TASKS, 'utf8');
    const sessions = join(userData, 'sessions', ALPHA_ID);
    mkdirSync(sessions, { recursive: true });
    const created = Date.now() - 120_000;
    const lines: unknown[] = [
      {
        v: 1,
        kind: 'session',
        id: SESSION,
        project: ALPHA_ID,
        feature: null,
        title: SESSION_TITLE,
        created,
      },
      { kind: 'link', feature: FEATURE, at: created + 1 },
      {
        kind: 'message',
        id: randomUUID(),
        role: 'user',
        text: 'Build the demo.',
        at: created + 10,
      },
    ];
    writeFileSync(
      join(sessions, `${SESSION}.jsonl`),
      `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`,
      'utf8',
    );
  }
  return { userData, alpha, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/**
 * The usage store (as usage-budgets.spec.ts seeds it): a server "Local box" at the fake server's address, not private, that is
 * the planner's model, and a private "Lab box". One record puts Local box at $0.7999 of this month, just under 80%.
 */
function makeUsageStore(serverUrl: string): Store {
  const { base, userData, alpha } = baseFolder('sdd-e2e-a11y-usage-');
  writeProjects(userData, alpha, null);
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
    assignments: { planner: { model: { provider: SERVER_ID, model: 'gpt-4o' }, backup: null } },
  };
  writeFileSync(join(userData, 'models.json'), `${JSON.stringify(models, null, 2)}\n`);
  mkdirSync(join(userData, 'usage'), { recursive: true });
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
  return { userData, alpha, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/**
 * Launches the built app with the given spike variables (none: the saved servers only, and the No providers bar when no
 * server is assigned). The developer's own spike variables and data folder are left out.
 */
/**
 * With `github`, the app talks to the fake GitHub server at that address (HARNESS_GITHUB_API_URL), and it runs with the mock
 * keychain and the weak-backend override, as new-feature-flow.spec.ts launches it, so a token can be saved in the test.
 */
async function launchWith(
  userData: string,
  spike: Record<string, string>,
  github?: string,
): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key.startsWith('HARNESS_SPIKE_') || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_AGENT_SPIKE' || key === 'HARNESS_GALLERY') continue;
    if (key === 'HARNESS_GITHUB_API_URL' || key === 'HARNESS_ALLOW_WEAK_SECRETS') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  Object.assign(env, spike);
  if (github === undefined) return electron.launch({ args: [root], cwd: root, env });
  env['HARNESS_GITHUB_API_URL'] = github;
  env['HARNESS_ALLOW_WEAK_SECRETS'] = '1';
  return electron.launch({
    args: ['--use-mock-keychain', '--password-store=basic', root],
    cwd: root,
    env,
  });
}

/** The fake model server's variables: the writer, the reviewer and the planner answer from it. */
function fakeModelEnv(url: string): Record<string, string> {
  return { HARNESS_SPIKE_PRESET: 'vllm', HARNESS_SPIKE_BASE_URL: url, HARNESS_SPIKE_MODEL: 'fake' };
}

/**
 * Sets the window's content size and waits for the app to show Projects, its first screen. The width is waited for; the height
 * is not checked here, because on a small screen (macOS CI caps the window at about 680 px) the window can be shorter than asked.
 * A check that depends on the height reads `innerHeight` itself, and a collapsed pane is opened before it is used.
 */
async function openPage(app: ElectronApplication, width = 1440, height = 900): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
    },
    { width, height },
  );
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as DomLike).innerWidth))
    .toBe(width);
  await expect(
    page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
  ).toBeVisible();
  return page;
}

// ---- Navigation and helpers ----

/** The rail's button for a page. It is hidden on the Workspace at 1024 px and wider, so it is pressed from another page. */
function railButton(page: Page, name: string): Locator {
  return page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true });
}

/** A located element's box, as numbers. The check fails when the element is not drawn. */
async function boxOf(
  page: Page,
  selector: string,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `${selector} is drawn`).not.toBeNull();
  return box as { x: number; y: number; width: number; height: number };
}

/** Waits until no skeleton is left on the page, so a scan or a measure never sees a loading state. */
async function loaded(page: Page): Promise<void> {
  await expect(page.locator('.app-main .skeleton')).toHaveCount(0);
}

function sidebar(page: Page): Locator {
  return page.getByRole('complementary', { name: 'Features' });
}

/** The Next bar: the labelled region above the message box. */
function nextBar(page: Page): Locator {
  return page.getByRole('region', { name: 'Next', exact: true });
}

/** The Workspace, from a page that has the rail. */
async function goWorkspace(page: Page): Promise<void> {
  await railButton(page, 'Workspace').click();
  await expect(sidebar(page)).toBeVisible();
}

/** Builds, from the Workspace: the sidebar's Models & settings, then the rail's Builds. */
async function goBuildsFromWorkspace(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Models & settings', exact: true }).click();
  await railButton(page, 'Builds').click();
  await expect(page.locator('.builds-page')).toBeVisible();
}

/** Models and agents, from the Workspace: the sidebar's Models & settings, then the rail (the Workspace hides the rail). */
async function goModelsFromWorkspace(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Models & settings', exact: true }).click();
  await expect(page.locator('.models__title')).toBeVisible();
}

/** Approves the feature's spec and starts its build through the Next bar, on the Workspace. The build runs on the fake server. */
async function approveAndStartBuild(page: Page): Promise<void> {
  await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
  await nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }).click();
  await expect(nextBar(page)).toContainText('Start the build', LONG);
  await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();
  await expect(nextBar(page)).toHaveClass(/next-bar--working/, LONG);
}

/** Approves and starts the build, then opens the Builds page (See every step). */
async function startBuildAndOpenBuilds(page: Page): Promise<void> {
  await approveAndStartBuild(page);
  await nextBar(page).getByRole('button', { name: 'See every step', exact: true }).click();
  await expect(page.getByRole('heading', { name: `${FEATURE} · build`, exact: true })).toBeVisible(
    LONG,
  );
}

/** A screenshot at the given window size, in the captures folder. */
async function capture(page: Page, name: string): Promise<void> {
  mkdirSync(CAPTURES, { recursive: true });
  await page.screenshot({ path: join(CAPTURES, `${name}.png`) });
}

/** The axe-core scan (AC9): WCAG 2.0, 2.1 and 2.2 A and AA, target size included. The pointer is moved off the controls first. */
async function scan(page: Page, label: string): Promise<void> {
  await loaded(page);
  await page.mouse.move(1, 1);
  await page.evaluate(AXE_SOURCE);
  const found = await page.evaluate(async () => {
    const axe = (globalThis as unknown as { axe: AxeLike }).axe;
    const result = await axe.run((globalThis as unknown as { document: unknown }).document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      rules: { 'target-size': { enabled: true } },
      resultTypes: ['violations', 'incomplete'],
    });
    const named = new Set(['aria-prohibited-attr', 'aria-valid-attr-value']);
    return {
      violations: result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`),
      incomplete: result.incomplete
        .filter((v) => named.has(v.id))
        .map((v) => `${v.id} (${v.nodes.length})`),
    };
  });
  expect(found.violations, `${label}: violations`).toEqual([]);
  expect(found.incomplete, `${label}: incomplete`).toEqual([]);
}

/** The element with the focus, as its tag and id. */
async function focusedOn(page: Page): Promise<{ tag: string; id: string; className: string }> {
  return page.evaluate(() => {
    const active = (globalThis as unknown as DomLike).document.activeElement;
    return {
      tag: active?.tagName ?? 'none',
      id: active?.id ?? '',
      className: String(active?.className ?? ''),
    };
  });
}

/** The computed outline of a located element. */
async function outlineOf(
  locator: Locator,
): Promise<{ style: string; width: string; offset: string; color: string }> {
  return locator.evaluate((el) => {
    const style = (globalThis as unknown as DomLike).getComputedStyle(el);
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      offset: style.outlineOffset,
      color: style.outlineColor,
    };
  });
}

/** The count of animations that run forever and are running now (reduced motion must leave none). */
async function runningEndless(page: Page): Promise<number> {
  return page.evaluate(() => {
    const animations = (globalThis as unknown as DomLike).document.getAnimations();
    return animations.filter(
      (a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity,
    ).length;
  });
}

/** A mark on an element, to tell later whether it is the same element (a region that was not replaced keeps its mark). */
async function mark(locator: Locator, value: string): Promise<void> {
  await locator.evaluate((el, text) => {
    (el as unknown as Record<string, unknown>)['__mark'] = text;
  }, value);
}

async function markIs(locator: Locator, value: string): Promise<boolean> {
  return locator.evaluate(
    (el, text) => (el as unknown as Record<string, unknown>)['__mark'] === text,
    value,
  );
}

/**
 * Records the text added to the announcer's region from now on (a MutationObserver on the region; the region is the app's one
 * region for the whole run). The recording is kept in window.__announced.
 */
/**
 * The recorder as an init script: it runs before the app's first script, so it sees the announcer's region when the region is
 * drawn (window.__log gets 'attached' first, with the region's child count at that moment), and every text added after that
 * (window.__announced). Nothing is missed, because it starts with the document.
 */
const RECORDER_SCRIPT = `(() => {
  const g = globalThis;
  g.__announced = [];
  g.__log = [];
  g.__attachedRegion = null;
  const attach = (region) => {
    if (g.__attachedRegion === region) return;
    g.__attachedRegion = region;
    g.__log.push('attached:' + region.childElementCount);
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (node.textContent) {
            g.__announced.push(node.textContent);
            g.__log.push('added');
          }
        }
      }
    }).observe(region, { childList: true, subtree: true });
  };
  const find = () => document.querySelector('[data-testid="announcer"]');
  const first = find();
  if (first) attach(first);
  new MutationObserver(() => {
    const region = find();
    if (region) attach(region);
  }).observe(document, { childList: true, subtree: true });
})();`;

/** Installs the recorder for every page load, and reloads the window so the recorder starts with the document. */
async function recordAnnouncerFromStart(page: Page): Promise<void> {
  await page.addInitScript(RECORDER_SCRIPT);
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
  await expect(
    page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
  ).toBeVisible();
}

/** The announcer's log: 'attached:<count>' first, then 'added' for each text. */
async function announcerLog(page: Page): Promise<string[]> {
  return page.evaluate(() => (globalThis as unknown as { __log: string[] }).__log);
}

async function announced(page: Page): Promise<string[]> {
  return page.evaluate(() => (globalThis as unknown as { __announced: string[] }).__announced);
}

// ---- The tests ----

test.describe('the accessibility pass (p9-accessibility)', () => {
  test('the scan finds no violation on Projects with projects and with none', async () => {
    const projects = makeStore('projects');
    const app = await launchWith(projects.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await scan(page, 'Projects with projects');
    } finally {
      await app.close();
      projects.cleanup();
    }
    const empty = makeStore('empty');
    const emptyApp = await launchWith(empty.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(emptyApp);
      await scan(page, 'Projects with none');
    } finally {
      await emptyApp.close();
      empty.cleanup();
    }
  });

  test('the scan finds no violation on the Add project wizard, the Add a server wizard and the Add provider dialog', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await page.getByRole('button', { name: 'Add project', exact: true }).first().click();
      await scan(page, 'Add project wizard');

      await railButton(page, 'Models').click();
      await expect(page.locator('.models__title')).toBeVisible();
      await page.getByRole('button', { name: 'Add provider', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Add a provider' })).toBeVisible();
      await scan(page, 'Add provider dialog');
      await page.keyboard.press('Escape');

      await page
        .getByRole('button', { name: 'Add a self-hosted server', exact: false })
        .first()
        .click();
      await scan(page, 'Add a server wizard');
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on the Workspace: the switcher, a feature with its documents and the reader', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await page.keyboard.press(NEW_FEATURE_KEY);
      await scan(page, 'Workspace with New feature');
      await page.keyboard.press(SWITCHER_KEY);
      await expect(page.getByRole('listbox', { name: 'Projects' })).toBeVisible();
      await scan(page, 'Workspace with the open switcher');
      await page.keyboard.press('Escape');

      await sidebar(page).locator('.ws-item', { hasText: 'feat-a' }).click();
      // On a short window (a small screen) the documents pane starts collapsed, and "Open full" is not drawn until it opens.
      // The toggle is waited for first, so the state is read after the pane is drawn (as openPanel does in documents-pane.spec).
      const toggle = page.getByRole('button', { name: /^(Expand|Collapse)$/ }).first();
      await expect(toggle).toBeVisible(LONG);
      if ((await toggle.textContent())?.trim() === 'Expand') {
        await toggle.click();
      }
      await expect(page.getByRole('button', { name: 'Collapse', exact: true })).toBeVisible(LONG);
      await expect(page.getByRole('button', { name: 'Open full', exact: true })).toBeVisible();
      await scan(page, 'Workspace with a feature and its documents');
      await page.getByRole('button', { name: 'Open full', exact: true }).click();
      await expect(page.locator('.docs-reader')).toBeVisible();
      await scan(page, 'Documents reader');
      await page.keyboard.press('Escape');
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on the Workspace with a chat that has a reply (fake model)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await goWorkspace(page);
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await page.getByRole('textbox', { name: 'Message' }).fill('Say hello.');
      await page.getByRole('textbox', { name: 'Message' }).press('Enter');
      await expect(page.locator('.chat-msg--assistant .chat-msg__card')).toContainText(
        'Hello',
        VERY_LONG,
      );
      await scan(page, 'Workspace with a chat reply');
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on Builds with no build, and on both tabs of Models and agents', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await railButton(page, 'Builds').click();
      await expect(page.locator('.builds-page')).toBeVisible();
      await scan(page, 'Builds with no build');

      await railButton(page, 'Models').click();
      await expect(page.locator('.models__title')).toBeVisible();
      await scan(page, 'Models and agents, providers tab');
      await page
        .getByRole('navigation', { name: 'Settings sections' })
        .getByRole('button', { name: 'Usage and budgets', exact: true })
        .click();
      await scan(page, 'Models and agents, usage tab');
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on Builds with a build running: rounds, agents, issues, files and the Activity log', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const store = makeStore('build');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await goWorkspace(page);
      await startBuildAndOpenBuilds(page);
      await expect(page.locator('.activity-log')).toBeVisible(LONG);
      await expect(page.locator('.task-row--now')).toBeVisible(LONG);
      await scan(page, 'Builds with a build running');
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on the Usage and budgets dialog, Set a monthly budget', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    const store = makeUsageStore(server.url);
    const app = await launchWith(store.userData, {});
    try {
      const page = await openPage(app);
      await railButton(page, 'Models').click();
      await page
        .getByRole('navigation', { name: 'Settings sections' })
        .getByRole('button', { name: 'Usage and budgets', exact: true })
        .click();
      await page.getByRole('button', { name: 'Set budget for Local box' }).click();
      await expect(
        page.getByRole('dialog', { name: 'Set a monthly budget for Local box' }),
      ).toBeVisible();
      await scan(page, 'Set a monthly budget dialog');
      await page.keyboard.press('Escape');
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on the Usage and budgets tab with the Pilot metrics section (AC12, p9-pilot-metrics)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    const store = makeUsageStore(server.url);
    const app = await launchWith(store.userData, {});
    try {
      const page = await openPage(app, 1280, 680);
      await railButton(page, 'Models').click();
      await page
        .getByRole('navigation', { name: 'Settings sections' })
        .getByRole('button', { name: 'Usage and budgets', exact: true })
        .click();
      const heading = page.getByRole('heading', { name: 'Pilot metrics', level: 2, exact: true });
      await heading.scrollIntoViewIfNeeded();
      await expect(heading).toBeVisible();
      await scan(page, 'Usage and budgets with the Pilot metrics section');
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on Builds with a refused call that has the wrongly-blocked mark (AC12, p9-pilot-metrics)', async () => {
    const store = makeStore('projects');
    // A ledger and a task list make the Builds page show a build, and an activity log holds one refused call.
    const folder = join(store.alpha, 'docs', 'specs', 'feat-a');
    writeFileSync(join(folder, 'build-ledger.md'), '# Build ledger\n\nphase: writing\n');
    writeFileSync(join(folder, 'tasks.md'), '# Tasks\n\n- [ ] **T1 — First task.** Do it.\n');
    const activity = join(store.userData, 'activity', ALPHA_ID);
    mkdirSync(activity, { recursive: true });
    writeFileSync(
      join(activity, 'feat-a.jsonl'),
      `${JSON.stringify({
        kind: 'tool',
        at: new Date(Date.now() - 60_000).toISOString(),
        job: 'writer',
        tool: 'run_command',
        target: 'rm',
        allowed: false,
        reason: 'denied by policy',
      })}\n`,
    );
    const app = await launchWith(store.userData, {});
    try {
      const page = await openPage(app, 1280, 680);
      await goWorkspace(page);
      await page
        .getByRole('complementary', { name: 'Features' })
        .getByText('feat-a', { exact: true })
        .click();
      await goBuildsFromWorkspace(page);
      const mark = page
        .locator('.activity-log')
        .getByRole('button', { name: /Mark as wrongly blocked/ });
      await expect(mark).toBeVisible(LONG);
      await scan(page, 'Builds with the Activity mark');
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test("the scan finds no violation on the update bar and What's new (AC8, p9-auto-update)", async () => {
    // The fake updater's fixture (read only in an unpackaged run): a ready version with notes, and the automatic check off.
    const { base, userData } = baseFolder('sdd-e2e-a11y-update-');
    writeFileSync(
      join(userData, 'update-fake.json'),
      `${JSON.stringify({ scenario: 'ready', mode: 'in-place', version: '0.2.0', notes: 'Fixes & more' })}\n`,
    );
    writeFileSync(
      join(userData, 'update-settings.json'),
      `${JSON.stringify({ version: 1, autoCheck: false })}\n`,
    );
    const app = await launchWith(userData, {});
    try {
      const page = await openPage(app);
      await page.keyboard.press(MENU_KEY);
      await page
        .getByRole('dialog', { name: 'Actions' })
        .getByRole('option', { name: 'Check for updates', exact: true })
        .click();
      const bar = page.locator('.update-bar');
      await expect(bar).toBeVisible();
      await scan(page, 'Update bar');
      await bar.getByRole('button', { name: "What's new", exact: true }).click();
      await expect(page.getByRole('dialog', { name: "What's new in 0.2.0" })).toBeVisible();
      await scan(page, "What's new dialog");
      await page.keyboard.press('Escape');
    } finally {
      await app.close();
      rmSync(base, { recursive: true, force: true });
    }
  });

  test('the scan finds no violation on the action menu, open with the shortcut', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await page.keyboard.press(MENU_KEY);
      await expect(page.getByRole('dialog', { name: 'Actions' })).toBeVisible();
      await scan(page, 'Action menu');
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the switcher list and the search field show their rings while they have the focus (AC1)', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await page.keyboard.press(NEW_FEATURE_KEY);
      await page.keyboard.press(SWITCHER_KEY);
      const list = page.getByRole('listbox', { name: 'Projects' });
      await expect(list).toBeFocused();
      const ring = await outlineOf(list.locator('.ws-switcher__option--active'));
      expect(ring.style).toBe('solid');
      expect(ring.width).toBe('2px');
      expect(ring.offset).toBe('-2px');
      expect(ring.color).toBe(ACCENT_RING);
      await page.keyboard.press('Escape');

      await page.locator('.ws-search__input').focus();
      const box = await outlineOf(page.locator('.ws-search'));
      expect(box.style).toBe('solid');
      expect(box.width).toBe('2px');
      expect(box.offset).toBe('2px');
      expect(box.color).toBe(ACCENT_RING);
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('pressing Workspace in the rail and Models & settings in the sidebar keeps the focus on a shown element (AC2)', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await railButton(page, 'Builds').click();
      await expect(page.locator('.builds-page')).toBeVisible();
      await railButton(page, 'Workspace').focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('.workspace')).toBeVisible();
      const afterRail = await focusedOn(page);
      expect(afterRail.tag).not.toBe('BODY');
      expect(afterRail.tag).not.toBe('none');

      await sidebar(page).getByRole('button', { name: 'Models & settings', exact: true }).focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('.models__title')).toBeVisible();
      const afterSidebar = await focusedOn(page);
      expect(afterSidebar.tag).not.toBe('BODY');
      expect(afterSidebar.tag).not.toBe('none');
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the action menu filters, runs a page, opens a feature, switches project, and closes with Esc and with the shortcut (AC3)', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      const menu = page.getByRole('dialog', { name: 'Actions' });
      await page.keyboard.press(MENU_KEY);
      await expect(menu).toBeVisible();
      const field = menu.getByRole('combobox');
      await expect(field).toBeFocused();
      await expect(menu.getByRole('option', { name: /New feature/ })).toHaveCount(1);
      await expect(
        menu.getByRole('option', { name: /Approve|Mark as done|Commit|Push/ }),
      ).toHaveCount(0);

      // Typing filters, and the first option is active.
      await field.fill('builds');
      await expect(menu.getByRole('option')).toHaveCount(1);
      await field.press('Enter');
      await expect(menu).toHaveCount(0);
      await expect(page.locator('.builds-page')).toBeVisible();

      // Esc closes and gives the focus back to the rail button it had.
      await railButton(page, 'Projects').focus();
      await page.keyboard.press(MENU_KEY);
      await expect(menu).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      await expect(railButton(page, 'Projects')).toBeFocused();

      // The shortcut closes it too.
      await page.keyboard.press(MENU_KEY);
      await expect(menu).toBeVisible();
      await page.keyboard.press(MENU_KEY);
      await expect(menu).toHaveCount(0);

      // Esc, then the shortcut at once: the menu opens again (O2).
      await page.keyboard.press(MENU_KEY);
      await expect(menu).toBeVisible();
      await page.keyboard.press('Escape');
      await page.keyboard.press(MENU_KEY);
      await expect(menu).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);

      // Open a feature: the Workspace shows Alpha's feature.
      await page.keyboard.press(MENU_KEY);
      await menu.getByRole('combobox').fill('open feat-a');
      await menu.getByRole('combobox').press('Enter');
      await expect(menu).toHaveCount(0);
      await expect(page.locator('.workspace')).toBeVisible();

      // Switch project opens the switcher's list, which has the focus.
      await page.keyboard.press(MENU_KEY);
      await menu.getByRole('combobox').fill('switch project');
      await menu.getByRole('combobox').press('Enter');
      await expect(page.getByRole('listbox', { name: 'Projects' })).toBeFocused();
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('no shortcut acts while a dialog or the reader is open (AC4)', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await railButton(page, 'Models').click();
      await expect(page.locator('.models__title')).toBeVisible();
      await page.getByRole('button', { name: 'Add provider', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Add a provider' });
      await expect(dialog).toBeVisible();
      await page.keyboard.press(SWITCHER_KEY);
      await page.keyboard.press(NEW_FEATURE_KEY);
      await page.keyboard.press(MENU_KEY);
      await expect(dialog).toBeVisible();
      await expect(page.getByRole('dialog', { name: 'Actions' })).toHaveCount(0);
      await expect(page.getByRole('listbox', { name: 'Projects' })).toHaveCount(0);
      await expect(page.locator('.models__title')).toBeVisible();
      await page.keyboard.press('Escape');
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the No providers sentence is read once through the announcer, and the bar has no live region (AC5)', async () => {
    const store = makeStore('empty');
    const app = await launchWith(store.userData, {});
    try {
      const page = await openPage(app);
      await recordAnnouncerFromStart(page);
      // The region is on the page, and empty, before the first text arrives (AC5).
      const log = await announcerLog(page);
      expect(log[0]).toBe('attached:0');
      await expect(page.locator('.no-providers')).toBeVisible();
      const region = page.locator('[data-testid="announcer"]');
      await expect(region).toHaveCount(1);
      await expect(region.locator('p', { hasText: NO_MODEL_SENTENCE })).toHaveCount(1);
      await expect(page.locator('.no-providers[role="status"]')).toHaveCount(0);
      expect((await announced(page)).filter((text) => text === NO_MODEL_SENTENCE)).toHaveLength(1);
      // A page change does not read it again.
      await railButton(page, 'Models').click();
      await expect(page.locator('.models__title')).toBeVisible();
      await railButton(page, 'Projects').click();
      await expect(page.locator('.no-providers')).toBeVisible();
      expect((await announced(page)).filter((text) => text === NO_MODEL_SENTENCE)).toHaveLength(1);
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the budget bar is read once when it appears, and a change of the amount alone adds nothing (AC5)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue({ file: 'hello.sse' }, { file: 'hello.sse' });
    const store = makeUsageStore(server.url);
    const app = await launchWith(store.userData, {});
    try {
      const page = await openPage(app);
      await recordAnnouncerFromStart(page);
      await railButton(page, 'Models').click();
      await page
        .getByRole('navigation', { name: 'Settings sections' })
        .getByRole('button', { name: 'Usage and budgets', exact: true })
        .click();
      await page.getByRole('button', { name: 'Set budget for Local box' }).click();
      await page.getByLabel('Monthly budget, in US dollars').fill('1.00');
      await page.getByLabel('Monthly budget, in US dollars').press('Enter');
      await expect(
        page.getByRole('dialog', { name: 'Set a monthly budget for Local box' }),
      ).toHaveCount(0);

      await goWorkspace(page);
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await page.getByRole('textbox', { name: 'Message' }).fill('Check the usage.');
      await page.getByRole('textbox', { name: 'Message' }).press('Enter');
      await expect(page.locator('.chat-msg--assistant')).toHaveCount(1, VERY_LONG);
      await expect(page.locator('.usage-bar')).toBeVisible(VERY_LONG);
      const region = page.locator('[data-testid="announcer"]');
      await expect(region.locator('p', { hasText: BAR_SPOKEN })).toHaveCount(1);
      expect((await announced(page)).filter((text) => text === BAR_SPOKEN)).toHaveLength(1);

      // A second reply moves the amount (80.1%) and not the level. Wait until it is finished (two saved replies, and no
      // live one), then nothing new is announced.
      await expect(page.getByRole('textbox', { name: 'Message' })).toBeEnabled(VERY_LONG);
      await page.getByRole('textbox', { name: 'Message' }).fill('Again.');
      await page.getByRole('textbox', { name: 'Message' }).press('Enter');
      await expect(page.locator('.chat-msg--assistant')).toHaveCount(2, VERY_LONG);
      await expect(page.locator('.chat-msg--live')).toHaveCount(0);
      await expect(page.getByRole('textbox', { name: 'Message' })).toBeEnabled(VERY_LONG);
      expect((await announced(page)).filter((text) => text.includes('Local box'))).toHaveLength(1);
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('a dialog with a status line has its own region while it is empty (AC5)', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await railButton(page, 'Models').click();
      await page.getByRole('button', { name: 'Add provider', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Add a provider' });
      await expect(dialog.locator('[role="status"]')).toHaveCount(1);
      await expect(dialog.locator('[role="status"]')).toBeEmpty();
      await page.keyboard.press('Escape');
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the Activity log: a new line is added to the same region, and a filter change makes a new one (AC6)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue(
      { file: 'build-refused.sse' },
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const store = makeStore('build');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await goWorkspace(page);
      await startBuildAndOpenBuilds(page);
      const activity = page.locator('.builds-page .activity-log');
      const region = activity.locator('[role="log"]');
      await expect(region).toBeVisible(LONG);
      // Wait for the first lines, which arrive with the first read, then mark the region.
      await expect(region.locator('li')).not.toHaveCount(0, LONG);
      await mark(region, 'first');
      const before = await region.locator('li').count();
      await expect.poll(() => region.locator('li').count(), LONG).toBeGreaterThan(before);
      expect(await markIs(region, 'first')).toBe(true);

      // A filter change draws a new region.
      await activity
        .getByRole('group', { name: 'Filter', exact: true })
        .getByRole('button', { name: 'Rules', exact: true })
        .click();
      await expect(region).toBeVisible();
      expect(await markIs(region, 'first')).toBe(false);
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test("the chat's list: a new message is added to the same list, and changing the chat makes a new one (AC6)", async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    const store = makeStore('build');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await goWorkspace(page);
      // The seeded chat is linked to the feature, so its row shows the feature's name.
      await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
      const list = page.locator('ol.chat__list');
      await expect(list).toBeVisible(LONG);
      await mark(list, 'history');
      await page.getByRole('textbox', { name: 'Message' }).fill('Second message.');
      await page.getByRole('textbox', { name: 'Message' }).press('Enter');
      await expect(page.locator('.chat-msg--assistant .chat-msg__card')).toContainText(
        'Hello',
        VERY_LONG,
      );
      expect(await markIs(list, 'history')).toBe(true);

      // Another chat (New feature), then back to the feature's chat: the list is a new element, and the history is not read.
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await expect(page.getByRole('textbox', { name: 'Message' })).toBeVisible();
      await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
      await expect(list).toBeVisible(LONG);
      expect(await markIs(list, 'history')).toBe(false);
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('reduced motion stops the endless animations of a running build; without it one runs (AC7)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const store = makeStore('build');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await goWorkspace(page);
      await approveAndStartBuild(page);
      // The spinners are on the page: the Next bar's, and the live agent's on the Builds page. Only then is "none running" a check.
      await expect(page.locator('.next-bar__spinner')).toBeVisible(LONG);
      await expect.poll(() => runningEndless(page), LONG).toBe(0);
      await expect(nextBar(page)).toHaveClass(/next-bar--working/);
      await nextBar(page).getByRole('button', { name: 'See every step', exact: true }).click();
      await expect(page.locator('.build-main__ring').first()).toBeVisible(LONG);
      await expect.poll(() => runningEndless(page), LONG).toBe(0);
      await page.getByRole('button', { name: 'Back to chat', exact: true }).click();
      await expect(nextBar(page)).toHaveClass(/next-bar--working/);
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('without reduced motion the build has an endless animation running, so the check above can fail (AC7)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const store = makeStore('build');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await goWorkspace(page);
      await approveAndStartBuild(page);
      await expect(page.locator('.next-bar__spinner')).toBeVisible(LONG);
      await expect.poll(() => runningEndless(page), LONG).toBeGreaterThan(0);
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('the Builds side panel reaches the top, the right and the bottom of the content of the main area (AC10)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const store = makeStore('build');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await goWorkspace(page);
      await startBuildAndOpenBuilds(page);
      await loaded(page);
      await expect(page.locator('.builds-page__side')).toBeVisible(LONG);
      // The main area is read at its top, so the page's content starts where the main area's box starts.
      await page
        .locator('.app-main')
        .first()
        .evaluate((el) => {
          (el as unknown as { scrollTop: number }).scrollTop = 0;
        });
      const main = await boxOf(page, '.app-main');
      const side = await boxOf(page, '.builds-page__side');
      const metrics = await page
        .locator('.app-main')
        .first()
        .evaluate((el) => ({
          width: (el as unknown as { clientWidth: number }).clientWidth,
          height: (el as unknown as { clientHeight: number }).clientHeight,
          scrollHeight: (el as unknown as { scrollHeight: number }).scrollHeight,
        }));
      const innerHeight = await page.evaluate(() => (globalThis as unknown as DomLike).innerHeight);
      expect(Math.round(side.y - main.y), 'aside top = main top').toBe(0);
      expect(
        Math.round(main.x + metrics.width - (side.x + side.width)),
        'aside right = main right',
      ).toBe(0);
      // The aside reaches the bottom of the content: the page's own height, which is the main area's height when the page
      // fits, and its scrollable height when it does not (a short window).
      expect(
        Math.abs(side.y + side.height - main.y - Math.max(metrics.height, metrics.scrollHeight)),
        'aside bottom = bottom of the content',
      ).toBeLessThanOrEqual(1);
      // Only a window that really is 900 px high is checked to fit without a scroll bar.
      if (innerHeight === 900) {
        expect(
          metrics.scrollHeight,
          'the Builds page does not scroll at 900 px high',
        ).toBeLessThanOrEqual(metrics.height);
      }
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('the Builds page starts below a bar above it, at the main area 28 px (AC10)', async () => {
    const store = makeStore('empty');
    const app = await launchWith(store.userData, {});
    try {
      const page = await openPage(app);
      await railButton(page, 'Builds').click();
      await expect(page.locator('.builds-page')).toBeVisible();
      await loaded(page);
      const bar = await boxOf(page, '.no-providers');
      const main = await boxOf(page, '.app-main');
      const width = await page
        .locator('.app-main')
        .first()
        .evaluate((el) => (el as unknown as { clientWidth: number }).clientWidth);
      const builds = await boxOf(page, '.builds-page');
      // The app keeps 12 px between a bar and what follows it, on every page; the bar's sides are the main area's 28 px.
      expect(
        Math.round(builds.y - (bar.y + bar.height)),
        'the page starts 12 px below the bar',
      ).toBe(12);
      expect(Math.round(bar.x - main.x), 'the bar left inset is 28').toBe(28);
      expect(Math.round(main.x + width - (bar.x + bar.width)), 'the bar right inset is 28').toBe(
        28,
      );
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('with the No providers bar above, the Builds side panel starts at the page top, below the bar (AC10)', async () => {
    // No model is connected, so the bar shows; the feature's documents and its ledger are on disk (the build need not run).
    const store = makeStore('build');
    writeFileSync(
      join(store.alpha, 'docs', 'specs', FEATURE, 'build-ledger.md'),
      'state: running\nrevision: 1\nresume on approve: no\ncurrent round: 1 of 3, in revision 1\nphase: implementing\npaused by: none\nWriter: fake    Reviewer: fake\n',
      'utf8',
    );
    const app = await launchWith(store.userData, {});
    try {
      const page = await openPage(app);
      await goWorkspace(page);
      await sidebar(page).locator('.ws-item', { hasText: FEATURE }).click();
      await goBuildsFromWorkspace(page);
      await loaded(page);
      const bar = await boxOf(page, '.no-providers');
      const builds = await boxOf(page, '.builds-page');
      const side = await boxOf(page, '.builds-page__side');
      expect(
        Math.round(builds.y - (bar.y + bar.height)),
        'the page starts below the bar, 12 px',
      ).toBe(12);
      expect(Math.round(side.y - builds.y), 'the side panel starts at the page top').toBe(0);
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('at 1024 by 680 the Builds page during a build is not cut off sideways, and it scrolls (AC10)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const store = makeStore('build');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app, 1024, 680);
      await goWorkspace(page);
      await startBuildAndOpenBuilds(page);
      await loaded(page);
      const metrics = await page
        .locator('.app-main')
        .first()
        .evaluate((el) => {
          const main = el as unknown as {
            scrollWidth: number;
            clientWidth: number;
            scrollHeight: number;
            clientHeight: number;
          };
          return {
            sideways: main.scrollWidth - main.clientWidth,
            tall: main.scrollHeight - main.clientHeight,
          };
        });
      expect(metrics.sideways).toBeLessThanOrEqual(1);
      expect(metrics.tall).toBeGreaterThan(0);
      await capture(page, 'builds-1024x680-build');
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on the Projects card menu open, and on the Rename project dialog (AC9, O16)', async () => {
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'));
    try {
      const page = await openPage(app);
      await page.getByRole('button', { name: 'More actions for Alpha', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Rename', exact: true })).toBeVisible();
      await scan(page, 'Projects card menu');
      await page.getByRole('button', { name: 'Rename', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Rename project', exact: true })).toBeVisible();
      await scan(page, 'Rename project dialog');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Rename project', exact: true })).toHaveCount(
        0,
      );
    } finally {
      await app.close();
      store.cleanup();
    }
  });

  test('the scan finds no violation on the Connect GitHub Issues dialog, with and without the repository field (AC9, O16)', async () => {
    const github = await startFakeGithubServer();
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv('http://127.0.0.1:9'), github.url);
    try {
      const page = await openPage(app);
      await goWorkspace(page);
      await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
      await page.getByRole('button', { name: /Start from a ticket/ }).click();
      const dialog = page.getByRole('dialog', { name: 'Connect GitHub Issues', exact: true });
      await expect(dialog).toBeVisible();
      await scan(page, 'Connect GitHub Issues dialog, token step');

      // Save a made-up token (as new-feature-flow.spec.ts does): the repository field shows, with no hint drawn for it (G9).
      await dialog.getByLabel('GitHub token', { exact: true }).fill('good-token');
      await dialog.getByRole('button', { name: 'Save token', exact: true }).click();
      const repo = dialog.getByLabel('Repository (owner/name)', { exact: true });
      await expect(repo).toBeVisible();
      await scan(page, 'Connect GitHub Issues dialog, repository step');
      await page.keyboard.press('Escape');
    } finally {
      await app.close();
      await github.close();
      store.cleanup();
    }
  });

  /** A new chat with the fake model, its reply (list-files) streamed slowly, so the progress step stays on the page while it runs. */
  async function startSlowReply(page: Page): Promise<void> {
    await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
    await page.getByRole('textbox', { name: 'Message' }).fill('Which way should we go?');
    await page.getByRole('textbox', { name: 'Message' }).press('Enter');
  }

  test('reduced motion stops the progress step spinner while a reply is written (AC7, O12)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue({ file: 'list-files.sse' }, { file: 'hello.sse', chunkDelayMs: 2500 });
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await goWorkspace(page);
      await startSlowReply(page);
      await expect(page.locator('.progress-steps__spinner').first()).toBeVisible(LONG);
      await expect.poll(() => runningEndless(page), LONG).toBe(0);
      expect(await runningEndless(page)).toBe(0);
      // The reply is still being written, so the count of 0 was read while the spinner was on the page.
      await expect(page.locator('.chat-msg--live')).toBeVisible();
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('without reduced motion the progress step spinner runs, so the check above can fail (AC7, O12)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue({ file: 'list-files.sse' }, { file: 'hello.sse', chunkDelayMs: 2500 });
    const store = makeStore('projects');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await goWorkspace(page);
      await startSlowReply(page);
      await expect(page.locator('.progress-steps__spinner').first()).toBeVisible(LONG);
      await expect.poll(() => runningEndless(page), LONG).toBeGreaterThan(0);
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });

  test('captures: Builds during a build at 1440 by 900, the action menu, the focus rings and a dialog with fields (AC11)', async () => {
    const server = await startFakeSseServer({ file: 'hello.sse' });
    server.enqueue(
      { file: 'build-tick.sse' },
      { file: 'build-report.sse', chunkDelayMs: 2500 },
      { file: 'build-pass.sse' },
    );
    const store = makeStore('build');
    const app = await launchWith(store.userData, fakeModelEnv(server.url));
    try {
      const page = await openPage(app);
      await goWorkspace(page);
      await startBuildAndOpenBuilds(page);
      await loaded(page);
      await capture(page, 'builds-1440x900-build');

      await goWorkspace(page);
      await page.keyboard.press(MENU_KEY);
      await expect(page.getByRole('dialog', { name: 'Actions' })).toBeVisible();
      await capture(page, 'action-menu-1440x900');
      await page.keyboard.press('Escape');

      await page.keyboard.press(SWITCHER_KEY);
      await expect(page.getByRole('listbox', { name: 'Projects' })).toBeFocused();
      await capture(page, 'switcher-focus-1440x900');
      await page.keyboard.press('Escape');
      await page.locator('.ws-search__input').focus();
      await capture(page, 'search-focus-1440x900');

      await goModelsFromWorkspace(page);
      await page.getByRole('button', { name: 'Add provider', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Add a provider' })).toBeVisible();
      await capture(page, 'dialog-fields-1440x900');
      await page.keyboard.press('Escape');
    } finally {
      await app.close();
      await server.close();
      store.cleanup();
    }
  });
});
