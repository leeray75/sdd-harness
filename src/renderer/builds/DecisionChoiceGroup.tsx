import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { CHOICE_TEXTS } from '../../shared/choice-texts';
import type { DecisionChoice, DecisionChoiceId } from '../../shared/decision-screens';
import { NEXT_BAR_TEXTS } from '../../shared/next-bar';
import type { BarActionResult } from '../workspace/next-bar-calls';
// The choice cards' own styles (p6-build-start, D59); the decision screens reuse them (p7-decision-screens, G4).
import '../workspace/BuildChoiceCards.css';

// One radio group of choice cards with one Confirm button (p7-decision-screens, G4). Each card is a real radio input with its
// label; a disabled card shows its reason under its text and is linked to its input. Confirm runs the chosen card's action;
// a refusal shows its reason under the button. The recommended card is selected first, when it is enabled.

export interface DecisionChoiceGroupProps {
  /** The group's heading, drawn as the fieldset's legend. */
  question: string;
  choices: DecisionChoice[];
  /** True when the Builds page is read only (the project is unreachable): every input is disabled. */
  disabled: boolean;
  /** Runs the chosen card's action; the result is the refusal shown under the button, or nothing. */
  onChoice: (id: DecisionChoiceId) => Promise<BarActionResult>;
}

export function DecisionChoiceGroup({
  question,
  choices,
  disabled,
  onChoice,
}: DecisionChoiceGroupProps): ReactNode {
  const groupName = useId();
  const idBase = useId();
  const first =
    choices.find((choice) => choice.recommended && choice.enabled) ??
    choices.find((c) => c.enabled);
  const [selected, setSelected] = useState<DecisionChoiceId | null>(first?.id ?? null);
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  function confirm(event: FormEvent) {
    event.preventDefault();
    if (selected === null) return;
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
    <form className="choice-cards decision-choices" onSubmit={confirm} aria-busy={pending}>
      <fieldset className="choice-cards__set">
        <legend className="choice-cards__question">{question}</legend>
        {choices.map((choice) => {
          const off = disabled || pending || !choice.enabled;
          const reasonId = `${idBase}-${choice.id}`;
          return (
            <label
              key={choice.id}
              className={
                choice.recommended && !off ? 'choice-card choice-card--recommended' : 'choice-card'
              }
            >
              <input
                type="radio"
                name={groupName}
                value={choice.id}
                checked={selected === choice.id}
                disabled={off}
                aria-describedby={choice.reason === null ? undefined : reasonId}
                onChange={() => setSelected(choice.id)}
              />
              <span className="choice-card__body">
                <span className="choice-card__title">
                  {choice.title}
                  {choice.recommended ? ` · ${CHOICE_TEXTS.recommended}` : ''}
                </span>
                {choice.text === '' ? null : (
                  <span className="choice-card__text">{choice.text}</span>
                )}
                {choice.reason === null ? null : (
                  <span id={reasonId} className="choice-cards__reason">
                    {choice.reason}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="choice-cards__foot">
        <Button
          type="submit"
          variant="primary"
          size="small"
          disabled={disabled || pending || selected === null}
        >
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
