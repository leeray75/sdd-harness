import type { ReactNode } from 'react';
import type { StepperItem } from '../../shared/stage-stepper';

// The stage stepper under the feature name (p6-stepper-and-header, Design §2 and §6, docs/design-notes.md §6): six
// numbered dots with a label and a one-line status under each, joined by short lines. A done item has a check on a green
// soft dot, the current one a filled dot (blue, or amber while it waits on the user), a future one a grey outline. The
// status is text as well as colour. Nothing here animates. The items come from stepperOf (src/shared/stage-stepper.ts).

export interface StageStepperProps {
  items: readonly StepperItem[];
}

/** The check of a done item, drawn with the current colour so the token sets it. */
function Check(): ReactNode {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

export function StageStepper({ items }: StageStepperProps): ReactNode {
  return (
    <ol aria-label="Progress" className="stage-stepper">
      {items.map((item, index) => {
        const last = index === items.length - 1;
        const current = item.state === 'current';
        return (
          <li
            key={item.stage}
            className={`stage-stepper__item stage-stepper__item--${item.state}`}
            aria-current={current ? 'step' : undefined}
          >
            <span className={`stage-stepper__dot stage-stepper__dot--${item.tone}`}>
              {item.state === 'done' ? <Check /> : item.number}
            </span>
            <span className="stage-stepper__text">
              <span className="stage-stepper__label">{item.label}</span>
              <span className={`stage-stepper__status stage-stepper__status--${item.tone}`}>
                {item.status}
              </span>
            </span>
            {last ? null : (
              <span
                className={`stage-stepper__line${item.state === 'done' ? ' stage-stepper__line--done' : ''}`}
                aria-hidden="true"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
