import { useCallback, useEffect, useState } from 'react';
import { PILOT_REASONS } from '../../shared/pilot-metrics';
import { announce } from '../shell/announcer';

// The "Mark as wrongly blocked" state of the Activity panel (p9-pilot-metrics, AC7, D73). The marks live in the pilot record,
// so they survive Start build and a reload of the page: the hook reads the record when it opens and again after each change,
// and a mark or an undo goes through the bridge. Each change is announced through the announcer (D72).

/** The texts of the mark and its undo. */
export const PILOT_MARK_TEXTS = {
  mark: 'Mark as wrongly blocked',
  marked: 'Marked as wrongly blocked',
  undo: 'Undo',
  announceMarked: 'Marked as wrongly blocked',
  announceUndone: 'Mark undone',
} as const;

/** The marks the Activity panel shows: the refused calls' times that are marked, and the change of one. */
export interface PilotMarks {
  /** The ISO times (the activity lines' `at`) of the refused calls marked as wrongly blocked. */
  marked: ReadonlySet<string>;
  /** Marks a refused call (`true`) or undoes the mark (`false`). */
  setMark(refusedAt: string, marked: boolean): void;
}

/** The marks of the record, read when the panel opens and after each change of the record. */
export function usePilotMarks(): PilotMarks {
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set<string>());

  useEffect(() => {
    let live = true;
    const read = () => {
      window.harness.pilot.read().then(
        (answer) => {
          if (live && answer.ok) setMarked(new Set(answer.view.markedRefusals));
        },
        () => undefined,
      );
    };
    read();
    const off = window.harness.pilot.onChanged(read);
    return () => {
      live = false;
      off();
    };
  }, []);

  const setMark = useCallback((refusedAt: string, next: boolean) => {
    window.harness.pilot.markBlocked(refusedAt, next).then(
      (result) => {
        if (!result.ok) {
          announce(result.reason);
          return;
        }
        announce(next ? PILOT_MARK_TEXTS.announceMarked : PILOT_MARK_TEXTS.announceUndone);
      },
      () => announce(PILOT_REASONS.save),
    );
  }, []);

  return { marked, setMark };
}
