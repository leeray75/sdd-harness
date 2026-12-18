// The pilot section's view rules (p9-pilot-metrics, AC5, AC9, AC10): the texts the section shows, the class of each result
// word, the reading of the baseline field, and the announcement of an export. Pure: no React or DOM API, so the rules are
// unit tested. The words reuse the usage levels' colours, and each word is also written out (AC10 of p9-usage-page).

import {
  BASELINE_MAX_HOURS,
  BASELINE_REASON,
  PILOT_REASONS,
  type MetricWord,
  type PilotView,
} from '../../shared/pilot-metrics';

/** The fixed texts of the section. */
export const PILOT_TEXTS = {
  heading: 'Pilot metrics',
  note: 'The counts stay on this computer. Export pilot report makes one file you can send by hand.',
  loading: 'Loading the pilot metrics',
  failed: PILOT_REASONS.read,
  noRecords: 'No records yet',
  baseline: 'Baseline median (hours)',
  saveBaseline: 'Save baseline',
  clearBaseline: 'Clear baseline',
  baselineSaved: 'Baseline saved',
  baselineCleared: 'Baseline cleared',
  exportButton: 'Export pilot report',
  exported: 'Pilot report saved',
  metric: 'Metric',
  value: 'Value',
  target: 'Target',
  result: 'Result',
} as const;

/** The class of a result word: the usage levels' colours. A word is always shown as text as well (AC10). */
export function wordClassOf(word: MetricWord): string {
  if (word === 'On target') return 'usage__level usage__level--on-track';
  if (word === 'Not yet') return 'usage__level usage__level--warning';
  return 'usage__level';
}

/** The period line: `From 2026-12-01 to 2026-12-18`, or the no-records text before the first record. */
export function periodTextOf(view: PilotView): string {
  if (view.periodStart === null) return PILOT_TEXTS.noRecords;
  return `From ${view.periodStart} to ${view.periodEnd}`;
}

/** The reading of the baseline field: a positive number of hours, empty to clear, or a fixed reason. */
export function baselineFieldOf(
  text: string,
): { ok: true; hours: number | null } | { ok: false; reason: string } {
  const typed = text.trim();
  if (typed === '') return { ok: true, hours: null };
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(typed)) return { ok: false, reason: BASELINE_REASON };
  const hours = Number(typed);
  if (!Number.isFinite(hours) || hours <= 0 || hours > BASELINE_MAX_HOURS) {
    return { ok: false, reason: BASELINE_REASON };
  }
  return { ok: true, hours };
}

/** The text the field shows for a saved baseline: empty when none is entered. */
export function baselineFieldTextOf(hours: number | null): string {
  return hours === null ? '' : String(hours);
}
