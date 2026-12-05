import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import type { Environment } from '../../src/main/env/types';
import type { Project } from '../../src/main/projects/store';
import type { GithubClient } from '../../src/main/tracker/github';
import { createTrackerService } from '../../src/main/tracker/service';
import type { IssueListItem } from '../../src/shared/tracker';
import { DEFAULT_RULES } from '../../src/shared/project-rules';

// The tracker list hides issues that already have a spec (p5-new-feature-flow, D55, Design §6). The GitHub client is a
// fake with three issues; the project's folder is a temp folder read by the real local environment.

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const TOKEN = 'github_pat_FilterToken0123456789';

let root: string;
let lines: string[];

const ISSUES: IssueListItem[] = [
  { number: 7, title: 'Login', labels: [], updatedAt: '2026-12-01T00:00:00Z' },
  { number: 8, title: 'Search', labels: [], updatedAt: '2026-12-02T00:00:00Z' },
  { number: 9, title: 'Export', labels: [], updatedAt: '2026-12-03T00:00:00Z' },
];

function project(): Project {
  return {
    id: PROJECT_ID,
    name: 'Widgets',
    environment: { kind: 'local' },
    root,
    rules: DEFAULT_RULES,
    tracker: { repo: 'Acme/Widget' },
  };
}

/** The fake GitHub client: a login and the list above. */
function fakeClient(): GithubClient {
  return {
    user: async () => ({ ok: true as const, value: 'me' }),
    listAssigned: async () => ({ ok: true as const, value: ISSUES }),
    issue: async () => ({ ok: false as const, reason: 'unexpected' }),
  } as unknown as GithubClient;
}

function serviceWith(envFor: (id: string) => Environment | null) {
  return createTrackerService({
    secrets: {
      read: () => TOKEN,
      save: () => undefined,
      delete: () => false,
      listNames: () => [],
    } as never,
    client: fakeClient(),
    projects: {
      get: (id) => (id === PROJECT_ID ? project() : null),
      setTrackerRepo: async () => ({ ok: false, reason: 'unused' }),
    },
    envFor,
    logger: {
      info: (message) => lines.push(message),
      error: (message) => lines.push(message),
    },
  });
}

async function writeSpec(feature: string, ticket: string): Promise<void> {
  const folder = join(root, 'docs', 'specs', feature);
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(
    join(folder, 'SPECS.md'),
    `---\nstatus: draft\nticket: ${ticket}\n---\n\n# ${feature}\n`,
    'utf8',
  );
}

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'sdd-tracker-filter-'));
  lines = [];
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('listIssues hides the issues that have a spec', () => {
  it('drops the issues named by a SPECS.md ticket of the project repository, in any of its forms', async () => {
    await writeSpec('login', '#7');
    await writeSpec('export', 'acme/widget#9');
    await writeSpec('other', 'other/repo#8');
    const service = serviceWith(() => localEnvironment());
    const listed = await service.listIssues(PROJECT_ID);
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.value.map((issue) => issue.number)).toEqual([8]);
    expect(lines.join('\n')).not.toContain('login');
  });

  it('returns every issue when no SPECS.md names one', async () => {
    const service = serviceWith(() => localEnvironment());
    const listed = await service.listIssues(PROJECT_ID);
    if (!listed.ok) throw new Error('the list should be read');
    expect(listed.value.map((issue) => issue.number)).toEqual([7, 8, 9]);
  });

  it('returns the list unfiltered, and logs the failure without a path, when the scan cannot run', async () => {
    await writeSpec('login', '#7');
    const service = serviceWith(() => null);
    const listed = await service.listIssues(PROJECT_ID);
    if (!listed.ok) throw new Error('the list should be read');
    expect(listed.value.map((issue) => issue.number)).toEqual([7, 8, 9]);
    expect(lines).toContain(
      'tracker: the spec folders could not be read, so the list is not filtered',
    );
    expect(lines.join('\n')).not.toContain(root);
  });
});
