import { useEffect, useRef } from 'react';
import { announceOnce } from '../shell/announcer';
import './Skeleton.css';

/** The bars appear after this wait (Skeleton.css); the loading text is read only if the skeleton is still there then. */
const SHOW_AFTER_MS = 200;

/** line: one text line. row: a list row. card: a card. The shapes are the design's own sizes (Skeleton.css). */
export type SkeletonShape = 'line' | 'row' | 'card';

export interface SkeletonProps {
  /** The loading text a screen reader hears, the same line the screen showed before (p9-states, G2). */
  label: string;
  shape?: SkeletonShape;
  /** How many bars of the shape to draw. */
  count?: number;
  className?: string;
}

/** Still bars in the shape of what is coming (p9-states, G2). The bars are hidden from screen readers; the loading text is read
   through the announcer after the 200 ms wait, when the bars show (p9-accessibility, G5). The bars appear 200 ms after they are
   drawn, by CSS only (Skeleton.css). */
export function Skeleton({ label, shape = 'line', count = 1, className }: SkeletonProps) {
  const classes = ['skeleton', className].filter(Boolean).join(' ');
  // The loading text goes to the announcer only if the skeleton is still on the page after its 200 ms wait, and only if the
  // skeleton shows: a page that is hidden (the Workspace under another page) is silent, as a live region in it always was (G5,
  // O3). Skeletons with the same text at the same time are read once (announceOnce).
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const element = root.current;
      if (element !== null && element.checkVisibility()) announceOnce(label);
    }, SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [label]);
  return (
    <div className={classes} ref={root}>
      <div className="skeleton__bars" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <span key={index} className={`skeleton__bar skeleton__bar--${shape}`} />
        ))}
      </div>
      <p className="sr-only">{label}</p>
    </div>
  );
}
