import { useId } from 'react';
import { Button, type ButtonSize } from '../components/Button';

export interface LaterActionProps {
  label: string;
  /** decision: the amber gate style (design-notes §6); normal: secondary. */
  tone: 'decision' | 'normal';
  /** The fixed reason it is disabled: the title, and a screen-reader description. */
  reason: string;
  size?: ButtonSize;
}

/**
 * A visible action that is not wired in this subtask (Design §1, §7): a real disabled button, with the reason as its
 * title and as an sr-only description.
 */
export function LaterAction({ label, tone, reason, size = 'small' }: LaterActionProps) {
  const descriptionId = useId();
  return (
    <>
      <Button
        variant={tone === 'decision' ? 'gate' : 'secondary'}
        size={size}
        disabled
        title={reason}
        aria-describedby={descriptionId}
      >
        {label}
      </Button>
      <span id={descriptionId} className="sr-only">
        {reason}
      </span>
    </>
  );
}
