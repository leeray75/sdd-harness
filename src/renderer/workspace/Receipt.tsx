import type { ReactNode } from 'react';
import './ChatBlocks.css';

// The click receipt (p5-chat-blocks, D53, Design §6): a right-aligned pill with a check that says what the user chose.
// The blue tone is used now; the amber and green tones are for phase 6's human-only actions and approvals.

export type ReceiptTone = 'blue' | 'amber' | 'green';

export interface ReceiptProps {
  /** The text of the receipt, shown as plain text. */
  text: string;
  tone?: ReceiptTone;
}

export function Receipt({ text, tone = 'blue' }: ReceiptProps): ReactNode {
  return (
    <span className={`receipt receipt--${tone}`}>
      <svg
        className="receipt__icon"
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
      >
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      <span>{text}</span>
    </span>
  );
}
