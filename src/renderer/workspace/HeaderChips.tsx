import type { ReactNode } from 'react';
import { LOCK_TEXTS, type LockState } from '../../shared/stage-stepper';

// The two chips beside the feature name (p6-stepper-and-header, D56, Design §2 and §6): the lock chip says whether code
// changes are allowed, and the ticket chip shows the SPECS.md ticket. The ticket is a button that opens the issue only when
// it is an issue of the project's repository (issueNumberFor); otherwise it is plain text. Icons are decorative.

/** The lock chip. The allowed state uses the open lock and the green tokens; the locked state the neutral chip tokens. */
export function LockChip({ state }: { state: LockState }): ReactNode {
  return (
    <span className={`header-chip header-chip--lock header-chip--${state}`}>
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
        focusable="false"
      >
        <rect x="4" y="10" width="16" height="11" rx="2" />
        {state === 'allowed' ? (
          <path d="M8 10V7a4 4 0 0 1 7.5-1" />
        ) : (
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        )}
      </svg>
      {LOCK_TEXTS[state]}
    </span>
  );
}

export interface TicketChipProps {
  /** The SPECS.md ticket, as the overview keeps it (ticketTextOf). */
  ticket: string;
  /** True when the ticket is an issue of the project's repository, so the chip opens it. */
  opensIssue: boolean;
  onOpen: () => void;
}

/** The ticket chip: a button with the external-link icon when it opens the issue, else plain text with no icon. */
export function TicketChip({ ticket, opensIssue, onOpen }: TicketChipProps): ReactNode {
  if (!opensIssue) {
    return <span className="header-chip header-chip--ticket">{ticket}</span>;
  }
  return (
    <button
      type="button"
      className="header-chip header-chip--ticket header-chip--button"
      aria-label={`Open ${ticket} on GitHub`}
      onClick={onOpen}
    >
      {ticket}
      <svg
        width="11"
        height="11"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
      </svg>
    </button>
  );
}
