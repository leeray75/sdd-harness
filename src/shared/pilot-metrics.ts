// The pilot metrics (p9-pilot-metrics, G1, G4, D73): the record types and their parser, the five computations, the
// metric rows the Usage and budgets tab shows, the 13-month cut and the Markdown report text. Pure: no Node, Electron or
// DOM API, so the store, the calls, the window and the tests share it.
//
// The record holds counts, times, ids and the fixed names of the activity log only: a project id and a feature slug (kept
// in the record, never in a report), a tool name from the fixed list, a head hash, and the answers. It never holds a
// prompt, code, a path, a branch, a model or a provider name, or a tool call's target. The report is built from the
// computed figures only, so it cannot hold a name the figures do not carry (AC10).

import { ACTIVITY_TOOLS, type ActivityJob, type ActivityTool } from './build-activity';
import { isProjectId } from './human-actions';
import { isFeatureSlug } from './spec-docs';
import { tokensOf, type UsageRecord } from './usage';

/** The record's file version. A file with another version is set aside by the store (AC1). */
export const PILOT_FILE_VERSION = 1;

/** Entries older than this are dropped on load, as the usage store keeps its months (AC1, D69). */
export const PILOT_RETAIN_MONTHS = 13;

/** The first-ship answers (AC4). */
export const FIRST_SHIP_ANSWERS = ['yes', 'no', 'skip'] as const;
export type FirstShipAnswer = (typeof FIRST_SHIP_ANSWERS)[number];

/** The jobs a refused call can name: the two build jobs (the planner's calls are not in the activity log). */
export const PILOT_JOBS: readonly ActivityJob[] = ['writer', 'reviewer'];

/** One event of the record. `at` is milliseconds since the epoch. */
export type PilotEvent =
  | { kind: 'start'; at: number }
  | { kind: 'spec-ready'; at: number; project: string; feature: string }
  | { kind: 'spec-approved'; at: number; project: string; feature: string; head: string | null }
  | {
      kind: 'result-approved';
      at: number;
      project: string;
      feature: string;
      /** Check (a): the spec's hash equals the approved hash. */
      specOk: boolean;
      /** Check (b): the head is the head recorded at approval, or a later head made by the app. */
      headOk: boolean;
    }
  | { kind: 'done'; at: number; project: string; feature: string }
  | { kind: 'refused'; at: number; job: ActivityJob; tool: ActivityTool }
  /** A mark of the refused call that happened at `refusedAt`; the latest mark of a call decides (AC7). */
  | { kind: 'mark'; at: number; refusedAt: number; marked: boolean }
  | { kind: 'first-ship'; at: number; answer: FirstShipAnswer };

/** The pilot record as the file holds it. */
export interface PilotRecord {
  /** The baseline median in hours, or null when none is entered (AC5). */
  baselineHours: number | null;
  events: PilotEvent[];
}

/** The record of a missing file: no baseline and no events (AC1). */
export function emptyPilotRecord(): PilotRecord {
  return { baselineHours: null, events: [] };
}

// ---------------------------------------------------------------------------------------------
// Parsing and the 13-month cut
// ---------------------------------------------------------------------------------------------

const HEAD = /^[0-9a-f]{7,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function isFirstShipAnswer(value: unknown): value is FirstShipAnswer {
  return typeof value === 'string' && (FIRST_SHIP_ANSWERS as readonly string[]).includes(value);
}

function isActivityTool(value: unknown): value is ActivityTool {
  return typeof value === 'string' && (ACTIVITY_TOOLS as readonly string[]).includes(value);
}

/** One event from the file, or null when any field is not the kind's own. */
export function parsePilotEvent(value: unknown): PilotEvent | null {
  if (!isRecord(value) || !isTime(value['at'])) return null;
  const at = value['at'];
  const project = value['project'];
  const feature = value['feature'];
  const idsOk = isProjectId(project) && isFeatureSlug(feature);
  switch (value['kind']) {
    case 'start':
      return Object.keys(value).length === 2 ? { kind: 'start', at } : null;
    case 'spec-ready':
      return idsOk && isProjectId(project) && isFeatureSlug(feature)
        ? { kind: 'spec-ready', at, project, feature }
        : null;
    case 'spec-approved': {
      const head = value['head'];
      if (!idsOk || !(head === null || (typeof head === 'string' && HEAD.test(head)))) return null;
      return {
        kind: 'spec-approved',
        at,
        project: project as string,
        feature: feature as string,
        head,
      };
    }
    case 'result-approved': {
      if (!idsOk || !isBoolean(value['specOk']) || !isBoolean(value['headOk'])) return null;
      return {
        kind: 'result-approved',
        at,
        project: project as string,
        feature: feature as string,
        specOk: value['specOk'],
        headOk: value['headOk'],
      };
    }
    case 'done':
      return idsOk
        ? { kind: 'done', at, project: project as string, feature: feature as string }
        : null;
    case 'refused': {
      const job = value['job'];
      const tool = value['tool'];
      if (!PILOT_JOBS.includes(job as ActivityJob) || !isActivityTool(tool)) return null;
      return { kind: 'refused', at, job: job as ActivityJob, tool };
    }
    case 'mark': {
      const refusedAt = value['refusedAt'];
      if (!isTime(refusedAt) || !isBoolean(value['marked'])) return null;
      return { kind: 'mark', at, refusedAt, marked: value['marked'] };
    }
    case 'first-ship':
      return isFirstShipAnswer(value['answer'])
        ? { kind: 'first-ship', at, answer: value['answer'] }
        : null;
    default:
      return null;
  }
}

/** The file's record from parsed JSON, or null when the version or any line is not valid. */
export function parsePilotRecord(value: unknown): PilotRecord | null {
  if (!isRecord(value) || value['version'] !== PILOT_FILE_VERSION) return null;
  const baseline = value['baselineHours'];
  if (!(
    baseline === null ||
    (typeof baseline === 'number' && baseline > 0 && Number.isFinite(baseline))
  )) {
    return null;
  }
  if (!Array.isArray(value['events'])) return null;
  const events: PilotEvent[] = [];
  for (const raw of value['events']) {
    const event = parsePilotEvent(raw);
    if (event === null) return null;
    events.push(event);
  }
  return { baselineHours: baseline, events };
}

/** The oldest time a kept entry can have: 13 calendar months before `now` (AC1). */
export function pilotRetainCutoff(now: number): number {
  const date = new Date(now);
  date.setUTCMonth(date.getUTCMonth() - PILOT_RETAIN_MONTHS);
  return date.getTime();
}

/** The events of the kept months. Entries older than the cut are dropped. */
export function keepRecentEvents(events: readonly PilotEvent[], now: number): PilotEvent[] {
  const cutoff = pilotRetainCutoff(now);
  return events.filter((event) => event.at >= cutoff);
}

// ---------------------------------------------------------------------------------------------
// The computations
// ---------------------------------------------------------------------------------------------

/** The result words of a row (AC9). */
export type MetricWord = 'On target' | 'Not yet' | 'No data';

/** The figures of one feature, numbered in the report, with no name. */
export interface FeatureFigures {
  readyToApprovedHours: number | null;
  approvedToShippedHours: number | null;
  /** True when both gate checks passed and a head was recorded; null when the feature has not shipped. */
  gatesOk: boolean | null;
  done: boolean;
}

/** The figures the five metrics and the report are made from. Times are in ms or hours as named. */
export interface PilotFigures {
  /** The first record's time, or null when there is no record. */
  periodStart: number | null;
  periodEnd: number;
  firstStartAt: number | null;
  /** Metric 1: the answer, and the hours from the first start to the first ship. */
  firstShip: { answer: FirstShipAnswer | null; hoursToShip: number | null };
  /** Metric 2: the median in hours over features approved in the period, the baseline and the change in percent. */
  approval: {
    count: number;
    medianHours: number | null;
    baselineHours: number | null;
    changePercent: number | null;
  };
  /** Metric 3: shipped features, and those with no missed gate. */
  gates: { shipped: number; clean: number };
  /** Metric 4: refused calls in the period, and those marked as wrongly blocked. */
  blocked: { refused: number; marked: number };
  /** Metric 5: writes-code tokens in the period, and those on servers marked private. */
  privateWriter: { writerTokens: number; privateTokens: number };
  /** One entry per feature, in the order of its first event. */
  features: FeatureFigures[];
}

export interface PilotFiguresInput {
  record: PilotRecord;
  /** The usage records of the kept months (the usage store's read). */
  usage: readonly UsageRecord[];
  /** The clock, in milliseconds since the epoch. */
  now: number;
}

/** The median of a list of numbers, or null for an empty list. */
export function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

const HOUR_MS = 3_600_000;

/** The five metrics' figures, computed from the record and the usage records (AC2 to AC8). */
export function pilotFiguresOf(input: PilotFiguresInput): PilotFigures {
  const { record, now } = input;
  const events = [...record.events].sort((a, b) => a.at - b.at);
  const periodStart = events.length > 0 ? events[0]!.at : null;
  const periodEnd = now;
  const inPeriod = (at: number): boolean =>
    periodStart !== null && at >= periodStart && at <= periodEnd;

  const starts = events.filter((event) => event.kind === 'start');
  const firstStartAt = starts.length > 0 ? starts[0]!.at : null;

  // Per feature, in the order of its first event: the feature's own times, read once.
  const order: string[] = [];
  const byKey = new Map<string, PilotEvent[]>();
  for (const event of events) {
    if (!('feature' in event)) continue;
    const key = `${event.project}\n${event.feature}`;
    if (!byKey.has(key)) {
      byKey.set(key, []);
      order.push(key);
    }
    byKey.get(key)!.push(event);
  }

  const durations: number[] = [];
  let shipped = 0;
  let clean = 0;
  const features: FeatureFigures[] = [];
  for (const key of order) {
    const own = byKey.get(key)!;
    const ready = own.find((event) => event.kind === 'spec-ready');
    const approvals = own.filter((event) => event.kind === 'spec-approved');
    const approval = approvals.length > 0 ? approvals[approvals.length - 1] : undefined;
    const firstApproval = approvals.length > 0 ? approvals[0] : undefined;
    const ship = own.find((event) => event.kind === 'result-approved');
    const done = own.some((event) => event.kind === 'done');

    let readyToApprovedHours: number | null = null;
    if (ready !== undefined && firstApproval !== undefined && inPeriod(firstApproval.at)) {
      if (firstApproval.at >= ready.at) {
        const hours = (firstApproval.at - ready.at) / HOUR_MS;
        readyToApprovedHours = hours;
        durations.push(hours);
      }
    }

    let approvedToShippedHours: number | null = null;
    let gatesOk: boolean | null = null;
    if (ship !== undefined && inPeriod(ship.at)) {
      shipped += 1;
      const passed =
        ship.kind === 'result-approved' &&
        ship.specOk &&
        ship.headOk &&
        approval !== undefined &&
        approval.head !== null;
      gatesOk = passed;
      if (passed) clean += 1;
      if (approval !== undefined && approval.at <= ship.at) {
        approvedToShippedHours = (ship.at - approval.at) / HOUR_MS;
      }
    }
    features.push({ readyToApprovedHours, approvedToShippedHours, gatesOk, done });
  }

  // Metric 1: the first answer, and the hours from the first start to the first ship (the first result approval).
  const firstAnswers = events.filter((event) => event.kind === 'first-ship');
  const answer =
    firstAnswers.length > 0 ? (firstAnswers[0] as { answer: FirstShipAnswer }).answer : null;
  const firstShips = events.filter((event) => event.kind === 'result-approved');
  const firstShipAt = firstShips.length > 0 ? firstShips[0]!.at : null;
  const hoursToShip =
    firstStartAt !== null && firstShipAt !== null && firstShipAt >= firstStartAt
      ? (firstShipAt - firstStartAt) / HOUR_MS
      : null;

  // Metric 2: the median over features approved in the period; the baseline and the change against it.
  const medianHours = medianOf(durations);
  const baselineHours = record.baselineHours;
  const changePercent =
    medianHours !== null && baselineHours !== null
      ? ((medianHours - baselineHours) / baselineHours) * 100
      : null;

  // Metric 4: refused calls, and those whose latest mark is `marked`.
  const refusals = events.filter((event) => event.kind === 'refused' && inPeriod(event.at));
  const latestMark = new Map<number, boolean>();
  for (const event of events) {
    if (event.kind === 'mark') latestMark.set(event.refusedAt, event.marked);
  }
  let marked = 0;
  for (const refusal of refusals) {
    if (latestMark.get(refusal.at) === true) marked += 1;
  }

  // Metric 5: writes-code tokens in the period, and those on servers marked private (the usage store, D69).
  let writerTokens = 0;
  let privateTokens = 0;
  for (const usage of input.usage) {
    if (usage.kind !== 'request' || usage.job !== 'writer' || !inPeriod(usage.at)) continue;
    const tokens = tokensOf(usage);
    writerTokens += tokens;
    if (usage.providerKind === 'private-server') privateTokens += tokens;
  }

  return {
    periodStart,
    periodEnd,
    firstStartAt,
    firstShip: { answer, hoursToShip },
    approval: {
      count: durations.length,
      medianHours,
      baselineHours,
      changePercent,
    },
    gates: { shipped, clean },
    blocked: { refused: refusals.length, marked },
    privateWriter: { writerTokens, privateTokens },
    features,
  };
}

// ---------------------------------------------------------------------------------------------
// The rows the tab shows and the report prints
// ---------------------------------------------------------------------------------------------

/** One metric row: its label, its value text, its target and its word. */
export interface MetricRow {
  number: 1 | 2 | 3 | 4 | 5;
  label: string;
  value: string;
  /** A second line: the hours, the baseline comparison or the counts. Empty when there is none. */
  detail: string;
  target: string;
  word: MetricWord;
}

export const METRIC_LABELS = {
  1: 'First feature shipped without help',
  2: 'Time from spec ready to spec approved',
  3: 'Shipped features without a missed gate',
  4: 'Refused tool calls marked as wrongly blocked',
  5: 'Writes-code tokens on private servers',
} as const;

export const ENTER_BASELINE_TEXT = 'Enter the baseline to compare';

/** A duration in hours with one decimal, in words. */
export function hoursText(hours: number): string {
  return `${hours.toFixed(1)} hours`;
}

/** The percent with no decimals: 83%. */
function percentText(value: number): string {
  return `${Math.round(value)}%`;
}

/** The five metric rows, in the order of the PRD table (AC9). */
export function pilotMetricRowsOf(figures: PilotFigures): MetricRow[] {
  // Metric 1: No meets the target; Yes does not; no answer is no data.
  const first = figures.firstShip;
  const firstWord: MetricWord =
    first.answer === 'no' ? 'On target' : first.answer === 'yes' ? 'Not yet' : 'No data';
  const firstValue =
    first.answer === 'no'
      ? 'No help needed'
      : first.answer === 'yes'
        ? 'Help needed'
        : 'Not answered';
  const firstDetail =
    first.hoursToShip === null ? '' : `First ship after ${hoursText(first.hoursToShip)}`;

  // Metric 2: the median against the baseline; 50% lower or better meets the target.
  const approval = figures.approval;
  let approvalWord: MetricWord = 'No data';
  let approvalDetail = ENTER_BASELINE_TEXT;
  if (
    approval.changePercent !== null &&
    approval.baselineHours !== null &&
    approval.medianHours !== null
  ) {
    const change = approval.changePercent;
    approvalWord = change <= -50 ? 'On target' : 'Not yet';
    const sign = change > 0 ? '+' : change < 0 ? '−' : '';
    approvalDetail = `${sign}${Math.abs(Math.round(change))}% against the baseline of ${hoursText(approval.baselineHours)}`;
  }
  const approvalValue =
    approval.medianHours === null
      ? 'No data'
      : `${hoursText(approval.medianHours)} (median of ${approval.count})`;

  // Metric 3: every shipped feature without a missed gate; the target is 100%.
  const gates = figures.gates;
  const gatePercent = gates.shipped === 0 ? null : (gates.clean / gates.shipped) * 100;
  const gateWord: MetricWord =
    gatePercent === null ? 'No data' : gatePercent === 100 ? 'On target' : 'Not yet';
  const gateValue =
    gatePercent === null
      ? 'No data'
      : `${percentText(gatePercent)} (${gates.clean} of ${gates.shipped})`;

  // Metric 4: marked over refused calls; under 1% is the target.
  const blocked = figures.blocked;
  const blockedPercent = blocked.refused === 0 ? null : (blocked.marked / blocked.refused) * 100;
  const blockedWord: MetricWord =
    blockedPercent === null ? 'No data' : blockedPercent < 1 ? 'On target' : 'Not yet';
  const blockedValue =
    blockedPercent === null
      ? 'No data'
      : `${blockedPercent.toFixed(1)}% (${blocked.marked} of ${blocked.refused})`;

  // Metric 5: writes-code tokens on private servers over all writes-code tokens; at least 60% is the target.
  const writer = figures.privateWriter;
  let privateWord: MetricWord = 'No data';
  let privateValue = 'No data';
  if (writer.writerTokens > 0) {
    if (writer.privateTokens === 0) {
      privateValue = 'Not used';
      privateWord = 'Not yet';
    } else {
      const share = (writer.privateTokens / writer.writerTokens) * 100;
      privateValue = percentText(share);
      privateWord = share >= 60 ? 'On target' : 'Not yet';
    }
  }

  return [
    {
      number: 1,
      label: METRIC_LABELS[1],
      value: firstValue,
      detail: firstDetail,
      target: 'No help needed',
      word: firstWord,
    },
    {
      number: 2,
      label: METRIC_LABELS[2],
      value: approvalValue,
      detail: approvalDetail,
      target: '50% lower than the baseline or better',
      word: approvalWord,
    },
    {
      number: 3,
      label: METRIC_LABELS[3],
      value: gateValue,
      detail: '',
      target: '100%',
      word: gateWord,
    },
    {
      number: 4,
      label: METRIC_LABELS[4],
      value: blockedValue,
      detail: '',
      target: 'Under 1%',
      word: blockedWord,
    },
    {
      number: 5,
      label: METRIC_LABELS[5],
      value: privateValue,
      detail: '',
      target: 'At least 60%',
      word: privateWord,
    },
  ];
}

/** The fixed reasons of a refused call. They never repeat what was sent. */
export const PILOT_REASONS = {
  invalid: 'The change is not valid; nothing was changed.',
  save: 'The change could not be saved; nothing was changed.',
  refusal: 'That blocked call is not in the record; nothing was changed.',
  question: 'The question is no longer open; nothing was changed.',
  read: 'The pilot metrics could not be read.',
  report: 'The pilot report could not be saved.',
} as const;

/** What the Usage and budgets tab shows of the pilot record. The times are text: a date or an ISO time. */
export interface PilotView {
  /** The first record's day as YYYY-MM-DD, or null when there is no record yet. */
  periodStart: string | null;
  /** Today's day as YYYY-MM-DD. */
  periodEnd: string;
  baselineHours: number | null;
  rows: MetricRow[];
  /** The ISO times of the refused calls that are marked as wrongly blocked (AC7). */
  markedRefusals: string[];
}

/** The view of a record at `now`: the rows, the dates and the marks. */
export function pilotViewOf(input: PilotFiguresInput): PilotView {
  const figures = pilotFiguresOf(input);
  const marked: string[] = [];
  const latest = new Map<number, boolean>();
  for (const event of input.record.events) {
    if (event.kind === 'mark') latest.set(event.refusedAt, event.marked);
  }
  for (const [refusedAt, state] of latest) {
    if (state) marked.push(new Date(refusedAt).toISOString());
  }
  return {
    periodStart: figures.periodStart === null ? null : dateText(figures.periodStart),
    periodEnd: dateText(figures.periodEnd),
    baselineHours: figures.approval.baselineHours,
    rows: pilotMetricRowsOf(figures),
    markedRefusals: marked.filter((iso) =>
      input.record.events.some(
        (event) => event.kind === 'refused' && new Date(event.at).toISOString() === iso,
      ),
    ),
  };
}

/** The first-ship question's answer is asked once: shown only for the first feature marked done, and never after an answer. */
export function firstShipQuestionShown(
  record: PilotRecord,
  project: string,
  feature: string,
): boolean {
  if (record.events.some((event) => event.kind === 'first-ship')) return false;
  const dones = record.events
    .filter((event): event is Extract<PilotEvent, { kind: 'done' }> => event.kind === 'done')
    .sort((a, b) => a.at - b.at);
  const first = dones[0];
  return first !== undefined && first.project === project && first.feature === feature;
}

// ---------------------------------------------------------------------------------------------
// The requests the window sends
// ---------------------------------------------------------------------------------------------

/** The largest baseline the field takes, in hours (AC5). */
export const BASELINE_MAX_HOURS = 100_000;

/** The fixed reason a baseline is refused. It never repeats the typed value. */
export const BASELINE_REASON = `Enter a number of hours above zero, up to ${BASELINE_MAX_HOURS.toLocaleString('en-US')}.`;

/** A baseline save: a positive number of hours, or null to clear it (AC5). */
export function parseBaselineRequest(
  raw: unknown,
): { ok: true; hours: number | null } | { ok: false; reason: string } {
  if (!isRecord(raw) || !('hours' in raw)) return { ok: false, reason: BASELINE_REASON };
  const hours = raw['hours'];
  if (hours === null) return { ok: true, hours: null };
  if (
    typeof hours !== 'number' ||
    !Number.isFinite(hours) ||
    hours <= 0 ||
    hours > BASELINE_MAX_HOURS
  ) {
    return { ok: false, reason: BASELINE_REASON };
  }
  return { ok: true, hours };
}

/** A mark or an undo (AC7): the refused call's time as the activity log writes it, and the mark. */
export function parseMarkRequest(raw: unknown): { refusedAt: number; marked: boolean } | null {
  if (!isRecord(raw) || typeof raw['refusedAt'] !== 'string' || !isBoolean(raw['marked']))
    return null;
  const refusedAt = Date.parse(raw['refusedAt']);
  return Number.isFinite(refusedAt) ? { refusedAt, marked: raw['marked'] } : null;
}

/** A first-ship answer (AC4). */
export function parseFirstShipRequest(raw: unknown): FirstShipAnswer | null {
  return isRecord(raw) && isFirstShipAnswer(raw['answer']) ? raw['answer'] : null;
}

// ---------------------------------------------------------------------------------------------
// The report
// ---------------------------------------------------------------------------------------------

/** The report's header facts: the app version and the OS name. Nothing else is taken from the machine. */
export interface PilotReportFacts {
  appVersion: string;
  osName: string;
}

/** The OS name the report prints: the name of the platform, and nothing about the machine itself. */
export function pilotOsNameOf(platform: string): string {
  if (platform === 'win32') return 'Windows';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return 'Other';
}

function dateText(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/** The export file name for a day (AC10). */
export function pilotReportFileName(now: number): string {
  return `sdd-harness-pilot-report-${dateText(now)}.md`;
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, '/').replace(/\r?\n/g, ' ');
}

/** The Markdown report (AC10): counts, targets, words and one row per feature, with no name, path, prompt or target. */
export function pilotReportText(figures: PilotFigures, facts: PilotReportFacts): string {
  const rows = pilotMetricRowsOf(figures);
  const lines: string[] = [];
  lines.push('# SDD Harness pilot report', '');
  lines.push(`- App version: ${escapeCell(facts.appVersion)}`);
  lines.push(`- Operating system: ${escapeCell(facts.osName)}`);
  const period =
    figures.periodStart === null
      ? 'No records yet'
      : `${dateText(figures.periodStart)} to ${dateText(figures.periodEnd)}`;
  lines.push(`- Period: ${period}`);
  lines.push(
    '',
    'This report holds counts and times only: no code, prompts, file paths, branch, project, feature, model or provider names, and no tool targets.',
    '',
    '## The five metrics',
    '',
    '| Metric | Value | Target | Result |',
    '| --- | --- | --- | --- |',
  );
  for (const row of rows) {
    const value = row.detail === '' ? row.value : `${row.value}; ${row.detail}`;
    lines.push(
      `| ${row.number}. ${escapeCell(row.label)} | ${escapeCell(value)} | ${escapeCell(row.target)} | ${row.word} |`,
    );
  }
  lines.push('', '## Features', '');
  if (figures.features.length === 0) {
    lines.push('No feature has a record yet.');
  } else {
    lines.push(
      '| Feature | Spec ready to approved | Approved to shipped | Gate checks passed | Marked done |',
      '| --- | --- | --- | --- | --- |',
    );
    figures.features.forEach((feature, index) => {
      const readyText =
        feature.readyToApprovedHours === null ? '-' : hoursText(feature.readyToApprovedHours);
      const shipText =
        feature.approvedToShippedHours === null ? '-' : hoursText(feature.approvedToShippedHours);
      const gateText = feature.gatesOk === null ? '-' : feature.gatesOk ? 'Yes' : 'No';
      lines.push(
        `| Feature ${index + 1} | ${readyText} | ${shipText} | ${gateText} | ${feature.done ? 'Yes' : 'No'} |`,
      );
    });
  }
  return `${lines.join('\n')}\n`;
}
