import type { ReactNode } from 'react';
import type { ShipState } from '../../shared/bridge';
import './ShipReply.css';

// The ship reply (p6-review-and-ship, D60, Design §8): drawn under the "Approved the result" receipt, from the documents
// read's ship facts. Three lines: the commit, the push, and the child ticket draft.

export interface ShipReplyProps {
  ship: ShipState;
  /** The message that was committed: the one approved, else the proposed one; null when unknown. */
  message: string | null;
}

export function ShipReply({ ship, message }: ShipReplyProps): ReactNode {
  return (
    <section aria-label="Ship reply" className="ship-reply">
      {ship.commit === null ? null : (
        <p className="ship-reply__line">
          Committed <code className="ship-reply__code">{ship.commit}</code>
          {message === null ? null : (
            <>
              {' · '}
              <code className="ship-reply__code">{message}</code>
            </>
          )}
        </p>
      )}
      {ship.pushed === true ? (
        <p className="ship-reply__line">
          Pushed <code className="ship-reply__code">{ship.branch ?? '—'}</code>
        </p>
      ) : (
        <p className="ship-reply__line ship-reply__line--alert">
          The push failed; the commit is kept
        </p>
      )}
      <p className="ship-reply__line">Child ticket draft ready to copy</p>
    </section>
  );
}
