import { useCallback, useEffect, useState } from 'react';
import { checkResultText, type UpdateResult, type UpdateSnapshot } from '../../shared/app-update';

// The update snapshot for the shell (p9-auto-update, AC6). It reads the state once at start and then follows each pushed
// change. A read that a push has overtaken is dropped, so an older answer never replaces a newer snapshot. A bridge that
// throws leaves the snapshot as it is. Returns null until the first snapshot arrives.

export function useUpdateSnapshot(): UpdateSnapshot | null {
  const [snapshot, setSnapshot] = useState<UpdateSnapshot | null>(null);
  useEffect(() => {
    let live = true;
    let pushed = false;
    let remove: (() => void) | null = null;
    try {
      remove = window.harness.update.onChanged((next) => {
        pushed = true;
        if (live) setSnapshot(next);
      });
    } catch {
      remove = null;
    }
    void (async () => {
      try {
        const answer = await window.harness.update.state();
        if (live && !pushed && answer.ok) setSnapshot(answer.snapshot);
      } catch {
        // The window keeps its last snapshot; the next push brings a new one.
      }
    })();
    return () => {
      live = false;
      remove?.();
    };
  }, []);
  return snapshot;
}

/** The fixed text when the check call itself fails. */
const CHECK_FAILED_TEXT = "Couldn't check for updates.";

export interface UpdateCheck {
  /** The result of the last check the user asked for, once it has finished; null before that. */
  status: string | null;
  /** Checks now. The result arrives when the snapshot shows a finished check (AC7). */
  check: () => void;
}

/**
 * The on-demand check for the menu and the Updates section (p9-auto-update, AC7). A check is finished when the snapshot's
 * last-check time moves past the time the check started from, so a result that was already there is not shown again. A check
 * the call refuses shows its reason at once.
 */
export function useUpdateCheck(snapshot: UpdateSnapshot | null): UpdateCheck {
  const [request, setRequest] = useState<CheckRequest | null>(null);
  const check = useCallback(() => {
    setRequest({ baseline: snapshot?.lastCheckedAt ?? null, refusal: null });
    void (async () => {
      let result: UpdateResult;
      try {
        result = await window.harness.update.check();
      } catch {
        result = { ok: false, reason: CHECK_FAILED_TEXT };
      }
      if (!result.ok) {
        setRequest((prev) => ({ baseline: prev?.baseline ?? null, refusal: result.reason }));
      }
    })();
  }, [snapshot]);
  return { status: statusOf(request, snapshot), check };
}

/** One check the user asked for: the last-check time it started from, and the reason it was refused, if it was. */
interface CheckRequest {
  baseline: number | null;
  refusal: string | null;
}

/** The status a request shows now: its refusal, or the finished check's text once the last-check time has moved on. */
function statusOf(request: CheckRequest | null, snapshot: UpdateSnapshot | null): string | null {
  if (request === null) return null;
  if (request.refusal !== null) return request.refusal;
  if (snapshot === null || snapshot.lastCheckedAt === request.baseline) return null;
  return checkResultText(snapshot);
}
