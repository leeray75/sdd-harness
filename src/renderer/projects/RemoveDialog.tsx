import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../components/Button';
import type { ProjectOverview } from '../../shared/project-overview';
import './Dialog.css';

export interface RemoveDialogProps {
  project: ProjectOverview;
  /** Called after the dialog closes, on success or cancel. The parent unmounts it and restores focus. */
  onDone: () => void;
}

/**
 * A native modal dialog that asks before a project is removed from the app. Its folder is never touched; success
 * closes the dialog, and the list reloads on the pushed change.
 */
export function RemoveDialog({ project, onDone }: RemoveDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  async function remove() {
    setRefusal(null);
    setBusy(true);
    const result = await window.harness.projects.action({
      action: 'remove',
      project: project.id,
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
      <div className="dialog__form">
        <h2 id={titleId} className="dialog__title">
          {`Remove ${project.name} from the app? Its files stay where they are.`}
        </h2>
        {refusal !== null ? (
          <p role="alert" className="dialog__alert">
            {refusal}
          </p>
        ) : null}
        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void remove()} disabled={busy}>
            Remove
          </Button>
        </div>
      </div>
    </dialog>
  );
}
