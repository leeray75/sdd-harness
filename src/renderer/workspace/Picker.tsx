import { useState, type ReactNode } from 'react';
import type { AskCard } from '../../shared/chat-sessions';
import type { CardAnswer } from './QuestionCard';
import './ChatBlocks.css';

// The picker (p5-chat-blocks, D53, Design §6): a labelled search field that filters the options by label (case-insensitive),
// radio rows, and one Confirm button that stays off until a row is chosen. Answered, the chosen row is checked and
// everything is disabled.

export interface PickerProps {
  card: AskCard;
  answer: CardAnswer;
  /** True for the session's open card. Any other card with no answer reads Not answered. */
  open: boolean;
  /** True when the inputs must not be used: the project is read-only, or a reply is being written. */
  disabled: boolean;
  /** Called with the chosen option's index when Confirm is pressed. */
  onAnswer: (choice: number) => void;
}

export function Picker({ card, answer, open, disabled, onAnswer }: PickerProps): ReactNode {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const needle = query.trim().toLowerCase();
  const rows = card.options
    .map((option, index) => ({ ...option, index }))
    .filter((option) => needle === '' || option.label.toLowerCase().includes(needle));
  const chosen = answer !== null && answer !== 'typed' ? answer.choice : null;
  const selected = chosen ?? picked;
  const answered = answer !== null;
  const inputsDisabled = disabled || answered || !open;
  const name = `picker-${card.id}`;
  return (
    <fieldset className="picker" disabled={inputsDisabled}>
      <legend className="picker__legend">{card.question}</legend>
      {card.index !== undefined && card.total !== undefined ? (
        <p className="picker__count">
          Question {card.index} of {card.total}
        </p>
      ) : null}
      <label className="picker__search">
        <span className="picker__search-label">Search the list</span>
        <input
          type="search"
          className="picker__input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="picker__rows">
        {rows.map((option) => (
          <label key={option.index} className="picker__row">
            <input
              type="radio"
              name={name}
              value={option.index}
              checked={selected === option.index}
              onChange={() => setPicked(option.index)}
            />
            <span className="picker__text">
              <span className="picker__label">{option.label}</span>
              {option.detail === undefined ? null : (
                <span className="picker__detail">{option.detail}</span>
              )}
            </span>
          </label>
        ))}
      </div>
      {answered ? null : (
        <button
          type="button"
          className="picker__confirm"
          disabled={picked === null}
          onClick={() => {
            if (picked !== null) onAnswer(picked);
          }}
        >
          Confirm
        </button>
      )}
      {answer === 'typed' ? <p className="picker__status">Answered in your own words</p> : null}
      {answer === null && !open ? <p className="picker__status">Not answered</p> : null}
    </fieldset>
  );
}
