import { Button } from './Button';
import './LoadFailed.css';

export interface LoadFailedProps {
  /** The fixed failure sentence, for example "The projects could not be loaded.". */
  text: string;
  /** Reads again. The button keeps its label, and the read is the caller's. */
  onTryAgain: () => void;
  /** A hook class for the page that draws it. */
  className?: string;
}

/** A read that failed: an alert with its sentence and a Try again button (p9-states, G3 and G4). */
export function LoadFailed({ text, onTryAgain, className }: LoadFailedProps) {
  const classes = ['load-failed', className].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      <p role="alert" className="load-failed__text">
        {text}
      </p>
      <Button variant="secondary" size="small" onClick={onTryAgain}>
        Try again
      </Button>
    </div>
  );
}
