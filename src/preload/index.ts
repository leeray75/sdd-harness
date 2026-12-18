import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  BRIDGE_GLOBAL_NAME,
  EVENT_CHANNELS,
  IPC_CHANNELS,
  toHarnessPlatform,
  type ApprovePlanResult,
  type BuildActivityChanged,
  type BuildChanged,
  type BuildResult,
  type BuildStateResult,
  type FeatureDocsChanged,
  type FeatureDocsResult,
  type HarnessBridge,
  type StorySourceResult,
} from '../shared/bridge';
import type { ActivityRecord } from '../shared/build-activity';
import type { UpdateResult, UpdateSnapshot, UpdateStateAnswer } from '../shared/app-update';
import type { PilotExportResult, PilotReadAnswer, PilotResult } from '../shared/bridge';
import type { UsageChanged, UsageFigures } from '../shared/usage';
import type { BudgetWarning, UsagePageAnswer } from '../shared/usage-page';
import type { SettingsResult, UsagePriceRequest } from '../shared/usage-settings';
import type { ModelsSnapshot, ProviderCheck } from '../shared/models-overview';
import type {
  ConnectionRequest,
  HostedRequest,
  ModelsResult,
  ServerRequest,
  TestAnswer,
} from '../shared/add-server';
import type {
  AddServerAnswer,
  AssignAnswer,
  AssignmentChange,
  ListingAnswer,
  ProbeAnswer,
} from '../shared/test-assign';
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
} from '../shared/add-project';
import type {
  SendRequest,
  SendResult,
  SessionSummary,
  SessionView,
  WorkspaceView,
} from '../shared/chat-sessions';
import type { SpecFileList, StartRequest, StartResult } from '../shared/start-flow';
import type { ChatRunEvent, ModelState, RunState } from '../shared/chat-run';
import type { HumanActionResult, HumanRequest } from '../shared/human-actions';
import type { CarrySummaryResult, OpenPullRequestResult } from '../shared/next-feature';
import type {
  ProjectActionRequest,
  ProjectActionResult,
  ProjectsOverview,
} from '../shared/project-overview';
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
} from '../shared/ssh-server-form';
import type { IssueListItem, TrackerResult, TrackerStatus } from '../shared/tracker';

// The only object the renderer can reach. `ipcRenderer` stays inside this
// module: it is used to make the call, never exposed.
const harness: HarnessBridge = {
  getVersion: () => ipcRenderer.invoke(IPC_CHANNELS.getVersion) as Promise<string>,
  platform: toHarnessPlatform(process.platform),
  // The request goes to main as it is; main checks it, the sender and the gesture.
  humanAction: (request: HumanRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.humanAction, request) as Promise<HumanActionResult>,
  // Ask for changes (D60) sends only its three keys; main checks the sender and the exact request.
  buildChanges: (request: { project: string; feature: string; items: string[] }) =>
    ipcRenderer.invoke(IPC_CHANNELS.buildChanges, {
      project: request.project,
      feature: request.feature,
      items: request.items,
    }) as Promise<BuildResult>,
  // Approve plan (D58) sends only its two keys; main checks the sender and the exact request.
  approvePlan: (request: { project: string; feature: string }) =>
    ipcRenderer.invoke(IPC_CHANNELS.approvePlan, {
      project: request.project,
      feature: request.feature,
    }) as Promise<ApprovePlanResult>,
  // The wizard's calls (D47). Each passes only its request; main checks the sender, the request and, for browse and
  // add, the gesture.
  addProject: {
    where: () => ipcRenderer.invoke(IPC_CHANNELS.addProjectWhere) as Promise<WhereInfo>,
    docker: (request: DockerRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.addProjectDocker, request) as Promise<DockerInfo>,
    checks: (request: ChecksRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.projectChecks, request) as Promise<ChecksResult>,
    browse: (request: BrowseRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.projectBrowse, request) as Promise<BrowseResult>,
    add: (request: AddProjectRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.projectAdd, request) as Promise<AddProjectResult>,
  },
  // The saved SSH servers (D48). Each passes only its request; main checks the sender, the request and the gesture.
  servers: {
    add: (request: AddServerRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.sshServerAdd, request) as Promise<AddServerResult>,
    probe: (request: ServerIdRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.sshServerProbe, request) as Promise<ProbeResult>,
    trust: (request: TrustRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.sshServerTrust, request) as Promise<TrustResult>,
    remove: (request: ServerIdRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.sshServerRemove, request) as Promise<RemoveServerResult>,
    browseKey: (request: KeyBrowseRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.sshKeyBrowse, request) as Promise<KeyBrowseResult>,
  },
  projects: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.projectsList) as Promise<ProjectsOverview>,
    // The request goes to main as it is; main checks it, the sender and the gesture.
    action: (request: ProjectActionRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.projectAction, request) as Promise<ProjectActionResult>,
    onChanged: (cb: () => void) => {
      // The callback gets no argument, so the IPC event object never reaches the renderer.
      const listener = () => {
        cb();
      };
      ipcRenderer.on(EVENT_CHANNELS.projectsChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.projectsChanged, listener);
      };
    },
    // The project's Markdown files for "I already have a spec" (D55). Only the project id is passed.
    specFiles: (projectId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.specFiles, { project: projectId }) as Promise<SpecFileList>,
  },
  // The build of a feature (D59). Each call passes only its own fields; main checks the sender and the exact request.
  build: {
    start: (request: { project: string; feature: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.buildStart, {
        project: request.project,
        feature: request.feature,
      }) as Promise<BuildResult>,
    pause: (request: { project: string; feature: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.buildPause, {
        project: request.project,
        feature: request.feature,
      }) as Promise<BuildResult>,
    resume: (request: {
      project: string;
      feature: string;
      choice: 'continue' | 'revise' | 'stop';
    }) =>
      ipcRenderer.invoke(IPC_CHANNELS.buildResume, {
        project: request.project,
        feature: request.feature,
        choice: request.choice,
      }) as Promise<BuildResult>,
    state: (request: { project: string; feature: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.buildState, {
        project: request.project,
        feature: request.feature,
      }) as Promise<BuildStateResult>,
    onChanged: (cb: (event: BuildChanged) => void) => {
      // The callback gets only the payload, so the IPC event object never reaches the renderer.
      const listener = (_event: IpcRendererEvent, payload: BuildChanged) => {
        cb(payload);
      };
      ipcRenderer.on(EVENT_CHANNELS.buildChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.buildChanged, listener);
      };
    },
    // The activity log of a feature (p7-activity-log, D62): the records, oldest first.
    activity: (request: { project: string; feature: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.buildActivity, {
        project: request.project,
        feature: request.feature,
      }) as Promise<ActivityRecord[]>,
    onActivityChanged: (cb: (event: BuildActivityChanged) => void) => {
      const listener = (_event: IpcRendererEvent, payload: BuildActivityChanged) => {
        cb(payload);
      };
      ipcRenderer.on(EVENT_CHANNELS.buildActivityChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.buildActivityChanged, listener);
      };
    },
  },
  // The usage figures of a feature (p9-usage-tracking, G7). The call passes only its two fields; main checks the rest.
  usage: {
    get: (request: { project: string; feature: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.usage, {
        project: request.project,
        feature: request.feature,
      }) as Promise<UsageFigures>,
    onChanged: (cb: (event: UsageChanged) => void) => {
      const listener = (_event: IpcRendererEvent, payload: UsageChanged) => {
        cb(payload);
      };
      ipcRenderer.on(EVENT_CHANNELS.usageChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.usageChanged, listener);
      };
    },
    // The Usage and budgets page (p9-usage-page-and-budgets, G9). Each call passes only its own fields; main checks the rest.
    page: (period: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.usagePage, { period }) as Promise<UsagePageAnswer>,
    onPageChanged: (cb: () => void) => {
      const listener = () => {
        cb();
      };
      ipcRenderer.on(EVENT_CHANNELS.usagePageChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.usagePageChanged, listener);
      };
    },
    savePrice: (request: UsagePriceRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.usageSavePrice, {
        model: request.model,
        input: request.input,
        output: request.output,
        cacheRead: request.cacheRead,
        cacheWrite: request.cacheWrite,
      }) as Promise<SettingsResult>,
    resetPrice: (model: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.usageResetPrice, { model }) as Promise<SettingsResult>,
    saveBudget: (request: { providerId: string; cents: number }) =>
      ipcRenderer.invoke(IPC_CHANNELS.usageSaveBudget, {
        providerId: request.providerId,
        cents: request.cents,
      }) as Promise<SettingsResult>,
    removeBudget: (providerId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.usageRemoveBudget, { providerId }) as Promise<SettingsResult>,
    warnings: () => ipcRenderer.invoke(IPC_CHANNELS.usageWarnings) as Promise<BudgetWarning[]>,
    onWarningsChanged: (cb: (warnings: BudgetWarning[]) => void) => {
      const listener = (_event: IpcRendererEvent, payload: BudgetWarning[]) => {
        cb(payload);
      };
      ipcRenderer.on(EVENT_CHANNELS.usageWarningsChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.usageWarningsChanged, listener);
      };
    },
  },
  // The pilot metrics (p9-pilot-metrics, D73). Each call passes only its own fields; main checks the sender and the request.
  pilot: {
    read: () => ipcRenderer.invoke(IPC_CHANNELS.pilotRead) as Promise<PilotReadAnswer>,
    onChanged: (cb: () => void) => {
      const listener = () => {
        cb();
      };
      ipcRenderer.on(EVENT_CHANNELS.pilotChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.pilotChanged, listener);
      };
    },
    saveBaseline: (hours: number | null) =>
      ipcRenderer.invoke(IPC_CHANNELS.pilotSaveBaseline, { hours }) as Promise<PilotResult>,
    markBlocked: (refusedAt: string, marked: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.pilotMark, { refusedAt, marked }) as Promise<PilotResult>,
    firstShipAsked: (project: string, feature: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.pilotFirstShipAsked, {
        project,
        feature,
      }) as Promise<boolean>,
    answerFirstShip: (project: string, feature: string, answer: 'yes' | 'no' | 'skip') =>
      ipcRenderer.invoke(IPC_CHANNELS.pilotFirstShipAnswer, {
        project,
        feature,
        answer,
      }) as Promise<PilotResult>,
    exportReport: () => ipcRenderer.invoke(IPC_CHANNELS.pilotExport) as Promise<PilotExportResult>,
  },
  // The app updates (p9-auto-update, D75). Each call passes only its own fields; main checks the sender and the request.
  update: {
    state: () => ipcRenderer.invoke(IPC_CHANNELS.updateState) as Promise<UpdateStateAnswer>,
    onChanged: (cb: (snapshot: UpdateSnapshot) => void) => {
      const listener = (_event: IpcRendererEvent, payload: UpdateSnapshot) => {
        cb(payload);
      };
      ipcRenderer.on(EVENT_CHANNELS.updateChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.updateChanged, listener);
      };
    },
    check: () => ipcRenderer.invoke(IPC_CHANNELS.updateCheck) as Promise<UpdateResult>,
    restart: () => ipcRenderer.invoke(IPC_CHANNELS.updateRestart) as Promise<UpdateResult>,
    openReleasePage: () =>
      ipcRenderer.invoke(IPC_CHANNELS.updateOpenRelease) as Promise<UpdateResult>,
    setAutoCheck: (autoCheck: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.updateSetAutoCheck, { autoCheck }) as Promise<UpdateResult>,
  },
  // The chat sessions (D51). Each call passes only its own fields; main checks the sender and the request.
  sessions: {
    list: (project: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.sessionsList, { project }) as Promise<SessionSummary[]>,
    read: (project: string, session: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.sessionsRead, { project, session }) as Promise<
        SessionView | { ok: false; reason: string }
      >,
    send: (request: SendRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.sessionsSend, request) as Promise<SendResult>,
    // The start of the New feature screen (D55). The request goes to main as it is; main checks it and the sender.
    start: (request: StartRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.sessionsStart, request) as Promise<StartResult>,
    getView: () => ipcRenderer.invoke(IPC_CHANNELS.workspaceGetView) as Promise<WorkspaceView>,
    setView: (view: WorkspaceView) =>
      ipcRenderer.invoke(IPC_CHANNELS.workspaceSetView, view) as Promise<
        { ok: true } | { ok: false; reason: string }
      >,
    onChanged: (cb: () => void) => {
      // The callback gets no argument, so the IPC event object never reaches the renderer.
      const listener = () => {
        cb();
      };
      ipcRenderer.on(EVENT_CHANNELS.sessionsChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.sessionsChanged, listener);
      };
    },
    // The planner chat run (D52). Each call passes only its own fields; main checks the sender and the request.
    modelState: (project: string | null) =>
      ipcRenderer.invoke(IPC_CHANNELS.sessionsModelState, { project }) as Promise<ModelState>,
    stop: (request: { project: string; session: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.sessionsStop, {
        project: request.project,
        session: request.session,
      }) as Promise<{ ok: true } | { ok: false; reason: string }>,
    runState: (request: { project: string; session: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.sessionsRunState, {
        project: request.project,
        session: request.session,
      }) as Promise<RunState>,
    // The question card's answer (D53). Each field is passed on its own; main checks the sender and the request.
    answer: (request: { project: string; session: string; card: string; choice: number }) =>
      ipcRenderer.invoke(IPC_CHANNELS.sessionsAnswer, {
        project: request.project,
        session: request.session,
        card: request.card,
        choice: request.choice,
      }) as Promise<{ ok: true } | { ok: false; reason: string }>,
    onRun: (listener: (event: ChatRunEvent) => void) => {
      // The listener gets only the event payload, so the IPC event object never reaches the renderer.
      const wrapped = (_event: IpcRendererEvent, payload: ChatRunEvent) => {
        listener(payload);
      };
      ipcRenderer.on(EVENT_CHANNELS.chatRun, wrapped);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.chatRun, wrapped);
      };
    },
  },
  // The documents pane (D57). Each call passes only its own fields; main checks the sender and the request of each one.
  featureDocs: {
    read: (projectId: string, feature: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.featureDocs, {
        projectId,
        feature,
      }) as Promise<FeatureDocsResult>,
    watch: (projectId: string | null, feature: string | null) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.featureDocsWatch,
        projectId === null || feature === null ? null : { projectId, feature },
      ) as Promise<{ ok: true } | { ok: false; reason: string }>,
    onChanged: (cb: (event: FeatureDocsChanged) => void) => {
      // The callback gets only the payload, so the IPC event object never reaches the renderer.
      const listener = (_event: IpcRendererEvent, payload: FeatureDocsChanged) => {
        cb(payload);
      };
      ipcRenderer.on(EVENT_CHANNELS.featureDocsChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.featureDocsChanged, listener);
      };
    },
    storySource: (projectId: string, sessionId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.storySource, {
        projectId,
        sessionId,
      }) as Promise<StorySourceResult>,
  },
  // The GitHub Issues tracker (D54). Each call passes only its request; main checks the sender of each one.
  tracker: {
    status: (projectId?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.trackerStatus, projectId) as Promise<TrackerStatus>,
    saveToken: (token: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.trackerSaveToken, token) as Promise<
        TrackerResult<{ login: string }>
      >,
    removeToken: () =>
      ipcRenderer.invoke(IPC_CHANNELS.trackerRemoveToken) as Promise<TrackerResult<null>>,
    setRepo: (projectId: string, repo: string | null) =>
      ipcRenderer.invoke(IPC_CHANNELS.trackerSetRepo, { projectId, repo }) as Promise<
        TrackerResult<TrackerStatus>
      >,
    listIssues: (projectId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.trackerListIssues, { projectId }) as Promise<
        TrackerResult<IssueListItem[]>
      >,
    openTicket: (projectId: string, feature: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.trackerOpenTicket, { projectId, feature }) as Promise<
        TrackerResult<null>
      >,
  },
  nextFeature: {
    carrySummary: (projectId: string, feature: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.carrySummary, {
        project: projectId,
        feature,
      }) as Promise<CarrySummaryResult>,
    openPullRequest: (projectId: string, feature: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.openPullRequest, {
        project: projectId,
        feature,
      }) as Promise<OpenPullRequestResult>,
  },
  // The models overview (D64). The read takes no argument; main checks the sender. The push passes the snapshot only.
  models: {
    overview: () => ipcRenderer.invoke(IPC_CHANNELS.modelsOverview) as Promise<ModelsSnapshot>,
    onChanged: (cb: (snapshot: ModelsSnapshot) => void) => {
      const listener = (_event: IpcRendererEvent, snapshot: ModelsSnapshot) => {
        cb(snapshot);
      };
      ipcRenderer.on(EVENT_CHANNELS.modelsChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.modelsChanged, listener);
      };
    },
    // The wizard and the dialog (D65): a key or a header value goes in; nothing comes back but the fixed answers.
    testConnection: (request: ConnectionRequest, key?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.modelsTestConnection, request, key) as Promise<TestAnswer>,
    addServer: (request: ServerRequest, key?: string, check?: ProviderCheck) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.modelsAddServer,
        request,
        key,
        check,
      ) as Promise<AddServerAnswer>,
    // Test and assign (D66): the id goes in and the fixed answers come back. No key or header value crosses here.
    listModels: (providerId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.modelsListModels, providerId) as Promise<ListingAnswer>,
    probe: (providerId: string, modelId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.modelsProbe, providerId, modelId) as Promise<ProbeAnswer>,
    assign: (changes: AssignmentChange[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.modelsAssign, changes) as Promise<AssignAnswer>,
    addHosted: (request: HostedRequest, key: string, check?: ProviderCheck) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.modelsAddHosted,
        request,
        key,
        check,
      ) as Promise<ModelsResult>,
    remove: (id: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.modelsRemove, id) as Promise<ModelsResult>,
  },
  window: {
    minimize: () => ipcRenderer.invoke(IPC_CHANNELS.windowMinimize) as Promise<void>,
    toggleMaximize: () => ipcRenderer.invoke(IPC_CHANNELS.windowToggleMaximize) as Promise<void>,
    close: () => ipcRenderer.invoke(IPC_CHANNELS.windowClose) as Promise<void>,
    isMaximized: () => ipcRenderer.invoke(IPC_CHANNELS.windowIsMaximized) as Promise<boolean>,
    onMaximizedChange: (cb: (maximized: boolean) => void) => {
      // The callback gets the boolean only, never the IPC event object.
      const listener = (_event: IpcRendererEvent, maximized: unknown) => {
        cb(maximized === true);
      };
      ipcRenderer.on(EVENT_CHANNELS.windowMaximizedChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.windowMaximizedChanged, listener);
      };
    },
  },
};

contextBridge.exposeInMainWorld(BRIDGE_GLOBAL_NAME, harness);
