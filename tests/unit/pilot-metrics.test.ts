import { describe, expect, it } from 'vitest';
import {
  firstShipQuestionShown,
  keepRecentEvents,
  parseBaselineRequest,
  parseFirstShipRequest,
  parseMarkRequest,
  parsePilotRecord,
  pilotFiguresOf,
  pilotMetricRowsOf,
  pilotReportFileName,
  pilotReportText,
  PILOT_FILE_VERSION,
  type PilotEvent,
  type PilotRecord,
} from '../../src/shared/pilot-metrics';
import type { RequestRecord, UsageRecord } from '../../src/shared/usage';

// The pure pilot metrics and report (p9-pilot-metrics, AC2 to AC10, AC13). Times are built from a fixed day so each
// computation is exact. The no-names test checks the report against names the record holds.

const PROJECT = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const OTHER_PROJECT = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';
const FEATURE = 'p9-pilot-metrics';
const OTHER_FEATURE = 'p8-secret-tracker';
const HOUR = 3_600_000;
const DAY0 = Date.parse('2026-12-01T09:00:00Z');
const NOW = Date.parse('2026-12-18T12:00:00Z');
const HEAD = 'abcdef1234567890abcdef1234567890abcdef12';

function record(events: PilotEvent[], baselineHours: number | null = null): PilotRecord {
  return { baselineHours, events };
}

function usage(
  at: number,
  providerKind: 'hosted' | 'private-server',
  tokens: number,
  job: 'writer' | 'reviewer' = 'writer',
): RequestRecord {
  return {
    kind: 'request',
    at,
    project: PROJECT,
    feature: FEATURE,
    session: null,
    build: null,
    job,
    providerId: null,
    providerKind,
    model: 'model-a',
    inputTokens: tokens,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cost: null,
  };
}

/** A feature that went spec ready, approved and shipped, with its gates passing. */
function shipped(feature: string, readyAt: number, hours: number, project = PROJECT): PilotEvent[] {
  const approved = readyAt + hours * HOUR;
  return [
    { kind: 'spec-ready', at: readyAt, project, feature },
    { kind: 'spec-approved', at: approved, project, feature, head: HEAD },
    { kind: 'result-approved', at: approved + HOUR, project, feature, specOk: true, headOk: true },
    { kind: 'done', at: approved + HOUR, project, feature },
  ];
}

describe('parsePilotRecord', () => {
  it('reads a valid record and refuses a wrong version or a bad line', () => {
    const good = {
      version: PILOT_FILE_VERSION,
      baselineHours: 8,
      events: [{ kind: 'start', at: DAY0 }],
    };
    expect(parsePilotRecord(good)).toEqual({
      baselineHours: 8,
      events: [{ kind: 'start', at: DAY0 }],
    });
    expect(parsePilotRecord({ ...good, version: 2 })).toBeNull();
    expect(parsePilotRecord({ ...good, baselineHours: -1 })).toBeNull();
    expect(
      parsePilotRecord({ ...good, events: [{ kind: 'start', at: DAY0, extra: 1 }] }),
    ).toBeNull();
    expect(
      parsePilotRecord({
        ...good,
        events: [{ kind: 'refused', at: DAY0, job: 'planner', tool: 'read_file' }],
      }),
    ).toBeNull();
    expect(
      parsePilotRecord({
        ...good,
        events: [{ kind: 'refused', at: DAY0, job: 'writer', tool: 'read_file' }],
      }),
    ).not.toBeNull();
  });

  it('keeps only the 13 months before now', () => {
    const old = Date.parse('2025-10-01T00:00:00Z');
    const kept = keepRecentEvents(
      [
        { kind: 'start', at: old },
        { kind: 'start', at: DAY0 },
      ],
      NOW,
    );
    expect(kept).toEqual([{ kind: 'start', at: DAY0 }]);
  });
});

describe('request parsers', () => {
  it('accepts a positive baseline or a clear, and refuses the rest with a fixed reason', () => {
    expect(parseBaselineRequest({ hours: 8.5 })).toEqual({ ok: true, hours: 8.5 });
    expect(parseBaselineRequest({ hours: null })).toEqual({ ok: true, hours: null });
    const refused = parseBaselineRequest({ hours: -3 });
    expect(refused.ok).toBe(false);
    expect(parseBaselineRequest({})).toMatchObject({ ok: false });
  });

  it('reads a mark by the refused call time and an answer by its word', () => {
    const iso = new Date(DAY0).toISOString();
    expect(parseMarkRequest({ refusedAt: iso, marked: true })).toEqual({
      refusedAt: DAY0,
      marked: true,
    });
    expect(parseMarkRequest({ refusedAt: 'not a time', marked: true })).toBeNull();
    expect(parseFirstShipRequest({ answer: 'skip' })).toBe('skip');
    expect(parseFirstShipRequest({ answer: 'maybe' })).toBeNull();
  });
});

describe('pilotFiguresOf', () => {
  it('counts the approval median against the baseline (AC5)', () => {
    const events: PilotEvent[] = [
      ...shipped('feature-a', DAY0, 2),
      ...shipped('feature-b', DAY0 + HOUR, 4, OTHER_PROJECT),
      ...shipped('feature-c', DAY0 + 2 * HOUR, 6),
    ];
    const figures = pilotFiguresOf({ record: record(events, 10), usage: [], now: NOW });
    expect(figures.approval.count).toBe(3);
    expect(figures.approval.medianHours).toBe(4);
    expect(figures.approval.changePercent).toBeCloseTo(-60);
    const rows = pilotMetricRowsOf(figures);
    expect(rows[1]).toMatchObject({ word: 'On target' });
    expect(rows[1]!.detail).toContain('−60%');
  });

  it('asks for the baseline when none is entered', () => {
    const figures = pilotFiguresOf({
      record: record(shipped('feature-a', DAY0, 2)),
      usage: [],
      now: NOW,
    });
    const row = pilotMetricRowsOf(figures)[1]!;
    expect(row.detail).toBe('Enter the baseline to compare');
    expect(row.value).toContain('2.0 hours');
  });

  it('marks a shipped feature with a failed gate or no head as missed (AC3, AC6)', () => {
    const events: PilotEvent[] = [
      ...shipped('feature-a', DAY0, 1),
      ...shipped('feature-b', DAY0, 1, OTHER_PROJECT).map((e) =>
        e.kind === 'result-approved' ? { ...e, headOk: false } : e,
      ),
      { kind: 'spec-ready', at: DAY0, project: PROJECT, feature: OTHER_FEATURE },
      {
        kind: 'spec-approved',
        at: DAY0 + HOUR,
        project: PROJECT,
        feature: OTHER_FEATURE,
        head: null,
      },
      {
        kind: 'result-approved',
        at: DAY0 + 2 * HOUR,
        project: PROJECT,
        feature: OTHER_FEATURE,
        specOk: true,
        headOk: true,
      },
    ];
    const figures = pilotFiguresOf({ record: record(events), usage: [], now: NOW });
    expect(figures.gates).toEqual({ shipped: 3, clean: 1 });
    const row = pilotMetricRowsOf(figures)[2]!;
    expect(row.value).toContain('33%');
    expect(row.word).toBe('Not yet');
  });

  it('counts refused calls and the marks, the latest mark deciding (AC7)', () => {
    const events: PilotEvent[] = [
      { kind: 'start', at: DAY0 },
      { kind: 'refused', at: DAY0 + 1000, job: 'writer', tool: 'run_command' },
      { kind: 'refused', at: DAY0 + 2000, job: 'writer', tool: 'write_file' },
      { kind: 'mark', at: DAY0 + 3000, refusedAt: DAY0 + 1000, marked: true },
      { kind: 'mark', at: DAY0 + 4000, refusedAt: DAY0 + 1000, marked: false },
      { kind: 'mark', at: DAY0 + 5000, refusedAt: DAY0 + 2000, marked: true },
    ];
    const figures = pilotFiguresOf({ record: record(events), usage: [], now: NOW });
    expect(figures.blocked).toEqual({ refused: 2, marked: 1 });
  });

  it('computes the writes-code share on private servers, or Not used (AC8)', () => {
    const figures = pilotFiguresOf({
      record: record([{ kind: 'start', at: DAY0 }]),
      usage: [
        usage(DAY0 + HOUR, 'private-server', 60),
        usage(DAY0 + HOUR, 'hosted', 40),
        usage(DAY0 + HOUR, 'hosted', 900, 'reviewer'),
      ],
      now: NOW,
    });
    expect(figures.privateWriter).toEqual({ writerTokens: 100, privateTokens: 60 });
    expect(pilotMetricRowsOf(figures)[4]).toMatchObject({ value: '60%', word: 'On target' });

    const none = pilotFiguresOf({
      record: record([{ kind: 'start', at: DAY0 }]),
      usage: [usage(DAY0 + HOUR, 'hosted', 100)],
      now: NOW,
    });
    expect(pilotMetricRowsOf(none)[4]).toMatchObject({ value: 'Not used', word: 'Not yet' });
  });

  it('reads the first answer and the hours to the first ship (AC4)', () => {
    const events: PilotEvent[] = [
      { kind: 'start', at: DAY0 },
      ...shipped('feature-a', DAY0 + HOUR, 1),
      { kind: 'first-ship', at: DAY0 + 5 * HOUR, answer: 'no' },
    ];
    const figures = pilotFiguresOf({ record: record(events), usage: [], now: NOW });
    const row = pilotMetricRowsOf(figures)[0]!;
    expect(row).toMatchObject({ value: 'No help needed', word: 'On target' });
    expect(row.detail).toContain('hours');
  });

  it('shows No data for a metric with nothing to count', () => {
    const rows = pilotMetricRowsOf(pilotFiguresOf({ record: record([]), usage: [], now: NOW }));
    expect(rows.map((row) => row.word)).toEqual([
      'No data',
      'No data',
      'No data',
      'No data',
      'No data',
    ]);
  });
});

describe('firstShipQuestionShown', () => {
  it('asks on the first feature marked done only, and never after an answer', () => {
    const events: PilotEvent[] = [
      ...shipped('feature-a', DAY0, 1),
      ...shipped(OTHER_FEATURE, DAY0 + 5 * HOUR, 1),
    ];
    expect(firstShipQuestionShown(record(events), PROJECT, 'feature-a')).toBe(true);
    expect(firstShipQuestionShown(record(events), PROJECT, OTHER_FEATURE)).toBe(false);
    const answered = [
      ...events,
      { kind: 'first-ship' as const, at: DAY0 + 9 * HOUR, answer: 'skip' as const },
    ];
    expect(firstShipQuestionShown(record(answered), PROJECT, 'feature-a')).toBe(false);
  });
});

describe('pilotReportText', () => {
  it('holds counts and times only, with features numbered', () => {
    const events: PilotEvent[] = [
      { kind: 'start', at: DAY0 },
      ...shipped(FEATURE, DAY0 + HOUR, 2),
      ...shipped(OTHER_FEATURE, DAY0 + 3 * HOUR, 1, OTHER_PROJECT),
    ];
    const text = pilotReportText(
      pilotFiguresOf({ record: record(events, 3), usage: [], now: NOW }),
      {
        appVersion: '1.4.0',
        osName: 'Windows',
      },
    );
    expect(text).toContain('- App version: 1.4.0');
    expect(text).toContain('| Feature 1 |');
    expect(text).toContain('| Feature 2 |');
    expect(text).toContain('| 1. First feature shipped without help |');
  });

  it('holds no project, feature, branch, file, model, provider, target or prompt from a record that has them', () => {
    const secretTarget = 'C:/Users/someone/secret-folder/prompt-text.ts';
    const events: PilotEvent[] = [
      { kind: 'start', at: DAY0 },
      { kind: 'refused', at: DAY0 + HOUR, job: 'writer', tool: 'write_file' },
      { kind: 'mark', at: DAY0 + 2 * HOUR, refusedAt: DAY0 + HOUR, marked: true },
      ...shipped(FEATURE, DAY0 + 2 * HOUR, 3),
      ...shipped(OTHER_FEATURE, DAY0 + 6 * HOUR, 2, OTHER_PROJECT),
    ];
    const usageRecords: UsageRecord[] = [
      {
        ...usage(DAY0 + HOUR, 'private-server', 10),
        model: 'qwen-secret-model',
        providerId: 'provider-secret',
      },
    ];
    const text = pilotReportText(
      pilotFiguresOf({ record: record(events, 4), usage: usageRecords, now: NOW }),
      { appVersion: '1.4.0', osName: 'Windows' },
    );
    for (const forbidden of [
      PROJECT,
      OTHER_PROJECT,
      FEATURE,
      OTHER_FEATURE,
      HEAD,
      secretTarget,
      'qwen-secret-model',
      'provider-secret',
      'prompt-text',
      'secret-folder',
      'write_file',
      'run_command',
      'writer',
    ]) {
      expect(text).not.toContain(forbidden);
    }
  });

  it('names the file by the day', () => {
    expect(pilotReportFileName(NOW)).toBe('sdd-harness-pilot-report-2026-12-18.md');
  });
});
