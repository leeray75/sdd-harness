import { useId, type ReactNode } from 'react';
import { Button } from '../components/Button';
import './WhoDoesWhatCard.css';

// The "Who does what" card (p6-build-start, D59, Design §7 step 4, Flow3Approved): drawn in the linked session's chat at
// spec-approved, after the last line, and not saved. Three rows name the job, the model and a Change button. Change is
// disabled until phase 8 (Models and settings), and the reason is shown in the card. The subtitle says the models come
// from the app's dev model, because the project defaults come with phase 8.

/** The fixed texts of the card. */
export const WHO_DOES_WHAT_TEXTS = {
  heading: 'Who does what',
  subtitle: "from the app's dev model",
  noModel: 'No model connected',
  change: 'Change',
  changeReason: 'Choosing models comes with Models and settings',
  jobs: ['Writes code', 'Reviews code', 'Reads big files'],
} as const;

export interface WhoDoesWhatCardProps {
  /** The model's name, or null when none is connected. */
  modelName: string | null;
  /** True when no model is connected: the rows then say so. */
  noModel: boolean;
}

export function WhoDoesWhatCard({ modelName, noModel }: WhoDoesWhatCardProps): ReactNode {
  const headingId = useId();
  const reasonId = useId();
  const model = noModel || modelName === null ? WHO_DOES_WHAT_TEXTS.noModel : modelName;
  return (
    <section className="who-card" aria-labelledby={headingId}>
      <header className="who-card__head">
        <h3 id={headingId} className="who-card__title">
          {WHO_DOES_WHAT_TEXTS.heading}
        </h3>
        <p className="who-card__sub">{WHO_DOES_WHAT_TEXTS.subtitle}</p>
      </header>
      <ul className="who-card__rows">
        {WHO_DOES_WHAT_TEXTS.jobs.map((job) => (
          <li key={job} className="who-card__row">
            <span className="who-card__job">{job}</span>
            <span className="who-card__model">{model}</span>
            <Button
              variant="secondary"
              size="small"
              disabled
              title={WHO_DOES_WHAT_TEXTS.changeReason}
              aria-describedby={reasonId}
            >
              {WHO_DOES_WHAT_TEXTS.change}
            </Button>
          </li>
        ))}
      </ul>
      <p id={reasonId} className="who-card__reason">
        {WHO_DOES_WHAT_TEXTS.changeReason}
      </p>
    </section>
  );
}
