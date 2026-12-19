import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron as electron, expect, test } from '@playwright/test';
import type { HarnessBridge } from '../../src/shared/bridge';

const root = join(__dirname, '..', '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };

// Typed view of the renderer's global, used inside page.evaluate callbacks.
type RendererGlobal = { harness: HarnessBridge };

test('shell boots with the bridge and no Node access in the renderer', async () => {
  // Drop the dev-server URL so the app loads the built page, and any undefined values.
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'ELECTRON_RENDERER_URL') {
      env[key] = value;
    }
  }

  // Launch with the app root (package.json "main" points at the built entry), the same
  // way a packaged app runs, so app.getVersion() reads this package's version.
  const app = await electron.launch({
    args: [root],
    cwd: root,
    env,
  });

  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');

    // The Projects screen is the home page (p4-projects-screen).
    await expect(
      page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
    ).toBeVisible();

    // The version shown comes from window.harness.getVersion(), and matches package.json.
    const appVersion = await app.evaluate(({ app }) => app.getVersion());
    expect(appVersion).toBe(pkg.version);
    await expect(page.getByTestId('app-version')).toHaveText(pkg.version);
    expect(
      await page.evaluate(() => (globalThis as unknown as RendererGlobal).harness.getVersion()),
    ).toBe(pkg.version);

    // Node globals are not reachable from the renderer.
    const nodeGlobals = await page.evaluate(() => ({
      require: typeof require,
      process: typeof process,
      module: typeof module,
    }));
    expect(nodeGlobals).toEqual({
      require: 'undefined',
      process: 'undefined',
      module: 'undefined',
    });

    // window.harness has exactly the declared members and nothing else (addProject: p4-add-project-wizard;
    // featureDocs: p6-documents-pane; models: p8-providers-overview; pilot: p9-pilot-metrics).
    const harnessKeys = await page.evaluate(() =>
      Object.keys((globalThis as unknown as RendererGlobal).harness).sort(),
    );
    expect(harnessKeys).toEqual([
      'addProject',
      'approvePlan',
      'build',
      'buildChanges',
      'featureDocs',
      'getVersion',
      'humanAction',
      'models',
      'nextFeature',
      'pilot',
      'platform',
      'projects',
      'servers',
      'sessions',
      'tracker',
      'update',
      'usage',
      'window',
    ]);

    // The start of the New feature screen and the Markdown file list are members of sessions and projects (D55).
    const startMembers = await page.evaluate(() => {
      const bridge = (globalThis as unknown as RendererGlobal).harness;
      return {
        sessions: Object.keys(bridge.sessions).includes('start'),
        projects: Object.keys(bridge.projects).includes('specFiles'),
      };
    });
    expect(startMembers).toEqual({ sessions: true, projects: true });

    // window.harness.window has exactly the caption controls.
    const windowKeys = await page.evaluate(() =>
      Object.keys((globalThis as unknown as RendererGlobal).harness.window).sort(),
    );
    expect(windowKeys).toEqual([
      'close',
      'isMaximized',
      'minimize',
      'onMaximizedChange',
      'toggleMaximize',
    ]);

    // window.harness.models has exactly the overview, the push, the add-server calls (p8-add-server, D65) and the
    // test-and-assign calls (p8-test-and-assign, D66).
    const modelKeys = await page.evaluate(() =>
      Object.keys((globalThis as unknown as RendererGlobal).harness.models).sort(),
    );
    expect(modelKeys).toEqual([
      'addHosted',
      'addServer',
      'assign',
      'listModels',
      'onChanged',
      'overview',
      'probe',
      'remove',
      'testConnection',
    ]);
  } finally {
    await app.close();
  }
});
