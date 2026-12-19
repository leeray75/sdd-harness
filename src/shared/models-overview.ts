// The models store's shared model and the Models page's derivation (p8-providers-overview, D64). The types the store,
// main and the renderer share, and the pure functions that turn the providers and the job assignments into what the page
// shows: the provider cards and their status, the connected count, the Who does what rows with their labels and warnings,
// and the tools table. Shared by both sides, so it imports only from src/shared/ and no Node, Electron or DOM API (the
// address's host is read with the global URL, which both sides have). Every text is plain language and fixed.

import { JOB_IDS, type JobId } from './agent-protocol';
import { BASE_TOOLS } from './jobs';
import { getServerPreset, type ServerPresetId, type WireFormat } from './server-presets';
import type { ToolName } from './tools';

// ---------------------------------------------------------------------------------------------
// The types the store, main and the renderer share
// ---------------------------------------------------------------------------------------------

/** The hosted vendors the app connects to. A hosted provider's format is its vendor's. */
export type HostedVendor = 'anthropic' | 'openai';

/** One model a provider listed at its last check. `contextWindow` is null when the server did not say. */
export interface ModelInfo {
  id: string;
  contextWindow: number | null;
}

/** The result of one check of a provider. `models` is empty when `ok` is false. */
export interface ProviderCheck {
  at: string;
  ok: boolean;
  models: ModelInfo[];
}

/** The status of one probe (D66), as the probe reports it. */
export type ProbeStatus = 'passed' | 'unreliable' | 'failed';

/**
 * The stored result of testing one model (D66): when it was tested, the three probe statuses, its context window and
 * its speed. It holds no failure list, no text from a server, no key, no address and no header value.
 */
export interface ModelProbeSummary {
  model: string;
  at: string;
  chat: ProbeStatus;
  toolUse: ProbeStatus;
  editRun: ProbeStatus;
  contextWindow: number | null;
  tokensPerSecond: number | null;
}

interface ProviderBase {
  id: string;
  name: string;
  format: WireFormat;
  /** Whether a key is stored for the provider in the secret store. The key itself never crosses here. */
  hasKey: boolean;
  lastCheck: ProviderCheck | null;
  /** One summary per tested model, replaced when the model is tested again (D66). */
  probes: ModelProbeSummary[];
}

/** A hosted provider: a vendor's API. */
export interface HostedProvider extends ProviderBase {
  kind: 'hosted';
  vendor: HostedVendor;
}

/** A self-hosted server: a preset, an address and its extra headers (D27). */
export interface ServerProvider extends ProviderBase {
  kind: 'server';
  preset: ServerPresetId;
  address: string;
  headers: Record<string, string>;
  /** "Self-hosted only" projects may use it (row 4 of the phase). */
  private: boolean;
}

export type ModelProvider = HostedProvider | ServerProvider;

/** A model of a provider: the provider's id and the model's id. */
export interface ModelRef {
  provider: string;
  model: string;
}

/** One job's model and its backup. Either is null when it is not chosen. */
export interface JobSlot {
  model: ModelRef | null;
  backup: ModelRef | null;
}

/** The slot of every job. A job that is missing from the file reads as both null. */
export type Assignments = Record<JobId, JobSlot>;

/**
 * A self-hosted server as the window receives it (D65): its header names only, never a header value. The store keeps the
 * values in app data; they never cross to the window.
 */
export interface ServerSnapshotProvider extends Omit<ServerProvider, 'headers'> {
  headerNames: string[];
}

/** A provider as the window receives it. A hosted provider is the same; a server carries its header names. */
export type SnapshotProvider = HostedProvider | ServerSnapshotProvider;

/**
 * The fields the page's derivations read: the same for a store provider and a snapshot provider, since neither derivation
 * reads a header. A store provider and a snapshot provider both fit it.
 */
export type ProviderSummary = HostedProvider | Omit<ServerProvider, 'headers'>;

/**
 * What the overview call and the change push carry: the providers (with no key, no secret name and no header value) and
 * the job assignments.
 */
export interface ModelsSnapshot {
  providers: SnapshotProvider[];
  assignments: Assignments;
  /**
   * The ids of the providers that are offline now (p8-backup-switch-over, G4, G6): kept in memory by main, set by a job's
   * requests and cleared by a request that works. Unset reads as none. It is not part of the stored file.
   */
  offline?: string[];
}

// ---------------------------------------------------------------------------------------------
// Constants and texts
// ---------------------------------------------------------------------------------------------

/** A reader's model under this many context tokens may not fit a big file (the reader's warning). */
export const READER_CONTEXT_FLOOR = 64000;

/** The fixed note of each job when no warning applies. */
export const JOB_NOTES: Readonly<Record<JobId, string>> = {
  planner: 'Needs long context and tools',
  writer: 'Needs tools to edit and run tests',
  reviewer: 'Needs tools to read code and run tests',
  reader: 'Reads files and tickets for the other jobs',
};

/**
 * The plain note when the reviewer's model is the writer's model (D76). It is not a warning: nothing is blocked. Shown on
 * the Test and assign step's Reviews code card and in Who does what. Shared by both screens, so the text is kept once.
 */
export const SAME_MODEL_NOTE =
  'Same model as Writes code. A different model gives a more independent review.';

/** The job names, in the Who does what table. */
export const JOB_TITLES: Readonly<Record<JobId, string>> = {
  planner: 'Plans and chats',
  writer: 'Writes code',
  reviewer: 'Reviews code',
  reader: 'Reads big files',
};

/** The addresses whose host is this computer. */
const LOCAL_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

// ---------------------------------------------------------------------------------------------
// Provider cards
// ---------------------------------------------------------------------------------------------

/** The status words a card's chip can show. */
export type ProviderStatus = 'connected' | 'online' | 'not reachable' | 'not checked';

/** The chip's tone: green when reachable, red when the check failed, muted with no check. */
export type StatusTone = 'ok' | 'bad' | 'muted';

/**
 * A provider's status: the chip words and their tone. Never colour alone: the words always show. A provider that is offline
 * (p8-backup-switch-over, G6) shows the red "not reachable" chip, whatever its last check says; the stored check is not
 * changed.
 */
export function statusOf(
  provider: ProviderSummary,
  offline: boolean = false,
): { status: ProviderStatus; tone: StatusTone } {
  if (offline) return { status: 'not reachable', tone: 'bad' };
  const check = provider.lastCheck;
  if (check === null) return { status: 'not checked', tone: 'muted' };
  if (!check.ok) return { status: 'not reachable', tone: 'bad' };
  return provider.kind === 'hosted'
    ? { status: 'connected', tone: 'ok' }
    : { status: 'online', tone: 'ok' };
}

/** The number of providers whose last check is ok and that are not offline: the heading's count (G6). */
export function connectedCount(
  providers: readonly ProviderSummary[],
  offline: readonly string[] = [],
): number {
  return providers.filter(
    (provider) => provider.lastCheck?.ok === true && !offline.includes(provider.id),
  ).length;
}

/** "1 model" or "N models". */
export function modelCountText(count: number): string {
  return `${count} ${count === 1 ? 'model' : 'models'}`;
}

/** Whether an address points at this computer. An unparsable address is not local. */
export function isLocalAddress(address: string): boolean {
  try {
    return LOCAL_HOSTS.includes(new URL(address).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** The facts line of a provider: the model count only when there is a check, the key or the server's place. */
export function factsOf(provider: ProviderSummary): string {
  const count =
    provider.lastCheck === null ? null : modelCountText(provider.lastCheck.models.length);
  if (provider.kind === 'hosted') {
    const key = provider.hasKey ? 'API key' : 'no key';
    return count === null ? key : `${count} · ${key}`;
  }
  const preset = getServerPreset(provider.preset)?.label ?? provider.preset;
  const place = isLocalAddress(provider.address) ? 'this computer' : 'self-hosted';
  return count === null ? `${preset} · ${place}` : `${preset} · ${count} · ${place}`;
}

/** One provider card as the page shows it. `address` is set for a server only. */
export interface ProviderCardView {
  id: string;
  name: string;
  status: ProviderStatus;
  tone: StatusTone;
  address: string | null;
  facts: string;
}

/** The cards, in the store's order. */
export function providerCards(
  providers: readonly ProviderSummary[],
  offline: readonly string[] = [],
): ProviderCardView[] {
  return providers.map((provider) => {
    const { status, tone } = statusOf(provider, offline.includes(provider.id));
    return {
      id: provider.id,
      name: provider.name,
      status,
      tone,
      address: provider.kind === 'server' ? provider.address : null,
      facts: factsOf(provider),
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Who does what
// ---------------------------------------------------------------------------------------------

/** The label of a model reference: its model id, plus the provider name for a server (or "removed provider"). */
export function labelOf(ref: ModelRef | null, providers: readonly ProviderSummary[]): string {
  if (ref === null) return 'Not set';
  const provider = providers.find((candidate) => candidate.id === ref.provider);
  if (provider === undefined) return `${ref.model} · removed provider`;
  return provider.kind === 'server' ? `${ref.model} · ${provider.name}` : ref.model;
}

/** Whether two references name the same provider and model. */
function sameRef(a: ModelRef, b: ModelRef): boolean {
  return a.provider === b.provider && a.model === b.model;
}

/** The context window of a reference, from its provider's last check; null when it is not known. */
function contextWindowOf(ref: ModelRef, providers: readonly ProviderSummary[]): number | null {
  const provider = providers.find((candidate) => candidate.id === ref.provider);
  const listed = provider?.lastCheck?.models.find((model) => model.id === ref.model);
  return listed?.contextWindow ?? null;
}

/**
 * The first warning that applies to a job's slot, in the design's order, or null. Each text is fixed.
 * The reader's warning reads the window from the provider's last check; an unknown window does not warn.
 */
export function warningOf(
  job: JobId,
  slot: JobSlot,
  snapshot: Pick<ModelsSnapshot, 'providers' | 'assignments'>,
): string | null {
  const { providers } = snapshot;
  const { model, backup } = slot;
  if (model === null) return 'Choose a model';
  const removed = (ref: ModelRef | null) =>
    ref !== null && !providers.some((provider) => provider.id === ref.provider);
  if (removed(model) || removed(backup)) return 'Its provider was removed';
  if (backup !== null && sameRef(backup, model)) return 'Backup is the same model';
  if (backup === null) return 'Choose a backup';
  if (job === 'reader') {
    const contextWindow = contextWindowOf(model, providers);
    if (contextWindow !== null && contextWindow < READER_CONTEXT_FLOOR) {
      return `${Math.floor(contextWindow / 1000)}k context: big files may not fit`;
    }
  }
  return null;
}

/** One row of Who does what: the job's title, its model and backup labels, and its one note. */
export interface WhoRow {
  job: JobId;
  title: string;
  model: string;
  backup: string;
  note: string;
  /** True when the note is a warning (shown amber). */
  warning: boolean;
}

/** The Who does what rows, one per job, in the design's order. */
export function whoDoesWhat(snapshot: ModelsSnapshot): WhoRow[] {
  const writer = snapshot.assignments.writer.model;
  return JOB_IDS.map((job) => {
    const slot = snapshot.assignments[job];
    const warning = warningOf(job, slot, snapshot);
    // The reviewer on the writer's model gets the plain note after the warnings (D76); it is never a warning.
    const sameAsWriter =
      job === 'reviewer' && slot.model !== null && writer !== null && sameRef(writer, slot.model);
    return {
      job,
      title: JOB_TITLES[job],
      model: labelOf(slot.model, snapshot.providers),
      backup: labelOf(slot.backup, snapshot.providers),
      note: warning ?? (sameAsWriter ? SAME_MODEL_NOTE : JOB_NOTES[job]),
      warning: warning !== null,
    };
  });
}

// ---------------------------------------------------------------------------------------------
// What each agent can do
// ---------------------------------------------------------------------------------------------

/** One cell of the tools table: a check, a dash, or a qualifier text. */
export type ToolCell = { kind: 'yes' } | { kind: 'none' } | { kind: 'text'; text: string };

/**
 * A qualifier: the text a job's cell shows, and the registry tools it stands for in that job's BASE_TOOLS. A qualifier may
 * name a list of tools (the planner's "until you approve" stands for write_file and edit_file, D66). An empty list means
 * the text stands for no registry tool (the app's own step, or the user's approval).
 */
export interface ToolQualifier {
  text: string;
  tools: readonly ToolName[];
}

/** One row of the tools table. `derivedFrom` is the tool whose presence in BASE_TOOLS draws the checks. */
export interface ToolRowSpec {
  label: string;
  derivedFrom: ToolName | null;
  qualifiers: Partial<Record<JobId, ToolQualifier>>;
}

/** The tools table (the design's rows, the fixed qualifier texts). A unit test checks it against BASE_TOOLS. */
export const TOOL_ROWS: readonly ToolRowSpec[] = [
  { label: 'Read project files', derivedFrom: 'read_file', qualifiers: {} },
  {
    label: 'Write the plan and spec',
    derivedFrom: null,
    qualifiers: {
      planner: { text: 'until you approve', tools: ['write_file', 'edit_file'] },
    },
  },
  {
    label: 'Edit source files',
    derivedFrom: null,
    qualifiers: { writer: { text: 'after spec approval', tools: ['edit_file'] } },
  },
  {
    label: 'Run commands',
    derivedFrom: null,
    qualifiers: {
      writer: { text: 'tests and build only', tools: ['run_command'] },
      reviewer: { text: 'tests only', tools: ['run_command'] },
    },
  },
  { label: 'Read Jira, docs and web pages', derivedFrom: 'read_ticket', qualifiers: {} },
  {
    label: 'Commit and push',
    derivedFrom: null,
    qualifiers: { reader: { text: 'the app does it after you approve', tools: [] } },
  },
  {
    label: 'Approve, close, change rules',
    derivedFrom: null,
    qualifiers: { planner: { text: 'only you', tools: [] } },
  },
];

/** One row of the tools table with its cells in the job order. */
export interface ToolRow {
  label: string;
  cells: Record<JobId, ToolCell>;
}

/** The cells of a row for a base table: a check where the derived tool is in the job's base tools. */
function cellsOf(
  spec: ToolRowSpec,
  base: Record<JobId, readonly ToolName[]>,
): Record<JobId, ToolCell> {
  const cell = (job: JobId): ToolCell => {
    const qualifier = spec.qualifiers[job];
    if (qualifier !== undefined) return { kind: 'text', text: qualifier.text };
    if (spec.derivedFrom !== null && base[job].includes(spec.derivedFrom)) return { kind: 'yes' };
    return { kind: 'none' };
  };
  return {
    planner: cell('planner'),
    writer: cell('writer'),
    reviewer: cell('reviewer'),
    reader: cell('reader'),
  };
}

/** The tools table over a base table. The app passes BASE_TOOLS; a test passes a changed copy. */
export function toolRowsFor(base: Record<JobId, readonly ToolName[]>): ToolRow[] {
  return TOOL_ROWS.map((spec) => ({ label: spec.label, cells: cellsOf(spec, base) }));
}

/** The tools table over the app's BASE_TOOLS. */
export function toolRows(): ToolRow[] {
  return toolRowsFor(BASE_TOOLS);
}

/**
 * The disagreements between the tools table's qualifiers and a base table, as readable lines (empty when they agree).
 * A qualifier that names a registry tool is wrong when that tool is missing from the job's base tools. The checks are
 * drawn from the base table itself, so they cannot disagree with it.
 */
export function toolDisagreements(base: Record<JobId, readonly ToolName[]>): string[] {
  const problems: string[] = [];
  for (const spec of TOOL_ROWS) {
    for (const job of JOB_IDS) {
      for (const tool of spec.qualifiers[job]?.tools ?? []) {
        if (!base[job].includes(tool)) {
          problems.push(`${spec.label}: ${job} has no ${tool} in its base tools`);
        }
      }
    }
  }
  return problems;
}
