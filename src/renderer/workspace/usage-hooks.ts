import { useEffect, useState } from 'react';
import type { UsageFigures } from '../../shared/usage';

// The window's side of the usage figures (p9-usage-tracking, G7): a feature's figures from the `harness:usage` call, read again
// when main pushes a change of that feature's figures or its build, and a clock that moves once a second only while a step is
// running. Neither is an announced region: the figures are plain text in the cards.

/**
 * The time now in milliseconds, moved once a second while `active`; it stays still otherwise. A reader clamps a `now` that is
 * older than the start it counts from (liveTotal), so the first second after a start shows no elapsed time yet.
 */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/**
 * The figures of one feature, or null until the first read of that feature has come back or when none is in view. A failed
 * read leaves the figures empty, so the cards show no line.
 */
export function useUsageFigures(
  project: string | null,
  feature: string | null,
): UsageFigures | null {
  const [read, setRead] = useState<{ key: string; figures: UsageFigures | null } | null>(null);
  const key = project !== null && feature !== null ? `${project}/${feature}` : null;
  useEffect(() => {
    if (project === null || feature === null || key === null) return;
    let live = true;
    const load = () => {
      window.harness.usage.get({ project, feature }).then(
        (figures) => {
          if (live) setRead({ key, figures });
        },
        () => {
          if (live) setRead({ key, figures: null });
        },
      );
    };
    load();
    const offUsage = window.harness.usage.onChanged((event) => {
      if (event.project === project && event.feature === feature) load();
    });
    // A step starting or ending changes the running step's start, which the build's own push reports.
    const offBuild = window.harness.build.onChanged((event) => {
      if (event.project === project && event.feature === feature) load();
    });
    return () => {
      live = false;
      offUsage();
      offBuild();
    };
  }, [project, feature, key]);
  return read !== null && read.key === key ? read.figures : null;
}
