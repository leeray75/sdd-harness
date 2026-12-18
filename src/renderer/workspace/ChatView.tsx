import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { LoadFailed } from '../components/LoadFailed';
import { Skeleton } from '../components/Skeleton';
import { SPEC_LOCKED_TEXT, featureStartedText } from '../../shared/chat-run';
import {
  buildTotalText,
  liveTotal,
  replyUsageText,
  isEmptyTotal,
  sessionSpanOf,
  shippedLineText,
  type UsageTotal,
  type UsageView,
} from '../../shared/usage';
import { startReceiptText } from '../../shared/start-flow';
import { chatSwitchText, type ModelSwitch } from '../../shared/model-switch';
import {
  BUILD_EVENT_TEXTS,
  RECEIPT_TEXTS,
  separatorText,
  timeText,
  type AskCard,
  type ChatItem,
  type ChatMessage,
  type ChatStep,
} from '../../shared/chat-sessions';
import { specProblemOf, type BuildChoice } from '../../shared/build-run';
import type { FeatureBuild, ShipState } from '../../shared/bridge';
import type { Headline } from '../../shared/documents-pane';
import type { PathId } from '../../shared/workflow';
import { BuildCard } from './BuildCard';
import { BuildChoiceCards } from './BuildChoiceCards';
import { EventLine } from './EventLine';
import { Picker } from './Picker';
import { ProgressSteps } from './ProgressSteps';
import { QuestionCard, type CardAnswer } from './QuestionCard';
import { Receipt } from './Receipt';
import { ReviewResultCard } from './ReviewResultCard';
import type { NextBarOutcome } from './NextBar';
import { ShipReply } from './ShipReply';
import { CarriedCard } from './CarriedCard';
import { ShippedCard } from './ShippedCard';
import { WhoDoesWhatCard } from './WhoDoesWhatCard';
import type { ProjectModelState } from '../../shared/chat-run';
import './Chat.css';

// The chat list of the Workspace (p5-chat-sessions, D51, Design §6; the live card, the token line and the stopped and
// error replies are p5-planner-chat, D52; the steps, question cards, pickers, receipts and event lines are
// p5-chat-blocks, D53): date separators, user bubbles aligned right, assistant cards with Copy, the question card of a
// reply that asked, its receipt, the event lines, the empty and skipped lines, a scroll to the latest message, and the reply
// that is being written. It shows what main read and streamed; a click on a card answers it through onAnswer.

/** The reply being written: the text streamed so far, its progress steps, and the time the run started (D52, D53). */
export interface LiveReply {
  text: string;
  startedAt: number;
  steps: ChatStep[];
  /** Set once the reply moved to its backup model (p8-backup-switch-over, G5). */
  switched?: ModelSwitch;
}

/**
 * The build of the chat's linked feature (p6-build-start, D59): the cards drawn in the chat. The Who does what card shows
 * at spec-approved, the build card under the latest "Started the build" receipt, and the choice cards at a pause.
 */
export interface ChatBuildView {
  feature: string;
  /** The feature's project id, for the one-time first-ship question on the shipped card (p9-pilot-metrics, AC4). */
  project?: string | null;
  /** The feature's node: spec-approved, paused, or another node that shows no card. */
  node: PathId | null;
  /** The build was cut off by a restart: no card shows its choices. */
  interrupted: boolean;
  /** The build's documents read, or null until it has come. */
  docs: FeatureBuild | null;
  pausedBy: 'you' | 'spec problem' | null;
  revisionsLeft: number;
  /** The project's model rows and source (G6), or null when there is none: the Who does what card reads them. */
  models: ProjectModelState | null;
  onSeeEverySteps: () => void;
  /** The paused choice, through the same call as the bar's button for it. */
  onChoice: (choice: BuildChoice) => Promise<NextBarOutcome>;
  /** The ship facts (D60) of a build-done or closed feature, or null: the ship reply draws under its receipt. */
  ship: ShipState | null;
  /** The review result (D60) while SUMMARY.md exists, or null: the review card draws under "Build finished". */
  review: ChatReview | null;
  /** The latest build's time and cost (p9-usage-tracking, G7), or null when there is no record: the cards draw no line. */
  usage?: UsageView | null;
  /** The feature's total cost, for the shipped card, or null when it has no record. */
  featureTotal?: UsageTotal | null;
}

/** The review result's card and the shipped card (D60): their figures, their actions and their texts. */
export interface ChatReview {
  headlines: Headline[];
  /** The commit message shown: the edited one, else the proposed one. */
  message: string | null;
  /** The approval has been made: the card is read-only. */
  committed: boolean;
  notesOpen: boolean;
  onNotesOpenChange: (open: boolean) => void;
  onReport: () => void;
  onSaveMessage: (text: string) => void;
  onSendChanges: (items: string[]) => Promise<NextBarOutcome>;
  /** SUMMARY.md's runtime checks and open issues, for the shipped card. */
  followUps: string[];
  onCopyTicket: () => Promise<NextBarOutcome>;
  /** The feature's branch when it is pushed (D61), or null. */
  branch: string | null;
  onStartNextFeature: () => Promise<NextBarOutcome>;
  onOpenPullRequest: () => Promise<NextBarOutcome>;
}

export interface ChatViewProps {
  /** The session's messages, answers and events, in file order. Empty for an empty or a new chat. */
  items: readonly ChatItem[];
  /** The linked feature's build cards, or null for a chat with no feature (D59). */
  build?: ChatBuildView | null;
  /** Lines of the file that main skipped when it read the session. */
  skipped: number;
  /** True when the project is unreachable: every input of every block is disabled, and the empty line is the shorter one. */
  readOnly: boolean;
  /** The shown session's id, or null for an empty chat. A change of it scrolls the list to the latest message. */
  sessionKey: string | null;
  /** The reply being written in the shown session, or null when none is. Outside the announced list (D52). */
  live: LiveReply | null;
  /** The card the user can answer now, or null (D53). */
  openCard: string | null;
  /** Answers a card with an option's index (D53). */
  onAnswer: (card: string, choice: number) => void;
  /** The shown session is not read yet: a skeleton shows where the messages go (p9-states, G4). Off by default. */
  loading?: boolean;
  /** The shown session's read failed: the chat says so, with Try again (p9-states, G4). Off by default. */
  failed?: boolean;
  /** Reads the shown session again (Try again after a failed read). */
  onTryAgain?: () => void;
}

/** The chat's first-load texts (p9-states, G4). The screen reader hears the loading line. */
export const CHAT_LOAD_TEXTS = {
  loading: 'Loading the chat…',
  failed: 'The chat could not be read.',
} as const;

/** The default Try again: nothing to read again. */
const noTryAgain = (): void => undefined;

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
    // The tokens and the cost (p9-usage-tracking, G7); an older message has the tokens only.
    return (
      <span className="chat-msg__meta">
        {replyUsageText(message.tokens, message.cost, message.unpriced)}
      </span>
    );
  }
  return null;
}

/**
 * The shipped card's line (p9-usage-tracking, G7): the session's clock time and the feature's cost. Null when the feature has
 * no record, as for a build from before this work.
 */
function shippedUsageText(items: readonly ChatItem[], total: UsageTotal | null): string | null {
  if (total === null || isEmptyTotal(total)) return null;
  const span = sessionSpanOf(items);
  return shippedLineText(span?.ms ?? null, span?.fromTicket ?? false, total);
}

/** What a message row needs of the session's cards: their answers, the open card, and the inputs' state (D53). */
interface CardContext {
  answers: ReadonlyMap<string, CardAnswer>;
  openCard: string | null;
  disabled: boolean;
  onAnswer: (card: string, choice: number) => void;
}

/** The question card or the picker of a reply that asked, with its state (D53). */
function CardBlock({ card, context }: { card: AskCard; context: CardContext }): ReactNode {
  const answer = context.answers.get(card.id) ?? null;
  const open = context.openCard === card.id;
  const onAnswer = (choice: number) => context.onAnswer(card.id, choice);
  if (card.kind === 'pick') {
    return (
      <Picker
        card={card}
        answer={answer}
        open={open}
        disabled={context.disabled}
        onAnswer={onAnswer}
      />
    );
  }
  return (
    <QuestionCard
      card={card}
      answer={answer}
      open={open}
      disabled={context.disabled}
      onAnswer={onAnswer}
    />
  );
}

function MessageRow({
  message,
  context,
}: {
  message: ChatMessage;
  context: CardContext;
}): ReactNode {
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
        {message.switched === undefined ? null : (
          <EventLine text={chatSwitchText(message.switched)} />
        )}
        <ProgressSteps steps={message.steps ?? []} live={false} />
        {message.text === '' ? null : (
          <div className={errored ? 'chat-msg__card chat-msg__card--error' : 'chat-msg__card'}>
            {message.text}
          </div>
        )}
        {message.ask === undefined ? null : <CardBlock card={message.ask} context={context} />}
        <div className="chat-msg__foot">
          <CopyButton text={message.text} />
          <ReplyNote message={message} />
        </div>
      </div>
    </li>
  );
}

/** The card of the reply being written: its progress steps, the streamed text so far, and the writing pill (D52, D53). */
function LiveCard({ live }: { live: LiveReply }) {
  return (
    <div className="chat-msg chat-msg--assistant chat-msg--live">
      <AssistantAvatar />
      <div className="chat-msg__body">
        <div className="chat-msg__head">
          <span className="chat-msg__name">Claude</span>{' '}
          <span className="chat-msg__time">· {timeText(live.startedAt)}</span>{' '}
          <span className="chat-msg__pill">writing…</span>
        </div>
        {live.switched === undefined ? null : <EventLine text={chatSwitchText(live.switched)} />}
        <ProgressSteps steps={live.steps} live />
        <div className="chat-msg__card">{live.text}</div>
      </div>
    </div>
  );
}

/** The text of an event line (D53): the fixed texts of shared/chat-run.ts. */
function eventText(item: Extract<ChatItem, { kind: 'event' }>): string {
  if (item.event === 'spec-locked') return SPEC_LOCKED_TEXT;
  if (
    item.event === 'build-interrupted' ||
    item.event === 'build-failed' ||
    item.event === 'build-finished'
  ) {
    return BUILD_EVENT_TEXTS[item.event];
  }
  return featureStartedText(item.feature);
}

export function ChatView({
  items,
  build = null,
  skipped,
  readOnly,
  sessionKey,
  live,
  openCard,
  onAnswer,
  loading = false,
  failed = false,
  onTryAgain = noTryAgain,
}: ChatViewProps) {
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
  }, [sessionKey, items.length, liveLength]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    // The list's own size grows when a card is drawn after the last line (D59), so the latest line stays in view.
    if (el.firstElementChild !== null) observer.observe(el.firstElementChild);
    return () => {
      observer.disconnect();
    };
  }, []);

  // The cards by id, and the answer each one holds (a click, or a typed message), read before the rows are made.
  const cards = new Map<string, AskCard>();
  const answers = new Map<string, CardAnswer>();
  for (const item of items) {
    if (item.kind === 'message' && item.message.ask !== undefined) {
      cards.set(item.message.ask.id, item.message.ask);
    }
    if (item.kind === 'answer') {
      answers.set(item.card, 'choice' in item ? { choice: item.choice } : 'typed');
    }
  }
  const context: CardContext = {
    answers,
    openCard,
    // Every input of every block is disabled while the project is read-only or a reply is being written (D53).
    disabled: readOnly || live !== null,
    onAnswer,
  };

  const rows: ReactNode[] = [];
  let previousAt: number | null = null;
  // The latest "Started the build" receipt of the linked feature carries the build card; earlier ones show none (D59).
  let latestBuildAt = -1;
  // The latest "Build finished" line carries the review card; the latest approval and shipping carry their cards (D60).
  let latestFinishedAt = -1;
  let latestApprovedAt = -1;
  let latestShippedAt = -1;
  items.forEach((item, at) => {
    if (item.kind === 'receipt' && item.receipt === 'started-build') latestBuildAt = at;
    if (item.kind === 'event' && item.event === 'build-finished') latestFinishedAt = at;
    if (item.kind === 'receipt' && item.receipt === 'approved-result') latestApprovedAt = at;
    if (item.kind === 'receipt' && item.receipt === 'marked-done') latestShippedAt = at;
  });
  items.forEach((item, at) => {
    if (item.kind === 'message') {
      const message = item.message;
      if (previousAt === null || dayOf(previousAt) !== dayOf(message.at)) {
        rows.push(
          <li key={`day-${message.id}`} className="chat__separator">
            {separatorText(message.at, now)}
          </li>,
        );
      }
      previousAt = message.at;
      rows.push(<MessageRow key={message.id} message={message} context={context} />);
      return;
    }
    if (item.kind === 'answer') {
      // A click shows its receipt; a typed answer shows none, since the user's own message shows it (D53).
      const card = cards.get(item.card);
      if (card === undefined || !('choice' in item)) return;
      const label = card.options[item.choice]?.label ?? '';
      const text = card.kind === 'pick' ? `Picked ${label}` : label;
      rows.push(
        <li key={`answer-${at}`} className="chat-blocks__receipt">
          <Receipt text={text} />
        </li>,
      );
      return;
    }
    if (item.kind === 'carry') {
      // The carried summary (D61) is drawn as its read-only card at the top of the session (AC5).
      rows.push(
        <li key={`carry-${at}`} className="chat__card">
          <CarriedCard feature={item.from} summary={item.summary} />
        </li>,
      );
      return;
    }
    if (item.kind === 'start') {
      // A start (D55) shows its receipt, right-aligned, with its time; a paste's bubble follows as a user message.
      rows.push(
        <li key={`start-${at}`} className="chat-blocks__receipt">
          <Receipt text={startReceiptText(item.line)} />
          <span className="chat-msg__time">· {timeText(item.line.at)}</span>
        </li>,
      );
      return;
    }
    if (item.kind === 'receipt') {
      // A receipt (D58) shows its fixed text and tone, right-aligned with its time, as the start's receipt does.
      const receipt = RECEIPT_TEXTS[item.receipt];
      rows.push(
        <li key={`receipt-${at}`} className="chat-blocks__receipt">
          <Receipt text={receipt.text} tone={receipt.tone} />
          <span className="chat-msg__time">· {timeText(item.at)}</span>
        </li>,
      );
      if (build !== null && item.receipt === 'started-build' && at === latestBuildAt) {
        if (build.docs !== null && build.feature === item.feature) {
          rows.push(
            <li key={`build-${at}`} className="chat__card">
              <BuildCard
                build={build.docs}
                onSeeEverySteps={build.onSeeEverySteps}
                usage={build.usage ?? null}
              />
            </li>,
          );
        }
      }
      // The ship reply (D60) under the latest approval, and the shipped card under the latest shipping.
      if (build !== null && build.feature === item.feature) {
        if (item.receipt === 'approved-result' && at === latestApprovedAt && build.ship !== null) {
          rows.push(
            <li key={`ship-${at}`} className="chat__card">
              <ShipReply ship={build.ship} message={build.review?.message ?? null} />
            </li>,
          );
        }
        if (item.receipt === 'marked-done' && at === latestShippedAt && build.review !== null) {
          rows.push(
            <li key={`shipped-${at}`} className="chat__card">
              <ShippedCard
                feature={item.feature}
                followUps={build.review.followUps}
                branch={build.review.branch}
                onCopyTicket={build.review.onCopyTicket}
                onStartNextFeature={build.review.onStartNextFeature}
                onOpenPullRequest={build.review.onOpenPullRequest}
                usageText={shippedUsageText(items, build.featureTotal ?? null)}
                project={build.project ?? null}
              />
            </li>,
          );
        }
      }
      return;
    }
    rows.push(
      <li key={`event-${at}`} className="chat__event">
        <EventLine text={eventText(item)} />
      </li>,
    );
    // The review card under the latest "Build finished" line, while SUMMARY.md exists (D60).
    if (
      build !== null &&
      build.review !== null &&
      item.kind === 'event' &&
      item.event === 'build-finished' &&
      at === latestFinishedAt &&
      build.feature === item.feature
    ) {
      const review = build.review;
      rows.push(
        <li key={`review-${at}`} className="chat__card">
          <ReviewResultCard
            headlines={review.headlines}
            message={review.message}
            committed={review.committed}
            readOnly={readOnly}
            notesOpen={review.notesOpen}
            onNotesOpenChange={review.onNotesOpenChange}
            onReport={review.onReport}
            onSaveMessage={review.onSaveMessage}
            onSendChanges={review.onSendChanges}
            usageText={
              build.usage === null || build.usage === undefined
                ? null
                : buildTotalText(liveTotal(build.usage))
            }
          />
        </li>,
      );
    }
  });

  // The cards of the linked feature after the last line (D59): the Who does what card at spec-approved, and the paused
  // choices at a pause. Neither is saved; both are drawn from the node and the build.
  if (build !== null && !build.interrupted) {
    if (build.node === 'spec-approved') {
      rows.push(
        <li key="who-does-what" className="chat__card">
          <WhoDoesWhatCard models={build.models} />
        </li>,
      );
    } else if (build.node === 'paused') {
      rows.push(
        <li key="choices" className="chat__card">
          <BuildChoiceCards
            pausedBy={build.pausedBy}
            problem={specProblemOf(build.docs?.ledgerText ?? null)}
            revisionsLeft={build.revisionsLeft}
            readOnly={readOnly}
            onChoice={build.onChoice}
          />
        </li>,
      );
    }
  }

  return (
    <div className="chat">
      {/* The scroll area takes the focus and has a name, so the keyboard can scroll it (p9-accessibility, G9). */}
      <div
        className="chat__scroll"
        role="region"
        aria-label="Chat messages"
        tabIndex={0}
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
          {/* The list is a live region that reads only what arrives while it is shown (p9-accessibility, G6). A new chat, or the
              end of a chat's first load, draws a new list, so its history is not read; a message added later is read once. */}
          <ol
            key={`${sessionKey ?? ''}|${loading ? 'loading' : 'loaded'}`}
            className="chat__list"
            aria-live="polite"
            aria-label="Messages"
          >
            {rows}
          </ol>
          {live === null ? null : <LiveCard live={live} />}
          {items.length === 0 && live === null ? (
            loading ? (
              <Skeleton label={CHAT_LOAD_TEXTS.loading} shape="line" count={3} />
            ) : failed ? (
              <LoadFailed text={CHAT_LOAD_TEXTS.failed} onTryAgain={onTryAgain} />
            ) : (
              <p className="chat__empty">
                {readOnly
                  ? 'No messages yet.'
                  : 'No messages yet. Describe what you want to build.'}
              </p>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
