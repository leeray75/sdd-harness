import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { FORM_REASONS } from '../../src/shared/add-server';
import { PROBE_TOKEN } from '../../src/agent/probes/chat';
import {
  EDIT_CODE,
  EDIT_FILE_PATH,
  EDIT_RESULT,
  EDIT_TOOL_NAME,
  RUN_RESULT,
  RUN_TOOL_NAME,
} from '../../src/agent/probes/edit-run';
import { TOOL_CODE, TOOL_NAME, TOOL_RESULT } from '../../src/agent/probes/tool-use';

// The Models and agents page in the built app (p8-providers-overview, AC4 and AC5). The store file `models.json` and two
// stored keys are seeded in a temp app-data folder (HARNESS_USER_DATA). The keys go in through the dev secrets handoff
// (`--harness-secrets=set`, D25): this test is the script's end of the one-shot pipe, so no key is on a command line.
// Linux runs with the test-only weak-backend override, as the other suites do. The page is captured at 1440 by 900 for
// the design comparison; the capture is written under test-results and is not committed.

const root = join(__dirname, '..', '..');
const SHOTS = join(root, 'test-results', 'models');
const SWITCHES = ['--use-mock-keychain', '--password-store=basic'];

const ANTHROPIC_KEY = 'sk-ant-e2e-only-KEY-4417';
const OPENAI_KEY = 'sk-oai-e2e-only-KEY-8830';
const WIZARD_KEY = 'sk-wizard-e2e-only-KEY-5521';

const ANTHROPIC_ID = '0b7e6f2a-1c3d-4e5f-8a9b-0c1d2e3f4a5b';
const OPENAI_ID = '1c8f7a3b-2d4e-4f60-9b0c-1d2e3f4a5b6c';
const GPU_ID = '2d9a8b4c-3e5f-4071-8c1d-2e3f4a5b6c7d';
const OLLAMA_ID = '3eab9c5d-4f60-4182-9d2e-3f4a5b6c7d8e';

const LOCAL_CHECK = { at: '2026-12-01T10:00:00.000Z', ok: true };

/** The models store as the app writes it: three hosted-or-server providers and the four assignments. */
const MODELS_FILE = {
  version: 1,
  providers: [
    {
      id: ANTHROPIC_ID,
      kind: 'hosted',
      name: 'Anthropic',
      vendor: 'anthropic',
      format: 'anthropic',
      hasKey: true,
      lastCheck: {
        ...LOCAL_CHECK,
        models: [
          { id: 'claude-sonnet-5-5', contextWindow: 200000 },
          { id: 'claude-haiku-5-5', contextWindow: 200000 },
          { id: 'claude-opus-5', contextWindow: 200000 },
        ],
      },
    },
    {
      id: OPENAI_ID,
      kind: 'hosted',
      name: 'OpenAI',
      vendor: 'openai',
      format: 'openai',
      hasKey: true,
      lastCheck: {
        ...LOCAL_CHECK,
        models: [
          { id: 'gpt-5-1', contextWindow: 400000 },
          { id: 'gpt-5-mini', contextWindow: 400000 },
        ],
      },
    },
    {
      id: GPU_ID,
      kind: 'server',
      name: 'gpu-box',
      preset: 'vllm',
      address: 'http://gpu-box.lan:8000/v1',
      format: 'openai',
      headers: {},
      private: false,
      hasKey: false,
      lastCheck: {
        ...LOCAL_CHECK,
        models: [
          { id: 'qwen3-coder-30b', contextWindow: 128000 },
          { id: 'gpt-oss-120b', contextWindow: 128000 },
        ],
      },
    },
    {
      id: OLLAMA_ID,
      kind: 'server',
      name: 'Ollama',
      preset: 'ollama',
      address: 'http://localhost:11434/v1',
      format: 'openai',
      headers: {},
      private: false,
      hasKey: false,
      lastCheck: {
        ...LOCAL_CHECK,
        models: [{ id: 'qwen3-8b', contextWindow: 32000 }],
      },
    },
  ],
  assignments: {
    planner: {
      model: { provider: ANTHROPIC_ID, model: 'claude-sonnet-5-5' },
      backup: { provider: OPENAI_ID, model: 'gpt-5-1' },
    },
    writer: {
      model: { provider: GPU_ID, model: 'qwen3-coder-30b' },
      backup: { provider: ANTHROPIC_ID, model: 'claude-haiku-5-5' },
    },
    reviewer: {
      model: { provider: ANTHROPIC_ID, model: 'claude-sonnet-5-5' },
      backup: { provider: GPU_ID, model: 'gpt-oss-120b' },
    },
    reader: {
      model: { provider: OLLAMA_ID, model: 'qwen3-8b' },
      backup: { provider: ANTHROPIC_ID, model: 'claude-haiku-5-5' },
    },
  },
};

interface Fixture {
  userData: string;
  cleanup(): void;
}

function makeFixture(): Fixture {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-models-')));
  const userData = join(base, 'user-data');
  mkdirSync(userData, { recursive: true });
  writeFileSync(join(userData, 'models.json'), `${JSON.stringify(MODELS_FILE, null, 2)}\n`);
  return { userData, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/** The variables every launch of this suite gets: the data folder, and the test-only weak-backend override. */
function baseEnv(userData: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key === 'ELECTRON_RENDERER_URL') continue;
    if (key.startsWith('HARNESS_SPIKE_') || key === 'HARNESS_USER_DATA') continue;
    if (key === 'HARNESS_ALLOW_WEAK_SECRETS') continue;
    env[key] = value;
  }
  env['HARNESS_USER_DATA'] = userData;
  env['HARNESS_ALLOW_WEAK_SECRETS'] = '1';
  return env;
}

/**
 * Saves one secret through the dev secrets mode: the app connects to a one-shot server this test runs, reads the value,
 * and quits. The value is written to the connection and never passed on the command line.
 */
async function seedSecret(userData: string, name: string, value: string): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'sdd-e2e-models-pipe-'));
  const address =
    process.platform === 'win32'
      ? `\\\\.\\pipe\\sdd-harness-secret-${randomBytes(16).toString('hex')}`
      : join(dir, 's.sock');
  const server = createServer((socket) => {
    socket.end(value);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(address, () => resolve());
  });
  try {
    const app = await electron.launch({
      args: [
        ...SWITCHES,
        root,
        `--harness-secrets=set`,
        `--harness-secret-name=${name}`,
        `--harness-secret-pipe=${address}`,
      ],
      cwd: root,
      env: baseEnv(userData),
    });
    const child = app.process();
    await new Promise<void>((resolve) => {
      if (child.exitCode !== null) resolve();
      else child.once('exit', () => resolve());
    });
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function launchApp(userData: string): Promise<ElectronApplication> {
  return electron.launch({ args: [...SWITCHES, root], cwd: root, env: baseEnv(userData) });
}

/** The window at 1440 by 900, for the design comparison. */
async function setWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
  });
}

test('the Models and agents page shows the cards, the job table and the tools table, with no key text', async () => {
  const fixture = makeFixture();
  try {
    await seedSecret(fixture.userData, `provider-${ANTHROPIC_ID}`, ANTHROPIC_KEY);
    await seedSecret(fixture.userData, `provider-${OPENAI_ID}`, OPENAI_KEY);

    const app = await launchApp(fixture.userData);
    try {
      const page: Page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await setWindow(app);

      // 1. The page from the rail, with its breadcrumb in the title bar.
      await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('button', { name: 'Models', exact: true })
        .click();
      await expect(
        page.getByRole('heading', { name: 'Models and agents', level: 1, exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Location' })).toContainText('Settings');
      await expect(page.getByRole('navigation', { name: 'Location' })).toContainText(
        'Models and agents',
      );

      // 2. The cards: a chip with its words, and the facts line.
      await expect(page.getByText('4 connected', { exact: true })).toBeVisible();
      await expect(page.getByText('connected', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('3 models · API key', { exact: true })).toBeVisible();
      await expect(
        page.getByText('Ollama · 1 model · this computer', { exact: true }),
      ).toBeVisible();
      await expect(page.getByText('vLLM · 2 models · self-hosted', { exact: true })).toBeVisible();
      await expect(page.getByText('http://gpu-box.lan:8000/v1', { exact: true })).toBeVisible();

      // 3. The add controls are enabled (p8-add-server), and each provider card has its Remove button.
      const addProvider = page.getByRole('button', { name: 'Add provider', exact: true });
      await expect(addProvider).toBeEnabled();
      const addServer = page.getByRole('button', { name: 'Add a self-hosted server', exact: true });
      await expect(addServer).toBeEnabled();
      await expect(page.getByRole('button', { name: 'Remove gpu-box', exact: true })).toBeVisible();

      // 4. The Who does what rows, with their notes (the reader's warns on its 32k window).
      const who = page.getByRole('table', { name: 'Who does what', exact: true });
      await expect(who.getByRole('row', { name: /Plans and chats/ })).toContainText(
        'claude-sonnet-5-5',
      );
      await expect(who.getByRole('row', { name: /Plans and chats/ })).toContainText(
        'Needs long context and tools',
      );
      await expect(who.getByRole('row', { name: /Writes code/ })).toContainText(
        'qwen3-coder-30b · gpu-box',
      );
      await expect(who.getByRole('row', { name: /Reads big files/ })).toContainText(
        '32k context: big files may not fit',
      );

      // 5. The tools table: the qualifier texts in their cells.
      const tools = page.getByRole('table', { name: 'What each agent can do', exact: true });
      await expect(tools.getByRole('row', { name: /Write the plan and spec/ })).toContainText(
        'until you approve',
      );
      await expect(tools.getByRole('row', { name: /Run commands/ })).toContainText(
        'tests and build only',
      );
      await expect(tools.getByRole('row', { name: /Approve, close, change rules/ })).toContainText(
        'only you',
      );

      // 6. No key text anywhere in the page.
      const html = await page.content();
      expect(html).not.toContain(ANTHROPIC_KEY);
      expect(html).not.toContain(OPENAI_KEY);
      expect(html).not.toContain('provider-');

      // The design capture at 1440 by 900 (AC5), written under test-results.
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, 'providers-1440x900.png') });
    } finally {
      await app.close();
    }
  } finally {
    fixture.cleanup();
  }
});

/**
 * A local fake model server (p8-add-server, AC5): it lists two model ids at /v1/models and answers 404 for anything else.
 * It binds to 127.0.0.1 on a free port, and the test closes it in its teardown.
 */
async function startFakeModelServer(): Promise<{ url: string; close(): Promise<void> }> {
  const server = createHttpServer((request, response) => {
    if (request.method === 'GET' && request.url === '/v1/models') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          object: 'list',
          data: [
            { id: 'fake-model-a', object: 'model' },
            { id: 'fake-model-b', object: 'model' },
          ],
        }),
      );
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** Opens the Models page from the rail and waits for its heading. */
async function openModelsPage(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Models', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Models and agents', level: 1, exact: true }),
  ).toBeVisible();
}

test('the wizard adds a self-hosted server: Test connection lists the fake models, Next saves it, and no key reaches models.json', async () => {
  const fixture = makeFixture();
  const fake = await startFakeModelServer();
  try {
    const app = await launchApp(fixture.userData);
    try {
      const page: Page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await setWindow(app);
      await openModelsPage(page);
      await expect(page.getByText('4 connected', { exact: true })).toBeVisible();

      // Step 1: the server types, with vLLM checked.
      await page.getByRole('button', { name: 'Add a self-hosted server', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Add a self-hosted server', level: 1, exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('radio', { name: /^vLLM/ })).toBeChecked();
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, 'wizard-step1-1440x900.png') });
      await page.getByRole('button', { name: 'Next', exact: true }).click();

      // Step 2: the name is prefilled; the address is changed to the fake server; the key is typed.
      await expect(page.getByLabel('Name', { exact: true })).toHaveValue('vLLM');
      await page.getByLabel('Server address', { exact: true }).fill(fake.url);
      await page.getByLabel('API key (optional)', { exact: true }).fill(WIZARD_KEY);
      await page.screenshot({ path: join(SHOTS, 'wizard-step2-1440x900.png') });

      // Test connection lists the fake server's models.
      await page.getByRole('button', { name: 'Test connection', exact: true }).click();
      const listed = page.getByRole('list', { name: 'Models the server listed' });
      await expect(listed).toContainText('fake-model-a');
      await expect(listed).toContainText('fake-model-b');

      // Next saves the server (with the passed test as its check) and opens step 3 for it (D66). Back returns to the
      // overview with nothing assigned.
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByRole('region', { name: 'Next action' })).toContainText(
        'vLLM is ready',
      );
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Models and agents', level: 1, exact: true }),
      ).toBeVisible();
      await expect(page.getByText('5 connected', { exact: true })).toBeVisible();
      const card = page.getByRole('article', { name: 'vLLM', exact: true });
      await expect(card).toContainText('online');
      await expect(card).toContainText('vLLM · 2 models · this computer');

      // The key is kept in the secret store: it is in neither the models file nor the page.
      const file = readFileSync(join(fixture.userData, 'models.json'), 'utf8');
      expect(file).toContain('"name": "vLLM"');
      expect(file).not.toContain(WIZARD_KEY);
      expect(await page.content()).not.toContain(WIZARD_KEY);
    } finally {
      await app.close();
    }
  } finally {
    await fake.close();
    fixture.cleanup();
  }
});

test('the wizard refuses a reserved header such as Authorization inline, and saves nothing', async () => {
  const fixture = makeFixture();
  try {
    const app = await launchApp(fixture.userData);
    try {
      const page: Page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await setWindow(app);
      await openModelsPage(page);

      await page.getByRole('button', { name: 'Add a self-hosted server', exact: true }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('button', { name: 'Add header', exact: true }).click();
      await page.getByLabel('Header 1 name', { exact: true }).fill('Authorization');
      await page.getByLabel('Header 1 value', { exact: true }).fill('Bearer e2e-only-HEADER-3310');

      // The refusal shows with its fixed reason, and Next is not enabled.
      // The problem line is also read by the announcer, so the check is scoped to the wizard's line.
      await expect(
        page.locator('.add-server__problem').getByText(FORM_REASONS.headerRule, { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();

      // Cancel returns to the overview with nothing saved.
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Models and agents', level: 1, exact: true }),
      ).toBeVisible();
      await expect(page.getByText('4 connected', { exact: true })).toBeVisible();
      const file = readFileSync(join(fixture.userData, 'models.json'), 'utf8');
      expect(file).not.toContain('Authorization');
      expect(file).not.toContain('HEADER-3310');
    } finally {
      await app.close();
    }
  } finally {
    fixture.cleanup();
  }
});

test('Remove, with its confirm, takes the provider card away', async () => {
  const fixture = makeFixture();
  try {
    const app = await launchApp(fixture.userData);
    try {
      const page: Page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await setWindow(app);
      await openModelsPage(page);
      await expect(page.getByRole('article', { name: 'gpu-box', exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Remove gpu-box', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText(
        'Remove gpu-box? Its key is deleted too, and any job that uses it is set to Not set.',
      );
      await dialog.getByRole('button', { name: 'Remove', exact: true }).click();

      await expect(page.getByRole('article', { name: 'gpu-box', exact: true })).toHaveCount(0);
      await expect(page.getByText('3 connected', { exact: true })).toBeVisible();
    } finally {
      await app.close();
    }
  } finally {
    fixture.cleanup();
  }
});

/** The one model the probe fake lists. */
const PROBE_MODEL = 'probe-model';

/** One reply of the probe fake: a text, or one tool call with its JSON arguments. */
type ProbeReply = { text: string } | { call: string; name: string; args: string };

/**
 * The reply for one request, by what it offers and what it already holds (the probes' own turns, D66). The chat request
 * has no tools; the edit-and-run turns offer edit_file, and the tool-use turns offer lookup_code.
 */
function probeReplyFor(body: { tools?: unknown }, raw: string): ProbeReply {
  const tools = Array.isArray(body.tools) ? body.tools : [];
  if (tools.length === 0) return { text: PROBE_TOKEN };
  const names = JSON.stringify(tools);
  if (names.includes(EDIT_TOOL_NAME)) {
    if (raw.includes(RUN_RESULT)) return { text: `The tests print the code ${EDIT_CODE}.` };
    if (raw.includes(EDIT_RESULT)) {
      return {
        call: 'call_run',
        name: RUN_TOOL_NAME,
        args: JSON.stringify({ program: 'node', args: ['sum.test.js'] }),
      };
    }
    return {
      call: 'call_edit',
      name: EDIT_TOOL_NAME,
      args: JSON.stringify({
        path: EDIT_FILE_PATH,
        old_text: 'return a - b;',
        new_text: 'return a + b;',
      }),
    };
  }
  if (raw.includes(TOOL_RESULT)) return { text: `The code is ${TOOL_CODE}.` };
  return { call: 'call_lookup', name: TOOL_NAME, args: JSON.stringify({ name: 'harness' }) };
}

/** The openai-format stream of one reply: the text or the call, then the finish and the usage. */
function probeStreamOf(reply: ProbeReply): string {
  const id = 'chatcmpl-e2e-probe';
  const chunk = (choice: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    `data: ${JSON.stringify({ id, object: 'chat.completion.chunk', choices: [], ...extra, ...(Object.keys(choice).length > 0 ? { choices: [choice] } : {}) })}\n\n`;
  const body =
    'text' in reply
      ? chunk({ index: 0, delta: { role: 'assistant', content: reply.text }, finish_reason: null })
      : chunk({
          index: 0,
          delta: {
            tool_calls: [
              {
                index: 0,
                id: reply.call,
                type: 'function',
                function: { name: reply.name, arguments: reply.args },
              },
            ],
          },
          finish_reason: null,
        });
  const end = chunk({
    index: 0,
    delta: {},
    finish_reason: 'text' in reply ? 'stop' : 'tool_calls',
  });
  const usage = chunk({}, { usage: { prompt_tokens: 5, completion_tokens: 10, total_tokens: 15 } });
  return `${body}${end}${usage}data: [DONE]\n\n`;
}

/**
 * A local fake model server for the whole flow (p8-test-and-assign, AC10). It lists one model at /v1/models, and streams the
 * probes' turns at /v1/chat/completions, answering each by what the request offers and holds. It binds to 127.0.0.1 on a free
 * port, and the test closes it in its finally.
 */
async function startProbeModelServer(): Promise<{ url: string; close(): Promise<void> }> {
  const server = createHttpServer((request, response) => {
    if (request.method === 'GET' && request.url === '/v1/models') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          object: 'list',
          data: [{ id: PROBE_MODEL, object: 'model', max_model_len: 32768 }],
        }),
      );
      return;
    }
    if (request.method === 'POST' && request.url === '/v1/chat/completions') {
      const parts: Buffer[] = [];
      request.on('data', (part: Buffer) => parts.push(part));
      request.on('end', () => {
        const raw = Buffer.concat(parts).toString('utf8');
        const body = JSON.parse(raw) as { tools?: unknown };
        response.writeHead(200, { 'content-type': 'text/event-stream' });
        response.end(probeStreamOf(probeReplyFor(body, raw)));
      });
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test('the whole flow: add a server, test a model in step 3, use it for writing code, and see it in Who does what', async () => {
  // The seeded writer is an untested model (qwen3-coder-30b, gpu-box) with an Anthropic backup. Save and use replaces the
  // model and keeps the backup, since the untested model may not become the backup (revision 1, G6).
  const fixture = makeFixture();
  const fake = await startProbeModelServer();
  try {
    const app = await launchApp(fixture.userData);
    try {
      const page: Page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await setWindow(app);
      await openModelsPage(page);

      // 1. Add a server: the type, the connection (the fake address), then Next saves it.
      await page.getByRole('button', { name: 'Add a self-hosted server', exact: true }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByLabel('Server address', { exact: true }).fill(fake.url);
      await page.getByRole('button', { name: 'Test connection', exact: true }).click();
      await expect(page.getByRole('list', { name: 'Models the server listed' })).toContainText(
        PROBE_MODEL,
      );
      await page.getByRole('button', { name: 'Next', exact: true }).click();

      // 2. Step 3 opens for the saved server, with its model ticked and its listing's latency.
      await expect(
        page.getByRole('heading', { name: 'Add a self-hosted server', level: 1, exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(/^vLLM answered in \d+ ms\. Here is what each model can do\./),
      ).toBeVisible();
      await expect(page.getByRole('checkbox', { name: PROBE_MODEL, exact: true })).toBeChecked();
      await page.getByRole('button', { name: 'Test', exact: true }).click();
      const results = page.getByRole('table');
      await expect(results).toContainText('writing code');
      await expect(results.getByRole('row', { name: new RegExp(PROBE_MODEL) })).toContainText(
        'passed',
      );
      // The title bar's breadcrumb names the wizard while it is open (the design's "Settings / Models and agents / Add server").
      await expect(page.getByRole('navigation', { name: 'Location' })).toContainText('Add server');
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, 'test-assign-step3-1440x900.png') });

      // 3. Tick the Writes code job and the Reviews code job, and press Save and use: the page returns to the overview.
      const writes = page.getByRole('checkbox', { name: 'Writes code', exact: true });
      await expect(writes).toBeEnabled();
      // The card says the untested model stays out of the backup slot.
      await expect(
        page.getByText(/replaces qwen3-coder-30b · gpu-box, which can't be the backup/),
      ).toBeVisible();
      await writes.check();
      // The one tested model is also the writer's, so Reviews code offers it (D76) and the card shows the note.
      const reviews = page.getByRole('checkbox', { name: 'Reviews code', exact: true });
      await expect(reviews).toBeEnabled();
      await reviews.check();
      await expect(reviews).toHaveAccessibleDescription(
        /Same model as Writes code\. A different model gives a more independent review\./,
      );
      await page.getByRole('button', { name: 'Save and use', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Models and agents', level: 1, exact: true }),
      ).toBeVisible();

      await expect(page.getByRole('navigation', { name: 'Location' })).not.toContainText(
        'Add server',
      );

      // 4. Who does what: the writer uses the tested model, and the backup is the one it had (kept, not refused).
      const who = page.getByRole('table', { name: 'Who does what', exact: true });
      // The row names are anchored: the reviewer's note also says "Same model as Writes code".
      const writerRow = who.getByRole('row', { name: /^Writes code/ });
      await expect(writerRow).toContainText(`${PROBE_MODEL} · vLLM`);
      await expect(writerRow).toContainText('claude-haiku-5-5');
      // The reviewer uses the same tested model, and its row shows the plain note, not a warning (D76).
      const reviewerRow = who.getByRole('row', { name: /^Reviews code/ });
      await expect(reviewerRow).toContainText(`${PROBE_MODEL} · vLLM`);
      await expect(reviewerRow).toContainText(
        'Same model as Writes code. A different model gives a more independent review.',
      );
    } finally {
      await app.close();
    }
  } finally {
    await fake.close();
    fixture.cleanup();
  }
});

test('Add provider opens the dialog with the vendor, the name and the key fields, and Cancel saves nothing', async () => {
  const fixture = makeFixture();
  try {
    const app = await launchApp(fixture.userData);
    try {
      const page: Page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await setWindow(app);
      await openModelsPage(page);

      await page.getByRole('button', { name: 'Add provider', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(
        dialog.getByRole('heading', { name: 'Add a provider', exact: true }),
      ).toBeVisible();
      await expect(dialog.getByRole('radio', { name: 'Anthropic', exact: true })).toBeChecked();
      await expect(dialog.getByRole('radio', { name: 'OpenAI', exact: true })).not.toBeChecked();
      await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue('Anthropic');
      await expect(dialog.getByLabel('API key', { exact: true })).toHaveValue('');
      await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByText('4 connected', { exact: true })).toBeVisible();
    } finally {
      await app.close();
    }
  } finally {
    fixture.cleanup();
  }
});
