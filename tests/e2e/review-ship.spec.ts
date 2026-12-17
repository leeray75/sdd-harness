import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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

// The review result and the ship step in the built app (p6-review-and-ship, D60, Design §9 e2e (a) to (g)). The writer and
// the reviewer are the local fake server, scripted by the queue: the writer's tasks tick, its code and changes.md writes,
// its report, and the reviewer's review with an Acceptance criteria table. The project is a temp git repository on a feature
// branch, with a local bare repository as origin, so no network is used. The captures of (a) and (c) go to
// test-results/review-ship/ for the comparison with Flow5Done and Flow6Closed.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '6b4f5c7d-8e90-4b12-9c2d-3e4f5a6b7c8d';
const FEATURE = 'build-demo';
const BRANCH = `feature/${FEATURE}`;
const SESSION = 'e2000000-0000-4000-8000-000000000002';
const SHOTS = join(root, 'test-results', 'review-ship');
const PLAN = '# Plan\n\nStatus: approved\n\n## Steps\n1. Show the review.\n';
const TASKS =
  '# Tasks\n\n- [ ] **T1: Show the review.** Do it.\n- [ ] **T2: Show the ship.** Do it.\n';
const SPECS = `---\nstatus: draft\nticket:\n---\n\n# ${FEATURE}\n\n## Goals\n\n- Show the review.\n\n## Acceptance criteria\n\n- **AC1:** The review shows.\n`;
const SUBTASK = '# Add the review demo\n\nBody.\n';

/** The queue of one clean build: the tick, the code, the changes table, the report, then the review with the table. */
const CLEAN_BUILD = [
  { file: 'build-tick.sse' },
  { file: 'review-code.sse' },
  { file: 'review-changes.sse' },
  { file: 'build-report.sse' },
  { file: 'review-pass.sse' },
];

interface Fixture {
  base: string;
  userData: string;
  alpha: string;
  origin: string;
  cleanup(): void;
}

/** Runs git in a test folder and returns its stdout. Test setup and checks only; the app runs its own git. */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}

/** A temp app-data folder, and a project folder that is a git repository on the feature branch, with a bare origin. */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-review-ship-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  const origin = join(base, 'origin.git');
  const hooks = join(base, 'no-hooks');
  for (const folder of [userData, alpha, hooks]) mkdirSync(folder, { recursive: true });
  git(base, ['init', '-q', '--bare', '-b', 'main', origin]);
  git(alpha, ['init', '-q', '-b', 'main']);
  git(alpha, ['config', 'user.name', 'Test User']);
  git(alpha, ['config', 'user.email', 'test@example.com']);
  git(alpha, ['config', 'commit.gpgsign', 'false']);
  git(alpha, ['config', 'core.autocrlf', 'false']);
  git(alpha, ['config', 'core.hooksPath', hooks]);
  writeFileSync(join(alpha, 'README.md'), 'readme\n');
  git(alpha, ['add', 'README.md']);
  git(alpha, ['commit', '-q', '-m', 'init']);
  git(alpha, ['remote', 'add', 'origin', origin]);
  git(alpha, ['push', '-q', '--set-upstream', 'origin', 'main']);
  git(alpha, ['checkout', '-q', '-b', BRANCH]);
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  const file = {
    version: 1,
    projects: [{ id: ALPHA_ID, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules }],
  };
  writeFileSync(join(userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
  return {
    base,
    userData,
    alpha,
    origin,
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

/** Writes the feature's files into docs/specs/<feature>/. */
function seedFeature(fixture: Fixture): void {
  const folder = join(fixture.alpha, 'docs', 'specs', FEATURE);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'PLAN.md'), PLAN, 'utf8');
  writeFileSync(join(folder, 'SPECS.md'), SPECS, 'utf8');
  writeFileSync(join(folder, 'tasks.md'), TASKS, 'utf8');
  writeFileSync(join(folder, 'SUBTASK.md'), SUBTASK, 'utf8');
}

/** The feature's chat, linked to it: a header, the link line and one message (D51, D52). */
function seedSession(userData: string): void {
  const folder = join(userData, 'sessions', ALPHA_ID);
  mkdirSync(folder, { recursive: true });
  const created = Date.now() - 120_000;
  const lines: unknown[] = [
    {
      v: 1,
      kind: 'session',
      id: SESSION,
      project: ALPHA_ID,
      feature: null,
      title: 'Show the review',
      created,
    },
    { kind: 'link', feature: FEATURE, at: created + 1 },
    { kind: 'message', id: randomUUID(), role: 'user', text: 'Show the review.', at: created + 10 },
  ];
  writeFileSync(
    join(folder, `${SESSION}.jsonl`),
    `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`,
    'utf8',
  );
}

function fakeModelEnv(url: string): Record<string, string> {
  return { HARNESS_SPIKE_PRESET: 'vllm', HARNESS_SPIKE_BASE_URL: url, HARNESS_SPIKE_MODEL: 'fake' };
}

async function launchApp(
  userData: string,
  spike: Record<string, string>,
): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values must not change the run: the spike variables, the data folder and the test hooks.
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key.startsWith('HARNESS_SPIKE_') || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_AGENT_SPIKE') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  Object.assign(env, spike);
  return electron.launch({ args: [root], cwd: root, env });
}

async function openWorkspace(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  const rail = page.getByRole('navigation', { name: 'Main' });
  await rail.getByRole('button', { name: 'Workspace', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Features' })).toBeVisible();
  return page;
}

function sidebar(page: Page) {
  return page.getByRole('complementary', { name: 'Features' });
}

/** The Next bar: the labelled region above the message box. */
function nextBar(page: Page) {
  return page.getByRole('region', { name: 'Next', exact: true });
}

function message(page: Page) {
  return page.getByRole('textbox', { name: 'Message' });
}

/** The review result card, drawn under the latest "Build finished" line. */
function reviewCard(page: Page) {
  return page.getByRole('region', { name: 'Review result' });
}

/** Opens the feature from the sidebar. */
async function openFeature(page: Page): Promise<void> {
  await sidebar(page)
    .getByRole('button', { name: new RegExp(`^${FEATURE}\\b`) })
    .click();
}

/** A screenshot of the window at 1440 by 900, for the design comparison (g). */
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

const LONG = { timeout: 30_000 };

/** Approves the drafted spec, then starts the build and waits for the review to be ready (build-done). */
async function buildToReview(page: Page): Promise<void> {
  await openFeature(page);
  await nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }).click();
  await expect(nextBar(page)).toContainText('Start the build', { timeout: 15_000 });
  await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();
  await expect(
    nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }),
  ).toBeVisible(LONG);
}

test.describe('the review result and the ship step with the fake model server', () => {
  let server: FakeSseServer;
  let fixture: Fixture;

  test.beforeEach(async () => {
    fixture = makeFixture();
    seedFeature(fixture);
    seedSession(fixture.userData);
    server = await startFakeSseServer({ file: 'hello.sse' });
  });

  test.afterEach(async () => {
    await server.close();
    fixture.cleanup();
  });

  test('(a) the review card shows four numbers, and the Report tab lists a pass row per criterion', async () => {
    server.enqueue(...CLEAN_BUILD);
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await buildToReview(page);
      const card = reviewCard(page);
      await expect(card).toBeVisible(LONG);
      const tiles = card.getByRole('listitem');
      await expect(tiles).toHaveCount(4);
      await expect(tiles.nth(0)).toContainText('Criteria pass');
      await expect(tiles.nth(0)).toContainText('1 / 1');
      await expect(tiles.nth(1)).toContainText('Files changed');
      await expect(tiles.nth(1)).toContainText('1');
      await expect(tiles.nth(2)).toContainText('Review rounds');
      await expect(tiles.nth(3)).toContainText('Issues fixed');
      await expect(card.getByRole('textbox', { name: 'Commit message' })).toHaveCount(0);
      await expect(card.locator('code')).toContainText('Add the review demo');
      // The capture shows the card as the chat draws it, with the documents pane as it starts (collapsed here).
      await shot(app, page, 'review-result');
      await card.getByRole('button', { name: 'Report', exact: true }).click();
      // The documents pane starts collapsed in a window this short; open it to read the Report body.
      const expand = page.getByRole('button', { name: 'Expand', exact: true });
      if ((await expand.count()) > 0) await expand.click();
      const criteria = page.getByRole('list', { name: 'Acceptance criteria' });
      await expect(criteria).toContainText('AC1');
      await expect(criteria).toContainText('The review shows.');
      await expect(criteria.getByText('pass', { exact: true })).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('(b) Edit the message, then Approve and push: the commit has it, origin has the branch, and the receipt and reply show', async () => {
    server.enqueue(...CLEAN_BUILD);
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await buildToReview(page);
      const card = reviewCard(page);
      await card.getByRole('button', { name: 'Edit', exact: true }).click();
      await card.getByRole('textbox', { name: 'Commit message' }).fill('Ship the review demo');
      await card.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(card.locator('code')).toHaveText('Ship the review demo');
      await nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }).click();
      await expect(page.locator('.receipt--amber', { hasText: 'Approved the result' })).toBeVisible(
        LONG,
      );
      const reply = page.getByRole('region', { name: 'Ship reply' });
      await expect(reply).toContainText('Committed');
      await expect(reply).toContainText('Ship the review demo');
      await expect(reply).toContainText('Child ticket draft ready to copy');
      await expect(
        nextBar(page).getByRole('button', { name: 'Mark as done', exact: true }),
      ).toBeVisible(LONG);
      expect(git(fixture.alpha, ['log', '-1', '--format=%s']).trim()).toBe('Ship the review demo');
      const head = git(fixture.alpha, ['rev-parse', 'HEAD']).trim();
      expect(git(fixture.origin, ['rev-parse', BRANCH]).trim()).toBe(head);
    } finally {
      await app.close();
    }
  });

  test('(c) Mark as done closes the spec: the shipped card with its follow-ups and Copy ticket, and a green bar', async () => {
    server.enqueue(...CLEAN_BUILD);
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await buildToReview(page);
      await nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }).click();
      await nextBar(page).getByRole('button', { name: 'Mark as done', exact: true }).click(LONG);
      const shipped = page.getByRole('region', { name: `${FEATURE} shipped` });
      await expect(shipped).toBeVisible(LONG);
      await expect(shipped).toContainText('No follow-ups');
      expect(
        readFileSync(join(fixture.alpha, 'docs', 'specs', FEATURE, 'SPECS.md'), 'utf8'),
      ).toContain('status: done');
      await expect(nextBar(page)).toHaveClass(/next-bar--green/, LONG);
      // The closed bar (D61, AC4): the new sentence, and Start next feature, Open pull request, Copy ticket in order. This
      // project has no GitHub repository, so Open pull request is disabled.
      await expect(nextBar(page)).toContainText('Shipped. Start the next feature?');
      await expect(nextBar(page).getByRole('button')).toHaveText([
        'Start next feature',
        'Open pull request',
        'Copy ticket',
      ]);
      await expect(
        nextBar(page).getByRole('button', { name: 'Open pull request', exact: true }),
      ).toBeDisabled();
      await expect(shipped).toContainText('When you start the next feature');
      // The copy goes through the clipboard API. A spy records the text it is given, so the check does not depend on
      // reading the shared system clipboard back (another test may write it in parallel).
      // The spy is a script string, run in the page: the test's own types have no DOM lib.
      await page.evaluate(`(() => {
        const spy = [];
        window.copiedTexts = spy;
        const write = navigator.clipboard.writeText.bind(navigator.clipboard);
        navigator.clipboard.writeText = (text) => {
          spy.push(text);
          return write(text);
        };
      })()`);
      await shipped.getByRole('button', { name: 'Copy ticket', exact: true }).click();
      // The status line is read through the announcer and has no live region of its own (p9-accessibility, G5).
      await expect(shipped.locator('.shipped-card__status')).toHaveText('Copied', LONG);
      const copied: string[] = await page.evaluate('window.copiedTexts');
      expect(copied.join('\n')).toContain('Add the review demo');
      await shot(app, page, 'shipped');
    } finally {
      await app.close();
    }
  });

  test('(d) Ask for changes sends two lines, runs a change round, and ends at build-done with a second Build finished', async () => {
    server.enqueue(...CLEAN_BUILD, { file: 'review-analysis.sse' }, { file: 'review-pass.sse' });
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await buildToReview(page);
      await nextBar(page).getByRole('button', { name: 'Ask for changes', exact: true }).click();
      const notes = page.getByRole('textbox', { name: 'Changes, one per line' });
      await expect(notes).toBeFocused();
      await notes.fill('Make the label clearer\nAdd a test for the value');
      await reviewCard(page).getByRole('button', { name: 'Send changes', exact: true }).click();
      await expect(page.locator('.chat__event', { hasText: 'Build finished' })).toHaveCount(
        2,
        LONG,
      );
      await expect(
        nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }),
      ).toBeVisible(LONG);
    } finally {
      await app.close();
    }
  });

  test('(e) a push that fails keeps the commit and shows Push again; Push again then shows Mark as done', async () => {
    server.enqueue(...CLEAN_BUILD);
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await buildToReview(page);
      git(fixture.alpha, ['remote', 'set-url', 'origin', join(fixture.base, 'missing.git')]);
      await nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }).click();
      await expect(nextBar(page)).toContainText('The push failed', LONG);
      await expect(page.locator('.receipt--amber', { hasText: 'Approved the result' })).toBeVisible(
        LONG,
      );
      await expect(
        nextBar(page).getByRole('button', { name: 'Push again', exact: true }),
      ).toBeVisible();
      git(fixture.alpha, ['remote', 'set-url', 'origin', fixture.origin]);
      await nextBar(page).getByRole('button', { name: 'Push again', exact: true }).click();
      await expect(
        nextBar(page).getByRole('button', { name: 'Mark as done', exact: true }),
      ).toBeVisible(LONG);
      // Push again saves no second "Approved the result" (row 5 fix, AC6): the receipt of the kept push stays alone.
      await expect(page.locator('.receipt--amber', { hasText: 'Approved the result' })).toHaveCount(
        1,
      );
    } finally {
      await app.close();
    }
  });

  test('(g) a rejected clipboard write on Copy ticket shows "Could not copy. Try again." (row 5 fix, AC6)', async () => {
    server.enqueue(...CLEAN_BUILD);
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await buildToReview(page);
      await nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }).click();
      await nextBar(page).getByRole('button', { name: 'Mark as done', exact: true }).click(LONG);
      const shipped = page.getByRole('region', { name: `${FEATURE} shipped` });
      await expect(shipped).toBeVisible(LONG);
      // The clipboard write is refused in the page; the copy shows the fixed reason, not an unhandled rejection.
      await page.evaluate(`(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error('refused'));
      })()`);
      await shipped.getByRole('button', { name: 'Copy ticket', exact: true }).click();
      await expect(shipped.getByRole('alert')).toHaveText('Could not copy. Try again.', LONG);
    } finally {
      await app.close();
    }
  });

  test('(f) Not yet focuses the message box', async () => {
    server.enqueue(...CLEAN_BUILD);
    const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
    try {
      const page = await openWorkspace(app);
      await buildToReview(page);
      await nextBar(page).getByRole('button', { name: 'Not yet', exact: true }).click();
      await expect(message(page)).toBeFocused();
    } finally {
      await app.close();
    }
  });
});
