import { describe, expect, it } from 'vitest';
import { createPilotCalls, type PilotCallsDeps } from '../../src/main/pilot/calls';
import type { PilotEvent, PilotRecord } from '../../src/shared/pilot-metrics';
import type { UsageRecord } from '../../src/shared/usage';
import type { HumanActionSender } from '../../src/main/human/channel';

// The pilot calls (p9-pilot-metrics, AC4, AC5, AC7, AC10). The store is an in-memory fake; each call is checked for its
// sender, its input and its fixed reason, and the export is checked for Cancel (nothing written).

const PROJECT = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const FEATURE = 'p9-pilot-metrics';
const NOW = Date.parse('2026-12-18T12:00:00Z');
const TRUSTED = { id: 1 } as unknown as HumanActionSender;
const UNTRUSTED = { id: 2 } as unknown as HumanActionSender;

interface Fake {
  deps: PilotCallsDeps;
  events: PilotEvent[];
  baseline: { value: number | null };
  pushes: number;
  written: Array<{ path: string; text: string }>;
  dialogs: string[];
  chosen: { path: string | null };
  storeFails: { value: boolean };
  writeFails: { value: boolean };
  usageFails: { value: boolean };
}

function fake(): Fake {
  const events: PilotEvent[] = [];
  const baseline: { value: number | null } = { value: null };
  const written: Array<{ path: string; text: string }> = [];
  const dialogs: string[] = [];
  const chosen: { path: string | null } = { path: '/tmp/x/report.md' };
  const storeFails = { value: false };
  const writeFails = { value: false };
  const usageFails = { value: false };
  const result: Fake = {
    events,
    baseline,
    pushes: 0,
    written,
    dialogs,
    chosen,
    storeFails,
    writeFails,
    usageFails,
    deps: {
      isTrustedSender: (sender) => sender === TRUSTED,
      store: {
        record: (): PilotRecord => ({ baselineHours: baseline.value, events: [...events] }),
        addEvent: async (event) => {
          if (storeFails.value) return false;
          events.push(event);
          return true;
        },
        saveBaseline: async (hours) => {
          if (storeFails.value) return false;
          baseline.value = hours;
          return true;
        },
      },
      usage: async (): Promise<readonly UsageRecord[]> => {
        if (usageFails.value) throw new Error('read failed');
        return [];
      },
      now: () => NOW,
      appVersion: () => '1.4.0',
      osName: () => 'Windows',
      chooseReportPath: async (name) => {
        dialogs.push(name);
        return chosen.path;
      },
      writeReport: async (path, text) => {
        if (writeFails.value) return false;
        written.push({ path, text });
        return true;
      },
      push: () => {
        result.pushes += 1;
      },
      log: { error: () => undefined },
    },
  };
  return result;
}

describe('pilot calls', () => {
  it('refuses every call from a sender that is not the app window', async () => {
    const f = fake();
    const calls = createPilotCalls(f.deps);
    expect(await calls.read(UNTRUSTED)).toMatchObject({ ok: false });
    expect(await calls.saveBaseline(UNTRUSTED, { hours: 3 })).toMatchObject({ ok: false });
    expect(
      await calls.markBlocked(UNTRUSTED, { refusedAt: new Date(NOW).toISOString(), marked: true }),
    ).toMatchObject({
      ok: false,
    });
    expect(calls.firstShipAsked(UNTRUSTED, { project: PROJECT, feature: FEATURE })).toBe(false);
    expect(await calls.exportReport(UNTRUSTED)).toMatchObject({ ok: false });
    expect(f.dialogs).toEqual([]);
    expect(f.events).toEqual([]);
  });

  it('reads the view with the rows, the baseline and the marked calls', async () => {
    const f = fake();
    f.events.push({ kind: 'start', at: NOW - 3600_000 });
    f.events.push({ kind: 'refused', at: NOW - 1000, job: 'writer', tool: 'run_command' });
    f.events.push({ kind: 'mark', at: NOW - 500, refusedAt: NOW - 1000, marked: true });
    const answer = await createPilotCalls(f.deps).read(TRUSTED);
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    expect(answer.view.rows).toHaveLength(5);
    expect(answer.view.markedRefusals).toEqual([new Date(NOW - 1000).toISOString()]);
    expect(answer.view.periodStart).toBe('2026-12-18');
  });

  it('gives a fixed reason when the usage records cannot be read', async () => {
    const f = fake();
    f.usageFails.value = true;
    expect(await createPilotCalls(f.deps).read(TRUSTED)).toEqual({
      ok: false,
      reason: 'The pilot metrics could not be read.',
    });
  });

  it('saves the baseline, clears it, and refuses a bad value with nothing changed', async () => {
    const f = fake();
    const calls = createPilotCalls(f.deps);
    expect(await calls.saveBaseline(TRUSTED, { hours: 6 })).toEqual({ ok: true });
    expect(f.baseline.value).toBe(6);
    expect(f.pushes).toBe(1);
    expect(await calls.saveBaseline(TRUSTED, { hours: 0 })).toMatchObject({ ok: false });
    expect(f.baseline.value).toBe(6);
    expect(await calls.saveBaseline(TRUSTED, { hours: null })).toEqual({ ok: true });
    expect(f.baseline.value).toBeNull();
    f.storeFails.value = true;
    expect(await calls.saveBaseline(TRUSTED, { hours: 2 })).toEqual({
      ok: false,
      reason: 'The change could not be saved; nothing was changed.',
    });
  });

  it('marks a refused call that is in the record, and undoes the mark', async () => {
    const f = fake();
    const refusedAt = NOW - 1000;
    f.events.push({ kind: 'refused', at: refusedAt, job: 'writer', tool: 'write_file' });
    const calls = createPilotCalls(f.deps);
    const iso = new Date(refusedAt).toISOString();
    expect(await calls.markBlocked(TRUSTED, { refusedAt: iso, marked: true })).toEqual({
      ok: true,
    });
    expect(await calls.markBlocked(TRUSTED, { refusedAt: iso, marked: false })).toEqual({
      ok: true,
    });
    expect(f.events.filter((event) => event.kind === 'mark')).toEqual([
      { kind: 'mark', at: NOW, refusedAt, marked: true },
      { kind: 'mark', at: NOW, refusedAt, marked: false },
    ]);
    expect(f.pushes).toBe(2);
  });

  it('refuses a mark for a call that is not in the record', async () => {
    const f = fake();
    const result = await createPilotCalls(f.deps).markBlocked(TRUSTED, {
      refusedAt: new Date(NOW).toISOString(),
      marked: true,
    });
    expect(result).toEqual({
      ok: false,
      reason: 'That blocked call is not in the record; nothing was changed.',
    });
    expect(f.events).toEqual([]);
  });

  it('asks the first-ship question once and records the answer', async () => {
    const f = fake();
    f.events.push({ kind: 'done', at: NOW - 5000, project: PROJECT, feature: FEATURE });
    const calls = createPilotCalls(f.deps);
    const request = { project: PROJECT, feature: FEATURE };
    expect(calls.firstShipAsked(TRUSTED, request)).toBe(true);
    expect(calls.firstShipAsked(TRUSTED, { project: PROJECT, feature: 'other-feature' })).toBe(
      false,
    );
    expect(await calls.answerFirstShip(TRUSTED, { ...request, answer: 'skip' })).toEqual({
      ok: true,
    });
    expect(calls.firstShipAsked(TRUSTED, request)).toBe(false);
    expect(await calls.answerFirstShip(TRUSTED, { ...request, answer: 'no' })).toEqual({
      ok: false,
      reason: 'The question is no longer open; nothing was changed.',
    });
    expect(f.events.filter((event) => event.kind === 'first-ship')).toEqual([
      { kind: 'first-ship', at: NOW, answer: 'skip' },
    ]);
  });

  it('refuses an answer with a bad answer word', async () => {
    const f = fake();
    f.events.push({ kind: 'done', at: NOW - 5000, project: PROJECT, feature: FEATURE });
    expect(
      await createPilotCalls(f.deps).answerFirstShip(TRUSTED, {
        project: PROJECT,
        feature: FEATURE,
        answer: 'maybe',
      }),
    ).toMatchObject({ ok: false });
  });

  it('writes the report to the chosen path, named by the day', async () => {
    const f = fake();
    const result = await createPilotCalls(f.deps).exportReport(TRUSTED);
    expect(result).toEqual({ ok: true, saved: true });
    expect(f.dialogs).toEqual(['sdd-harness-pilot-report-2026-12-18.md']);
    expect(f.written).toHaveLength(1);
    expect(f.written[0]!.text).toContain('- App version: 1.4.0');
  });

  it('writes nothing when the user cancels the dialog', async () => {
    const f = fake();
    f.chosen.path = null;
    expect(await createPilotCalls(f.deps).exportReport(TRUSTED)).toEqual({
      ok: true,
      saved: false,
    });
    expect(f.written).toEqual([]);
  });

  it('gives a fixed reason when the report cannot be written', async () => {
    const f = fake();
    f.writeFails.value = true;
    expect(await createPilotCalls(f.deps).exportReport(TRUSTED)).toEqual({
      ok: false,
      reason: 'The pilot report could not be saved.',
    });
  });
});
