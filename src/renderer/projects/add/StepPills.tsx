import { stepPills, type WizardStep } from './view';

/** The two step pills (D49). A done step is green with a check, the current one blue, a future one dashed. Not clickable. */
export function StepPills({ step }: { step: WizardStep }) {
  return (
    <ol aria-label="Steps" className="add-steps">
      {stepPills(step).map((pill, index) => (
        <li
          key={pill.label}
          aria-current={pill.state === 'current' ? 'step' : undefined}
          className={`add-step add-step--${pill.state}`}
        >
          {pill.state === 'done' ? (
            <span aria-hidden="true" className="add-step__mark">
              ✓
            </span>
          ) : (
            <span aria-hidden="true" className="add-step__mark">
              {index + 1}
            </span>
          )}
          <span>{pill.label}</span>
          {pill.state === 'done' ? <span className="sr-only"> (done)</span> : null}
        </li>
      ))}
    </ol>
  );
}
