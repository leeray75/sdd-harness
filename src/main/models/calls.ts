// The models calls in main (p8-providers-overview G3; p8-add-server G2, G5, G7, D65): the read of the overview, the push
// that follows each store write, Test connection, and the saves and the remove of the wizard and the Add provider dialog.
// Main only, and no Electron import: the sender check, the provider factory, the listing and the fetch are passed in. The
// read and each call follow the projects pattern (D46): an untrusted sender rejects with a fixed error, and nothing runs
// for it. The snapshot holds no key, no secret name and no header value: a server carries its header names only (D65).
// Test connection builds the provider here, with the key in memory for the call only, and returns one fixed text per
// failure kind, so no result, refusal or log line holds a key, a header value or an address.

import { listServerModels, probeModel } from '../../agent/probes/run';
import { createProvider, type ServerConfig } from '../../agent/provider/factory';
import type { Provider } from '../../agent/provider/types';
import type { HumanActionSender } from '../human/channel';
import {
  HOSTED_KEY_REASON,
  HOSTED_VENDORS,
  VENDOR_ORDER,
  cleanFormName,
  effectiveAddress,
  headersRecordOf,
  serverFormProblem,
  serverRequestOf,
  testFailureOf,
  TEST_TEXTS,
  type HeaderRow,
  type ModelsResult,
  type ServerForm,
  type TestAnswer,
} from '../../shared/add-server';
import type {
  HostedVendor,
  ModelInfo,
  ModelProbeSummary,
  ModelProvider,
  ModelsSnapshot,
  ServerSnapshotProvider,
  SnapshotProvider,
} from '../../shared/models-overview';
import { getServerPreset, type ServerPresetId, type WireFormat } from '../../shared/server-presets';
import type {
  AddServerAnswer,
  AssignAnswer,
  ListingAnswer,
  ProbeAnswer,
} from '../../shared/test-assign';
import { MAX_SECRET_VALUE_LENGTH } from '../secrets/store';
import type { Health } from './health';
import { MODEL_REASONS, type ModelStore } from './store';
import { configOfStored } from './stored-config';

/** The reason an untrusted sender is refused. Fixed text. */
export const MODELS_UNTRUSTED_REASON = 'the call did not come from the app window';

/** How long Test connection waits for the server's list, in ms (D65). */
export const TEST_TIMEOUT_MS = 10_000;

/** The runs per probe in Test a model (D66): two, so a step-3 test is quicker than the probes' default of three. */
export const PROBE_RUNS = 2;

/** The fixed texts of the step-3 calls. None echoes a value from the input or from a server. */
export const PROBE_TEXTS = {
  invalid: 'the model is not valid',
  failed: 'the test did not finish, so nothing was saved',
} as const;

/** The name a connection test uses: the test does not save, so the name never reaches a server. */
const TEST_NAME = 'Connection test';

export interface ModelsCallsDeps {
  /** True only for the app's own window and top-level page. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The store the snapshot is read from and the saves are written to. */
  store: Pick<
    ModelStore,
    | 'list'
    | 'get'
    | 'assignments'
    | 'add'
    | 'remove'
    | 'recordCheck'
    | 'recordProbe'
    | 'setAssignment'
  >;
  /** Sends the snapshot to the main window, when it is open. A throw from it is caught. */
  push: (snapshot: ModelsSnapshot) => void;
  /**
   * The key a saved provider is built with, read from the secret store by main (D64). It is used in memory for one call
   * and never returned. Unset, a saved provider is built with no key.
   */
  storedKey?: (providerId: string) => string | null;
  /** The provider factory and the listing. Unset, the app's own are used; a test passes fakes. */
  createProvider?: typeof createProvider;
  listModels?: typeof listServerModels;
  /** The probe runner (D66). Unset, the app's own is used; a test passes a fake. */
  runProbes?: typeof probeModel;
  /**
   * The offline record (p8-backup-switch-over, G4). A listing or a test on a saved provider that works clears it, and the
   * snapshot carries the offline ids. Unset means none is kept.
   */
  health?: Pick<Health, 'clear' | 'offline'>;
  /** The fetch a provider reaches its server with. Unset, the global fetch is used; a test injects a fake. */
  fetch?: typeof globalThis.fetch;
}

export interface ModelsCalls {
  /** The overview: the providers and the assignments. Rejects for a sender that is not the app window. */
  overview(sender: HumanActionSender): Promise<ModelsSnapshot>;
  /** Lists a server's models (or a hosted vendor's) under a timeout. Never saves anything. */
  testConnection(sender: HumanActionSender, request: unknown, key?: unknown): Promise<TestAnswer>;
  /** Saves a self-hosted server, then records its check when one is given. The answer carries the saved id (D66). */
  addServer(
    sender: HumanActionSender,
    request: unknown,
    key?: unknown,
    check?: unknown,
  ): Promise<AddServerAnswer>;
  /** Lists a saved provider's models with its stored key, in memory only (D66). Saves nothing. */
  listModels(sender: HumanActionSender, providerId: unknown): Promise<ListingAnswer>;
  /**
   * Tests one model of a saved provider: the three probes, two runs each, in main (D66). The summary is stored and
   * returned. A failure gives a fixed reason and stores nothing.
   */
  probe(sender: HumanActionSender, providerId: unknown, modelId: unknown): Promise<ProbeAnswer>;
  /** Applies the changes in order through the store's setAssignment, stopping at the first refusal (D66). */
  assign(sender: HumanActionSender, changes: unknown): Promise<AssignAnswer>;
  /** Saves a hosted provider with its key, then records its check when one is given. */
  addHosted(
    sender: HumanActionSender,
    request: unknown,
    key?: unknown,
    check?: unknown,
  ): Promise<ModelsResult>;
  /** Removes a provider, its key and its assignments. */
  remove(sender: HumanActionSender, id: unknown): Promise<ModelsResult>;
  /** Pushes the current snapshot. Called by the store after each successful write. Never throws. */
  changed(): void;
}

/**
 * One provider as the window receives it (D65). A server carries its header names only: a header value can hold a token,
 * so it stays in main. The fields are copied one by one, so no other field can reach the window by accident.
 */
export function snapshotProviderOf(provider: ModelProvider): SnapshotProvider {
  if (provider.kind === 'hosted') {
    return {
      kind: 'hosted',
      id: provider.id,
      name: provider.name,
      format: provider.format,
      hasKey: provider.hasKey,
      lastCheck: provider.lastCheck,
      probes: provider.probes.map((probe) => ({ ...probe })),
      vendor: provider.vendor,
    };
  }
  const server: ServerSnapshotProvider = {
    kind: 'server',
    id: provider.id,
    name: provider.name,
    format: provider.format,
    hasKey: provider.hasKey,
    lastCheck: provider.lastCheck,
    probes: provider.probes.map((probe) => ({ ...probe })),
    preset: provider.preset,
    address: provider.address,
    private: provider.private,
    headerNames: Object.keys(provider.headers),
  };
  return server;
}

/** The snapshot the call and the push carry: the store's providers as the window may see them, and its assignments. */
export function snapshotOf(
  store: Pick<ModelStore, 'list' | 'assignments'>,
  offline: readonly string[] = [],
): ModelsSnapshot {
  return {
    providers: store.list().map(snapshotProviderOf),
    assignments: store.assignments(),
    offline: [...offline],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function refusal(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

/** A key from a call: undefined or empty is no key; a string within the store's limit is the key; else null. */
function keyOf(value: unknown): string | undefined | null {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || value.length > MAX_SECRET_VALUE_LENGTH) return null;
  return value;
}

/**
 * A server's form from a call, checked with the shared form rules (the same rules the wizard shows inline). The name is
 * the given one, or the request's own when none is given. Null with a reason when the request is not valid.
 */
function serverFormOf(
  input: unknown,
  name?: string,
): { ok: true; form: ServerForm } | { ok: false; reason: string } {
  if (!isRecord(input) || input['kind'] !== 'server') return refusal(MODEL_REASONS.invalid);
  const presetId = input['preset'];
  const preset = typeof presetId === 'string' ? getServerPreset(presetId) : undefined;
  if (preset === undefined) return refusal(MODEL_REASONS.preset);
  const formName = name ?? input['name'];
  if (typeof formName !== 'string') return refusal(MODEL_REASONS.name);
  const address = input['address'] ?? '';
  if (typeof address !== 'string') return refusal(MODEL_REASONS.address);
  const requested = input['format'] ?? '';
  let format: WireFormat;
  if (requested === '') {
    format = preset.formats[0];
  } else if (
    typeof requested === 'string' &&
    preset.formats.some((offered) => offered === requested)
  ) {
    format = requested as WireFormat;
  } else {
    return refusal(MODEL_REASONS.format);
  }
  const headersInput = input['headers'] ?? {};
  if (!isRecord(headersInput) || !Object.values(headersInput).every((v) => typeof v === 'string')) {
    return refusal(MODEL_REASONS.headers);
  }
  const headers: HeaderRow[] = Object.entries(headersInput).map(([rowName, value]) => ({
    name: rowName,
    value: value as string,
  }));
  const flag = input['private'] ?? false;
  if (typeof flag !== 'boolean') return refusal(MODEL_REASONS.flag);
  const form: ServerForm = {
    preset: preset.id as ServerPresetId,
    name: formName,
    address,
    format,
    headers,
    private: flag,
  };
  const problem = serverFormProblem(form);
  if (problem !== null) return refusal(problem);
  return { ok: true, form };
}

/** A hosted provider's details from a call: a name with no line break, and a vendor the app knows. */
function hostedInputOf(
  input: unknown,
): { ok: true; name: string; vendor: HostedVendor } | { ok: false; reason: string } {
  if (!isRecord(input) || input['kind'] !== 'hosted') return refusal(MODEL_REASONS.invalid);
  const name = typeof input['name'] === 'string' ? cleanFormName(input['name']) : null;
  if (name === null) return refusal(MODEL_REASONS.name);
  const vendor = input['vendor'];
  if (typeof vendor !== 'string' || !VENDOR_ORDER.includes(vendor as HostedVendor)) {
    return refusal(MODEL_REASONS.vendor);
  }
  return { ok: true, name, vendor: vendor as HostedVendor };
}

/**
 * The listing of a request: the models of a server, or of a hosted vendor at its official address (D65). The provider is
 * built here with the key in memory; a failure gives its fixed text only.
 */
async function listingOf(
  request: unknown,
  key: string | undefined,
  deps: Pick<ModelsCallsDeps, 'createProvider' | 'listModels' | 'fetch'>,
): Promise<TestAnswer> {
  const fail = (reason: string): TestAnswer => ({ ok: false, reason });
  const build = deps.createProvider ?? createProvider;
  const list = deps.listModels ?? listServerModels;
  const fetchOption = deps.fetch === undefined ? {} : { fetch: deps.fetch };

  let config: ServerConfig;
  if (isRecord(request) && request['kind'] === 'hosted') {
    const vendor = request['vendor'];
    if (typeof vendor !== 'string' || !VENDOR_ORDER.includes(vendor as HostedVendor)) {
      return fail(TEST_TEXTS.invalid);
    }
    if (key === undefined) return fail(HOSTED_KEY_REASON);
    const official = HOSTED_VENDORS[vendor as HostedVendor];
    config = { preset: 'other', format: official.format, baseURL: official.address };
  } else {
    const parsed = serverFormOf(request, TEST_NAME);
    if (!parsed.ok) return fail(TEST_TEXTS.invalid);
    const address = effectiveAddress(parsed.form);
    if (address === null) return fail(TEST_TEXTS.invalid);
    config = {
      preset: parsed.form.preset,
      format: parsed.form.format,
      baseURL: address,
      headers: headersRecordOf(parsed.form.headers),
    };
  }

  const built = build(config, key ?? null, { maxRetries: 0, ...fetchOption });
  if (!built.ok) return fail(TEST_TEXTS.invalid);
  const listing = await list(built.provider, { timeoutMs: TEST_TIMEOUT_MS });
  if (!listing.ok) return fail(TEST_TEXTS[testFailureOf(listing.failure)]);
  return { ok: true, models: listing.models };
}

/** The context window a listing gives a model, or null when the listing does not give one (D66). */
function windowIn(models: readonly ModelInfo[], model: string): number | null {
  return models.find((listed) => listed.id === model)?.contextWindow ?? null;
}

export function createModelsCalls(deps: ModelsCallsDeps): ModelsCalls {
  const { isTrustedSender, store, push } = deps;
  const untrusted = (sender: HumanActionSender): void => {
    if (!isTrustedSender(sender)) throw new Error(MODELS_UNTRUSTED_REASON);
  };

  /** The saved provider with this id, or null when the id is not a string or no provider has it. */
  const savedOf = (providerId: unknown): { id: string; provider: ModelProvider } | null => {
    if (typeof providerId !== 'string') return null;
    const provider = store.get(providerId);
    return provider === null ? null : { id: providerId, provider };
  };

  /** The saved provider built in memory with its stored key, or null when the factory refuses it (D66). */
  const buildStored = (provider: ModelProvider, providerId: string): Provider | null => {
    const build = deps.createProvider ?? createProvider;
    const fetchOption = deps.fetch === undefined ? {} : { fetch: deps.fetch };
    const key = deps.storedKey?.(providerId) ?? null;
    const built = build(configOfStored(provider), key, { maxRetries: 0, ...fetchOption });
    return built.ok ? built.provider : null;
  };

  return {
    async overview(sender) {
      untrusted(sender);
      return snapshotOf(store, deps.health?.offline() ?? []);
    },

    async testConnection(sender, request, key) {
      untrusted(sender);
      try {
        const given = keyOf(key);
        if (given === null) return { ok: false, reason: TEST_TEXTS.invalid };
        return await listingOf(request, given, deps);
      } catch {
        return { ok: false, reason: TEST_TEXTS.failed };
      }
    },

    async addServer(sender, request, key, check) {
      untrusted(sender);
      try {
        const parsed = serverFormOf(request);
        if (!parsed.ok) return refusal(parsed.reason);
        const given = keyOf(key);
        if (given === null) return refusal(MODEL_REASONS.key);
        const added = await store.add(serverRequestOf(parsed.form), given);
        if (!added.ok) return refusal(added.reason);
        // The check is recorded only with the save. A refused check leaves the server saved without one.
        if (check !== undefined) await store.recordCheck(added.provider.id, check);
        return { ok: true, id: added.provider.id };
      } catch {
        return refusal(MODEL_REASONS.failed);
      }
    },

    async addHosted(sender, request, key, check) {
      untrusted(sender);
      try {
        const parsed = hostedInputOf(request);
        if (!parsed.ok) return refusal(parsed.reason);
        const given = keyOf(key);
        if (given === null) return refusal(MODEL_REASONS.key);
        if (given === undefined) return refusal(HOSTED_KEY_REASON);
        const added = await store.add(
          { kind: 'hosted', name: parsed.name, vendor: parsed.vendor },
          given,
        );
        if (!added.ok) return refusal(added.reason);
        if (check !== undefined) await store.recordCheck(added.provider.id, check);
        return { ok: true };
      } catch {
        return refusal(MODEL_REASONS.failed);
      }
    },

    async listModels(sender, providerId) {
      untrusted(sender);
      try {
        const saved = savedOf(providerId);
        if (saved === null) return { ok: false, reason: MODEL_REASONS.noProvider };
        const built = buildStored(saved.provider, saved.id);
        if (built === null) return { ok: false, reason: TEST_TEXTS.invalid };
        const listing = await (deps.listModels ?? listServerModels)(built, {
          timeoutMs: TEST_TIMEOUT_MS,
        });
        if (!listing.ok) return { ok: false, reason: TEST_TEXTS[testFailureOf(listing.failure)] };
        // A listing that works shows the provider is reachable: the offline record clears it (G4).
        deps.health?.clear(saved.id);
        return { ok: true, latencyMs: listing.latencyMs, models: listing.models };
      } catch {
        return { ok: false, reason: TEST_TEXTS.failed };
      }
    },

    async probe(sender, providerId, modelId) {
      untrusted(sender);
      try {
        const saved = savedOf(providerId);
        if (saved === null) return { ok: false, reason: MODEL_REASONS.noProvider };
        if (typeof modelId !== 'string' || modelId === '' || modelId !== modelId.trim()) {
          return { ok: false, reason: PROBE_TEXTS.invalid };
        }
        const built = buildStored(saved.provider, saved.id);
        if (built === null) return { ok: false, reason: TEST_TEXTS.invalid };
        // The context window comes from this provider's own listing of the model (D66); an unknown one reads as null.
        const listing = await (deps.listModels ?? listServerModels)(built, {
          timeoutMs: TEST_TIMEOUT_MS,
        });
        if (!listing.ok) return { ok: false, reason: TEST_TEXTS[testFailureOf(listing.failure)] };
        deps.health?.clear(saved.id);
        const probed = await (deps.runProbes ?? probeModel)(
          built,
          modelId,
          windowIn(listing.models, modelId),
          { runs: PROBE_RUNS },
        );
        const summary: ModelProbeSummary = {
          model: modelId,
          at: new Date().toISOString(),
          chat: probed.chat.status,
          toolUse: probed.toolUse.status,
          editRun: probed.editRun.status,
          contextWindow: probed.contextWindow,
          tokensPerSecond: probed.tokensPerSecond,
        };
        const recorded = await store.recordProbe(saved.id, summary);
        if (!recorded.ok) return { ok: false, reason: recorded.reason };
        return { ok: true, summary };
      } catch {
        return { ok: false, reason: PROBE_TEXTS.failed };
      }
    },

    async assign(sender, changes) {
      untrusted(sender);
      try {
        if (!Array.isArray(changes)) return refusal(MODEL_REASONS.invalid);
        // The changes are applied in order; the first refusal stops them, and the ones before it stay.
        for (const change of changes) {
          if (!isRecord(change)) return refusal(MODEL_REASONS.invalid);
          const applied = await store.setAssignment(
            change['job'],
            change['slot'],
            change['ref'] ?? null,
          );
          if (!applied.ok) return refusal(applied.reason);
        }
        return { ok: true };
      } catch {
        return refusal(MODEL_REASONS.failed);
      }
    },

    async remove(sender, id) {
      untrusted(sender);
      try {
        if (typeof id !== 'string') return refusal(MODEL_REASONS.noProvider);
        const removed = await store.remove(id);
        return removed.ok ? { ok: true } : refusal(removed.reason);
      } catch {
        return refusal(MODEL_REASONS.failed);
      }
    },

    changed() {
      try {
        push(snapshotOf(store, deps.health?.offline() ?? []));
      } catch {
        // A window that cannot take the push does not undo the write.
      }
    },
  };
}
