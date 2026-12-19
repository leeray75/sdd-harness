import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import { randomUUID } from 'node:crypto';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { EVENT_CHANNELS, IPC_CHANNELS, toHarnessPlatform } from '../shared/bridge';
import {
  CHAT_RUN_REASONS,
  parseRunStateRequest,
  parseStopRequest,
  type ChatRunEvent,
  type ModelState,
  type RunState,
} from '../shared/chat-run';
import {
  CHAT_REASONS,
  hasApprovalSinceBuild,
  type CarryLine,
  parseAnswerRequest,
  parseListRequest,
  parseReadRequest,
  parseSendRequest,
  parseWorkspaceView,
  type SendResult,
  type SendTarget,
} from '../shared/chat-sessions';
import { DEV_PROJECT_ID } from '../shared/human-actions';
import { DEFAULT_RULES } from '../shared/project-rules';
import { tokens } from '../shared/tokens';
import { startAgentHost, type LiveSupplier } from './agent/host';
import { environmentFor, forgetSshTransport } from './env';
import { detectDocker } from './env/container-detect';
import { fakeProbeTransport } from './env/ssh-probe-fake';
import { appSshTransport, type SshTransport } from './env/ssh-transport';
import { detectWsl } from './env/wsl-detect';
import { createHumanActionChannel, type HumanActionSender } from './human/channel';
import { createGestureTracker } from './human/gesture';
import { createShipHandlers } from './human/ship-handlers';
import { createSpecHandlers } from './human/spec-handlers';
import { SHIP_REASONS } from './workflow/ship';
import { log } from './log';
import { createSessionStore, type SessionStore } from './sessions/store';
import { createActivityStore } from './activity/store';
import { createUsageStore } from './usage/store';
import { createUsageSettingsStore, USAGE_SETTINGS_FILE_NAME } from './usage/settings';
import { createBudgetWatch, type BudgetWatch } from './usage/budgets';
import { createUsagePageCalls, type UsagePageCalls } from './usage/page-calls';
import { createPilotStore, PILOT_FILE_NAME, writeReportFile, type PilotStore } from './pilot/store';
import { createPilotCalls, type PilotCalls } from './pilot/calls';
import { pilotOsNameOf } from '../shared/pilot-metrics';
import type { PlatformFacts, UpdateSnapshot } from '../shared/app-update';
import { createUpdateSettingsStore, UPDATE_SETTINGS_FILE_NAME } from './update/settings';
import { createUpdateService, type UpdateService, type UpdaterLike } from './update/updater';
import { createUpdateCalls, type UpdateCalls } from './update/calls';
import { createFakeUpdater, readFakeUpdateConfig } from './update/fake';
import { appBundleOf, macSigned } from './update/signed';

/** How often an idle app checks whether the local month has changed (p9 G4): within an hour, as the plan says. */
const USAGE_MONTH_CHECK_MS = 60 * 60 * 1000;
import { changedFeatures, createUsageCalls, type UsageCalls } from './usage/calls';
import { specLockedTrigger } from './sessions/spec-locked';
import { createChatRuns, type ChatRuns } from './chat/runs';
import { listSpecFiles } from './chat/spec-files';
import type { Environment } from './env/types';
import { parseStartRequest, type SpecFileList, type StartResult } from '../shared/start-flow';
import { parseApprovePlanRequest } from '../shared/next-bar';
import { resolveDevModel } from './chat/model';
import { createHealth } from './models/health';
import { createModelRouter } from './models/routing';
import { createModelStateCall, type ModelStateCall } from './models/state-call';
import { createAddProjectCalls, type AddProjectCalls } from './projects/add';
import { createProjectActions, type ProjectActions } from './projects/actions';
import { runProjectChecks } from './projects/checks';
import { REQUEST_TIMEOUT_MS } from '../shared/tracker';
import { createTrackerCalls, type TrackerCalls } from './tracker/calls';
import { createGithubClient, resolveGithubBaseUrl } from './tracker/github';
import { createTrackerService } from './tracker/service';
import { createProjectsOverview } from './projects/overview';
import { createProjectRegistry } from './projects/registry';
import { createProjectStore, type Project } from './projects/store';
import { createServerCalls, type ServerCalls } from './projects/server-calls';
import { createServerStore, SERVERS_FILE_NAME, type SshServer } from './projects/servers';
import { createModelsCalls, type ModelsCalls } from './models/calls';
import { createModelStore, MODELS_FILE_NAME, providerSecretName } from './models/store';
import {
  parseSecretsArgs,
  runSecretsCommand,
  type SecretsCommand,
  type SecretsOutcome,
} from './secrets/dev-mode';
import { createElectronSecretStore } from './secrets/electron';
import { readSecretFromPipe } from './secrets/pipe';
import { applyNavigationGuards, isTrustedSender } from './security';
import { specStateOf } from './policy/context';
import { createBuildCalls, type BuildCalls } from './workflow/build-calls';
import { readFeatureDocs } from './workflow/feature-docs';
import { approvalOf, readSpecState, scanSpecFoldersWithLock } from './workflow/spec-lock';
import { createPilotHooks, type PilotHooks } from './pilot/hooks';
import { createSpecLockWatcher, type SpecLockWatcher } from './workflow/spec-watch';
import { createFeatureDocsCalls, type FeatureDocsCalls } from './workflow/feature-docs-calls';
import { createNextFeatureCalls, type NextFeatureCalls } from './workflow/next-feature-calls';

/**
 * The app-data folder for an unpackaged run (p4-projects-screen, D46). HARNESS_USER_DATA, when it is an absolute
 * path, replaces the default before any store loads; the e2e suite seeds its own store this way. Otherwise it is
 * ignored, and a packaged app always ignores it.
 */
function applyUserDataOverride(): void {
  const value = process.env['HARNESS_USER_DATA'];
  if (app.isPackaged || value === undefined || !isAbsolute(value)) return;
  app.setPath('userData', value);
}
applyUserDataOverride();

// electron-vite sets ELECTRON_RENDERER_URL only under `electron-vite dev`.
// Otherwise the app loads the built page from disk.
const pageUrl = process.env['ELECTRON_RENDERER_URL']
  ? process.env['ELECTRON_RENDERER_URL']
  : pathToFileURL(join(__dirname, '../renderer/index.html')).href;

// The design gallery loads under `pnpm dev` or with HARNESS_GALLERY=1 (D21). The fragment is
// ignored by the navigation guards, so the app page stays the same page.
const showGallery =
  Boolean(process.env['ELECTRON_RENDERER_URL']) || process.env['HARNESS_GALLERY'] === '1';
const appUrl = showGallery ? `${pageUrl}#gallery` : pageUrl;

let mainWindow: BrowserWindow | null = null;

// One gesture tracker for the app (D33). The main window's input events feed it, and the
// human-only channel asks it whether a real click or key press came just before a request.
const gestureTracker = createGestureTracker({ now: () => performance.now() });

// The human-only channel (D33). The four handlers are registered by setUpProjects through the
// project registry (D40): each request names its project, and a project that is not known is
// refused. Until the registry is up, a request is answered `not-available`.
const humanActions = createHumanActionChannel({
  isTrustedSender: (sender) =>
    isTrustedSender({
      senderId: sender.senderId,
      expectedId: mainWindow?.webContents.id,
      frameUrl: sender.frameUrl,
      appUrl,
    }),
  tracker: gestureTracker,
  logger: log,
});

/** The sender check the project channel and the human-only channel share (the app's own window and page). */
function senderOf(sender: HumanActionSender): boolean {
  return isTrustedSender({
    senderId: sender.senderId,
    expectedId: mainWindow?.webContents.id,
    frameUrl: sender.frameUrl,
    appUrl,
  });
}

/** The GitHub Issues tracker's calls (p5-tracker-read, D54). Set up with the projects; a call before that is refused. */
let trackerCalls: TrackerCalls | null = null;

function trackerCallsOrThrow(): TrackerCalls {
  if (trackerCalls === null) throw new Error('the tracker is not set up yet');
  return trackerCalls;
}

/** The documents pane's calls (p6-documents-pane, D57). Set up with the projects; a call before that is refused. */
let featureDocsCalls: FeatureDocsCalls | null = null;

function featureDocsCallsOrThrow(): FeatureDocsCalls {
  if (featureDocsCalls === null) throw new Error('the projects are not set up yet');
  return featureDocsCalls;
}

/** The closed bar's next-step calls (p6-next-feature-and-walk, D61). Set up with the projects; a call before that is refused. */
let nextFeatureCalls: NextFeatureCalls | null = null;

function nextFeatureCallsOrThrow(): NextFeatureCalls {
  if (nextFeatureCalls === null) throw new Error('the projects are not set up yet');
  return nextFeatureCalls;
}

/**
 * The carry line of a start or a new send that names a closed feature (D61): main builds the summary, and a refusal is the
 * fixed reason of the carry. A request with no carry gives no line and no refusal.
 */
async function carryLineOf(
  project: string,
  feature: string | undefined,
): Promise<{ ok: true; line: CarryLine | undefined } | { ok: false; reason: string }> {
  if (feature === undefined) return { ok: true, line: undefined };
  const built = await nextFeatureCallsOrThrow().carryFor(project, feature);
  if (!built.ok) return { ok: false, reason: built.reason };
  return {
    ok: true,
    line: { from: built.value.feature, summary: built.value.summary, at: Date.now() },
  };
}

/** The Projects screen's action channel (p4-projects-screen, D46). Set up with the registry; a call before that is refused. */
let projectActions: ProjectActions | null = null;

function projectActionsOrThrow(): ProjectActions {
  if (projectActions === null) throw new Error('the projects are not set up yet');
  return projectActions;
}

/** The add-project wizard's calls (p4-add-project-wizard, D47). Set up with the registry; a call before that is refused. */
let addProjectCalls: AddProjectCalls | null = null;

function addProjectCallsOrThrow(): AddProjectCalls {
  if (addProjectCalls === null) throw new Error('the projects are not set up yet');
  return addProjectCalls;
}

/** The saved SSH servers' calls (p4-ssh-server-add, D48). Set up with the registry; a call before that is refused. */
let serverCalls: ServerCalls | null = null;

/** The models overview's calls (p8-providers-overview, D64). Set up at start; a call before that is refused. */
let modelsCalls: ModelsCalls | null = null;

function modelsCallsOrThrow(): ModelsCalls {
  if (modelsCalls === null) throw new Error('the models are not set up yet');
  return modelsCalls;
}

function serverCallsOrThrow(): ServerCalls {
  if (serverCalls === null) throw new Error('the projects are not set up yet');
  return serverCalls;
}

/**
 * The chat sessions (p5-chat-sessions, D51): the store, and the registry's state of a project (null for a project that
 * is not known). Set up with the registry; a call before that is refused.
 */
interface ChatCalls {
  store: SessionStore;
  stateOf: (projectId: string) => 'connected' | 'unreachable' | null;
  /** The planner runs (D52): start, stop and the live state. */
  runs: ChatRuns;
  /** The project's environment and root for the file list and the start (D55); null when unknown or unreachable. */
  environmentOf: (projectId: string) => Environment | null;
  rootOf: (projectId: string) => string | null;
}

let chatCalls: ChatCalls | null = null;

/** The model state call (G6): set up with the models store and the registry's policies. */
let modelStateCall: ModelStateCall | null = null;

function chatCallsOrThrow(): ChatCalls {
  if (chatCalls === null) throw new Error('the projects are not set up yet');
  return chatCalls;
}

/** Tells the main window that a session or the saved view changed (D51). Nothing polls; the window re-reads. */
function notifySessionsChanged(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(EVENT_CHANNELS.sessionsChanged);
  }
}

/** Sends one planner run event to the main window, while it is open (D52). */
function notifyChatRun(event: ChatRunEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(EVENT_CHANNELS.chatRun, event);
  }
}

/** The session a send's target writes to, when it names one: its own, or the feature's linked session. */
function targetSessionOf(store: SessionStore, project: string, target: SendTarget): string | null {
  if (target.kind === 'session') return target.session;
  if (target.kind === 'feature') return store.findByFeature(project, target.feature)?.id ?? null;
  return null;
}

/**
 * The folder dialog of the wizard's browse call (D47). It is opened only from that call. With no window it gives null.
 * A cancel gives null too.
 */
async function chooseFolder(defaultPath: string | undefined): Promise<string | null> {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    ...(defaultPath === undefined ? {} : { defaultPath }),
  });
  if (result.canceled) return null;
  return result.filePaths[0] ?? null;
}

/**
 * The key file dialog of the server calls' keyBrowse (D48). It is opened only from that call, at the user's `.ssh`
 * folder, and shows hidden files so that folder's files can be chosen. With no window, or a cancel, it gives null.
 */
async function chooseKeyFile(defaultPath: string): Promise<string | null> {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'showHiddenFiles'],
    defaultPath,
  });
  if (result.canceled) return null;
  return result.filePaths[0] ?? null;
}

// macOS keeps its native traffic lights, drawn inside the 40px title bar.
// Windows and Linux get a frameless window and draw their own caption buttons.
const isMac = process.platform === 'darwin';

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    title: 'SDD Harness',
    backgroundColor: tokens.color['bg/titlebar'],
    ...(isMac
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 14, y: 13 } }
      : { frame: false }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  applyNavigationGuards(win.webContents, appUrl);

  // Real input to this window counts as a user gesture (D33). Page script cannot produce it.
  win.webContents.on('input-event', (_event, input) => {
    gestureTracker.record(input);
  });

  // Tell the renderer whenever the maximized state may have changed.
  const sendMaximizedChanged = () => {
    if (!win.isDestroyed()) {
      win.webContents.send(EVENT_CHANNELS.windowMaximizedChanged, win.isMaximized());
    }
  };
  win.on('maximize', sendMaximizedChanged);
  win.on('unmaximize', sendMaximizedChanged);
  win.on('enter-full-screen', sendMaximizedChanged);
  win.on('leave-full-screen', sendMaximizedChanged);

  void win.loadURL(appUrl);
  win.on('closed', () => {
    mainWindow = null;
    // The window's feature watch goes with it (D57).
    featureDocsCalls?.close();
  });
  return win;
}

/** Throws unless the IPC call came from the app's own window and page. */
function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const trusted = isTrustedSender({
    senderId: event.sender.id,
    expectedId: mainWindow?.webContents.id,
    frameUrl: event.senderFrame?.url,
    appUrl,
  });
  if (!trusted) {
    throw new Error('Rejected IPC call from an untrusted sender');
  }
}

/**
 * Checks the sender, then returns the main window to act on. Window calls never
 * act on a window found from the event: only on `mainWindow`.
 */
function trustedMainWindow(event: IpcMainInvokeEvent): BrowserWindow {
  assertTrustedSender(event);
  if (!mainWindow || mainWindow.isDestroyed()) {
    throw new Error('No main window to act on');
  }
  return mainWindow;
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.getVersion, (event: IpcMainInvokeEvent) => {
    assertTrustedSender(event);
    return app.getVersion();
  });

  ipcMain.handle(IPC_CHANNELS.windowMinimize, (event: IpcMainInvokeEvent) => {
    trustedMainWindow(event).minimize();
  });

  ipcMain.handle(IPC_CHANNELS.windowToggleMaximize, (event: IpcMainInvokeEvent) => {
    const win = trustedMainWindow(event);
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });

  ipcMain.handle(IPC_CHANNELS.windowClose, (event: IpcMainInvokeEvent) => {
    trustedMainWindow(event).close();
  });

  ipcMain.handle(IPC_CHANNELS.windowIsMaximized, (event: IpcMainInvokeEvent) => {
    return trustedMainWindow(event).isMaximized();
  });

  // The channel checks the sender, the request and the gesture itself, and logs each call (D33).
  ipcMain.handle(IPC_CHANNELS.humanAction, (event: IpcMainInvokeEvent, raw: unknown) => {
    return humanActions.handle(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  // The models overview (D64): the read only. It checks the sender itself, and no key crosses it.
  ipcMain.handle(IPC_CHANNELS.modelsOverview, (event: IpcMainInvokeEvent) => {
    return modelsCallsOrThrow().overview({
      senderId: event.sender.id,
      frameUrl: event.senderFrame?.url,
    });
  });

  // The Add a server wizard and the Add provider dialog (p8-add-server, D65). Each checks the sender itself. A key or a
  // header value comes in here and is never sent back; the answers hold only the fixed texts and the saved overview.
  ipcMain.handle(
    IPC_CHANNELS.modelsTestConnection,
    (event: IpcMainInvokeEvent, request: unknown, key: unknown) => {
      return modelsCallsOrThrow().testConnection(
        { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
        request,
        key,
      );
    },
  );
  ipcMain.handle(
    IPC_CHANNELS.modelsAddServer,
    (event: IpcMainInvokeEvent, request: unknown, key: unknown, check: unknown) => {
      return modelsCallsOrThrow().addServer(
        { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
        request,
        key,
        check,
      );
    },
  );
  ipcMain.handle(
    IPC_CHANNELS.modelsAddHosted,
    (event: IpcMainInvokeEvent, request: unknown, key: unknown, check: unknown) => {
      return modelsCallsOrThrow().addHosted(
        { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
        request,
        key,
        check,
      );
    },
  );
  ipcMain.handle(IPC_CHANNELS.modelsRemove, (event: IpcMainInvokeEvent, id: unknown) => {
    return modelsCallsOrThrow().remove(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      id,
    );
  });

  // Test and assign (p8-test-and-assign, D66). Each checks the sender itself; the calls build the provider with its
  // stored key in memory and answer with fixed texts only.
  ipcMain.handle(
    IPC_CHANNELS.modelsListModels,
    (event: IpcMainInvokeEvent, providerId: unknown) => {
      return modelsCallsOrThrow().listModels(
        { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
        providerId,
      );
    },
  );
  ipcMain.handle(
    IPC_CHANNELS.modelsProbe,
    (event: IpcMainInvokeEvent, providerId: unknown, modelId: unknown) => {
      return modelsCallsOrThrow().probe(
        { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
        providerId,
        modelId,
      );
    },
  );
  ipcMain.handle(IPC_CHANNELS.modelsAssign, (event: IpcMainInvokeEvent, changes: unknown) => {
    return modelsCallsOrThrow().assign(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      changes,
    );
  });

  // The Projects screen (D46): the read-only list, and the project action. Each checks the sender itself.
  ipcMain.handle(IPC_CHANNELS.projectsList, (event: IpcMainInvokeEvent) => {
    return projectActionsOrThrow().list({
      senderId: event.sender.id,
      frameUrl: event.senderFrame?.url,
    });
  });

  ipcMain.handle(IPC_CHANNELS.projectAction, (event: IpcMainInvokeEvent, raw: unknown) => {
    return projectActionsOrThrow().handle(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  // The add-project wizard (D47). Each call checks the sender and its request itself; browse and add also need a gesture.
  ipcMain.handle(IPC_CHANNELS.addProjectWhere, (event: IpcMainInvokeEvent) => {
    return addProjectCallsOrThrow().where({
      senderId: event.sender.id,
      frameUrl: event.senderFrame?.url,
    });
  });

  ipcMain.handle(IPC_CHANNELS.addProjectDocker, (event: IpcMainInvokeEvent, raw: unknown) => {
    return addProjectCallsOrThrow().docker(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.projectChecks, (event: IpcMainInvokeEvent, raw: unknown) => {
    return addProjectCallsOrThrow().checks(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.projectBrowse, (event: IpcMainInvokeEvent, raw: unknown) => {
    return addProjectCallsOrThrow().browse(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.projectAdd, (event: IpcMainInvokeEvent, raw: unknown) => {
    return addProjectCallsOrThrow().add(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  // The saved SSH servers (D48). Each call checks the sender, its request and the gesture itself.
  ipcMain.handle(IPC_CHANNELS.sshServerAdd, (event: IpcMainInvokeEvent, raw: unknown) => {
    return serverCallsOrThrow().add(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.sshServerProbe, (event: IpcMainInvokeEvent, raw: unknown) => {
    return serverCallsOrThrow().probe(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.sshServerTrust, (event: IpcMainInvokeEvent, raw: unknown) => {
    return serverCallsOrThrow().trust(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.sshServerRemove, (event: IpcMainInvokeEvent, raw: unknown) => {
    return serverCallsOrThrow().remove(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.sshKeyBrowse, (event: IpcMainInvokeEvent, raw: unknown) => {
    return serverCallsOrThrow().keyBrowse(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  // The GitHub Issues tracker (D54). Each handler checks the sender itself; the token crosses only in saveToken.
  ipcMain.handle(IPC_CHANNELS.trackerStatus, (event: IpcMainInvokeEvent, raw: unknown) => {
    return trackerCallsOrThrow().status(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.trackerSaveToken, (event: IpcMainInvokeEvent, raw: unknown) => {
    return trackerCallsOrThrow().saveToken(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.trackerRemoveToken, (event: IpcMainInvokeEvent) => {
    return trackerCallsOrThrow().removeToken({
      senderId: event.sender.id,
      frameUrl: event.senderFrame?.url,
    });
  });

  ipcMain.handle(IPC_CHANNELS.trackerSetRepo, (event: IpcMainInvokeEvent, raw: unknown) => {
    return trackerCallsOrThrow().setRepo(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  ipcMain.handle(IPC_CHANNELS.trackerListIssues, (event: IpcMainInvokeEvent, raw: unknown) => {
    return trackerCallsOrThrow().listIssues(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });
  // The ticket chip opens a feature's GitHub issue (p6-stepper-and-header, D56). Main builds and checks the URL.
  ipcMain.handle(IPC_CHANNELS.trackerOpenTicket, (event: IpcMainInvokeEvent, raw: unknown) => {
    return trackerCallsOrThrow().openTicket(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  // The closed bar's next steps (p6-next-feature-and-walk, D61). Main builds the summary and the URL; each is a user event.
  ipcMain.handle(IPC_CHANNELS.carrySummary, (event: IpcMainInvokeEvent, raw: unknown) => {
    return nextFeatureCallsOrThrow().carrySummary(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });
  ipcMain.handle(IPC_CHANNELS.openPullRequest, (event: IpcMainInvokeEvent, raw: unknown) => {
    return nextFeatureCallsOrThrow().openPullRequest(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  // The Workspace build (p6-build-start, D59). Each call is a user event: it checks the sender and the exact request
  // itself, and a refusal is a fixed text. None is a human-only action (D3), so none takes a gesture.
  const buildSender = (event: IpcMainInvokeEvent) => ({
    senderId: event.sender.id,
    frameUrl: event.senderFrame?.url,
  });
  ipcMain.handle(IPC_CHANNELS.buildStart, (event: IpcMainInvokeEvent, raw: unknown) =>
    buildCallsOrThrow().start(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.buildPause, (event: IpcMainInvokeEvent, raw: unknown) =>
    buildCallsOrThrow().pause(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.buildResume, (event: IpcMainInvokeEvent, raw: unknown) =>
    buildCallsOrThrow().resume(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.buildChanges, (event: IpcMainInvokeEvent, raw: unknown) =>
    buildCallsOrThrow().changes(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.buildState, (event: IpcMainInvokeEvent, raw: unknown) =>
    buildCallsOrThrow().state(buildSender(event), raw),
  );
  // The build's activity log (p7-activity-log, G5): the records of a feature, oldest first.
  ipcMain.handle(IPC_CHANNELS.buildActivity, (event: IpcMainInvokeEvent, raw: unknown) =>
    buildCallsOrThrow().activity(buildSender(event), raw),
  );

  // The usage figures of a feature (p9-usage-tracking, G7): the same sender and request checks as the build calls.
  ipcMain.handle(IPC_CHANNELS.usage, (event: IpcMainInvokeEvent, raw: unknown) =>
    usageCallsOrThrow().get(buildSender(event), raw),
  );
  // The Usage and budgets page (p9-usage-page-and-budgets, G9): each call checks the sender and the exact input in main.
  ipcMain.handle(IPC_CHANNELS.usagePage, (event: IpcMainInvokeEvent, raw: unknown) =>
    usagePageCallsOrThrow().page(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.usageSavePrice, (event: IpcMainInvokeEvent, raw: unknown) =>
    usagePageCallsOrThrow().savePrice(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.usageResetPrice, (event: IpcMainInvokeEvent, raw: unknown) =>
    usagePageCallsOrThrow().resetPrice(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.usageSaveBudget, (event: IpcMainInvokeEvent, raw: unknown) =>
    usagePageCallsOrThrow().saveBudget(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.usageRemoveBudget, (event: IpcMainInvokeEvent, raw: unknown) =>
    usagePageCallsOrThrow().removeBudget(buildSender(event), raw),
  );
  // The pilot metrics (p9-pilot-metrics, D73): each call checks the sender and the exact input in main.
  ipcMain.handle(IPC_CHANNELS.pilotRead, (event: IpcMainInvokeEvent) =>
    pilotCallsOrThrow().read(buildSender(event)),
  );
  ipcMain.handle(IPC_CHANNELS.pilotSaveBaseline, (event: IpcMainInvokeEvent, raw: unknown) =>
    pilotCallsOrThrow().saveBaseline(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.pilotMark, (event: IpcMainInvokeEvent, raw: unknown) =>
    pilotCallsOrThrow().markBlocked(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.pilotFirstShipAsked, (event: IpcMainInvokeEvent, raw: unknown) =>
    pilotCallsOrThrow().firstShipAsked(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.pilotFirstShipAnswer, (event: IpcMainInvokeEvent, raw: unknown) =>
    pilotCallsOrThrow().answerFirstShip(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.pilotExport, (event: IpcMainInvokeEvent) =>
    pilotCallsOrThrow().exportReport(buildSender(event)),
  );
  ipcMain.handle(IPC_CHANNELS.usageWarnings, (event: IpcMainInvokeEvent) =>
    usagePageCallsOrThrow().warnings(buildSender(event)),
  );

  // The app updates (p9-auto-update, D75): each call checks the sender and the exact input in main.
  ipcMain.handle(IPC_CHANNELS.updateState, (event: IpcMainInvokeEvent) =>
    updateCallsOrThrow().state(buildSender(event)),
  );
  ipcMain.handle(IPC_CHANNELS.updateCheck, (event: IpcMainInvokeEvent) =>
    updateCallsOrThrow().check(buildSender(event)),
  );
  ipcMain.handle(IPC_CHANNELS.updateRestart, (event: IpcMainInvokeEvent) =>
    updateCallsOrThrow().restart(buildSender(event)),
  );
  ipcMain.handle(IPC_CHANNELS.updateOpenRelease, (event: IpcMainInvokeEvent, raw: unknown) =>
    updateCallsOrThrow().openRelease(buildSender(event), raw),
  );
  ipcMain.handle(IPC_CHANNELS.updateSetAutoCheck, (event: IpcMainInvokeEvent, raw: unknown) =>
    updateCallsOrThrow().setAutoCheck(buildSender(event), raw),
  );

  // The documents pane (p6-documents-pane, D57). Each handler checks the sender and the exact request shape itself.
  ipcMain.handle(IPC_CHANNELS.featureDocs, (event: IpcMainInvokeEvent, raw: unknown) => {
    return featureDocsCallsOrThrow().read(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });
  ipcMain.handle(IPC_CHANNELS.featureDocsWatch, (event: IpcMainInvokeEvent, raw: unknown) => {
    return featureDocsCallsOrThrow().watch(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });
  ipcMain.handle(IPC_CHANNELS.storySource, (event: IpcMainInvokeEvent, raw: unknown) => {
    return featureDocsCallsOrThrow().storySource(
      { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
      raw,
    );
  });

  // The chat sessions (D51). Each handler checks the sender first, then its parser. A send is not gesture-checked (D3).
  // A request that fails its parser, or names a project that is not known, is refused with its fixed reason.
  ipcMain.handle(IPC_CHANNELS.sessionsList, (event: IpcMainInvokeEvent, raw: unknown) => {
    assertTrustedSender(event);
    const request = parseListRequest(raw);
    if (!request.ok) throw new Error(request.reason);
    const calls = chatCallsOrThrow();
    if (calls.stateOf(request.value.project) === null) throw new Error(CHAT_REASONS.noProject);
    return calls.store.listForProject(request.value.project);
  });

  ipcMain.handle(IPC_CHANNELS.sessionsRead, (event: IpcMainInvokeEvent, raw: unknown) => {
    assertTrustedSender(event);
    const request = parseReadRequest(raw);
    if (!request.ok) return { ok: false, reason: request.reason };
    const calls = chatCallsOrThrow();
    if (calls.stateOf(request.value.project) === null) {
      return { ok: false, reason: CHAT_REASONS.noProject };
    }
    return calls.store.read(request.value.project, request.value.session);
  });

  ipcMain.handle(
    IPC_CHANNELS.sessionsSend,
    async (event: IpcMainInvokeEvent, raw: unknown): Promise<SendResult> => {
      assertTrustedSender(event);
      const request = parseSendRequest(raw);
      if (!request.ok) return { ok: false, reason: request.reason };
      const calls = chatCallsOrThrow();
      const state = calls.stateOf(request.value.project);
      if (state === null) return { ok: false, reason: CHAT_REASONS.noProject };
      // With no planner model for this project, nothing is written (D52, G3). A target whose session has a run is refused
      // the same way (D52).
      const preflight = await calls.runs.preflight(request.value.project);
      if (!preflight.ok) return { ok: false, reason: preflight.reason };
      const busy = targetSessionOf(calls.store, request.value.project, request.value.target);
      if (busy !== null && calls.runs.isRunning(request.value.project, busy)) {
        return { ok: false, reason: CHAT_RUN_REASONS.running };
      }
      // A message to a session whose last reply asks answers that card (D53): the store writes both lines together.
      const busyView = busy === null ? null : calls.store.read(request.value.project, busy);
      const answersCard =
        busyView !== null && 'summary' in busyView ? (busyView.openCard ?? undefined) : undefined;
      // Main gives the store the reachability: an unreachable project refuses the send and writes nothing (D43, D51).
      // A carry (D61) is built here, so a refusal writes nothing, not even the message.
      const carry = await carryLineOf(request.value.project, request.value.carry);
      if (!carry.ok) return { ok: false, reason: carry.reason };
      const result = await calls.store.send(
        request.value,
        state === 'connected',
        answersCard,
        carry.line,
      );
      if (result.ok) {
        notifySessionsChanged();
        // The planner answers the saved message (D52). A start that is refused leaves the message as it is.
        void calls.runs.start(request.value.project, result.session.id);
      }
      return result;
    },
  );

  // The planner chat (D52). Stop is not gesture-checked: it is not a human-only action (D3).
  // The model state (G6): no address, header or key; only model names and fixed refusal texts. The module checks the
  // sender and refuses an untrusted one.
  ipcMain.handle(
    IPC_CHANNELS.sessionsModelState,
    (event: IpcMainInvokeEvent, raw: unknown): ModelState => {
      if (modelStateCall === null) throw new Error('the models are not set up yet');
      return modelStateCall.read(
        { senderId: event.sender.id, frameUrl: event.senderFrame?.url },
        raw,
      );
    },
  );

  ipcMain.handle(IPC_CHANNELS.sessionsStop, (event: IpcMainInvokeEvent, raw: unknown) => {
    assertTrustedSender(event);
    const request = parseStopRequest(raw);
    if (!request.ok) return { ok: false, reason: request.reason };
    const calls = chatCallsOrThrow();
    if (calls.stateOf(request.value.project) === null) {
      return { ok: false, reason: CHAT_REASONS.noProject };
    }
    return calls.runs.stop(request.value.project, request.value.session);
  });

  ipcMain.handle(
    IPC_CHANNELS.sessionsRunState,
    (event: IpcMainInvokeEvent, raw: unknown): RunState => {
      assertTrustedSender(event);
      const request = parseRunStateRequest(raw);
      const calls = chatCallsOrThrow();
      if (!request.ok || calls.stateOf(request.value.project) === null) return { running: false };
      return calls.runs.state(request.value.project, request.value.session);
    },
  );

  // An answer to a question card (D53). Only the trusted sender can make it, and its request is checked first. Main
  // refuses it on an unknown or unreachable project, and the runs refuse a card that is not open, a bad choice or a run.
  ipcMain.handle(
    IPC_CHANNELS.sessionsAnswer,
    async (
      event: IpcMainInvokeEvent,
      raw: unknown,
    ): Promise<{ ok: true } | { ok: false; reason: string }> => {
      assertTrustedSender(event);
      const request = parseAnswerRequest(raw);
      if (!request.ok) return { ok: false, reason: request.reason };
      const calls = chatCallsOrThrow();
      const state = calls.stateOf(request.value.project);
      if (state === null) return { ok: false, reason: CHAT_REASONS.noProject };
      if (state !== 'connected') return { ok: false, reason: CHAT_REASONS.unreachable };
      const { project, session, card, choice } = request.value;
      return calls.runs.answer(project, session, card, choice);
    },
  );

  // Approve plan (D58): a click on the Next bar. Not a human-only action (D3), so it is checked by the sender and the exact
  // request only. The feature's session is found by its link; the runs refuse a missing model, a run, an unknown or
  // unreachable project, and an unlinked session, in that order, and write nothing on a refusal.
  ipcMain.handle(
    IPC_CHANNELS.approvePlan,
    async (
      event: IpcMainInvokeEvent,
      raw: unknown,
    ): Promise<{ ok: true } | { ok: false; reason: string }> => {
      assertTrustedSender(event);
      const request = parseApprovePlanRequest(raw);
      if (!request.ok) return { ok: false, reason: request.reason };
      const calls = chatCallsOrThrow();
      const { project, feature } = request.value;
      if (calls.stateOf(project) === null) return { ok: false, reason: CHAT_REASONS.noProject };
      const linked = calls.store.findByFeature(project, feature);
      if (linked === null) return { ok: false, reason: CHAT_REASONS.noSession };
      const result = await calls.runs.approvePlan(project, linked.id, feature);
      // A refusal after the plan write (the receipt or the run) still changed the plan, so the window is told either way.
      notifySessionsChanged();
      return result;
    },
  );

  // The start of the New feature screen (D55). Checked like a send: the sender, then the request. A bad request, or a
  // project that is not known, is refused with its fixed reason; the runs check the reachability, the model and the file.
  ipcMain.handle(
    IPC_CHANNELS.sessionsStart,
    async (event: IpcMainInvokeEvent, raw: unknown): Promise<StartResult> => {
      assertTrustedSender(event);
      const request = parseStartRequest(raw);
      if (!request.ok) {
        log.info('chat start invalid: refused (request)');
        return { ok: false, reason: request.reason };
      }
      const calls = chatCallsOrThrow();
      const state = calls.stateOf(request.value.project);
      if (state === null) {
        log.info(`chat start ${request.value.way}: refused (noProject)`);
        return { ok: false, reason: CHAT_REASONS.noProject };
      }
      // A carry (D61): main builds the summary from the closed feature's files; a refusal starts nothing.
      const carry = await carryLineOf(request.value.project, request.value.carry);
      if (!carry.ok) return { ok: false, reason: carry.reason };
      const result = await calls.runs.startFrom(request.value, state === 'connected', carry.line);
      if (result.ok) notifySessionsChanged();
      return result;
    },
  );

  // The project's Markdown files for "I already have a spec" (D55). Read through the environment, and only when reachable.
  ipcMain.handle(
    IPC_CHANNELS.specFiles,
    async (event: IpcMainInvokeEvent, raw: unknown): Promise<SpecFileList> => {
      assertTrustedSender(event);
      const request = parseListRequest(raw);
      if (!request.ok) return { ok: false, reason: request.reason };
      const calls = chatCallsOrThrow();
      const state = calls.stateOf(request.value.project);
      if (state === null) return { ok: false, reason: CHAT_REASONS.noProject };
      const env = state === 'connected' ? calls.environmentOf(request.value.project) : null;
      return listSpecFiles(env, calls.rootOf(request.value.project));
    },
  );

  ipcMain.handle(IPC_CHANNELS.workspaceGetView, (event: IpcMainInvokeEvent) => {
    assertTrustedSender(event);
    return chatCallsOrThrow().store.getView();
  });

  ipcMain.handle(IPC_CHANNELS.workspaceSetView, async (event: IpcMainInvokeEvent, raw: unknown) => {
    assertTrustedSender(event);
    const view = parseWorkspaceView(raw);
    if (!view.ok) return { ok: false, reason: view.reason };
    const result = await chatCallsOrThrow().store.setView(view.value);
    if (result.ok) notifySessionsChanged();
    return result;
  });
}

/**
 * The dev project (D40): the spike root (HARNESS_SPIKE_ROOT) in an unpackaged run only. It is never
 * saved in the store, and a packaged app ignores the variable.
 */
const devProjectRoot = app.isPackaged ? undefined : process.env['HARNESS_SPIKE_ROOT'] || undefined;

/**
 * The Workspace build's calls (D59), set up with the projects. They own the build controller of each feature of each
 * project (D37, D40); a build is live only while its controller is in this map.
 */
let buildCalls: BuildCalls | null = null;

function buildCallsOrThrow(): BuildCalls {
  if (buildCalls === null) throw new Error('the projects are not set up yet');
  return buildCalls;
}

/** The usage call (p9-usage-tracking, G7), set up with the build calls. */
let usageCalls: UsageCalls | null = null;

function usageCallsOrThrow(): UsageCalls {
  if (usageCalls === null) throw new Error('the projects are not set up yet');
  return usageCalls;
}

/** The Usage and budgets page's calls (p9-usage-page-and-budgets, G9), set up with the usage call. */
let usagePageCalls: UsagePageCalls | null = null;

function usagePageCallsOrThrow(): UsagePageCalls {
  if (usagePageCalls === null) throw new Error('the projects are not set up yet');
  return usagePageCalls;
}

/** The pilot metrics calls (p9-pilot-metrics, D73), set up with the usage store. */
let pilotCalls: PilotCalls | null = null;

function pilotCallsOrThrow(): PilotCalls {
  if (pilotCalls === null) throw new Error('the projects are not set up yet');
  return pilotCalls;
}

/** The pilot record store (p9-pilot-metrics, D73): the first start and the events the hooks save. */
let pilotStore: PilotStore | null = null;

/** The pilot event hooks (p9-pilot-metrics, AC2, AC3), set up with the store. Each hook is a no-op until then. */
let pilotHooks: PilotHooks | null = null;

/** Tells the window that the pilot record changed (AC9, AC7). */
function pushPilotChanged(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(EVENT_CHANNELS.pilotChanged);
  }
}

/** The app updater's calls (p9-auto-update, D75), set up at start. Null until then. */
let updateCalls: UpdateCalls | null = null;

function updateCallsOrThrow(): UpdateCalls {
  if (updateCalls === null) throw new Error('the projects are not set up yet');
  return updateCalls;
}

/** Tells the window the update snapshot changed (AC5). */
function pushUpdateChanged(snapshot: UpdateSnapshot): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(EVENT_CHANNELS.updateChanged, snapshot);
  }
}

/**
 * Sets up the app updater (p9-auto-update, D75) before the window opens. A packaged run gets the real updater (its
 * facts: the platform, the AppImage variable, and on macOS the signing state). An unpackaged run gets the fake updater
 * only when the test-data folder holds the e2e fixture (AC8); otherwise it has no updater and never checks. The switch
 * is read from app data, and its timer starts only when the check is on.
 */
async function setUpUpdates(): Promise<void> {
  const userData = app.getPath('userData');
  const settings = createUpdateSettingsStore({
    filePath: join(userData, UPDATE_SETTINGS_FILE_NAME),
    logger: log,
  });
  await settings.load();
  const fake = await readFakeUpdateConfig(userData, app.isPackaged);
  let updater: UpdaterLike | null = null;
  let facts: PlatformFacts = {
    platform: process.platform,
    appImage: Boolean(process.env['APPIMAGE']),
    signed: null,
  };
  if (fake !== null) {
    updater = createFakeUpdater(fake);
    facts = {
      platform: fake.mode === 'in-place' ? 'win32' : 'linux',
      appImage: false,
      signed: null,
    };
  } else if (app.isPackaged) {
    const { electronUpdater } = await import('./update/real-updater');
    updater = electronUpdater();
    if (process.platform === 'darwin') {
      facts = { ...facts, signed: await macSigned(appBundleOf(process.execPath)) };
    }
  }
  const service: UpdateService = createUpdateService({
    updater,
    facts,
    currentVersion: app.getVersion(),
    settings,
    openExternal: (url) => shell.openExternal(url),
    now: () => Date.now(),
    log,
  });
  updateCalls = createUpdateCalls({
    isTrustedSender: senderOf,
    service,
    push: pushUpdateChanged,
  });
  service.start();
}

/** The save dialog of the pilot report (AC10). Opened only from the export call; a cancel or no window gives null. */
async function chooseReportPath(defaultName: string): Promise<string | null> {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName,
    filters: [{ name: 'Markdown', extensions: ['md'] }],
  });
  if (result.canceled) return null;
  return result.filePath ?? null;
}

/** The spike agent's live context reads the dev project's watcher (D36), set up with the registry. */
let devWatcher: SpecLockWatcher | null = null;

/**
 * Loads the project store and builds the registry on top of it (D40). The store is in app data;
 * a corrupt file is set aside by the store itself. The four human-only handlers are registered
 * with the registry, so a request for a project that is not known is refused.
 */
async function setUpProjects(): Promise<void> {
  const store = createProjectStore({
    filePath: join(app.getPath('userData'), 'projects.json'),
    newId: () => randomUUID(),
    now: () => new Date(),
    platform: process.platform,
    logger: log,
  });
  await store.load();

  // The saved SSH servers (D43) live in app data beside the projects; their secrets are in the secret store.
  // No IPC reaches them yet (p4-projects-screen).
  const secrets = createElectronSecretStore();
  const servers = createServerStore({
    filePath: join(app.getPath('userData'), SERVERS_FILE_NAME),
    secrets,
    logger: log,
  });
  await servers.load();

  // The models store (D64) lives in app data beside the saved servers; its keys are in the secret store. Each successful
  // write pushes the new overview to the main window (the calls module), so the Models page reads again.
  // The offline record (p8-backup-switch-over, G4, D68): which providers are offline, in memory only. A change pushes the
  // models snapshot, so the window reads the model state again. An edit or a removal of a provider clears it.
  // The budget watch (p9-usage-page-and-budgets, G4) is made once the usage store exists; a provider or a budget change works
  // out the warnings again through it.
  let budgetWatch: BudgetWatch | null = null;
  const health = createHealth({ onChange: () => modelsCalls?.changed() });
  const models = createModelStore({
    filePath: join(app.getPath('userData'), MODELS_FILE_NAME),
    secrets,
    logger: log,
    onChange: () => {
      modelsCalls?.changed();
      budgetWatch?.refresh();
    },
    // A removed provider's budget goes with it (p9 G2). An edit keeps it: the provider is checked to be really gone.
    onProviderEdited: (providerId) => {
      health.clear(providerId);
      if (models.get(providerId) === null) void usageSettings.removeBudget({ providerId });
    },
  });
  await models.load();
  modelsCalls = createModelsCalls({
    isTrustedSender: senderOf,
    store: models,
    health,
    // A saved provider's key is read here for one call and handed to the provider in memory (D66); it never leaves main.
    storedKey: (providerId) => secrets.read(providerSecretName(providerId)),
    push: (snapshot) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(EVENT_CHANNELS.modelsChanged, snapshot);
      }
    },
  });

  // The chat sessions (D51) live in app data beside the projects. They are loaded here, before the window opens.
  const sessionStore = createSessionStore({
    rootDir: app.getPath('userData'),
    newId: () => randomUUID(),
    now: () => Date.now(),
    logger: log,
  });
  await sessionStore.load();

  // The build activity log (p7-activity-log, D62) lives in app data beside the sessions. Each write, clear and removal tells
  // the window, and the Builds page reads again.
  const activityStore = createActivityStore({
    rootDir: app.getPath('userData'),
    logger: log,
    onChanged: (projectId, feature) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(EVENT_CHANNELS.buildActivityChanged, {
          project: projectId,
          feature,
        });
      }
    },
  });

  // The usage store (p9-usage-tracking, D69) lives in app data beside the activity log: one file per month, kept for 13 months
  // (pruned once here at start), and flushed before the app quits. Records survive Start build, a close and a removal.
  const usageStore = createUsageStore({
    rootDir: app.getPath('userData'),
    logger: log,
    now: () => Date.now(),
    // A written batch tells the window which features' figures changed, so the cards read again.
    onChanged: (records) => {
      // The budget watch counts the batch before the window is told (p9 G4); the page reads again for any batch (G9).
      budgetWatch?.add(records);
      usagePageCalls?.recordsWritten(records);
      if (!mainWindow || mainWindow.isDestroyed()) return;
      for (const changed of changedFeatures(records)) {
        mainWindow.webContents.send(EVENT_CHANNELS.usageChanged, changed);
      }
    },
  });
  await usageStore.prune().catch(() => log.error('usage: old files could not be pruned'));
  // The usage settings (p9-usage-page-and-budgets, G2): the user's prices and the monthly budgets, in one file in app data.
  // A price is read when each request is recorded, so an edit reaches the runs that are already going.
  const usageSettings = createUsageSettingsStore({
    filePath: join(app.getPath('userData'), USAGE_SETTINGS_FILE_NAME),
    logger: log,
    onChange: () => {
      budgetWatch?.refresh();
      usagePageCalls?.settingsChanged();
    },
  });
  await usageSettings.load();
  // The pilot record (p9-pilot-metrics, D73): on this computer only, in app data, written as the usage settings are.
  pilotStore = createPilotStore({
    filePath: join(app.getPath('userData'), PILOT_FILE_NAME),
    logger: log,
    onChange: () => pushPilotChanged(),
  });
  await pilotStore.load();
  pilotCalls = createPilotCalls({
    isTrustedSender: senderOf,
    store: pilotStore,
    usage: async () => (await usageStore.read()).records,
    now: () => Date.now(),
    appVersion: () => app.getVersion(),
    osName: () => pilotOsNameOf(process.platform),
    chooseReportPath,
    writeReport: writeReportFile,
    push: pushPilotChanged,
    log,
  });
  pilotHooks = createPilotHooks({ store: pilotStore, now: () => Date.now(), log });
  await pilotHooks.start();
  // The budget watch (G4): reads the records once, then counts each batch. It tells the window when the warnings change (G8),
  // and checks the local month every hour while the app is idle.
  budgetWatch = createBudgetWatch({
    store: usageStore,
    providersOf: () => models.list(),
    budgetsOf: () => usageSettings.budgets(),
    onWarnings: (warnings) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(EVENT_CHANNELS.usageWarningsChanged, warnings);
      }
    },
    log,
  });
  budgetWatch.start();
  setInterval(() => budgetWatch?.tick(), USAGE_MONTH_CHECK_MS).unref();

  const devProject: Project | undefined =
    devProjectRoot === undefined
      ? undefined
      : {
          id: DEV_PROJECT_ID,
          name: 'dev',
          environment: { kind: 'local' },
          root: devProjectRoot,
          rules: DEFAULT_RULES,
        };

  /**
   * Writes the spec-locked line (D53) to each session of the project linked to the approved feature, then tells the
   * window. The watcher follows the project's current feature only, so a session linked to another feature gets no line
   * until that feature is current.
   */
  function appendSpecLocked(projectId: string, feature: string): void {
    const linked = sessionStore
      .listForProject(projectId)
      .filter((session) => session.feature === feature);
    if (linked.length === 0) return;
    void (async () => {
      for (const session of linked) {
        const result = await sessionStore.event(projectId, session.id, {
          event: 'spec-locked',
          feature,
        });
        if (!result.ok) log.error('chat: a spec-locked event could not be saved');
      }
      notifySessionsChanged();
    })();
  }

  /** Saves one ship receipt (D60) in the feature's linked session. A failed save is logged only. */
  async function appendShipReceipt(
    projectId: string,
    feature: string,
    receipt: 'approved-result' | 'marked-done',
  ): Promise<void> {
    const linked = sessionStore.findByFeature(projectId, feature);
    if (linked === null) return;
    try {
      const saved = await sessionStore.receipt(projectId, linked.id, { receipt, feature });
      if (!saved.ok) log.error(`chat: the ${receipt} receipt could not be saved`);
    } catch {
      log.error(`chat: the ${receipt} receipt could not be saved`);
    }
    notifySessionsChanged();
  }

  /**
   * Saves the amber approved-spec receipt (D58) in the session linked to an approved feature, and tells the window. Only
   * the app's own approval gets one: an approval made outside the app (the plugin's CLI) gets the event line and no
   * receipt. A failed append is logged and changes nothing else.
   */
  async function appendApprovedSpecReceipt(projectId: string, feature: string): Promise<void> {
    const linked = sessionStore.findByFeature(projectId, feature);
    if (linked === null) return;
    try {
      const saved = await sessionStore.receipt(projectId, linked.id, {
        receipt: 'approved-spec',
        feature,
      });
      if (!saved.ok) log.error('chat: the approved-spec receipt could not be saved');
    } catch {
      log.error('chat: the approved-spec receipt could not be saved');
    }
    notifySessionsChanged();
  }

  // The dev project's watcher is the first one started, so it is the first watcher for its root.
  let firstDevStart = devProject !== undefined;
  const createdRegistry = createProjectRegistry({
    store,
    ...(devProject === undefined ? {} : { devProject }),
    environmentFor: (descriptor) =>
      environmentFor(descriptor, { ssh: { servers, secrets, logger: log } }),
    startLock: (env, root, onRefresh, projectId) => {
      // A spec-locked line is written once per approval (D53); the trigger holds the value seen last.
      const specLocked = specLockedTrigger((feature) => appendSpecLocked(projectId, feature));
      const lock = createSpecLockWatcher({
        env,
        root,
        onChange: (value) => {
          const feature = value.feature === null ? '' : ` feature=${value.feature}`;
          log.info(`spec lock: ${value.approval}${feature}`);
          specLocked(value);
        },
        onRefresh,
      });
      if (firstDevStart && devProject !== undefined && root === devProject.root) {
        devWatcher = lock;
        firstDevStart = false;
      }
      return lock;
    },
    makeSpecHandlers: ({ project, env, refresh }) =>
      createSpecHandlers({
        env,
        root: project.root,
        now: () => new Date(),
        onLockChanged: refresh,
        // The build controller of the feature allows or refuses the edit (D37). None exists
        // until a build starts, so an edit is allowed as before.
        onEditRequested: (feature) => {
          const controller = buildCalls?.controllerOf(project.id, feature);
          return controller ? controller.requestEdit() : { ok: true };
        },
      }),
    makeShipHandlers: ({ project, env, refresh, controllerNode }) =>
      createShipHandlers({
        env,
        root: project.root,
        onLockChanged: refresh,
        controllerNode,
        commitFormat: project.rules.commitFormat,
        // A closed feature's build activity log is deleted (p7-activity-log, D62).
        onClosed: (feature) => activityStore.remove(project.id, feature),
        // The gate checks of approve-result, before the commit (p9-pilot-metrics, AC3, D73).
        onGate: (feature, checks) => pilotHooks?.gateChecks(project.id, feature, checks),
        // The whole call waits for the feature's build to finish saving and for another ship step (p9-fix-approve-start-race).
        runStep: (feature, work) =>
          buildCalls === null ? work() : buildCalls.shipStep(project.id, feature, work),
      }),
    controllerNode: (projectId, feature) =>
      buildCalls?.controllerOf(projectId, feature)?.node() ?? null,
  });
  // The dev fallback model (D52, D67) is worked out once, here: it is used only by a job with no saved assignment, in an
  // unpackaged run. Every job's model is resolved at its start by routing (routing.ts), from the models store, the
  // project's policy (read live from the registry) and the stored key. The runs save through a store that tells the
  // window after each saved reply or link, and an unreachable project's runs end with its fixed text.
  const devModel = resolveDevModel({
    packaged: app.isPackaged,
    env: process.env,
    store: secrets,
    logger: log,
  });
  const policyOf = (projectId: string) =>
    createdRegistry.projects().find((project) => project.id === projectId)?.rules.modelPolicy ??
    null;
  const modelRouter = createModelRouter({
    store: models,
    storedKey: (providerId) => secrets.read(providerSecretName(providerId)),
    dev: devModel,
    policyOf,
    log,
  });
  // The model state the window reads (G6): the same rules as routing, no key is read, and the sender is checked (D3).
  modelStateCall = createModelStateCall({
    isTrustedSender: senderOf,
    store: models,
    health,
    devModel: devModel.ok ? devModel.model : null,
    policyOf,
  });
  const runStore: SessionStore = {
    ...sessionStore,
    appendAssistant: async (project, session, reply) => {
      const result = await sessionStore.appendAssistant(project, session, reply);
      if (result.ok) {
        // The planner's turn may have written the feature's files (p6-next-feature-and-walk): the project's spec watcher
        // is refreshed, so a folder made in a fresh project is watched and the overview counts the feature.
        createdRegistry.refreshSpecs(project);
        notifySessionsChanged();
      }
      return result;
    },
    link: async (project, session, feature) => {
      const result = await sessionStore.link(project, session, feature);
      if (result.ok) notifySessionsChanged();
      return result;
    },
    answer: async (project, session, answer) => {
      const result = await sessionStore.answer(project, session, answer);
      if (result.ok) notifySessionsChanged();
      return result;
    },
    event: async (project, session, event) => {
      const result = await sessionStore.event(project, session, event);
      if (result.ok) notifySessionsChanged();
      return result;
    },
    receipt: async (project, session, receipt) => {
      const result = await sessionStore.receipt(project, session, receipt);
      if (result.ok) notifySessionsChanged();
      return result;
    },
  };
  // The GitHub Issues tracker (D54): one token for the app, each project's own repository. The dev project is
  // found through the registry too, so its planner can read tickets; its repository cannot be saved (it is not stored).
  const trackerService = createTrackerService({
    secrets,
    client: createGithubClient({
      baseUrl: resolveGithubBaseUrl(process.env, app.isPackaged),
      fetch: globalThis.fetch,
      timeoutMs: REQUEST_TIMEOUT_MS,
    }),
    projects: {
      get: (id) => createdRegistry.projects().find((project) => project.id === id) ?? null,
      setTrackerRepo: (id, repo) => store.setTrackerRepo(id, repo),
    },
    envFor: (id) => createdRegistry.environmentOf(id),
    logger: log,
  });
  trackerCalls = createTrackerCalls({
    service: trackerService,
    isTrustedSender: senderOf,
    projectsChanged: () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(EVENT_CHANNELS.projectsChanged);
      }
    },
    // The ticket comes from the overview (D46), which is created below; the call runs only after startup.
    ticketOf: async (projectId, feature) => {
      const listed = await overview.list();
      const project = listed.projects.find((candidate) => candidate.id === projectId);
      const found = [...(project?.open ?? []), ...(project?.history ?? [])].find(
        (item) => item.feature === feature,
      );
      return found?.ticket ?? null;
    },
    openExternal: (url) => shell.openExternal(url),
    logger: log,
  });

  // The documents pane (D57): the reads and the feature watch go through the registry, and a change is pushed to the window.
  featureDocsCalls = createFeatureDocsCalls({
    isTrustedSender: senderOf,
    stateOf: (projectId) => createdRegistry.stateOf(projectId),
    environmentOf: (projectId) => createdRegistry.environmentOf(projectId),
    rootOf: (projectId) => createdRegistry.buildOptionsFor(projectId)?.root ?? null,
    approvalOf: (env, root, feature) => approvalOf(env, root, feature),
    ticketSource: (projectId) => trackerService.ticketSource(projectId),
    readSession: (project, session) => sessionStore.read(project, session),
    push: (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(EVENT_CHANNELS.featureDocsChanged, event);
      }
    },
    // The read's build.live follows the controller in memory (D59); a change is pushed by changed() below.
    buildLive: (projectId, feature) =>
      buildCalls?.controllerOf(projectId, feature)?.isLive() ?? false,
    // The ship facts (D60) use the project's commit format, as approve-result does.
    commitFormatOf: (projectId) =>
      createdRegistry.projects().find((project) => project.id === projectId)?.rules.commitFormat,
    logger: log,
  });
  // The closed bar's next steps (D61): the carried summary and the pull request page. Each call checks the sender itself.
  nextFeatureCalls = createNextFeatureCalls({
    isTrustedSender: senderOf,
    stateOf: (projectId) => createdRegistry.stateOf(projectId),
    environmentOf: (projectId) => createdRegistry.environmentOf(projectId),
    rootOf: (projectId) => createdRegistry.buildOptionsFor(projectId)?.root ?? null,
    approvalOf: (env, root, feature) => approvalOf(env, root, feature),
    commitFormatOf: (projectId) =>
      createdRegistry.projects().find((project) => project.id === projectId)?.rules.commitFormat,
    repoOf: (projectId) => trackerService.repoOf(projectId),
    openExternal: (url) => shell.openExternal(url),
    logger: log,
  });
  createdRegistry.onStateChange((event) => {
    featureDocsCalls?.stateChanged(event.projectId, event.state);
  });

  const chatRuns = createChatRuns({
    resolve: (projectId, job) => modelRouter.resolve(projectId, job),
    store: runStore,
    environmentOf: (projectId) => createdRegistry.environmentOf(projectId),
    rootOf: (projectId) => createdRegistry.buildOptionsFor(projectId)?.root ?? null,
    ticketSourceOf: (projectId) => trackerService.ticketSource(projectId),
    health,
    usage: usageStore,
    prices: () => usageSettings.prices(),
    logRule: log,
    push: notifyChatRun,
    ids: () => randomUUID(),
    now: () => Date.now(),
  });
  createdRegistry.onStateChange((event) => {
    if (event.state === 'unreachable') chatRuns.abortProject(event.projectId);
  });

  // The chat calls read the registry's state of a project: an unknown project is refused, an unreachable one is read-only.
  chatCalls = {
    store: sessionStore,
    stateOf: (projectId) => createdRegistry.stateOf(projectId),
    runs: chatRuns,
    environmentOf: (projectId) => createdRegistry.environmentOf(projectId),
    rootOf: (projectId) => createdRegistry.buildOptionsFor(projectId)?.root ?? null,
  };
  // The ship receipts (D60): Approved the result after a commit (or a kept commit whose push failed), and Marked as done
  // after the close (or a kept close commit). Each is saved in the feature's linked session, and nothing else changes.
  // The approved-result receipt is saved once per build (D60): not again when the session already has one after its last
  // build-finished line, such as Push again after a kept push failure.
  const approveResultHandler = createdRegistry.handlerFor('approve-result');
  humanActions.register('approve-result', async (request) => {
    const result = await approveResultHandler(request);
    if (result.ok || result.reason === SHIP_REASONS.pushKept) {
      // The approval stood: the gate checks taken before the commit are saved (p9-pilot-metrics, AC2, AC3).
      await pilotHooks?.resultApproved(request.project, request.feature);
      const linked = sessionStore.findByFeature(request.project, request.feature);
      const view = linked === null ? null : sessionStore.read(request.project, linked.id);
      const approvedSince = view !== null && 'items' in view && hasApprovalSinceBuild(view.items);
      if (!approvedSince) {
        await appendShipReceipt(request.project, request.feature, 'approved-result');
      }
    }
    return result;
  });
  const markDoneHandler = createdRegistry.handlerFor('mark-done');
  humanActions.register('mark-done', async (request) => {
    const result = await markDoneHandler(request);
    if (result.ok || result.reason === SHIP_REASONS.pushKeptClose) {
      // The pilot record is saved before the receipt: the receipt mounts the shipped card, which asks the first-ship
      // question at once, and the question must find the done event (p9-pilot-metrics, AC4, R1-1).
      await pilotHooks?.done(request.project, request.feature);
      await appendShipReceipt(request.project, request.feature, 'marked-done');
    }
    return result;
  });

  // The overview (D46) recomputes a project after its watcher refreshes, its state changes or an action on it.
  // Each finished recompute tells the main window, if it is still open.
  const overview = createProjectsOverview({
    registry: createdRegistry,
    scan: scanSpecFoldersWithLock,
    serverName: (serverId) => servers.get(serverId)?.name ?? null,
    // The spec-ready hook (p9-pilot-metrics, AC2): a feature whose stage offers Approve spec is marked once.
    onFolders: (projectId, folders) => {
      void pilotHooks?.specFolders(projectId, folders);
    },
    now: () => Date.now(),
    onChanged: () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(EVENT_CHANNELS.projectsChanged);
      }
    },
  });
  projectActions = createProjectActions({
    isTrustedSender: senderOf,
    tracker: gestureTracker,
    logger: log,
    // A removed project's feature watch closes with it (D57); the registry reports no state change for a removal.
    registry: {
      renameProject: (id, name) => createdRegistry.renameProject(id, name),
      reconnect: (id) => createdRegistry.reconnect(id),
      removeProject: async (id) => {
        const removed = await createdRegistry.removeProject(id);
        if (removed.ok) featureDocsCalls?.projectRemoved(id);
        return removed;
      },
    },
    overview,
  });

  // The Workspace build (D59): the calls and their controllers. A change of a build tells the overview (the node shows)
  // and the window, and the documents pane reads the feature again.
  buildCalls = createBuildCalls({
    isTrustedSender: senderOf,
    stateOf: (projectId) => createdRegistry.stateOf(projectId),
    environmentOf: (projectId) => createdRegistry.environmentOf(projectId),
    rootOf: (projectId) => createdRegistry.buildOptionsFor(projectId)?.root ?? null,
    roundLimitOf: (projectId) => createdRegistry.buildOptionsFor(projectId)?.roundLimit,
    resolve: (projectId, job) => modelRouter.resolve(projectId, job),
    approvalOf: (env, root, feature) => approvalOf(env, root, feature),
    interruptedOf: async (env, root, feature) => {
      try {
        const approval = await approvalOf(env, root, feature);
        const docs = await readFeatureDocs(env, root, feature, approval, false);
        return docs?.build.interrupted === true;
      } catch {
        return false;
      }
    },
    ticketSourceOf: (projectId) => trackerService.ticketSource(projectId),
    sessions: runStore,
    // Each refused build tool call is also saved in the pilot record (p9-pilot-metrics, AC2), with the same time.
    activity: {
      ...activityStore,
      record: (project, feature, record) => {
        activityStore.record(project, feature, record);
        void pilotHooks?.activity(record);
      },
    },
    usage: usageStore,
    prices: () => usageSettings.prices(),
    health,
    log,
    changed: (projectId, feature) => {
      overview.invalidate(projectId);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(EVENT_CHANNELS.buildChanged, { project: projectId, feature });
      }
      featureDocsCalls?.buildChanged(projectId, feature);
    },
    now: () => new Date(),
  });
  usageCalls = createUsageCalls({
    isTrustedSender: senderOf,
    stateOf: (projectId) => createdRegistry.stateOf(projectId),
    store: usageStore,
    sessionOf: (projectId, feature) => sessionStore.findByFeature(projectId, feature)?.id ?? null,
    runningSince: (projectId, feature) => buildCallsOrThrow().runningSince(projectId, feature),
    log,
  });
  usagePageCalls = createUsagePageCalls({
    isTrustedSender: senderOf,
    store: usageStore,
    settings: usageSettings,
    providersOf: () => models.list(),
    assignmentsOf: () => Object.values(models.assignments()),
    // Every linked chat, a removed project's included, so its records count in the feature's row (p9 G6).
    linksOf: () =>
      sessionStore
        .linkedSessions()
        .flatMap((session) =>
          session.feature === null
            ? []
            : [{ session: session.id, project: session.project, feature: session.feature }],
        ),
    projectNameOf: (projectId) => store.get(projectId)?.name ?? null,
    now: () => Date.now(),
    warnings: () => budgetWatch?.warnings() ?? [],
    // A page read is when a new local month is noticed (G4).
    onRead: () => budgetWatch?.tick(),
    push: () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(EVENT_CHANNELS.usagePageChanged);
      }
    },
    log,
  });
  /**
   * The pilot record's spec-approved event (p9-pilot-metrics, AC2): the lock's approval time, and the branch head at that
   * moment for the gate checks (AC3). Best effort: a project that cannot be reached records nothing.
   */
  async function recordSpecApproved(projectId: string, feature: string): Promise<void> {
    const env = createdRegistry.environmentOf(projectId);
    const root = createdRegistry.buildOptionsFor(projectId)?.root;
    if (env === null || root === undefined) return;
    try {
      const head = await env.git.headCommit(root);
      const lock = await readSpecState(env, root);
      const parsed = lock.kind === 'ok' ? Date.parse(lock.state.approvedAt) : Number.NaN;
      const approvedAt = Number.isFinite(parsed) ? parsed : Date.now();
      await pilotHooks?.specApproved(projectId, feature, approvedAt, head.ok ? head.value : null);
    } catch {
      log.error('pilot metrics: the spec approval could not be recorded');
    }
  }

  // approve-spec: the amber receipt as before (D58), then a build waiting for its revision resumes with Mode 3 (D59).
  const approveSpec = createdRegistry.handlerFor('approve-spec');
  humanActions.register('approve-spec', async (request) => {
    const result = await approveSpec(request);
    if (result.ok) {
      await appendApprovedSpecReceipt(request.project, request.feature);
      await recordSpecApproved(request.project, request.feature);
      buildCallsOrThrow().resumeAfterApproval(request.project, request.feature);
    }
    return result;
  });
  // edit-approved-spec: after the edit, a build waiting for its revision starts the planner's revise run (D59). The run
  // is in the feature's linked session; a refusal is logged by the runs and changes nothing else.
  const editApprovedSpec = createdRegistry.handlerFor('edit-approved-spec');
  humanActions.register('edit-approved-spec', async (request) => {
    const result = await editApprovedSpec(request);
    if (!result.ok) return result;
    const controller = buildCallsOrThrow().controllerOf(request.project, request.feature);
    const problem = controller?.awaitingRevision() ? controller.lastProblem() : null;
    const linked = sessionStore.findByFeature(request.project, request.feature);
    if (problem !== null && linked !== null) {
      await chatRuns.revise(request.project, linked.id, request.feature, problem);
      notifySessionsChanged();
    }
    return result;
  });

  // The rules change (D47): the one change-rules handler. It is refused for the dev project and an unknown id.
  humanActions.registerChangeRules(async (request) => {
    const changed = await createdRegistry.changeRules(request.project, request.rules);
    if (!changed.ok) return { ok: false, code: 'refused', reason: changed.reason };
    overview.invalidate(request.project);
    return { ok: true };
  });

  // The add-project wizard's calls (D47). The folder dialog opens only from browse.
  addProjectCalls = createAddProjectCalls({
    isTrustedSender: senderOf,
    tracker: gestureTracker,
    logger: log,
    platform: toHarnessPlatform(process.platform),
    detectWsl: () => detectWsl(),
    detectDocker: (host) => detectDocker(host),
    servers: () => servers.list(),
    environmentFor: (descriptor) =>
      environmentFor(descriptor, { ssh: { servers, secrets, logger: log } }),
    // The wizard checks a folder before it is a project, so no saved repository applies; the origin is read (D54).
    runChecks: (env, root) =>
      runProjectChecks(env, root, {
        tokenStored: trackerService.tokenStored(),
        repoOverride: null,
      }),
    chooseFolder,
    registry: createdRegistry,
    overview,
  });

  // The Add server dialog's calls (D48). The probe is the fake only in an unpackaged run that asks for it. The key
  // file dialog opens only from keyBrowse.
  const probeFake = !app.isPackaged && process.env['HARNESS_SSH_PROBE_FAKE'] === '1';
  const probeTransport = (server: SshServer): SshTransport =>
    probeFake
      ? fakeProbeTransport(server)
      : appSshTransport(server, { secrets, logger: log, latest: (id) => servers.get(id) });
  serverCalls = createServerCalls({
    isTrustedSender: senderOf,
    tracker: gestureTracker,
    logger: log,
    servers,
    probeTransport,
    projectsUsing: (serverId) =>
      store
        .list()
        .some(
          (project) =>
            project.environment.kind === 'ssh' && project.environment.server === serverId,
        ),
    forgetTransport: forgetSshTransport,
    chooseKeyFile,
    homeDir: app.getPath('home'),
    now: () => Date.now(),
  });

  app.once('before-quit', () => {
    overview.close();
    createdRegistry.close();
  });
  // The usage records are flushed before the app quits (p9-usage-tracking, G3): the first quit waits for the write, then
  // asks to quit again. A failed write is logged by the store and never blocks the quit.
  let usageFlushed = false;
  app.on('before-quit', (event) => {
    if (usageFlushed) return;
    event.preventDefault();
    void usageStore
      .flush()
      .catch(() => undefined)
      .finally(() => {
        usageFlushed = true;
        app.quit();
      });
  });
}

/**
 * The dev-only secrets command (D25, AC12). Set only for an unpackaged run with the switches;
 * a packaged app ignores them.
 */
const secretsCommand: SecretsCommand | null = app.isPackaged
  ? null
  : parseSecretsArgs(process.argv);

/** Quits with the code once pending writes to stdout and stderr have gone out. */
function quitSecretsMode(code: number): void {
  process.stdout.write('', () => {
    process.stderr.write('', () => app.exit(code));
  });
}

/** Runs one secrets command, prints only its lines through the redacting log, and quits. */
async function runSecretsMode(command: SecretsCommand): Promise<void> {
  let outcome: SecretsOutcome;
  try {
    // For `set` the value comes over the one-shot socket; it is never logged or echoed.
    const value = command.op === 'set' ? await readSecretFromPipe(command.address) : null;
    outcome = runSecretsCommand(createElectronSecretStore(), command, value);
  } catch (error) {
    // The reasons from the pipe read and the store name no value.
    const reason = error instanceof Error ? error.message : 'unknown error';
    const prefix =
      command.op === 'invalid'
        ? 'secrets'
        : command.op === 'list'
          ? 'secrets list'
          : `secrets ${command.op} ${command.name}`;
    outcome = { ok: false, lines: [`${prefix} failed: ${reason}`] };
  }
  for (const line of outcome.lines) {
    if (outcome.ok) {
      log.info(line);
    } else {
      log.error(line);
    }
  }
  quitSecretsMode(outcome.ok ? 0 : 1);
}

if (secretsCommand) {
  void app.whenReady().then(() => runSecretsMode(secretsCommand));
} else {
  void app.whenReady().then(async () => {
    await setUpProjects();
    await setUpUpdates();
    registerIpcHandlers();
    mainWindow = createMainWindow();
    // Each agent tool call reads the open feature and its spec state from the dev project's
    // watcher (D36, D40). With no dev project there is no lock, so the agent gets the default context.
    let live: LiveSupplier | undefined;
    const lock = devWatcher;
    if (lock !== null) {
      live = () => {
        const value = lock.current();
        return { feature: value.feature, spec: specStateOf(value.approval) };
      };
    }
    // The agent's tools run in the dev project's environment (D41): the local one, as the dev
    // project's descriptor says.
    const devEnvironment = environmentFor({ kind: 'local' });
    if (devEnvironment.ok) {
      startAgentHost(devEnvironment.env, live).catch(() => {
        log.error('the agent host could not be started');
      });
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
