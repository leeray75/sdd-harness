import type { ReactNode } from 'react';
import './ChatBlocks.css';

// The event line (p5-chat-blocks, D53, Design §6): centred text between two rules, with an icon. Its text is one of the
// fixed texts of shared/chat-run.ts; the chat list chooses it.

export interface EventLineProps {
  text: string;
}

export function EventLine({ text }: EventLineProps): ReactNode {
  return (
    <div className="event-line">
      <span className="event-line__rule" aria-hidden="true" />
      <span className="event-line__text">
        <svg
          className="event-line__icon"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l2.5 2" />
        </svg>
        <span>{text}</span>
      </span>
      <span className="event-line__rule" aria-hidden="true" />
    </div>
  );
}
