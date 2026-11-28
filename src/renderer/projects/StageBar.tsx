import { stageAriaLabel, stageSegments } from '../../shared/project-overview';
import type { StageView } from '../../shared/workflow';
import './StageBar.css';

/** The six-segment stage bar of a card. The accessible name is the stage, for example "Stage: Spec, 3 of 6". */
export function StageBar({ view }: { view: StageView }) {
  const segments = stageSegments(view);
  return (
    <span className="stage-bar" role="img" aria-label={stageAriaLabel(view)}>
      {segments.map((segment, index) => (
        <span key={index} className={`stage-bar__segment stage-bar__segment--${segment}`} />
      ))}
    </span>
  );
}
