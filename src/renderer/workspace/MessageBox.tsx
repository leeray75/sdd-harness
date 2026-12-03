import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { READ_ONLY_TEXT } from '../../shared/workspace-sidebar';
import './Chat.css';

// The message box under the chat (p5-chat-sessions, D51, Design §6): a "+" that is disabled for now, the message
// textarea and Send. Enter sends, Shift+Enter adds a line, and Enter during IME composition does nothing. An unreachable
// project disables the whole box with its reason (D43, AC4).

/** What the send returned: done, or the fixed reason it was refused. */
export type SendOutcome = { ok: true } | { ok: false; reason: string };

export interface MessageBoxProps {
  /** True when the project is unreachable: the textarea and both buttons are disabled, and the reason is shown. */
  readOnly: boolean;
  /** Sends the trimmed text. The box clears on success and keeps the text on a refusal. */
  onSend: (text: string) => Promise<SendOutcome>;
}

export function MessageBox({ readOnly, onSend }: MessageBoxProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const attachId = useId();
  const reasonId = useId();

  const trimmed = text.trim();
  const sendDisabled = readOnly || sending || trimmed === '';

  // The textarea grows with its text; the CSS caps it at about eight lines.
  useEffect(() => {
    const el = inputRef.current;
    if (el === null) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  async function submit() {
    if (readOnly || sending || trimmed === '') return;
    setSending(true);
    setRefusal(null);
    const result = await onSend(trimmed);
    setSending(false);
    if (result.ok) {
      // Clears only the text that was sent, so anything typed meanwhile stays.
      setText((current) => (current.trim() === trimmed ? '' : current));
    } else {
      setRefusal(result.reason);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  const reason = readOnly ? READ_ONLY_TEXT : undefined;
  const describedBy = readOnly ? reasonId : undefined;

  return (
    <div className="message-box">
      <div className="message-box__inner">
        <div className="message-box__composer">
          <button
            type="button"
            className="message-box__attach"
            aria-label="Add attachment"
            title="Attachments come later"
            aria-describedby={attachId}
            disabled
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <span id={attachId} className="sr-only">
            Attachments come later
          </span>
          <label htmlFor={inputId} className="sr-only">
            Message
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            rows={1}
            className="message-box__input"
            placeholder="Message Claude"
            value={text}
            disabled={readOnly}
            title={reason}
            aria-describedby={describedBy}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <button
            type="button"
            className="message-box__send"
            aria-label="Send"
            title={reason}
            aria-describedby={describedBy}
            disabled={sendDisabled}
            onClick={() => void submit()}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
        {readOnly ? (
          <span id={reasonId} className="sr-only">
            {READ_ONLY_TEXT}
          </span>
        ) : null}
        {refusal === null ? null : (
          <p role="alert" className="message-box__alert">
            {refusal}
          </p>
        )}
      </div>
    </div>
  );
}
