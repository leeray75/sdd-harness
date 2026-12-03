import type { ReactNode } from 'react';
import type { ChatStep } from '../../shared/chat-sessions';
import './ChatBlocks.css';

// The progress steps of a reply (p5-chat-blocks, D53, Design §6): rows at the top of the reply. A done step has a check,
// a refused one (ok false) a muted cross, and the current step of a live reply a spinner. The `+<n> more` step is plain
// text. The list is busy while the reply is written.

/** The last step of a reply that holds back the rest: `+<n> more`. */
const MORE_STEP = /^\+\d+ more$/;

export interface ProgressStepsProps {
  steps: readonly ChatStep[];
  /** True while the reply is being written: the last step is then the current one. */
  live: boolean;
}

export function ProgressSteps({ steps, live }: ProgressStepsProps): ReactNode {
  if (steps.length === 0) return null;
  return (
    <ol className="progress-steps" aria-label="Progress" aria-busy={live || undefined}>
      {steps.map((step, at) => {
        if (MORE_STEP.test(step.text)) {
          return (
            <li key={`more-${at}`} className="progress-steps__more">
              {step.text}
            </li>
          );
        }
        const current = live && at === steps.length - 1 && step.ok;
        if (current) {
          return (
            <li key={`step-${at}`} className="progress-steps__row" aria-busy="true">
              <span className="progress-steps__spinner" aria-hidden="true" />
              <span>{step.text}</span>
            </li>
          );
        }
        if (!step.ok) {
          return (
            <li key={`step-${at}`} className="progress-steps__row progress-steps__row--refused">
              <svg
                className="progress-steps__icon"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
              <span>{step.text}</span>
            </li>
          );
        }
        return (
          <li key={`step-${at}`} className="progress-steps__row">
            <svg
              className="progress-steps__icon"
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
            <span>{step.text}</span>
          </li>
        );
      })}
    </ol>
  );
}
