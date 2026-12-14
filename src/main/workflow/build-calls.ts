// The Workspace build's calls (p6-build-start, D59): Start build, Pause, the paused choice and the build state. Each call
// is a user event, not a human-only action (D3): it checks the sender and the exact request, then the project, then the
// controller, and refuses with a fixed text of BUILD_REASONS. A refusal changes nothing. The controllers live in
// memory in the map this module owns (a build is live only while its controller is). The controller runs in the main
// process with the app's runner (D39). Start build resolves the writer's and the reviewer's models separately through
// routing (p8-routing-and-self-hosted-only, G5): each job's turns go to its own model, and either refusal refuses the start.
//
// This file imports no node:fs, node:fs/promises or node:child_process (D41): the project is reached through its
// environment only, and the runner comes from the app's factory (app-runner.ts). Logs name the outcome, never a path,
// a title or a text.

import { randomUUID } from 'node:crypto';
import type { HumanActionSender } from '../human/channel';
import type { Environment } from '../env/types';
import type { Approval } from '../../shared/spec-detect';
import { specStateOf, type SpecState } from '../policy/context';
import type { RuleLogger } from '../policy/rule-event';
import type { TicketSource } from '../tools/read-ticket';
import type { JobRunner } from './job-runner';
import type { SessionStore } from '../sessions/store';
import type { ActivityStore } from '../activity/store';
import { createActivityRecorder, type ActivityRecorder } from '../activity/recorder';
import type { ActivityRecord } from '../../shared/build-activity';
import {
  BUILD_REASONS,
  parseBuildChangesRequest,
  parseBuildPauseRequest,
  parseBuildResumeRequest,
  parseBuildStartRequest,
  parseBuildStateRequest,
  type BuildChoice,
} from '../../shared/build-run';
import type { BuildResult, BuildStateResult } from '../../shared/bridge';
import type { RoundLimit } from '../../shared/project-rules';
import type { Provider } from '../../agent/provider/types';
import { createFailover, type FailoverOptions } from '../models/failover';
import { cleanModelName, type ModelSwitch } from '../../shared/model-switch';
import type { RouteResult, RoutedJob } from '../models/routing';
import { createBuildController, type BuildController, type BuildOutcome } from './build-loop';
import { createAppJobRunner, type AppJobRunnerOptions } from './app-runner';
import type { UserPrices } from '../../shared/model-prices';
import { meterRoute } from '../usage/meter';
import type { UsageStore } from '../usage/store';

/** The project's connection state, as the registry reports it. */
type Connection = 'connected' | 'unreachable';

/** The build's models of one start: the writer's and the reviewer's, each resolved by routing (G5). */
export type BuildRoutes =
  { ok: true; writer: RouteOk; reviewer: RouteOk } | { ok: false; reason: string };

/** A resolved job's model, as routing gives it. */
type RouteOk = Extract<RouteResult, { ok: true }>;

export interface BuildCallsDeps {
  /** True only for the app's own window. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The registry's connection state of a project, or null when it is not known. */
  stateOf: (projectId: string) => Connection | null;
  /** The project's environment, or null when it is unreachable. */
  environmentOf: (projectId: string) => Environment | null;
  /** The project's root, or null when it is unreachable. */
  rootOf: (projectId: string) => string | null;
  /** The project's round limit (buildOptionsFor), or undefined for the default of 3. */
  roundLimitOf: (projectId: string) => RoundLimit | undefined;
  /**
   * The writer's and the reviewer's models at this start (routing, G5). Each is resolved on its own; a refusal of either
   * refuses the start with its fixed text. Nothing is written by the resolution.
   */
  resolve: (projectId: string, job: RoutedJob) => Promise<RouteResult>;
  /** The feature's approval from its lock (D36). It may throw: the read is then treated as locked. */
  approvalOf: (env: Environment, root: string, feature: string) => Promise<Approval>;
  /** True when the feature's ledger was running or paused, with the lock approved (D59): an interrupted build. */
  interruptedOf: (env: Environment, root: string, feature: string) => Promise<boolean>;
  /** The project's ticket source for read_ticket (D54). */
  ticketSourceOf: (projectId: string) => TicketSource;
  /** The session store, for the linked session's lines and receipts. Each write notifies the window. */
  sessions: Pick<SessionStore, 'findByFeature' | 'event' | 'receipt'>;
  /**
   * The build's activity log (p7-activity-log, D62): records go in as the build runs, Start build clears it, and the
   * activity call reads it.
   */
  activity: Pick<ActivityStore, 'record' | 'read' | 'clear'>;
  /**
   * The usage store (p9-usage-tracking, G3, G4): each Start build adds a `build` record, each model request that reports
   * token counts one `request` record, and each writer or reviewer step one `step` record. Unset means nothing is recorded.
   */
  usage?: Pick<UsageStore, 'record'>;
  /**
   * The user's prices (p9-usage-page-and-budgets, G1), read when each request is recorded, so an edit reaches a build that is
   * already running. Unset means the table only.
   */
  prices?: () => UserPrices;
  /** Makes the id of a Start build (G4). Unset means a random UUID. For tests only. */
  newBuildId?: () => string;
  /** The main log: the rule events of the build's jobs, and the outcome lines. */
  log: RuleLogger;
  /** Called after each change of a build: the overview and the window are told (the caller's concern). */
  changed: (projectId: string, feature: string) => void;
  /** The clock of the build's documents. */
  now: () => Date;
  /** The offline record (p8-backup-switch-over, G4). The jobs' requests mark a provider offline or clear it. Unset means none. */
  health?: FailoverOptions['health'];
  /** The wait before a job's one retry (G2). Unset means a real 2-second timer. For tests only. */
  wait?: FailoverOptions['wait'];
  /** The runner factory (the default is the app's createAppJobRunner, D39). For tests only. */
  createRunner?: (options: AppJobRunnerOptions) => Promise<JobRunner>;
}

export interface BuildCalls {
  /** Start build (D59): the refusals in order, then the controller starts in the background. */
  start(sender: HumanActionSender, raw: unknown): Promise<BuildResult>;
  /** Pause (D59): asks the live build to pause after its current step. */
  pause(sender: HumanActionSender, raw: unknown): Promise<BuildResult>;
  /** A paused choice (D59): Continue and Stop run in the background; Revise returns after the transition. */
  resume(sender: HumanActionSender, raw: unknown): Promise<BuildResult>;
  /**
   * Ask for changes (D60): runs a change round of the feature's build from this session, in the background, and returns
   * at once. It saves no receipt; the build card follows the round from the ledger.
   */
  changes(sender: HumanActionSender, raw: unknown): Promise<BuildResult>;
  /** The build state of a feature for the window (D59). */
  state(sender: HumanActionSender, raw: unknown): BuildStateResult;
  /**
   * The activity log of a feature, oldest first (p7-activity-log, G5). A refusal of the sender, a bad request or an
   * unknown project reads as an empty list.
   */
  activity(sender: HumanActionSender, raw: unknown): Promise<ActivityRecord[]>;
  /**
   * When the feature's running writer or reviewer step began, in milliseconds since the epoch, or null when no step is
   * running (p9-usage-tracking, G7). The window counts the elapsed time up from it.
   */
  runningSince(projectId: string, feature: string): number | null;
  /**
   * Runs one ship step (approve-result or mark-done) of a feature as the call in flight (p9-fix-approve-start-race, G3).
   * With a live build the step runs at once and gives its own refusal. Otherwise it first waits until nothing is in flight
   * for the feature (a finishing build's files, another ship step), and Ask for changes and Start build wait for it in turn.
   * It resolves or rejects with what `work` does.
   */
  shipStep<T>(projectId: string, feature: string, work: () => Promise<T>): Promise<T>;
  /** The feature's controller, live or not; undefined when no build was started in this run. */
  controllerOf(projectId: string, feature: string): BuildController | undefined;
  /**
   * After an approve-spec for the feature (D59): when its controller waits for a revision, it resumes with Mode 3 in the
   * background. Does nothing otherwise.
   */
  resumeAfterApproval(projectId: string, feature: string): void;
}

/** The state of a feature with no controller: not live, not paused, two revisions to make, no pause waiting. */
function noBuild(): BuildStateResult {
  return {
    live: false,
    hasController: false,
    pausedBy: null,
    revisionsLeft: 2,
    pauseRequested: false,
    revisionBase: null,
  };
}

function refused(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

/** The key of a controller in the map: the project id and the feature, neither of which can hold a slash. */
function keyOf(projectId: string, feature: string): string {
  return `${projectId}/${feature}`;
}

/** Creates the build calls. The controllers are kept here, one per feature of each project. */
export function createBuildCalls(deps: BuildCallsDeps): BuildCalls {
  const controllers = new Map<string, BuildController>();
  const createRunner = deps.createRunner ?? createAppJobRunner;
  /** The start time of each feature's running step (G7), by the controller's key. */
  const stepStarts = new Map<string, number>();

  /** The feature's controller when it is live (its node is not build-done). */
  function liveController(projectId: string, feature: string): BuildController | undefined {
    const controller = controllers.get(keyOf(projectId, feature));
    return controller?.isLive() ? controller : undefined;
  }

  /** The activity recorder of one feature's build: its records go to the activity log, timed by the build's clock (D62). */
  function recorderFor(projectId: string, feature: string): ActivityRecorder {
    return createActivityRecorder({
      now: deps.now,
      sink: (record) => deps.activity.record(projectId, feature, record),
    });
  }

  /**
   * The runner of one build: the app's runner, with the live spec read before each job (D36). Each job has its own runner
   * with its own model (G5): the writer's turns go to the writer's model and the reviewer's to the reviewer's.
   */
  async function runnerFor(
    env: Environment,
    root: string,
    projectId: string,
    feature: string,
    routes: { writer: RouteOk; reviewer: RouteOk },
    recorder: ActivityRecorder,
    onSwitch: (job: 'writer' | 'reviewer', info: ModelSwitch) => void,
    buildId: string,
  ): Promise<JobRunner> {
    const live: { spec: SpecState } = { spec: 'none' };
    // One switch per job for the whole build (p8-backup-switch-over, G2): the writer and the reviewer each stay on their
    // backup once they have moved, change rounds included, and neither one's switch changes the other's model.
    const failoverOf = (job: 'writer' | 'reviewer', route: RouteOk): Provider => {
      // Each model is metered on its own, below the switch (p9-usage-tracking, G4). The build id is the Start build's, and it
      // stays the same through the change rounds and revisions of this runner.
      const metered =
        deps.usage === undefined
          ? null
          : meterRoute(
              route,
              {
                project: projectId,
                job,
                feature: () => feature,
                session: () => null,
                build: () => buildId,
              },
              { store: deps.usage, now: () => deps.now().getTime(), prices: deps.prices },
            );
      return createFailover({
        main: {
          provider: metered?.main ?? route.provider,
          model: route.model,
          providerId: route.providerId,
          blocked: route.blocked,
        },
        backup:
          route.backup == null
            ? null
            : {
                provider: metered?.backup ?? route.backup.provider,
                model: route.backup.model,
                providerId: route.backup.providerId,
                blocked: route.backup.blocked,
              },
        health: deps.health,
        wait: deps.wait,
        onSwitch: (info) => onSwitch(job, info),
      });
    };
    const runnerOf = (job: 'writer' | 'reviewer', route: RouteOk) =>
      createRunner({
        env,
        root,
        provider: failoverOf(job, route),
        model: route.model,
        live: () => ({ feature, spec: live.spec }),
        log: deps.log,
        ticketSource: deps.ticketSourceOf(projectId),
        activity: recorder,
      });
    const writer = await runnerOf('writer', routes.writer);
    const reviewer = await runnerOf('reviewer', routes.reviewer);
    return async (request) => {
      try {
        live.spec = specStateOf(await deps.approvalOf(env, root, feature));
      } catch {
        live.spec = 'locked';
      }
      // A step's length runs from the job's start to its end, any way it ends (G4). A pause or a wait for the user happens
      // between steps, so it is in none.
      const key = keyOf(projectId, feature);
      const started = deps.now().getTime();
      stepStarts.set(key, started);
      try {
        return await (request.job === 'reviewer' ? reviewer(request) : writer(request));
      } finally {
        stepStarts.delete(key);
        const ended = deps.now().getTime();
        if (deps.usage !== undefined && (request.job === 'writer' || request.job === 'reviewer')) {
          deps.usage.record({
            kind: 'step',
            at: ended,
            project: projectId,
            feature,
            build: buildId,
            job: request.job,
            ms: Math.max(0, ended - started),
          });
        }
      }
    };
  }

  /**
   * The writer's and the reviewer's models of a start (G5). The writer is resolved first; either refusal is returned with
   * its fixed text. Nothing is written here.
   */
  async function routesFor(projectId: string): Promise<BuildRoutes> {
    const writer = await deps.resolve(projectId, 'writer');
    if (!writer.ok) return { ok: false, reason: writer.reason };
    const reviewer = await deps.resolve(projectId, 'reviewer');
    if (!reviewer.ok) return { ok: false, reason: reviewer.reason };
    return { ok: true, writer, reviewer };
  }

  /** The keys whose controller has reached build-done and has its build-finished line saved (D60). */
  const finishedKeys = new Set<string>();

  /**
   * A controller that leaves build-done is not finished any more (D60): its next arrival there saves one more line. It
   * runs from the controller's change callback. A failed build passes through build-done too, so it saves nothing here.
   */
  function noteChange(projectId: string, feature: string): void {
    const key = keyOf(projectId, feature);
    const controller = controllers.get(key);
    if (controller === undefined || controller.node() !== 'build-done') finishedKeys.delete(key);
  }

  /**
   * Saves the build-finished line once each time a build ends with a done outcome at build-done (D60): a change round
   * that ends cleanly saves another one. A failed build never reaches this (the build-failed line only).
   */
  async function noteFinished(projectId: string, feature: string): Promise<void> {
    const key = keyOf(projectId, feature);
    const controller = controllers.get(key);
    if (controller === undefined || controller.node() !== 'build-done') {
      finishedKeys.delete(key);
      return;
    }
    if (finishedKeys.has(key)) return;
    finishedKeys.add(key);
    await saveEvent(projectId, feature, 'build-finished');
  }

  /** Saves one event line in the feature's linked session, if there is one. A failed save is logged only. */
  async function saveEvent(
    projectId: string,
    feature: string,
    event: 'build-interrupted' | 'build-failed' | 'build-finished',
  ): Promise<void> {
    const linked = deps.sessions.findByFeature(projectId, feature);
    if (linked === null) return;
    const saved = await deps.sessions
      .event(projectId, linked.id, { event, feature })
      .catch(() => ({ ok: false as const, reason: '' }));
    if (!saved.ok) deps.log.error(`build: a ${event} line could not be saved`);
  }

  /**
   * The controller call in flight of each feature (p9-fix-pause-race), by the controller's key: from the call to the end of
   * its background follow-up (the outcome line and the saved lines in the chat). The controller moves to its new node
   * before it has written its files, so a choice made in that gap waits here for the call to end. A stored promise never
   * rejects.
   */
  const flights = new Map<string, Promise<void>>();

  /** Keeps `work` as the feature's call in flight until it ends. The entry is removed only while it is still this one. */
  function track(projectId: string, feature: string, work: Promise<unknown>): void {
    const key = keyOf(projectId, feature);
    const flight: Promise<void> = work
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        if (flights.get(key) === flight) flights.delete(key);
      });
    flights.set(key, flight);
  }

  /** Follows a build call in the background: one fixed log line, and a failed build's event line (D59). */
  function settle(projectId: string, feature: string, run: Promise<BuildOutcome>): void {
    track(
      projectId,
      feature,
      run
        .then(async (outcome) => {
          deps.log.info(`build: ${outcome.kind}`);
          if (outcome.kind === 'failed') await saveEvent(projectId, feature, 'build-failed');
          if (outcome.kind === 'done') await noteFinished(projectId, feature);
          deps.changed(projectId, feature);
        })
        .catch(() => deps.log.error('build: the outcome could not be read')),
    );
  }

  /**
   * Runs `act` on the feature's controller once the node allows the choice and no call is in flight. `refusal` gives the
   * fixed reason when the controller's node does not allow it (or null when it does). It is asked first, so a choice the
   * node does not allow is refused at once, with no wait. When the node allows it but a call is in flight, this waits for
   * it, then looks the controller up and asks again. The last check and `act` have no wait between them, so two choices
   * can't both pass; a choice another one overtook gets the refusal of the state it finds.
   */
  async function whenFree<T>(
    projectId: string,
    feature: string,
    refusal: (controller: BuildController | undefined) => string | null,
    act: (controller: BuildController) => T,
  ): Promise<T | { ok: false; reason: string }> {
    const key = keyOf(projectId, feature);
    let waited = false;
    for (;;) {
      const controller = controllers.get(key);
      const reason = refusal(controller);
      if (reason !== null || controller === undefined)
        return refused(reason ?? BUILD_REASONS.notRunning);
      const flight = flights.get(key);
      if (flight === undefined) return act(controller);
      if (waited) return refused(BUILD_REASONS.running);
      waited = true;
      await flight;
    }
  }

  /** The keys whose Start build holds the place: from its last check until its build's own call replaces it, or it ends. */
  const starting = new Set<string>();

  /**
   * Runs one ship step of a feature (p9-fix-approve-start-race, G3). With a live controller the step runs at once, so it
   * gives its refusal of today. Otherwise it waits until no call is in flight, looks at the controller again, and runs the
   * step as the call in flight until it ends, also when it throws. The last check and the taking of the place have no wait
   * between them, so two steps of one feature run one after the other. The caller gets the step's result or its throw.
   */
  async function shipStep<T>(
    projectId: string,
    feature: string,
    work: () => Promise<T>,
  ): Promise<T> {
    const key = keyOf(projectId, feature);
    for (;;) {
      if (liveController(projectId, feature) !== undefined) return work();
      const flight = flights.get(key);
      if (flight === undefined) {
        const running = (async () => work())();
        track(projectId, feature, running);
        return running;
      }
      await flight;
    }
  }

  /** The project's folder and root, or the fixed reason it cannot be used (D59). */
  function reachable(projectId: string): { env: Environment; root: string } | { reason: string } {
    const state = deps.stateOf(projectId);
    if (state === null) return { reason: BUILD_REASONS.noProject };
    const env = deps.environmentOf(projectId);
    const root = deps.rootOf(projectId);
    if (state !== 'connected' || env === null || root === null) {
      return { reason: BUILD_REASONS.unreachable };
    }
    return { env, root };
  }

  /**
   * A paused choice (D59). Revise moves the build to spec-changed and returns once it has done so; Continue and Stop run
   * in the background. The controller refuses a choice it cannot take, and its fixed reason is returned.
   */
  function resumeChoice(
    project: string,
    feature: string,
    controller: BuildController,
    choice: BuildChoice,
  ): Promise<BuildResult> {
    if (choice !== 'revise') {
      settle(project, feature, controller.resume(choice));
      return Promise.resolve({ ok: true });
    }
    // Revise is awaited here, and it is kept as the call in flight until it and its changed callback have ended.
    const work = (async (): Promise<BuildResult> => {
      const outcome = await controller.resume('revise');
      deps.changed(project, feature);
      if (outcome.kind === 'awaiting-approval') return { ok: true };
      if (outcome.kind === 'refused' || outcome.kind === 'failed') return refused(outcome.reason);
      return refused(BUILD_REASONS.unexpected);
    })();
    track(project, feature, work);
    return work;
  }

  return {
    async start(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused(BUILD_REASONS.request);
      const request = parseBuildStartRequest(raw);
      if (!request.ok) return refused(request.reason);
      const { project, feature } = request.value;
      const place = reachable(project);
      if (!('env' in place)) return refused(place.reason);
      const routes = await routesFor(project).catch((): BuildRoutes => ({
        ok: false,
        reason: BUILD_REASONS.unexpected,
      }));
      if (!routes.ok) return refused(routes.reason);
      const key = keyOf(project, feature);
      // The place (G1): wait for the feature's call in flight, then check and take the place with no wait between. A start
      // that finds a live build, or another start holding the place, is refused as running (G2).
      for (;;) {
        if (liveController(project, feature) !== undefined || starting.has(key)) {
          return refused(BUILD_REASONS.running);
        }
        const flight = flights.get(key);
        if (flight === undefined) break;
        await flight;
      }
      starting.add(key);
      let giveBack: () => void = () => undefined;
      track(
        project,
        feature,
        new Promise<void>((resolve) => {
          giveBack = resolve;
        }),
      );
      try {
        const interrupted = await deps.interruptedOf(place.env, place.root, feature);
        const recorder = recorderFor(project, feature);
        // The controller does not exist until the runners do: a switch is passed to it once it is made (G5).
        const holder: { controller: BuildController | null } = { controller: null };
        // A new random id at each Start build; its change rounds and revisions keep it (p9-usage-tracking, G4).
        const buildId = (deps.newBuildId ?? randomUUID)();
        const runner = await runnerFor(
          place.env,
          place.root,
          project,
          feature,
          routes,
          recorder,
          (job, info) => holder.controller?.modelSwitched(job, info),
          buildId,
        );
        const created = await createBuildController({
          env: place.env,
          root: place.root,
          feature,
          runner,
          roundLimit: deps.roundLimitOf(project),
          models: {
            writer: cleanModelName(routes.writer.model),
            reviewer: cleanModelName(routes.reviewer.model),
          },
          now: deps.now,
          onChange: () => {
            deps.changed(project, feature);
            noteChange(project, feature);
          },
          onActivity: (event) => recorder.app(event),
        });
        if (!created.ok) return refused(created.reason);
        holder.controller = created.controller;
        deps.usage?.record({
          kind: 'build',
          at: deps.now().getTime(),
          project,
          feature,
          build: buildId,
        });
        // Start build clears the latest build's activity log (D62). A failed clear is logged; the build still starts.
        await deps.activity
          .clear(project, feature)
          .catch(() => deps.log.error('build: the activity log could not be cleared'));
        if (interrupted) await saveEvent(project, feature, 'build-interrupted');
        controllers.set(keyOf(project, feature), created.controller);
        finishedKeys.delete(keyOf(project, feature));
        const linked = deps.sessions.findByFeature(project, feature);
        if (linked !== null) {
          const saved = await deps.sessions
            .receipt(project, linked.id, { receipt: 'started-build', feature })
            .catch(() => ({ ok: false as const, reason: '' }));
          if (!saved.ok) deps.log.error('build: the started-build receipt could not be saved');
        }
        deps.changed(project, feature);
        settle(project, feature, created.controller.start());
        deps.log.info('build: started');
        return { ok: true };
      } catch {
        deps.log.error('build: the start failed');
        return refused(BUILD_REASONS.unexpected);
      } finally {
        // On success settle() has already stored the build's own call in place of this one, so this ends only the start's
        // entry (track removes an entry only while it is its own). On a refusal or a throw the place is free again.
        starting.delete(key);
        giveBack();
      }
    },

    async pause(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused(BUILD_REASONS.request);
      const request = parseBuildPauseRequest(raw);
      if (!request.ok) return refused(request.reason);
      const { project, feature } = request.value;
      const controller = liveController(project, feature);
      if (controller === undefined) return refused(BUILD_REASONS.notRunning);
      const paused = controller.pause();
      if (!paused.ok) return refused(paused.reason);
      deps.log.info('build: pause requested');
      deps.changed(project, feature);
      return { ok: true };
    },

    async resume(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused(BUILD_REASONS.request);
      const request = parseBuildResumeRequest(raw);
      if (!request.ok) return refused(request.reason);
      const { project, feature, choice } = request.value;
      // The node can read paused a moment before the controller has written its files: the choice waits for that call.
      return whenFree(
        project,
        feature,
        (controller) => {
          if (controller === undefined || !controller.isLive()) return BUILD_REASONS.notRunning;
          return controller.node() === 'paused' ? null : BUILD_REASONS.notPaused;
        },
        (controller) => resumeChoice(project, feature, controller, choice),
      );
    },

    async changes(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refused(BUILD_REASONS.request);
      const request = parseBuildChangesRequest(raw);
      if (!request.ok) return refused(request.reason);
      const { project, feature, items } = request.value;
      const place = reachable(project);
      if (!('env' in place)) return refused(place.reason);
      // The build must come from this session: a build left from before a restart has no controller here.
      // A build that ended can still be writing its files and saving its line in the chat: the choice waits for that call.
      return whenFree(
        project,
        feature,
        (controller) => {
          if (controller === undefined) return BUILD_REASONS.noLive;
          return controller.node() === 'build-done' ? null : BUILD_REASONS.notDone;
        },
        (controller): BuildResult => {
          settle(project, feature, controller.requestChanges(items));
          deps.log.info('build: changes requested');
          return { ok: true };
        },
      );
    },

    state(sender, raw) {
      if (!deps.isTrustedSender(sender)) return noBuild();
      const request = parseBuildStateRequest(raw);
      if (!request.ok) return noBuild();
      const controller = controllers.get(keyOf(request.value.project, request.value.feature));
      if (controller === undefined) return noBuild();
      return {
        live: controller.isLive(),
        hasController: true,
        pausedBy: controller.pausedBy(),
        revisionsLeft: controller.revisionsLeft(),
        pauseRequested: controller.isPauseRequested(),
        // D63: the approved copy is sent only while a revision waits for its approval.
        revisionBase: controller.awaitingRevision() ? controller.revisionBase() : null,
      };
    },

    async activity(sender, raw) {
      if (!deps.isTrustedSender(sender)) return [];
      const request = parseBuildStateRequest(raw);
      if (!request.ok) return [];
      const { project, feature } = request.value;
      if (deps.stateOf(project) === null) return [];
      try {
        return (await deps.activity.read(project, feature)).records;
      } catch {
        deps.log.error('build: the activity log could not be read');
        return [];
      }
    },

    shipStep,

    runningSince(projectId, feature) {
      return stepStarts.get(keyOf(projectId, feature)) ?? null;
    },

    controllerOf(projectId, feature) {
      return controllers.get(keyOf(projectId, feature));
    },

    resumeAfterApproval(projectId, feature) {
      // The revision's own ledger write can still be running: the restart waits for it. A restart another call overtook,
      // or one with nothing waiting for an approval, does nothing.
      void whenFree(
        projectId,
        feature,
        (controller) =>
          controller !== undefined && controller.awaitingRevision()
            ? null
            : BUILD_REASONS.notRunning,
        (controller) => settle(projectId, feature, controller.approved()),
      ).catch(() => deps.log.error('build: the restart after an approval failed'));
    },
  };
}
