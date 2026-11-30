import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import type { ProjectOverview } from '../../shared/project-overview';
import type { ModelPolicy, RoundLimit } from '../../shared/project-rules';
import { MODEL_OPTIONS, ROUND_OPTIONS, rulesFromForm } from './add/view';
import './Dialog.css';

export interface RulesDialogProps {
  project: ProjectOverview;
  /** Called after the dialog closes, on success or cancel. The parent unmounts it and restores focus. */
  onDone: () => void;
}

/**
 * A native modal dialog that changes a project's rules (p4-add-project-wizard, D47). Save sends the rules through the
 * human-only channel as `{ action: 'change-rules', project, rules }`, so it needs the user's click (D3). The fields start
 * from the project's current rules.
 */
export function RulesDialog({ project, onDone }: RulesDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const roundId = useId();
  const modelId = useId();
  const commitId = useId();
  const alertId = useId();
  const [roundLimit, setRoundLimit] = useState<RoundLimit>(project.rules.roundLimit);
  const [modelPolicy, setModelPolicy] = useState<ModelPolicy>(project.rules.modelPolicy);
  const [commitFormat, setCommitFormat] = useState(project.rules.commitFormat);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  const checked = rulesFromForm(roundLimit, modelPolicy, commitFormat);
  const commitReason = checked.ok ? null : checked.reason;
  const shown = refusal ?? commitReason;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checked.ok) return;
    setRefusal(null);
    setBusy(true);
    const result = await window.harness.humanAction({
      action: 'change-rules',
      project: project.id,
      rules: checked.rules,
    });
    setBusy(false);
    if (result.ok) {
      dialogRef.current?.close();
    } else {
      setRefusal(result.reason);
    }
  }

  return (
    <dialog ref={dialogRef} className="dialog" aria-labelledby={titleId} onClose={onDone}>
      <form className="dialog__form" onSubmit={(event) => void save(event)}>
        <h2 id={titleId} className="dialog__title">
          Rules for {project.name}
        </h2>

        <label htmlFor={roundId} className="dialog__label">
          Automatic review rounds
        </label>
        <select
          id={roundId}
          className="dialog__input"
          value={roundLimit}
          onChange={(event) => setRoundLimit(Number(event.target.value) as RoundLimit)}
        >
          {ROUND_OPTIONS.map((limit) => (
            <option key={limit} value={limit}>
              {limit}
            </option>
          ))}
        </select>

        <label htmlFor={modelId} className="dialog__label">
          Models
        </label>
        <select
          id={modelId}
          className="dialog__input"
          value={modelPolicy}
          onChange={(event) => setModelPolicy(event.target.value as ModelPolicy)}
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

        <label htmlFor={commitId} className="dialog__label">
          Commit message
        </label>
        <input
          id={commitId}
          className="dialog__input dialog__input--mono"
          type="text"
          value={commitFormat}
          spellCheck={false}
          aria-invalid={commitReason !== null}
          aria-describedby={shown === null ? undefined : alertId}
          onChange={(event) => setCommitFormat(event.target.value)}
        />

        {shown === null ? null : (
          <p id={alertId} role="alert" className="dialog__alert">
            {shown}
          </p>
        )}

        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || commitReason !== null}
            title={commitReason ?? undefined}
            aria-describedby={commitReason === null ? undefined : alertId}
          >
            Save
          </Button>
        </div>
      </form>
    </dialog>
  );
}
