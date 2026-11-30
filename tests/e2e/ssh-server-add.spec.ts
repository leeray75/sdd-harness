import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';

// The Add server dialog in the built app (p4-ssh-server-add, D48). The store starts empty (HARNESS_USER_DATA, a temp
// folder), and HARNESS_SSH_PROBE_FAKE=1 makes the host-key probe a fake, so no network is used: the fake offers one
// fixed fingerprint while a server has no pinned key, and signs in when that fingerprint is pinned. Every click is real
// Playwright input, so the gesture check passes as it does for a person.

const root = join(__dirname, '..', '..');
const FINGERPRINT = `SHA256:${'A'.repeat(43)}`;
const SECRET = 'pw-e2e-only-secret';
const BEFORE_PROBE = 'Saved, not trusted yet. Check its host key to use it.';

interface Fixture {
  userData: string;
  cleanup(): void;
}

function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-ssh-server-')));
  const userData = join(base, 'user-data');
  mkdirSync(userData, { recursive: true });
  return { userData, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/** Launches the built app with the store folder and the fake probe; no dev project, so the store starts empty. */
async function launchApp(userData: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The developer's own values for these must not change the run.
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key === 'HARNESS_SPIKE_ROOT' || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_SSH_PROBE_FAKE' || key === 'HARNESS_ALLOW_WEAK_SECRETS') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  env['HARNESS_SSH_PROBE_FAKE'] = '1';
  // Saving a server saves its password in the secret store. Linux CI has no keyring, so the store refuses unless the
  // test-only override is on (D25), as in the spike e2e. It has no effect on Windows and macOS.
  env['HARNESS_ALLOW_WEAK_SECRETS'] = '1';
  return electron.launch({ args: [root], cwd: root, env });
}

async function openPage(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return page;
}

/** The SSH card: the label that holds the radio for the SSH place. */
function sshCard(page: Page) {
  return page.locator('label.add-card', { has: page.locator('input[value="ssh"]') });
}

/**
 * The open server dialog. Its title changes with each panel, so it is found by its class: one is open at a time.
 */
function serverDialog(page: Page) {
  return page.locator('dialog.server-dialog');
}

/** Fills the Add server form and clicks Save. The sign-in is a password, so the password field is the one shown. */
async function addServer(page: Page, name: string, host: string) {
  const dialog = serverDialog(page);
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByLabel('Host', { exact: true }).fill(host);
  await dialog.getByLabel('User', { exact: true }).fill('deploy');
  await dialog.locator('input[type="password"]').fill(SECRET);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  return dialog;
}

test('an SSH server is added, its fingerprint is shown and trusted, the card selects it, and an untrusted one is removed', async () => {
  const fixture = makeFixture();
  const app = await launchApp(fixture.userData);
  try {
    const page = await openPage(app);
    await expect(page.getByRole('heading', { name: 'No projects yet', exact: true })).toBeVisible();

    await page
      .getByRole('region', { name: 'Project list' })
      .getByRole('button', { name: 'Add project', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: 'Add a project', exact: true })).toBeVisible();

    // 1. Add a password server from the SSH card. The card is not available yet, and its button still works.
    await expect(page.locator('input[type="radio"][value="ssh"]')).toBeDisabled();
    await expect(sshCard(page).getByText('No saved server yet: add one to use this')).toBeVisible();
    await page.getByRole('button', { name: 'Add server…', exact: true }).click();
    const dialog = await addServer(page, 'Build box', 'build.example.test');
    // Save only saves: the dialog says the server is not trusted yet, and no probe has run.
    await expect(dialog.getByText(BEFORE_PROBE, { exact: true })).toBeVisible();

    // 2. Check host key is the one click that probes. The fingerprint the probe offered is then shown, in monospace.
    await dialog.getByRole('button', { name: 'Check host key', exact: true }).click();
    await expect(
      dialog.getByRole('heading', { name: 'Host key of Build box', exact: true }),
    ).toBeVisible();
    await expect(dialog.locator('.server-dialog__fingerprint')).toHaveText(FINGERPRINT);

    // 3. Trust it. The sign-in check follows and says so.
    await dialog.getByRole('button', { name: 'Trust this key', exact: true }).click();
    await expect(dialog.getByRole('status')).toHaveText('Signed in to Build box');
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(dialog).toBeHidden();

    // 4. The SSH card is available, with that server selected.
    await expect(page.locator('input[type="radio"][value="ssh"]')).toBeEnabled();
    await expect(page.locator('input[type="radio"][value="ssh"]')).toBeChecked();
    await expect(sshCard(page).getByText('Saved: Build box')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Server', exact: true })).toHaveValue(/.+/);

    // 5. The saved file holds the pinned fingerprint and no password.
    const saved = readFileSync(join(fixture.userData, 'ssh-servers.json'), 'utf8');
    expect(saved).toContain(FINGERPRINT);
    expect(saved).not.toContain(SECRET);

    // 6. A second server: Not now leaves it saved and untrusted, and the card lists it to check or remove.
    await page.getByRole('button', { name: 'Add server…', exact: true }).click();
    const second = await addServer(page, 'Second box', 'second.example.test');
    await expect(second.getByText(BEFORE_PROBE, { exact: true })).toBeVisible();
    await second.getByRole('button', { name: 'Not now', exact: true }).click();
    await expect(second).toBeHidden();
    const row = page.locator('.add-server-row', { hasText: 'Second box' });
    await expect(row.getByRole('button', { name: 'Check host key', exact: true })).toBeVisible();

    // Remove it: the confirmation names it, and the row goes.
    await row.getByRole('button', { name: 'Remove', exact: true }).click();
    const confirm = page.getByRole('dialog', { name: 'Remove a saved server', exact: true });
    await expect(
      confirm.getByText('Remove Second box? Its password or passphrase is deleted too.'),
    ).toBeVisible();
    await confirm.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.locator('.add-server-row', { hasText: 'Second box' })).toHaveCount(0);
    const after = readFileSync(join(fixture.userData, 'ssh-servers.json'), 'utf8');
    expect(after).not.toContain('second.example.test');
    expect(after).toContain('build.example.test');
  } finally {
    await app.close();
    fixture.cleanup();
  }
});
