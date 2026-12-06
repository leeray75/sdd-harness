import { useId, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import type { NextBarOutcome } from './NextBar';
import './ShippedCard.css';

// The shipped card (p6-review-and-ship, D60, Design §8): drawn under the "Marked as done" receipt. It names the feature, lists
// the follow-ups from SUMMARY.md (its runtime checks and open issues), and copies the child ticket draft.

export interface ShippedCardProps {
  feature: string;
  /** SUMMARY.md's runtime checks and open issues. Empty when there are none. */
  followUps: string[];
  /** Copies SUBTASK.md's text. */
  onCopyTicket: () => Promise<NextBarOutcome>;
}

export function ShippedCard({ feature, followUps, onCopyTicket }: ShippedCardProps): ReactNode {
  const headingId = useId();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function copy(): Promise<void> {
    setRefusal(null);
    setCopied(false);
    const result = await onCopyTicket();
    if (result.ok) setCopied(true);
    else setRefusal(result.reason);
  }

  return (
    <section aria-labelledby={headingId} className="shipped-card">
      <h3 id={headingId} className="shipped-card__title">
        {feature} shipped
      </h3>
      <p className="shipped-card__label">Follow-ups</p>
      {followUps.length === 0 ? (
        <p className="shipped-card__none">No follow-ups</p>
      ) : (
        <ul className="shipped-card__list">
          {followUps.map((item, index) => (
            <li key={`${index}-${item}`}>{item}</li>
          ))}
        </ul>
      )}
      <div className="shipped-card__actions">
        <Button variant="primary" size="small" onClick={() => void copy()}>
          Copy ticket
        </Button>
        {copied ? (
          <span role="status" className="shipped-card__status">
            Copied
          </span>
        ) : null}
      </div>
      {refusal === null ? null : (
        <p role="alert" className="shipped-card__alert">
          {refusal}
        </p>
      )}
    </section>
  );
}
