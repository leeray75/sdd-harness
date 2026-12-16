import { Button } from './Button';
import './UnreachableBanner.css';

export interface UnreachableBannerProps {
  /** The read-only text: the Workspace's and Builds' fixed sentence. */
  text: string;
  /** A reconnect is running: Reconnect shows its spinner (G5). */
  busy: boolean;
  /** The reason Reconnect was refused, or null. */
  refusal: string | null;
  onReconnect: () => void;
  /** A hook class for the page that draws the banner (its e2e and layout hooks). */
  className?: string;
}

/** The red panel for an environment that cannot be reached: the read-only text, Reconnect, and the reason if Reconnect is
   refused (p9-states, G7). The Workspace and Builds both draw it. */
export function UnreachableBanner({
  text,
  busy,
  refusal,
  onReconnect,
  className,
}: UnreachableBannerProps) {
  const classes = ['unreachable-banner', className].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      <p className="unreachable-banner__text">{text}</p>
      <Button variant="secondary" size="small" busy={busy} onClick={onReconnect}>
        Reconnect
      </Button>
      {refusal === null ? null : (
        <p role="alert" className="unreachable-banner__alert">
          {refusal}
        </p>
      )}
    </div>
  );
}
