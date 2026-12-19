import { useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import '../projects/Dialog.css';
import './WhatsNewDialog.css';

// What's new (p9-auto-update, G4, AC6): the release notes of the version on offer, as plain text in a scroll area. It is a
// native modal dialog, so focus stays inside it and Escape closes it. The notes are data from the network: they are shown as
// text nodes only, never as HTML. Closing returns the focus to the control that opened it.

export interface WhatsNewDialogProps {
  /** The version the notes are for. */
  version: string;
  /** The notes as plain text (main has already turned the HTML into text). */
  notes: string;
  /** Called when the dialog closes, by Close or Escape. */
  onClose: () => void;
}

export function WhatsNewDialog({ version, notes, onClose }: WhatsNewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  // Opened once: showModal. The control that opened it is remembered before the dialog takes the focus.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
  }, []);

  function handleClose() {
    onClose();
    if (opener.current?.isConnected) opener.current.focus();
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog whats-new"
      aria-labelledby="whats-new-title"
      onClose={handleClose}
    >
      <div className="dialog__form">
        <h2 id="whats-new-title" className="dialog__title">
          What&apos;s new in {version}
        </h2>
        <div className="whats-new__notes" role="region" aria-label="Release notes" tabIndex={0}>
          <p className="whats-new__text">{notes}</p>
        </div>
        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
            Close
          </Button>
        </div>
      </div>
    </dialog>
  );
}
