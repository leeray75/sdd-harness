import type { ReactNode } from 'react';
import type { AskCard } from '../../shared/chat-sessions';
import './ChatBlocks.css';

// The question card (p5-chat-blocks, D53, Design §6): a blue-outlined fieldset with the question, "Question n of m" when
// given, and one radio per option, the recommended one first and marked. A click on an option of the open card answers
// it at once: the receipt replaces a confirm button.

/** How a card stands: answered by an option, answered in the user's own words, or not answered yet. */
export type CardAnswer = { choice: number } | 'typed' | null;

export interface QuestionCardProps {
  card: AskCard;
  answer: CardAnswer;
  /** True for the session's open card. Any other card with no answer reads Not answered. */
  open: boolean;
  /** True when the inputs must not be used: the project is read-only, or a reply is being written. */
  disabled: boolean;
  /** Called with the option's index when an option of the open card is chosen. */
  onAnswer: (choice: number) => void;
}

/** The options in display order: the recommended one first, then the rest in their own order. Each keeps its index. */
export function optionOrder(
  card: AskCard,
): Array<{ label: string; detail?: string; index: number }> {
  const all = card.options.map((option, index) => ({ ...option, index }));
  if (card.recommended === undefined) return all;
  const recommended = all.filter((option) => option.index === card.recommended);
  const rest = all.filter((option) => option.index !== card.recommended);
  return [...recommended, ...rest];
}

export function QuestionCard({
  card,
  answer,
  open,
  disabled,
  onAnswer,
}: QuestionCardProps): ReactNode {
  const chosen = answer !== null && answer !== 'typed' ? answer.choice : null;
  // Once answered, or while the card is not open, every input is disabled (the fieldset disables its controls).
  const inputsDisabled = disabled || answer !== null || !open;
  const name = `question-${card.id}`;
  return (
    <fieldset className="question-card" disabled={inputsDisabled}>
      <legend className="question-card__legend">{card.question}</legend>
      {card.index !== undefined && card.total !== undefined ? (
        <p className="question-card__count">
          Question {card.index} of {card.total}
        </p>
      ) : null}
      {optionOrder(card).map((option) => (
        <label key={option.index} className="question-card__option">
          <input
            type="radio"
            name={name}
            value={option.index}
            checked={chosen === option.index}
            onChange={() => onAnswer(option.index)}
          />
          <span className="question-card__text">
            <span className="question-card__label">{option.label}</span>
            {option.index === card.recommended ? (
              <span className="question-card__mark">Recommended</span>
            ) : null}
            {option.detail === undefined ? null : (
              <span className="question-card__detail">{option.detail}</span>
            )}
          </span>
        </label>
      ))}
      {answer === 'typed' ? (
        <p className="question-card__status">Answered in your own words</p>
      ) : null}
      {answer === null && !open ? <p className="question-card__status">Not answered</p> : null}
    </fieldset>
  );
}
