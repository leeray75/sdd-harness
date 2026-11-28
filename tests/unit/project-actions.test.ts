import { describe, expect, it, vi } from 'vitest';
import { createProjectActions, type ProjectActionsDeps } from '../../src/main/projects/actions';
import type { HumanActionSender } from '../../src/main/human/channel';
import type { GestureTracker } from '../../src/main/human/gesture';
import type { Logger } from '../../src/main/log';
import type { ProjectsOverviewSource } from '../../src/main/projects/overview';
import type { ProjectRegistry } from '../../src/main/projects/registry';
import type { ProjectsOverview } from '../../src/shared/project-overview';

// The project action channel on fakes (AC5). The registry, the overview, the logger, the sender check and the gesture
// tracker are all recorded, so the order of the checks and the calls are visible.

const PROJECT = '0b6f2c1e-8d4a-4f3b-9c2d-1a2b3c4d5e6f';
const SECRET_NAME = 'Secret Client Name';
const SENDER: HumanActionSender = { senderId: 1, frameUrl: 'app://page' };
const OVERVIEW: ProjectsOverview = { projects: [], now: 1 };

interface Harness {
  handle: ReturnType<typeof createProjectActions>['handle'];
  list: ReturnType<typeof createProjectActions>['list'];
  consume: ReturnType<typeof vi.fn<() => boolean>>;
  trusted: ReturnType<typeof vi.fn<(sender: HumanActionSender) => boolean>>;
  registry: {
    renameProject: ReturnType<typeof vi.fn>;
    removeProject: ReturnType<typeof vi.fn>;
    reconnect: ReturnType<typeof vi.fn>;
  };
  overview: { list: ReturnType<typeof vi.fn>; invalidate: ReturnType<typeof vi.fn> };
  logger: { info: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
}

function harness(): Harness {
  const consume = vi.fn<() => boolean>(() => true);
  const trusted = vi.fn<(sender: HumanActionSender) => boolean>(() => true);
  const registry = {
    renameProject: vi.fn(async () => ({ ok: true as const, project: {} as never })),
    removeProject: vi.fn(async () => ({ ok: true as const, project: {} as never })),
    reconnect: vi.fn(async () => ({ ok: true as const })),
  };
  const overview = {
    list: vi.fn(async () => OVERVIEW),
    invalidate: vi.fn(),
  };
  const logger = { info: vi.fn(), error: vi.fn() };
  const deps: ProjectActionsDeps = {
    isTrustedSender: trusted,
    tracker: { consume } as unknown as GestureTracker,
    logger: logger as unknown as Logger,
    registry: registry as unknown as Pick<
      ProjectRegistry,
      'renameProject' | 'removeProject' | 'reconnect'
    >,
    overview: overview as unknown as Pick<ProjectsOverviewSource, 'list' | 'invalidate'>,
  };
  const actions = createProjectActions(deps);
  return { ...actions, consume, trusted, registry, overview, logger };
}

/** Every line written to the log, in order. */
function lines(h: Harness): string[] {
  return [...h.logger.info.mock.calls, ...h.logger.error.mock.calls].map((call) => String(call[0]));
}

describe('the order of the checks (AC5)', () => {
  it('refuses an untrusted sender first, without reading the request or the gesture', async () => {
    const h = harness();
    h.trusted.mockReturnValue(false);
    const result = await h.handle(SENDER, { action: 'remove', project: PROJECT });
    expect(result).toEqual({
      ok: false,
      code: 'untrusted-sender',
      reason: 'the call did not come from the app window',
    });
    expect(h.consume).not.toHaveBeenCalled();
    expect(h.registry.removeProject).not.toHaveBeenCalled();
    expect(lines(h)).toEqual(['project action invalid: refused (untrusted-sender)']);
  });

  it('refuses an invalid request before the gesture, and does not consume it', async () => {
    const h = harness();
    const result = await h.handle(SENDER, { action: 'remove', project: 'not-a-project' });
    expect(result).toEqual({
      ok: false,
      code: 'invalid',
      reason: 'project must be dev or a project id',
    });
    expect(h.consume).not.toHaveBeenCalled();
    expect(h.registry.removeProject).not.toHaveBeenCalled();
    expect(lines(h)).toEqual(['project action invalid: refused (invalid)']);
  });

  it('refuses a request with no gesture, with the project in its log line', async () => {
    const h = harness();
    h.consume.mockReturnValue(false);
    const result = await h.handle(SENDER, { action: 'reconnect', project: 'dev' });
    expect(result).toEqual({
      ok: false,
      code: 'no-gesture',
      reason: 'no user gesture in the app window just before the call',
    });
    expect(h.registry.reconnect).not.toHaveBeenCalled();
    expect(lines(h)).toEqual(['project action reconnect: refused (no-gesture) project=dev']);
  });
});

describe('each action calls its registry method (AC5)', () => {
  it('rename passes the project and the name to renameProject', async () => {
    const h = harness();
    expect(await h.handle(SENDER, { action: 'rename', project: PROJECT, name: 'New' })).toEqual({
      ok: true,
    });
    expect(h.registry.renameProject).toHaveBeenCalledWith(PROJECT, 'New');
  });

  it('remove passes the project to removeProject', async () => {
    const h = harness();
    expect(await h.handle(SENDER, { action: 'remove', project: PROJECT })).toEqual({ ok: true });
    expect(h.registry.removeProject).toHaveBeenCalledWith(PROJECT);
  });

  it('reconnect passes the project to reconnect and returns its success', async () => {
    const h = harness();
    expect(await h.handle(SENDER, { action: 'reconnect', project: PROJECT })).toEqual({ ok: true });
    expect(h.registry.reconnect).toHaveBeenCalledWith(PROJECT);
  });

  it('invalidates the project only after success', async () => {
    const h = harness();
    await h.handle(SENDER, { action: 'reconnect', project: PROJECT });
    expect(h.overview.invalidate).toHaveBeenCalledWith(PROJECT);
  });
});

describe('refusals and a throw (AC5)', () => {
  it('gives the registry or store reason for a refused rename, and does not invalidate', async () => {
    const h = harness();
    h.registry.renameProject.mockResolvedValueOnce({
      ok: false,
      reason: 'the name must be 1 to 80 characters with no line break',
    });
    const result = await h.handle(SENDER, { action: 'rename', project: PROJECT, name: '   ' });
    expect(result).toEqual({
      ok: false,
      code: 'refused',
      reason: 'the name must be 1 to 80 characters with no line break',
    });
    expect(h.overview.invalidate).not.toHaveBeenCalled();
  });

  it('gives the reconnect reason when it is refused, and does not invalidate', async () => {
    const h = harness();
    h.registry.reconnect.mockResolvedValueOnce({ ok: false, reason: 'the share is not reachable' });
    expect(await h.handle(SENDER, { action: 'reconnect', project: PROJECT })).toEqual({
      ok: false,
      code: 'refused',
      reason: 'the share is not reachable',
    });
    expect(h.overview.invalidate).not.toHaveBeenCalled();
  });

  it('a throw is refused with the fixed reason, logged by its error name, and not invalidated', async () => {
    const h = harness();
    h.registry.removeProject.mockRejectedValueOnce(new TypeError('disk at /home/secret-path'));
    const result = await h.handle(SENDER, { action: 'remove', project: PROJECT });
    expect(result).toEqual({ ok: false, code: 'refused', reason: 'the action failed' });
    expect(h.overview.invalidate).not.toHaveBeenCalled();
    expect(lines(h)).toEqual([
      `project action remove: refused (refused) project=${PROJECT} error=TypeError`,
    ]);
  });
});

describe('the log line (AC5)', () => {
  it('writes exactly one line for an accepted call, with the action and the project', async () => {
    const h = harness();
    await h.handle(SENDER, { action: 'reconnect', project: PROJECT });
    expect(lines(h)).toEqual([`project action reconnect: accepted project=${PROJECT}`]);
    expect(h.logger.info).toHaveBeenCalledTimes(1);
    expect(h.logger.error).not.toHaveBeenCalled();
  });

  it('writes exactly one error line for a refused call', async () => {
    const h = harness();
    h.registry.renameProject.mockResolvedValueOnce({
      ok: false,
      reason: 'no project with this id',
    });
    await h.handle(SENDER, { action: 'rename', project: PROJECT, name: 'x' });
    expect(lines(h)).toEqual([`project action rename: refused (refused) project=${PROJECT}`]);
    expect(h.logger.error).toHaveBeenCalledTimes(1);
  });

  it('never writes the project name into a log line', async () => {
    const h = harness();
    h.registry.renameProject.mockResolvedValueOnce({ ok: true, project: {} as never });
    await h.handle(SENDER, { action: 'rename', project: PROJECT, name: SECRET_NAME });
    h.registry.removeProject.mockRejectedValueOnce(new Error(SECRET_NAME));
    await h.handle(SENDER, { action: 'remove', project: PROJECT });
    await h.handle(SENDER, { action: 'rename', project: PROJECT, name: 'x'.repeat(201) });
    for (const line of lines(h)) {
      expect(line).not.toContain(SECRET_NAME);
    }
    expect(lines(h)).toHaveLength(3);
  });
});

describe('list (AC5)', () => {
  it('rejects an untrusted sender with the fixed error', async () => {
    const h = harness();
    h.trusted.mockReturnValue(false);
    await expect(h.list(SENDER)).rejects.toThrow('the call did not come from the app window');
    expect(h.overview.list).not.toHaveBeenCalled();
  });

  it('answers a trusted sender with the overview', async () => {
    const h = harness();
    await expect(h.list(SENDER)).resolves.toBe(OVERVIEW);
  });
});
