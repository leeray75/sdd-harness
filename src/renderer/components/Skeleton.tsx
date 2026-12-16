import './Skeleton.css';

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

/** Still bars in the shape of what is coming (p9-states, G2). The bars are hidden from screen readers; the status line beside
   them carries the loading text for them. The bars appear 200 ms after they are drawn, by CSS only (Skeleton.css). */
export function Skeleton({ label, shape = 'line', count = 1, className }: SkeletonProps) {
  const classes = ['skeleton', className].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      <div className="skeleton__bars" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <span key={index} className={`skeleton__bar skeleton__bar--${shape}`} />
        ))}
      </div>
      <p role="status" className="sr-only">
        {label}
      </p>
    </div>
  );
}
