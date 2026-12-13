import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../components/Button';
import type { Headline } from '../../shared/documents-pane';
import { checkCommitMessage } from '../../shared/human-actions';
import type { NextBarOutcome } from './NextBar';
import './ReviewResultCard.css';

// The review result card (p6-review-and-ship, D60, design-notes §7 step 6): drawn under the last "Build finished" line while
// SUMMARY.md exists. It shows four headline numbers, a sentence that names the Report tab, and the commit message with
// Edit. Ask for changes opens its notes field (one change per line). After the approval it stays, read-only.

/** The text shown when there is no commit message to show. */
const NO_MESSAGE = '—';

export interface ReviewResultCardProps {
  /** The four headline numbers, in order. */
  headlines: Headline[];
  /** The commit message shown: the edited one, else the proposed one; null when there is none. */
  message: string | null;
  /** True after the approval: the card is read-only and the commit row shows the message committed. */
  committed: boolean;
  /** True when the project is unreachable: the controls are disabled. */
  readOnly: boolean;
  /** True while the notes field is open (lifted to the screen, so the bar's Ask for changes can open it). */
  notesOpen: boolean;
  onNotesOpenChange: (open: boolean) => void;
  /** Selects the Report tab. */
  onReport: () => void;
  /** Keeps an edited message for the Approve click. The text is already checked. */
  onSaveMessage: (text: string) => void;
  /** Sends the change notes: one item per line, already trimmed and non-blank. */
  onSendChanges: (items: string[]) => Promise<NextBarOutcome>;
  /** The build's time and cost, "Build total 11 min 52 s · $0.46" (p9-usage-tracking, G7); null or absent shows no line. */
  usageText?: string | null;
}

/** The non-blank lines of the notes field, trimmed: one change each. */
export function notesLinesOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** The bar's Ask for changes button, which the notes field returns focus to on Cancel. */
function focusAskButton(): void {
  document.querySelector<HTMLButtonElement>('[data-next-action="ask-for-changes"]')?.focus();
}

export function ReviewResultCard({
  headlines,
  message,
  committed,
  readOnly,
  notesOpen,
  onNotesOpenChange,
  onReport,
  onSaveMessage,
  onSendChanges,
  usageText = null,
}: ReviewResultCardProps): ReactNode {
  const labelId = useId();
  const messageId = useId();
  const errorId = useId();
  const notesId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [editRefusal, setEditRefusal] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [notesRefusal, setNotesRefusal] = useState<string | null>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  // Focus goes back to Edit when the edit closes by a click, and not when the card first draws.
  const returnToEdit = useRef(false);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  useEffect(() => {
    if (!editing && returnToEdit.current) {
      returnToEdit.current = false;
      editRef.current?.focus();
    }
  }, [editing]);

  // Ask for changes opens the notes field and focuses it (Design §8).
  useEffect(() => {
    if (notesOpen) notesRef.current?.focus();
  }, [notesOpen]);

  function startEdit(): void {
    setDraft(message ?? '');
    setEditRefusal(null);
    setEditing(true);
  }

  function cancelEdit(): void {
    returnToEdit.current = true;
    setEditRefusal(null);
    setEditing(false);
  }

  function saveEdit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const checked = checkCommitMessage(draft);
    if (!checked.ok) {
      setEditRefusal(checked.reason);
      return;
    }
    onSaveMessage(checked.message);
    returnToEdit.current = true;
    setEditRefusal(null);
    setEditing(false);
  }

  function cancelNotes(): void {
    setNotes('');
    setNotesRefusal(null);
    onNotesOpenChange(false);
    focusAskButton();
  }

  async function sendNotes(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const items = notesLinesOf(notes);
    if (items.length === 0 || sending) return;
    setSending(true);
    setNotesRefusal(null);
    const result = await onSendChanges(items);
    setSending(false);
    if (result.ok) {
      setNotes('');
      onNotesOpenChange(false);
      return;
    }
    setNotesRefusal(result.reason);
  }

  const notesReady = notesLinesOf(notes).length > 0;

  return (
    <section aria-label="Review result" className="review-card">
      <ul className="review-card__tiles">
        {headlines.map((headline) => (
          <li key={headline.label} className="review-card__tile">
            <span className="review-card__value">{headline.value}</span>
            <span className="review-card__tile-label">{headline.label}</span>
          </li>
        ))}
      </ul>

      <div className="review-card__head">
        <p className="review-card__sentence">
          {committed
            ? 'Committed. The full report is in the Report tab.'
            : 'The build is done and reviewed. The full report is in the Report tab. Nothing is committed yet. When you approve, the app commits with the message below and pushes the branch.'}
        </p>
        <Button variant="secondary" size="small" onClick={onReport}>
          Report
        </Button>
      </div>

      <div role="group" aria-labelledby={labelId} className="review-card__commit">
        <span id={labelId} className="review-card__label">
          Commit
        </span>
        {editing ? (
          <form className="review-card__edit" onSubmit={saveEdit}>
            <label htmlFor={messageId} className="review-card__label">
              Commit message
            </label>
            <input
              id={messageId}
              ref={inputRef}
              type="text"
              className="review-card__input"
              value={draft}
              aria-invalid={editRefusal !== null}
              aria-describedby={editRefusal === null ? undefined : errorId}
              onChange={(event) => setDraft(event.target.value)}
            />
            <Button type="submit" variant="secondary" size="small">
              Save
            </Button>
            <Button type="button" variant="ghost" size="small" onClick={cancelEdit}>
              Cancel
            </Button>
            {editRefusal === null ? null : (
              <p id={errorId} role="alert" className="review-card__alert">
                {editRefusal}
              </p>
            )}
          </form>
        ) : (
          <>
            <code className="review-card__message">{message ?? NO_MESSAGE}</code>
            {committed ? null : (
              <button
                ref={editRef}
                type="button"
                className="review-card__edit-button"
                disabled={readOnly}
                onClick={startEdit}
              >
                Edit
              </button>
            )}
          </>
        )}
      </div>

      {usageText === null ? null : <p className="review-card__total">{usageText}</p>}

      {notesOpen && !committed && !readOnly ? (
        <form className="review-card__notes" onSubmit={sendNotes}>
          <label htmlFor={notesId} className="review-card__label">
            Changes, one per line
          </label>
          <textarea
            id={notesId}
            ref={notesRef}
            rows={4}
            className="review-card__textarea"
            value={notes}
            aria-invalid={notesRefusal !== null}
            onChange={(event) => setNotes(event.target.value)}
          />
          <div className="review-card__actions">
            <Button
              type="submit"
              variant="secondary"
              size="small"
              disabled={!notesReady || sending}
            >
              Send changes
            </Button>
            <Button type="button" variant="ghost" size="small" onClick={cancelNotes}>
              Cancel
            </Button>
          </div>
          {notesRefusal === null ? null : (
            <p role="alert" className="review-card__alert">
              {notesRefusal}
            </p>
          )}
        </form>
      ) : null}
    </section>
  );
}
