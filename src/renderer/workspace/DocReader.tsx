import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { MarkdownView } from './MarkdownView';

// The in-app reader (p6-documents-pane, Design §5, "Open full"): a modal dialog over the main column with the whole text,
// its highlight, and a Close button. Escape closes it, Tab stays inside it, and the focus returns to the button that
// opened it (the parent does that). It is a React state, never a new window.

export interface DocReaderProps {
  /** The title: the tab's name, or the Story's source label. */
  title: string;
  /** The path in mono, or '' (the Story has none). */
  path: string;
  /** The document's text. */
  text: string;
  /** The new or changed lines. */
  changed: ReadonlySet<number>;
  onClose: () => void;
}

/** The elements a Tab press moves between inside the dialog. */
const FOCUSABLE =
  'button:not([disabled]), [tabindex]:not([tabindex="-1"]), a[href], input, select, textarea';

export function DocReader({ title, path, text, changed, onClose }: DocReaderProps): ReactNode {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (first === undefined || last === undefined) return;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="docs-reader-layer">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="docs-reader"
        onKeyDown={onKeyDown}
      >
        <div className="docs-reader__header">
          <h2 id={titleId} className="docs-reader__title">
            {title}
          </h2>
          {path === '' ? null : <span className="docs-reader__path">{path}</span>}
          <span className="docs-reader__spacer" />
          <button ref={closeRef} type="button" className="docs-button" onClick={onClose}>
            Close
          </button>
        </div>
        <div
          className="docs-reader__body"
          role="region"
          tabIndex={0}
          aria-label={`${title} full text`}
        >
          <MarkdownView text={text} changed={changed} />
        </div>
      </div>
    </div>
  );
}
