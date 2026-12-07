import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import {
  createNextFeatureCalls,
  type NextFeatureCallsDeps,
} from '../../src/main/workflow/next-feature-calls';
import { readShipState } from '../../src/main/workflow/ship';
import type { HumanActionSender } from '../../src/main/human/channel';
import { NEXT_FEATURE_TEXTS } from '../../src/shared/next-feature';
import { READ_ONLY_TEXT } from '../../src/shared/workspace-sidebar';

// The carry-summary and open-pull-request calls (p6-next-feature-and-walk, D61): the sender, the exact request, the
// project, the feature's own facts, and the fixed refusals. readShipState is mocked, since the temp folder is no git
// repository; the closed feature's files are real.

vi.mock('../../src/main/workflow/ship', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/main/workflow/ship')>()),
  readShipState: vi.fn(),
}));

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const FEATURE = 'p6-demo';
const TRUSTED: HumanActionSender = { senderId: 1, frameUrl: 'app://main' };
const OTHER: HumanActionSender = { senderId: 9, frameUrl: 'https://example.invalid/' };
const REQUEST = { project: PROJECT, feature: FEATURE };
const SUMMARY = [
  '# Summary Report: p6-demo',
  'Outcome: Clean',
  '',
  '## Acceptance criteria',
  '| AC | Result | Evidence |',
  '| --- | --- | --- |',
  '| AC1 | pass | ok |',
  '',
  '## Open issues',
  '- none',
  '',
].join('\n');
const SPEC = '---\nstatus: approved\n---\n\n## Goals\n\n- **G1:** Ship a small thing.\n';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sdd-next-feature-'));
  vi.mocked(readShipState).mockReset();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function writeFeature(files: Record<string, string>): Promise<void> {
  for (const [name, text] of Object.entries(files)) {
    const path = join(root, 'docs', 'specs', FEATURE, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  }
}

function callsWith(overrides: Partial<NextFeatureCallsDeps> = {}) {
  const openExternal = vi.fn(async () => undefined);
  const logger = { info: vi.fn(), error: vi.fn() };
  const calls = createNextFeatureCalls({
    isTrustedSender: (sender) => sender.senderId === 1,
    stateOf: () => 'connected',
    environmentOf: () => localEnvironment(),
    rootOf: () => root,
    approvalOf: async () => 'none',
    repoOf: async () => 'owner/repo',
    openExternal,
    logger,
    ...overrides,
  });
  return { calls, openExternal, logger };
}

describe('the carry-summary call (AC1)', () => {
  it('refuses a sender that is not the app window, a request with an extra key, and an unknown project', async () => {
    await writeFeature({ 'SUMMARY.md': SUMMARY, 'SPECS.md': SPEC });
    const { calls } = callsWith({ stateOf: () => null });
    expect(await calls.carrySummary(OTHER, REQUEST)).toEqual({
      ok: false,
      reason: NEXT_FEATURE_TEXTS.reasons.request,
    });
    expect(
      await calls.carrySummary(TRUSTED, { ...REQUEST, summary: 'typed by the renderer' }),
    ).toEqual({
      ok: false,
      reason: NEXT_FEATURE_TEXTS.reasons.request,
    });
    expect(await calls.carrySummary(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: NEXT_FEATURE_TEXTS.reasons.request,
    });
  });

  it('refuses a project that is not connected with the shared read-only text', async () => {
    const { calls } = callsWith({ stateOf: () => 'unreachable' });
    expect(await calls.carrySummary(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: READ_ONLY_TEXT,
    });
  });

  it('refuses a feature that is not closed', async () => {
    await writeFeature({ 'SPECS.md': SPEC });
    const { calls } = callsWith();
    expect(await calls.carrySummary(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: NEXT_FEATURE_TEXTS.reasons.notClosed,
    });
  });

  it('gives the carried text of a closed feature, built by main from its files', async () => {
    await writeFeature({ 'SUMMARY.md': SUMMARY, 'SPECS.md': SPEC });
    vi.mocked(readShipState).mockResolvedValue({
      approved: true,
      pushed: true,
      commit: '0123456789abcdef0123456789abcdef01234567',
      branch: 'feature/p6-demo',
      proposedMessage: null,
    });
    const { calls } = callsWith();
    const result = await calls.carrySummary(TRUSTED, REQUEST);
    expect(result).toEqual({
      ok: true,
      value: {
        feature: FEATURE,
        summary: [
          'p6-demo shipped.',
          'Goal: Ship a small thing.',
          'Commit 0123456 on feature/p6-demo.',
          'Acceptance criteria: 1 of 1 pass.',
        ].join('\n'),
      },
    });
  });
});

describe('the open-pull-request call (AC3)', () => {
  it('refuses a sender that is not the app window, and a request with the wrong keys', async () => {
    const { calls, openExternal } = callsWith();
    expect(await calls.openPullRequest(OTHER, REQUEST)).toEqual({
      ok: false,
      reason: NEXT_FEATURE_TEXTS.reasons.request,
    });
    expect(await calls.openPullRequest(TRUSTED, { projectId: PROJECT, feature: FEATURE })).toEqual({
      ok: false,
      reason: NEXT_FEATURE_TEXTS.reasons.request,
    });
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('refuses a read-only project with the shared text', async () => {
    const { calls, openExternal } = callsWith({ stateOf: () => 'unreachable' });
    expect(await calls.openPullRequest(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: READ_ONLY_TEXT,
    });
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('refuses a branch that is not pushed, or has no branch, without naming either', async () => {
    const { calls, openExternal } = callsWith();
    vi.mocked(readShipState).mockResolvedValueOnce({
      approved: true,
      pushed: false,
      commit: null,
      branch: 'feature/secret-branch',
      proposedMessage: null,
    });
    expect(await calls.openPullRequest(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: 'The branch has not been pushed yet',
    });
    vi.mocked(readShipState).mockResolvedValueOnce({
      approved: true,
      pushed: true,
      commit: null,
      branch: null,
      proposedMessage: null,
    });
    expect(await calls.openPullRequest(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: 'The branch has not been pushed yet',
    });
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('refuses a project with no GitHub repository', async () => {
    const { calls, openExternal } = callsWith({ repoOf: async () => null });
    vi.mocked(readShipState).mockResolvedValueOnce({
      approved: true,
      pushed: true,
      commit: null,
      branch: 'feature/p6-demo',
      proposedMessage: null,
    });
    expect(await calls.openPullRequest(TRUSTED, REQUEST)).toEqual({
      ok: false,
      reason: 'This project has no GitHub repository',
    });
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('opens the page of the pushed branch once, with its segments encoded', async () => {
    const { calls, openExternal } = callsWith();
    vi.mocked(readShipState).mockResolvedValueOnce({
      approved: true,
      pushed: true,
      commit: null,
      branch: 'feature/p6 demo',
      proposedMessage: null,
    });
    expect(await calls.openPullRequest(TRUSTED, REQUEST)).toEqual({ ok: true });
    expect(openExternal).toHaveBeenCalledTimes(1);
    expect(openExternal).toHaveBeenCalledWith(
      'https://github.com/owner/repo/pull/new/feature/p6%20demo',
    );
  });
});
