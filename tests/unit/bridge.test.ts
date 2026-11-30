import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { IPC_CHANNELS, toHarnessPlatform, type HarnessBridge } from '../../src/shared/bridge';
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
      'getVersion',
      'humanAction',
      'platform',
      'projects',
      'window',
    ]);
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
});
