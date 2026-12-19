import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  EVENT_CHANNELS,
  IPC_CHANNELS,
  toHarnessPlatform,
  type HarnessBridge,
} from '../../src/shared/bridge';
import type { HumanActionResult, HumanRequest } from '../../src/shared/human-actions';

const electron = vi.hoisted(() => ({
  exposed: new Map<string, unknown>(),
  invoke: vi.fn(),
}));

// The preload calls contextBridge at import time. The test records what it exposes.
vi.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: (key: string, value: unknown) => {
      electron.exposed.set(key, value);
    },
  },
  ipcRenderer: {
    invoke: electron.invoke,
    on: vi.fn(),
    removeListener: vi.fn(),
  },
}));

describe('toHarnessPlatform', () => {
  it('keeps darwin and linux', () => {
    expect(toHarnessPlatform('darwin')).toBe('darwin');
    expect(toHarnessPlatform('linux')).toBe('linux');
  });

  it('reports win32 and every other platform value as win32', () => {
    expect(toHarnessPlatform('win32')).toBe('win32');
    expect(toHarnessPlatform('freebsd')).toBe('win32');
    expect(toHarnessPlatform('')).toBe('win32');
    expect(toHarnessPlatform('Darwin')).toBe('win32');
  });
});

describe('the human-action channel name and member', () => {
  it('names the channel harness:human-action', () => {
    expect(IPC_CHANNELS.humanAction).toBe('harness:human-action');
  });

  it('gives the bridge a humanAction member with the request and result types', () => {
    expectTypeOf<HarnessBridge['humanAction']>().toEqualTypeOf<
      (request: HumanRequest) => Promise<HumanActionResult>
    >();
  });
});

describe('the preload bridge', () => {
  beforeEach(async () => {
    electron.invoke.mockReset();
    electron.invoke.mockResolvedValue({ ok: true });
    await import('../../src/preload/index');
  });

  it('exposes the harness global with the existing members, humanAction, the projects member and the add-project member', () => {
    const harness = electron.exposed.get('harness') as Record<string, unknown>;
    expect(Object.keys(harness).sort()).toEqual([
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
  });

  it('names the four build channels and the build change event (D59)', () => {
    expect(IPC_CHANNELS.buildStart).toBe('harness:build-start');
    expect(IPC_CHANNELS.buildPause).toBe('harness:build-pause');
    expect(IPC_CHANNELS.buildResume).toBe('harness:build-resume');
    expect(IPC_CHANNELS.buildState).toBe('harness:build-state');
    expect(EVENT_CHANNELS.buildChanged).toBe('harness:build-changed');
  });

  it('names the five SSH server channels, and sends each request through its own channel only (D48)', async () => {
    expect(IPC_CHANNELS.sshServerAdd).toBe('harness:ssh-server-add');
    expect(IPC_CHANNELS.sshServerProbe).toBe('harness:ssh-server-probe');
    expect(IPC_CHANNELS.sshServerTrust).toBe('harness:ssh-server-trust');
    expect(IPC_CHANNELS.sshServerRemove).toBe('harness:ssh-server-remove');
    expect(IPC_CHANNELS.sshKeyBrowse).toBe('harness:ssh-key-browse');
    const harness = electron.exposed.get('harness') as HarnessBridge;
    const id = '0f8fad5b-d9cb-469f-a165-8c45a0b1c2d3';
    expect(Object.keys(harness.servers).sort()).toEqual([
      'add',
      'browseKey',
      'probe',
      'remove',
      'trust',
    ]);
    await harness.servers.probe({ server: id });
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:ssh-server-probe', { server: id });
    const trust = { server: id, fingerprint: `SHA256:${'A'.repeat(43)}` };
    await harness.servers.trust(trust);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:ssh-server-trust', trust);
    await harness.servers.remove({ server: id });
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:ssh-server-remove', { server: id });
    await harness.servers.browseKey({});
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:ssh-key-browse', {});
    const add = {
      name: 'Box',
      host: 'box.example',
      port: 22,
      user: 'me',
      auth: { method: 'agent' as const },
    };
    await harness.servers.add(add);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:ssh-server-add', add);
  });

  it('names the five add-project channels, and sends each request through its own channel only', async () => {
    expect(IPC_CHANNELS.addProjectWhere).toBe('harness:add-project-where');
    expect(IPC_CHANNELS.addProjectDocker).toBe('harness:add-project-docker');
    expect(IPC_CHANNELS.projectChecks).toBe('harness:project-checks');
    expect(IPC_CHANNELS.projectBrowse).toBe('harness:project-browse');
    expect(IPC_CHANNELS.projectAdd).toBe('harness:project-add');
    const harness = electron.exposed.get('harness') as HarnessBridge;
    await harness.addProject.where();
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:add-project-where');
    const docker = { docker: { kind: 'host' as const } };
    await harness.addProject.docker(docker);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:add-project-docker', docker);
    const checks = { environment: { kind: 'local' as const }, root: 'C:\\repo' };
    await harness.addProject.checks(checks);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:project-checks', checks);
    const browse = { environment: { kind: 'local' as const } };
    await harness.addProject.browse(browse);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:project-browse', browse);
  });

  it('names the start and spec-file channels, and sends each request through its own channel only (D55)', async () => {
    expect(IPC_CHANNELS.sessionsStart).toBe('harness:sessions-start');
    expect(IPC_CHANNELS.specFiles).toBe('harness:spec-files');
    const harness = electron.exposed.get('harness') as HarnessBridge;
    expect(Object.keys(harness.sessions)).toContain('start');
    expect(Object.keys(harness.projects)).toContain('specFiles');
    const project = '0f8fad5b-d9cb-469f-a165-8c45a0b1c2d3';
    const request = { project, way: 'paste' as const, text: 'The spec' };
    await harness.sessions.start(request);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:sessions-start', request);
    await harness.projects.specFiles(project);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:spec-files', { project });
  });

  it('sends the project list and action through the project channels, and passes no event to onChanged', async () => {
    const harness = electron.exposed.get('harness') as HarnessBridge;
    await harness.projects.list();
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:projects-list');
    const request = { action: 'reconnect' as const, project: 'dev' };
    await harness.projects.action(request);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:project-action', request);
    const cb = vi.fn();
    const stop = harness.projects.onChanged(cb);
    expect(typeof stop).toBe('function');
  });

  it('sends the request to the human-action channel through ipcRenderer.invoke', async () => {
    const harness = electron.exposed.get('harness') as HarnessBridge;
    const request = { action: 'approve-spec' as const, project: 'dev', feature: 'demo' };
    await expect(harness.humanAction(request)).resolves.toEqual({ ok: true });
    expect(electron.invoke).toHaveBeenCalledWith('harness:human-action', request);
  });

  it('names the approve-plan channel and sends only its project and feature (D58)', async () => {
    expect(IPC_CHANNELS.approvePlan).toBe('harness:approve-plan');
    const harness = electron.exposed.get('harness') as HarnessBridge;
    const request = { project: 'dev', feature: 'p6-next-bar', extra: 'x' } as {
      project: string;
      feature: string;
    };
    await expect(harness.approvePlan(request)).resolves.toEqual({ ok: true });
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:approve-plan', {
      project: 'dev',
      feature: 'p6-next-bar',
    });
  });
});

describe('the models member (p8-add-server, D65)', () => {
  beforeEach(async () => {
    electron.invoke.mockReset();
    electron.invoke.mockResolvedValue({ ok: true });
    await import('../../src/preload/index');
  });

  it('exposes the overview, the push and the four add-server calls, each on its own channel', async () => {
    const harness = electron.exposed.get('harness') as HarnessBridge;
    expect(Object.keys(harness.models).sort()).toEqual([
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

    await harness.models.testConnection(
      { kind: 'server', preset: 'vllm', address: 'http://h:8000', format: 'openai', headers: {} },
      'k',
    );
    expect(electron.invoke).toHaveBeenLastCalledWith(
      'harness:models-test-connection',
      { kind: 'server', preset: 'vllm', address: 'http://h:8000', format: 'openai', headers: {} },
      'k',
    );

    await harness.models.remove('provider-1');
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:models-remove', 'provider-1');
  });

  it('exposes the test-and-assign calls, each on its own channel with its arguments (D66)', async () => {
    const harness = electron.exposed.get('harness') as HarnessBridge;
    expect(Object.keys(harness.models)).toEqual(
      expect.arrayContaining(['listModels', 'probe', 'assign']),
    );

    await harness.models.listModels('provider-1');
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:models-list-models', 'provider-1');

    await harness.models.probe('provider-1', 'qwen-a');
    expect(electron.invoke).toHaveBeenLastCalledWith(
      'harness:models-probe',
      'provider-1',
      'qwen-a',
    );

    const changes = [{ job: 'writer' as const, slot: 'model' as const, ref: null }];
    await harness.models.assign(changes);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:models-assign', changes);
  });
});

describe('the usage member (p9-usage-tracking, G7)', () => {
  beforeEach(async () => {
    electron.invoke.mockReset();
    electron.invoke.mockResolvedValue({ ok: true });
    await import('../../src/preload/index');
  });

  it('exposes the call and the push, and sends only the two request fields', async () => {
    const harness = electron.exposed.get('harness') as HarnessBridge;
    expect(Object.keys(harness.usage).sort()).toEqual([
      'get',
      'onChanged',
      'onPageChanged',
      'onWarningsChanged',
      'page',
      'removeBudget',
      'resetPrice',
      'saveBudget',
      'savePrice',
      'warnings',
    ]);
    await harness.usage.get({ project: 'p', feature: 'f', extra: 1 } as never);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:usage', {
      project: 'p',
      feature: 'f',
    });
  });

  it("names the Usage and budgets channels and sends only each call's own fields (p9 G9)", async () => {
    const harness = electron.exposed.get('harness') as HarnessBridge;
    expect(IPC_CHANNELS.usagePage).toBe('harness:usage-page');
    expect(IPC_CHANNELS.usageSavePrice).toBe('harness:usage-save-price');
    expect(IPC_CHANNELS.usageResetPrice).toBe('harness:usage-reset-price');
    expect(IPC_CHANNELS.usageSaveBudget).toBe('harness:usage-save-budget');
    expect(IPC_CHANNELS.usageRemoveBudget).toBe('harness:usage-remove-budget');
    expect(IPC_CHANNELS.usageWarnings).toBe('harness:usage-warnings');
    expect(EVENT_CHANNELS.usagePageChanged).toBe('harness:usage-page-changed');
    expect(EVENT_CHANNELS.usageWarningsChanged).toBe('harness:usage-warnings-changed');

    await harness.usage.page('2026-05');
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:usage-page', { period: '2026-05' });
    await harness.usage.savePrice({
      model: 'gpt-4o',
      input: 1,
      output: 2,
      cacheRead: null,
      cacheWrite: 0.5,
      extra: 'x',
    } as never);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:usage-save-price', {
      model: 'gpt-4o',
      input: 1,
      output: 2,
      cacheRead: null,
      cacheWrite: 0.5,
    });
    await harness.usage.saveBudget({ providerId: 'p', cents: 500, extra: 1 } as never);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:usage-save-budget', {
      providerId: 'p',
      cents: 500,
    });
    await harness.usage.removeBudget('p');
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:usage-remove-budget', {
      providerId: 'p',
    });
    await harness.usage.resetPrice('gpt-4o');
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:usage-reset-price', {
      model: 'gpt-4o',
    });
  });
});

describe('the update member (p9-auto-update, D75)', () => {
  beforeEach(async () => {
    electron.invoke.mockReset();
    electron.invoke.mockResolvedValue({ ok: true });
    await import('../../src/preload/index');
  });

  it('names the five update channels and the push, and sends only the switch value with it', async () => {
    expect(IPC_CHANNELS.updateState).toBe('harness:update-state');
    expect(IPC_CHANNELS.updateCheck).toBe('harness:update-check');
    expect(IPC_CHANNELS.updateRestart).toBe('harness:update-restart');
    expect(IPC_CHANNELS.updateOpenRelease).toBe('harness:update-open-release');
    expect(IPC_CHANNELS.updateSetAutoCheck).toBe('harness:update-set-auto-check');
    expect(EVENT_CHANNELS.updateChanged).toBe('harness:update-changed');

    const harness = electron.exposed.get('harness') as HarnessBridge;
    expect(Object.keys(harness.update).sort()).toEqual([
      'check',
      'onChanged',
      'openReleasePage',
      'restart',
      'setAutoCheck',
      'state',
    ]);
    await harness.update.check();
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:update-check');
    await harness.update.setAutoCheck(false);
    expect(electron.invoke).toHaveBeenLastCalledWith('harness:update-set-auto-check', {
      autoCheck: false,
    });
  });
});
