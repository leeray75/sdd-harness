import { describe, expect, it } from 'vitest';
import type { PilotView } from '../../src/shared/pilot-metrics';
import {
  baselineFieldOf,
  baselineFieldTextOf,
  periodTextOf,
  wordClassOf,
  PILOT_TEXTS,
} from '../../src/renderer/models/pilot-view';

// The Pilot metrics section's view rules (p9-pilot-metrics, AC5, AC9, AC10, T5). The rules are pure, so they are checked here;
// the section itself is checked in the e2e suite.

function view(periodStart: string | null): PilotView {
  return {
    periodStart,
    periodEnd: '2026-12-18',
    baselineHours: null,
    rows: [],
    markedRefusals: [],
  };
}

describe('pilot section view rules', () => {
  it('gives each result word its colour class, and No data the plain class', () => {
    expect(wordClassOf('On target')).toBe('usage__level usage__level--on-track');
    expect(wordClassOf('Not yet')).toBe('usage__level usage__level--warning');
    expect(wordClassOf('No data')).toBe('usage__level');
  });

  it('shows the period from the first record, or the no-records text before it', () => {
    expect(periodTextOf(view('2026-12-01'))).toBe('From 2026-12-01 to 2026-12-18');
    expect(periodTextOf(view(null))).toBe(PILOT_TEXTS.noRecords);
  });

  it('reads the baseline field: a positive number, empty to clear, or a fixed reason', () => {
    expect(baselineFieldOf(' 6.5 ')).toEqual({ ok: true, hours: 6.5 });
    expect(baselineFieldOf('')).toEqual({ ok: true, hours: null });
    expect(baselineFieldOf('0')).toMatchObject({ ok: false });
    expect(baselineFieldOf('-3')).toMatchObject({ ok: false });
    expect(baselineFieldOf('6.555')).toMatchObject({ ok: false });
    expect(baselineFieldOf('abc')).toMatchObject({ ok: false });
    expect(baselineFieldOf('1000000')).toMatchObject({ ok: false });
  });

  it('shows a saved baseline in the field, and nothing when there is none', () => {
    expect(baselineFieldTextOf(8)).toBe('8');
    expect(baselineFieldTextOf(null)).toBe('');
  });
});
