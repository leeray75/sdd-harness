// The models calls in main (p8-providers-overview G3; p8-add-server G2, G5, G7, D65): the read of the overview, the push
// that follows each store write, Test connection, and the saves and the remove of the wizard and the Add provider dialog.
// Main only, and no Electron import: the sender check, the provider factory, the listing and the fetch are passed in. The
// read and each call follow the projects pattern (D46): an untrusted sender rejects with a fixed error, and nothing runs
// for it. The snapshot holds no key, no secret name and no header value: a server carries its header names only (D65).
// Test connection builds the provider here, with the key in memory for the call only, and returns one fixed text per
// failure kind, so no result, refusal or log line holds a key, a header value or an address.

import { listServerModels } from '../../agent/probes/run';
import { createProvider, type ServerConfig } from '../../agent/provider/factory';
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
  ModelProvider,
  ModelsSnapshot,
  ServerSnapshotProvider,
  SnapshotProvider,
} from '../../shared/models-overview';
import { getServerPreset, type ServerPresetId, type WireFormat } from '../../shared/server-presets';
import { MAX_SECRET_VALUE_LENGTH } from '../secrets/store';
import { MODEL_REASONS, type ModelStore } from './store';

/** The reason an untrusted sender is refused. Fixed text. */
export const MODELS_UNTRUSTED_REASON = 'the call did not come from the app window';

/** How long Test connection waits for the server's list, in ms (D65). */
export const TEST_TIMEOUT_MS = 10_000;

/** The name a connection test uses: the test does not save, so the name never reaches a server. */
const TEST_NAME = 'Connection test';

export interface ModelsCallsDeps {
  /** True only for the app's own window and top-level page. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The store the snapshot is read from and the saves are written to. */
  store: Pick<ModelStore, 'list' | 'assignments' | 'add' | 'remove' | 'recordCheck'>;
  /** Sends the snapshot to the main window, when it is open. A throw from it is caught. */
  push: (snapshot: ModelsSnapshot) => void;
  /** The provider factory and the listing. Unset, the app's own are used; a test passes fakes. */
  createProvider?: typeof createProvider;
  listModels?: typeof listServerModels;
  /** The fetch a provider reaches its server with. Unset, the global fetch is used; a test injects a fake. */
  fetch?: typeof globalThis.fetch;
}

export interface ModelsCalls {
  /** The overview: the providers and the assignments. Rejects for a sender that is not the app window. */
  overview(sender: HumanActionSender): Promise<ModelsSnapshot>;
  /** Lists a server's models (or a hosted vendor's) under a timeout. Never saves anything. */
  testConnection(sender: HumanActionSender, request: unknown, key?: unknown): Promise<TestAnswer>;
  /** Saves a self-hosted server, then records its check when one is given. */
  addServer(
    sender: HumanActionSender,
    request: unknown,
    key?: unknown,
    check?: unknown,
  ): Promise<ModelsResult>;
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
    preset: provider.preset,
    address: provider.address,
    private: provider.private,
    headerNames: Object.keys(provider.headers),
  };
  return server;
}

/** The snapshot the call and the push carry: the store's providers as the window may see them, and its assignments. */
export function snapshotOf(store: Pick<ModelStore, 'list' | 'assignments'>): ModelsSnapshot {
  return {
    providers: store.list().map(snapshotProviderOf),
    assignments: store.assignments(),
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

export function createModelsCalls(deps: ModelsCallsDeps): ModelsCalls {
  const { isTrustedSender, store, push } = deps;
  const untrusted = (sender: HumanActionSender): void => {
    if (!isTrustedSender(sender)) throw new Error(MODELS_UNTRUSTED_REASON);
  };

  return {
    async overview(sender) {
      untrusted(sender);
      return snapshotOf(store);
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
        return { ok: true };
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
        push(snapshotOf(store));
      } catch {
        // A window that cannot take the push does not undo the write.
      }
    },
  };
}
