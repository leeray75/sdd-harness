import type { ReactNode } from 'react';
import { Button } from '../components/Button';
import type { FeatureBuild } from '../../shared/bridge';
import { liveTotal, timeAndCostText, type UsageView } from '../../shared/usage';
import './BuildCard.css';

// The build card (p6-build-start, D59, Design §7 step 5, Flow4Building): drawn under the latest "Started the build"
// receipt of the feature, from the build's documents read. It shows one card per round up to the limit (done rounds with
// their verdict, the live round outlined in blue with its phase, and the later rounds dashed), the tasks' progress bar,
// and See every step. After the build the live outline is gone and the outcome line shows. The time and the cost of the build sit
// beside the title (p9-usage-tracking, G7, Flow4Building): the working time counts up while a step runs, and a build with no
// usage records shows no line.

/** The fixed texts of the card. */
export const BUILD_CARD_TEXTS = {
  heading: 'Build',
  seeEverySteps: 'See every step',
  progressLabel: 'Tasks',
  verdict: { PASS: 'passed', ISSUES: 'found issues' } as const,
  paused: { you: 'Paused by you', 'spec problem': 'Paused on a spec problem' } as const,
  writing: 'Writing code',
  reviewing: 'Reviewing',
  onlyIfNeeded: (round: number) => `Round ${round} only if needed`,
  outcome: {
    Clean: 'Clean',
    'Open issues remain': 'Open issues remain',
    'Stopped by the user': 'Stopped by the user',
  },
} as const;

export interface BuildCardProps {
  build: FeatureBuild;
  /** Opens the build ledger in the reader (See every step). */
  onSeeEverySteps: () => void;
  /** The build's time and cost (p9-usage-tracking, G7); null or absent shows no line. */
  usage?: UsageView | null;
}

export function BuildCard({ build, onSeeEverySteps, usage = null }: BuildCardProps): ReactNode {
  const ledger = build.ledger;
  const limit = ledger.limit ?? 3;
  // A paused build keeps its controller, so it is live, but it is not working: no live outline, and its pause is in text.
  const working = build.live && !build.interrupted && ledger.pausedBy === '';
  const pauseText =
    build.live && !build.interrupted && ledger.pausedBy !== ''
      ? BUILD_CARD_TEXTS.paused[ledger.pausedBy === 'you' ? 'you' : 'spec problem']
      : null;
  const live = working;
  const current = ledger.currentRound ?? 0;
  // The live round is the current one; before the first review it is round 1, writing its code.
  const liveRound = live ? Math.max(current, 1) : null;
  const latest = ledger.rounds.filter((round) => round.revision === ledger.revision);
  const verdictOf = (round: number) =>
    latest.filter((item) => item.round === round).at(-1)?.verdict;
  const total = build.tasks.checked + build.tasks.open;
  const rounds: ReactNode[] = [];
  for (let round = 1; round <= limit; round += 1) {
    if (round === liveRound) {
      rounds.push(
        <li key={round} className="build-card__round build-card__round--live">
          <span className="build-card__round-title">Round {round} · now</span>
          <span className="build-card__round-text">
            {ledger.phase === 'reviewing' ? BUILD_CARD_TEXTS.reviewing : BUILD_CARD_TEXTS.writing}
          </span>
        </li>,
      );
      continue;
    }
    const verdict = verdictOf(round);
    if (verdict !== undefined) {
      rounds.push(
        <li key={round} className="build-card__round">
          <span className="build-card__round-title">Round {round}</span>
          <span className="build-card__round-text">{BUILD_CARD_TEXTS.verdict[verdict]}</span>
        </li>,
      );
    } else if (liveRound !== null && round > liveRound) {
      rounds.push(
        <li key={round} className="build-card__round build-card__round--later">
          <span className="build-card__round-text">{BUILD_CARD_TEXTS.onlyIfNeeded(round)}</span>
        </li>,
      );
    }
  }
  const usageLine = usage === null ? null : timeAndCostText(liveTotal(usage));
  const outcome =
    !live && ledger.outcome !== null ? BUILD_CARD_TEXTS.outcome[ledger.outcome] : null;
  return (
    <section className="build-card" role="group" aria-label={BUILD_CARD_TEXTS.heading}>
      <div className="build-card__head">
        <h3 className="build-card__title">{BUILD_CARD_TEXTS.heading}</h3>
        {usageLine === null ? null : <span className="build-card__usage">{usageLine}</span>}
      </div>
      {rounds.length === 0 ? null : <ol className="build-card__rounds">{rounds}</ol>}
      <div className="build-card__tasks">
        <div
          role="progressbar"
          aria-label={BUILD_CARD_TEXTS.progressLabel}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={build.tasks.checked}
          aria-valuetext={`${build.tasks.checked} of ${total} tasks done`}
          className="build-card__bar"
        >
          <span
            className="build-card__fill"
            style={{ width: total === 0 ? '0%' : `${(build.tasks.checked / total) * 100}%` }}
          />
        </div>
        <p className="build-card__count">{`${build.tasks.checked} of ${total} tasks done`}</p>
      </div>
      {pauseText === null ? null : <p className="build-card__state">{pauseText}</p>}
      {outcome === null ? null : <p className="build-card__outcome">{outcome}</p>}
      <div className="build-card__foot">
        <Button variant="secondary" size="small" onClick={onSeeEverySteps}>
          {BUILD_CARD_TEXTS.seeEverySteps}
        </Button>
      </div>
    </section>
  );
}
