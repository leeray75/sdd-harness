// The meter (p9-usage-tracking, G4, D69). It wraps one model's adapter, the main one and the backup each on its own, below
// the switch-over (failover.ts), so every attempt that reports token counts makes exactly one record on its own model: a
// retry, a switch, a restarted reply, a failure and a Stop included. The adapters report the counts that had arrived before a
// failure (G1), and the meter records them when the attempt ends, however it ends.
//
// A record holds the time, the ids, the job, the provider's id and kind, the model's cleaned name, the four counts and the
// cost: never a prompt, a reply, a key, a header or an address. The cost is worked out here, once, and never changed later.
// A request that reports no counts makes no record. A failed write is the store's concern, and never reaches the request.
//
// Main only. Nothing here imports a Node module.

import type { Provider, ProviderRequest, StreamEvent, Usage } from '../../agent/provider/types';
import type { UserPrices } from '../../shared/model-prices';
import {
  costOfRequest,
  tokensOf,
  usageModelName,
  type RequestRecord,
  type UsageJob,
  type UsageProviderKind,
} from '../../shared/usage';
import type { UsageStore } from './store';

/** The model one meter stands for: its saved provider's id (null for the dev model), its kind and its name. */
export interface MeterTarget {
  providerId: string | null;
  providerKind: UsageProviderKind;
  model: string;
}

/**
 * What a record says about the work it belongs to. Each is read when the record is made, so a chat that is linked to a
 * feature part way gives its later records the feature.
 */
export interface MeterContext {
  project: string;
  job: UsageJob;
  feature: () => string | null;
  session: () => string | null;
  build: () => string | null;
}

export interface MeterDeps {
  store: Pick<UsageStore, 'record'>;
  /** The clock, in milliseconds since the epoch. Default: Date.now. */
  now?: () => number;
  /** Called with each record after it is queued. A throw is caught. */
  onRecord?: (record: RequestRecord) => void;
  /**
   * The user's prices (p9 G1), read through this getter each time a record is made, so an edit applies to the next request
   * of a running build or chat. Unset means the table only.
   */
  prices?: () => UserPrices;
}

/** The record of one attempt's counts. Cache counts that were not reported are 0. */
export function requestRecordOf(
  usage: Usage,
  target: MeterTarget,
  context: MeterContext,
  at: number,
  userPrices?: UserPrices,
): RequestRecord {
  const counts = {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens ?? 0,
    cacheWriteTokens: usage.cacheWriteTokens ?? 0,
  };
  const model = usageModelName(target.model);
  return {
    kind: 'request',
    at,
    project: context.project,
    feature: context.feature(),
    session: context.session(),
    build: context.build(),
    job: context.job,
    providerId: target.providerId,
    providerKind: target.providerKind,
    model,
    ...counts,
    cost: costOfRequest(target.providerKind, model, counts, userPrices),
  };
}

/** Wraps a provider so each of its streams that reports counts makes one record. `listModels` is passed through. */
export function meterProvider(
  provider: Provider,
  target: MeterTarget,
  context: MeterContext,
  deps: MeterDeps,
): Provider {
  const now = deps.now ?? Date.now;

  function record(usage: Usage): void {
    try {
      const made = requestRecordOf(usage, target, context, now(), deps.prices?.());
      deps.store.record(made);
      deps.onRecord?.(made);
    } catch {
      // Metering never changes the work it counts.
    }
  }

  async function* stream(
    request: ProviderRequest,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent> {
    let usage: Usage | null = null;
    try {
      for await (const event of provider.stream(request, signal)) {
        if (event.type === 'usage') {
          usage = {
            inputTokens: event.inputTokens,
            outputTokens: event.outputTokens,
            ...(event.cacheReadTokens === undefined
              ? {}
              : { cacheReadTokens: event.cacheReadTokens }),
            ...(event.cacheWriteTokens === undefined
              ? {}
              : { cacheWriteTokens: event.cacheWriteTokens }),
          };
        }
        yield event;
      }
    } finally {
      // The attempt ended: it finished, failed, was stopped, or its reader stopped reading. One record, if counts arrived.
      if (usage !== null) record(usage);
    }
  }

  return {
    stream,
    listModels: (signal) => provider.listModels(signal),
  };
}

/**
 * The usage a chat reply keeps (G7): the last record of each turn, because the loop keeps the last usage report of a turn
 * and drops a turn's report when its reply restarts. `onRecord` goes to the meters; `wrap` goes around the switch-over.
 * A turn is one `stream` call of the wrapped provider.
 */
export interface KeptUsage {
  onRecord: (record: RequestRecord) => void;
  wrap: (provider: Provider) => Provider;
  /** The kept records' cost (priced ones only) and the tokens that have no price. */
  summary: () => { cost: number; unpricedTokens: number; tokens: number };
}

export function createKeptUsage(): KeptUsage {
  let turn: RequestRecord[] = [];
  const kept: RequestRecord[] = [];
  return {
    onRecord: (record) => {
      turn.push(record);
    },
    wrap: (provider) => ({
      async *stream(request, signal) {
        turn = [];
        try {
          for await (const event of provider.stream(request, signal)) {
            // A restart drops this turn's usage so far, as the loop does.
            if (event.type === 'restart') turn = [];
            yield event;
          }
        } finally {
          const last = turn[turn.length - 1];
          if (last !== undefined) kept.push(last);
          turn = [];
        }
      },
      listModels: (signal) => provider.listModels(signal),
    }),
    summary: () => {
      let cost = 0;
      let unpricedTokens = 0;
      let tokens = 0;
      for (const record of kept) {
        const recordTokens = tokensOf(record);
        tokens += recordTokens;
        if (record.cost === null) unpricedTokens += recordTokens;
        else cost += record.cost;
      }
      return { cost, unpricedTokens, tokens };
    },
  };
}

/** The parts of a route the meter reads: the main model and its backup, as routing gives them (routing.ts). */
export interface MeterableRoute {
  provider: Provider;
  model: string;
  providerId: string | null;
  /** Unset reads as a private server: a record with no price. */
  providerKind?: UsageProviderKind;
  backup?: {
    provider: Provider;
    model: string;
    providerId: string;
    providerKind?: UsageProviderKind;
  } | null;
}

/**
 * The route's two adapters, each wrapped on its own (G4): the main one and the backup, so a record is made on the model that
 * answered. The wrapped adapters go to the switch-over.
 */
export function meterRoute(
  route: MeterableRoute,
  context: MeterContext,
  deps: MeterDeps,
): { main: Provider; backup: Provider | null } {
  const kindOf = (kind: UsageProviderKind | undefined): UsageProviderKind =>
    kind ?? 'private-server';
  return {
    main: meterProvider(
      route.provider,
      {
        providerId: route.providerId,
        providerKind: kindOf(route.providerKind),
        model: route.model,
      },
      context,
      deps,
    ),
    backup:
      route.backup == null
        ? null
        : meterProvider(
            route.backup.provider,
            {
              providerId: route.backup.providerId,
              providerKind: kindOf(route.backup.providerKind),
              model: route.backup.model,
            },
            context,
            deps,
          ),
  };
}
