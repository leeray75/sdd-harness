import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../components/Button';
import '../projects/Dialog.css';
import './ModelsDialogs.css';
import { REMOVE_TEXT } from '../../shared/add-server';

// The Remove confirmation of a provider (p8-add-server, G4). A modal: Remove calls the store's remove, which drops the
// provider, its key and every assignment that names it. Cancel and Escape change nothing.

/** The message for a call that threw or did not answer. Fixed text. */
const FAILED_TEXT = 'The action failed.';

/** Runs one bridge call. Resolves its answer, or null when the call throws. */
async function guarded<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch {
    return null;
  }
}

export interface RemoveProviderDialogProps {
  provider: { id: string; name: string };
  /** Called when the dialog closes. `removed` is true when the provider was removed. */
  onDone: (removed: boolean) => void;
}

export function RemoveProviderDialog({ provider, onDone }: RemoveProviderDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const removedRef = useRef(false);
  const titleId = useId();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Opened once: showModal. The control that opened it is remembered here, before the dialog takes the focus.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
  }, []);

  async function remove() {
    setBusy(true);
    setRefusal(null);
    const result = await guarded(() => window.harness.models.remove(provider.id));
    setBusy(false);
    if (result === null) {
      setRefusal(FAILED_TEXT);
      return;
    }
    if (!result.ok) {
      setRefusal(result.reason);
      return;
    }
    removedRef.current = true;
    dialogRef.current?.close();
  }

  function handleClose() {
    onDone(removedRef.current);
    if (opener.current?.isConnected) opener.current.focus();
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog models-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
    >
      <div className="dialog__form">
        <h2 id={titleId} className="dialog__title">
          Remove a provider
        </h2>
        <p className="models-dialog__text">{REMOVE_TEXT(provider.name)}</p>
        {refusal === null ? null : (
          <p role="alert" className="dialog__alert">
            {refusal}
          </p>
        )}
        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
            Cancel
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void remove()}>
            Remove
          </Button>
        </div>
      </div>
    </dialog>
  );
}
