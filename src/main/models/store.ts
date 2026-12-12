// The models store (p8-providers-overview, D64): the providers the app connects to (hosted vendors and self-hosted
// servers), their last checks, and which model each job uses with its backup. It is one JSON file in app data,
// `models.json`, saved whole through the one atomic writer after each write, as the saved SSH servers are (D48). The
// file is `{ "version": 1, "providers": [...], "assignments": {...} }`. No key is ever in that file: a provider's key is
// in the secret store under `provider-<id>`, and `hasKey` records whether one is stored.
//
// A file that cannot be read, is not JSON, has another version or holds an invalid provider or assignment is renamed
// aside (`models.json.corrupt-<timestamp>`) with one log line that gives a reason code only, and the store starts
// empty. A missing file is an empty store with no log line. Refusals are one fixed text each and never echo the input.
// Writes run one at a time; a failed save leaves the store and the secret store as they were. The store calls
// `onChange` after each successful write. Main only; the store reads and writes through the local environment's files
// part (D41), so it does not import node:fs.

import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { addressProblem } from '../../agent/provider/address';
import { validateHeaders } from '../../agent/provider/headers';
import { JOB_IDS, type JobId } from '../../shared/agent-protocol';
import {
  type Assignments,
  type HostedVendor,
  type JobSlot,
  type ModelInfo,
  type ModelProbeSummary,
  type ModelProvider,
  type ModelRef,
  type ProbeStatus,
  type ProviderCheck,
} from '../../shared/models-overview';
import { getServerPreset, type ServerPresetId, type WireFormat } from '../../shared/server-presets';
import { hasLineBreak } from '../../shared/project-rules';
import { localEnvironment } from '../env';
import type { Logger } from '../log';
import { MAX_SECRET_VALUE_LENGTH, type SecretStore } from '../secrets/store';
import { writeFileAtomic } from '../tools/atomic-write';

/** The file name of the models store, in app data. */
export const MODELS_FILE_NAME = 'models.json';

/** The longest provider name, in characters. */
export const MAX_PROVIDER_NAME_LENGTH = 100;

/** The longest address, in characters. */
const MAX_ADDRESS_LENGTH = 2048;

/** The longest model id, in characters. */
const MAX_MODEL_ID_LENGTH = 200;

/** The largest context window a model may report, in tokens. */
const MAX_CONTEXT_WINDOW = 100_000_000;

const FILE_VERSION = 1;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VENDORS: readonly HostedVendor[] = ['anthropic', 'openai'];

/** The secret store name of a provider's key (D64). */
export function providerSecretName(id: string): string {
  return `provider-${id}`;
}

/** The fixed refusal texts. None echoes a value from the input. */
export const MODEL_REASONS = {
  noProvider: 'no provider with this id',
  invalid: 'the provider details are not valid',
  name: 'the name must be 1 to 100 characters with no line break',
  vendor: 'the vendor must be Anthropic or OpenAI',
  preset: 'the server type is not one of the server presets',
  format: 'the format is not one the server offers',
  address:
    'the address must be an http or https address with no user name or password, or the preset default',
  headers: 'the headers are not valid for a server',
  flag: 'the private setting must be yes or no',
  kind: 'a provider cannot change between hosted and self-hosted',
  key: 'the key is not valid',
  keyAndClear: 'a new key and clearing the key cannot be given together',
  keySave: 'the key could not be saved, so nothing changed',
  check: 'the check is not valid',
  probe: 'the test result is not valid',
  untested: 'this model has not been tested yet: test it before it writes or reviews code',
  noToolUse: "this model did not pass Use tools, so it can't write or review code",
  job: 'the job is not one of the four jobs',
  slot: 'the slot must be model or backup',
  reference: 'the model is not valid',
  unknownProvider: 'the model names a provider that is not saved',
  save: 'the models could not be saved, so nothing changed',
  failed: 'the action failed',
} as const;

/** A refusal: the fixed reason, and nothing changed. */
export interface ModelRefusal {
  ok: false;
  reason: string;
}

export type ProviderResult = { ok: true; provider: ModelProvider } | ModelRefusal;

export type AssignmentResult = { ok: true } | ModelRefusal;

export interface ModelStoreOptions {
  /** The file, for example `<userData>/models.json`. */
  filePath: string;
  /** The secret store that holds each provider's key. */
  secrets: SecretStore;
  logger: Logger;
  /** Called after each successful write, never after a refused or failed one. A throw from it is caught. */
  onChange?: () => void;
  /**
   * Called with the provider's id after an edit or a removal of it was written, before onChange (p8-backup-switch-over, G4):
   * the offline record clears the provider. A throw from it is caught.
   */
  onProviderEdited?: (id: string) => void;
}

export interface ModelStore {
  /** Reads the file once. Called at start; a bad file is set aside and the store starts empty. */
  load(): Promise<void>;
  /** The providers, in the order they were added. */
  list(): ModelProvider[];
  /** The provider with this id, or null. */
  get(id: string): ModelProvider | null;
  /** Every job's slot, with a missing job reading as both null. */
  assignments(): Assignments;
  /** Adds a provider. `key` is saved to the secret store, never to the file. An empty key is no key. */
  add(input: unknown, key?: string): Promise<ProviderResult>;
  /**
   * Changes some fields. An empty key keeps the stored one; `clearKey: true` drops it. A hosted provider's kind never
   * changes, and its format follows its vendor.
   */
  update(id: string, changes: unknown, key?: string): Promise<ProviderResult>;
  /** Drops the provider, its key, and every assignment slot that names it (set to null). */
  remove(id: string): Promise<ProviderResult>;
  /** Records a check of the provider: its time, its result and the models it listed. */
  recordCheck(id: string, check: unknown): Promise<ProviderResult>;
  /**
   * Records the summary of one tested model (D66), replacing any earlier one for that model. The provider's other
   * fields are not touched. Refused with a fixed reason for an unknown provider or an invalid summary.
   */
  recordProbe(id: string, summary: unknown): Promise<ProviderResult>;
  /** Sets one job's model or backup to a reference to a saved provider, or to null. */
  setAssignment(job: unknown, slot: unknown, ref: unknown): Promise<AssignmentResult>;
}

type Check<T> = { ok: true; value: T } | { ok: false; reason: string };

function ok<T>(value: T): Check<T> {
  return { ok: true, value };
}

function fail<T = never>(reason: string): Check<T> {
  return { ok: false, reason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNotFound(error: unknown): boolean {
  return isRecord(error) && error['code'] === 'ENOENT';
}

/** True when every key of the value is one of the allowed keys. */
function onlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function refuse(reason: string): ModelRefusal {
  return { ok: false, reason };
}

/** The trimmed provider name when it is 1 to 100 characters with no line break; otherwise null. */
function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const length = Array.from(trimmed).length;
  if (length < 1 || length > MAX_PROVIDER_NAME_LENGTH || hasLineBreak(trimmed)) return null;
  return trimmed;
}

/** A model id: trimmed, 1 to 200 characters, no line break. Otherwise null. */
function cleanModelId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_MODEL_ID_LENGTH || hasLineBreak(trimmed)) {
    return null;
  }
  return trimmed;
}

/** A model reference: exactly `provider` and `model`, both non-empty strings. Null when it is not one. */
function cleanRef(value: unknown): ModelRef | null {
  if (!isRecord(value) || !onlyKeys(value, ['provider', 'model'])) return null;
  const provider = value['provider'];
  const model = cleanModelId(value['model']);
  if (typeof provider !== 'string' || provider === '' || model === null) return null;
  return { provider, model };
}

/** The fields of a provider the store keeps, before its id, key flag and last check. */
type ProviderFields =
  | { kind: 'hosted'; name: string; vendor: HostedVendor; format: WireFormat }
  | {
      kind: 'server';
      name: string;
      preset: ServerPresetId;
      address: string;
      format: WireFormat;
      headers: Record<string, string>;
      private: boolean;
    };

/**
 * The fields of a provider from its input, each checked. A hosted provider's format is its vendor's. A server's
 * format defaults to the preset's first; its address defaults to the preset's, when it has one; its headers and
 * private flag default to none and no.
 */
function fieldsOf(input: Record<string, unknown>): Check<ProviderFields> {
  const name = cleanName(input['name']);
  if (name === null) return fail(MODEL_REASONS.name);

  if (input['kind'] === 'hosted') {
    const vendor = input['vendor'];
    if (typeof vendor !== 'string' || !VENDORS.includes(vendor as HostedVendor)) {
      return fail(MODEL_REASONS.vendor);
    }
    return ok({
      kind: 'hosted',
      name,
      vendor: vendor as HostedVendor,
      format: vendor as WireFormat,
    });
  }
  if (input['kind'] !== 'server') return fail(MODEL_REASONS.invalid);

  const presetId = input['preset'];
  const preset = typeof presetId === 'string' ? getServerPreset(presetId) : undefined;
  if (preset === undefined) return fail(MODEL_REASONS.preset);

  const requested = input['format'];
  let format: WireFormat;
  if (requested === undefined || requested === '') {
    format = preset.formats[0];
  } else if (
    typeof requested === 'string' &&
    preset.formats.some((offered) => offered === requested)
  ) {
    format = requested as WireFormat;
  } else {
    return fail(MODEL_REASONS.format);
  }

  const given = input['address'];
  if (given !== undefined && typeof given !== 'string') return fail(MODEL_REASONS.address);
  const typed = typeof given === 'string' ? given.trim() : '';
  if (typed.length > MAX_ADDRESS_LENGTH) return fail(MODEL_REASONS.address);
  const address = typed === '' ? preset.defaultBaseURL : typed;
  if (address === null || addressProblem(address) !== null) return fail(MODEL_REASONS.address);

  const headersInput = input['headers'];
  if (headersInput !== undefined && !isRecord(headersInput)) return fail(MODEL_REASONS.headers);
  const headers = validateHeaders((headersInput ?? {}) as Record<string, string>);
  if (!headers.ok) return fail(MODEL_REASONS.headers);

  const flag = input['private'];
  if (flag !== undefined && typeof flag !== 'boolean') return fail(MODEL_REASONS.flag);

  return ok({
    kind: 'server',
    name,
    preset: preset.id,
    address,
    format,
    headers: headers.headers,
    private: flag === true,
  });
}

/** The fields the add input may carry, by kind. */
const ADD_KEYS = {
  hosted: ['kind', 'name', 'vendor'],
  server: ['kind', 'name', 'preset', 'address', 'format', 'headers', 'private'],
} as const;

/** The fields an update may change, by kind. `clearKey` drops the stored key. */
const UPDATE_KEYS = {
  hosted: ['name', 'vendor', 'clearKey'],
  server: ['name', 'preset', 'address', 'format', 'headers', 'private', 'clearKey'],
} as const;

/** A check's time: a string that parses as a date, and short. */
function cleanAt(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return null;
  return Number.isNaN(Date.parse(value)) ? null : value;
}

/**
 * A provider's last check from its input, or null when it is not one. `models` must be empty when `ok` is false, and
 * a context window is null or a whole number of tokens.
 */
function checkFieldsOf(value: unknown): ProviderCheck | null {
  if (!isRecord(value) || !onlyKeys(value, ['at', 'ok', 'models'])) return null;
  const at = cleanAt(value['at']);
  const isOk = value['ok'];
  const list = value['models'];
  if (at === null || typeof isOk !== 'boolean' || !Array.isArray(list)) return null;
  if (!isOk && list.length > 0) return null;
  const models: ModelInfo[] = [];
  for (const item of list) {
    if (!isRecord(item) || !onlyKeys(item, ['id', 'contextWindow'])) return null;
    const id = cleanModelId(item['id']);
    const window = item['contextWindow'];
    const windowOk =
      window === null ||
      (typeof window === 'number' &&
        Number.isInteger(window) &&
        window >= 1 &&
        window <= MAX_CONTEXT_WINDOW);
    if (id === null || !windowOk) return null;
    models.push({ id, contextWindow: window as number | null });
  }
  return { at, ok: isOk, models: isOk ? models : [] };
}

/** The one fixed set of probe statuses (D66). */
const PROBE_STATUSES: readonly string[] = ['passed', 'unreliable', 'failed'];
/**
 * The largest speed a summary may hold, in tokens per second. It only bounds garbage: a fast local server over a very short
 * stream can show a large figure, so the bound is far above any real stream.
 */
const MAX_TOKENS_PER_SECOND = 1_000_000_000;
const PROBE_KEYS = [
  'model',
  'at',
  'chat',
  'toolUse',
  'editRun',
  'contextWindow',
  'tokensPerSecond',
] as const;

function isProbeStatus(value: unknown): value is ProbeStatus {
  return typeof value === 'string' && PROBE_STATUSES.includes(value);
}

/**
 * A model's test summary from its input, or null when any field fails its check (D66). The fields are the summary's
 * only: a text from a server or any other key makes it invalid.
 */
function probeSummaryOf(value: unknown): ModelProbeSummary | null {
  if (!isRecord(value) || !onlyKeys(value, PROBE_KEYS)) return null;
  const model = cleanModelId(value['model']);
  const at = cleanAt(value['at']);
  const chat = value['chat'];
  const toolUse = value['toolUse'];
  const editRun = value['editRun'];
  if (model === null || at === null) return null;
  if (!isProbeStatus(chat) || !isProbeStatus(toolUse) || !isProbeStatus(editRun)) return null;
  const window = value['contextWindow'];
  const windowOk =
    window === null ||
    (typeof window === 'number' &&
      Number.isInteger(window) &&
      window >= 1 &&
      window <= MAX_CONTEXT_WINDOW);
  const speed = value['tokensPerSecond'];
  const speedOk =
    speed === null ||
    (typeof speed === 'number' &&
      Number.isFinite(speed) &&
      speed >= 0 &&
      speed <= MAX_TOKENS_PER_SECOND);
  if (!windowOk || !speedOk) return null;
  return {
    model,
    at,
    chat,
    toolUse,
    editRun,
    contextWindow: window as number | null,
    tokensPerSecond: speed as number | null,
  };
}

/**
 * A provider's stored summaries, or null when one fails its check or two name the same model. A file from before D66
 * has no `probes` field, which reads as no summaries (the caller handles that), so it is never set aside for it.
 */
function storedProbes(values: unknown[]): ModelProbeSummary[] | null {
  const out: ModelProbeSummary[] = [];
  for (const value of values) {
    const summary = probeSummaryOf(value);
    if (summary === null || out.some((other) => other.model === summary.model)) return null;
    out.push(summary);
  }
  return out;
}

/** A provider read from the file, or null when any part fails its check. */
function storedProvider(value: unknown): ModelProvider | null {
  if (!isRecord(value)) return null;
  const id = value['id'];
  if (typeof id !== 'string' || !UUID_PATTERN.test(id)) return null;
  const fields = fieldsOf(value);
  if (!fields.ok) return null;
  const f = fields.value;
  // The stored name, format and address are the ones the store wrote; a stored value that differs is not valid.
  if (value['name'] !== f.name || value['format'] !== f.format) return null;
  if (f.kind === 'server' && value['address'] !== f.address) return null;
  const hasKey = value['hasKey'];
  if (typeof hasKey !== 'boolean') return null;
  const lastCheck = value['lastCheck'];
  let check: ProviderCheck | null = null;
  if (lastCheck !== null) {
    check = checkFieldsOf(lastCheck);
    if (check === null) return null;
  }
  // A row 2 file has no `probes` field: it reads as no summaries (D66).
  let probes: ModelProbeSummary[] = [];
  if (value['probes'] !== undefined) {
    const list = value['probes'];
    const checked = Array.isArray(list) ? storedProbes(list) : null;
    if (checked === null) return null;
    probes = checked;
  }
  const base = { id, name: f.name, format: f.format, hasKey, lastCheck: check, probes };
  if (f.kind === 'hosted') return { kind: 'hosted', vendor: f.vendor, ...base };
  return {
    kind: 'server',
    preset: f.preset,
    address: f.address,
    headers: f.headers,
    private: f.private,
    ...base,
  };
}

/** The stored providers, or null when one fails a check or two share an id. */
function storedProviders(values: unknown[]): ModelProvider[] | null {
  const out: ModelProvider[] = [];
  for (const value of values) {
    const provider = storedProvider(value);
    if (provider === null || out.some((other) => other.id === provider.id)) return null;
    out.push(provider);
  }
  return out;
}

/** The slot of one job read from the file, or null when it is not a valid slot. */
function storedSlot(value: unknown): JobSlot | null {
  if (!isRecord(value) || !onlyKeys(value, ['model', 'backup'])) return null;
  const readRef = (ref: unknown): ModelRef | null | undefined => {
    if (ref === null) return null;
    const parsed = cleanRef(ref);
    return parsed ?? undefined;
  };
  const model = readRef(value['model']);
  const backup = readRef(value['backup']);
  if (model === undefined || backup === undefined) return null;
  return { model, backup };
}

/** Every job's slot from the file. A missing job reads as both null; an unknown job or a bad slot is invalid. */
function storedAssignments(value: unknown): Assignments | null {
  if (value === undefined) return emptyAssignments();
  if (!isRecord(value)) return null;
  if (!Object.keys(value).every((key) => (JOB_IDS as readonly string[]).includes(key))) return null;
  const out = emptyAssignments();
  for (const job of JOB_IDS) {
    if (value[job] === undefined) continue;
    const slot = storedSlot(value[job]);
    if (slot === null) return null;
    out[job] = slot;
  }
  return out;
}

function emptyAssignments(): Assignments {
  const none: JobSlot = { model: null, backup: null };
  return { planner: { ...none }, writer: { ...none }, reviewer: { ...none }, reader: { ...none } };
}

/** A copy a caller can keep without changing the store. */
function copyOfProvider(provider: ModelProvider): ModelProvider {
  const lastCheck =
    provider.lastCheck === null
      ? null
      : {
          ...provider.lastCheck,
          models: provider.lastCheck.models.map((model) => ({ ...model })),
        };
  const probes = provider.probes.map((probe) => ({ ...probe }));
  if (provider.kind === 'hosted') return { ...provider, lastCheck, probes };
  return { ...provider, headers: { ...provider.headers }, lastCheck, probes };
}

function copyOfAssignments(assignments: Assignments): Assignments {
  const copyRef = (ref: ModelRef | null): ModelRef | null => (ref === null ? null : { ...ref });
  const copyOf = (slot: JobSlot): JobSlot => ({
    model: copyRef(slot.model),
    backup: copyRef(slot.backup),
  });
  return {
    planner: copyOf(assignments.planner),
    writer: copyOf(assignments.writer),
    reviewer: copyOf(assignments.reviewer),
    reader: copyOf(assignments.reader),
  };
}

/** A key from a call: undefined or empty is no key; a non-empty string within the limit is the key; else null. */
function keyGiven(key: unknown): string | null | undefined {
  if (key === undefined || key === '') return undefined;
  if (typeof key !== 'string' || key.length > MAX_SECRET_VALUE_LENGTH) return null;
  return key;
}

export function createModelStore(options: ModelStoreOptions): ModelStore {
  const { filePath, secrets, logger } = options;
  let providers: ModelProvider[] = [];
  let slots: Assignments = emptyAssignments();

  // One write at a time, so each write starts from the state the last one left.
  let queue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  /** Saves the whole store. True only when the file was written. */
  async function persist(next: ModelProvider[], nextSlots: Assignments): Promise<boolean> {
    try {
      const files = localEnvironment().files;
      await files.mkdir(dirname(filePath), { recursive: true });
      const text = `${JSON.stringify(
        { version: FILE_VERSION, providers: next, assignments: nextSlots },
        null,
        2,
      )}\n`;
      const written = await writeFileAtomic(files, filePath, Buffer.from(text, 'utf8'));
      return written.ok;
    } catch {
      return false;
    }
  }

  /** Tells the owner of a successful write. A throw from the listener is not the write's failure. */
  function changed(): void {
    try {
      options.onChange?.();
    } catch {
      // The listener failing does not undo the write.
    }
  }

  /** Tells the owner that a provider was edited or removed. A throw from the listener is not the write's failure. */
  function edited(id: string): void {
    try {
      options.onProviderEdited?.(id);
    } catch {
      // The listener failing does not undo the write.
    }
  }

  /** Renames a bad file aside and starts empty. The log line gives a reason code only. */
  async function setAside(reason: string): Promise<void> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = `${filePath}.corrupt-${stamp}`;
    providers = [];
    slots = emptyAssignments();
    try {
      await localEnvironment().files.rename(filePath, target);
      logger.error(
        `models store: ${MODELS_FILE_NAME} is not valid (reason: ${reason}); it was set aside and the store starts empty`,
      );
    } catch {
      logger.error(
        `models store: ${MODELS_FILE_NAME} is not valid (reason: ${reason}); setting it aside failed, so the store starts empty and the next save replaces it`,
      );
    }
  }

  async function loadOnce(): Promise<void> {
    let text: string;
    try {
      text = (await localEnvironment().files.readFile(filePath)).toString('utf8');
    } catch (error) {
      if (isNotFound(error)) {
        providers = [];
        slots = emptyAssignments();
        return;
      }
      await setAside('unreadable');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      await setAside('not-json');
      return;
    }
    if (!isRecord(parsed)) {
      await setAside('invalid-file');
      return;
    }
    if (parsed['version'] !== FILE_VERSION) {
      await setAside('version');
      return;
    }
    const list = parsed['providers'];
    const checked = Array.isArray(list) ? storedProviders(list) : null;
    if (checked === null) {
      await setAside('invalid-provider');
      return;
    }
    const assigned = storedAssignments(parsed['assignments']);
    if (assigned === null) {
      await setAside('invalid-assignment');
      return;
    }
    providers = checked;
    slots = assigned;
  }

  /** The secret's current value: a string, null for no entry, or undefined when it cannot be read. */
  function readSecret(name: string): string | null | undefined {
    try {
      return secrets.read(name);
    } catch {
      return undefined;
    }
  }

  /** Saves one secret. False when the store refuses or fails; nothing is written then. */
  function saveSecret(name: string, value: string): boolean {
    try {
      secrets.save(name, value);
      return true;
    } catch {
      return false;
    }
  }

  /** Puts a secret back to what it was: its old value, or no entry. Never throws. */
  function restoreSecret(name: string, previous: string | null): void {
    try {
      if (previous === null) secrets.delete(name);
      else secrets.save(name, previous);
    } catch {
      // The entry keeps its new value; the next change of this provider replaces it.
    }
  }

  /** Removes one secret entry, quietly. */
  function deleteSecret(name: string): void {
    try {
      secrets.delete(name);
    } catch {
      // Nothing to report beyond the write the caller already made.
    }
  }

  function indexOf(id: string): number {
    return providers.findIndex((provider) => provider.id === id);
  }

  return {
    load: () =>
      enqueue(async () => {
        await loadOnce();
      }),

    list: () => providers.map(copyOfProvider),

    get: (id) => {
      const provider = providers.find((candidate) => candidate.id === id);
      return provider === undefined ? null : copyOfProvider(provider);
    },

    assignments: () => copyOfAssignments(slots),

    add: (input, key) =>
      enqueue(async (): Promise<ProviderResult> => {
        try {
          if (!isRecord(input)) return refuse(MODEL_REASONS.invalid);
          const kind = input['kind'];
          if (kind !== 'hosted' && kind !== 'server') return refuse(MODEL_REASONS.invalid);
          if (!onlyKeys(input, ADD_KEYS[kind])) return refuse(MODEL_REASONS.invalid);
          const fields = fieldsOf(input);
          if (!fields.ok) return refuse(fields.reason);
          const given = keyGiven(key);
          if (given === null) return refuse(MODEL_REASONS.key);

          const id = randomUUID();
          const name = providerSecretName(id);
          if (given !== undefined && !saveSecret(name, given)) return refuse(MODEL_REASONS.keySave);
          const base = {
            id,
            name: fields.value.name,
            format: fields.value.format,
            hasKey: given !== undefined,
            lastCheck: null,
            probes: [],
          };
          const provider: ModelProvider =
            fields.value.kind === 'hosted'
              ? { kind: 'hosted', vendor: fields.value.vendor, ...base }
              : {
                  kind: 'server',
                  preset: fields.value.preset,
                  address: fields.value.address,
                  headers: fields.value.headers,
                  private: fields.value.private,
                  ...base,
                };
          const next = [...providers, provider];
          if (!(await persist(next, slots))) {
            if (given !== undefined) deleteSecret(name);
            return refuse(MODEL_REASONS.save);
          }
          providers = next;
          changed();
          return { ok: true, provider: copyOfProvider(provider) };
        } catch {
          return refuse(MODEL_REASONS.failed);
        }
      }),

    update: (id, changes, key) =>
      enqueue(async (): Promise<ProviderResult> => {
        try {
          const index = indexOf(id);
          const current = providers[index];
          if (index < 0 || current === undefined) return refuse(MODEL_REASONS.noProvider);
          if (!isRecord(changes)) return refuse(MODEL_REASONS.invalid);
          if (changes['kind'] !== undefined) return refuse(MODEL_REASONS.kind);
          const allowed = current.kind === 'hosted' ? UPDATE_KEYS.hosted : UPDATE_KEYS.server;
          if (!onlyKeys(changes, allowed)) return refuse(MODEL_REASONS.invalid);
          const clear = changes['clearKey'];
          if (clear !== undefined && typeof clear !== 'boolean')
            return refuse(MODEL_REASONS.invalid);
          const given = keyGiven(key);
          if (given === null) return refuse(MODEL_REASONS.key);
          if (clear === true && given !== undefined) return refuse(MODEL_REASONS.keyAndClear);

          // The stored fields, with the changes laid over them, are checked as a new provider would be.
          const stored: Record<string, unknown> =
            current.kind === 'hosted'
              ? { kind: 'hosted', name: current.name, vendor: current.vendor }
              : {
                  kind: 'server',
                  name: current.name,
                  preset: current.preset,
                  address: current.address,
                  format: current.format,
                  headers: current.headers,
                  private: current.private,
                };
          const fieldChanges: Record<string, unknown> = {};
          for (const [field, value] of Object.entries(changes)) {
            if (field !== 'clearKey') fieldChanges[field] = value;
          }
          const fields = fieldsOf({ ...stored, ...fieldChanges });
          if (!fields.ok) return refuse(fields.reason);

          const name = providerSecretName(id);
          const hasKey = clear === true ? false : given !== undefined ? true : current.hasKey;
          let previous: string | null | undefined;
          if (given !== undefined || clear === true) {
            previous = readSecret(name);
            if (previous === undefined) return refuse(MODEL_REASONS.keySave);
            if (given !== undefined) {
              if (!saveSecret(name, given)) return refuse(MODEL_REASONS.keySave);
            } else {
              deleteSecret(name);
            }
          }
          // A server's last check describes its address, preset and format (D65). When one of them changes, the check
          // is stale and is cleared. A change of the name or the private flag keeps it. The model test summaries (D66)
          // describe the same server, so they clear with the check.
          const reached =
            current.kind === 'server' &&
            fields.value.kind === 'server' &&
            fields.value.address === current.address &&
            fields.value.preset === current.preset &&
            fields.value.format === current.format;
          const stale = current.kind === 'server' && !reached;
          const base = {
            id,
            name: fields.value.name,
            format: fields.value.format,
            hasKey,
            lastCheck: stale ? null : current.lastCheck,
            probes: stale ? [] : current.probes,
          };
          const updated: ModelProvider =
            fields.value.kind === 'hosted'
              ? { kind: 'hosted', vendor: fields.value.vendor, ...base }
              : {
                  kind: 'server',
                  preset: fields.value.preset,
                  address: fields.value.address,
                  headers: fields.value.headers,
                  private: fields.value.private,
                  ...base,
                };
          const next = providers.map((provider, at) => (at === index ? updated : provider));
          if (!(await persist(next, slots))) {
            if (previous !== undefined && (given !== undefined || clear === true)) {
              restoreSecret(name, previous);
            }
            return refuse(MODEL_REASONS.save);
          }
          providers = next;
          edited(id);
          changed();
          return { ok: true, provider: copyOfProvider(updated) };
        } catch {
          return refuse(MODEL_REASONS.failed);
        }
      }),

    remove: (id) =>
      enqueue(async (): Promise<ProviderResult> => {
        try {
          const index = indexOf(id);
          const removed = providers[index];
          if (index < 0 || removed === undefined) return refuse(MODEL_REASONS.noProvider);
          const next = providers.filter((_provider, at) => at !== index);
          const cleared = copyOfAssignments(slots);
          for (const job of JOB_IDS) {
            const slot = cleared[job];
            if (slot.model?.provider === id) slot.model = null;
            if (slot.backup?.provider === id) slot.backup = null;
          }
          if (!(await persist(next, cleared))) return refuse(MODEL_REASONS.save);
          providers = next;
          slots = cleared;
          deleteSecret(providerSecretName(id));
          edited(id);
          changed();
          return { ok: true, provider: copyOfProvider(removed) };
        } catch {
          return refuse(MODEL_REASONS.failed);
        }
      }),

    recordCheck: (id, check) =>
      enqueue(async (): Promise<ProviderResult> => {
        try {
          const index = indexOf(id);
          const current = providers[index];
          if (index < 0 || current === undefined) return refuse(MODEL_REASONS.noProvider);
          const checked = checkFieldsOf(check);
          if (checked === null) return refuse(MODEL_REASONS.check);
          const updated = { ...current, lastCheck: checked } as ModelProvider;
          const next = providers.map((provider, at) => (at === index ? updated : provider));
          if (!(await persist(next, slots))) return refuse(MODEL_REASONS.save);
          providers = next;
          changed();
          return { ok: true, provider: copyOfProvider(updated) };
        } catch {
          return refuse(MODEL_REASONS.failed);
        }
      }),

    recordProbe: (id, summary) =>
      enqueue(async (): Promise<ProviderResult> => {
        try {
          const index = indexOf(id);
          const current = providers[index];
          if (index < 0 || current === undefined) return refuse(MODEL_REASONS.noProvider);
          const probe = probeSummaryOf(summary);
          if (probe === null) return refuse(MODEL_REASONS.probe);
          // A later summary for the same model replaces the earlier one, in its place.
          const probes = current.probes.some((earlier) => earlier.model === probe.model)
            ? current.probes.map((earlier) => (earlier.model === probe.model ? probe : earlier))
            : [...current.probes, probe];
          const updated = { ...current, probes } as ModelProvider;
          const next = providers.map((provider, at) => (at === index ? updated : provider));
          if (!(await persist(next, slots))) return refuse(MODEL_REASONS.save);
          providers = next;
          changed();
          return { ok: true, provider: copyOfProvider(updated) };
        } catch {
          return refuse(MODEL_REASONS.failed);
        }
      }),

    setAssignment: (job, slot, ref) =>
      enqueue(async (): Promise<AssignmentResult> => {
        try {
          if (typeof job !== 'string' || !(JOB_IDS as readonly string[]).includes(job)) {
            return refuse(MODEL_REASONS.job);
          }
          if (slot !== 'model' && slot !== 'backup') return refuse(MODEL_REASONS.slot);
          let chosen: ModelRef | null = null;
          if (ref !== null) {
            const parsed = cleanRef(ref);
            if (parsed === null) return refuse(MODEL_REASONS.reference);
            if (!providers.some((provider) => provider.id === parsed.provider)) {
              return refuse(MODEL_REASONS.unknownProvider);
            }
            chosen = parsed;
          }
          const jobId = job as JobId;
          // The tool-use rule (D66): a writer or reviewer slot needs a model whose stored Use tools result passed.
          // Clearing a slot is always allowed, and the planner and the reader are not limited by it.
          const picked = chosen;
          if (picked !== null && (jobId === 'writer' || jobId === 'reviewer')) {
            const provider = providers.find((candidate) => candidate.id === picked.provider);
            const tested = provider?.probes.find((probe) => probe.model === picked.model);
            if (tested === undefined) return refuse(MODEL_REASONS.untested);
            if (tested.toolUse !== 'passed') return refuse(MODEL_REASONS.noToolUse);
          }
          const next = copyOfAssignments(slots);
          next[jobId][slot] = chosen;
          if (!(await persist(providers, next))) return refuse(MODEL_REASONS.save);
          slots = next;
          changed();
          return { ok: true };
        } catch {
          return refuse(MODEL_REASONS.failed);
        }
      }),
  };
}
