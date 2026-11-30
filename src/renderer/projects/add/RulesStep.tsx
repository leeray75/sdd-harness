import { useId } from 'react';
import type { ModelPolicy, RoundLimit } from '../../../shared/project-rules';
import { LOCKED_RULES, MODEL_OPTIONS, ROUND_OPTIONS } from './view';

export interface RulesStepProps {
  roundLimit: RoundLimit;
  onRoundLimit: (value: RoundLimit) => void;
  modelPolicy: ModelPolicy;
  onModelPolicy: (value: ModelPolicy) => void;
  commitFormat: string;
  onCommitFormat: (value: string) => void;
  /** The reason the commit message is refused, or null when it passes. */
  commitReason: string | null;
}

/** The Rules and models step (Design §5): the two locked switches, the round limit, the models and the commit message. */
export function RulesStep({
  roundLimit,
  onRoundLimit,
  modelPolicy,
  onModelPolicy,
  commitFormat,
  onCommitFormat,
  commitReason,
}: RulesStepProps) {
  const commitId = useId();
  const commitReasonId = useId();
  return (
    <div className="add-rules">
      <section className="add-rules__section" aria-label="Rules enforced by the app">
        <h2 className="add-rules__title">Rules for this project</h2>
        <span className="add-muted">enforced by the app</span>
        {LOCKED_RULES.map((rule) => (
          <label key={rule.title} className="add-switch">
            <span className="add-switch__text">
              <span className="add-switch__title">{rule.title}</span>
              <span className="add-switch__line">{rule.line}</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked
              disabled
              title="Enforced by the app; it cannot be changed"
              aria-describedby={`${commitId}-locked`}
            />
          </label>
        ))}
        <span id={`${commitId}-locked`} className="sr-only">
          Locked by the app. These rules cannot be changed.
        </span>

        <label className="add-field">
          <span className="add-field__label">Automatic review rounds</span>
          <span className="add-muted">After this many, you decide</span>
          <select
            className="add-input"
            value={roundLimit}
            onChange={(event) => onRoundLimit(Number(event.target.value) as RoundLimit)}
          >
            {ROUND_OPTIONS.map((limit) => (
              <option key={limit} value={limit}>
                {limit}
              </option>
            ))}
          </select>
        </label>

        <label className="add-field">
          <span className="add-field__label">Models</span>
          <span className="add-muted">Self-hosted only keeps all code on your network</span>
          <select
            className="add-input"
            value={modelPolicy}
            onChange={(event) => onModelPolicy(event.target.value as ModelPolicy)}
          >
            {MODEL_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                title={option.title}
              >
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="add-field">
          <label className="add-field__label" htmlFor={commitId}>
            Commit message
          </label>
          <input
            id={commitId}
            className="add-input add-input--mono"
            type="text"
            value={commitFormat}
            spellCheck={false}
            aria-invalid={commitReason !== null}
            aria-describedby={commitReason === null ? undefined : commitReasonId}
            onChange={(event) => onCommitFormat(event.target.value)}
          />
          {commitReason === null ? null : (
            <p id={commitReasonId} role="alert" className="add-alert">
              {commitReason}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
