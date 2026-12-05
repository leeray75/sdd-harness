import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { CHAT_RUN_REASONS } from '../../shared/chat-run';
import { READ_ONLY_TEXT } from '../../shared/workspace-sidebar';
import './Chat.css';

// The message box under the chat (p5-chat-sessions, D51, Design §6; p5-planner-chat, D52): a "+" that is disabled for now,
// the message textarea, and Send. Enter sends, Shift+Enter adds a line, and Enter during IME composition does nothing.
// While a reply is written, Send becomes Stop. With no model, the box is disabled with its reason. An unreachable project
// disables the whole box with its reason (D43, AC4), and that reason takes precedence.

/** What a send or a stop returned: done, or the fixed reason it was refused. */
export type SendOutcome = { ok: true } | { ok: false; reason: string };

export interface MessageBoxProps {
  /** True when the project is unreachable: the textarea and both buttons are disabled, and the reason is shown. */
  readOnly: boolean;
  /** True when no chat model is connected: the textarea and Send are disabled with the reason (D52). */
  noModel: boolean;
  /** True while the open session's reply is being written: Send becomes Stop (D52). */
  running: boolean;
  /** Sends the trimmed text. The box clears on success and keeps the text on a refusal. */
  onSend: (text: string) => Promise<SendOutcome>;
  /** Stops the open session's reply (D52). A refusal is shown in the alert line. */
  onStop: () => Promise<SendOutcome>;
  /** The placeholder of the textarea. Unset means `Message Claude`; a card that is open asks for an answer (D53). */
  placeholder?: string;
  /** Focuses the textarea each time this number changes after mount (Describe an idea, D55). */
  focusKey?: number;
}

/** The square of the Stop button. */
function StopIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="none"
      aria-hidden="true"
    >
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </svg>
  );
}

export function MessageBox({
  readOnly,
  noModel,
  running,
  onSend,
  onStop,
  placeholder,
  focusKey,
}: MessageBoxProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const focused = useRef(focusKey);
  useEffect(() => {
    if (focusKey === undefined || focusKey === focused.current) return;
    focused.current = focusKey;
    inputRef.current?.focus();
  }, [focusKey]);
  const inputId = useId();
  const attachId = useId();
  const reasonId = useId();

  const trimmed = text.trim();
  const sendDisabled = readOnly || noModel || sending || trimmed === '';

  // The textarea grows with its text; the CSS caps it at about eight lines.
  useEffect(() => {
    const el = inputRef.current;
    if (el === null) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  async function submit() {
    if (readOnly || noModel || running || sending || trimmed === '') return;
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

  async function stop() {
    if (readOnly) return;
    setRefusal(null);
    const result = await onStop();
    if (!result.ok) setRefusal(result.reason);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  // The read-only reason takes precedence over the no-model reason (D51, D52).
  const reason = readOnly ? READ_ONLY_TEXT : noModel ? CHAT_RUN_REASONS.noModel : undefined;
  const describedBy = reason === undefined ? undefined : reasonId;
  const inputDisabled = readOnly || noModel || running;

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
            placeholder={placeholder ?? 'Message Claude'}
            value={text}
            disabled={inputDisabled}
            title={reason}
            aria-describedby={describedBy}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
          />
          {running ? (
            <button
              type="button"
              className="message-box__send message-box__send--stop"
              aria-label="Stop"
              title="Stop"
              disabled={readOnly}
              onClick={() => void stop()}
            >
              <StopIcon />
            </button>
          ) : (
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
          )}
        </div>
        {reason === undefined ? null : (
          <span id={reasonId} className="sr-only">
            {reason}
          </span>
        )}
        {refusal === null ? null : (
          <p role="alert" className="message-box__alert">
            {refusal}
          </p>
        )}
      </div>
    </div>
  );
}
