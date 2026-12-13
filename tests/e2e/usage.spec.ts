import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { startFakeSseServer, type FakeReply, type FakeSseServer } from '../support/fake-sse-server';

// Time and cost in the built app (p9-usage-tracking, AC11, AC12). The model is the local fake server on 127.0.0.1, which
// reports token counts in every reply and answers to the name gpt-4o, so the dev model is priced (G2). The first test walks one
// feature by clicks to the end and reads the cost under a chat reply, then the time and cost on the build card, the review
// result card, the shipped card and the Builds page facts. The second test ends a build at the round limit. The usage files
// hold counts and ids only. The captures at 1440 by 900 go to test-results/usage/ for the design comparison.

const root = join(__dirname, '..', '..');

const ALPHA_ID = '7c5e6d8f-9a01-4c23-8d3e-4f5a6b7c8d9e';
const FEATURE = 'build-demo';
const BRANCH = `feature/${FEATURE}`;
const REPO = 'acme/usage-demo';
const SHOTS = join(root, 'test-results', 'usage');
const IDEA = 'Show the review of a finished build.';
const LONG = { timeout: 45_000 };
/** A priced name of the table: the fake server ignores it, and the dev model is priced when the name matches (G2). */
const PRICED_MODEL = 'gpt-4o';
/** The wait between the fake server's events, so each step of the build lasts a visible time. */
const SLOW = 250;

/** A time of the card lines: "40 s", "6 min 40 s" or "1 h 05 min". */
const TIME = '(?:\\d+ s|\\d+ min \\d{2} s|\\d+ h \\d{2} min)';
/** A cost of the card lines: "$0.31" or "<$0.01". */
const COST = '(?:<\\$0\\.01|\\$\\d+\\.\\d{2})';

const slow = (file: string): FakeReply => ({ file, chunkDelayMs: SLOW });

/** The queue of the walk, in the order the app asks for it, as full-walk.spec.ts has it, the build's replies slowed. */
const WALK_QUEUE: FakeReply[] = [
  { file: 'ask-choice.sse' },
  { file: 'walk-ask.sse' },
  { file: 'walk-plan.sse' },
  { file: 'planned.sse' },
  { file: 'walk-spec.sse' },
  { file: 'walk-tasks.sse' },
  { file: 'planned.sse' },
  slow('build-tick.sse'),
  slow('review-code.sse'),
  slow('review-changes.sse'),
  slow('build-report.sse'),
  slow('review-pass.sse'),
];

interface Fixture {
  base: string;
  userData: string;
  alpha: string;
  cleanup(): void;
}

/** Runs git in a test folder and returns its stdout. Test setup only; the app runs its own git. */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}

/** A temp app-data folder and a project on the feature branch, with a local bare origin and a repository set. */
function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-usage-')));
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
    projects: [
      {
        id: ALPHA_ID,
        name: 'Alpha',
        environment: { kind: 'local' },
        root: alpha,
        rules,
        tracker: { repo: REPO },
      },
    ],
  };
  writeFileSync(join(userData, 'projects.json'), `${JSON.stringify(file, null, 2)}\n`);
  return { base, userData, alpha, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

function fakeModelEnv(url: string): Record<string, string> {
  return {
    HARNESS_SPIKE_PRESET: 'vllm',
    HARNESS_SPIKE_BASE_URL: url,
    HARNESS_SPIKE_MODEL: PRICED_MODEL,
  };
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

function nextBar(page: Page) {
  return page.getByRole('region', { name: 'Next', exact: true });
}

function message(page: Page) {
  return page.getByRole('textbox', { name: 'Message' });
}

/** A screenshot of the window at 1440 by 900, for the design comparison (AC12). */
async function shot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/** The rail's Builds button, reached through Models & settings, since the Workspace hides the rail at this width. */
async function openBuildsFromWorkspace(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Models & settings', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Builds', exact: true })
    .click();
}

/** The value of one fact of the Builds page: the text of the <dd> after its <dt>. */
function fact(page: Page, name: string) {
  return page
    .locator('.builds-page__facts')
    .locator('dt', { hasText: new RegExp(`^${name}$`) })
    .locator('xpath=following-sibling::dd[1]');
}

/** Every usage file of the app-data folder, as one text. */
function usageFiles(userData: string): string {
  const folder = join(userData, 'usage');
  return readdirSync(folder)
    .map((name) => readFileSync(join(folder, name), 'utf8'))
    .join('\n');
}

test.describe('time and cost in the built app', () => {
  let server: FakeSseServer;
  let fixture: Fixture;

  test.beforeEach(() => {
    fixture = makeFixture();
  });

  test.afterEach(() => {
    fixture.cleanup();
  });

  test('a feature walked by clicks shows the cost under a reply, then time and cost on the cards and the page facts', async () => {
    server = await startFakeSseServer({ file: 'hello.sse' });
    try {
      server.enqueue(...WALK_QUEUE);
      const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
      try {
        const page = await openWorkspace(app);

        // The chat: the planner's first reply carries its tokens and its cost (G7).
        await sidebar(page).getByRole('button', { name: 'New feature', exact: true }).click();
        await page.getByRole('button', { name: /Describe an idea/ }).click();
        await message(page).fill(IDEA);
        await message(page).press('Enter');
        const first = page.locator('fieldset.question-card', { hasText: 'Which path?' });
        await expect(first).toBeVisible(LONG);
        await expect(page.locator('.chat-msg__meta').first()).toHaveText(
          new RegExp(`^[\\d.]+k? tokens · ${COST}$`),
          LONG,
        );
        await first.locator('.question-card__option', { hasText: 'Detailed' }).click();
        const second = page.locator('fieldset.question-card', { hasText: 'Which item?' });
        await expect(second).toBeVisible(LONG);
        await second.locator('.question-card__option', { hasText: 'Alpha' }).click();

        await expect(page.getByText(`Wrote docs/specs/${FEATURE}/PLAN.md`)).toBeVisible(LONG);
        await nextBar(page).getByRole('button', { name: 'Approve plan', exact: true }).click(LONG);
        await expect(
          nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }),
        ).toBeVisible(LONG);
        await shot(app, page, 'main');
        await nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }).click();
        await expect(
          nextBar(page).getByRole('button', { name: 'Start build', exact: true }),
        ).toBeVisible(LONG);
        await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();

        // The build card: the time and the cost beside its title, counting while a step runs.
        const buildCard = page.getByRole('group', { name: 'Build', exact: true });
        const buildUsage = buildCard.locator('.build-card__usage');
        await expect(buildUsage).toHaveText(new RegExp(`^${TIME} · ${COST}$`), LONG);
        await shot(app, page, 'flow4-building');
        await buildCard
          .locator('.build-card__head')
          .screenshot({ path: join(SHOTS, 'card-build-head.png') });

        // The review result card: the build total.
        const review = page.getByRole('region', { name: 'Review result' });
        await expect(review).toBeVisible(LONG);
        await expect(review.locator('.review-card__total')).toHaveText(
          new RegExp(`^Build total ${TIME} · ${COST}$`),
          LONG,
        );
        await expect(buildUsage).toHaveText(new RegExp(`^${TIME} · ${COST}$`));
        await shot(app, page, 'flow5-done');
        await review.screenshot({ path: join(SHOTS, 'card-review.png') });

        // The shipped card: the clock time and the cost of the feature.
        await nextBar(page).getByRole('button', { name: 'Approve & push', exact: true }).click();
        await nextBar(page).getByRole('button', { name: 'Mark as done', exact: true }).click(LONG);
        const shipped = page.getByRole('region', { name: `${FEATURE} shipped` });
        await expect(shipped).toBeVisible(LONG);
        await expect(shipped.locator('.shipped-card__sub')).toHaveText(
          new RegExp(`^\\d+ minutes? from start to push · ${COST}$`),
          LONG,
        );
        await shot(app, page, 'flow6-closed');
        await shipped.screenshot({ path: join(SHOTS, 'card-shipped.png') });

        // The Builds page facts: Elapsed and Cost above Rounds.
        await openBuildsFromWorkspace(page);
        await expect(
          page.getByRole('heading', { name: `${FEATURE} · build`, exact: true }),
        ).toBeVisible(LONG);
        await expect(fact(page, 'Elapsed')).toHaveText(new RegExp(`^${TIME}$`), LONG);
        await expect(fact(page, 'Cost')).toHaveText(new RegExp(`^${COST}$`), LONG);
        await shot(app, page, 'build');

        // The app wrote the figures down, and nothing of the chat or the build with them.
        const text = usageFiles(fixture.userData);
        expect(text).toContain(`"model":"${PRICED_MODEL}"`);
        expect(text).toContain('"kind":"build"');
        expect(text).toContain('"kind":"step"');
        expect(text).not.toContain(IDEA);
        expect(text).not.toContain(server.url);
      } finally {
        await app.close();
      }
    } finally {
      await server.close();
    }
  });

  test('a build that ends at the round limit shows its elapsed time and cost', async () => {
    // A seeded feature with its spec drafted: the build is started from the Next bar, as build-view.spec.ts does.
    const folder = join(fixture.alpha, 'docs', 'specs', FEATURE);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, 'PLAN.md'),
      '# Plan\n\nStatus: approved\n\n## Steps\n1. Build the demo.\n',
    );
    writeFileSync(
      join(folder, 'SPECS.md'),
      `---\nstatus: draft\nticket:\n---\n\n# ${FEATURE}\n\n## Goals\n\n- Show the build.\n\n## Acceptance criteria\n\n- The build runs.\n`,
    );
    writeFileSync(
      join(folder, 'tasks.md'),
      '# Tasks\n\n- [ ] **T1: Show the bar.** Do it.\n- [ ] **T2: Show the build.** Do it.\n',
    );
    const sessions = join(fixture.userData, 'sessions', ALPHA_ID);
    mkdirSync(sessions, { recursive: true });
    const created = Date.now() - 120_000;
    const session = 'e2000000-0000-4000-8000-000000000002';
    const lines: unknown[] = [
      {
        v: 1,
        kind: 'session',
        id: session,
        project: ALPHA_ID,
        feature: null,
        title: 'Build the demo',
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
      join(sessions, `${session}.jsonl`),
      `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`,
      'utf8',
    );

    server = await startFakeSseServer({ file: 'hello.sse' });
    try {
      server.enqueue(
        slow('build-tick.sse'),
        slow('build-report.sse'),
        slow('build-issues-1.sse'),
        slow('build-fix-1.sse'),
        slow('build-issues-2.sse'),
        slow('build-fix-2.sse'),
        slow('build-issues-3.sse'),
      );
      const app = await launchApp(fixture.userData, fakeModelEnv(server.url));
      try {
        const page = await openWorkspace(app);
        await sidebar(page)
          .getByRole('button', { name: new RegExp(`^${FEATURE}\\b`) })
          .click();
        await nextBar(page).getByRole('button', { name: 'Approve spec', exact: true }).click();
        await expect(nextBar(page)).toContainText('Start the build', { timeout: 15_000 });
        await nextBar(page).getByRole('button', { name: 'Start build', exact: true }).click();
        await expect
          .poll(() => {
            try {
              return readFileSync(join(folder, 'SUMMARY.md'), 'utf8').includes(
                'Open issues remain',
              );
            } catch {
              return false;
            }
          }, LONG)
          .toBe(true);
        await openBuildsFromWorkspace(page);
        const limit = page.locator('.builds-page .decision-screen--limit');
        await expect(limit).toContainText('3 of 3 rounds used', LONG);
        await expect(fact(page, 'Elapsed')).toHaveText(new RegExp(`^${TIME}$`), LONG);
        await expect(fact(page, 'Cost')).toHaveText(new RegExp(`^${COST}$`), LONG);
        await shot(app, page, 'build3-limit');
      } finally {
        await app.close();
      }
    } finally {
      await server.close();
    }
  });
});
