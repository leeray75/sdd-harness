import { useId, type ReactNode } from 'react';
import { Button } from '../components/Button';
import type { ProjectModelState } from '../../shared/chat-run';
import {
  CHANGE_MODELS_REASON,
  NOT_USED_YET_TEXT,
  SOURCE_SUBTITLE,
  jobRowOf,
  modelCellOf,
} from '../../shared/model-view';
import './WhoDoesWhatCard.css';

// The "Who does what" card (p6-build-start, D59, Design §7 step 4, Flow3Approved; p8-routing-and-self-hosted-only, G7):
// drawn in the linked session's chat at spec-approved, after the last line, and not saved. Three rows name the job, the
// model and a Change button. Each job shows its own model (routing, G1), or its refusal text in its row. The subtitle
// names the source of the project's models. Change stays disabled, with its reason, until Models and agents changes a
// job's model from the Workspace (the Change button's picker is not built, D67). Reads big files has no job yet.

/** The fixed texts of the card. */
export const WHO_DOES_WHAT_TEXTS = {
  heading: 'Who does what',
  change: 'Change',
  changeReason: CHANGE_MODELS_REASON,
  jobs: ['Writes code', 'Reviews code', 'Reads big files'],
  notUsed: NOT_USED_YET_TEXT,
} as const;

export interface WhoDoesWhatCardProps {
  /** The project's model rows and source (G6), or null when the state is not read yet. */
  models: ProjectModelState | null;
}

export function WhoDoesWhatCard({ models }: WhoDoesWhatCardProps): ReactNode {
  const headingId = useId();
  const reasonId = useId();
  const subtitle = models === null ? SOURCE_SUBTITLE.defaults : SOURCE_SUBTITLE[models.source];
  // The rows: Writes code is the writer, Reviews code the reviewer, and Reads big files has no job yet.
  const cells: readonly string[] = [
    modelCellOf(jobRowOf(models, 'writer')),
    modelCellOf(jobRowOf(models, 'reviewer')),
    WHO_DOES_WHAT_TEXTS.notUsed,
  ];
  return (
    <section className="who-card" aria-labelledby={headingId}>
      <header className="who-card__head">
        <h3 id={headingId} className="who-card__title">
          {WHO_DOES_WHAT_TEXTS.heading}
        </h3>
        <p className="who-card__sub">{subtitle}</p>
      </header>
      <ul className="who-card__rows">
        {WHO_DOES_WHAT_TEXTS.jobs.map((job, index) => (
          <li key={job} className="who-card__row">
            <span className="who-card__job">{job}</span>
            <span className="who-card__model">{cells[index]}</span>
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
