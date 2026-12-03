import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { tokensText } from '../../shared/chat-run';
import { separatorText, timeText, type ChatMessage } from '../../shared/chat-sessions';
import './Chat.css';

// The chat list of the Workspace (p5-chat-sessions, D51, Design §6; the live card, the token line and the stopped and
// error replies are p5-planner-chat, D52): date separators, user bubbles aligned right, assistant cards with Copy, the
// empty and skipped lines, a scroll to the latest message, and the reply that is being written. It shows what main read
// and streamed; it writes nothing.

/** The reply being written: the text streamed so far, and the time the run started (D52). */
export interface LiveReply {
  text: string;
  startedAt: number;
}

export interface ChatViewProps {
  /** The messages of the shown session, oldest first. Empty for an empty or a new chat. */
  messages: readonly ChatMessage[];
  /** Lines of the file that main skipped when it read the session. */
  skipped: number;
  /** True when the project is unreachable: its empty line is the shorter one (Design §6). */
  readOnly: boolean;
  /** The shown session's id, or null for an empty chat. A change of it scrolls the list to the latest message. */
  sessionKey: string | null;
  /** The reply being written in the shown session, or null when none is. Outside the announced list (D52). */
  live: LiveReply | null;
}

/** A local calendar day, as a key: two times on one day have the same key. */
function dayOf(at: number): string {
  return new Date(at).toDateString();
}

/** The copy label's time before it returns to `Copy`. */
const COPIED_MS = 2000;

type CopyState = 'idle' | 'copied' | 'failed';

/** The Copy button of an assistant message. It writes the text, then shows Copied or Couldn't copy for 2 s. */
function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => {
      setState('idle');
    }, COPIED_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
  }

  const label = state === 'copied' ? 'Copied' : state === 'failed' ? "Couldn't copy" : 'Copy';
  return (
    <Button
      variant="ghost"
      size="small"
      className="chat-msg__copy"
      aria-label="Copy message"
      onClick={() => void copy()}
    >
      {label}
    </Button>
  );
}

/** The sparkle tile of an assistant message (Design §6: a 30 px tile). */
function AssistantAvatar() {
  return (
    <span className="chat-msg__avatar" aria-hidden="true">
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M12 3l2.5 5.5L20 11l-5.5 2.5L12 19l-2.5-5.5L4 11l5.5-2.5z" />
      </svg>
    </span>
  );
}

/**
 * What a saved assistant reply shows beside Copy (D52): its token count when it was answered, `Stopped` when Stop ended
 * it, and nothing for an error (its text is the error text in the card).
 */
function ReplyNote({ message }: { message: ChatMessage }): ReactNode {
  if (message.status === 'stopped') {
    return <span className="chat-msg__meta chat-msg__meta--stopped">Stopped</span>;
  }
  if (message.status === 'error') return null;
  if (message.tokens !== undefined) {
    return <span className="chat-msg__meta">{tokensText(message.tokens)}</span>;
  }
  return null;
}

function MessageRow({ message }: { message: ChatMessage }): ReactNode {
  const time = timeText(message.at);
  if (message.role === 'user') {
    return (
      <li className="chat-msg chat-msg--user">
        <span className="chat-msg__label">You · {time}</span>
        <div className="chat-msg__bubble">{message.text}</div>
      </li>
    );
  }
  const errored = message.status === 'error';
  return (
    <li className="chat-msg chat-msg--assistant">
      <AssistantAvatar />
      <div className="chat-msg__body">
        <div className="chat-msg__head">
          <span className="chat-msg__name">Claude</span>{' '}
          <span className="chat-msg__time">· {time}</span>
        </div>
        <div className={errored ? 'chat-msg__card chat-msg__card--error' : 'chat-msg__card'}>
          {message.text}
        </div>
        <div className="chat-msg__foot">
          <CopyButton text={message.text} />
          <ReplyNote message={message} />
        </div>
      </div>
    </li>
  );
}

/** The card of the reply being written: the streamed text so far, and the writing pill (D52). */
function LiveCard({ live }: { live: LiveReply }) {
  return (
    <div className="chat-msg chat-msg--assistant chat-msg--live">
      <AssistantAvatar />
      <div className="chat-msg__body">
        <div className="chat-msg__head">
          <span className="chat-msg__name">Claude</span>{' '}
          <span className="chat-msg__time">· {timeText(live.startedAt)}</span>{' '}
          <span className="chat-msg__pill" aria-label="writing">
            writing…
          </span>
        </div>
        <div className="chat-msg__card">{live.text}</div>
      </div>
    </div>
  );
}

export function ChatView({ messages, skipped, readOnly, sessionKey, live }: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // The day texts (Today, Yesterday) are read against the time the chat was opened.
  const [now] = useState(() => Date.now());

  // Whether the list is at its latest message. It stays at the bottom when its box changes size (the header's title
  // or the message box can grow after the messages arrive), so the latest message stays in view.
  const atBottom = useRef(true);

  // The list scrolls to its latest message on open, on a change of session, after a message is added and as the
  // reply being written grows.
  const liveLength = live === null ? 0 : live.text.length;
  useEffect(() => {
    const el = scrollRef.current;
    if (el === null) return;
    el.scrollTop = el.scrollHeight;
    atBottom.current = true;
  }, [sessionKey, messages.length, liveLength]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  const rows: ReactNode[] = [];
  messages.forEach((message, at) => {
    const previous = messages[at - 1];
    if (previous === undefined || dayOf(previous.at) !== dayOf(message.at)) {
      rows.push(
        <li key={`day-${message.id}`} className="chat__separator">
          {separatorText(message.at, now)}
        </li>,
      );
    }
    rows.push(<MessageRow key={message.id} message={message} />);
  });

  return (
    <div className="chat">
      <div
        className="chat__scroll"
        ref={scrollRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          atBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 4;
        }}
      >
        <div className="chat__column">
          {skipped > 0 ? (
            <p className="chat__note">
              Some lines of this chat could not be read and were skipped.
            </p>
          ) : null}
          <ol className="chat__list" aria-live="polite" aria-label="Messages">
            {rows}
          </ol>
          {live === null ? null : <LiveCard live={live} />}
          {messages.length === 0 && live === null ? (
            <p className="chat__empty">
              {readOnly ? 'No messages yet.' : 'No messages yet. Describe what you want to build.'}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
