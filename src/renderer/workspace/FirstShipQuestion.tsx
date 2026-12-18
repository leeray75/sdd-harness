import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { announce } from '../shell/announcer';
import { PILOT_REASONS } from '../../shared/pilot-metrics';

// The one-time question on the shipped card (p9-pilot-metrics, AC4, D73): "Did you need help or the docs to ship this?" with
// Yes, No and Skip. It is asked once for the first feature marked done on this computer: main decides whether it is open,
// and an answer or a Skip closes it for good. The card shows nothing until main says the question is open.

/** The fixed texts of the question. */
export const FIRST_SHIP_TEXTS = {
  question: 'Did you need help or the docs to ship this?',
  yes: 'Yes',
  no: 'No',
  skip: 'Skip',
  answered: 'Thanks, the answer is saved on this computer.',
} as const;

export interface FirstShipQuestionProps {
  project: string;
  feature: string;
}

export function FirstShipQuestion({ project, feature }: FirstShipQuestionProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    // Asked at mount, and again whenever main saves the pilot record, so a question that main opens after the card
    // mounted still shows (p9-pilot-metrics, AC4, R1-1).
    const ask = (): void => {
      window.harness.pilot.firstShipAsked(project, feature).then(
        (asked) => {
          if (live) setOpen(asked);
        },
        () => {
          if (live) setOpen(false);
        },
      );
    };
    ask();
    const removeListener = window.harness.pilot.onChanged(ask);
    return () => {
      live = false;
      removeListener();
    };
  }, [project, feature]);

  if (!open) return null;

  const answer = (choice: 'yes' | 'no' | 'skip') => {
    setRefusal(null);
    window.harness.pilot.answerFirstShip(project, feature, choice).then(
      (result) => {
        if (result.ok) {
          setOpen(false);
          if (choice !== 'skip') announce(FIRST_SHIP_TEXTS.answered);
        } else {
          setRefusal(result.reason);
        }
      },
      () => setRefusal(PILOT_REASONS.save),
    );
  };

  return (
    <div className="shipped-card__question" role="group" aria-label={FIRST_SHIP_TEXTS.question}>
      <p className="shipped-card__label">{FIRST_SHIP_TEXTS.question}</p>
      <div className="shipped-card__actions">
        <Button size="small" variant="secondary" onClick={() => answer('yes')}>
          {FIRST_SHIP_TEXTS.yes}
        </Button>
        <Button size="small" variant="secondary" onClick={() => answer('no')}>
          {FIRST_SHIP_TEXTS.no}
        </Button>
        <Button size="small" variant="ghost" onClick={() => answer('skip')}>
          {FIRST_SHIP_TEXTS.skip}
        </Button>
      </div>
      {refusal === null ? null : (
        <p role="alert" className="shipped-card__alert">
          {refusal}
        </p>
      )}
    </div>
  );
}
