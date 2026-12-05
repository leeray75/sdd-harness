// The tracker's IPC handlers (p5-tracker-read, D54): src/main/tracker/calls.ts. The service is a recording fake, so
// each test can see whether a refused call reached it. The trust check is the app's own, given as a fake that says
// yes or no per sender.

import { describe, expect, it, vi } from 'vitest';
import { createTrackerCalls } from '../../src/main/tracker/calls';
import type { TrackerService } from '../../src/main/tracker/service';
import { TRACKER_TEXTS, type TrackerStatus } from '../../src/shared/tracker';

const PROJECT = '44444444-4444-4444-8444-444444444444';
const TRUSTED = { senderId: 1, frameUrl: 'app://index.html' };
const OTHER = { senderId: 2, frameUrl: 'https://example.com/' };

const STATUS: TrackerStatus = {
  connected: true,
  login: 'octo-cat',
  repo: 'acme/widgets',
  repoSource: 'origin',
  originRepo: 'acme/widgets',
};

function fakeService(): TrackerService & Record<keyof TrackerService, ReturnType<typeof vi.fn>> {
  return {
    status: vi.fn(async () => STATUS),
    tokenStored: vi.fn(() => true),
    saveToken: vi.fn(async () => ({ ok: true as const, value: { login: 'octo-cat' } })),
    removeToken: vi.fn(async () => ({ ok: true as const, value: null })),
    setRepo: vi.fn(async () => ({ ok: true as const, value: STATUS })),
    listIssues: vi.fn(async () => ({ ok: true as const, value: [] })),
    repoOf: vi.fn(async () => 'acme/widgets'),
    ticketSource: vi.fn(() => ({ read: async () => ({ ok: false as const, reason: '' }) })),
  } as unknown as TrackerService & Record<keyof TrackerService, ReturnType<typeof vi.fn>>;
}

function callsWith(service: ReturnType<typeof fakeService>, projectsChanged = vi.fn()) {
  const calls = createTrackerCalls({
    service,
    isTrustedSender: (sender) => sender.senderId === TRUSTED.senderId,
    projectsChanged,
    ticketOf: async () => null,
    openExternal: async () => undefined,
    logger: { info: vi.fn(), error: vi.fn() },
  });
  return { calls, projectsChanged };
}

const NOTHING = {
  connected: false,
  login: null,
  repo: null,
  repoSource: null,
  originRepo: null,
};

describe('a sender other than the app window', () => {
  it('gets a fixed refusal from every channel, and reaches no service call', async () => {
    const service = fakeService();
    const { calls, projectsChanged } = callsWith(service);
    expect(await calls.status(OTHER, PROJECT)).toEqual(NOTHING);
    expect(await calls.saveToken(OTHER, 'github_pat_abcdefgh')).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
    expect(await calls.removeToken(OTHER)).toEqual({ ok: false, reason: TRACKER_TEXTS.unexpected });
    expect(await calls.setRepo(OTHER, { projectId: PROJECT, repo: 'acme/widgets' })).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
    expect(await calls.listIssues(OTHER, { projectId: PROJECT })).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
    for (const method of ['status', 'saveToken', 'removeToken', 'setRepo', 'listIssues'] as const) {
      expect(service[method]).not.toHaveBeenCalled();
    }
    expect(projectsChanged).not.toHaveBeenCalled();
  });
});

describe('the app window', () => {
  it('passes a status request for a project and for none', async () => {
    const service = fakeService();
    const { calls } = callsWith(service);
    expect(await calls.status(TRUSTED, PROJECT)).toEqual(STATUS);
    expect(service.status).toHaveBeenLastCalledWith(PROJECT);
    await calls.status(TRUSTED, undefined);
    expect(service.status).toHaveBeenLastCalledWith();
  });

  it('answers nothing known, and reads nothing, for a malformed status request', async () => {
    const service = fakeService();
    const { calls } = callsWith(service);
    expect(await calls.status(TRUSTED, { projectId: PROJECT })).toEqual(NOTHING);
    expect(await calls.status(TRUSTED, 'Not A Project!')).toEqual(NOTHING);
    expect(service.status).not.toHaveBeenCalled();
  });

  it('gives the token to the service once, and returns only the login', async () => {
    const service = fakeService();
    const { calls } = callsWith(service);
    const result = await calls.saveToken(TRUSTED, 'github_pat_abcdefgh');
    expect(service.saveToken).toHaveBeenCalledWith('github_pat_abcdefgh');
    expect(result).toEqual({ ok: true, value: { login: 'octo-cat' } });
  });

  it('refuses a repository that is not a string or null, and tells the window when one is set', async () => {
    const service = fakeService();
    const { calls, projectsChanged } = callsWith(service);
    expect(await calls.setRepo(TRUSTED, { projectId: PROJECT, repo: 42 })).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.badRepoText,
    });
    expect(service.setRepo).not.toHaveBeenCalled();
    expect(projectsChanged).not.toHaveBeenCalled();

    expect((await calls.setRepo(TRUSTED, { projectId: PROJECT, repo: 'acme/widgets' })).ok).toBe(
      true,
    );
    expect(service.setRepo).toHaveBeenLastCalledWith(PROJECT, 'acme/widgets');
    expect(projectsChanged).toHaveBeenCalledTimes(1);

    await calls.setRepo(TRUSTED, { projectId: PROJECT, repo: null });
    expect(service.setRepo).toHaveBeenLastCalledWith(PROJECT, null);
  });

  it('does not tell the window when the repository change failed', async () => {
    const service = fakeService();
    service.setRepo.mockResolvedValueOnce({ ok: false, reason: TRACKER_TEXTS.badRepoText });
    const { calls, projectsChanged } = callsWith(service);
    await calls.setRepo(TRUSTED, { projectId: PROJECT, repo: 'acme/widgets' });
    expect(projectsChanged).not.toHaveBeenCalled();
  });

  it('refuses a list request with no project id in the shape', async () => {
    const service = fakeService();
    const { calls } = callsWith(service);
    for (const raw of [
      undefined,
      null,
      'x',
      { projectId: 7 },
      { projectId: '../etc' },
      { projectId: '' },
    ]) {
      expect(await calls.listIssues(TRUSTED, raw)).toEqual({
        ok: false,
        reason: TRACKER_TEXTS.unexpected,
      });
    }
    expect(service.listIssues).not.toHaveBeenCalled();
    await calls.listIssues(TRUSTED, { projectId: PROJECT });
    expect(service.listIssues).toHaveBeenCalledWith(PROJECT);
  });
});

const FEATURE = 'feat-a';
const REQUEST = { projectId: PROJECT, feature: FEATURE };

/** The open-ticket call with fakes: a ticket from the overview, a repository from the service, and a recording opener. */
function openTicketCalls(
  options: { ticket?: string | null; repo?: string | null; openError?: boolean } = {},
) {
  const service = fakeService();
  (service.repoOf as ReturnType<typeof vi.fn>).mockResolvedValue(
    options.repo === undefined ? 'acme/widgets' : options.repo,
  );
  const ticketOf = vi.fn(async () => (options.ticket === undefined ? '7' : options.ticket));
  const openExternal = vi.fn(async () => {
    if (options.openError) throw new Error('no browser');
  });
  const logger = { info: vi.fn(), error: vi.fn() };
  const calls = createTrackerCalls({
    service,
    isTrustedSender: (sender) => sender.senderId === TRUSTED.senderId,
    projectsChanged: vi.fn(),
    ticketOf,
    openExternal,
    logger,
  });
  return { calls, service, ticketOf, openExternal, logger };
}

describe('the open-ticket call (D56, AC8)', () => {
  it('refuses a sender other than the app window, with no effect', async () => {
    const { calls, service, ticketOf, openExternal, logger } = openTicketCalls();
    expect(await calls.openTicket(OTHER, REQUEST)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
    expect(ticketOf).not.toHaveBeenCalled();
    expect(service.repoOf).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith('tracker openTicket: unexpected');
  });

  it('refuses a request of the wrong shape, with no effect', async () => {
    const shapes: unknown[] = [
      undefined,
      null,
      'x',
      [],
      { projectId: PROJECT },
      { feature: FEATURE },
      { projectId: '../x', feature: FEATURE },
      { projectId: 7, feature: FEATURE },
      { projectId: PROJECT, feature: 'Bad Slug' },
      { projectId: PROJECT, feature: '../up' },
      { projectId: PROJECT, feature: FEATURE, url: 'https://example.com/' },
      { projectId: PROJECT, feature: FEATURE, extra: 1 },
    ];
    const { calls, ticketOf, openExternal } = openTicketCalls();
    for (const raw of shapes) {
      expect(await calls.openTicket(TRUSTED, raw)).toEqual({
        ok: false,
        reason: TRACKER_TEXTS.unexpected,
      });
    }
    expect(ticketOf).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('gives the no-ticket text for an unknown project or feature, and for an empty ticket', async () => {
    for (const ticket of [null, '']) {
      const { calls, openExternal } = openTicketCalls({ ticket });
      expect(await calls.openTicket(TRUSTED, REQUEST)).toEqual({
        ok: false,
        reason: TRACKER_TEXTS.noTicket,
      });
      expect(openExternal).not.toHaveBeenCalled();
    }
  });

  it('gives the no-repository text when the project has no repository', async () => {
    const { calls, openExternal } = openTicketCalls({ repo: null });
    expect(await calls.openTicket(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.noRepo,
    });
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('gives the no-ticket text for a ticket in another repository', async () => {
    const { calls, openExternal } = openTicketCalls({ ticket: 'other/gadgets#7' });
    expect(await calls.openTicket(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.noTicket,
    });
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('opens the exact issue URL once, for each accepted ticket form', async () => {
    for (const ticket of ['7', '#7', 'acme/widgets#7', 'ACME/Widgets#7']) {
      const { calls, openExternal } = openTicketCalls({ ticket });
      expect(await calls.openTicket(TRUSTED, REQUEST)).toEqual({ ok: true, value: null });
      expect(openExternal).toHaveBeenCalledTimes(1);
      expect(openExternal).toHaveBeenCalledWith('https://github.com/acme/widgets/issues/7');
    }
  });

  it('gives the unexpected text when the opener throws', async () => {
    const { calls } = openTicketCalls({ openError: true });
    expect(await calls.openTicket(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: TRACKER_TEXTS.unexpected,
    });
  });

  it('logs the outcome key only: no ticket, URL or feature', async () => {
    const { calls, logger } = openTicketCalls({ ticket: 'acme/widgets#7' });
    await calls.openTicket(TRUSTED, REQUEST);
    await calls.openTicket(TRUSTED, { projectId: PROJECT, feature: 'feat-z' });
    expect(logger.info).toHaveBeenCalledWith('tracker openTicket: ok');
    const { calls: refusing, logger: refusingLog } = openTicketCalls({ ticket: null });
    await refusing.openTicket(TRUSTED, REQUEST);
    expect(refusingLog.error).toHaveBeenCalledWith('tracker openTicket: noTicket');
    const lines = [...logger.info.mock.calls, ...logger.error.mock.calls].flat().join('\n');
    expect(lines).not.toMatch(/widgets|github|feat-|7/);
  });
});
