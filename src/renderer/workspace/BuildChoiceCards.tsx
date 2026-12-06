import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../components/Button';
import type { BuildChoice } from '../../shared/build-run';
import { NEXT_BAR_TEXTS } from '../../shared/next-bar';
import type { NextBarOutcome } from './NextBar';
import './BuildChoiceCards.css';

// The paused choices (p6-build-start, D59, design-notes §6 "Choice cards"): shown in the linked session's chat at paused
// (not interrupted), after the last line. A spec problem shows its text first, then Revise the spec (recommended, and
// disabled with its reason when no revisions are left), Continue as a deviation, and Stop the build. A user pause shows
// Continue (recommended) and Stop the build. Each card is a radio; the one confirm button does what the matching bar
// button does.

/** The fixed texts of the cards. */
export const CHOICE_TEXTS = {
  question: 'What next?',
  confirm: 'Confirm',
  recommended: 'Recommended',
  limit: 'The spec has been revised twice, which is the limit',
  cards: {
    revise: {
      title: 'Revise the spec',
      text: 'Claude asks you to settle the problem, then edits the spec. You approve the changed spec, and the build goes on.',
    },
    deviation: {
      title: 'Continue as a deviation',
      text: 'The build goes on with the spec as it is. The deviation is written in the summary.',
    },
    continue: {
      title: 'Continue',
      text: 'The build goes on from the step where it stopped.',
    },
    stop: {
      title: 'Stop the build',
      text: 'The build ends here. Nothing is committed.',
    },
  },
} as const;

export interface BuildChoiceCardsProps {
  /** Who paused the build: the person, or a spec problem (a null reading counts as a spec problem). */
  pausedBy: 'you' | 'spec problem' | null;
  /** The spec problem's text, shown first in plain text; null when it is not known. */
  problem: string | null;
  /** The revisions the build may still make. */
  revisionsLeft: number;
  /** True while the project is unreachable: every input is disabled. */
  readOnly: boolean;
  /** The confirm button's action: the same as the bar's button for the choice. */
  onChoice: (choice: BuildChoice) => Promise<NextBarOutcome>;
}

/** The cards of the choice, in order, with the recommended one and the choice's own texts. */
function cardsFor(pausedBy: BuildChoiceCardsProps['pausedBy']) {
  if (pausedBy === 'you') {
    return [
      { choice: 'continue' as const, ...CHOICE_TEXTS.cards.continue, recommended: true },
      { choice: 'stop' as const, ...CHOICE_TEXTS.cards.stop, recommended: false },
    ];
  }
  return [
    { choice: 'revise' as const, ...CHOICE_TEXTS.cards.revise, recommended: true },
    { choice: 'continue' as const, ...CHOICE_TEXTS.cards.deviation, recommended: false },
    { choice: 'stop' as const, ...CHOICE_TEXTS.cards.stop, recommended: false },
  ];
}

export function BuildChoiceCards({
  pausedBy,
  problem,
  revisionsLeft,
  readOnly,
  onChoice,
}: BuildChoiceCardsProps): ReactNode {
  const groupName = useId();
  const reasonId = useId();
  const cards = cardsFor(pausedBy);
  const recommended = cards.find((card) => card.recommended)?.choice ?? 'continue';
  const [selected, setSelected] = useState<BuildChoice>(recommended);
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const reviseBlocked = pausedBy !== 'you' && revisionsLeft <= 0;

  function confirm(event: FormEvent) {
    event.preventDefault();
    setRefusal(null);
    setPending(true);
    onChoice(selected).then(
      (result) => {
        setPending(false);
        if (!result.ok) setRefusal(result.reason);
      },
      () => {
        setPending(false);
        setRefusal(NEXT_BAR_TEXTS.failed);
      },
    );
  }

  return (
    <form className="choice-cards" onSubmit={confirm} aria-busy={pending}>
      {pausedBy === 'you' || problem === null ? null : (
        <p className="choice-cards__problem">{problem}</p>
      )}
      <fieldset className="choice-cards__set">
        <legend className="choice-cards__question">{CHOICE_TEXTS.question}</legend>
        {cards.map((card) => {
          const disabled = readOnly || pending || (card.choice === 'revise' && reviseBlocked);
          return (
            <label
              key={`${card.choice}-${card.title}`}
              className={
                card.recommended && !disabled
                  ? 'choice-card choice-card--recommended'
                  : 'choice-card'
              }
            >
              <input
                type="radio"
                name={groupName}
                value={card.choice}
                checked={selected === card.choice}
                disabled={disabled}
                aria-describedby={card.choice === 'revise' && reviseBlocked ? reasonId : undefined}
                onChange={() => setSelected(card.choice)}
              />
              <span className="choice-card__body">
                <span className="choice-card__title">
                  {card.title}
                  {card.recommended ? ` · ${CHOICE_TEXTS.recommended}` : ''}
                </span>
                <span className="choice-card__text">{card.text}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {reviseBlocked ? (
        <p id={reasonId} className="choice-cards__reason">
          {CHOICE_TEXTS.limit}
        </p>
      ) : null}
      <div className="choice-cards__foot">
        <Button type="submit" variant="primary" size="small" disabled={readOnly || pending}>
          {CHOICE_TEXTS.confirm}
        </Button>
      </div>
      {refusal === null ? null : (
        <p role="alert" className="choice-cards__alert">
          {refusal}
        </p>
      )}
    </form>
  );
}
