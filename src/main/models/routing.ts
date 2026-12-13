// Model routing (p8-routing-and-self-hosted-only, G1 to G3, D67). A job's model is resolved each time the job starts, from
// the store's assignments, the project's model policy (read live from the registry) and the stored key (read in main).
// The jobs are the planner (Plans and chats), the writer (Writes code) and the reviewer (Reviews code). A saved route
// also carries the job's backup (p8-backup-switch-over, G1, D68), resolved by the same rules as the main model; the switch
// itself is in failover.ts.
//
// The rules, in order:
//   - no assignment (a null slot): the dev fallback when it resolved in this run (an unpackaged run, D52); otherwise
//     the no-model refusal. Under Self-hosted only the dev fallback is refused (G3).
//   - an assignment whose provider is not saved, whose key cannot be read, or whose config the factory refuses: the
//     can't-be-reached refusal. No other model is used instead.
//   - under Self-hosted only, a provider that is not a server marked private is refused before any adapter is built, so
//     no request can be sent (G3, AC2).
//   - under Self-hosted only, the adapter is built with the host guard, whose allowed origins are the private servers'
//     origins at this start (G4). Under Use my defaults it has no guard.
//   - the backup follows the same rules (a saved provider, a readable key, a config the factory accepts and, under
//     Self-hosted only, a private server, built with the host guard). A backup that is not set, is the same model as the
//     main one, or fails any rule is null, and the job still starts. A refused main model is never replaced by its backup,
//     and the dev fallback has no backup (G1).
// A project policy that holds `custom` is treated as Use my defaults (G1, routingPolicyOf).
//
// Main only. Nothing here logs an address, a header, a key or a refusal's cause beyond a fixed code. The planner's
// project unreachable case is the caller's check; a null policy here means the project is unknown.

import {
  createProvider,
  type FactoryResult,
  type ServerConfig,
} from '../../agent/provider/factory';
import type { Provider } from '../../agent/provider/types';
import type { JobId } from '../../shared/agent-protocol';
import {
  CHAT_RUN_REASONS,
  type JobModelRow,
  type ModelSource,
  type ProjectModelState,
} from '../../shared/chat-run';
import type { Assignments, ModelProvider } from '../../shared/models-overview';
import type { ModelPolicy } from '../../shared/project-rules';
import {
  isPrivateProvider,
  privateOrigins,
  routingPolicyOf,
  SELF_HOSTED_REFUSAL,
  UNREACHABLE_MODEL_REFUSAL,
} from '../../shared/self-hosted-only';
import { providerKindOf, type UsageProviderKind } from '../../shared/usage';
import { logRuleEvent, makeBlockedRequestEvent, type RuleLogger } from '../policy/rule-event';
import type { DevModel } from '../chat/model';
import { createHostGuard, type FetchLike } from './host-guard';
import type { ModelStore } from './store';
import { configOfStored } from './stored-config';

/** The jobs that are routed (G1). */
export type RoutedJob = Extract<JobId, 'planner' | 'writer' | 'reviewer'>;

/** The jobs that are routed, in the order of the state rows (G6). */
export const ROUTED_JOBS: readonly RoutedJob[] = ['planner', 'writer', 'reviewer'];

/** Where a job's model comes from: the project's policy, or the dev fallback (G6). */
export type RouteSource = 'defaults' | 'self-hosted-only' | 'dev';

/**
 * A job's backup model (G1): the adapter, the model name, the saved provider's id and `blocked`, the number of requests
 * the host guard of this adapter has refused so far (always 0 without a guard).
 */
export interface BackupRoute {
  provider: Provider;
  model: string;
  providerId: string;
  /** The provider's kind for the usage record and its price (p9-usage-tracking, G4). Unset reads as a private server: never priced. */
  providerKind?: UsageProviderKind;
  blocked: () => number;
}

/**
 * The model a job starts with: the adapter, the model name, the saved provider's id (null for the dev model), the source,
 * the number of requests the main adapter's host guard has refused (`blocked`), and the backup or null (G1). The router
 * always sets the last two; a caller that builds a route by hand may leave them out, which reads as no guard and no backup.
 */
export type RouteResult =
  | {
      ok: true;
      provider: Provider;
      model: string;
      providerId: string | null;
      /** The main provider's kind for the usage record and its price (p9-usage-tracking, G4). Unset reads as a private server: never priced. */
      providerKind?: UsageProviderKind;
      source: RouteSource;
      blocked?: () => number;
      backup?: BackupRoute | null;
    }
  | { ok: false; reason: string };

/** The routing plan of one job, before any adapter is built. Pure. */
export type RoutePlan =
  | {
      ok: true;
      route: 'saved';
      provider: ModelProvider;
      providerId: string;
      model: string;
      source: 'defaults' | 'self-hosted-only';
      /** The job's backup, or null: the same rules as the main model, minus the key and the factory (G1). */
      backup: { provider: ModelProvider; providerId: string; model: string } | null;
    }
  | { ok: true; route: 'dev'; model: string }
  | { ok: false; reason: string };

export interface PlanInput {
  job: RoutedJob;
  assignments: Assignments;
  providers: readonly ModelProvider[];
  /** The dev fallback's model name when it resolved in this run, or null when there is no dev model. */
  devModel: string | null;
  /** The project's policy, or null for an unknown or unreachable project. */
  policy: ModelPolicy | null;
}

/**
 * The plan of one job: which model it uses, or the fixed refusal. It builds nothing and reads no key, so the state call
 * (G6) and routing use the same rules.
 */
export function planRoute(input: PlanInput): RoutePlan {
  if (input.policy === null) return { ok: false, reason: UNREACHABLE_MODEL_REFUSAL };
  const mode = routingPolicyOf(input.policy);
  const ref = input.assignments[input.job].model;
  if (ref === null) {
    if (input.devModel === null) return { ok: false, reason: CHAT_RUN_REASONS.noModel };
    if (mode === 'self-hosted-only') return { ok: false, reason: SELF_HOSTED_REFUSAL };
    return { ok: true, route: 'dev', model: input.devModel };
  }
  const provider = input.providers.find((candidate) => candidate.id === ref.provider);
  if (provider === undefined) return { ok: false, reason: UNREACHABLE_MODEL_REFUSAL };
  if (mode === 'self-hosted-only' && !isPrivateProvider(provider)) {
    return { ok: false, reason: SELF_HOSTED_REFUSAL };
  }
  return {
    ok: true,
    route: 'saved',
    provider,
    providerId: provider.id,
    model: ref.model,
    source: mode,
    backup: planBackup(input, mode),
  };
}

/**
 * The plan of a job's backup (G1): null when it is not set, is the same provider and model as the main one, names a
 * provider that is not saved, or, under Self-hosted only, is not on a server marked private. Pure.
 */
function planBackup(
  input: PlanInput,
  mode: 'defaults' | 'self-hosted-only',
): { provider: ModelProvider; providerId: string; model: string } | null {
  const slot = input.assignments[input.job];
  const main = slot.model;
  const ref = slot.backup;
  if (main === null || ref === null) return null;
  if (ref.provider === main.provider && ref.model === main.model) return null;
  const provider = input.providers.find((candidate) => candidate.id === ref.provider);
  if (provider === undefined) return null;
  if (mode === 'self-hosted-only' && !isPrivateProvider(provider)) return null;
  return { provider, providerId: provider.id, model: ref.model };
}

export interface RoutingDeps {
  store: Pick<ModelStore, 'get' | 'list' | 'assignments'>;
  /** The stored key of a provider (`provider-<id>`), read in main. May throw; a throw refuses the job. */
  storedKey: (providerId: string) => string | null;
  /** The dev fallback, resolved once at start (D67). */
  dev: DevModel;
  /** The project's model policy from the registry, or null for an unknown or unreachable project. */
  policyOf: (projectId: string) => ModelPolicy | null;
  /** Receives the refusals as fixed codes, and the blocked requests as rule events. */
  log: RuleLogger;
  /** The real fetch the adapters use. Unset means the global fetch. For tests. */
  fetch?: FetchLike;
  /** The factory. Unset means the app's createProvider. For tests. */
  createProvider?: (
    config: ServerConfig,
    key: string | null,
    options: { maxRetries: number; fetch?: FetchLike },
  ) => FactoryResult;
}

export interface ModelRouter {
  /** Resolves a job's model at its start (G1). Never rejects; a refusal is one fixed text. */
  resolve(projectId: string, job: RoutedJob): Promise<RouteResult>;
}

/** The fixed code of a refusal, for the log: never the text's words beyond the code. */
function codeOf(reason: string): string {
  if (reason === CHAT_RUN_REASONS.noModel) return 'noModel';
  if (reason === SELF_HOSTED_REFUSAL) return 'selfHosted';
  return 'unreachable';
}

export function createModelRouter(deps: RoutingDeps): ModelRouter {
  const create = deps.createProvider ?? createProvider;

  const refuse = (job: RoutedJob, reason: string): RouteResult => {
    deps.log.info(`model route: ${job} refused (${codeOf(reason)})`);
    return { ok: false, reason };
  };

  /**
   * One saved provider's adapter, built with its stored key and, under Self-hosted only, the host guard (G4). Null when the
   * key cannot be read or the factory refuses the config. The count of refused requests is kept for the switch (G2).
   */
  const build = (
    job: RoutedJob,
    provider: ModelProvider,
    providerId: string,
    source: 'defaults' | 'self-hosted-only',
  ): { provider: Provider; blocked: () => number } | null => {
    let key: string | null;
    try {
      key = deps.storedKey(providerId);
    } catch {
      // The store's error text is not logged: it may echo what it was reading.
      return null;
    }
    let fetch: FetchLike | undefined = deps.fetch;
    let blocked = 0;
    if (source === 'self-hosted-only') {
      // The allowed origins are read now, at this start (G4). A blocked request is recorded for this job.
      fetch = createHostGuard(privateOrigins(deps.store.list()), deps.fetch ?? globalThis.fetch, {
        onBlocked: () => {
          blocked += 1;
          logRuleEvent(deps.log)(makeBlockedRequestEvent(job));
        },
      });
    }
    const built = create(configOfStored(provider), key, {
      maxRetries: 0,
      ...(fetch === undefined ? {} : { fetch }),
    });
    return built.ok ? { provider: built.provider, blocked: () => blocked } : null;
  };

  return {
    async resolve(projectId, job) {
      const plan = planRoute({
        job,
        assignments: deps.store.assignments(),
        providers: deps.store.list(),
        devModel: deps.dev.ok ? deps.dev.model : null,
        policy: deps.policyOf(projectId),
      });
      if (!plan.ok) return refuse(job, plan.reason);
      if (plan.route === 'dev') {
        if (!deps.dev.ok) return refuse(job, CHAT_RUN_REASONS.noModel);
        return {
          ok: true,
          provider: deps.dev.provider,
          model: deps.dev.model,
          providerId: null,
          providerKind: 'dev',
          source: 'dev',
          blocked: () => 0,
          backup: null,
        };
      }
      const main = build(job, plan.provider, plan.providerId, plan.source);
      if (main === null) return refuse(job, UNREACHABLE_MODEL_REFUSAL);
      // The backup is built only when its plan passed the same rules (a private server under Self-hosted only), so no
      // adapter is built for a backup the policy refuses (G1). A backup that cannot be built is null; the job still starts.
      const backup =
        plan.backup === null
          ? null
          : build(job, plan.backup.provider, plan.backup.providerId, plan.source);
      return {
        ok: true,
        provider: main.provider,
        model: plan.model,
        providerId: plan.providerId,
        providerKind: providerKindOf(plan.provider),
        source: plan.source,
        blocked: main.blocked,
        backup:
          plan.backup === null || backup === null
            ? null
            : {
                provider: backup.provider,
                model: plan.backup.model,
                providerId: plan.backup.providerId,
                providerKind: providerKindOf(plan.backup.provider),
                blocked: backup.blocked,
              },
      };
    },
  };
}

/** The inputs of the model state (G6): the same ones routing reads, and no key. */
export interface StateInput {
  assignments: Assignments;
  providers: readonly ModelProvider[];
  devModel: string | null;
  /** The project's policy, or null for an unknown project. */
  policy: ModelPolicy | null;
  /** The ids of the providers that are offline now (G6). Unset means none. */
  offline?: readonly string[];
}

/** True when a planner model is available app-wide: a planner assignment whose provider is saved, or the dev model (G6). */
export function plannerConnected(input: Omit<StateInput, 'policy'>): boolean {
  const ref = input.assignments.planner.model;
  if (ref !== null && input.providers.some((provider) => provider.id === ref.provider)) return true;
  return input.devModel !== null;
}

/**
 * The model state of one project (G6): a row per job with the same plan as routing (planRoute), and the source. The
 * source is the planner's when the planner resolves (the dev model, or the policy); otherwise the policy's when some
 * job resolves; otherwise defaults. Builds no adapter and reads no key.
 */
export function projectModelState(input: StateInput): ProjectModelState | null {
  if (input.policy === null) return null;
  const policyMode = routingPolicyOf(input.policy);
  let source: ModelSource = 'defaults';
  let anyResolved = false;
  const rows: JobModelRow[] = ROUTED_JOBS.map((job) => {
    const plan = planRoute({
      job,
      assignments: input.assignments,
      providers: input.providers,
      devModel: input.devModel,
      policy: input.policy,
    });
    if (!plan.ok) return { job, model: null, refusal: plan.reason, offline: false };
    anyResolved = true;
    if (job === 'planner') source = plan.route === 'dev' ? 'dev' : plan.source;
    // The flag is for the main model's provider (G6); the dev model has no saved provider, so it is never offline.
    const offline = plan.route === 'saved' && (input.offline ?? []).includes(plan.providerId);
    return { job, model: plan.model, refusal: null, offline };
  });
  if (source === 'defaults' && anyResolved && policyMode === 'self-hosted-only') {
    source = 'self-hosted-only';
  }
  return { source, rows };
}
