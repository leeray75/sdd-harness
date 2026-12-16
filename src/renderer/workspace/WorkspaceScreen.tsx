import { useCallback, useEffect, useRef, useState } from 'react';
import { UnreachableBanner } from '../components/UnreachableBanner';
import { projectsLoadOf } from '../../shared/projects-load';
import { ProjectlessMain } from './ProjectlessMain';
import { ACTION_FAILED_TEXT, createLatestGate } from '../projects/view';
import type { Page } from '../shell/NavRail';
import type { ModelState } from '../../shared/chat-run';
import { modelReasonOf, projectOf, rowOf, startReasonOf } from '../../shared/model-view';
import type { ProjectOverview, ProjectsOverview } from '../../shared/project-overview';
import {
  CHAT_REASONS,
  linkedSessionItem,
  openCardOf,
  sessionItem,
  type SendTarget,
  type SessionSummary,
  type SessionView,
  type WorkspaceView,
} from '../../shared/chat-sessions';
import { lockOf, type StepperInput, stepperOf } from '../../shared/stage-stepper';
import { issueNumberFor } from '../../shared/tracker';
import type { PathId } from '../../shared/workflow';
import {
  historyItems,
  inProgressItems,
  NEW_FEATURE_ITEM,
  READ_ONLY_TEXT,
  type SidebarItem,
} from '../../shared/workspace-sidebar';
import { CHAT_RUN_REASONS, type ChatRunEvent, type RunState } from '../../shared/chat-run';
import { nextBarOf, NEXT_BAR_TEXTS, type NextBarInput } from '../../shared/next-bar';
import type { BuildStateResult, FeatureBuild, ShipState } from '../../shared/bridge';
import { ChatView, type ChatBuildView, type ChatReview, type LiveReply } from './ChatView';
import { useNow, useUsageFigures } from './usage-hooks';
import { parseSummary, type SummaryFile } from '../../shared/spec-docs';
import { reviewHeadlines } from '../../shared/documents-pane';
import { LockChip, TicketChip } from './HeaderChips';
import { ModelsButton } from './ModelsButton';
import { MessageBox, type MessageBoxHandle, type SendOutcome } from './MessageBox';
import { NextBarView, type NextBarOutcome } from './NextBar';
import {
  approveResultCall,
  approveSpecCall,
  copyTicketCall,
  markDoneCall,
  nextBuildOf,
  openPullRequestCall,
  pauseBuildCall,
  resumeBuildCall,
  reviseBuildCall,
  startBuildCall,
} from './next-bar-calls';
import { StageStepper } from './StageStepper';
import { DocumentsPane, type DocsSelection } from './DocumentsPane';
import type { BuildsTarget } from '../builds/BuildsPage';
import { Sidebar, type Selection } from './Sidebar';
import { CarriedCard } from './CarriedCard';
import { StartScreen } from './StartScreen';
import './Workspace.css';

// The Workspace page (D50, p5-workspace-shell, Design §5; the chat is p5-chat-sessions, D51). The sidebar sits beside a
// main column: the read-only banner of an unreachable project, the header with the selected feature's or session's name,
// and the chat (its list and its message box). The page reads the overview the Projects screen reads (D46), and the
// sessions and the saved view from main; it writes the view on each change of project or selection.

/** The state the selection is kept in. It belongs to one project: a change of project clears it (Design §5). */
interface ViewState {
  projectId: string | null;
  selection: Selection;
  /** True once the New feature item has been added for this project (it is unsaved, Design §5). */
  newItem: boolean;
}

/** The project the page starts on: the first connected project in overview order, else the first, else none. */
function defaultProjectId(projects: readonly ProjectOverview[]): string | null {
  return projects.find((project) => project.state === 'connected')?.id ?? projects[0]?.id ?? null;
}

/** The kept project when it is still listed, else the default (the same rule when the selected one leaves). */
function resolveProjectId(
  projects: readonly ProjectOverview[],
  kept: string | null,
): string | null {
  if (kept !== null && projects.some((project) => project.id === kept)) return kept;
  return defaultProjectId(projects);
}

/**
 * The stored view, resolved once against the overview (D51). The stored project is kept when it is still listed. The
 * stored selection is kept when it still resolves: a feature in either list, `new` on a reachable project, or a session
 * (checked against the session list when that arrives). Anything else is the default (D50).
 */
function restoredViewOf(projects: readonly ProjectOverview[], stored: WorkspaceView): ViewState {
  const projectId = resolveProjectId(projects, stored.project);
  const project = projects.find((candidate) => candidate.id === projectId) ?? null;
  const kept = stored.project === projectId ? stored.selection : null;
  if (kept === null || project === null) return { projectId, selection: null, newItem: false };
  if (kept.kind === 'new') {
    const reachable = project.state === 'connected';
    return reachable
      ? { projectId, selection: kept, newItem: true }
      : { projectId, selection: null, newItem: false };
  }
  if (kept.kind === 'feature') {
    const listed =
      project.open.some((item) => item.feature === kept.feature) ||
      project.history.some((item) => item.feature === kept.feature);
    return listed
      ? { projectId, selection: kept, newItem: false }
      : { projectId, selection: null, newItem: false };
  }
  return { projectId, selection: kept, newItem: false };
}

/** The newest session of a project linked to this feature slug, or null. Main's findByFeature gives the same one. */
function sessionForFeature(
  sessions: readonly SessionSummary[],
  feature: string,
): SessionSummary | null {
  let best: SessionSummary | null = null;
  for (const session of sessions) {
    if (session.feature !== feature) continue;
    if (best === null || session.updated > best.updated) best = session;
  }
  return best;
}

/** The session the selection shows (Design §5): a feature's session, the chosen session, or none (an empty chat). */
function shownSessionOf(selection: Selection, sessions: readonly SessionSummary[]): string | null {
  if (selection === null || selection.kind === 'new') return null;
  if (selection.kind === 'session') return selection.session;
  return sessionForFeature(sessions, selection.feature)?.id ?? null;
}

/** The replies being written, by session id: each one's run id, and the text streamed so far (D52). */
type LiveRuns = Record<string, LiveReply & { run: string }>;

/**
 * Applies one run event (D52). A start resets its session's text; text is added when the run matches; an end clears it.
 * Events of other sessions, and of a run that is not the live one, change nothing.
 */
function applyRunEvent(prev: LiveRuns, event: ChatRunEvent): LiveRuns {
  if (event.kind === 'start') {
    return {
      ...prev,
      [event.session]: { run: event.run, text: '', startedAt: Date.now(), steps: [] },
    };
  }
  const current = prev[event.session];
  if (current === undefined || current.run !== event.run) return prev;
  if (event.kind === 'end') {
    const next = { ...prev };
    delete next[event.session];
    return next;
  }
  if (event.kind === 'step') {
    return { ...prev, [event.session]: { ...current, steps: [...current.steps, event.step] } };
  }
  if (event.kind === 'restart') {
    // The reply started again (D68): the text becomes the text to keep, with none of the dropped part.
    return { ...prev, [event.session]: { ...current, text: event.text } };
  }
  if (event.kind === 'switched') {
    return { ...prev, [event.session]: { ...current, switched: event.switched } };
  }
  if (event.kind !== 'text') return prev;
  return { ...prev, [event.session]: { ...current, text: current.text + event.text } };
}

/**
 * Brings one session's live reply in line with main's run state (D52), read on a change of the shown session and after
 * a change in the sessions. A run's text already held is kept when it is longer than main's.
 */
function syncRunState(prev: LiveRuns, session: string, state: RunState): LiveRuns {
  if (!state.running) {
    if (prev[session] === undefined) return prev;
    const next = { ...prev };
    delete next[session];
    return next;
  }
  const held = prev[session];
  if (
    held !== undefined &&
    held.run === state.run &&
    held.text.length >= state.text.length &&
    (held.switched !== undefined || state.switched === undefined)
  ) {
    return prev;
  }
  const startedAt = held !== undefined && held.run === state.run ? held.startedAt : Date.now();
  return {
    ...prev,
    [session]: {
      run: state.run,
      text: state.text,
      startedAt,
      steps: state.steps,
      ...(state.switched === undefined ? {} : { switched: state.switched }),
    },
  };
}

/** The target a send names (D51): the chosen session, the feature, or a new chat. */
function sendTargetOf(selection: Selection): SendTarget | null {
  if (selection === null) return null;
  if (selection.kind === 'session') return { kind: 'session', session: selection.session };
  if (selection.kind === 'feature') return { kind: 'feature', feature: selection.feature };
  return { kind: 'new' };
}

/**
 * A command sent to the Workspace from outside it: the shortcuts (Ctrl/Cmd+P and N, Design §7) and Continue planning
 * or New feature on the Projects screen (Design §8). Each command is a new object, so the page applies it once.
 */
export type WorkspaceCommand =
  | { kind: 'switcher' }
  | { kind: 'new-feature' }
  | { kind: 'open'; projectId: string; feature: string | null };

export interface WorkspaceScreenProps {
  /** Switches the page: All projects opens Projects, Models & settings opens Models. */
  onNavigate: (page: Page) => void;
  /** The model state the window reads (G6): the rows of the project the Workspace shows, read again on each change. */
  modelState: ModelState | null;
  /** Reports the project the Workspace shows (its id), or null when none is shown: App reads that project's models. */
  onProjectChange: (projectId: string | null) => void;
  /** Opens the Add project wizard on the Projects page. */
  onAddProject: () => void;
  /** Reports the title bar's breadcrumb: the project's name and location, or `Workspace` with no project. */
  onLocation: (parts: readonly string[]) => void;
  /** The last command sent to the page, or null. */
  command: WorkspaceCommand | null;
  /** Reports the selected feature (its project and slug), or null when none is selected: the Builds page shows it (G2). */
  onFeatureChange: (target: BuildsTarget | null) => void;
  /** Opens the Builds page for a feature (See every step, p7-tasks-panel). */
  onOpenBuilds: (target: BuildsTarget) => void;
}

export function WorkspaceScreen({
  onNavigate,
  onAddProject,
  onLocation,
  command,
  modelState,
  onProjectChange,
  onFeatureChange,
  onOpenBuilds,
}: WorkspaceScreenProps) {
  // The planner's row decides the chat, the New feature screen and the message box (G7); the card reads the project's rows.
  const modelProject = projectOf(modelState);
  const modelReason = modelReasonOf(rowOf(modelState, 'planner'));
  const noModel = modelReason !== null;
  const [overview, setOverview] = useState<ProjectsOverview | null>(null);
  // The latest project read failed (p9-states, G3). With an overview on screen the last list stays.
  const [overviewFailed, setOverviewFailed] = useState(false);
  const [view, setView] = useState<ViewState>({ projectId: null, selection: null, newItem: false });
  const [query, setQuery] = useState('');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Counts each Describe an idea press, so the message box takes focus (D55).
  const [ideaFocus, setIdeaFocus] = useState(0);
  // The message box's focus handle (Ask for changes, D58), and whether its draft holds text (the amber focus rule).
  const messageBox = useRef<MessageBoxHandle>(null);
  const [draftHasText, setDraftHasText] = useState(false);
  // The view key (persistedKey) on which Ask for changes was pressed: the placeholder shows until the next send or a
  // change of selection, which changes the key (D58).
  const [changeAsk, setChangeAsk] = useState<string | null>(null);
  const gate = useRef(createLatestGate());

  // The saved view (D51): read once at mount, and applied once when the overview has also arrived.
  const [stored, setStored] = useState<WorkspaceView | null>(null);
  const [restored, setRestored] = useState(false);

  // The sessions of the selected project, as main last listed them, and a counter that main's change event moves.
  const [sessionList, setSessionList] = useState<{
    project: string;
    items: SessionSummary[];
  } | null>(null);
  const [sessionsVersion, setSessionsVersion] = useState(0);
  const sessionGate = useRef(createLatestGate());

  // The session shown, with the id it was read for, so a stale read never shows under another selection.
  // The shown session's read: its view, or `failed` when the read was refused (p9-states, G4). Null until a read ends.
  const [shown, setShown] = useState<{
    session: string;
    view: SessionView | null;
    failed: boolean;
  } | null>(null);
  // Counts the Try again presses of a failed chat read, so the read runs again (G4).
  const [chatRetry, setChatRetry] = useState(0);
  const viewGate = useRef(createLatestGate());

  // The repository of the selected project, read once per project selection (p6-stepper-and-header, D56), and the
  // refusal of the ticket chip, kept with the selection it was made on so the next selection clears it.
  const [repoRead, setRepoRead] = useState<{ project: string; repo: string | null } | null>(null);
  // The carried summary of a closed feature (D61), held by the New feature screen until a start or a send takes it.
  const [carried, setCarried] = useState<{
    project: string;
    feature: string;
    summary: string;
  } | null>(null);
  const [ticketRefusal, setTicketRefusal] = useState<{ key: string; text: string } | null>(null);

  /** Asks for the overview. Only the newest request may write the screen, so an older answer never wins. */
  const load = useCallback(() => {
    const request = gate.current.next();
    window.harness.projects.list().then(
      (next) => {
        if (gate.current.isLatest(request)) {
          setOverview(next);
          setOverviewFailed(false);
        }
      },
      () => {
        // The last overview stays on screen; a first read that fails shows the alert (p9-states, G3).
        if (gate.current.isLatest(request)) setOverviewFailed(true);
      },
    );
  }, []);

  useEffect(() => {
    load();
    return window.harness.projects.onChanged(load);
  }, [load]);

  useEffect(() => {
    let live = true;
    window.harness.sessions.getView().then(
      (saved) => {
        if (live) setStored(saved);
      },
      () => {
        if (live) setStored({ project: null, selection: null });
      },
    );
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => window.harness.sessions.onChanged(() => setSessionsVersion((n) => n + 1)), []);

  // The planner's reply stream (D52). It is kept per session, so a reply keeps streaming while another chat is shown.
  const [runs, setRuns] = useState<LiveRuns>({});
  useEffect(
    () =>
      window.harness.sessions.onRun((event) => {
        setRuns((prev) => applyRunEvent(prev, event));
      }),
    [],
  );

  // Derived state. A project change, or a feature that left both lists, clears the selection by construction.
  const projects = overview?.projects ?? [];
  const projectsLoad = projectsLoadOf(overview, overviewFailed);
  const activeId = resolveProjectId(projects, view.projectId);
  const project = projects.find((candidate) => candidate.id === activeId) ?? null;
  const sameProject = project !== null && view.projectId === activeId;
  const listReady = sessionList !== null && sessionList.project === activeId;
  const projectSessions = listReady ? sessionList.items : [];
  // The project in view is reported to App, which reads its model rows (G7).
  useEffect(() => {
    onProjectChange(activeId);
  }, [activeId, onProjectChange]);
  const chatItems: SidebarItem[] = projectSessions
    .filter((session) => session.feature === null)
    .map(sessionItem);
  const openItems: SidebarItem[] = project === null ? [] : inProgressItems(project);
  const history = project === null || overview === null ? [] : historyItems(project, overview.now);
  // A session linked to a feature (D52) lists under its feature, until the overview has that feature itself.
  const linkedItems: SidebarItem[] = projectSessions
    .map(linkedSessionItem)
    .filter(
      (item): item is SidebarItem =>
        item !== null &&
        !openItems.some((open) => open.feature === item.feature) &&
        !history.some((past) => past.feature === item.feature),
    );
  const newItem = sameProject && view.newItem;
  const inProgress = [
    ...(newItem ? [NEW_FEATURE_ITEM] : []),
    ...chatItems,
    ...linkedItems,
    ...openItems,
  ];
  let selection: Selection = sameProject ? view.selection : null;
  if (selection?.kind === 'new' && !newItem) selection = null;
  if (selection?.kind === 'feature') {
    const kept = selection.feature;
    const listed =
      openItems.some((item) => item.feature === kept) ||
      history.some((item) => item.feature === kept);
    if (!listed) selection = null;
  }
  // A chat-only session or a session linked to a feature (D52) still resolves to its own selection.
  if (selection?.kind === 'session' && listReady) {
    const kept = selection.session;
    if (!projectSessions.some((session) => session.id === kept)) {
      selection = null;
    }
  }

  const unreachable = project !== null && project.state === 'unreachable';
  const newFeatureEnabled = project !== null && !unreachable;
  const shownSession = shownSessionOf(selection, projectSessions);
  const shownView = shown !== null && shown.session === shownSession ? shown.view : null;
  // The chat's first load (G4): a session not read yet shows a skeleton, and a refused read says so. A chat with no session
  // (no selection) keeps its own empty text.
  const chatRead = shown !== null && shown.session === shownSession ? shown : null;
  // Until the session list is read, a feature or session selection may have a chat we have not seen yet: that is loading too (R1-2).
  const chatAwaitingList = selection !== null && selection.kind !== 'new' && !listReady;
  const chatLoading = chatAwaitingList || (shownSession !== null && chatRead === null);
  const chatFailed = chatRead !== null && chatRead.failed;
  const liveReply = shownSession === null ? null : (runs[shownSession] ?? null);

  // The project's repository is read once per project selection (D56): the ticket chip opens an issue of it only.
  useEffect(() => {
    if (activeId === null) return;
    let live = true;
    window.harness.tracker.status(activeId).then(
      (status) => {
        if (live) setRepoRead({ project: activeId, repo: status.repo });
      },
      () => {
        if (live) setRepoRead({ project: activeId, repo: null });
      },
    );
    return () => {
      live = false;
    };
  }, [activeId]);

  // The title bar follows the project (Design §2).
  const locationKey = project === null ? '' : `${project.name}\n${project.location}`;
  useEffect(() => {
    onLocation(locationKey === '' ? ['Workspace'] : locationKey.split('\n'));
  }, [locationKey, onLocation]);

  // The sessions of the selected project are listed again on each change, and when the project changes.
  useEffect(() => {
    if (activeId === null) return;
    const request = sessionGate.current.next();
    window.harness.sessions.list(activeId).then(
      (items) => {
        if (sessionGate.current.isLatest(request)) setSessionList({ project: activeId, items });
      },
      () => {
        if (sessionGate.current.isLatest(request)) setSessionList({ project: activeId, items: [] });
      },
    );
  }, [activeId, sessionsVersion]);

  // The shown session is read again on each change, so a send or a push shows the new message.
  useEffect(() => {
    if (activeId === null || shownSession === null) return;
    const request = viewGate.current.next();
    window.harness.sessions.read(activeId, shownSession).then(
      (result) => {
        if (viewGate.current.isLatest(request)) {
          const ok = 'messages' in result;
          setShown({ session: shownSession, view: ok ? result : null, failed: !ok });
        }
      },
      () => {
        if (viewGate.current.isLatest(request))
          setShown({ session: shownSession, view: null, failed: true });
      },
    );
  }, [activeId, shownSession, sessionsVersion, chatRetry]);

  // The shown session's run state is read on each change of the shown session, and when the sessions change, so a
  // reload or a switch shows the reply that is being written (D52).
  useEffect(() => {
    if (activeId === null || shownSession === null) return;
    let active = true;
    window.harness.sessions.runState({ project: activeId, session: shownSession }).then(
      (state) => {
        if (active) setRuns((prev) => syncRunState(prev, shownSession, state));
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [activeId, shownSession, sessionsVersion]);

  // The view is saved on each change of project or selection, once it is restored and its sessions are listed, so the
  // first state never overwrites the saved one.
  const persisted: WorkspaceView = { project: activeId, selection };
  const persistedKey = JSON.stringify(persisted);
  useEffect(() => {
    if (!restored || !listReady) return;
    void window.harness.sessions
      .setView(JSON.parse(persistedKey) as WorkspaceView)
      .catch(() => undefined);
  }, [restored, listReady, persistedKey]);

  /** A project pick clears the feature selection and the New feature item (Design §5). */
  function pickProject(projectId: string) {
    setView({ projectId, selection: null, newItem: false });
    setRefusal(null);
  }

  function select(next: Selection) {
    setView({ projectId: activeId, selection: next, newItem });
  }

  /** New feature adds the one unsaved item and selects it; pressing it again selects the same item. */
  function startNew() {
    if (!newFeatureEnabled || activeId === null) return;
    setView({ projectId: activeId, selection: { kind: 'new' }, newItem: true });
  }

  /** Reconnect is the gesture-checked action, called from the click. A refusal is shown in the banner. */
  async function reconnect() {
    if (project === null) return;
    setRefusal(null);
    setBusy(true);
    try {
      const result = await window.harness.projects.action({
        action: 'reconnect',
        project: project.id,
      });
      if (!result.ok) setRefusal(result.reason);
    } catch {
      // The call itself failed: the busy flag still clears, and the banner says so (R1-3).
      setRefusal(ACTION_FAILED_TEXT);
    } finally {
      setBusy(false);
    }
  }

  /**
   * Sends the message box's text (D51). On a New feature chat, the first send switches the selection to the new session
   * and drops the New item. A refusal is returned to the box, which keeps its text.
   */
  async function sendMessage(text: string): Promise<SendOutcome> {
    const target = sendTargetOf(selection);
    if (activeId === null || target === null) return { ok: false, reason: CHAT_REASONS.request };
    // A new chat takes the carried summary (D61); a refused send keeps it on the screen.
    const carry =
      target.kind === 'new' && carried?.project === activeId ? carried?.feature : undefined;
    const result = await window.harness.sessions.send(
      carry === undefined
        ? { project: activeId, target, text }
        : { project: activeId, target, text, carry },
    );
    if (!result.ok) return { ok: false, reason: result.reason };
    if (carry !== undefined) setCarried(null);
    setChangeAsk(null);
    if (selection?.kind === 'new' && sameProject) {
      // The new session is added to the list in the same batch as the selection, so the selection never resolves to
      // nothing while main's list is fetched again (the list is listed again below as well).
      const created = result.session;
      setSessionList((prev) =>
        prev !== null && prev.project === activeId
          ? {
              project: activeId,
              items: [created, ...prev.items.filter((session) => session.id !== created.id)],
            }
          : prev,
      );
      setView({
        projectId: activeId,
        selection: { kind: 'session', session: created.id },
        newItem: false,
      });
    }
    setSessionsVersion((n) => n + 1);
    return { ok: true };
  }

  /**
   * A start from the New feature screen (D55) selects the new session and drops the New item, as a first send does. The
   * session is added to the list in the same batch, and the list is listed again.
   */
  function startedWith(session: SessionSummary) {
    if (activeId === null) return;
    // A start took the carried summary, if there was one (D61).
    setCarried(null);
    setSessionList((prev) =>
      prev !== null && prev.project === activeId
        ? {
            project: activeId,
            items: [session, ...prev.items.filter((listed) => listed.id !== session.id)],
          }
        : prev,
    );
    setView({
      projectId: activeId,
      selection: { kind: 'session', session: session.id },
      newItem: false,
    });
    setSessionsVersion((n) => n + 1);
  }

  /**
   * Answers the shown session's open card with one option (D53). Main writes the answer and starts the next run; the
   * window follows by the session change and the run events. A refusal leaves the card as it is.
   */
  function answerCard(card: string, choice: number): void {
    if (activeId === null || shownSession === null) return;
    void window.harness.sessions.answer({
      project: activeId,
      session: shownSession,
      card,
      choice,
    });
  }

  /** Stops the shown session's reply (D52). A refusal is returned to the box's alert line. */
  async function stopReply(): Promise<SendOutcome> {
    if (activeId === null || shownSession === null) {
      return { ok: false, reason: CHAT_RUN_REASONS.notRunning };
    }
    const result = await window.harness.sessions.stop({ project: activeId, session: shownSession });
    return result.ok ? { ok: true } : { ok: false, reason: result.reason };
  }

  /** Applies one command: the switcher opens, New feature is started, or a project and feature is opened. */
  function applyCommand(next: WorkspaceCommand) {
    if (next.kind === 'switcher') {
      if (project !== null) setSwitcherOpen(true);
      return;
    }
    if (next.kind === 'new-feature') {
      startNew();
      return;
    }
    const target = projects.find((candidate) => candidate.id === next.projectId);
    if (target === undefined) return;
    setRefusal(null);
    setSwitcherOpen(false);
    if (next.feature !== null) {
      setView({
        projectId: target.id,
        selection: { kind: 'feature', feature: next.feature },
        newItem: false,
      });
      return;
    }
    // New feature on a card: the new item is selected only when the project is reachable (Design §8).
    const reachable = target.state === 'connected';
    setView({
      projectId: target.id,
      selection: reachable ? { kind: 'new' } : null,
      newItem: reachable,
    });
  }

  // The saved view is applied once, during render (the React pattern for a prop change), once both the overview and the
  // stored view have arrived (D51). A command waits for that, so a stored view never overwrites a command.
  if (!restored && overview !== null && stored !== null) {
    setRestored(true);
    setView(restoredViewOf(overview.projects, stored));
  }

  // A command is applied once, during render (the React pattern for a prop change), so the page never paints the
  // state before the command. It waits until the overview has loaded, since a command needs the projects.
  const [applied, setApplied] = useState<WorkspaceCommand | null>(null);
  if (restored && command !== applied && overview !== null) {
    setApplied(command);
    if (command !== null) applyCommand(command);
  }

  // The header (p6-stepper-and-header, Design §2): the stepper's input from the selection, the overview and the shown chat.
  // A feature's node is the overview's open node, else `closed` for a shipped one. A chat-only session has no feature.
  const sessionId = selection?.kind === 'session' ? selection.session : null;
  const linkedFeature =
    sessionId === null
      ? null
      : (projectSessions.find((session) => session.id === sessionId)?.feature ?? null);
  const featureName = selection?.kind === 'feature' ? selection.feature : linkedFeature;
  const openEntry =
    featureName === null || project === null
      ? null
      : (project.open.find((item) => item.feature === featureName) ?? null);
  const closedEntry =
    featureName === null || project === null
      ? null
      : (project.history.find((item) => item.feature === featureName) ?? null);
  const featureNode: PathId | null =
    openEntry !== null ? openEntry.node : closedEntry !== null ? 'closed' : null;
  const ticket = openEntry?.ticket ?? closedEntry?.ticket ?? '';
  const chatStarted =
    shownView !== null &&
    shownView.items.some((item) => item.kind === 'start' || item.kind === 'message');
  const chatQuestion = shownView !== null && openCardOf(shownView.items) !== null;
  let stepperInput: StepperInput | null = null;
  if (selection?.kind === 'new') stepperInput = { kind: 'new' };
  else if (featureNode !== null) {
    stepperInput = { kind: 'feature', node: featureNode, questionOpen: chatQuestion };
  } else if (selection?.kind === 'session') {
    stepperInput = { kind: 'session', started: chatStarted, questionOpen: chatQuestion };
  }
  const lockState = lockOf(stepperInput?.kind === 'feature' ? stepperInput.node : null);
  const repo = repoRead !== null && repoRead.project === activeId ? repoRead.repo : null;
  const opensIssue = ticket !== '' && issueNumberFor(ticket, repo) !== null;
  const refusalText =
    ticketRefusal !== null && ticketRefusal.key === persistedKey ? ticketRefusal.text : null;

  /** Opens the selected feature's GitHub issue (D56). Main reads the ticket and the repository; a refusal is kept here. */
  async function openTicket() {
    if (activeId === null || featureName === null) return;
    const result = await window.harness.tracker.openTicket(activeId, featureName);
    if (!result.ok) setTicketRefusal({ key: persistedKey, text: result.reason });
  }

  // The documents pane (D57) shows the feature's documents, a chat-only session's Story, the New item, or nothing.
  let docsSelection: DocsSelection = { kind: 'none' };
  if (project !== null && featureName !== null && featureNode !== null) {
    docsSelection = {
      kind: 'feature',
      projectId: project.id,
      feature: featureName,
      node: featureNode,
      session: shownSession,
    };
  } else if (project !== null && selection?.kind === 'session') {
    docsSelection = { kind: 'session', projectId: project.id, session: selection.session };
  } else if (selection?.kind === 'new') {
    docsSelection = { kind: 'new' };
  }

  // The build (p6-build-start, D59): the feature's documents read (its build facts) and its build state, read on selection
  // and again when the window is told the build or the feature's folder changed.
  const [buildRead, setBuildRead] = useState<{
    key: string;
    docs: FeatureBuild | null;
    state: BuildStateResult | null;
    /** The ship facts of a build-done or closed feature (D60), or null. */
    ship: ShipState | null;
    /** SUMMARY.md, parsed, while the file exists (D60); null otherwise. */
    summary: SummaryFile | null;
  } | null>(null);
  const [buildVersion, setBuildVersion] = useState(0);
  // The review result's state (D60): the message the user edited (kept until a restart, for the feature in view), the
  // notes field that Ask for changes opens, and the request that selects the Report tab.
  const [messageEdit, setMessageEdit] = useState<{ key: string; text: string } | null>(null);
  const [notesKey, setNotesKey] = useState<string | null>(null);
  const [reportRequest, setReportRequest] = useState(0);
  const buildKey = activeId !== null && featureName !== null ? `${activeId}/${featureName}` : null;
  // The selected feature is reported to the app, so the Builds page and the rail show it (p7-tasks-panel, G2). Only a change
  // of the feature reports, so the callback's identity does not matter here.
  const targetKey = buildKey ?? '';
  useEffect(() => {
    if (activeId === null || featureName === null) {
      onFeatureChange(null);
      return;
    }
    onFeatureChange({ projectId: activeId, feature: featureName });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reports on a change of the selected feature only
  }, [targetKey]);
  /** See every step (D59, p7-tasks-panel): opens the Builds page for the selected feature. */
  function openBuildsPage() {
    if (activeId !== null && featureName !== null) {
      onOpenBuilds({ projectId: activeId, feature: featureName });
    }
  }
  useEffect(() => {
    if (activeId === null || featureName === null) return;
    const key = `${activeId}/${featureName}`;
    let current = true;
    void Promise.all([
      window.harness.featureDocs.read(activeId, featureName),
      window.harness.build.state({ project: activeId, feature: featureName }),
    ]).then(
      ([read, state]) => {
        if (current) {
          setBuildRead({
            key,
            docs: read.ok && read.docs !== null ? read.docs.build : null,
            state,
            ship: read.ok && read.docs !== null ? read.docs.ship : null,
            summary:
              read.ok && read.docs !== null && read.docs.files['SUMMARY.md'].text !== null
                ? parseSummary(read.docs.files['SUMMARY.md'].text)
                : null,
          });
        }
      },
      () => {
        if (current) setBuildRead({ key, docs: null, state: null, ship: null, summary: null });
      },
    );
    return () => {
      current = false;
    };
  }, [activeId, featureName, buildVersion]);
  useEffect(() => {
    if (activeId === null || featureName === null) return;
    const again = (project: string, feature: string) => {
      if (project === activeId && feature === featureName) setBuildVersion((n) => n + 1);
    };
    const offBuild = window.harness.build.onChanged((event) => again(event.project, event.feature));
    const offDocs = window.harness.featureDocs.onChanged((event) =>
      again(event.projectId, event.feature),
    );
    return () => {
      offBuild();
      offDocs();
    };
  }, [activeId, featureName]);
  // The time and cost of the feature's build (p9-usage-tracking, G7): read again on a push, and counted up once a second while
  // a step runs.
  const usageFigures = useUsageFigures(activeId, featureName);
  const usageNow = useNow(usageFigures !== null && usageFigures.runningSince !== null);
  const buildView = buildRead !== null && buildRead.key === buildKey ? buildRead : null;
  const buildDocs = buildView?.docs ?? null;
  const buildState = buildView?.state ?? null;
  const buildShip = buildView?.ship ?? null;
  const buildSummary = buildView?.summary ?? null;
  const buildHasController = buildState?.hasController ?? false;
  // The commit message the card shows and Approve sends: the edited one for this feature, else the proposed one (D60).
  const commitMessage =
    messageEdit !== null && messageEdit.key === buildKey
      ? messageEdit.text
      : (buildShip?.proposedMessage ?? null);
  const notesOpen = notesKey !== null && notesKey === buildKey;
  const nextBuild = nextBuildOf(
    buildView === null ? null : { state: buildState, build: buildDocs },
  );

  // The Next bar (p6-next-bar, D58, Design §2): the screen, the node and the chat's state, derived by nextBarOf. A chat
  // linked to a feature reads as that feature's bar; a chat-only session reads as the chat bar.
  let barInput: NextBarInput | null = null;
  if (selection?.kind === 'new') {
    barInput = {
      screen: 'start',
      node: null,
      running: false,
      questionOpen: false,
      hasSession: true,
      readOnly: unreachable,
      noModel,
      build: null,
      ship: null,
      pushed: false,
      hasRepo: false,
      buildLive: false,
    };
  } else if (selection?.kind === 'session' && linkedFeature === null) {
    barInput = {
      screen: 'chat',
      node: null,
      running: liveReply !== null,
      questionOpen: chatQuestion,
      hasSession: true,
      readOnly: unreachable,
      noModel,
      build: null,
      ship: null,
      pushed: false,
      hasRepo: false,
      buildLive: false,
    };
  } else if (selection !== null) {
    barInput = {
      screen: 'feature',
      node: featureNode,
      running: liveReply !== null,
      questionOpen: chatQuestion,
      hasSession: featureName !== null && sessionForFeature(projectSessions, featureName) !== null,
      readOnly: unreachable,
      noModel,
      build: nextBuild,
      ship: buildShip,
      // The branch is pushed and named (D61): the pull request page needs both. The repository is the project's (D56).
      pushed: buildShip !== null && buildShip.pushed === true && buildShip.branch !== null,
      hasRepo: repo !== null,
      buildLive: buildHasController,
    };
  }
  const bar = barInput === null ? null : nextBarOf(barInput);

  /** After an action, the session list and the shown chat are read again, and the overview (the node) too. */
  function afterAction() {
    load();
    setSessionsVersion((n) => n + 1);
  }

  /** Approve plan (D58): main writes the plan's Status line and starts the planner for the spec. */
  function approvePlanNow(): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return Promise.resolve({ ok: false, reason: CHAT_REASONS.request });
    }
    return window.harness
      .approvePlan({ project: activeId, feature: featureName })
      .then((result) => {
        afterAction();
        return result;
      });
  }

  /**
   * Approve spec (D3, D36): the click calls the human-only channel at once, so the click is the user's gesture. A refusal
   * is returned with main's reason.
   */
  function approveSpecNow(): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return Promise.resolve({ ok: false, reason: CHAT_REASONS.request });
    }
    return approveSpecCall({ project: activeId, feature: featureName }).then((result) => {
      afterAction();
      return result;
    });
  }

  /**
   * Approve and push, or Push again (D60): the human-only approve-result, from the click. Approve sends the card's
   * message; Push again, once the approval is made, sends none. Then the feature is read again.
   */
  function approveResultNow(): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return Promise.resolve({ ok: false, reason: CHAT_REASONS.request });
    }
    const retry = buildShip?.approved === true;
    const message = !retry && commitMessage !== null ? commitMessage : null;
    return approveResultCall({ project: activeId, feature: featureName }, message).then(
      (result) => {
        afterBuild();
        return result;
      },
    );
  }

  /** Mark as done (D60): the human-only mark-done, from the click. Then the feature is read again. */
  function markDoneNow(): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return Promise.resolve({ ok: false, reason: CHAT_REASONS.request });
    }
    return markDoneCall({ project: activeId, feature: featureName }).then((result) => {
      afterBuild();
      return result;
    });
  }

  /** Ask for changes (D60): sends the notes of the review card as one change per item; the build runs them in the background. */
  function sendChangesNow(items: string[]): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return Promise.resolve({ ok: false, reason: CHAT_REASONS.request });
    }
    return window.harness
      .buildChanges({ project: activeId, feature: featureName, items })
      .then((result) => {
        afterBuild();
        return result.ok ? { ok: true } : { ok: false, reason: result.reason };
      });
  }

  /**
   * Start next feature (D61): main builds the carried summary from the closed feature's files, and the New feature screen
   * opens with it as a carried card. The renderer sends only the feature; a refusal is returned to the bar.
   */
  async function startNextFeatureNow(): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return { ok: false, reason: CHAT_REASONS.request };
    }
    const result = await window.harness.nextFeature.carrySummary(activeId, featureName);
    if (!result.ok) return { ok: false, reason: result.reason };
    setCarried({ project: activeId, feature: result.value.feature, summary: result.value.summary });
    startNew();
    return { ok: true };
  }

  /** Open pull request (D61): main builds and checks GitHub's page for the pushed branch, and opens it. */
  async function openPullRequestNow(): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return { ok: false, reason: CHAT_REASONS.request };
    }
    return openPullRequestCall({ project: activeId, feature: featureName });
  }

  /** Copy ticket (D60): copies SUBTASK.md's text, read from the feature's documents. */
  async function copyTicketNow(): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return { ok: false, reason: CHAT_REASONS.request };
    }
    return copyTicketCall({ project: activeId, feature: featureName });
  }

  /**
   * Ask for changes: at build-done it opens the review card's notes field (D60); before that it focuses the message box
   * and asks for the changes in it, until the next send or a change (D58).
   */
  function askForChanges() {
    if (featureNode === 'build-done') {
      setNotesKey(buildKey);
      return;
    }
    setChangeAsk(persistedKey);
    messageBox.current?.focus();
  }

  /** The build's calls (D59): each one reads the build state and the documents again after it. */
  function afterBuild() {
    setBuildVersion((n) => n + 1);
    afterAction();
  }

  /** Runs one build call for the selected feature, and reads the build again after it. */
  function buildCall<T extends { ok: boolean; reason?: string }>(
    call: (project: string, feature: string) => Promise<T>,
  ): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return Promise.resolve({ ok: false, reason: CHAT_REASONS.request });
    }
    return call(activeId, featureName).then((result) => {
      afterBuild();
      return result.ok
        ? { ok: true }
        : { ok: false, reason: result.reason ?? NEXT_BAR_TEXTS.failed };
    });
  }

  /** Start build (D59): main starts the build in the background and returns once it has started. */
  function startBuildNow(): Promise<NextBarOutcome> {
    return buildCall((project, feature) => startBuildCall({ project, feature }));
  }

  /** Pause (D59): the build pauses after its current step. */
  function pauseNow(): Promise<NextBarOutcome> {
    return buildCall((project, feature) => pauseBuildCall({ project, feature }));
  }

  /** Continue or Stop the build at a pause (D59). */
  function resumeNow(choice: 'continue' | 'stop'): Promise<NextBarOutcome> {
    return buildCall((project, feature) => resumeBuildCall({ project, feature }, choice));
  }

  /**
   * Revise the spec (D59): the build's revise, then the human-only edit from the same click (D3). The planner's revise run
   * starts in main when the edit goes through.
   */
  async function reviseNow(): Promise<NextBarOutcome> {
    if (activeId === null || featureName === null) {
      return { ok: false, reason: CHAT_REASONS.request };
    }
    const result = await reviseBuildCall({ project: activeId, feature: featureName });
    afterBuild();
    return result;
  }

  // The review result's card and its texts (D60): drawn while SUMMARY.md exists, read-only once the approval is made.
  const reviewCard: ChatReview | null =
    buildSummary === null || featureName === null
      ? null
      : {
          headlines: reviewHeadlines(buildSummary),
          message: commitMessage,
          committed: buildShip?.approved ?? false,
          notesOpen,
          onNotesOpenChange: (open) => setNotesKey(open && buildKey !== null ? buildKey : null),
          onReport: () => setReportRequest((n) => n + 1),
          onSaveMessage: (text) => {
            if (buildKey !== null) setMessageEdit({ key: buildKey, text });
          },
          onSendChanges: sendChangesNow,
          followUps: [...buildSummary.runtimeChecks, ...buildSummary.openIssues],
          onCopyTicket: copyTicketNow,
          // The pull request line is drawn only when the branch is pushed (D61).
          branch: buildShip?.pushed === true && buildShip.branch !== null ? buildShip.branch : null,
          onStartNextFeature: startNextFeatureNow,
          onOpenPullRequest: openPullRequestNow,
        };

  // The carried card of this project (D61), drawn above the New feature screen until a start or a send takes it.
  const carriedHere = carried !== null && carried.project === activeId ? carried : null;

  // The build's cards in the chat (D59): the feature's node, its build and the choices. Null for a chat with no feature.
  const chatBuild: ChatBuildView | null =
    featureName === null || featureNode === null || buildView === null
      ? null
      : {
          feature: featureName,
          node: featureNode,
          interrupted: buildDocs?.interrupted ?? false,
          docs: buildDocs,
          pausedBy: nextBuild?.pausedBy ?? null,
          revisionsLeft: nextBuild?.revisionsLeft ?? 2,
          models: modelProject,
          onSeeEverySteps: openBuildsPage,
          onChoice: (choice) => (choice === 'revise' ? reviseNow() : resumeNow(choice)),
          ship: buildShip,
          review: reviewCard,
          usage:
            usageFigures === null
              ? null
              : {
                  total: usageFigures.build,
                  runningSince: usageFigures.runningSince,
                  now: usageNow,
                },
          featureTotal: usageFigures === null ? null : usageFigures.feature,
        };

  const nextBarNode =
    bar === null ? null : (
      <>
        <NextBarView
          bar={bar}
          focusOnAmber={!draftHasText}
          onStop={stopReply}
          onApprovePlan={approvePlanNow}
          onApproveSpec={approveSpecNow}
          onAskForChanges={askForChanges}
          onStartBuild={startBuildNow}
          onNotNow={() => messageBox.current?.focus()}
          onSeeEverySteps={openBuildsPage}
          onPause={pauseNow}
          onContinue={() => resumeNow('continue')}
          onRevise={reviseNow}
          onStopBuild={() => resumeNow('stop')}
          onApproveResult={approveResultNow}
          onMarkDone={markDoneNow}
          onNotYet={() => messageBox.current?.focus()}
          onCopyTicket={copyTicketNow}
          onStartNextFeature={startNextFeatureNow}
          onOpenPullRequest={openPullRequestNow}
        />
      </>
    );

  const title =
    selection === null
      ? 'Pick a feature or start a new one'
      : selection.kind === 'new'
        ? NEW_FEATURE_ITEM.feature
        : selection.kind === 'session'
          ? (projectSessions.find((session) => session.id === selection.session)?.title ??
            shownView?.summary.title ??
            '')
          : selection.feature;

  return (
    <div className="workspace">
      <Sidebar
        projects={projects}
        project={project}
        projectsLoad={projectsLoad}
        switcherOpen={switcherOpen}
        onSwitcherOpenChange={setSwitcherOpen}
        onPickProject={pickProject}
        onReconnect={() => void reconnect()}
        reconnecting={busy}
        onAllProjects={() => onNavigate('projects')}
        onAddProject={onAddProject}
        onModels={() => onNavigate('models')}
        inProgress={inProgress}
        history={history}
        selection={selection}
        onSelect={select}
        newFeatureEnabled={newFeatureEnabled}
        onNewFeature={startNew}
        query={query}
        onQueryChange={setQuery}
      />
      <div className="workspace__main">
        {project === null ? (
          <ProjectlessMain
            projectsLoad={projectsLoad}
            onAddProject={onAddProject}
            onTryAgain={load}
          />
        ) : (
          <>
            {unreachable ? (
              <UnreachableBanner
                className="workspace__banner"
                text={READ_ONLY_TEXT}
                busy={busy}
                refusal={refusal}
                onReconnect={() => void reconnect()}
              />
            ) : null}
            <header className="workspace__header">
              <div className="workspace__title-row">
                <h1 className="workspace__title">{title}</h1>
                {selection !== null && ticket !== '' ? (
                  <TicketChip
                    ticket={ticket}
                    opensIssue={opensIssue}
                    onOpen={() => void openTicket()}
                  />
                ) : null}
                {stepperInput === null ? null : <LockChip state={lockState} />}
                <ModelsButton modelState={modelState} onOpen={() => onNavigate('models')} />
              </div>
              {refusalText === null ? null : (
                <p role="status" className="workspace__ticket-status">
                  {refusalText}
                </p>
              )}
              {stepperInput === null ? null : <StageStepper items={stepperOf(stepperInput)} />}
            </header>
            <DocumentsPane
              selection={docsSelection}
              sessionsVersion={sessionsVersion}
              reportRequest={reportRequest}
            />
            <section role="region" aria-label="Chat" className="workspace__chat">
              {selection === null ? null : selection.kind === 'new' ? (
                <>
                  {carriedHere === null ? null : (
                    <div>
                      <CarriedCard
                        feature={carriedHere.feature}
                        summary={carriedHere.summary}
                        onRemove={() => setCarried(null)}
                      />
                    </div>
                  )}
                  <StartScreen
                    projectId={project.id}
                    carry={carriedHere?.feature ?? null}
                    projectName={project.name}
                    modelReason={startReasonOf(rowOf(modelState, 'planner'))}
                    reachable={!unreachable}
                    continueItems={openItems.slice(0, 3)}
                    onSelectFeature={(feature) => select({ kind: 'feature', feature })}
                    onStarted={startedWith}
                    onIdea={() => setIdeaFocus((n) => n + 1)}
                  />
                  {nextBarNode}
                  <MessageBox
                    ref={messageBox}
                    readOnly={unreachable}
                    noModelReason={modelReason}
                    running={false}
                    onSend={sendMessage}
                    focusKey={ideaFocus}
                    onDraftChange={setDraftHasText}
                  />
                </>
              ) : (
                <>
                  <ChatView
                    items={shownView?.items ?? []}
                    build={chatBuild}
                    skipped={shownView?.skipped ?? 0}
                    readOnly={unreachable}
                    sessionKey={shownSession}
                    live={liveReply}
                    openCard={shownView?.openCard ?? null}
                    onAnswer={answerCard}
                    loading={chatLoading}
                    failed={chatFailed}
                    onTryAgain={() => setChatRetry((count) => count + 1)}
                  />
                  {nextBarNode}
                  <MessageBox
                    ref={messageBox}
                    readOnly={unreachable}
                    noModelReason={modelReason}
                    running={liveReply !== null}
                    placeholder={
                      shownView?.openCard ? 'Answer the question, or type your own' : undefined
                    }
                    placeholderOverride={
                      changeAsk === persistedKey ? NEXT_BAR_TEXTS.changePlaceholder : undefined
                    }
                    onSend={sendMessage}
                    onDraftChange={setDraftHasText}
                  />
                </>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
