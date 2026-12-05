import { describe, expect, it } from 'vitest';
import {
  historyItems,
  inProgressItems,
  featureItem,
  filterByName,
  NEW_FEATURE_ITEM,
  NEW_FEATURE_READ_ONLY_REASON,
  READ_ONLY_TEXT,
  type SidebarItem,
  shippedDateText,
} from '../../src/shared/workspace-sidebar';
import type { OpenFeature, ProjectOverview } from '../../src/shared/project-overview';
import { DEFAULT_RULES } from '../../src/shared/project-rules';
import { NODE_IDS, type PathId, stageOf } from '../../src/shared/workflow';

const DAY = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Local-calendar dates, so the date text checks hold in any time zone.
const NOW = new Date(2026, 11, 2, 12).getTime();

function open(
  feature: string,
  node: PathId,
  round: number | null = null,
  newestMtime = 1,
): OpenFeature {
  return { feature, node, stage: stageOf(node), round, newestMtime, ticket: '' };
}

function project(overrides: Partial<ProjectOverview> = {}): ProjectOverview {
  return {
    id: 'p',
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

/** The word, tone and next step of a node at round n of 3 (or null). */
function step(node: PathId, round: number | null = null): SidebarItem {
  return featureItem(open('feat', node, round), 3);
}

describe('featureItem (Design §3 table)', () => {
  it.each([
    ['planning', 'planning', 'blue', 'Planning with you'],
    ['plan-approved', 'planning', 'blue', 'Plan approved, spec next'],
    ['spec-drafted', 'needs you', 'amber', 'Approve the spec'],
    ['spec-changed', 'needs you', 'amber', 'Spec edited, approve again'],
    ['spec-approved', 'ready', 'blue', 'Start the build'],
    ['paused', 'needs you', 'amber', 'Build paused, spec problem'],
    ['build-done', 'needs you', 'amber', 'Review the result'],
  ] as const)('%s reads as word %s, tone %s, next step %s', (node, word, tone, nextStep) => {
    expect(step(node)).toEqual({ feature: 'feat', word, tone, nextStep, isNew: false });
  });

  it('implementing and reviewing show the round of the limit', () => {
    expect(step('implementing', 2)).toMatchObject({
      word: 'building',
      tone: 'blue',
      nextStep: 'Build round 2 of 3',
    });
    expect(step('reviewing', 1)).toMatchObject({
      word: 'building',
      tone: 'blue',
      nextStep: 'Review round 1 of 3',
    });
  });

  it('the bracket text applies when the round is null', () => {
    expect(step('implementing', null)).toMatchObject({ word: 'building', nextStep: 'Building' });
    expect(step('reviewing', null)).toMatchObject({ word: 'building', nextStep: 'Reviewing' });
  });

  it('uses the limit it is given, not a fixed one', () => {
    expect(featureItem(open('feat', 'implementing', 1), 2).nextStep).toBe('Build round 1 of 2');
  });
});

describe('NEW_FEATURE_ITEM and the fixed texts', () => {
  it('is the start item, unsaved', () => {
    expect(NEW_FEATURE_ITEM).toEqual({
      feature: 'New feature',
      word: 'start',
      tone: 'blue',
      nextStep: 'Pick where it comes from',
      isNew: true,
    });
  });

  it('has the read-only texts', () => {
    expect(READ_ONLY_TEXT).toBe("Can't reach the folder. Read-only until it reconnects.");
    expect(NEW_FEATURE_READ_ONLY_REASON).toBe(
      "The project's folder can't be reached. Reconnect to start a feature.",
    );
  });
});

describe('inProgressItems', () => {
  it('lists the open features newest newestMtime first', () => {
    const items = inProgressItems(
      project({
        open: [
          open('old', 'spec-drafted', null, 1),
          open('new', 'implementing', 2, 9),
          open('mid', 'paused', null, 5),
        ],
      }),
    );
    expect(items.map((item) => item.feature)).toEqual(['new', 'mid', 'old']);
  });

  it('keeps folder order on a tie', () => {
    const items = inProgressItems(
      project({
        open: [open('first', 'planning', null, 7), open('second', 'planning', null, 7)],
      }),
    );
    expect(items.map((item) => item.feature)).toEqual(['first', 'second']);
  });

  it('uses the project round limit', () => {
    const items = inProgressItems(
      project({ roundLimit: 2, open: [open('feat', 'implementing', 1)] }),
    );
    expect(items[0]?.nextStep).toBe('Build round 1 of 2');
  });
});

describe('historyItems', () => {
  it('lists the history newest closedAt first, with its date text', () => {
    const items = historyItems(
      project({
        history: [
          { feature: 'old-one', closedAt: NOW - 30 * DAY, ticket: '' },
          { feature: 'new-one', closedAt: NOW - DAY, ticket: '' },
        ],
      }),
      NOW,
    );
    expect(items).toEqual([
      { feature: 'new-one', date: shippedDateText(NOW - DAY, NOW) },
      { feature: 'old-one', date: shippedDateText(NOW - 30 * DAY, NOW) },
    ]);
  });
});

describe('shippedDateText', () => {
  it('is the short weekday today', () => {
    expect(shippedDateText(NOW, NOW)).toBe(WEEKDAYS[new Date(NOW).getDay()]);
  });

  it('is the short weekday at 5 days', () => {
    const closedAt = NOW - 5 * DAY;
    expect(shippedDateText(closedAt, NOW)).toBe(WEEKDAYS[new Date(closedAt).getDay()]);
  });

  it('is the short month and day at 6 days', () => {
    const closedAt = NOW - 6 * DAY;
    const date = new Date(closedAt);
    expect(shippedDateText(closedAt, NOW)).toBe(`${MONTHS[date.getMonth()]} ${date.getDate()}`);
    expect(shippedDateText(closedAt, NOW)).toBe('Nov 26');
  });

  it('reads a future closedAt as its weekday', () => {
    const closedAt = NOW + 2 * DAY;
    expect(shippedDateText(closedAt, NOW)).toBe(WEEKDAYS[new Date(closedAt).getDay()]);
  });
});

describe('filterByName', () => {
  const items = [{ feature: 'Alpha-feature' }, { feature: 'beta' }];

  it('matches case-insensitively', () => {
    expect(filterByName(items, 'ALPHA')).toEqual([{ feature: 'Alpha-feature' }]);
  });

  it('trims the query', () => {
    expect(filterByName(items, '  beta  ')).toEqual([{ feature: 'beta' }]);
  });

  it('keeps every item for an empty or blank query', () => {
    expect(filterByName(items, '')).toEqual(items);
    expect(filterByName(items, '   ')).toEqual(items);
  });

  it('works for both list shapes', () => {
    const history = historyItems(
      project({ history: [{ feature: 'beta', closedAt: NOW - DAY, ticket: '' }] }),
      NOW,
    );
    expect(filterByName(history, 'bet')).toHaveLength(1);
  });
});

describe('no node id in any derived text', () => {
  it('keeps every item text free of the hyphenated node ids and the ambiguous words', () => {
    const forbidden = [...NODE_IDS.filter((id) => id.includes('-')), 'implementing', 'idle'];
    const nodes: PathId[] = [
      'planning',
      'plan-approved',
      'spec-drafted',
      'spec-changed',
      'spec-approved',
      'implementing',
      'reviewing',
      'paused',
      'build-done',
    ];
    const items = nodes.flatMap((node) => {
      const item = step(node, 1);
      return [item.word, item.nextStep];
    });
    const dates = historyItems(
      project({ history: [{ feature: 'feat', closedAt: NOW - DAY, ticket: '' }] }),
      NOW,
    ).map((item) => item.date);
    for (const text of [...items, ...dates, READ_ONLY_TEXT, NEW_FEATURE_READ_ONLY_REASON]) {
      for (const bad of forbidden) expect(text).not.toContain(bad);
    }
  });
});
