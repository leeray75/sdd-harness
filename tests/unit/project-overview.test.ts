import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES } from '../../src/shared/project-rules';
import { NODE_IDS, type PathId } from '../../src/shared/workflow';
import {
  cardFeature,
  cardView,
  filterCounts,
  filterProjects,
  isDecision,
  LATER_REASON,
  locationOf,
  MAX_ACTION_NAME_LENGTH,
  needsYou,
  type OpenFeature,
  parseProjectActionRequest,
  type ProjectOverview,
  type ProjectsOverview,
  running,
  shippedThisWeek,
  stageAriaLabel,
  stageSegments,
} from '../../src/shared/project-overview';
import { stageLabel, stageOf } from '../../src/shared/workflow';

const PROJECT_ID = '0b6f2c1e-8d4a-4f3b-9c2d-1a2b3c4d5e6f';
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-11-28T12:00:00.000Z');

function feature(
  slug: string,
  node: PathId,
  newestMtime: number,
  round: number | null = null,
): OpenFeature {
  return { feature: slug, node, stage: stageOf(node), round, newestMtime, ticket: '' };
}

function project(overrides: Partial<ProjectOverview> = {}): ProjectOverview {
  return {
    id: PROJECT_ID,
    name: 'Alpha',
    kind: 'local',
    location: '/repos/alpha',
    state: 'connected',
    removable: true,
    roundLimit: 3,
    rules: { ...DEFAULT_RULES },
    open: [],
    shipped: [],
    history: [],
    ...overrides,
  };
}

function overview(...projects: ProjectOverview[]): ProjectsOverview {
  return { projects, now: NOW };
}

/** The node ids that must never show in a derived text (hyphenated ones, and words that would be ambiguous). */
const FORBIDDEN_IN_TEXT = [...NODE_IDS.filter((id) => id.includes('-')), 'implementing', 'idle'];

describe('cardView: every row of the table (Design §1)', () => {
  it.each([
    ['spec-drafted', 'Spec', 'a-feature · spec needs you', 'Approve spec', 'decision'],
    [
      'spec-changed',
      'Spec',
      'a-feature · spec changed since approval',
      'Approve spec again',
      'decision',
    ],
    ['paused', 'Build, paused', 'a-feature · build paused, spec problem', 'Decide', 'decision'],
    ['build-done', 'Review', 'a-feature · result ready for review', 'Review result', 'decision'],
    [
      'spec-approved',
      'Build',
      'a-feature · spec approved, build not started',
      'Start build',
      'normal',
    ],
  ] as const)('%s shows its stage, text and action', (node, label, text, action, tone) => {
    const view = cardView(project({ open: [feature('a-feature', node, 5)] }));
    expect(stageLabel(view.stage)).toBe(label);
    expect(view.stateText).toBe(text);
    expect(view.action).toEqual({
      label: action,
      tone,
      enabled: false,
      reason: LATER_REASON,
      target: { kind: 'later' },
    });
  });

  it.each(['planning', 'plan-approved'] as const)(
    '%s enables Continue planning, which opens the Workspace on the feature (Design §8)',
    (node) => {
      const view = cardView(project({ open: [feature('a-feature', node, 5)] }));
      expect(stageLabel(view.stage)).toBe('Plan');
      expect(view.stateText).toBe('a-feature · planning');
      expect(view.action).toEqual({
        label: 'Continue planning',
        tone: 'normal',
        enabled: true,
        reason: '',
        target: { kind: 'workspace', feature: 'a-feature' },
      });
    },
  );

  it.each([
    ['implementing', 2, 'a-feature · round 2 of 3', 'Watch build'],
    ['reviewing', 1, 'a-feature · round 1 of 3', 'Watch build'],
    ['implementing', null, 'a-feature · building', 'Watch build'],
  ] as const)('%s with round %s reads %s', (node, round, text, action) => {
    const view = cardView(project({ open: [feature('a-feature', node, 5, round)] }));
    expect(view.stage).toEqual({ stage: 'build', paused: false });
    expect(view.stateText).toBe(text);
    expect(view.action).toEqual({
      label: action,
      tone: 'normal',
      enabled: false,
      reason: LATER_REASON,
      target: { kind: 'later' },
    });
  });

  it('shows the project round limit in the round text', () => {
    const view = cardView(
      project({ roundLimit: 1, open: [feature('a-feature', 'implementing', 5, 1)] }),
    );
    expect(view.stateText).toBe('a-feature · round 1 of 1');
  });

  it('with no open feature shows Start, Nothing in progress and an enabled New feature (Design §8)', () => {
    const view = cardView(project());
    expect(view.stage).toEqual({ stage: 'start', paused: false });
    expect(view.stateText).toBe('Nothing in progress');
    expect(view.action).toEqual({
      label: 'New feature',
      tone: 'normal',
      enabled: true,
      reason: '',
      target: { kind: 'workspace', feature: null },
    });
  });

  it('an unreachable project shows the unreachable text with an enabled Reconnect, and no feature gives Start', () => {
    const view = cardView(project({ state: 'unreachable' }));
    expect(view.stage).toEqual({ stage: 'start', paused: false });
    expect(view.stateText).toBe("Can't reach the folder");
    expect(view.action).toEqual({
      label: 'Reconnect',
      tone: 'normal',
      enabled: true,
      reason: '',
      target: { kind: 'reconnect' },
    });
  });

  it('an unreachable project takes the stage of its card feature', () => {
    const view = cardView(
      project({ state: 'unreachable', open: [feature('a-feature', 'paused', 5)] }),
    );
    expect(view.stage).toEqual({ stage: 'build', paused: true });
    expect(view.action.label).toBe('Reconnect');
  });
});

describe('cardFeature precedence (Design §1)', () => {
  it('prefers the decision feature with the newest newestMtime over a newer running one', () => {
    const picked = cardFeature(
      project({
        open: [
          feature('old-decision', 'spec-drafted', 10),
          feature('new-decision', 'build-done', 20),
          feature('running', 'implementing', 99, 1),
        ],
      }),
    );
    expect(picked?.feature).toBe('new-decision');
  });

  it('otherwise takes the newest open feature', () => {
    const picked = cardFeature(
      project({
        open: [feature('older', 'implementing', 10, 1), feature('newer', 'planning', 30)],
      }),
    );
    expect(picked?.feature).toBe('newer');
  });

  it('is null with no open feature', () => {
    expect(cardFeature(project())).toBeNull();
  });

  it('isDecision is true for the four decision nodes only', () => {
    for (const node of ['spec-drafted', 'spec-changed', 'paused', 'build-done'] as const) {
      expect(isDecision(node)).toBe(true);
    }
    for (const node of [
      'idle',
      'planning',
      'plan-approved',
      'spec-approved',
      'implementing',
      'reviewing',
      'closed',
    ] as const) {
      expect(isDecision(node)).toBe(false);
    }
  });
});

describe('needsYou (Design §1, AC8)', () => {
  it('lists one item per open decision of each connected project, newest first', () => {
    const items = needsYou(
      overview(
        project({
          id: 'a',
          name: 'Alpha',
          open: [feature('feat-a', 'spec-drafted', 10), feature('feat-b', 'build-done', 30)],
        }),
        project({
          id: 'b',
          name: 'Beta',
          open: [feature('feat-c', 'spec-changed', 20), feature('feat-d', 'paused', 5)],
        }),
      ),
    );
    expect(items).toEqual([
      {
        projectId: 'a',
        title: 'Alpha · feat-b',
        line: 'Review the result',
        actionLabel: 'Review result',
      },
      {
        projectId: 'b',
        title: 'Beta · feat-c',
        line: 'The spec changed since it was approved',
        actionLabel: 'Approve spec again',
      },
      {
        projectId: 'a',
        title: 'Alpha · feat-a',
        line: 'Approve the spec',
        actionLabel: 'Approve spec',
      },
      {
        projectId: 'b',
        title: 'Beta · feat-d',
        line: 'Build paused for a spec problem',
        actionLabel: 'Decide',
      },
    ]);
  });

  it('adds nothing for an unreachable project', () => {
    const items = needsYou(
      overview(
        project({
          state: 'unreachable',
          open: [feature('feat-a', 'spec-drafted', 10)],
        }),
      ),
    );
    expect(items).toEqual([]);
  });

  it('keeps the registry order on a tie in newestMtime', () => {
    const items = needsYou(
      overview(
        project({ id: 'a', name: 'Alpha', open: [feature('first', 'spec-drafted', 10)] }),
        project({ id: 'b', name: 'Beta', open: [feature('second', 'spec-drafted', 10)] }),
      ),
    );
    expect(items.map((item) => item.title)).toEqual(['Alpha · first', 'Beta · second']);
  });
});

describe('running (Design §1, AC8)', () => {
  it('lists each implementing or reviewing feature of a connected project, newest first, with its round line', () => {
    const items = running(
      overview(
        project({
          name: 'Alpha',
          roundLimit: 2,
          open: [
            feature('impl', 'implementing', 10, 1),
            feature('rev', 'reviewing', 30, 2),
            feature('idle-build', 'implementing', 20, null),
            feature('decision', 'spec-drafted', 40),
          ],
        }),
      ),
    );
    expect(items).toEqual([
      { title: 'Alpha · rev', line: 'Review round 2 of 2' },
      { title: 'Alpha · idle-build', line: 'Building' },
      { title: 'Alpha · impl', line: 'Build round 1 of 2' },
    ]);
  });

  it('says Reviewing for a reviewing feature with no round', () => {
    const items = running(overview(project({ open: [feature('rev', 'reviewing', 5, null)] })));
    expect(items).toEqual([{ title: 'Alpha · rev', line: 'Reviewing' }]);
  });

  it('excludes an unreachable project', () => {
    const items = running(
      overview(project({ state: 'unreachable', open: [feature('impl', 'implementing', 5, 1)] })),
    );
    expect(items).toEqual([]);
  });
});

describe('shippedThisWeek (Design §1)', () => {
  it('lists every shipped feature of every project, newest closedAt first', () => {
    const items = shippedThisWeek(
      overview(
        project({
          name: 'Alpha',
          shipped: [
            { feature: 'a-one', closedAt: NOW - 2 * DAY, ticket: '' },
            { feature: 'a-two', closedAt: NOW - DAY, ticket: '' },
          ],
        }),
        project({
          id: 'b',
          name: 'Beta',
          shipped: [{ feature: 'b-one', closedAt: NOW - 3 * DAY, ticket: '' }],
        }),
      ),
    );
    expect(items).toEqual([
      { title: 'a-two', projectName: 'Alpha', closedAt: NOW - DAY },
      { title: 'a-one', projectName: 'Alpha', closedAt: NOW - 2 * DAY },
      { title: 'b-one', projectName: 'Beta', closedAt: NOW - 3 * DAY },
    ]);
  });

  it('includes the cached shipped features of an unreachable project', () => {
    const items = shippedThisWeek(
      overview(
        project({
          state: 'unreachable',
          name: 'Gone',
          shipped: [{ feature: 'kept', closedAt: NOW - DAY, ticket: '' }],
        }),
      ),
    );
    expect(items).toEqual([{ title: 'kept', projectName: 'Gone', closedAt: NOW - DAY }]);
  });
});

describe('stage bar (Design §1, AC9)', () => {
  it('gives six segments: done before the current stage, the current one current', () => {
    expect(stageSegments({ stage: 'spec', paused: false })).toEqual([
      'done',
      'done',
      'current',
      'todo',
      'todo',
      'todo',
    ]);
  });

  it('marks the current build segment paused for the paused node', () => {
    expect(stageSegments({ stage: 'build', paused: true })).toEqual([
      'done',
      'done',
      'done',
      'paused',
      'todo',
      'todo',
    ]);
  });

  it('gives the accessible label, with the stage name and its place', () => {
    expect(stageAriaLabel({ stage: 'spec', paused: false })).toBe('Stage: Spec, 3 of 6');
    expect(stageAriaLabel({ stage: 'build', paused: true })).toBe('Stage: Build, paused, 4 of 6');
    expect(stageAriaLabel({ stage: 'start', paused: false })).toBe('Stage: Start, 1 of 6');
  });
});

describe('filters and counts (Design §1)', () => {
  const mixed = overview(
    project({ id: 'dev', name: 'dev', kind: 'local' }),
    project({ id: 'b', name: 'Remote', kind: 'ssh' }),
    project({ id: 'c', name: 'Local two', kind: 'local' }),
  );

  it('counts every kind and the total', () => {
    expect(filterCounts(mixed)).toEqual({ all: 3, local: 2, wsl: 0, ssh: 1, container: 0 });
  });

  it('keeps the overview order under a filter', () => {
    expect(filterProjects(mixed, 'local').map((p) => p.id)).toEqual(['dev', 'c']);
    expect(filterProjects(mixed, 'all').map((p) => p.id)).toEqual(['dev', 'b', 'c']);
    expect(filterProjects(mixed, 'container')).toEqual([]);
  });
});

describe('location (Design §2)', () => {
  it('is the root for local, WSL and container projects', () => {
    expect(locationOf('local', '/repos/a', null)).toBe('/repos/a');
    expect(locationOf('wsl', '/home/u/a', null)).toBe('/home/u/a');
    expect(locationOf('container', '/work', null)).toBe('/work');
    expect(locationOf('local', '/repos/a', 'ignored')).toBe('/repos/a');
  });

  it('is the server name and the root for SSH when the server is saved, else the root', () => {
    expect(locationOf('ssh', '/srv/app', 'build-box')).toBe('build-box:/srv/app');
    expect(locationOf('ssh', '/srv/app', null)).toBe('/srv/app');
  });
});

describe('no node id in any derived text (AC1)', () => {
  it('keeps every card and panel text free of the node ids', () => {
    const projects = [
      project({
        open: [
          feature('feat-a', 'spec-drafted', 10),
          feature('feat-b', 'spec-changed', 9),
          feature('feat-c', 'paused', 8),
          feature('feat-d', 'build-done', 7),
          feature('feat-e', 'spec-approved', 6),
          feature('feat-f', 'plan-approved', 5),
          feature('feat-g', 'reviewing', 4, 2),
          feature('feat-h', 'implementing', 3, null),
        ],
        shipped: [{ feature: 'feat-z', closedAt: NOW - DAY, ticket: '' }],
      }),
    ];
    const model = overview(...projects);
    const texts = [
      cardView(projects[0] as ProjectOverview).stateText,
      cardView(projects[0] as ProjectOverview).action.label,
      ...needsYou(model).flatMap((item) => [item.title, item.line, item.actionLabel]),
      ...running(model).flatMap((item) => [item.title, item.line]),
      ...shippedThisWeek(model).map((item) => item.title),
    ];
    for (const text of texts) {
      for (const forbidden of FORBIDDEN_IN_TEXT) {
        expect(text).not.toContain(forbidden);
      }
    }
  });
});

describe('parseProjectActionRequest (AC2)', () => {
  it('accepts remove and reconnect with exactly action and project', () => {
    expect(parseProjectActionRequest({ action: 'remove', project: PROJECT_ID })).toEqual({
      ok: true,
      request: { action: 'remove', project: PROJECT_ID },
    });
    expect(parseProjectActionRequest({ action: 'reconnect', project: 'dev' })).toEqual({
      ok: true,
      request: { action: 'reconnect', project: 'dev' },
    });
  });

  it('accepts rename with action, name and project', () => {
    expect(
      parseProjectActionRequest({ action: 'rename', project: PROJECT_ID, name: 'New' }),
    ).toEqual({
      ok: true,
      request: { action: 'rename', project: PROJECT_ID, name: 'New' },
    });
  });

  it('accepts a null-prototype object', () => {
    const value = Object.assign(Object.create(null) as Record<string, unknown>, {
      action: 'reconnect',
      project: 'dev',
    });
    expect(parseProjectActionRequest(value).ok).toBe(true);
  });

  it('refuses extra or missing keys', () => {
    expect(parseProjectActionRequest({ action: 'remove', project: 'dev', name: 'x' }).ok).toBe(
      false,
    );
    expect(parseProjectActionRequest({ action: 'rename', project: 'dev' }).ok).toBe(false);
    expect(parseProjectActionRequest({ action: 'reconnect' }).ok).toBe(false);
    expect(
      parseProjectActionRequest({ action: 'rename', project: 'dev', name: 'x', extra: 1 }).ok,
    ).toBe(false);
  });

  it('refuses a non-plain object, an array and a non-object', () => {
    expect(parseProjectActionRequest(new (class Req {})()).ok).toBe(false);
    expect(parseProjectActionRequest(new Map()).ok).toBe(false);
    expect(parseProjectActionRequest(['reconnect', 'dev']).ok).toBe(false);
    expect(parseProjectActionRequest('reconnect').ok).toBe(false);
    expect(parseProjectActionRequest(null).ok).toBe(false);
  });

  it('refuses a bad project id', () => {
    const result = parseProjectActionRequest({ action: 'remove', project: '../etc' });
    expect(result).toEqual({ ok: false, reason: 'project must be dev or a project id' });
  });

  it('refuses a non-string or over-long name', () => {
    const tooLong = 'x'.repeat(MAX_ACTION_NAME_LENGTH + 1);
    expect(parseProjectActionRequest({ action: 'rename', project: 'dev', name: 7 }).ok).toBe(false);
    expect(parseProjectActionRequest({ action: 'rename', project: 'dev', name: tooLong }).ok).toBe(
      false,
    );
    expect(
      parseProjectActionRequest({
        action: 'rename',
        project: 'dev',
        name: 'x'.repeat(MAX_ACTION_NAME_LENGTH),
      }).ok,
    ).toBe(true);
  });

  it('refuses an unknown action', () => {
    expect(parseProjectActionRequest({ action: 'delete', project: 'dev' })).toEqual({
      ok: false,
      reason: 'action must be one of rename, remove, reconnect',
    });
  });

  it('never echoes a value from the input in a reason', () => {
    const secret = 'SECRET-VALUE-123';
    const inputs: unknown[] = [
      { action: secret, project: 'dev' },
      { action: 'remove', project: secret },
      { action: 'rename', project: 'dev', name: 1, [secret]: 1 },
      { action: 'rename', project: 'dev', name: secret.repeat(20), extra: secret },
    ];
    for (const input of inputs) {
      const result = parseProjectActionRequest(input);
      if (result.ok) throw new Error('expected a refusal');
      expect(result.reason).not.toContain(secret);
    }
  });
});
