import { describe, expect, it, vi } from 'vitest';
import {
  createProjectsOverview,
  type ProjectsOverviewDeps,
} from '../../src/main/projects/overview';
import type { Project } from '../../src/main/projects/store';
import type { Environment } from '../../src/main/env/types';
import type { SpecFolder } from '../../src/main/workflow/spec-folders';
import { DEFAULT_RULES } from '../../src/shared/project-rules';
import { SPEC_FILES, type SpecFileName } from '../../src/shared/spec-docs';
import { type PathId, stageOf } from '../../src/shared/workflow';

// The overview source on fakes: a registry that records its listeners, a scan that records its calls, and a clock.
// The real scan is not used, so no file is read (D41). Every wait is a bounded vi.waitFor.

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-11-28T12:00:00.000Z');
const ENV = {} as Environment;

type State = 'connected' | 'unreachable';

function project(
  id: string,
  name: string,
  root: string,
  environment: Project['environment'] = { kind: 'local' },
): Project {
  return { id, name, environment, root, rules: { ...DEFAULT_RULES } };
}

/** One spec folder with the fields the source reads: its feature, node, round, mtime and SUMMARY.md. */
function folder(
  feature: string,
  node: PathId,
  options: {
    newestMtime?: number;
    round?: number | null;
    summaryMtime?: number;
    ticket?: string;
  } = {},
): SpecFolder {
  const files = Object.fromEntries(
    SPEC_FILES.map((name: SpecFileName) => [
      name,
      { state: 'absent', reason: '', mtimeMs: -1, truncated: false },
    ]),
  ) as Record<SpecFileName, { state: string; reason: string; mtimeMs: number; truncated: boolean }>;
  if (options.summaryMtime !== undefined) {
    files['SUMMARY.md'] = {
      state: 'present',
      reason: '',
      mtimeMs: options.summaryMtime,
      truncated: false,
    };
  }
  return {
    feature,
    files,
    parsed: {
      specs: { present: true, status: 'draft', ticket: options.ticket ?? '', problems: [] },
    },
    detection: { node, stage: stageOf(node), round: options.round ?? null, source: null },
    newestMtime: options.newestMtime ?? 1,
  } as unknown as SpecFolder;
}

/** A fake registry, a scan keyed by root, and the recording clock and listener. */
function fakes() {
  let projects: Project[] = [];
  const states = new Map<string, State>();
  const envs = new Map<string, Environment | null>();
  const refreshListeners = new Set<(id: string) => void>();
  const stateListeners = new Set<(event: { projectId: string; state: State }) => void>();
  const foldersByRoot = new Map<string, SpecFolder[]>();
  let nowValue = NOW;

  const registry: ProjectsOverviewDeps['registry'] = {
    projects: () => projects,
    environmentOf: (id) => envs.get(id) ?? null,
    stateOf: (id) => states.get(id) ?? null,
    onStateChange: (listener) => {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
    onSpecsRefresh: (listener) => {
      refreshListeners.add(listener);
      return () => refreshListeners.delete(listener);
    },
  };

  const scan = vi.fn(async (_env: Environment, root: string) => ({
    folders: foldersByRoot.get(root) ?? [],
  }));
  const serverName = vi.fn((id: string) => (id === SERVER_ID ? 'build-box' : null));
  const onChanged = vi.fn();

  function setProjects(next: Project[]): void {
    projects = next;
    for (const item of next) {
      if (!states.has(item.id)) states.set(item.id, 'connected');
      if (!envs.has(item.id)) envs.set(item.id, ENV);
    }
  }

  return {
    registry,
    scan,
    serverName,
    onChanged,
    foldersByRoot,
    states,
    envs,
    setProjects,
    setNow: (value: number) => {
      nowValue = value;
    },
    now: () => nowValue,
    fireRefresh: (id: string) => {
      for (const listener of [...refreshListeners]) listener(id);
    },
    fireState: (projectId: string, state: State) => {
      states.set(projectId, state);
      for (const listener of [...stateListeners]) listener({ projectId, state });
    },
  };
}

const SERVER_ID = '0b6f2c1e-8d4a-4f3b-9c2d-1a2b3c4d5e6f';

function build(f: ReturnType<typeof fakes>) {
  return createProjectsOverview({
    registry: f.registry,
    scan: f.scan,
    serverName: f.serverName,
    now: f.now,
    onChanged: f.onChanged,
  });
}

describe('list order and caching (AC4)', () => {
  it('answers in the registry order and scans each project once', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a'), project('b', 'Beta', '/b')]);
    f.foldersByRoot.set('/a', [folder('feat-a', 'planning', { newestMtime: 5 })]);
    const source = build(f);
    const first = await source.list();
    expect(first.projects.map((p) => p.id)).toEqual(['a', 'b']);
    expect(first.now).toBe(NOW);
    expect(f.scan).toHaveBeenCalledTimes(2);
    await source.list();
    expect(f.scan).toHaveBeenCalledTimes(2);
    source.close();
  });

  it('drops a cached project that is no longer listed', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a'), project('b', 'Beta', '/b')]);
    const source = build(f);
    await source.list();
    f.setProjects([project('a', 'Alpha', '/a')]);
    await source.list();
    f.setProjects([project('a', 'Alpha', '/a'), project('b', 'Beta', '/b')]);
    f.scan.mockClear();
    await source.list();
    expect(f.scan).toHaveBeenCalledTimes(1);
    expect(f.scan).toHaveBeenCalledWith(ENV, '/b');
    source.close();
  });

  it('the dev project is not removable and the SSH location shows the server name', async () => {
    const f = fakes();
    f.setProjects([
      project('dev', 'dev', '/spike'),
      project('s', 'Remote', '/srv/app', { kind: 'ssh', server: SERVER_ID }),
    ]);
    const source = build(f);
    const overview = await source.list();
    expect(overview.projects[0]).toMatchObject({ id: 'dev', removable: false, kind: 'local' });
    expect(overview.projects[1]).toMatchObject({
      id: 's',
      removable: true,
      kind: 'ssh',
      location: 'build-box:/srv/app',
    });
    source.close();
  });

  it('gives the round limit from the project rules', async () => {
    const f = fakes();
    const alpha = project('a', 'Alpha', '/a');
    alpha.rules = { ...DEFAULT_RULES, roundLimit: 1 };
    f.setProjects([alpha]);
    const overview = await build(f).list();
    expect(overview.projects[0]?.roundLimit).toBe(1);
  });

  it('fills the rules with the full set of the project rules (D47)', async () => {
    const f = fakes();
    const alpha = project('a', 'Alpha', '/a');
    alpha.rules = {
      roundLimit: 2,
      modelPolicy: 'self-hosted-only',
      commitFormat: '[{ticket}] {summary}',
    };
    f.setProjects([alpha]);
    const overview = await build(f).list();
    expect(overview.projects[0]?.rules).toEqual(alpha.rules);
  });
});

describe('recompute triggers (AC4)', () => {
  it('recomputes on a spec refresh, with one onChanged', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    const source = build(f);
    await source.list();
    expect(f.onChanged).toHaveBeenCalledTimes(1);

    f.foldersByRoot.set('/a', [folder('feat-a', 'spec-drafted', { newestMtime: 9 })]);
    f.fireRefresh('a');
    await vi.waitFor(() => expect(f.onChanged).toHaveBeenCalledTimes(2));
    const overview = await source.list();
    expect(overview.projects[0]?.open.map((item) => item.feature)).toEqual(['feat-a']);
    expect(f.onChanged).toHaveBeenCalledTimes(2);
    source.close();
  });

  it('recomputes on a state change, with one onChanged', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    const source = build(f);
    await source.list();
    f.scan.mockClear();
    f.fireState('a', 'connected');
    await vi.waitFor(() => expect(f.onChanged).toHaveBeenCalledTimes(2));
    expect(f.scan).toHaveBeenCalledTimes(1);
    source.close();
  });

  it('recomputes after invalidate, and only then', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    const source = build(f);
    await source.list();
    f.scan.mockClear();
    source.invalidate('a');
    await vi.waitFor(() => expect(f.onChanged).toHaveBeenCalledTimes(2));
    expect(f.scan).toHaveBeenCalledTimes(1);
    source.close();
  });

  it('a throwing onChanged is contained', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.onChanged.mockImplementation(() => {
      throw new Error('listener failed');
    });
    const source = build(f);
    await expect(source.list()).resolves.toMatchObject({ projects: [{ id: 'a' }] });
    source.close();
  });
});

describe('unreachable and no environment (AC4)', () => {
  it('never scans an unreachable project, and keeps its last facts', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.foldersByRoot.set('/a', [folder('feat-a', 'implementing', { newestMtime: 3, round: 1 })]);
    const source = build(f);
    expect((await source.list()).projects[0]?.open).toHaveLength(1);

    f.fireState('a', 'unreachable');
    f.scan.mockClear();
    f.foldersByRoot.set('/a', []);
    source.invalidate('a');
    await vi.waitFor(() => expect(f.onChanged).toHaveBeenCalledTimes(3));
    const overview = await source.list();
    expect(f.scan).not.toHaveBeenCalled();
    expect(overview.projects[0]).toMatchObject({
      state: 'unreachable',
      open: [{ feature: 'feat-a' }],
    });
    source.close();
  });

  it('an unreachable project never reached gives empty facts and is never scanned', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.states.set('a', 'unreachable');
    const source = build(f);
    const overview = await source.list();
    expect(f.scan).not.toHaveBeenCalled();
    expect(overview.projects[0]).toMatchObject({ state: 'unreachable', open: [], shipped: [] });
    source.close();
  });

  it('a project with no environment is never scanned', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.envs.set('a', null);
    const source = build(f);
    await source.list();
    expect(f.scan).not.toHaveBeenCalled();
    source.close();
  });
});

describe('shipped window and open facts (AC4)', () => {
  it('lists shipped features only within 7 days of now', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.foldersByRoot.set('/a', [
      folder('edge', 'closed', { summaryMtime: NOW - 7 * DAY }),
      folder('older', 'closed', { summaryMtime: NOW - 7 * DAY - 1 }),
      folder('fresh', 'closed', { summaryMtime: NOW - DAY }),
      folder('future', 'closed', { summaryMtime: NOW + 1 }),
      folder('no-summary', 'closed'),
    ]);
    const overview = await build(f).list();
    expect(overview.projects[0]?.shipped).toEqual([
      { feature: 'edge', closedAt: NOW - 7 * DAY, ticket: '' },
      { feature: 'fresh', closedAt: NOW - DAY, ticket: '' },
    ]);
  });

  it('keeps idle and closed out of open, and keeps the detected stage and round', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.foldersByRoot.set('/a', [
      folder('idle-one', 'idle'),
      folder('done-one', 'closed', { summaryMtime: NOW - DAY }),
      folder('building', 'implementing', { newestMtime: 4, round: 2 }),
    ]);
    const overview = await build(f).list();
    expect(overview.projects[0]?.open).toEqual([
      {
        feature: 'building',
        node: 'implementing',
        stage: stageOf('implementing'),
        round: 2,
        newestMtime: 4,
        ticket: '',
      },
    ]);
  });

  it('a scan that throws keeps the previous facts', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.foldersByRoot.set('/a', [folder('feat-a', 'spec-drafted', { newestMtime: 2 })]);
    const source = build(f);
    await source.list();
    f.scan.mockRejectedValueOnce(new Error('disk went away'));
    source.invalidate('a');
    await vi.waitFor(() => expect(f.onChanged).toHaveBeenCalledTimes(2));
    const overview = await source.list();
    expect(overview.projects[0]?.open.map((item) => item.feature)).toEqual(['feat-a']);
    source.close();
  });

  it('list never rejects: a failing first scan answers with empty facts', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.scan.mockRejectedValueOnce(new Error('boom'));
    const source = build(f);
    const overview = await source.list();
    expect(overview.projects[0]).toMatchObject({ open: [], shipped: [], history: [] });
    source.close();
  });
});

describe('history (p5-workspace-shell, Design §4)', () => {
  it('lists every closed folder with SUMMARY.md, older than 7 days included, and leaves out one without', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.foldersByRoot.set('/a', [
      folder('old', 'closed', { summaryMtime: NOW - 30 * DAY }),
      folder('fresh', 'closed', { summaryMtime: NOW - DAY }),
      folder('no-summary', 'closed'),
      folder('open-one', 'spec-drafted', { newestMtime: 2 }),
    ]);
    const overview = await build(f).list();
    expect(overview.projects[0]?.history).toEqual([
      { feature: 'old', closedAt: NOW - 30 * DAY, ticket: '' },
      { feature: 'fresh', closedAt: NOW - DAY, ticket: '' },
    ]);
    expect(overview.projects[0]?.shipped).toEqual([
      { feature: 'fresh', closedAt: NOW - DAY, ticket: '' },
    ]);
  });

  it('an unreachable project keeps its last history', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.foldersByRoot.set('/a', [folder('old', 'closed', { summaryMtime: NOW - 30 * DAY })]);
    const source = build(f);
    await source.list();
    f.fireState('a', 'unreachable');
    await vi.waitFor(() => expect(f.onChanged).toHaveBeenCalledTimes(2));
    const overview = await source.list();
    expect(overview.projects[0]).toMatchObject({
      state: 'unreachable',
      history: [{ feature: 'old', closedAt: NOW - 30 * DAY, ticket: '' }],
    });
    source.close();
  });
});

describe('merged recompute (AC4)', () => {
  it('merges the requests that arrive during a run into one follow-up', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    f.scan.mockImplementationOnce(async () => {
      await gate;
      return { folders: [] };
    });
    const source = build(f);
    const pending = source.list();
    source.invalidate('a');
    source.invalidate('a');
    source.invalidate('a');
    release();
    await pending;
    await vi.waitFor(() => expect(f.onChanged).toHaveBeenCalledTimes(2));
    expect(f.scan).toHaveBeenCalledTimes(2);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(f.scan).toHaveBeenCalledTimes(2);
    expect(f.onChanged).toHaveBeenCalledTimes(2);
    source.close();
  });
});

describe('the ticket of an open or shipped feature (p6-stepper-and-header, AC6)', () => {
  it('carries the cleaned SPECS.md ticket on open and shipped features, and "" when it is absent', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    f.foldersByRoot.set('/a', [
      folder('open-one', 'spec-drafted', { ticket: '  7\u0007 ' }),
      folder('open-two', 'planning'),
      folder('done-one', 'closed', { summaryMtime: NOW - DAY, ticket: '#12' }),
    ]);
    const source = build(f);
    const listed = await source.list();
    const [alpha] = listed.projects;
    expect(alpha?.open.map((item) => [item.feature, item.ticket])).toEqual([
      ['open-one', '7'],
      ['open-two', ''],
    ]);
    expect(alpha?.shipped).toEqual([{ feature: 'done-one', closedAt: NOW - DAY, ticket: '#12' }]);
    expect(alpha?.history).toEqual([{ feature: 'done-one', closedAt: NOW - DAY, ticket: '#12' }]);
    source.close();
  });
});

describe('close (AC4)', () => {
  it('makes no onChanged after close, even for a run that was in progress', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    f.scan.mockImplementationOnce(async () => {
      await gate;
      return { folders: [] };
    });
    const source = build(f);
    const pending = source.list();
    source.close();
    release();
    await pending;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(f.onChanged).not.toHaveBeenCalled();
  });

  it('starts no recompute after close', async () => {
    const f = fakes();
    f.setProjects([project('a', 'Alpha', '/a')]);
    const source = build(f);
    source.close();
    source.invalidate('a');
    f.fireRefresh('a');
    f.fireState('a', 'connected');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(f.scan).not.toHaveBeenCalled();
    expect(f.onChanged).not.toHaveBeenCalled();
  });
});
