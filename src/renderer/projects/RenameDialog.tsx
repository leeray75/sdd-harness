import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import type { ProjectOverview } from '../../shared/project-overview';
import './Dialog.css';

/** The longest name the rename field takes (the store's own rule is 1 to 80 characters with no line break). */
const MAX_NAME_LENGTH = 80;

export interface RenameDialogProps {
  project: ProjectOverview;
  /** Called after the dialog closes, on success or cancel. The parent unmounts it and restores focus. */
  onDone: () => void;
}

/** A native modal dialog that renames a project through the project action channel (gesture-checked, D46). */
export function RenameDialog({ project, onDone }: RenameDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const inputId = useId();
  const [name, setName] = useState(project.name);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRefusal(null);
    setBusy(true);
    const result = await window.harness.projects.action({
      action: 'rename',
      project: project.id,
      name,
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
          Rename project
        </h2>
        <label htmlFor={inputId} className="dialog__label">
          Project name
        </label>
        <input
          id={inputId}
          className="dialog__input"
          type="text"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
        />
        {refusal !== null ? (
          <p role="alert" className="dialog__alert">
            {refusal}
          </p>
        ) : null}
        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Save
          </Button>
        </div>
      </form>
    </dialog>
  );
}
