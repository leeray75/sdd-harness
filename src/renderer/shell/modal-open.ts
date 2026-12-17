// Whether a modal is open (p9-accessibility, G4). A native dialog that is open, or any element marked aria-modal="true" (the
// reader), is modal. The keyboard shortcuts ask this before they act, so none of them acts behind a dialog.

/** The selector of an open modal: a native dialog that is open, or an element with aria-modal="true". */
export const MODAL_SELECTOR = 'dialog[open], [aria-modal="true"]';

/** True when a modal is open under `root` (the document by default). */
export function modalIsOpen(root: Pick<ParentNode, 'querySelector'> = document): boolean {
  return root.querySelector(MODAL_SELECTOR) !== null;
}
