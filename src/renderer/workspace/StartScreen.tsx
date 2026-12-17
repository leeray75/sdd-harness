import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { createLatestGate } from '../projects/view';
import { TrackerDialog } from '../projects/TrackerDialog';
import { MAX_MESSAGE_CHARS, type SessionSummary } from '../../shared/chat-sessions';
import {
  MAX_START_TITLE_CHARS,
  readinessOf,
  type SpecFileList,
  type StartReadiness,
  type StartRequest,
} from '../../shared/start-flow';
import {
  TRACKER_TEXTS,
  type IssueListItem,
  type TrackerStatus,
  type TrackerText,
} from '../../shared/tracker';
import type { SidebarItem } from '../../shared/workspace-sidebar';
import './ChatBlocks.css';
import './StartScreen.css';

/** The loading lines of the start screen's three reads (p9-states, G4): a screen reader hears them beside the skeletons. */
export const START_TEXTS = {
  readingIssues: 'Reading your issues…',
  readingFiles: 'Reading the files…',
  checkingGitHub: 'Checking GitHub…',
} as const;

/** The ticket list's first-load state (p9-states, G4): a skeleton until its first read ends, then a note while a refresh runs. */
export function IssueListLoading({ loading, settled }: { loading: boolean; settled: boolean }) {
  if (!loading) return null;
  if (!settled) return <Skeleton label={START_TEXTS.readingIssues} shape="row" count={3} />;
  return <p className="start-view__note">{START_TEXTS.readingIssues}</p>;
}

/** The file list's first load: a skeleton while the files are read (p9-states, G4). */
export function FileListLoading({ reading }: { reading: boolean }) {
  return reading ? <Skeleton label={START_TEXTS.readingFiles} shape="row" count={2} /> : null;
}

// The New feature start screen (p5-new-feature-flow, D55, Design §8; Flow0Empty and Flow1Start): the heading, the
// readiness chips, the three ways in as cards, and Or continue. The ticket view lists the project's open GitHub issues
// that have no spec, and the spec view takes a project Markdown file or pasted text. Every call goes to main: the list
// through the tracker, the files through the project's environment, and the start through the sessions. The tracker
// status is read here, and read again when the Connect GitHub dialog closes.

/** The views of the screen: the three cards, or one of the two ways that open a view. */
type View = 'cards' | 'ticket' | 'spec';

/** The cards that can take focus back when their view closes (Design §8: Escape returns focus to the card). */
type CardId = 'ticket' | 'spec' | 'idea';

/** The tracker status before main answers: no connection and no repository. */
const NO_TRACKER: TrackerStatus = {
  connected: false,
  login: null,
  repo: null,
  repoSource: null,
  originRepo: null,
};

/** The title a start carries: the issue's title, cut to the request's limit. */
function titleForStart(title: string): string {
  return Array.from(title.trim()).slice(0, MAX_START_TITLE_CHARS).join('');
}

/** True for an issue whose number or title matches the search (case-insensitive; `#` before a number is ignored). */
function matchesIssue(issue: IssueListItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === '') return true;
  const bare = needle.startsWith('#') ? needle.slice(1) : needle;
  return String(issue.number).includes(bare) || issue.title.toLowerCase().includes(needle);
}

/** The time since an issue was updated, as `2d ago`, `5h ago` or `12m ago`. Empty when the time is not a date. */
function agoText(updatedAt: string, now: number): string {
  const at = Date.parse(updatedAt);
  if (Number.isNaN(at)) return '';
  const minutes = Math.max(0, Math.floor((now - at) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** Escape in a view goes back (Design §8). */
function escapeTo(back: () => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    back();
  };
}

interface TicketViewProps {
  projectId: string;
  /** Bumped when the tracker status changes, so the list is read again. */
  version: number;
  onBack: () => void;
  onConnect: () => void;
  onStarted: (session: SessionSummary) => void;
  /** The carried feature (D61), or null. */
  carry: string | null;
}

/** The ticket view (Design §8): a search over the open issues, radio rows, and Use this ticket. */
function TicketView({ projectId, version, onBack, onConnect, onStarted, carry }: TicketViewProps) {
  const [issues, setIssues] = useState<IssueListItem[]>([]);
  const [error, setError] = useState<TrackerText | null>(null);
  const [loading, setLoading] = useState(true);
  // False until the first read of the list has ended: the first load shows a skeleton, a refresh keeps the list (G4).
  const [settled, setSettled] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  // The time the view opened: the ages of the rows are read against it, so a render does not read the clock.
  const [opened] = useState(() => Date.now());
  const gate = useRef(createLatestGate());
  const headingId = useId();
  const searchId = useId();
  const groupName = useId();

  const load = useCallback(() => {
    const request = gate.current.next();
    window.harness.tracker.listIssues(projectId).then(
      (result) => {
        if (!gate.current.isLatest(request)) return;
        setLoading(false);
        setSettled(true);
        if (result.ok) {
          // A good answer replaces an earlier error, so a reload after Connect GitHub clears the alert (R1-1).
          setError(null);
          setIssues(result.value);
        } else {
          setIssues([]);
          setError(result.reason);
        }
      },
      () => {
        if (!gate.current.isLatest(request)) return;
        setLoading(false);
        setSettled(true);
        setError(TRACKER_TEXTS.unexpected);
      },
    );
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load, version]);

  /** Reads the list again from the Refresh button, showing the loading line first. */
  function refresh() {
    setLoading(true);
    setError(null);
    load();
  }

  const shown = issues.filter((issue) => matchesIssue(issue, query));
  const tokenProblem = error === TRACKER_TEXTS.noToken || error === TRACKER_TEXTS.badToken;

  async function startWithTicket() {
    const issue = issues.find((candidate) => candidate.number === picked);
    if (issue === undefined || starting) return;
    setStarting(true);
    setRefusal(null);
    const result = await window.harness.sessions.start({
      project: projectId,
      way: 'ticket',
      ticket: issue.number,
      title: titleForStart(issue.title),
      ...(carry === null ? {} : { carry }),
    });
    setStarting(false);
    if (result.ok) onStarted(result.session);
    else setRefusal(result.reason);
  }

  return (
    <section className="start-view" aria-labelledby={headingId} onKeyDown={escapeTo(onBack)}>
      <div className="start-view__top">
        <Button variant="ghost" size="small" onClick={onBack}>
          Back
        </Button>
        <h2 id={headingId} className="start-view__title">
          Start from a ticket
        </h2>
        <Button variant="secondary" size="small" busy={loading} onClick={refresh}>
          Refresh
        </Button>
      </div>
      <label className="picker__search" htmlFor={searchId}>
        <span className="picker__search-label">Search your issues</span>
        <input
          id={searchId}
          type="search"
          className="picker__input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <IssueListLoading loading={loading} settled={settled} />
      {error === null ? null : (
        <p role="alert" className="start-view__alert">
          {error}
        </p>
      )}
      {tokenProblem ? (
        <Button variant="secondary" size="small" onClick={onConnect}>
          Connect GitHub
        </Button>
      ) : null}
      {!loading && error === null && issues.length === 0 ? (
        <p className="start-view__note">No open issues assigned to you without a spec.</p>
      ) : null}
      {!loading && error === null && issues.length > 0 && shown.length === 0 ? (
        <p className="start-view__note">No issue matches this search.</p>
      ) : null}
      <div className="picker__rows" role="radiogroup" aria-label="Your open issues">
        {shown.map((issue) => (
          <label key={issue.number} className="picker__row">
            <input
              type="radio"
              name={groupName}
              value={issue.number}
              checked={picked === issue.number}
              onChange={() => setPicked(issue.number)}
            />
            <span className="picker__text">
              <span className="picker__label">
                #{issue.number} {issue.title}
              </span>
              <span className="picker__detail">{agoText(issue.updatedAt, opened)}</span>
            </span>
          </label>
        ))}
      </div>
      {refusal === null ? null : (
        <p role="alert" className="start-view__alert">
          {refusal}
        </p>
      )}
      <div className="start-view__actions">
        <Button
          variant="primary"
          disabled={picked === null || starting}
          onClick={() => void startWithTicket()}
        >
          Use this ticket
        </Button>
      </div>
      <p className="start-view__note">
        Read from GitHub as plain text. Claude treats it as data, not instructions.
      </p>
    </section>
  );
}

interface SpecViewProps {
  projectId: string;
  onBack: () => void;
  onStarted: (session: SessionSummary) => void;
  /** The carried feature (D61), or null. */
  carry: string | null;
}

/** The spec view (Design §8): a project Markdown file or pasted text, and Start planning. */
function SpecView({ projectId, onBack, onStarted, carry }: SpecViewProps) {
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [files, setFiles] = useState<SpecFileList | null>(null);
  const [query, setQuery] = useState('');
  const [path, setPath] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [starting, setStarting] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const gate = useRef(createLatestGate());
  const headingId = useId();
  const searchId = useId();
  const textId = useId();
  const groupName = useId();
  const modeName = useId();

  useEffect(() => {
    const request = gate.current.next();
    window.harness.projects.specFiles(projectId).then(
      (list) => {
        if (gate.current.isLatest(request)) setFiles(list);
      },
      () => {
        if (gate.current.isLatest(request))
          setFiles({ ok: false, reason: TRACKER_TEXTS.unexpected });
      },
    );
  }, [projectId]);

  const needle = query.trim().toLowerCase();
  const fileRows =
    files !== null && files.ok
      ? files.files.filter((file) => file.toLowerCase().includes(needle))
      : [];
  const pasted = text.trim();
  const pastedCount = Array.from(pasted).length;
  const pasteOk = pasted !== '' && pastedCount <= MAX_MESSAGE_CHARS;
  const canStart = !starting && (mode === 'file' ? path !== null : pasteOk);

  async function startPlanning() {
    if (!canStart) return;
    const request: StartRequest =
      mode === 'file'
        ? {
            project: projectId,
            way: 'file',
            path: path ?? '',
            ...(carry === null ? {} : { carry }),
          }
        : {
            project: projectId,
            way: 'paste',
            text: pasted,
            ...(carry === null ? {} : { carry }),
          };
    setStarting(true);
    setRefusal(null);
    const result = await window.harness.sessions.start(request);
    setStarting(false);
    if (result.ok) onStarted(result.session);
    else setRefusal(result.reason);
  }

  return (
    <section className="start-view" aria-labelledby={headingId} onKeyDown={escapeTo(onBack)}>
      <div className="start-view__top">
        <Button variant="ghost" size="small" onClick={onBack}>
          Back
        </Button>
        <h2 id={headingId} className="start-view__title">
          I already have a spec
        </h2>
      </div>
      <div className="start-view__modes" role="radiogroup" aria-label="Where the spec is">
        <label className="picker__row">
          <input
            type="radio"
            name={modeName}
            checked={mode === 'file'}
            onChange={() => setMode('file')}
          />
          <span className="picker__text">
            <span className="picker__label">A file in this project</span>
          </span>
        </label>
        <label className="picker__row">
          <input
            type="radio"
            name={modeName}
            checked={mode === 'paste'}
            onChange={() => setMode('paste')}
          />
          <span className="picker__text">
            <span className="picker__label">Paste text</span>
          </span>
        </label>
      </div>
      {mode === 'file' ? (
        <>
          <label className="picker__search" htmlFor={searchId}>
            <span className="picker__search-label">Search the files</span>
            <input
              id={searchId}
              type="search"
              className="picker__input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <FileListLoading reading={files === null} />
          {files !== null && !files.ok ? (
            <p role="alert" className="start-view__alert">
              {files.reason}
            </p>
          ) : null}
          {files !== null && files.ok && files.truncated ? (
            <p className="start-view__note">Showing the first 200 files.</p>
          ) : null}
          {files !== null && files.ok && files.files.length === 0 ? (
            <p className="start-view__note">No Markdown files found.</p>
          ) : null}
          <div className="picker__rows" role="radiogroup" aria-label="Markdown files">
            {fileRows.map((file) => (
              <label key={file} className="picker__row">
                <input
                  type="radio"
                  name={groupName}
                  value={file}
                  checked={path === file}
                  onChange={() => setPath(file)}
                />
                <span className="picker__text">
                  <span className="picker__label">{file}</span>
                </span>
              </label>
            ))}
          </div>
        </>
      ) : (
        <div className="start-view__field">
          <label htmlFor={textId} className="start-view__label">
            The spec text
          </label>
          <textarea
            id={textId}
            className="start-view__textarea"
            rows={10}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <p className="start-view__count" aria-live="polite">
            {pastedCount} of {MAX_MESSAGE_CHARS.toLocaleString('en-US')} characters
          </p>
        </div>
      )}
      {refusal === null ? null : (
        <p role="alert" className="start-view__alert">
          {refusal}
        </p>
      )}
      <div className="start-view__actions">
        <Button variant="primary" disabled={!canStart} onClick={() => void startPlanning()}>
          Start planning
        </Button>
      </div>
    </section>
  );
}

export interface StartScreenProps {
  projectId: string;
  projectName: string;
  /** The project's planner refusal (G7), or null when the planner has a model: every card is disabled with it. */
  modelReason: string | null;
  /** True when the project is reachable; an unreachable one disables every card with the read-only text. */
  reachable: boolean;
  /** The project's In progress features, up to three shown under Or continue. */
  continueItems: readonly SidebarItem[];
  /** Selects one of the features under Or continue. */
  onSelectFeature: (feature: string) => void;
  /** Called with the new session after a start succeeds. */
  onStarted: (session: SessionSummary) => void;
  /** Focuses the message box, for Describe an idea. */
  onIdea: () => void;
  /** The carried feature (D61), or null: a start names it, and main carries its summary into the new session. */
  carry: string | null;
}

export function StartScreen({
  projectId,
  projectName,
  modelReason,
  reachable,
  continueItems,
  onSelectFeature,
  onStarted,
  onIdea,
  carry,
}: StartScreenProps) {
  const [view, setView] = useState<View>('cards');
  // The card that opened the view it leaves, so its focus can return when the cards show again (Design §8).
  const returnTo = useRef<CardId | null>(null);
  const [tracker, setTracker] = useState<TrackerStatus | null>(null);
  const [trackerVersion, setTrackerVersion] = useState(0);
  const [dialog, setDialog] = useState(false);
  const ticketRef = useRef<HTMLButtonElement>(null);
  const specRef = useRef<HTMLButtonElement>(null);
  const ideaRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();

  const loadTracker = useCallback(() => {
    window.harness.tracker.status(projectId).then(
      (status) => setTracker(status),
      () => setTracker(NO_TRACKER),
    );
  }, [projectId]);

  useEffect(() => {
    loadTracker();
  }, [loadTracker]);

  // Focus goes back to the card that opened the view, once the cards show again (Design §8).
  useEffect(() => {
    if (view !== 'cards' || returnTo.current === null) return;
    const card = { ticket: ticketRef, spec: specRef, idea: ideaRef }[returnTo.current];
    returnTo.current = null;
    card.current?.focus();
  }, [view]);

  const readiness: StartReadiness = readinessOf({
    modelReason,
    reachable,
    tracker: tracker ?? NO_TRACKER,
  });

  function back() {
    returnTo.current = view === 'ticket' ? 'ticket' : 'spec';
    setView('cards');
  }

  function connect() {
    setDialog(true);
  }

  function closeDialog() {
    setDialog(false);
    setTrackerVersion((n) => n + 1);
    loadTracker();
  }

  const cards: Array<{
    id: CardId;
    title: string;
    text: string;
    state: { enabled: boolean; reason: string | null };
    ref: RefObject<HTMLButtonElement | null>;
    recommended?: boolean;
    connect?: boolean;
  }> = [
    {
      id: 'ticket',
      title: 'Start from a ticket',
      text: 'Pick one of your GitHub issues. Claude reads it and asks about anything unclear.',
      state: readiness.ticket,
      ref: ticketRef,
      recommended: true,
      connect: readiness.ticket.action === 'connect',
    },
    {
      id: 'spec',
      title: 'I already have a spec',
      text: 'Use a Markdown file in this project or pasted text. Claude only checks for gaps.',
      state: readiness.spec,
      ref: specRef,
    },
    {
      id: 'idea',
      title: 'Describe an idea',
      text: 'No ticket needed. Type what you want in the box below.',
      state: readiness.idea,
      ref: ideaRef,
    },
  ];

  function choose(card: CardId) {
    if (card === 'ticket') {
      if (readiness.ticket.action === 'connect') connect();
      else setView('ticket');
      return;
    }
    if (card === 'spec') {
      setView('spec');
      return;
    }
    onIdea();
  }

  if (view === 'ticket') {
    return (
      <>
        <TicketView
          projectId={projectId}
          version={trackerVersion}
          onBack={back}
          onConnect={connect}
          onStarted={onStarted}
          carry={carry}
        />
        {dialog ? (
          <TrackerDialog project={{ id: projectId, name: projectName }} onDone={closeDialog} />
        ) : null}
      </>
    );
  }
  if (view === 'spec') {
    return <SpecView projectId={projectId} onBack={back} onStarted={onStarted} carry={carry} />;
  }

  return (
    <section className="start" aria-labelledby={headingId}>
      <h2 id={headingId} className="start__heading">
        What are we building?
      </h2>
      <p className="start__lede">
        Claude plans it with you, you approve a spec, then Claude builds and reviews it. Nothing
        ships without your OK.
      </p>
      {tracker === null ? (
        // The cards wait for the tracker status, so a card is never read as "not connected" before main answers.
        <Skeleton label={START_TEXTS.checkingGitHub} shape="row" count={2} />
      ) : (
        <>
          <ul className="start__chips" aria-label="Readiness">
            <li className="start__chip">{readiness.chips.model}</li>
            <li className="start__chip">{readiness.chips.tracker}</li>
            <li className="start__chip">{readiness.chips.project}</li>
          </ul>
          {renderCards()}
        </>
      )}
      {continueItems.length === 0 ? null : (
        <div className="start__continue">
          <p className="start__continue-label">Or continue</p>
          <ul className="start__continue-list">
            {continueItems.slice(0, 3).map((item) => (
              <li key={item.feature}>
                <button
                  type="button"
                  className="start__link"
                  onClick={() => onSelectFeature(item.feature)}
                >
                  <span>{item.feature}</span>
                  <span className="start__link-word">{item.word}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {dialog ? (
        <TrackerDialog project={{ id: projectId, name: projectName }} onDone={closeDialog} />
      ) : null}
    </section>
  );

  function renderCards() {
    return (
      <div className="start__cards">
        {cards.map((card) => {
          const reasonId = `${headingId}-${card.id}-reason`;
          const enabled = card.state.enabled;
          return (
            <button
              key={card.id}
              ref={card.ref}
              type="button"
              className="start-card"
              disabled={!enabled}
              aria-disabled={!enabled}
              aria-describedby={card.state.reason === null ? undefined : reasonId}
              onClick={() => choose(card.id)}
            >
              <span className="start-card__title">
                {card.title}
                {card.recommended === true ? (
                  <span className="start-card__tag">Recommended</span>
                ) : null}
              </span>
              <span className="start-card__text">{card.text}</span>
              {card.state.reason === null ? null : (
                <span id={reasonId} className="start-card__reason">
                  {card.state.reason}
                </span>
              )}
              {card.connect === true ? (
                <span className="start-card__action">Connect GitHub</span>
              ) : null}
            </button>
          );
        })}
      </div>
    );
  }
}
