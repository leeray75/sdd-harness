import { PILOT_REASONS } from '../../shared/pilot-metrics';
import { announce } from './announcer';

// The pilot report export as the action menu runs it (p9-pilot-metrics, AC10, AC11). It is the same call as the Usage and
// budgets tab's button: main opens the save dialog and writes one file. A saved file and a failure are announced (D72); a
// cancel writes nothing and says nothing.

/** The announced text of a saved report (AC10). */
export const PILOT_EXPORTED_TEXT = 'Pilot report saved';

/** Runs the export and announces its outcome. Resolves to what happened, for a caller that wants to show it. */
export async function exportPilotReport(): Promise<'saved' | 'cancelled' | 'failed'> {
  try {
    const result = await window.harness.pilot.exportReport();
    if (!result.ok) {
      announce(result.reason);
      return 'failed';
    }
    if (result.saved) {
      announce(PILOT_EXPORTED_TEXT);
      return 'saved';
    }
    return 'cancelled';
  } catch {
    announce(PILOT_REASONS.report);
    return 'failed';
  }
}
