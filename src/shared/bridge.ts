// Contract between the preload bridge and the main process. Shared by both
// sides, so it must not import Node, Electron or DOM APIs.

import type {
  AddProjectRequest,
  AddProjectResult,
  BrowseRequest,
  BrowseResult,
  ChecksRequest,
  ChecksResult,
  DockerInfo,
  DockerRequest,
  WhereInfo,
} from './add-project';
import type { ChatRunEvent, ModelState, RunState } from './chat-run';
import type {
  SendRequest,
  SendResult,
  SessionSummary,
  SessionView,
  WorkspaceView,
} from './chat-sessions';
import type { HumanActionResult, HumanRequest } from './human-actions';
import type { PilotView } from './pilot-metrics';
import type { UpdateResult, UpdateSnapshot, UpdateStateAnswer } from './app-update';
import type { SpecFileList, StartRequest, StartResult } from './start-flow';
import type {
  ProjectActionRequest,
  ProjectActionResult,
  ProjectsOverview,
} from './project-overview';
import type {
  AddServerRequest,
  AddServerResult,
  KeyBrowseRequest,
  KeyBrowseResult,
  ProbeResult,
  RemoveServerResult,
  ServerIdRequest,
  TrustRequest,
  TrustResult,
} from './ssh-server-form';
import type { IssueListItem, TrackerResult, TrackerStatus } from './tracker';
import type { StorySource } from './documents-pane';
import type { LedgerFile } from './spec-docs';
import type { CarrySummaryResult, OpenPullRequestResult } from './next-feature';
import type { PathId } from './workflow';
import type { ActivityRecord } from './build-activity';
import type { UsageChanged, UsageFigures } from './usage';
import type { BudgetWarning, UsagePageAnswer } from './usage-page';
import type { SettingsResult, UsagePriceRequest } from './usage-settings';
import type { ProviderCheck, ModelsSnapshot } from './models-overview';
import type {
  ConnectionRequest,
  HostedRequest,
  ModelsResult,
  ServerRequest,
  TestAnswer,
} from './add-server';
import type {
  AddServerAnswer,
  AssignAnswer,
  AssignmentChange,
  ListingAnswer,
  ProbeAnswer,
} from './test-assign';

/** The five documents the pane reads, by file name (D57). */
export type FeatureDocName = 'PLAN.md' | 'SPECS.md' | 'tasks.md' | 'SUBTASK.md' | 'SUMMARY.md';

/** One document as main read it: its state, its modification time, whether it was cut, and its text (null unless present). */
export interface FeatureDocFile {
  state: 'present' | 'absent' | 'unreadable';
  mtimeMs: number;
  truncated: boolean;
  text: string | null;
}

/** One feature's documents and the facts its tabs derive from (D57). */
export interface FeatureDocs {
  feature: string;
  /** The engine's node of the feature, detected from its files and approval. */
  node: PathId;
  /** The build ledger's state is running. */
  ledgerRunning: boolean;
  /** PLAN.md's Status is approved. */
  planApproved: boolean;
  /** The checked and open boxes of tasks.md. */
  tasks: { checked: number; open: number };
  files: Record<FeatureDocName, FeatureDocFile>;
  /** The build's facts (D59): its ledger, its text, its tasks, and whether a controller is live. */
  build: FeatureBuild;
  /** The ship facts (D60), read only at build-done and closed; null at any other node. */
  ship: ShipState | null;
  /**
   * The project's current branch, read at every node (p7-tasks-panel, revision 1) through the git module and the
   * environment. Null when HEAD is detached, git fails, or the root is not a repository; no call names it.
   */
  branch: string | null;
  /**
   * The git line counts of the project's changed files (p7-rounds-agents-issues, G5), read at the build, review and done
   * nodes only (implementing, reviewing, build-done); null at any other node and when the read fails.
   */
  lineCounts: LineCount[] | null;
}

/**
 * One changed file's line counts, from git (p7-rounds-agents-issues). `binary` is true for a binary file, and then the
 * counts are 0. A rename gives its new path with the counts, and its old path with 0 and 0.
 */
export interface LineCount {
  path: string;
  added: number;
  removed: number;
  binary: boolean;
}

/**
 * What the ship step shows after approval (p6-review-and-ship, D60). Read with local git reads only; a failed read gives
 * null for its field, and an unknown push state reads as not pushed.
 */
export interface ShipState {
  /** SUMMARY's Git state line holds the approved mark. */
  approved: boolean;
  /** The branch has an upstream and is not ahead of it; null when git fails. */
  pushed: boolean | null;
  /** The short id of HEAD; null when git fails. */
  commit: string | null;
  /** The current branch; null when HEAD is detached or git fails. */
  branch: string | null;
  /** The message approve-result would commit; null when the feature has no valid folder path. */
  proposedMessage: string | null;
}

/** One feature's build as the documents read gives it (p6-build-start, D59). */
export interface FeatureBuild {
  /** The parsed ledger, with its rounds and who paused it. `outcome` is the ledger's, or SUMMARY.md's when it has none. */
  ledger: LedgerFile & { outcome: LedgerOutcome };
  /** build-ledger.md's text, capped like the other documents; null when absent. */
  ledgerText: string | null;
  /** changes.md's text, capped like the other documents; null when absent (p7-rounds-agents-issues, the files changed). */
  changesText: string | null;
  /** The checked and open boxes of tasks.md. */
  tasks: { checked: number; open: number };
  /** A controller is in memory for the feature. */
  live: boolean;
  /** The ledger was running or paused, no controller is live, and the lock reads approved (D59). */
  interrupted: boolean;
}

/** The outcome words of a finished build (D37, D59). */
export type LedgerOutcome = 'Clean' | 'Open issues remain' | 'Stopped by the user' | null;

/** The Story of a session as main read it: its source, title, text and read time; `none` when there is no start or message. */
export type FeatureStory =
  | { kind: 'none' }
  | {
      kind: Exclude<StorySource, 'none'>;
      title: string;
      text: string;
      at: number;
      /** A fixed text when the source could not be read. */
      note?: string;
    };

/** The result of a documents read: the documents (null for a folder that is not there), or a fixed refusal. */
export type FeatureDocsResult =
  { ok: true; docs: FeatureDocs | null } | { ok: false; reason: string };

/** The result of a Story read. */
export type StorySourceResult = { ok: true; story: FeatureStory } | { ok: false; reason: string };

/** The push that tells the pane a watched feature's folder changed. */
export interface FeatureDocsChanged {
  projectId: string;
  feature: string;
}

/** Name of the single global the preload exposes to the renderer. */
export const BRIDGE_GLOBAL_NAME = 'harness' as const;

/** IPC channel names. Each one must also have a handler in src/main. */
export const IPC_CHANNELS = {
  getVersion: 'harness:get-version',
  windowMinimize: 'harness:window-minimize',
  windowToggleMaximize: 'harness:window-toggle-maximize',
  windowClose: 'harness:window-close',
  windowIsMaximized: 'harness:window-is-maximized',
  humanAction: 'harness:human-action',
  projectsList: 'harness:projects-list',
  projectAction: 'harness:project-action',
  addProjectWhere: 'harness:add-project-where',
  addProjectDocker: 'harness:add-project-docker',
  projectChecks: 'harness:project-checks',
  projectBrowse: 'harness:project-browse',
  projectAdd: 'harness:project-add',
  sshServerAdd: 'harness:ssh-server-add',
  sshServerProbe: 'harness:ssh-server-probe',
  sshServerTrust: 'harness:ssh-server-trust',
  sshServerRemove: 'harness:ssh-server-remove',
  sshKeyBrowse: 'harness:ssh-key-browse',
  sessionsList: 'harness:sessions-list',
  sessionsRead: 'harness:sessions-read',
  sessionsSend: 'harness:sessions-send',
  sessionsModelState: 'harness:sessions-model-state',
  sessionsStop: 'harness:sessions-stop',
  sessionsRunState: 'harness:sessions-run-state',
  sessionsAnswer: 'harness:sessions-answer',
  sessionsStart: 'harness:sessions-start',
  specFiles: 'harness:spec-files',
  workspaceGetView: 'harness:workspace-get-view',
  workspaceSetView: 'harness:workspace-set-view',
  trackerStatus: 'harness:tracker-status',
  trackerSaveToken: 'harness:tracker-save-token',
  trackerRemoveToken: 'harness:tracker-remove-token',
  trackerSetRepo: 'harness:tracker-set-repo',
  trackerListIssues: 'harness:tracker-list-issues',
  trackerOpenTicket: 'harness:open-ticket',
  buildStart: 'harness:build-start',
  buildPause: 'harness:build-pause',
  buildResume: 'harness:build-resume',
  buildState: 'harness:build-state',
  buildChanges: 'harness:build-changes',
  buildActivity: 'harness:build-activity',
  usage: 'harness:usage',
  usagePage: 'harness:usage-page',
  usageSavePrice: 'harness:usage-save-price',
  usageResetPrice: 'harness:usage-reset-price',
  usageSaveBudget: 'harness:usage-save-budget',
  usageRemoveBudget: 'harness:usage-remove-budget',
  usageWarnings: 'harness:usage-warnings',
  pilotRead: 'harness:pilot-read',
  pilotSaveBaseline: 'harness:pilot-save-baseline',
  pilotMark: 'harness:pilot-mark',
  pilotFirstShipAsked: 'harness:pilot-first-ship-asked',
  pilotFirstShipAnswer: 'harness:pilot-first-ship-answer',
  pilotExport: 'harness:pilot-export',
  updateState: 'harness:update-state',
  updateCheck: 'harness:update-check',
  updateRestart: 'harness:update-restart',
  updateOpenRelease: 'harness:update-open-release',
  updateSetAutoCheck: 'harness:update-set-auto-check',
  featureDocs: 'harness:feature-docs',
  featureDocsWatch: 'harness:feature-docs-watch',
  storySource: 'harness:story-source',
  approvePlan: 'harness:approve-plan',
  carrySummary: 'harness:carry-summary',
  openPullRequest: 'harness:open-pull-request',
  modelsOverview: 'harness:models-overview',
  modelsTestConnection: 'harness:models-test-connection',
  modelsAddServer: 'harness:models-add-server',
  modelsAddHosted: 'harness:models-add-hosted',
  modelsRemove: 'harness:models-remove',
  modelsListModels: 'harness:models-list-models',
  modelsProbe: 'harness:models-probe',
  modelsAssign: 'harness:models-assign',
} as const;

/** The result of Approve plan (D58): done, or the fixed reason it was refused. */
export type ApprovePlanResult = { ok: true } | { ok: false; reason: string };

/** Event channel names. Main sends these to the renderer; each one must also be sent from src/main. */
export const EVENT_CHANNELS = {
  windowMaximizedChanged: 'harness:window-maximized-changed',
  projectsChanged: 'harness:projects-changed',
  sessionsChanged: 'harness:sessions-changed',
  chatRun: 'harness:chat-run',
  featureDocsChanged: 'harness:feature-docs-changed',
  buildChanged: 'harness:build-changed',
  buildActivityChanged: 'harness:build-activity-changed',
  usageChanged: 'harness:usage-changed',
  usagePageChanged: 'harness:usage-page-changed',
  usageWarningsChanged: 'harness:usage-warnings-changed',
  pilotChanged: 'harness:pilot-changed',
  modelsChanged: 'harness:models-changed',
  updateChanged: 'harness:update-changed',
} as const;

/** A pilot save or mark: ok, or the fixed reason with nothing changed (p9-pilot-metrics). */
export type PilotResult = { ok: true } | { ok: false; reason: string };

/** The pilot section's read: the view, or a fixed reason. */
export type PilotReadAnswer = { ok: true; view: PilotView } | { ok: false; reason: string };

/** The pilot report's export: saved, cancelled (nothing written), or a fixed reason. */
export type PilotExportResult =
  { ok: true; saved: true } | { ok: true; saved: false } | { ok: false; reason: string };

/** The result of a build call (D59): done, or the fixed reason it was refused. */
export type BuildResult = { ok: true } | { ok: false; reason: string };

/** A feature's build state for the window (D59). A feature with no controller reads as not live. */
export interface BuildStateResult {
  live: boolean;
  /**
   * A build controller exists in this session for the feature (p6-review-and-ship, D60): true also at build-done, when
   * Ask for changes is still possible, and false after a restart.
   */
  hasController: boolean;
  pausedBy: 'you' | 'spec problem' | null;
  revisionsLeft: number;
  pauseRequested: boolean;
  /**
   * The approved SPECS.md and tasks.md copied at Revise (D63, p7-decision-screens): set only while a revised spec waits
   * for its approval, and null otherwise, with no controller, and after a restart.
   */
  revisionBase: { spec: string; tasks: string } | null;
}

/** The push that tells the window a feature's build changed (D59). */
export interface BuildChanged {
  project: string;
  feature: string;
}

/** The push that tells the window a feature's activity log was written, cleared or removed (p7-activity-log, D62). */
export type BuildActivityChanged = BuildChanged;

/** The operating system the renderer runs on. Anything else is reported as 'win32'. */
export type HarnessPlatform = 'win32' | 'darwin' | 'linux';

/** Maps a raw `process.platform` value to a HarnessPlatform. Any other value becomes 'win32'. */
export function toHarnessPlatform(raw: string): HarnessPlatform {
  return raw === 'darwin' || raw === 'linux' ? raw : 'win32';
}

/** Caption controls for the app's own main window. */
export interface HarnessWindowControls {
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  close(): Promise<void>;
  isMaximized(): Promise<boolean>;
  /** Calls `cb` with the new maximized state. Returns a function that removes this listener. */
  onMaximizedChange(cb: (maximized: boolean) => void): () => void;
}

/** Everything the renderer can call. Later subtasks add members here. */
export interface HarnessBridge {
  /**
   * The pilot metrics (p9-pilot-metrics, D73). Main checks the sender and each request; a refusal is a fixed reason and
   * nothing changes. The record is local: only the report export writes a file, and only after the save dialog.
   */
  pilot: {
    /** The section's view: the five rows, the period, the baseline and the marked calls (AC9). */
    read(): Promise<PilotReadAnswer>;
    /** Calls `cb` when the record changed, so the section and the Activity panel read again. Returns a remover. */
    onChanged(cb: () => void): () => void;
    /** Saves the baseline median in hours, or clears it with null (AC5). */
    saveBaseline(hours: number | null): Promise<PilotResult>;
    /** Marks a refused call (by its activity time) as wrongly blocked, or undoes the mark (AC7). */
    markBlocked(refusedAt: string, marked: boolean): Promise<PilotResult>;
    /** True while the first-ship question is open for this feature (AC4). */
    firstShipAsked(project: string, feature: string): Promise<boolean>;
    /** Records the answer to the first-ship question (AC4). */
    answerFirstShip(
      project: string,
      feature: string,
      answer: 'yes' | 'no' | 'skip',
    ): Promise<PilotResult>;
    /** Saves the pilot report through the save dialog (AC10). */
    exportReport(): Promise<PilotExportResult>;
  };
  /**
   * The app updates (p9-auto-update, D75). Main checks the sender and each request; a refusal is a fixed text and nothing
   * changes. Only a ready update can be installed, and the release page opens only for the version on offer.
   */
  update: {
    /** The snapshot the Updates section and the bar show (AC5, AC7). */
    state(): Promise<UpdateStateAnswer>;
    /** Calls `cb` after each change of the snapshot. Returns a remover. */
    onChanged(cb: (snapshot: UpdateSnapshot) => void): () => void;
    /** Checks now, on demand (AC7). */
    check(): Promise<UpdateResult>;
    /** Quits and installs a ready update (AC6). */
    restart(): Promise<UpdateResult>;
    /** Opens the release page of the version on offer (AC6). */
    openReleasePage(): Promise<UpdateResult>;
    /** Saves the automatic-check switch (G5). */
    setAutoCheck(autoCheck: boolean): Promise<UpdateResult>;
  };
  /**
   * The usage figures of a feature (p9-usage-tracking, G7): its latest build's total, its own total and the start of the
   * running step. Main checks the sender and the request; a refusal, an unknown project and a feature with no records read as
   * empty figures.
   */
  usage: {
    get(request: { project: string; feature: string }): Promise<UsageFigures>;
    /** Calls `cb` with the project and feature when a feature's figures changed. Returns a function that removes it. */
    onChanged(cb: (event: UsageChanged) => void): () => void;
    /**
     * The Usage and budgets page's figures for a period (p9 G5, G9). Main checks the sender and the period; a refusal or a
     * failed read is a fixed reason, and the window keeps the figures it already shows.
     */
    page(period: string): Promise<UsagePageAnswer>;
    /** Calls `cb` when the page should read again: a written batch, chats with no feature included, or a settings change. */
    onPageChanged(cb: () => void): () => void;
    /** Saves a user's price (G1). A refusal is a fixed reason and nothing changes. */
    savePrice(request: UsagePriceRequest): Promise<SettingsResult>;
    /** Puts a model back to the list price, or removes a price for a name the table does not have. */
    resetPrice(model: string): Promise<SettingsResult>;
    /** Saves a provider's monthly budget in whole cents (G3). */
    saveBudget(request: { providerId: string; cents: number }): Promise<SettingsResult>;
    /** Removes a provider's monthly budget. */
    removeBudget(providerId: string): Promise<SettingsResult>;
    /** The current warnings (G8). */
    warnings(): Promise<BudgetWarning[]>;
    /** Calls `cb` with the warnings when they change (G8). Returns a function that removes it. */
    onWarningsChanged(cb: (warnings: BudgetWarning[]) => void): () => void;
  };
  getVersion(): Promise<string>;
  platform: HarnessPlatform;
  window: HarnessWindowControls;
  /**
   * Asks main to run a human-only action (D33): a feature action, or the rules change (D47). Main accepts it only
   * right after a user gesture.
   */
  humanAction(request: HumanRequest): Promise<HumanActionResult>;
  /**
   * Ask for changes (p6-review-and-ship, D60): one to twenty notes, one change each, sent to the live build's change
   * round. A user event, not a human-only action. Returns once the round is started; a refusal names its fixed reason.
   */
  buildChanges(request: {
    project: string;
    feature: string;
    items: string[];
  }): Promise<BuildResult>;
  /**
   * Approve plan (p6-next-bar, D58): sets the feature's PLAN.md to approved and starts the planner for the spec. Not a
   * human-only action; main checks the sender and the exact request. A refusal names its fixed reason, and nothing changes.
   */
  approvePlan(request: { project: string; feature: string }): Promise<ApprovePlanResult>;
  /**
   * The add-project wizard (p4-add-project-wizard, D47). Main checks the sender and the request of each call. Browse and
   * add also need a user gesture. No secret, host key, host name or server address crosses this member.
   */
  addProject: {
    /** The Where step's facts: the platform, WSL and the saved servers (id, name and trusted only). */
    where(): Promise<WhereInfo>;
    /** The Docker detection of one host. Asked only when a Docker-based place is picked. */
    docker(request: DockerRequest): Promise<DockerInfo>;
    /** The five checks of a folder, nothing stored. */
    checks(request: ChecksRequest): Promise<ChecksResult>;
    /** The folder dialog, for This computer or a WSL distribution. */
    browse(request: BrowseRequest): Promise<BrowseResult>;
    /** Adds the project after main's git gate. */
    add(request: AddProjectRequest): Promise<AddProjectResult>;
  };
  /** The Projects screen (p4-projects-screen, D46): the overview, the three project actions and the change event. */
  projects: {
    /** The overview. Rejects for a sender that is not the app window. */
    list(): Promise<ProjectsOverview>;
    /** Rename, remove or reconnect. Main checks the request, the sender and the gesture. */
    action(request: ProjectActionRequest): Promise<ProjectActionResult>;
    /** Calls `cb` (with no argument) when the overview changed. Returns a function that removes this listener. */
    onChanged(cb: () => void): () => void;
    /** The project's Markdown files for "I already have a spec" (D55). Main checks the sender and the project id. */
    specFiles(projectId: string): Promise<SpecFileList>;
  };
  /**
   * The saved SSH servers (p4-ssh-server-add, D48). Main checks the sender, the request and the gesture of each call.
   * No password, passphrase or host key pin crosses this member; the key file the dialog picks is the only path returned.
   */
  servers: {
    /** Saves a server, untrusted, with its password or key passphrase. The secret is not sent back. */
    add(request: AddServerRequest): Promise<AddServerResult>;
    /** Probes a saved server's host key on a throwaway connection. */
    probe(request: ServerIdRequest): Promise<ProbeResult>;
    /** Pins the host key the probe showed, then checks the sign-in. */
    trust(request: TrustRequest): Promise<TrustResult>;
    /** Removes an untrusted server nothing uses. */
    remove(request: ServerIdRequest): Promise<RemoveServerResult>;
    /** The key file dialog, at the user's `.ssh` folder. */
    browseKey(request: KeyBrowseRequest): Promise<KeyBrowseResult>;
  };
  /**
   * The build of a feature (p6-build-start, D59). Each call is a user event, not a human-only action: main checks the
   * sender and the exact request, and refuses with a fixed reason. A refusal changes nothing.
   */
  build: {
    /** Starts the feature's build in the background; returns once it has started. */
    start(request: { project: string; feature: string }): Promise<BuildResult>;
    /** Asks the build to pause after its current step. */
    pause(request: { project: string; feature: string }): Promise<BuildResult>;
    /** A paused build's choice: continue, revise (then the caller sends the edit) or stop. */
    resume(request: {
      project: string;
      feature: string;
      choice: 'continue' | 'revise' | 'stop';
    }): Promise<BuildResult>;
    /** The build state of the feature, for the bar and the cards. */
    state(request: { project: string; feature: string }): Promise<BuildStateResult>;
    /** Calls `cb` with the project and feature when a build changed. Returns a function that removes this listener. */
    onChanged(cb: (event: BuildChanged) => void): () => void;
    /**
     * The feature's activity log, oldest first, or an empty list (p7-activity-log, G5). Main checks the sender and the
     * request, and an unknown project or feature reads as empty.
     */
    activity(request: { project: string; feature: string }): Promise<ActivityRecord[]>;
    /** Calls `cb` with the project and feature when the feature's activity log changed. Returns a remover. */
    onActivityChanged(cb: (event: BuildActivityChanged) => void): () => void;
  };
  /**
   * The chat sessions (p5-chat-sessions, D51). Main checks the sender and the request of each call; a send is not a
   * human-only action. Main tells the window of each change by the sessionsChanged event; nothing polls.
   */
  sessions: {
    /** The project's sessions, newest first. Rejects for a project that is not known. */
    list(project: string): Promise<SessionSummary[]>;
    /** One session's messages, or the refusal. */
    read(project: string, session: string): Promise<SessionView | { ok: false; reason: string }>;
    /** Appends a user message. A refusal names its fixed reason, and nothing is written. */
    send(request: SendRequest): Promise<SendResult>;
    /**
     * Starts a session from the New feature screen (D55): a ticket, a project file or pasted text. Main checks the sender
     * and the request; a refusal names its fixed reason and writes nothing. Not gesture-checked: it is not a human action.
     */
    start(request: StartRequest): Promise<StartResult>;
    /** The saved Workspace view (the project and the selection). */
    getView(): Promise<WorkspaceView>;
    /** Saves the Workspace view. */
    setView(view: WorkspaceView): Promise<{ ok: true } | { ok: false; reason: string }>;
    /** Calls `cb` (with no argument) when a session changed. Returns a function that removes this listener. */
    onChanged(cb: () => void): () => void;
    /** Whether a chat model is configured (D52). The banner and the send refusal read it. */
    /** The model state (G6): app-wide, and the project's rows when a known project is named. */
    modelState(project: string | null): Promise<ModelState>;
    /** Stops the session's reply. A refusal names its fixed reason (D52). Not gesture-checked: not a human action. */
    stop(request: {
      project: string;
      session: string;
    }): Promise<{ ok: true } | { ok: false; reason: string }>;
    /** The session's live reply state: none, or the run id and the text so far (D52). */
    runState(request: { project: string; session: string }): Promise<RunState>;
    /** Calls `listener` with each run event of the main window (D52). Returns a function that removes it. */
    onRun(listener: (event: ChatRunEvent) => void): () => void;
    /**
     * Answers the session's open card with one of its options (D53). Only the main window can call it, and only a click
     * or a choice made in the window starts it. A refusal names its fixed reason, and nothing is written.
     */
    answer(request: {
      project: string;
      session: string;
      card: string;
      choice: number;
    }): Promise<{ ok: true } | { ok: false; reason: string }>;
  };
  /**
   * The documents pane (p6-documents-pane, D57). Main checks the sender and the request of each call; a refusal names
   * its fixed text. The change push tells the window the watched feature's folder changed; nothing polls.
   */
  featureDocs: {
    /** One feature's documents, read through the project's environment. */
    read(projectId: string, feature: string): Promise<FeatureDocsResult>;
    /** Watches one feature's folder (`projectId` and `feature`), or stops the watch with null. */
    watch(
      projectId: string | null,
      feature: string | null,
    ): Promise<{ ok: true } | { ok: false; reason: string }>;
    /** Calls `cb` when the watched feature's folder changed. Returns a function that removes this listener. */
    onChanged(cb: (event: FeatureDocsChanged) => void): () => void;
    /** The Story of a session: its start line's source, or its first message. */
    storySource(projectId: string, sessionId: string): Promise<StorySourceResult>;
  };
  /**
   * The GitHub Issues tracker (p5-tracker-read, D54). Main checks the sender of each call; only the app's window may
   * call it. The token crosses once, in saveToken; no call returns it, and no event carries it.
   */
  tracker: {
    /** The connection, the login and the project's repository. With no project, only the connection. */
    status(projectId?: string): Promise<TrackerStatus>;
    /** Checks the token with GitHub, and stores it only when GitHub accepts it. */
    saveToken(token: string): Promise<TrackerResult<{ login: string }>>;
    /** Deletes the stored token for every project. */
    removeToken(): Promise<TrackerResult<null>>;
    /** Sets the project's repository (owner/name), or clears it with null. */
    setRepo(projectId: string, repo: string | null): Promise<TrackerResult<TrackerStatus>>;
    /** The open issues assigned to the token's login in the project's repository (at most 50). */
    listIssues(projectId: string): Promise<TrackerResult<IssueListItem[]>>;
    /**
     * Opens a feature's GitHub issue in the browser (D56). Only the project and the feature cross; main reads the ticket
     * from its overview and builds the URL, and refuses any ticket that is not an issue of the project's repository.
     */
    openTicket(projectId: string, feature: string): Promise<TrackerResult<null>>;
  };
  /**
   * The closed bar's two next steps (p6-next-feature-and-walk, D61). Only the project and the feature cross; main builds
   * the carried summary and the pull request URL, and refuses with a fixed text.
   */
  nextFeature: {
    /** The carried summary of a closed feature, for the New feature screen (AC1). */
    carrySummary(projectId: string, feature: string): Promise<CarrySummaryResult>;
    /** Opens GitHub's new pull request page for the feature's pushed branch (AC3). */
    openPullRequest(projectId: string, feature: string): Promise<OpenPullRequestResult>;
  };
  /**
   * The models store (p8-providers-overview, D64; p8-add-server, D65): the providers and the job assignments, the Test
   * connection call and the saves and the remove of the wizard and the Add provider dialog. Main checks the sender of
   * each call and of each push. A key or a header value goes in, and no call or push sends one back: the snapshot holds
   * the header names only and no key or secret name.
   */
  models: {
    /** The overview. Rejects for a sender that is not the app window. */
    overview(): Promise<ModelsSnapshot>;
    /** Calls `cb` with the new overview after each write of the store. Returns a function that removes this listener. */
    onChanged(cb: (snapshot: ModelsSnapshot) => void): () => void;
    /** Lists the models of a server or a hosted vendor. Saves nothing. */
    testConnection(request: ConnectionRequest, key?: string): Promise<TestAnswer>;
    /** Saves a self-hosted server, with its key and its check when one was given. The answer carries the saved id. */
    addServer(
      request: ServerRequest,
      key?: string,
      check?: ProviderCheck,
    ): Promise<AddServerAnswer>;
    /** Lists a saved provider's models, with its stored key in main. Saves nothing (D66). */
    listModels(providerId: string): Promise<ListingAnswer>;
    /** Tests one model of a saved provider: the three probes in main, stored and returned (D66). */
    probe(providerId: string, modelId: string): Promise<ProbeAnswer>;
    /** Saves the ticked jobs' changes in order; stops at the first refusal and keeps the ones before it (D66). */
    assign(changes: AssignmentChange[]): Promise<AssignAnswer>;
    /** Saves a hosted provider with its key, and its check when one was given. */
    addHosted(request: HostedRequest, key: string, check?: ProviderCheck): Promise<ModelsResult>;
    /** Removes a provider, its key and the assignments that name it. */
    remove(id: string): Promise<ModelsResult>;
  };
}
