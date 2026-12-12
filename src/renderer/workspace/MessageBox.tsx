import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react';
import { READ_ONLY_TEXT } from '../../shared/workspace-sidebar';
import './Chat.css';

// The message box under the chat (p5-chat-sessions, D51, Design §6; p5-planner-chat, D52): a "+" that is disabled for now,
// the message textarea, and Send. Enter sends, Shift+Enter adds a line, and Enter during IME composition does nothing.
// While a reply is written, the box is disabled, and Stop is on the Next bar above it (p6-next-bar, D58). With no model,
// the box is disabled with its reason. An unreachable project disables the whole box with its reason (D43, AC4), and that
// reason takes precedence.

/** What a send returned: done, or the fixed reason it was refused. */
export type SendOutcome = { ok: true } | { ok: false; reason: string };

/** The box's handle for its parent: it takes focus (Ask for changes, D58). */
export interface MessageBoxHandle {
  focus(): void;
}

export interface MessageBoxProps {
  /** True when the project is unreachable: the textarea and Send are disabled, and the reason is shown. */
  readOnly: boolean;
  /** The planner's refusal for this project (G5, G7), or null when it has a model: the textarea and Send are disabled with it. */
  noModelReason: string | null;
  /** True while the open session's reply is being written: the textarea and Send are disabled (D52). */
  running: boolean;
  /** Sends the trimmed text. The box clears on success and keeps the text on a refusal. */
  onSend: (text: string) => Promise<SendOutcome>;
  /** The placeholder of the textarea. Unset means `Message Claude`; a card that is open asks for an answer (D53). */
  placeholder?: string;
  /** Replaces the placeholder while set: Ask for changes shows `Say what to change` (D58). */
  placeholderOverride?: string;
  /** Focuses the textarea each time this number changes after mount (Describe an idea, D55). */
  focusKey?: number;
  /** Tells the parent whether the box holds text, so an amber Next bar does not take focus over a draft (D58). */
  onDraftChange?: (hasText: boolean) => void;
  /** The box's handle: its focus, for Ask for changes (D58). React 19 passes `ref` as a prop. */
  ref?: Ref<MessageBoxHandle>;
}

export function MessageBox({
  readOnly,
  noModelReason,
  running,
  onSend,
  placeholder,
  placeholderOverride,
  focusKey,
  onDraftChange,
  ref,
}: MessageBoxProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
  }));
  const focused = useRef(focusKey);
  useEffect(() => {
    if (focusKey === undefined || focusKey === focused.current) return;
    focused.current = focusKey;
    inputRef.current?.focus();
  }, [focusKey]);
  useEffect(() => {
    onDraftChange?.(text.trim() !== '');
  }, [text, onDraftChange]);
  const inputId = useId();
  const attachId = useId();
  const reasonId = useId();
  const noModel = noModelReason !== null;

  const trimmed = text.trim();
  const sendDisabled = readOnly || noModel || running || sending || trimmed === '';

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

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  // The read-only reason takes precedence over the no-model reason (D51, D52).
  const reason = readOnly ? READ_ONLY_TEXT : (noModelReason ?? undefined);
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
            placeholder={placeholderOverride ?? placeholder ?? 'Message Claude'}
            value={text}
            disabled={inputDisabled}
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
