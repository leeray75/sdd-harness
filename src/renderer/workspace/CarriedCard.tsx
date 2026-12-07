import { useId, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { NEXT_FEATURE_TEXTS } from '../../shared/next-feature';
import './CarriedCard.css';

// The carried card (p6-next-feature-and-walk, D61, AC5): the summary of a closed feature, drawn as plain text. On the New
// feature screen it has a Remove button that drops the carry; at the top of a carried session it is read-only.

export interface CarriedCardProps {
  /** The closed feature's slug. */
  feature: string;
  /** The carried text, shown as plain text. */
  summary: string;
  /** Drops the carry. Absent in a session, where the card is read-only. */
  onRemove?: () => void;
}

export function CarriedCard({ feature, summary, onRemove }: CarriedCardProps): ReactNode {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="carried-card">
      <h3 id={headingId} className="carried-card__title">
        {NEXT_FEATURE_TEXTS.carriedFrom(feature)}
      </h3>
      <p className="carried-card__text">{summary}</p>
      {onRemove === undefined ? null : (
        <div className="carried-card__actions">
          <Button variant="ghost" size="small" onClick={onRemove}>
            Remove
          </Button>
        </div>
      )}
    </section>
  );
}
