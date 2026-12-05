import { describe, expect, it } from 'vitest';
import { cardView, type ProjectOverview } from '../../src/shared/project-overview';
import { DEFAULT_RULES } from '../../src/shared/project-rules';
import { stageOf } from '../../src/shared/workflow';
import {
  cardTone,
  createLatestGate,
  DEV_PROJECT_REASON,
  filterLabel,
  formatShippedDate,
  DEV_RULES_REASON,
  menuRules,
  rulesRule,
  RECONNECT_FIRST_REASON,
  sectionHeading,
} from '../../src/renderer/projects/view';

function project(overrides: Partial<ProjectOverview> = {}): ProjectOverview {
  return {
    id: '0b6f2c1e-8d4a-4f3b-9c2d-1a2b3c4d5e6f',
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

describe('filter labels and headings', () => {
  it('gives a filter its label and count', () => {
    expect(filterLabel('local', 2)).toBe('This computer 2');
    expect(filterLabel('all', 6)).toBe('All 6');
    expect(filterLabel('ssh', 0)).toBe('Servers 0');
  });

  it('gives a panel heading its title and count', () => {
    expect(sectionHeading('Needs you', 2)).toBe('Needs you · 2');
    expect(sectionHeading('Running', 1)).toBe('Running · 1');
  });
});

describe('formatShippedDate', () => {
  it('formats the date as a short month and day in en-US', () => {
    // A fixed local-time instant, so the day does not depend on the time zone of the runner.
    const noon = new Date(2026, 10, 12, 12, 0, 0).getTime();
    expect(formatShippedDate(noon)).toBe('Nov 12');
  });
});

describe('cardTone', () => {
  it('is red for an unreachable project, whatever its feature', () => {
    const value = project({ state: 'unreachable' });
    expect(cardTone(value, cardView(value))).toBe('red');
  });

  it('is amber for a decision and blue for a running build', () => {
    const decision = project({
      open: [
        {
          feature: 'feat-a',
          node: 'spec-drafted',
          stage: stageOf('spec-drafted'),
          round: null,
          newestMtime: 1,
          ticket: '',
        },
      ],
    });
    expect(cardTone(decision, cardView(decision))).toBe('amber');
    const building = project({
      open: [
        {
          feature: 'feat-b',
          node: 'implementing',
          stage: stageOf('implementing'),
          round: 1,
          newestMtime: 1,
          ticket: '',
        },
      ],
    });
    expect(cardTone(building, cardView(building))).toBe('running');
  });

  it('is neutral with nothing open', () => {
    expect(cardTone(project(), cardView(project()))).toBe('neutral');
  });
});

describe('rulesRule (D47)', () => {
  it('disables the dev project Rules with its fixed reason, and enables a stored project', () => {
    expect(rulesRule(project({ removable: false }))).toEqual({
      enabled: false,
      reason: DEV_RULES_REASON,
    });
    expect(rulesRule(project())).toEqual({ enabled: true, reason: '' });
    expect(rulesRule(project({ state: 'unreachable' }))).toEqual({ enabled: true, reason: '' });
  });
});

describe('menuRules', () => {
  it('disables Rename and Remove for the dev project, with the dev reason', () => {
    expect(menuRules(project({ removable: false }))).toEqual({
      rename: { enabled: false, reason: DEV_PROJECT_REASON },
      remove: { enabled: false, reason: DEV_PROJECT_REASON },
    });
  });

  it('disables Rename for an unreachable project, and keeps Remove enabled', () => {
    expect(menuRules(project({ state: 'unreachable' }))).toEqual({
      rename: { enabled: false, reason: RECONNECT_FIRST_REASON },
      remove: { enabled: true, reason: '' },
    });
  });

  it('enables both for a connected stored project', () => {
    expect(menuRules(project())).toEqual({
      rename: { enabled: true, reason: '' },
      remove: { enabled: true, reason: '' },
    });
  });
});

describe('createLatestGate', () => {
  it('accepts only the newest request', () => {
    const gate = createLatestGate();
    const first = gate.next();
    const second = gate.next();
    expect(gate.isLatest(first)).toBe(false);
    expect(gate.isLatest(second)).toBe(true);
  });

  it('keeps the latest after the older one finishes last', () => {
    const gate = createLatestGate();
    const older = gate.next();
    const newer = gate.next();
    expect([older, newer].filter((id) => gate.isLatest(id))).toEqual([newer]);
  });
});
