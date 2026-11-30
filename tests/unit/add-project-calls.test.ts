import { describe, expect, it, vi } from 'vitest';
import type { EnvironmentDescriptor, EnvironmentResult } from '../../src/main/env';
import type { DockerDetection } from '../../src/main/env/container-detect';
import type { Environment } from '../../src/main/env/types';
import type { WslInfo } from '../../src/main/env/wsl-detect';
import { createAddProjectCalls, type AddProjectCallsDeps } from '../../src/main/projects/add';
import type { Project, ProjectResult } from '../../src/main/projects/store';
import { STORE_REASONS } from '../../src/main/projects/store';
import type { SshServer } from '../../src/main/projects/servers';
import type { ProjectChecks, ProjectCheck } from '../../src/shared/project-checks';

const TRUSTED = { senderId: 1, frameUrl: 'app://page' };
const OTHER = { senderId: 2, frameUrl: 'https://example.test/' };
const ROOT = 'C:\\code\\secret-repo';
const NAME = 'Secret Repo Name';
const SERVER_ID = '6f1d2c3a-1111-4222-8333-944455556666';
const PROJECT_ID = '0b6f2c1e-8d4a-4f3b-9c2d-1a2b3c4d5e6f';
const RULES = { roundLimit: 2, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
const NO_GESTURE = 'no user gesture in the app window just before the call';
const UNTRUSTED = 'the call did not come from the app window';

/** An environment whose connection the test can watch. */
function fakeEnv(): { env: Environment; reconnect: ReturnType<typeof vi.fn> } {
  const reconnect = vi.fn(async () => ({ ok: true as const }));
  const env = {
    connection: { state: () => 'connected', onChange: () => () => undefined, reconnect },
  } as unknown as Environment;
  return { env, reconnect };
}

/** The five checks, with the git check given. The others are ok, not-checked, warn and info. */
function checksWith(git: ProjectCheck): ProjectChecks {
  return {
    checks: [
      git,
      { id: 'code-host', status: 'ok', title: 'Code host', detail: 'GitHub' },
      { id: 'tracker', status: 'not-checked', title: 'Tracker', detail: 'Not connected' },
      { id: 'test-command', status: 'warn', title: 'Test command', detail: 'None found' },
      { id: 'earlier-specs', status: 'info', title: 'Specs', detail: 'None yet' },
    ],
  };
}

const GIT_OK: ProjectCheck = { id: 'git', status: 'ok', title: 'Git', detail: 'A repository' };

function project(): Project {
  return {
    id: PROJECT_ID,
    name: NAME,
    environment: { kind: 'local' },
    root: ROOT,
    rules: { roundLimit: 2, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' },
  };
}

function makeDeps(overrides: Partial<AddProjectCallsDeps> = {}) {
  const info = vi.fn<(message: string) => void>();
  const error = vi.fn<(message: string) => void>();
  const consume = vi.fn<() => boolean>(() => true);
  const { env, reconnect } = fakeEnv();
  const deps: AddProjectCallsDeps = {
    isTrustedSender: (sender) => sender.senderId === TRUSTED.senderId,
    tracker: { record: vi.fn(), consume },
    logger: { info, error },
    platform: 'win32',
    detectWsl: vi.fn<() => Promise<WslInfo>>(async () => ({
      installed: true,
      distributions: [{ name: 'Ubuntu', version: 2, isDefault: true }],
    })),
    detectDocker: vi.fn<(host: unknown) => Promise<DockerDetection>>(async () => ({ cli: false })),
    servers: () => [],
    environmentFor: vi.fn<(descriptor: EnvironmentDescriptor) => EnvironmentResult>(() => ({
      ok: true,
      env,
    })),
    runChecks: vi.fn(async () => checksWith(GIT_OK)),
    chooseFolder: vi.fn<(defaultPath: string | undefined) => Promise<string | null>>(
      async () => null,
    ),
    registry: {
      addProject: vi.fn<(input: unknown) => Promise<ProjectResult>>(async () => ({
        ok: true,
        project: project(),
      })),
    },
    overview: { invalidate: vi.fn() },
    ...overrides,
  };
  return { deps, info, error, consume, env, reconnect };
}

/** Every line logged, in order. */
function lines(info: { mock: { calls: unknown[][] } }, error: { mock: { calls: unknown[][] } }) {
  return [
    ...info.mock.calls.map((call) => String(call[0])),
    ...error.mock.calls.map((call) => String(call[0])),
  ];
}

const LOCAL = { kind: 'local' };
const WSL = { kind: 'wsl', distribution: 'Ubuntu' };
const SSH = { kind: 'ssh', server: SERVER_ID };
const CONTAINER = { kind: 'container', folder: ROOT, docker: { kind: 'host' } };

function addRequest(environment: unknown = LOCAL): Record<string, unknown> {
  return { name: NAME, environment, root: ROOT, rules: RULES };
}

describe('the check order: sender, guard, then the gesture', () => {
  it('a read-only call from an untrusted sender rejects with the fixed reason, and uses no gesture', async () => {
    const { deps, consume, info, error } = makeDeps();
    const calls = createAddProjectCalls(deps);
    await expect(calls.where(OTHER)).rejects.toThrow(UNTRUSTED);
    await expect(calls.docker(OTHER, { docker: { kind: 'host' } })).rejects.toThrow(UNTRUSTED);
    await expect(calls.checks(OTHER, { environment: LOCAL, root: ROOT })).rejects.toThrow(
      UNTRUSTED,
    );
    expect(consume).not.toHaveBeenCalled();
    expect(lines(info, error)).toEqual([
      'add project where: refused (untrusted-sender)',
      'add project docker detection: refused (untrusted-sender)',
      'add project checks: refused (untrusted-sender)',
    ]);
  });

  it('browse and add answer untrusted-sender, and run nothing', async () => {
    const { deps, consume } = makeDeps();
    const calls = createAddProjectCalls(deps);
    expect(await calls.browse(OTHER, { environment: LOCAL })).toEqual({
      ok: false,
      code: 'untrusted-sender',
      reason: UNTRUSTED,
    });
    expect(await calls.add(OTHER, addRequest())).toEqual({
      ok: false,
      code: 'untrusted-sender',
      reason: UNTRUSTED,
    });
    expect(consume).not.toHaveBeenCalled();
    expect(deps.chooseFolder).not.toHaveBeenCalled();
    expect(deps.registry.addProject).not.toHaveBeenCalled();
  });

  it('an invalid browse or add is refused before the gesture is used', async () => {
    const { deps, consume } = makeDeps();
    const calls = createAddProjectCalls(deps);
    expect(
      await calls.browse(TRUSTED, { environment: { kind: 'ssh', server: SERVER_ID } }),
    ).toMatchObject({
      ok: false,
      code: 'invalid',
    });
    expect(await calls.add(TRUSTED, { name: NAME })).toMatchObject({ ok: false, code: 'invalid' });
    expect(consume).not.toHaveBeenCalled();
  });

  it('browse and add refuse with no-gesture when no gesture is pending, and run nothing', async () => {
    const { deps, consume } = makeDeps();
    consume.mockReturnValue(false);
    const calls = createAddProjectCalls(deps);
    expect(await calls.browse(TRUSTED, { environment: LOCAL })).toEqual({
      ok: false,
      code: 'no-gesture',
      reason: NO_GESTURE,
    });
    expect(await calls.add(TRUSTED, addRequest())).toEqual({
      ok: false,
      code: 'no-gesture',
      reason: NO_GESTURE,
    });
    expect(deps.chooseFolder).not.toHaveBeenCalled();
    expect(deps.registry.addProject).not.toHaveBeenCalled();
  });
});

describe('where', () => {
  it('exposes only the id, the name and whether the host key is pinned, per server', async () => {
    const servers = [
      {
        id: SERVER_ID,
        name: 'build box',
        host: 'secret-host.example',
        port: 6543,
        user: 'secret-user',
        auth: { kind: 'password' },
        hostKey: 'SHA256:secretfingerprint',
      },
      {
        id: '11111111-2222-4333-8444-555555555555',
        name: 'spare',
        host: 'other-host.example',
        port: 22,
        user: 'me',
        auth: { kind: 'key' },
        hostKey: null,
      },
    ] as unknown as SshServer[];
    const { deps } = makeDeps({ servers: () => servers });
    const result = await createAddProjectCalls(deps).where(TRUSTED);
    expect(result.servers).toEqual([
      { id: SERVER_ID, name: 'build box', trusted: true },
      { id: '11111111-2222-4333-8444-555555555555', name: 'spare', trusted: false },
    ]);
    const text = JSON.stringify(result);
    for (const secret of [
      'secret-host',
      'secret-user',
      'SHA256',
      'other-host',
      '6543',
      'password',
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('gives the WSL distributions from detection, and no WSL when detection throws', async () => {
    const { deps } = makeDeps();
    const found = await createAddProjectCalls(deps).where(TRUSTED);
    expect(found.wsl).toEqual({
      installed: true,
      distributions: [{ name: 'Ubuntu', isDefault: true }],
    });
    const { deps: broken } = makeDeps({
      detectWsl: async () => {
        throw new Error('boom');
      },
    });
    expect((await createAddProjectCalls(broken).where(TRUSTED)).wsl).toEqual({ installed: false });
  });

  it('detects nothing for WSL off Windows', async () => {
    const { deps } = makeDeps({ platform: 'linux' });
    const result = await createAddProjectCalls(deps).where(TRUSTED);
    expect(deps.detectWsl).not.toHaveBeenCalled();
    expect(result).toEqual({ platform: 'linux', wsl: { installed: false }, servers: [] });
  });

  it('logs nothing when it answers', async () => {
    const { deps, info, error } = makeDeps();
    await createAddProjectCalls(deps).where(TRUSTED);
    expect(info).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});

describe('docker', () => {
  it('answers cli false for a WSL host off Windows, and runs nothing', async () => {
    const { deps } = makeDeps({ platform: 'linux' });
    const result = await createAddProjectCalls(deps).docker(TRUSTED, {
      docker: { kind: 'wsl', distribution: 'Ubuntu' },
    });
    expect(result).toEqual({ cli: false });
    expect(deps.detectDocker).not.toHaveBeenCalled();
  });

  it('maps the detection, and drops the config file', async () => {
    const { deps } = makeDeps({
      detectDocker: async () => ({
        cli: true,
        engine: true,
        containers: [
          {
            folder: 'C:\\repos\\a',
            configFile: 'C:\\repos\\a\\.devcontainer\\devcontainer.json',
            name: 'a',
            running: true,
          },
        ],
      }),
    });
    const result = await createAddProjectCalls(deps).docker(TRUSTED, { docker: { kind: 'host' } });
    expect(result).toEqual({
      cli: true,
      engine: true,
      containers: [{ folder: 'C:\\repos\\a', name: 'a', running: true }],
    });
    expect(JSON.stringify(result)).not.toContain('devcontainer.json');
  });

  it('rejects an invalid request with the fixed reason, and logs the refusal', async () => {
    const { deps, error } = makeDeps();
    await expect(
      createAddProjectCalls(deps).docker(TRUSTED, { docker: { kind: 'vm' } }),
    ).rejects.toThrow('the Docker host must be this computer or a WSL distribution');
    expect(error).toHaveBeenCalledWith('add project docker detection: refused (invalid)');
  });
});

describe('checks', () => {
  it('runs the checks through the environment, and stores nothing', async () => {
    const { deps, consume } = makeDeps();
    const result = await createAddProjectCalls(deps).checks(TRUSTED, {
      environment: LOCAL,
      root: ROOT,
    });
    expect(result).toMatchObject({ ok: true, checks: expect.any(Array) });
    expect(deps.runChecks).toHaveBeenCalledWith(expect.anything(), ROOT);
    expect(deps.registry.addProject).not.toHaveBeenCalled();
    expect(consume).not.toHaveBeenCalled();
  });

  it('reconnects an SSH or container environment first, and not a local one', async () => {
    const local = makeDeps();
    await createAddProjectCalls(local.deps).checks(TRUSTED, { environment: LOCAL, root: ROOT });
    expect(local.reconnect).not.toHaveBeenCalled();

    const ssh = makeDeps();
    await createAddProjectCalls(ssh.deps).checks(TRUSTED, { environment: SSH, root: ROOT });
    expect(ssh.reconnect).toHaveBeenCalledTimes(1);

    const container = makeDeps();
    await createAddProjectCalls(container.deps).checks(TRUSTED, {
      environment: CONTAINER,
      root: ROOT,
    });
    expect(container.reconnect).toHaveBeenCalledTimes(1);
  });

  it('passes a refusal from environmentFor on, and answers an invalid request as invalid', async () => {
    const { deps, error } = makeDeps({
      environmentFor: () => ({ ok: false, reason: 'the environment cannot be made' }),
    });
    const calls = createAddProjectCalls(deps);
    expect(await calls.checks(TRUSTED, { environment: SSH, root: ROOT })).toEqual({
      ok: false,
      code: 'refused',
      reason: 'the environment cannot be made',
    });
    expect(deps.runChecks).not.toHaveBeenCalled();
    expect(await calls.checks(TRUSTED, { environment: LOCAL })).toMatchObject({
      ok: false,
      code: 'invalid',
    });
    expect(error).toHaveBeenCalledWith('add project checks: refused (refused) env=ssh');
  });
});

describe('browse', () => {
  it('returns a local pick as it is, opening the dialog with no default path', async () => {
    const { deps } = makeDeps({ chooseFolder: vi.fn(async () => 'D:\\picked') });
    const result = await createAddProjectCalls(deps).browse(TRUSTED, { environment: LOCAL });
    expect(result).toEqual({ ok: true, path: 'D:\\picked' });
    expect(deps.chooseFolder).toHaveBeenCalledWith(undefined);
  });

  it('maps a WSL pick through the share, and opens the dialog at the share', async () => {
    const { deps } = makeDeps({
      chooseFolder: vi.fn(async () => '\\\\wsl.localhost\\Ubuntu\\home\\me\\repo'),
    });
    const result = await createAddProjectCalls(deps).browse(TRUSTED, { environment: WSL });
    expect(deps.chooseFolder).toHaveBeenCalledWith('\\\\wsl.localhost\\Ubuntu');
    expect(result).toEqual({ ok: true, path: '/home/me/repo' });
  });

  it('refuses a WSL pick outside the share', async () => {
    const { deps } = makeDeps({ chooseFolder: async () => 'C:\\elsewhere' });
    expect(await createAddProjectCalls(deps).browse(TRUSTED, { environment: WSL })).toEqual({
      ok: false,
      code: 'refused',
      reason: 'choose a folder inside this Linux distribution',
    });
  });

  it('returns null when the dialog is cancelled', async () => {
    const { deps } = makeDeps({ chooseFolder: async () => null });
    expect(await createAddProjectCalls(deps).browse(TRUSTED, { environment: LOCAL })).toEqual({
      ok: true,
      path: null,
    });
  });

  it('refuses a WSL browse off Windows, with no dialog', async () => {
    const { deps } = makeDeps({ platform: 'linux' });
    const result = await createAddProjectCalls(deps).browse(TRUSTED, { environment: WSL });
    expect(result).toMatchObject({ ok: false, code: 'refused' });
    expect(deps.chooseFolder).not.toHaveBeenCalled();
  });

  it('gives the fixed reason when the dialog throws, and logs the error name only', async () => {
    const { deps, error } = makeDeps({
      chooseFolder: async () => {
        throw new TypeError('C:\\secret-dialog-path');
      },
    });
    const result = await createAddProjectCalls(deps).browse(TRUSTED, { environment: LOCAL });
    expect(result).toEqual({ ok: false, code: 'refused', reason: 'the action failed' });
    expect(error).toHaveBeenCalledWith(
      'add project browse: refused (refused) env=local error=TypeError',
    );
    expect(error.mock.calls.map((call) => String(call[0])).join('\n')).not.toContain('secret');
  });
});

describe('add', () => {
  it('refuses a git fail with its own detail, and stores nothing', async () => {
    const { deps, error } = makeDeps({
      runChecks: async () =>
        checksWith({ id: 'git', status: 'fail', title: 'Git', detail: 'not a git repository' }),
    });
    const calls = createAddProjectCalls(deps);
    expect(await calls.add(TRUSTED, addRequest())).toEqual({
      ok: false,
      code: 'refused',
      reason: 'not a git repository',
    });
    expect(deps.registry.addProject).not.toHaveBeenCalled();
    expect(deps.overview.invalidate).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('add project add: refused (refused) env=local');
  });

  it('refuses a git check that did not run, with the fixed reason', async () => {
    const { deps } = makeDeps({
      runChecks: async () =>
        checksWith({ id: 'git', status: 'not-checked', title: 'Git', detail: 'x' }),
    });
    expect(await createAddProjectCalls(deps).add(TRUSTED, addRequest())).toEqual({
      ok: false,
      code: 'refused',
      reason: 'the folder could not be checked',
    });
    expect(deps.registry.addProject).not.toHaveBeenCalled();
  });

  it('passes the store refusal on', async () => {
    const { deps } = makeDeps({
      registry: {
        addProject: async () => ({ ok: false, reason: STORE_REASONS.duplicate }),
      },
    });
    expect(await createAddProjectCalls(deps).add(TRUSTED, addRequest())).toEqual({
      ok: false,
      code: 'refused',
      reason: STORE_REASONS.duplicate,
    });
    expect(deps.overview.invalidate).not.toHaveBeenCalled();
  });

  it('refuses a throw with the fixed reason, and invalidates nothing', async () => {
    const { deps, error } = makeDeps({
      registry: {
        addProject: async () => {
          throw new Error(`boom ${NAME}`);
        },
      },
    });
    const result = await createAddProjectCalls(deps).add(TRUSTED, addRequest());
    expect(result).toEqual({ ok: false, code: 'refused', reason: 'the action failed' });
    expect(deps.overview.invalidate).not.toHaveBeenCalled();
    expect(error.mock.calls.map((call) => String(call[0])).join('\n')).not.toContain(NAME);
  });

  it('invalidates the new project and returns its id on success', async () => {
    const { deps, info } = makeDeps();
    const result = await createAddProjectCalls(deps).add(TRUSTED, addRequest());
    expect(result).toEqual({ ok: true, project: PROJECT_ID });
    expect(deps.overview.invalidate).toHaveBeenCalledWith(PROJECT_ID);
    expect(info).toHaveBeenCalledWith('add project add: accepted env=local');
  });

  it('reconnects an SSH environment before its check and its add', async () => {
    const { deps, reconnect } = makeDeps();
    const result = await createAddProjectCalls(deps).add(TRUSTED, addRequest(SSH));
    expect(result).toMatchObject({ ok: true });
    expect(reconnect).toHaveBeenCalledTimes(1);
  });

  it('refuses an environment that cannot be made, before any check', async () => {
    const { deps } = makeDeps({
      environmentFor: () => ({ ok: false, reason: 'the environment cannot be made' }),
    });
    expect(await createAddProjectCalls(deps).add(TRUSTED, addRequest(SSH))).toEqual({
      ok: false,
      code: 'refused',
      reason: 'the environment cannot be made',
    });
    expect(deps.runChecks).not.toHaveBeenCalled();
  });
});

describe('the log: one line per call, with no path, name or rules', () => {
  it('writes exactly one line for an accepted add, with the environment kind only', async () => {
    const { deps, info, error } = makeDeps();
    await createAddProjectCalls(deps).add(TRUSTED, addRequest(WSL));
    const all = lines(info, error);
    expect(all).toEqual(['add project add: accepted env=wsl']);
    expect(all.join('\n')).not.toContain(ROOT);
    expect(all.join('\n')).not.toContain(NAME);
    expect(all.join('\n')).not.toContain('{ticket}');
  });

  it('writes one line for each refused call, and none carries the request text', async () => {
    const { deps, info, error, consume } = makeDeps();
    const calls = createAddProjectCalls(deps);
    await calls.add(TRUSTED, { name: NAME, root: ROOT, rules: RULES });
    consume.mockReturnValueOnce(false);
    await calls.add(TRUSTED, addRequest());
    consume.mockReturnValueOnce(false);
    await calls.browse(TRUSTED, { environment: LOCAL });
    const all = lines(info, error);
    expect(all).toHaveLength(3);
    expect(all.join('\n')).not.toContain(ROOT);
    expect(all.join('\n')).not.toContain(NAME);
  });
});

describe('the wizard calls do not touch the project store', () => {
  it('a checks call never adds a project', async () => {
    const { deps } = makeDeps();
    await createAddProjectCalls(deps).checks(TRUSTED, { environment: LOCAL, root: ROOT });
    expect(deps.registry.addProject).not.toHaveBeenCalled();
    expect(deps.overview.invalidate).not.toHaveBeenCalled();
  });
});
